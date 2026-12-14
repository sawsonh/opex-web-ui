/**
 * Stands in for the generated types of the access-request endpoints until the OAS snapshot
 * exists; transcribed from opex-web-api's access-requests LLD. Delete it when generation lands.
 */
export interface AccessRequestDto {
  id: string;
  email: string;
  name: string;
  company: string;
  role: string;
  team: string | null;
  reason: string;
  submittedAt: string;
}

export interface AccessRequestBody {
  email: string;
  name: string;
  company: string;
  role: string;
  team?: string | null;
  reason: string;
  website?: string;
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}

export interface AccessRequestPaths {
  '/access-requests': {
    post: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never };
      requestBody: { content: { 'application/json': AccessRequestBody } };
      responses: { 201: Json<AccessRequestDto> };
    };
    get: {
      parameters: {
        query?: { limit?: number; cursor?: string; suspectedSpam?: boolean };
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: Json<{ items: AccessRequestDto[]; nextCursor: string | null }> };
    };
  };
}
