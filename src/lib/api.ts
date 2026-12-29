import { apiErrorSchema, type ErrorCode } from '@/shared';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'OFFLINE',
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

interface Options {
  body?: unknown;
  /** The same key sent twice makes one booking or payment, not two. */
  key?: string;
}

/** Calls this site's own API from the browser. The login travels in the cookie. */
export async function api<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { body, key }: Options = {},
): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(key && { 'idempotency-key': key }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError('OFFLINE', 'No connection.');
  });
  const text = await response.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiError('INTERNAL', 'Something went wrong.');
  }
  if (response.ok) return json as T;
  const error = apiErrorSchema.safeParse(json);
  if (error.success) throw new ApiError(error.data.code, error.data.message, error.data.fields);
  throw new ApiError('INTERNAL', 'Something went wrong.');
}

/** Sends a file straight to the storage, with the fields the server signed. */
export async function sendFile(
  target: { url: string; fields: Record<string, string> },
  file: Blob,
): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(target.fields)) form.append(name, value);
  form.append('file', file);
  const response = await fetch(target.url, { method: 'POST', body: form }).catch(() => {
    throw new ApiError('OFFLINE', 'No connection.');
  });
  if (!response.ok) throw new ApiError('FILE_INVALID', 'The file was not accepted.');
}
