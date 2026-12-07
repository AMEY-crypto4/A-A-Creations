// Tiny fetch wrapper for the Studio API. Every request carries X-Studio: 1 (the server's CSRF check) and is
// same-origin only. A 401 tells the auth gate to show the sign-in screen; a successful change tells open pages
// to reload ('studio:changed').

export interface FieldErrors {
  [field: string]: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fields: FieldErrors;
  constructor(status: number, code: string, message: string, fields: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const CHANGED_EVENT = 'studio:changed';
export const UNAUTHORIZED_EVENT = 'studio:unauthorized';

function headers(json: boolean): Record<string, string> {
  return json ? { 'X-Studio': '1', 'Content-Type': 'application/json', Accept: 'application/json' } : { 'X-Studio': '1' };
}

async function toError(res: Response): Promise<ApiError> {
  let code = 'error';
  let message = `Request failed (${res.status}).`;
  let fields: FieldErrors = {};
  try {
    const body = (await res.json()) as { error?: { code?: string; message?: string; fields?: FieldErrors } };
    if (body.error) {
      code = body.error.code ?? code;
      message = body.error.message ?? message;
      fields = body.error.fields ?? {};
    }
  } catch {
    // not JSON; keep the generic message
  }
  return new ApiError(res.status, code, message, fields);
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: headers(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      // Sends Origin on same-origin requests, which the CSRF check verifies.
      referrerPolicy: 'same-origin'
    });
  } catch {
    throw new ApiError(0, 'network', 'Studio is not responding. Is the server still running?');
  }
  if (!res.ok) {
    const err = await toError(res);
    if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/setup')) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    throw err;
  }
  return res;
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body);
  const data = (await res.json()) as T;
  if (method !== 'GET') window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { path } }));
  return data;
}

export const get = <T>(path: string) => api<T>('GET', path);
export const post = <T>(path: string, body: unknown = {}) => api<T>('POST', path, body);
export const put = <T>(path: string, body: unknown) => api<T>('PUT', path, body);
export const del = <T>(path: string) => api<T>('DELETE', path);

/** Fetches a file (CSV/JSON export) and saves it with the server's filename. */
export async function download(method: 'GET' | 'POST', path: string, body: unknown, fallbackName: string): Promise<void> {
  const res = await send(method, path, method === 'POST' ? body : undefined);
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  saveBlob(blob, name);
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}

export function fieldErrors(err: unknown): FieldErrors {
  return err instanceof ApiError ? err.fields : {};
}
