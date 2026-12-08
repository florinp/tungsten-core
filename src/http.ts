import { http } from '@inertiajs/react';

/** Progress is how much of a request's body has been sent. */
export interface Progress {
  loaded: number;
  total?: number;
}

export interface JSONResponse<T> {
  status: number;
  data: T | undefined;
  /**
   * expired is true when the server refused the request's CSRF token, as
   * Laravel for Go 0.3 does with a 403 and an `X-CSRF-Error: token-mismatch`
   * header, such as after the session ended: reloading the page fixes it.
   */
  expired?: boolean;
}

export interface SendOptions {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  url: string;
  /** data is sent as JSON, or as multipart form data when it is FormData. */
  data?: unknown;
  signal?: AbortSignal;
  onUploadProgress?: (event: Progress) => void;
}

/**
 * send sends a request to a panel endpoint through Inertia's HTTP client,
 * which adds the CSRF header, and returns the status and decoded body. An
 * error status is returned too, not thrown, with expired set for a refused
 * CSRF token; a network failure or an abort throws.
 */
export async function send<T>({ method, url, data, signal, onUploadProgress }: SendOptions): Promise<JSONResponse<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  // The browser sets a multipart body's content type, with its boundary.
  if (data !== undefined && !(data instanceof FormData)) headers['Content-Type'] = 'application/json';
  try {
    const res = await http.getClient().request({ method, url, data, headers, signal, onUploadProgress });
    return { status: res.status, data: decode<T>(res.data) };
  } catch (error) {
    const response = (error as { response?: { status: number; data: string; headers?: Record<string, string> } }).response;
    if (!response) throw error;
    const result: JSONResponse<T> = { status: response.status, data: decode<T>(response.data) };
    if (csrfRefused(response.headers)) result.expired = true;
    return result;
  }
}

/** postJSON posts body as JSON to a panel endpoint; see send. */
export function postJSON<T>(url: string, body: unknown): Promise<JSONResponse<T>> {
  return send<T>({ method: 'post', url, data: body });
}

/** csrfRefused reports whether headers say the CSRF token was refused. */
function csrfRefused(headers: Record<string, string> | undefined): boolean {
  if (!headers) return false;
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === 'x-csrf-error') return value === 'token-mismatch';
  }
  return false;
}

function decode<T>(data: unknown): T | undefined {
  if (typeof data !== 'string') return data as T;
  if (data === '') return undefined;
  try {
    return JSON.parse(data) as T;
  } catch {
    return undefined;
  }
}
