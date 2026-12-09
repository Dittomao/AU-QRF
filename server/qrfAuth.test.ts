import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LoginRateLimiter,
  createQrfSession,
  extractBearerToken,
  revokeQrfToken,
  verifyQrfCredentials,
  verifyQrfToken,
} from './qrfAuth';

test('verifyQrfCredentials accepts configured QRF credentials and rejects invalid ones', () => {
  const emptyEnv = {} as NodeJS.ProcessEnv;
  assert.equal(verifyQrfCredentials('QRF', 'QRF1234!', emptyEnv), true);
  assert.equal(verifyQrfCredentials('  QRF  ', 'QRF1234!', emptyEnv), true);
  assert.equal(verifyQrfCredentials('qrf', 'QRF1234!', emptyEnv), false);
  assert.equal(verifyQrfCredentials('QRF', 'QRF1234', emptyEnv), false);
  assert.equal(verifyQrfCredentials('QRF', '', emptyEnv), false);
  assert.equal(verifyQrfCredentials('', 'QRF1234!', emptyEnv), false);
  assert.equal(verifyQrfCredentials(null, 'QRF1234!', emptyEnv), false);
});

test('verifyQrfCredentials honors QRF_ADMIN_USERNAME and QRF_ADMIN_PASSWORD env overrides', () => {
  const customEnv = {
    QRF_ADMIN_USERNAME: 'OFFICER1',
    QRF_ADMIN_PASSWORD: 'Custom#Pass99',
  } as NodeJS.ProcessEnv;

  assert.equal(verifyQrfCredentials('OFFICER1', 'Custom#Pass99', customEnv), true);
  assert.equal(verifyQrfCredentials('QRF', 'QRF1234!', customEnv), false);
});

test('signed QRF session tokens verify, reject tampering, expire, and revoke cleanly', () => {
  const env = { QRF_SESSION_SECRET: 'test-signing-key-for-unit-suite' } as NodeJS.ProcessEnv;
  const t0 = 1_750_000_000_000;
  const session = createQrfSession('QRF', env, t0);

  const verified = verifyQrfToken(session.token, env, t0 + 1000);
  assert.ok(verified);
  assert.equal(verified.username, 'QRF');

  // Tampered signature must fail
  const tampered = `${session.token.slice(0, -2)}AA`;
  assert.equal(verifyQrfToken(tampered, env, t0 + 1000), null);

  // Expired token must fail
  assert.equal(verifyQrfToken(session.token, env, t0 + 9 * 60 * 60 * 1000), null);

  // Revoked token must fail immediately
  assert.equal(revokeQrfToken(session.token, env, t0 + 2000), true);
  assert.equal(verifyQrfToken(session.token, env, t0 + 2500), null);
});

test('extractBearerToken parses valid Authorization headers and rejects malformed ones', () => {
  const sample = 'eyJ1c2VyIjoiUVJGIn0.abcdef1234567890_sig';
  assert.equal(extractBearerToken(`Bearer ${sample}`), sample);
  assert.equal(extractBearerToken('Basic dXNlcjpwYXNz'), null);
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken('Bearer short'), null);
});

test('LoginRateLimiter blocks after threshold failures and resets on success', () => {
  const limiter = new LoginRateLimiter(3, 60_000);
  const t0 = 1_000_000;
  assert.equal(limiter.isBlocked('10.0.0.1', t0), false);
  limiter.recordFailure('10.0.0.1', t0 + 100);
  limiter.recordFailure('10.0.0.1', t0 + 200);
  assert.equal(limiter.isBlocked('10.0.0.1', t0 + 300), false);
  limiter.recordFailure('10.0.0.1', t0 + 400);
  assert.equal(limiter.isBlocked('10.0.0.1', t0 + 500), true);

  // Unblocked after sliding window expires
  assert.equal(limiter.isBlocked('10.0.0.1', t0 + 70_000), false);

  // Explicit reset clears counter
  limiter.recordFailure('10.0.0.2', t0);
  limiter.recordFailure('10.0.0.2', t0);
  limiter.recordFailure('10.0.0.2', t0);
  assert.equal(limiter.isBlocked('10.0.0.2', t0 + 10), true);
  limiter.reset('10.0.0.2');
  assert.equal(limiter.isBlocked('10.0.0.2', t0 + 20), false);
});
