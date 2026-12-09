import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  LoginRateLimiter,
  createQrfSession,
  extractBearerToken,
  revokeQrfToken,
  verifyQrfCredentials,
  verifyQrfToken,
} from './server/qrfAuth';

interface StoredEmergencyPing {
  pingId: string;
  beaconId: string;
  buildingId: string;
  buildingName: string;
  floorIndex: number;
  floorCode: string;
  floorName: string;
  sideCode: string;
  sideLabel: string;
  nearestAccess: string;
  timestampIso: string;
  updatedAtIso?: string;
  dispatchedAtIso?: string;
  status: 'incoming' | 'dispatched' | 'resolved' | 'cancelled';
  category: 'medical' | 'security' | 'fire' | 'safety';
  distanceMeters: number;
  etaSeconds: number;
  source: 'qr-scan' | 'deep-link' | '3d-beacon' | 'client-sos';
  note: string;
}

const VALID_STATUSES = new Set(['incoming', 'dispatched', 'resolved', 'cancelled']);
const VALID_CATEGORIES = new Set(['medical', 'security', 'fire', 'safety']);
const VALID_SOURCES = new Set(['qr-scan', 'deep-link', '3d-beacon', 'client-sos']);
const VALID_BUILDINGS = new Set([
  'learning-centre-2',
  'admin-block',
  'central-library',
  'cricket-ground',
  'learning-centre-1',
]);
const ID_REGEX = /^[A-Za-z0-9_-]{3,64}$/;

function isConfiguredSecret(value: string | undefined): value is string {
  return Boolean(value && value.trim().length > 0 && !value.startsWith('MY_'));
}

const awsTable = process.env.AWS_DYNAMODB_TABLE?.trim();
const awsRegion = process.env.AWS_REGION?.trim() || 'ap-south-1';
const awsConfigured =
  isConfiguredSecret(awsTable) &&
  isConfiguredSecret(process.env.AWS_ACCESS_KEY_ID) &&
  isConfiguredSecret(process.env.AWS_SECRET_ACCESS_KEY);

const ddbDocClient = awsConfigured
  ? DynamoDBDocumentClient.from(
      new DynamoDBClient({
        region: awsRegion,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
        },
      }),
      { marshallOptions: { removeUndefinedValues: true } },
    )
  : null;

const memoryStore: StoredEmergencyPing[] = [];
const sseClients = new Set<express.Response>();

function sortNewestFirst(items: StoredEmergencyPing[]): StoredEmergencyPing[] {
  return [...items]
    .sort((a, b) => (b.timestampIso || '').localeCompare(a.timestampIso || ''))
    .slice(0, 40);
}

async function listPings(): Promise<{ pings: StoredEmergencyPing[]; backend: 'aws-dynamodb' | 'memory' }> {
  if (ddbDocClient && awsTable) {
    try {
      const res = await ddbDocClient.send(
        new ScanCommand({
          TableName: awsTable,
          Limit: 80,
        }),
      );
      const items = ((res.Items ?? []) as StoredEmergencyPing[]).filter(
        (item) => typeof item?.pingId === 'string',
      );
      return { pings: sortNewestFirst(items), backend: 'aws-dynamodb' };
    } catch (err) {
      console.error('[AWS DynamoDB] Scan failed, falling back to live memory relay:', err);
    }
  }
  return { pings: sortNewestFirst(memoryStore), backend: 'memory' };
}

async function savePing(ping: StoredEmergencyPing): Promise<'aws-dynamodb' | 'memory'> {
  // Always keep memory relay warm so instant fallback works seamlessly
  const idx = memoryStore.findIndex((p) => p.pingId === ping.pingId);
  if (idx >= 0) memoryStore[idx] = ping;
  else memoryStore.unshift(ping);
  if (memoryStore.length > 40) memoryStore.length = 40;

  if (ddbDocClient && awsTable) {
    try {
      await ddbDocClient.send(
        new PutCommand({
          TableName: awsTable,
          Item: ping,
        }),
      );
      return 'aws-dynamodb';
    } catch (err) {
      console.error('[AWS DynamoDB] PutItem failed, using memory relay:', err);
    }
  }
  return 'memory';
}

