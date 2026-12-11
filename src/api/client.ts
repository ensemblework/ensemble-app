import { fetch } from 'expo/fetch';
import type { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { config } from './config';

/** An error response from the API: `{ error, code? }` with the HTTP status, and the whole body (a save conflict's `current`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Validate the response. Use it for every endpoint you depend on. */
  schema?: z.ZodType<T>;
  signal?: AbortSignal;
  /** Work in another space the account owns (`x-ensemble-space`). */
  space?: string;
};

/**
 * Call the Ensemble API with the signed-in key (`Authorization: Bearer ens_…`).
 * Never call `fetch` directly from a screen; add a function in `src/api/hub`
 * or `src/api/node` and a query hook next to it.
 */
export async function apiFetch<T>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.space) headers['x-ensemble-space'] = options.space;

  const response = await fetch(`${config.apiUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  if (response.status === 401) useAuth.getState().signOut();

  const text = await response.text();
  const json: unknown = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    const err = (json ?? {}) as { error?: string; code?: string };
    throw new ApiError(response.status, err.error ?? `Request failed (${response.status})`, err.code, json);
  }
  return options.schema ? options.schema.parse(json) : (json as T);
}
