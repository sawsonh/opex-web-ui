function segment(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

/** An unsigned token with the given payload; nothing in the UI verifies signatures. */
export function fakeJwt(payload: Record<string, unknown>): string {
  return `${segment({ alg: 'none' })}.${segment(payload)}.signature`;
}
