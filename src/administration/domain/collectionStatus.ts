import type { CalendarDate } from '../../shared/domain/dateRange';
import type { ItemCollection } from './configuration';
import type { SourceSystemId } from './sourceSystems';

export interface CollectionDescription {
  /** "Collected", "Collection failed", … */
  readonly status: string;
  /** The run's failure reason, when it failed for good and the API gives one. */
  readonly reason: string | null;
  readonly collectedThrough: CalendarDate | null;
}

const WORDS: Readonly<Record<string, string>> = {
  COLLECTING: 'Collecting',
  COLLECTED: 'Collecting',
  AGGREGATING: 'Collecting',
  AGGREGATED: 'Collected',
  COLLECTION_FAILED: 'Failed; will retry',
  AGGREGATION_FAILED: 'Failed; will retry',
  COLLECTION_REJECTED: 'Collection failed',
  AGGREGATION_REJECTED: 'Collection failed',
};

const REJECTED = new Set(['COLLECTION_REJECTED', 'AGGREGATION_REJECTED']);

/** Source systems that have a collector, and so a collection status. */
const COLLECTED_SYSTEMS: readonly SourceSystemId[] = ['github'];

/** What an item's collection status says; `null` for a source system with no collector. */
// @spec ADMIN-EDIT-011, ADMIN-EDIT-012
export function describeCollection(
  system: SourceSystemId,
  collection: ItemCollection | null,
): CollectionDescription | null {
  if (!COLLECTED_SYSTEMS.includes(system)) return null;
  const status = collection?.latestStatus ?? null;
  return {
    status: status === null ? 'Not collected yet' : (WORDS[status] ?? status),
    reason: status !== null && REJECTED.has(status) ? (collection?.failureReason ?? null) : null,
    collectedThrough: collection?.collectedThrough ?? null,
  };
}
