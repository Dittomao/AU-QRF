export interface QrfClientSession {
  token: string;
  username: string;
  expiresAtIso: string;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let currentSession: QrfClientSession | null = null;

export function getQrfSession(): QrfClientSession | null {
  return currentSession;
}

export function getQrfAuthHeaders(): Record<string, string> {
  if (!currentSession?.token) return {};
  return { Authorization: `Bearer ${currentSession.token}` };
}

export async function loginQrfOfficer(
  username: string,
  password: string,
): Promise<{ ok: true; session: QrfClientSession } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/qrf/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      username?: string;
      expiresAtIso?: string;
      error?: string;
    };

    if (!res.ok || !data.token || !data.username) {
      return {
        ok: false,
        error: data.error || 'Invalid QRF username or password.',
      };
    }

    currentSession = {
      token: data.token,
      username: data.username,
      expiresAtIso: data.expiresAtIso || '',
    };
    return { ok: true, session: currentSession };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach QRF authentication server. Please try again.',
    };
  }
}

export async function logoutQrfOfficer(): Promise<void> {
  const token = currentSession?.token;
  currentSession = null;
  if (!token) return;
  try {
    await fetch('/api/qrf/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Session already cleared in memory
  }
}
