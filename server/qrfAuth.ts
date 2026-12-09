import crypto from 'node:crypto';

const DEFAULT_QRF_USERNAME = 'QRF';
const DEFAULT_QRF_PASSWORD_SALT = 'au_qrf_cmd_v1_9f4b2c8e1a7d3056';
const DEFAULT_QRF_PASSWORD_SCRYPT_HEX =
  '339d1c544ee7a0ff694405f3f90a0173dc33f3cd15f98c47d27e1276a1e54440f2c519e3e60d830573056e97e89e61eb693cde2ac6ee2feba8982b70c5513817';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export interface QrfSessionClaims {
  username: string;
  jti: string;
  exp: number;
}

export interface QrfSessionResult {
  token: string;
  username: string;
  expiresAtIso: string;
}

const revokedJtis = new Map<string, number>();

function isConfiguredEnv(value: string | undefined): value is string {
  return Boolean(value && value.trim().length > 0 && !value.startsWith('MY_'));
}

function getSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  return isConfiguredEnv(env.QRF_SESSION_SECRET)
    ? env.QRF_SESSION_SECRET.trim()
    : FALLBACK_SESSION_SECRET;
}

function sha256Digest(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

export function verifyQrfCredentials(
  username: unknown,
  password: unknown,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return false;
  }
  const trimmedUser = username.trim();
  if (!trimmedUser || !password || trimmedUser.length > 64 || password.length > 128) {
    return false;
  }

  const expectedUsername = isConfiguredEnv(env.QRF_ADMIN_USERNAME)
    ? env.QRF_ADMIN_USERNAME.trim()
    : DEFAULT_QRF_USERNAME;

  const userMatches = timingSafeEqualStrings(trimmedUser, expectedUsername);

  let passwordMatches = false;
  if (isConfiguredEnv(env.QRF_ADMIN_PASSWORD)) {
    passwordMatches = timingSafeEqualStrings(password, env.QRF_ADMIN_PASSWORD);
  } else {
    const derived = crypto.scryptSync(password, DEFAULT_QRF_PASSWORD_SALT, 64);
    const expected = Buffer.from(DEFAULT_QRF_PASSWORD_SCRYPT_HEX, 'hex');
    passwordMatches =
      derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }

  return userMatches && passwordMatches;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');
}

function pruneRevocations(nowMs: number) {
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= nowMs) {
      revokedJtis.delete(jti);
    }
  }
}

export function createQrfSession(
  username: string,
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now(),
): QrfSessionResult {
  const claims: QrfSessionClaims = {
    username: username.trim(),
    jti: crypto.randomBytes(16).toString('hex'),
    exp: nowMs + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload, getSessionSecret(env));
  return {
    token: `${encodedPayload}.${signature}`,
    username: claims.username,
    expiresAtIso: new Date(claims.exp).toISOString(),
  };
}

export function verifyQrfToken(
  token: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now(),
): QrfSessionClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = signPayload(encodedPayload, getSessionSecret(env));
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<QrfSessionClaims>;
    if (
      typeof parsed.username !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= nowMs) return null;
    if (revokedJtis.has(parsed.jti)) return null;
    return {
      username: parsed.username,
      jti: parsed.jti,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function revokeQrfToken(
  token: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now(),
): boolean {
  pruneRevocations(nowMs);
  const claims = verifyQrfToken(token, env, nowMs);
  if (!claims) return false;
  revokedJtis.set(claims.jti, claims.exp);
  return true;
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]{16,512})$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

export class LoginRateLimiter {
  private readonly attempts = new Map<string, number[]>();
  private readonly maxAttempts: number;
  private readonly windowMs: number;

  constructor(maxAttempts = 10, windowMs = 5 * 60 * 1000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  isBlocked(key: string, nowMs: number = Date.now()): boolean {
    const list = this.prune(key, nowMs);
    return list.length >= this.maxAttempts;
  }

  recordFailure(key: string, nowMs: number = Date.now()): void {
    const list = this.prune(key, nowMs);
    list.push(nowMs);
    this.attempts.set(key, list);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }

  private prune(key: string, nowMs: number): number[] {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.attempts.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.attempts.delete(key);
    } else {
      this.attempts.set(key, recent);
    }
    return recent;
  }
}
