import type { QueueItem } from '../types';

// Thin fetch wrapper. Auth routes (/api/auth/*) are wired; other pages
// still render empty states and leave TODOs where fetches go.
// Base URL comes from VITE_API_BASE_URL; empty means "same origin" and the
// Vite dev proxy forwards /api to http://localhost:3000. Every request
// sends credentials so the HttpOnly session cookie rides along — the
// cookie is the session, and no token is kept in web storage.

const baseUrl: string = import.meta.env.VITE_API_BASE_URL ?? '';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === 'string' && body.error.length > 0) {
      return body.error;
    }
  } catch {
    // Non-JSON error body — fall through to the status line.
  }
  return `Request failed (${res.status}). Please try again.`;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseError(res));
  }
  return (await res.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiFetch<T>(path, { method: 'GET' });
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

export interface QueueResponse {
  items: QueueItem[];
  counts: {
    green: number;
    amber: number;
    red: number;
  };
}

export function getQueue(schoolId: string): Promise<QueueResponse> {
  return apiGet<QueueResponse>(
    `/api/queue?schoolId=${encodeURIComponent(schoolId)}`,
  );
}