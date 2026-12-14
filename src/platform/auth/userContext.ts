import type { Pool, TenantScope } from '../../shared/domain/session';
import { isTenantId, type TenantId } from '../../shared/domain/tenantId';

export type Role = 'opex-editor' | 'opex-admin';

export interface UserContext {
  readonly pool: Pool;
  /** The access token's `sub`; stable across email changes. */
  readonly userId: string;
  /** Display only. */
  readonly email: string;
  readonly role: Role | null;
  readonly tenants: TenantScope;
}

export type TokenSource =
  | { readonly pool: Pool; readonly accessToken: string; readonly idToken: string }
  | { readonly pool: Pool; readonly accessToken: string; readonly label: string };

type Claims = Readonly<Record<string, unknown>>;

const TENANT_GROUP_PREFIX = 'tenant-';

function decodePayload(token: string): Claims | null {
  try {
    const payload = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0));
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof claims === 'object' && claims !== null ? (claims as Claims) : null;
  } catch {
    return null;
  }
}

function groupsIn(claims: Claims): unknown[] {
  const groups = claims['cognito:groups'];
  return Array.isArray(groups) ? groups : [];
}

function tenantsIn(groups: readonly unknown[]): TenantId[] {
  const ids = groups
    .filter((group) => typeof group === 'string')
    .filter((group) => group.startsWith(TENANT_GROUP_PREFIX))
    .map((group) => group.slice(TENANT_GROUP_PREFIX.length))
    .filter(isTenantId);
  return [...new Set(ids)];
}

function displayName(source: TokenSource): string {
  if ('label' in source) return source.label;
  const email = decodePayload(source.idToken)?.email;
  return typeof email === 'string' ? email : '';
}

/** Reads tokens without verifying them; `null` when the access token is unreadable. */
// @spec AUTH-CLAIMS-001, AUTH-CLAIMS-002, AUTH-CLAIMS-003, AUTH-CLAIMS-004, AUTH-CLAIMS-005
// @spec AUTH-CLAIMS-007
export function userContextFrom(source: TokenSource): UserContext | null {
  const claims = decodePayload(source.accessToken);
  if (typeof claims?.sub !== 'string') return null;

  const identity = { pool: source.pool, userId: claims.sub, email: displayName(source) };
  if (source.pool === 'admin') {
    return { ...identity, role: 'opex-admin', tenants: { kind: 'all' } };
  }
  const groups = groupsIn(claims);
  return {
    ...identity,
    role: groups.includes('opex-editor') ? 'opex-editor' : null,
    tenants: { kind: 'listed', tenants: tenantsIn(groups) },
  };
}
