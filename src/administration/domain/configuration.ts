import type { CalendarDate } from '../../shared/domain/dateRange';
import type { SourceSystemId } from './sourceSystems';

/** An item's collection, from its latest run; `null` when it has never run. */
export interface ItemCollection {
  /** The latest run's status as the workers record it; an open set. */
  readonly latestStatus: string | null;
  readonly failureReason: string | null;
  readonly collectedThrough: CalendarDate | null;
}

export interface SourceItem {
  /** The identifier as stored. */
  readonly key: string;
  readonly collection: ItemCollection | null;
}

export interface SourceSystemConfiguration {
  readonly system: SourceSystemId;
  readonly items: readonly SourceItem[];
  /** The number of saves; 0 for a source system never saved. */
  readonly version: number;
}

export type TenantConfiguration = Readonly<Record<SourceSystemId, SourceSystemConfiguration>>;
