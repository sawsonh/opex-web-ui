// @spec ADMIN-LAYER-001 — the domain layer: no React, HTTP, or outer layer.
export type SourceSystemId = 'github' | 'sonarqube' | 'jira' | 'pagerduty';

export interface SourceSystem {
  readonly id: SourceSystemId;
  /** The section heading, e.g. "GitHub repositories". */
  readonly label: string;
  readonly itemNoun: { readonly one: string; readonly other: string };
  /** Shown under the input, e.g. "Enter owner/name, such as acme/api." */
  readonly identifierHint: string;
  readonly identifierFormat: RegExp;
  /** GitHub names are case-insensitive; other identifiers are compared exactly. */
  readonly duplicatesIgnoreCase: boolean;
}

export const MAX_ITEMS_PER_SOURCE_SYSTEM = 10;
/** In code points, as the API limits it. */
export const MAX_IDENTIFIER_LENGTH = 200;

/** Every source system, in page order; formats are the API's. */
// @spec ADMIN-SET-005
export const SOURCE_SYSTEMS: readonly SourceSystem[] = [
  {
    id: 'github',
    label: 'GitHub repositories',
    itemNoun: { one: 'repository', other: 'repositories' },
    identifierHint: 'Enter owner/name, such as acme/api.',
    identifierFormat: /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/,
    duplicatesIgnoreCase: true,
  },
  {
    id: 'sonarqube',
    label: 'SonarQube projects',
    itemNoun: { one: 'project', other: 'projects' },
    identifierHint: 'Enter the project key, such as acme_api.',
    identifierFormat: /^[A-Za-z0-9_.:-]+$/,
    duplicatesIgnoreCase: false,
  },
  {
    id: 'jira',
    label: 'Jira projects',
    itemNoun: { one: 'project', other: 'projects' },
    identifierHint: 'Enter the project key, such as OPS.',
    identifierFormat: /^[A-Z][A-Z0-9_]+$/,
    duplicatesIgnoreCase: false,
  },
  {
    id: 'pagerduty',
    label: 'PagerDuty services',
    itemNoun: { one: 'service', other: 'services' },
    identifierHint: 'Enter the service ID, such as PX1Y2Z3.',
    identifierFormat: /^P[A-Z0-9]{6}$/,
    duplicatesIgnoreCase: false,
  },
];

/** Length in code points, as the API counts it. */
const codePoints = (text: string) => Array.from(text).length;

/** Why `identifier` can't be added to `listed`, or `null` when it can. */
// @spec ADMIN-EDIT-003
export function identifierProblem(
  system: SourceSystem,
  identifier: string,
  listed: readonly string[],
): string | null {
  if (identifier === '') return `Enter a ${system.itemNoun.one}.`;
  if (codePoints(identifier) > MAX_IDENTIFIER_LENGTH) {
    return `Use at most ${String(MAX_IDENTIFIER_LENGTH)} characters.`;
  }
  if (!system.identifierFormat.test(identifier)) {
    return `That isn't a valid ${system.itemNoun.one}. ${system.identifierHint}`;
  }
  const same = (other: string) =>
    system.duplicatesIgnoreCase
      ? other.toLowerCase() === identifier.toLowerCase()
      : other === identifier;
  if (listed.some(same)) return `${identifier} is already listed.`;
  return null;
}

/** The items in `before` that `after` no longer has, in `before`'s order. */
// @spec ADMIN-EDIT-006
export function removedItems(before: readonly string[], after: readonly string[]): string[] {
  return before.filter((key) => !after.includes(key));
}
