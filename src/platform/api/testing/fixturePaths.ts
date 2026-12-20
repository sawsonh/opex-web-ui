/**
 * A minimal API description in openapi-typescript's output shape, for API client tests
 * until the opex-web-api OAS snapshot exists.
 */
interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}
interface NoParameters {
  query?: never;
  header?: never;
  path?: never;
  cookie?: never;
}
interface TenantParameters {
  query?: never;
  header?: never;
  path: { tenantId: string };
  cookie?: never;
}
interface TenantRead {
  parameters: TenantParameters;
  requestBody?: never;
  responses: { 200: Json<{ value: number }> };
}

interface TenantQueryRead {
  parameters: {
    query?: { from?: string };
    header?: never;
    path: { tenantId: string };
    cookie?: never;
  };
  requestBody?: never;
  responses: { 200: Json<{ value: number }> };
}

export interface paths {
  '/access-requests': {
    post: {
      parameters: NoParameters;
      requestBody: { content: { 'application/json': { email: string } } };
      responses: { 202: Json<{ accepted: boolean }> };
    };
  };
  '/tenants/{tenantId}/code-quality/overview': { get: TenantRead };
  '/tenants/{tenantId}/code-quality/overview/export': { get: TenantRead };
  '/tenants/{tenantId}/insights/reports': { get: TenantQueryRead };
  '/tenants/{tenantId}/settings/github': {
    get: TenantRead;
    put: {
      parameters: TenantParameters;
      requestBody: { content: { 'application/json': { items: string[] } } };
      responses: { 200: Json<{ items: string[] }> };
    };
  };
  '/admin/tenants': {
    get: {
      parameters: NoParameters;
      requestBody?: never;
      responses: { 200: Json<{ items: string[] }> };
    };
  };
}
