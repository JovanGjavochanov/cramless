/**
 * What a runtime check of outside data returns: either the checked value, or
 * every problem that was found. A discriminated union on `ok`, so the value
 * can only be read after checking `result.ok`.
 */
export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };
