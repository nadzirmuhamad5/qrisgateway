// Using relative path — Next.js rewrites /api/merchant/* to the core API.
// Set NEXT_PUBLIC_CORE_API_URL for production deployment.
const CORE_API_URL = process.env.NEXT_PUBLIC_CORE_API_URL ?? '';

interface ApiOptions {
  method?: string;
  body?: unknown;
  token?: string;
}

export async function apiCall<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${CORE_API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'unknown', message: res.statusText }));
    throw new ApiError(res.status, err.error, err.message);
  }

  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// Token helpers (localStorage)
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('merchant_token');
}

export function setToken(token: string): void {
  localStorage.setItem('merchant_token', token);
}

export function clearToken(): void {
  localStorage.removeItem('merchant_token');
}

export async function apiAuth<T>(path: string, options: Omit<ApiOptions, 'token'> = {}): Promise<T> {
  const token = getToken();
  if (!token) throw new ApiError(401, 'unauthorized', 'Not logged in');
  return apiCall<T>(path, { ...options, token });
}
