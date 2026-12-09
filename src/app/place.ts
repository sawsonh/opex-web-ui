import { isTenantId, type TenantId } from '../shared/domain/tenantId';
import { travellingSearch } from './dateRangeQuery';

/** Where a pathname is, as far as the shell's top bar and navigation care. */
export type Place =
  | {
      readonly kind: 'tenant' | 'demo';
      /** `null` when the segment is not a well-formed tenant id. */
      readonly tenantId: TenantId | null;
      /** The area segment, if any. */
      readonly areaPath: string | null;
    }
  | { readonly kind: 'other'; readonly path: string };

export function placeOf(pathname: string): Place {
  const segments = pathname.split('/').slice(1);
  const [prefix, tenant, area, ...rest] = segments;
  if ((prefix === 't' || prefix === 'demo') && tenant !== undefined && rest.length === 0) {
    return {
      kind: prefix === 't' ? 'tenant' : 'demo',
      tenantId: isTenantId(tenant) ? tenant : null,
      areaPath: area === undefined || area === '' ? null : area,
    };
  }
  return { kind: 'other', path: pathname };
}

/** A place for a tenant: `/t/{tenantId}/{area}`, keeping the date range and granularity. */
export function placeFor(
  kind: 'tenant' | 'demo',
  tenantId: TenantId,
  areaPath: string | null,
  search: string,
): string {
  const prefix = kind === 'tenant' ? '/t' : '/demo';
  return `${prefix}/${tenantId}${areaPath === null ? '' : `/${areaPath}`}${travellingSearch(search)}`;
}
