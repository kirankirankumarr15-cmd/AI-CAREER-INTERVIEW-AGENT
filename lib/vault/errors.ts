export interface SerializedError {
  name: string;
  message: string;
  code: string | null;
  details: string | null;
  hint: string | null;
  status: number | null;
  stack: string | null;
}

export function serializeError(err: unknown): SerializedError {
  if (!err || typeof err !== 'object') {
    return {
      name: 'Error',
      message: typeof err === 'string' && err ? err : 'Unknown error',
      code: null,
      details: null,
      hint: null,
      status: null,
      stack: null,
    };
  }

  const obj = err as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name
      ? obj.name
      : err instanceof Error
        ? err.name
        : 'SupabaseError';
  const message =
    typeof obj.message === 'string' && obj.message
      ? obj.message
      : err instanceof Error && err.message
        ? err.message
        : 'Unexpected error (no message provided)';
  const code =
    typeof obj.code === 'string' || typeof obj.code === 'number'
      ? String(obj.code)
      : null;
  const details = typeof obj.details === 'string' ? obj.details : null;
  const hint = typeof obj.hint === 'string' ? obj.hint : null;
  const status =
    typeof obj.status === 'number'
      ? obj.status
      : typeof obj.statusCode === 'string' || typeof obj.statusCode === 'number'
        ? Number(obj.statusCode) || null
        : null;
  const stack =
    process.env.NODE_ENV !== 'production' && typeof obj.stack === 'string'
      ? obj.stack
      : null;

  return { name, message, code, details, hint, status, stack };
}
