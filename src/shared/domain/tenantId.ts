/** A tenant id: the tenant record's MongoDB ObjectId as 24 lowercase hexadecimal characters. */
export type TenantId = string;

const TENANT_ID = /^[0-9a-f]{24}$/;

export function isTenantId(value: unknown): value is TenantId {
  return typeof value === 'string' && TENANT_ID.test(value);
}
