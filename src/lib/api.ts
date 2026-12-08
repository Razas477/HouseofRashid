const CART_KEY_NAME = 'hr_cart_session_id';

function getCartSessionId(): string {
  try {
    let id = window.localStorage.getItem(CART_KEY_NAME);
    if (!id) {
      id = `hr_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      window.localStorage.setItem(CART_KEY_NAME, id);
    }
    return id;
  } catch {
    return 'hr_guest_session';
  }
}

let inMemoryUserToken: string | null = null;
let inMemoryAdminToken: string | null = null;

export function setUserToken(token: string | null) {
  inMemoryUserToken = token;
}

export function getUserToken(): string | null {
  return inMemoryUserToken;
}

export function setAdminToken(token: string | null) {
  inMemoryAdminToken = token;
}

export function getAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function formatPKR(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-PK')}`;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { authKind?: 'user' | 'admin' } = {}
): Promise<T> {
  const { authKind, headers, ...rest } = options;
  const reqHeaders = new Headers(headers || {});
  reqHeaders.set('X-Cart-Session', getCartSessionId());
  if (!(rest.body instanceof FormData) && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  const token = authKind === 'admin' ? inMemoryAdminToken : authKind === 'user' ? inMemoryUserToken : inMemoryUserToken;
  if (token && !reqHeaders.has('Authorization')) {
    reqHeaders.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...rest, headers: reqHeaders });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}
