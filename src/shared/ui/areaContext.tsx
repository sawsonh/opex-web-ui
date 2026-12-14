import { createContext, useContext } from 'react';
import type { Capability } from '../domain/capability';
import type { CalendarDate, DateRange } from '../domain/dateRange';
import type { TenantId } from '../domain/tenantId';

/** What the shell gives the area it is showing. */
export interface AreaContext {
  /** The active tenant; `null` for a global area. */
  readonly tenantId: TenantId | null;
  /** The active tenant's name, or its id until the name has loaded; `null` for a global area. */
  readonly tenantName: string | null;
  /** The resolved date range; `null` for an area that does not use it. */
  readonly range: DateRange | null;
  /** The signed-in user's email; `null` in the `none` and `demo` states. */
  readonly signedInEmail: string | null;
  /** Today's date in the user's local time zone, from the shell's clock. */
  readonly today: CalendarDate;
  /** Whether the viewer has `capability` for the active tenant. Shows or hides; the API enforces. */
  readonly may: (capability: Capability) => boolean;
}

export const AreaContextProvider = createContext<AreaContext | null>(null);

export function useAreaContext(): AreaContext {
  const context = useContext(AreaContextProvider);
  if (context === null) throw new Error('useAreaContext is used outside an area.');
  return context;
}
