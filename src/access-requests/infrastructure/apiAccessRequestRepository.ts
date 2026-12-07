import { useMemo } from 'react';
import { useApiClient } from '../../platform/api/apiClientContext';
import type { ApiClient } from '../../platform/api/createApiClient';
import type { AccessRequestRepository } from '../application/accessRequestRepository';
import type { AccessRequest } from '../domain/accessRequest';
import type { AccessRequestDto, AccessRequestPaths } from './apiPaths';

export const ACCESS_REQUEST_PAGE_SIZE = 25;

function requestOf(dto: AccessRequestDto): AccessRequest {
  return {
    id: dto.id,
    email: dto.email,
    name: dto.name,
    company: dto.company,
    role: dto.role,
    team: dto.team,
    reason: dto.reason,
    submittedAt: dto.submittedAt,
  };
}

/** Access requests over the API client. */
// @spec ACCESS-FORM-003, ACCESS-FORM-005, ACCESS-LIST-003, ACCESS-LIST-008
export function createAccessRequestRepository(
  api: ApiClient<AccessRequestPaths>,
): AccessRequestRepository {
  return {
    async submit(draft) {
      // The API client sends this one request without Authorization in every session state.
      await api.call(api.client.POST('/access-requests', { body: { ...draft } }));
    },
    async list({ cursor, suspectedSpam }) {
      const query =
        cursor === null
          ? { limit: ACCESS_REQUEST_PAGE_SIZE, suspectedSpam }
          : { limit: ACCESS_REQUEST_PAGE_SIZE, cursor, suspectedSpam };
      const page = await api.call(api.client.GET('/access-requests', { params: { query } }));
      return { requests: page.items.map(requestOf), nextCursor: page.nextCursor };
    },
  };
}

export function useAccessRequestRepository(): AccessRequestRepository {
  const api = useApiClient<AccessRequestPaths>();
  return useMemo(() => createAccessRequestRepository(api), [api]);
}