async function patchPing(
  pingId: string,
  updates: {
    status?: StoredEmergencyPing['status'];
    note?: string;
    category?: StoredEmergencyPing['category'];
  },
): Promise<StoredEmergencyPing | null> {
  const { pings } = await listPings();
  const existing = pings.find((p) => p.pingId === pingId);
  if (!existing) return null;

  const isTerminal = existing.status === 'resolved' || existing.status === 'cancelled';
  let nextStatus = existing.status;
  if (updates.status && !isTerminal) {
    if (!(existing.status === 'dispatched' && updates.status === 'incoming')) {
      nextStatus = updates.status;
    }
  }

  const nowIso = new Date().toISOString();
  const nextNote =
    typeof updates.note === 'string' && !isTerminal
      ? updates.note.trim().slice(0, 280)
      : existing.note;
  const nextCategory =
    updates.category && !isTerminal ? updates.category : existing.category;

  const updated: StoredEmergencyPing = {
    ...existing,
    status: nextStatus,
    note: nextNote,
    category: nextCategory,
    updatedAtIso: nowIso,
    dispatchedAtIso:
      nextStatus === 'dispatched' && !existing.dispatchedAtIso
        ? nowIso
        : existing.dispatchedAtIso,
  };

  const memIdx = memoryStore.findIndex((p) => p.pingId === pingId);
  if (memIdx >= 0) memoryStore[memIdx] = updated;
  else memoryStore.unshift(updated);

  if (ddbDocClient && awsTable) {
    try {
      await ddbDocClient.send(
        new UpdateCommand({
          TableName: awsTable,
          Key: { pingId },
          UpdateExpression:
            'SET #status = :status, #note = :note, #category = :category, updatedAtIso = :updatedAtIso' +
            (updated.dispatchedAtIso ? ', dispatchedAtIso = :dispatchedAtIso' : ''),
          ExpressionAttributeNames: {
            '#status': 'status',
            '#note': 'note',
            '#category': 'category',
          },
          ExpressionAttributeValues: {
            ':status': updated.status,
            ':note': updated.note,
            ':category': updated.category,
            ':updatedAtIso': updated.updatedAtIso,
            ...(updated.dispatchedAtIso ? { ':dispatchedAtIso': updated.dispatchedAtIso } : {}),
          },
        }),
      );
    } catch (err) {
      console.error('[AWS DynamoDB] UpdateItem failed, kept memory relay state:', err);
    }
  }

  return updated;
}

async function clearResolvedPings(): Promise<void> {
  const { pings } = await listPings();
  const toDelete = pings.filter((p) => p.status === 'resolved' || p.status === 'cancelled');

  for (let i = memoryStore.length - 1; i >= 0; i--) {
    if (memoryStore[i].status === 'resolved' || memoryStore[i].status === 'cancelled') {
      memoryStore.splice(i, 1);
    }
  }

  if (ddbDocClient && awsTable && toDelete.length > 0) {
    await Promise.allSettled(
      toDelete.map((p) =>
        ddbDocClient.send(
          new DeleteCommand({
            TableName: awsTable,
            Key: { pingId: p.pingId },
          }),
        ),
      ),
    );
  }
}

