import type { TenantId } from '../../shared/domain/tenantId';
import type { ListFilter } from '../domain/ticket';

export const improvementKeys = {
  lists: (tenantId: TenantId) => ['improvement', tenantId, 'list'] as const,
  list: (tenantId: TenantId, filter: ListFilter) =>
    ['improvement', tenantId, 'list', filter] as const,
  ticket: (tenantId: TenantId, ticketId: string) =>
    ['improvement', tenantId, 'ticket', ticketId] as const,
  actions: (tenantId: TenantId, ticketId: string) =>
    ['improvement', tenantId, 'actions', ticketId] as const,
  sourceItems: (tenantId: TenantId, area: string) =>
    ['improvement', tenantId, 'source-items', area] as const,
};

/** A ticket id as the API forms them: 24 lowercase hexadecimal characters. */
export const isTicketId = (value: string | null): value is string =>
  value !== null && /^[0-9a-f]{24}$/.test(value);

/** The `state` search parameter as a list filter; anything unknown is Open. */
export function listFilterOf(value: string | null): ListFilter {
  return value === 'CLOSED' || value === 'ALL' ? value : 'OPEN';
}

export const locale = () => navigator.language;

/** An API timestamp's day in the browser's time zone, e.g. "Nov 3, 2026". */
export function formatDay(iso: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(instant);
}

/** The search string with `changes` applied; `null` removes a parameter. */
export function searchWith(
  current: URLSearchParams,
  changes: Readonly<Record<string, string | null>>,
): string {
  const next = new URLSearchParams(current);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) next.delete(name);
    else next.set(name, value);
  }
  const text = next.toString();
  return text === '' ? '' : `?${text}`;
}
