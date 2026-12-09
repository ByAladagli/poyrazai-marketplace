function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return `${window.location.origin}/api/v1`;
  }
  return 'http://localhost:4000/api/v1';
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('mp_access_token');
}

export function setTokens(accessToken: string, refreshToken?: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('mp_access_token', accessToken);
  if (refreshToken) localStorage.setItem('mp_refresh_token', refreshToken);
}

export function clearTokens() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('mp_access_token');
  localStorage.removeItem('mp_refresh_token');
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const refreshToken = localStorage.getItem('mp_refresh_token');
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${resolveApiBase()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false || !json.data?.accessToken) {
          clearTokens();
          return null;
        }
        setTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken as string;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res = await fetch(`${resolveApiBase()}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  if (
    res.status === 401 &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    const newAccess = await tryRefreshAccessToken();
    if (newAccess) {
      headers['Authorization'] = `Bearer ${newAccess}`;
      res = await fetch(`${resolveApiBase()}${path}`, {
        ...options,
        headers,
        cache: 'no-store',
      });
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const msg = Array.isArray(json.message) ? json.message.join(', ') : json.message;
    throw new Error(msg || `API Hatası (${res.status})`);
  }
  return json.data as T;
}

export async function uploadFile(file: File): Promise<{ url: string; filename: string }> {
  const token = getToken();
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${resolveApiBase()}/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || 'Dosya yüklenemedi.');
  }
  return json.data as { url: string; filename: string };
}
