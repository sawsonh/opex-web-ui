/**
 * Stands in for the generated types of `GET /v1/tenants` and `GET /v1/tenants/{tenantId}`
 * until the OAS snapshot exists; transcribed from opex-web-api's tenant-configuration LLD.
 * Delete it when generation lands.
 */
export interface TenantDto {
  id: string;
  name: string;
  type: 'DEMO' | 'CUSTOMER' | 'SANDBOX';
  created: unknown;
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}

export interface TenantPaths {
  '/tenants': {
    get: {
      parameters: {
        query?: { limit?: number; cursor?: string };
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: Json<{ items: TenantDto[]; nextCursor: string | null }> };
    };
  };
  '/tenants/{tenantId}': {
    get: {
      parameters: { query?: never; header?: never; path: { tenantId: string }; cookie?: never };
      requestBody?: never;
      responses: { 200: Json<TenantDto> };
    };
  };
}
