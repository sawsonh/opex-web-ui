import { describe, expect, it } from 'vitest';
import { describeCollection } from './collectionStatus';

const run = (latestStatus: string | null, failureReason: string | null = null) => ({
  latestStatus,
  failureReason,
  collectedThrough: null,
});

// @spec ADMIN-EDIT-011
describe('a GitHub item’s collection status', () => {
  it('says when it has never been collected', () => {
    expect(describeCollection('github', null)).toEqual({
      status: 'Not collected yet',
      reason: null,
      collectedThrough: null,
    });
    expect(describeCollection('github', run(null))?.status).toBe('Not collected yet');
  });

  it.each([
    ['COLLECTING', 'Collecting'],
    ['COLLECTED', 'Collecting'],
    ['AGGREGATING', 'Collecting'],
    ['AGGREGATED', 'Collected'],
    ['COLLECTION_FAILED', 'Failed; will retry'],
    ['AGGREGATION_FAILED', 'Failed; will retry'],
    ['COLLECTION_REJECTED', 'Collection failed'],
    ['AGGREGATION_REJECTED', 'Collection failed'],
    ['QUEUED_FOR_REPLAY', 'QUEUED_FOR_REPLAY'],
  ])('reads %s as "%s"', (status, words) => {
    expect(describeCollection('github', run(status))?.status).toBe(words);
  });

  it('gives the reason only for a failure that will not be retried', () => {
    expect(
      describeCollection('github', run('COLLECTION_REJECTED', 'Repository not found')),
    ).toMatchObject({ status: 'Collection failed', reason: 'Repository not found' });
    expect(describeCollection('github', run('COLLECTION_FAILED', 'Timed out'))?.reason).toBeNull();
  });
});

// @spec ADMIN-EDIT-012
describe('the last day collected', () => {
  it('is given as the API sends it', () => {
    expect(
      describeCollection('github', {
        latestStatus: 'AGGREGATED',
        failureReason: null,
        collectedThrough: '2026-11-22',
      })?.collectedThrough,
    ).toBe('2026-11-22');
  });

  it('and every other status is absent for source systems without a collector', () => {
    for (const system of ['sonarqube', 'jira', 'pagerduty'] as const) {
      expect(describeCollection(system, run('AGGREGATED'))).toBeNull();
      expect(describeCollection(system, null)).toBeNull();
    }
  });
});
