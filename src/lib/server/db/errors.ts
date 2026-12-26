type PgError = Error & { code?: string };

/** Drizzle wraps what the driver throws; the PostgreSQL error is at the end of the `cause` chain. */
function rootCause(error: unknown): unknown {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error && current.cause; depth++) current = current.cause;
  return current;
}

export function isUniqueViolation(error: unknown): boolean {
  return (rootCause(error) as PgError | null)?.code === '23505';
}

/**
 * One line for the log. Drizzle's own message lists the query parameters (e-mail, password hash), so it is never
 * used: only the driver's code and message.
 */
export function describeDbError(error: unknown): string {
  const cause = rootCause(error);
  if (!(cause instanceof Error)) return 'error desconocido';
  if (cause.message.startsWith('Failed query')) return 'la consulta ha fallado';
  const { code } = cause as PgError;
  return code ? `${code} ${cause.message}` : cause.message;
}