async function broadcastCurrentFeed() {
  if (sseClients.size === 0) return;
  const payload = await listPings();
  const data = `event: pings\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

function validateIncomingPing(body: unknown): StoredEmergencyPing | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.pingId !== 'string' || !ID_REGEX.test(b.pingId)) return null;
  if (typeof b.beaconId !== 'string' || !ID_REGEX.test(b.beaconId)) return null;
  if (typeof b.buildingId !== 'string' || !VALID_BUILDINGS.has(b.buildingId)) return null;
  if (typeof b.buildingName !== 'string' || b.buildingName.length > 100) return null;
  if (typeof b.floorIndex !== 'number' || !Number.isInteger(b.floorIndex) || b.floorIndex < 0 || b.floorIndex > 10) {
    return null;
  }
  if (typeof b.floorCode !== 'string' || b.floorCode.length > 12) return null;
  if (typeof b.floorName !== 'string' || b.floorName.length > 60) return null;
  if (typeof b.sideCode !== 'string' || b.sideCode.length > 8) return null;
  if (typeof b.sideLabel !== 'string' || b.sideLabel.length > 80) return null;
  if (typeof b.nearestAccess !== 'string' || b.nearestAccess.length > 120) return null;

  const category =
    typeof b.category === 'string' && VALID_CATEGORIES.has(b.category)
      ? (b.category as StoredEmergencyPing['category'])
      : 'medical';
  const source =
    typeof b.source === 'string' && VALID_SOURCES.has(b.source)
      ? (b.source as StoredEmergencyPing['source'])
      : 'client-sos';
  const distanceMeters =
    typeof b.distanceMeters === 'number' && Number.isFinite(b.distanceMeters)
      ? Math.max(10, Math.min(5000, Math.round(b.distanceMeters)))
      : 180;
  const etaSeconds =
    typeof b.etaSeconds === 'number' && Number.isFinite(b.etaSeconds)
      ? Math.max(10, Math.min(1800, Math.round(b.etaSeconds)))
      : 90;
  const note =
    typeof b.note === 'string' ? b.note.trim().slice(0, 280) : '';
  const nowIso = new Date().toISOString();

  return {
    pingId: b.pingId,
    beaconId: b.beaconId,
    buildingId: b.buildingId,
    buildingName: b.buildingName.trim(),
    floorIndex: b.floorIndex,
    floorCode: b.floorCode.trim(),
    floorName: b.floorName.trim(),
    sideCode: b.sideCode.trim(),
    sideLabel: b.sideLabel.trim(),
    nearestAccess: b.nearestAccess.trim(),
    timestampIso: nowIso,
    updatedAtIso: nowIso,
    status: 'incoming',
    category,
    distanceMeters,
    etaSeconds,
    source,
    note,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  const loginLimiter = new LoginRateLimiter(10, 5 * 60 * 1000);

  function getClientKey(req: express.Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0].trim();
    }
    return req.socket.remoteAddress || 'unknown';
  }

  function getVerifiedQrfSession(req: express.Request) {
    const token = extractBearerToken(req.headers.authorization);
    return verifyQrfToken(token);
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      backend: ddbDocClient ? 'aws-dynamodb' : 'memory',
      region: ddbDocClient ? awsRegion : undefined,
    });
  });

  app.post('/api/qrf/login', (req, res) => {
    const clientKey = getClientKey(req);
    if (loginLimiter.isBlocked(clientKey)) {
      res.status(429).json({
        error: 'Too many failed login attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!verifyQrfCredentials(username, password)) {
      loginLimiter.recordFailure(clientKey);
      res.status(401).json({ error: 'Invalid QRF username or password.' });
      return;
    }

    loginLimiter.reset(clientKey);
    const session = createQrfSession(username.trim());
    res.status(200).json(session);
  });

  app.get('/api/qrf/session', (req, res) => {
    const claims = getVerifiedQrfSession(req);
    if (!claims) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: claims.username,
      expiresAtIso: new Date(claims.exp).toISOString(),
    });
  });

  app.post('/api/qrf/logout', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      revokeQrfToken(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/emergencies', async (_req, res) => {
    const data = await listPings();
    res.json(data);
  });

  app.get('/api/emergencies/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    const initial = await listPings();
    res.write(`event: pings\ndata: ${JSON.stringify(initial)}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.post('/api/emergencies', async (req, res) => {
    const validated = validateIncomingPing(req.body);
    if (!validated) {
      res.status(400).json({ error: 'Invalid emergency payload' });
      return;
    }
    const backend = await savePing(validated);
    await broadcastCurrentFeed();
    res.status(201).json({ ping: validated, backend });
  });

  app.patch('/api/emergencies/:pingId', async (req, res) => {
    const { pingId } = req.params;
    if (!ID_REGEX.test(pingId)) {
      res.status(400).json({ error: 'Invalid pingId' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const status =
      typeof body.status === 'string' && VALID_STATUSES.has(body.status)
        ? (body.status as StoredEmergencyPing['status'])
        : undefined;
    const category =
      typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
        ? (body.category as StoredEmergencyPing['category'])
        : undefined;
    const note = typeof body.note === 'string' ? body.note.slice(0, 280) : undefined;

    if (!status && !category && note === undefined) {
      res.status(400).json({ error: 'No valid update fields supplied' });
      return;
    }

    // Dispatching or resolving an emergency is a privileged QRF officer action;
    // students on Client SOS may still update category/note or cancel their own alert.
    if (status === 'dispatched' || status === 'resolved') {
      if (!getVerifiedQrfSession(req)) {
        res.status(401).json({ error: 'QRF officer sign-in required for dispatch actions.' });
        return;
      }
    }

    const updated = await patchPing(pingId, { status, category, note });
    if (!updated) {
      res.status(404).json({ error: 'Emergency ping not found' });
      return;
    }
    await broadcastCurrentFeed();
    res.json({ ping: updated });
  });

  app.delete('/api/emergencies/resolved', async (req, res) => {
    if (!getVerifiedQrfSession(req)) {
      res.status(401).json({ error: 'QRF officer sign-in required to clear resolved alerts.' });
      return;
    }
    await clearResolvedPings();
    await broadcastCurrentFeed();
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const rootDir = process.cwd();

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[Alliance QRF Server] Listening on http://0.0.0.0:${port} (storage: ${
        ddbDocClient ? `AWS DynamoDB (${awsRegion})` : 'live in-memory relay'
      })`,
    );
  });
}

startServer().catch((err) => {
  console.error('[Alliance QRF Server] Fatal startup error:', err);
  process.exit(1);
});
