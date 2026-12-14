import { describe, expect, it } from 'vitest';
import {
  MAX_IDENTIFIER_LENGTH,
  MAX_ITEMS_PER_SOURCE_SYSTEM,
  SOURCE_SYSTEMS,
  identifierProblem,
  removedItems,
  type SourceSystem,
  type SourceSystemId,
} from './sourceSystems';

function system(id: SourceSystemId): SourceSystem {
  const found = SOURCE_SYSTEMS.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`No ${id}`);
  return found;
}

// @spec ADMIN-SET-005
describe('the source-system registry', () => {
  it('declares GitHub, SonarQube, Jira, and PagerDuty, in that order, with their words', () => {
    expect(
      SOURCE_SYSTEMS.map(({ id, label, itemNoun, identifierHint }) => ({
        id,
        label,
        itemNoun,
        identifierHint,
      })),
    ).toEqual([
      {
        id: 'github',
        label: 'GitHub repositories',
        itemNoun: { one: 'repository', other: 'repositories' },
        identifierHint: 'Enter owner/name, such as acme/api.',
      },
      {
        id: 'sonarqube',
        label: 'SonarQube projects',
        itemNoun: { one: 'project', other: 'projects' },
        identifierHint: 'Enter the project key, such as acme_api.',
      },
      {
        id: 'jira',
        label: 'Jira projects',
        itemNoun: { one: 'project', other: 'projects' },
        identifierHint: 'Enter the project key, such as OPS.',
      },
      {
        id: 'pagerduty',
        label: 'PagerDuty services',
        itemNoun: { one: 'service', other: 'services' },
        identifierHint: 'Enter the service ID, such as PX1Y2Z3.',
      },
    ]);
    expect(MAX_ITEMS_PER_SOURCE_SYSTEM).toBe(10);
    expect(MAX_IDENTIFIER_LENGTH).toBe(200);
  });

  it.each([
    [
      'github',
      ['acme/api', 'Acme-Corp/web.app_2'],
      ['acme', 'acme/api/x', 'ac me/api', 'acme/api\n'],
    ],
    ['sonarqube', ['acme_api', 'org:acme.api-2'], ['acme api', 'acme/api']],
    ['jira', ['OPS', 'PAY_2'], ['ops', 'O', '2OPS']],
    ['pagerduty', ['PX1Y2Z3'], ['PX1Y2Z', 'px1y2z3', 'QX1Y2Z3', 'PX1Y2Z34']],
  ] as const)('checks %s identifiers against the API’s format', (id, valid, invalid) => {
    for (const identifier of valid) expect(system(id).identifierFormat.test(identifier)).toBe(true);
    for (const identifier of invalid) {
      expect(system(id).identifierFormat.test(identifier), identifier).toBe(false);
    }
  });
});

// @spec ADMIN-EDIT-003
describe('identifierProblem', () => {
  it('accepts a well-formed identifier that is not yet listed', () => {
    expect(identifierProblem(system('github'), 'acme/web', ['acme/api'])).toBeNull();
  });

  it('asks for an identifier when there is none', () => {
    expect(identifierProblem(system('github'), '', [])).toBe('Enter a repository.');
  });

  it('refuses one that is too long', () => {
    const long = `acme/${'a'.repeat(MAX_IDENTIFIER_LENGTH)}`;
    expect(identifierProblem(system('github'), long, [])).toBe('Use at most 200 characters.');
  });

  it('refuses one that does not match the format, saying what to enter', () => {
    expect(identifierProblem(system('github'), 'acme', [])).toBe(
      "That isn't a valid repository. Enter owner/name, such as acme/api.",
    );
    expect(identifierProblem(system('jira'), 'ops', [])).toBe(
      "That isn't a valid project. Enter the project key, such as OPS.",
    );
  });

  it('refuses a duplicate, ignoring case for GitHub only', () => {
    expect(identifierProblem(system('github'), 'Acme/API', ['acme/api'])).toBe(
      'Acme/API is already listed.',
    );
    expect(identifierProblem(system('sonarqube'), 'ACME', ['acme'])).toBeNull();
    expect(identifierProblem(system('sonarqube'), 'acme', ['acme'])).toBe(
      'acme is already listed.',
    );
  });
});

// @spec ADMIN-EDIT-006
describe('removedItems', () => {
  it('lists what the change removes, in the original order', () => {
    expect(removedItems(['a/1', 'a/2', 'a/3'], ['a/3', 'a/4'])).toEqual(['a/1', 'a/2']);
    expect(removedItems(['a/1'], ['a/1', 'a/2'])).toEqual([]);
  });
});
