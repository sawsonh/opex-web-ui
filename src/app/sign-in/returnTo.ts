/** Backslashes and control characters, which browsers may rewrite into `//host`. */
function hasUnsafeCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (character === '\\' || code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** The `returnTo` path if it is safe to navigate to after sign-in; otherwise `null`. */
// @spec AUTH-SIGNIN-012
export function safeReturnTo(value: string | null, origin: string): string | null {
  if (value === null || !value.startsWith('/') || value.startsWith('//')) return null;
  if (hasUnsafeCharacter(value)) return null;
  try {
    return new URL(value, origin).origin === origin ? value : null;
  } catch {
    return null;
  }
}
