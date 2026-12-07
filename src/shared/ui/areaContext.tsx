import type { DateRange } from '../domain/dateRange';
import type { TenantId } from '../domain/tenantId';

/** What the shell gives the area it is showing. */
export interface AreaContext {
  /** The active tenant; `null` for a global area. */
  readonly tenantId: TenantId | null;
  /** The resolved date range; `null` for an area that does not use it. */
  readonly range: DateRange | null;
}

export function useAreaContext(): AreaContext {
  throw new Error('Not implemented');
}
