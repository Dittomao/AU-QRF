import {
  transitionPingStatus,
  type EmergencyPing,
  type EmergencyPingStatus,
} from '../campus/qrDispatch';
import { getQrfAuthHeaders } from './qrfAuthClient';

const PINGS_STORAGE_KEY = 'alliance_qrf_emergency_pings_v2';
const QRF_CHANNEL_NAME = 'alliance_qrf_emergency_channel_v2';

export type SyncBackendMode = 'aws-dynamodb' | 'memory' | 'local';

export interface EmergencySyncSnapshot {
  pings: EmergencyPing[];
  backend: SyncBackendMode;
}

export function loadLocalPings(): EmergencyPing[] {
  try {
    const raw = window.localStorage.getItem(PINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as EmergencyPing[]).map((p) => ({
      ...p,
      category: p.category ?? 'medical',
    }));
  } catch {
    return [];
  }
}

export function saveLocalPings(pings: EmergencyPing[]) {
  try {
    window.localStorage.setItem(PINGS_STORAGE_KEY, JSON.stringify(pings.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastLocal(pings: EmergencyPing[]) {
  saveLocalPings(pings);
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(QRF_CHANNEL_NAME);
    ch.postMessage({ type: 'sync-pings', pings });
    ch.close();
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export async function fetchEmergencies(): Promise<EmergencySyncSnapshot> {
  try {
    const res = await fetch('/api/emergencies', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      pings?: EmergencyPing[];
      backend?: 'aws-dynamodb' | 'memory';
    };
    const pings = Array.isArray(data.pings) ? data.pings : [];
    saveLocalPings(pings);
    return { pings, backend: data.backend ?? 'memory' };
  } catch {
    return { pings: loadLocalPings(), backend: 'local' };
  }
}

export function subscribeEmergencies(
  onUpdate: (snapshot: EmergencySyncSnapshot) => void,
): () => void {
  let closed = false;
  let es: EventSource | null = null;
  let reconnectTimer: number | null = null;

  const connectSse = () => {
    if (closed || typeof EventSource === 'undefined') return;
    try {
      es = new EventSource('/api/emergencies/stream');
      es.addEventListener('pings', (event) => {
        if (closed) return;
        try {
          const parsed = JSON.parse((event as MessageEvent).data) as {
            pings?: EmergencyPing[];
            backend?: 'aws-dynamodb' | 'memory';
          };
          if (Array.isArray(parsed.pings)) {
            saveLocalPings(parsed.pings);
            onUpdate({
              pings: parsed.pings,
              backend: parsed.backend ?? 'memory',
            });
          }
        } catch {
          // Ignore malformed frame
        }
      });
      es.onerror = () => {
        es?.close();
        es = null;
        if (!closed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            connectSse();
          }, 4000);
        }
      };
    } catch {
      // Fallback gracefully to local BroadcastChannel
    }
  };

  connectSse();

  // Also listen to same-origin tab updates for instant offline fallback
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(QRF_CHANNEL_NAME);
    channel.onmessage = (ev: MessageEvent) => {
      if (closed) return;
      const msg = ev.data as { type?: string; pings?: EmergencyPing[] };
      if (msg?.type === 'sync-pings' && Array.isArray(msg.pings)) {
        onUpdate({ pings: msg.pings, backend: 'local' });
      }
    };
  }

  return () => {
    closed = true;
    es?.close();
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    channel?.close();
  };
}

export async function submitEmergency(ping: EmergencyPing): Promise<EmergencyPing> {
  // Optimistically mirror locally
  const localNext = [ping, ...loadLocalPings().filter((p) => p.pingId !== ping.pingId)].slice(
    0,
    40,
  );
  broadcastLocal(localNext);

  try {
    const res = await fetch('/api/emergencies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ping),
    });
    if (res.ok) {
      const data = (await res.json()) as { ping?: EmergencyPing };
      if (data.ping) return data.ping;
    }
  } catch {
    // Keep optimistic local state
  }
  return ping;
}

export async function updateEmergencyStatus(
  pingId: string,
  status: EmergencyPingStatus,
): Promise<EmergencyPing | null> {
  const local = loadLocalPings();
  let updatedLocal: EmergencyPing | null = null;
  const nextLocal = local.map((p) => {
    if (p.pingId === pingId) {
      updatedLocal = transitionPingStatus(p, status);
      return updatedLocal;
    }
    return p;
  });
  broadcastLocal(nextLocal);

  try {
    const res = await fetch(`/api/emergencies/${encodeURIComponent(pingId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getQrfAuthHeaders(),
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ping?: EmergencyPing };
      if (data.ping) return data.ping;
    }
  } catch {
    // Keep optimistic local state
  }
  return updatedLocal;
}

export async function updateEmergencyNote(
  pingId: string,
  note: string,
): Promise<EmergencyPing | null> {
  const trimmed = note.trim().slice(0, 280);
  const local = loadLocalPings();
  let updatedLocal: EmergencyPing | null = null;
  const nextLocal = local.map((p) => {
    if (p.pingId === pingId && p.status !== 'resolved' && p.status !== 'cancelled') {
      updatedLocal = { ...p, note: trimmed, updatedAtIso: new Date().toISOString() };
      return updatedLocal;
    }
    return p;
  });
  broadcastLocal(nextLocal);

  try {
    const res = await fetch(`/api/emergencies/${encodeURIComponent(pingId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: trimmed }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ping?: EmergencyPing };
      if (data.ping) return data.ping;
    }
  } catch {
    // Keep optimistic local state
  }
  return updatedLocal;
}

export async function updateEmergencyCategory(
  pingId: string,
  category: EmergencyPing['category'],
): Promise<EmergencyPing | null> {
  const local = loadLocalPings();
  let updatedLocal: EmergencyPing | null = null;
  const nextLocal = local.map((p) => {
    if (p.pingId === pingId && p.status !== 'resolved' && p.status !== 'cancelled') {
      updatedLocal = { ...p, category, updatedAtIso: new Date().toISOString() };
      return updatedLocal;
    }
    return p;
  });
  broadcastLocal(nextLocal);

  try {
    const res = await fetch(`/api/emergencies/${encodeURIComponent(pingId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ping?: EmergencyPing };
      if (data.ping) return data.ping;
    }
  } catch {
    // Keep optimistic local state
  }
  return updatedLocal;
}

export async function clearResolvedEmergencies(): Promise<void> {
  const nextLocal = loadLocalPings().filter(
    (p) => p.status !== 'resolved' && p.status !== 'cancelled',
  );
  broadcastLocal(nextLocal);

  try {
    await fetch('/api/emergencies/resolved', {
      method: 'DELETE',
      headers: getQrfAuthHeaders(),
    });
  } catch {
    // Local already cleared
  }
}
