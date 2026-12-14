/** JSON with object keys sorted, so equal values compare equal whatever their key order. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner !== null && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
        )
      : inner,
  );
}

export function sameValues(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function sameShape(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b);
  return typeof a === typeof b && (a === null) === (b === null);
}

/** The values to keep in a draft: every top-level field except the omitted ones. */
export function draftOf(
  values: Readonly<Record<string, unknown>>,
  omitted: ReadonlySet<string>,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([name]) => !omitted.has(name)));
}

/**
 * The initial values with a stored draft laid over them: only top-level fields the initial
 * values have, of the same JSON shape, and not omitted. `null` when the draft is not an object.
 */
// @spec FORM-DRAFT-003, FORM-DRAFT-008
export function valuesFromDraft<Values extends Record<string, unknown>>(
  raw: string,
  initialValues: Values,
  omitted: ReadonlySet<string>,
): Values | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const draft = parsed as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...initialValues };
  for (const [name, initial] of Object.entries(initialValues)) {
    if (omitted.has(name) || !Object.hasOwn(draft, name)) continue;
    if (sameShape(draft[name], initial)) merged[name] = draft[name];
  }
  return merged as Values;
}
