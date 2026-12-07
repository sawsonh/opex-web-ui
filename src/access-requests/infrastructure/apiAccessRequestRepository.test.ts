import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../platform/api/createApiClient';
import type { SessionMode } from '../../shared/domain/session';
import type { AccessRequestDraft } from '../domain/accessRequest';
import { createAccessRequestRepository } from './apiAccessRequestRepository';
import type { AccessRequestPaths } from './apiPaths';

const API = 'http://localhost/v1';
const received: Request[] = [];
const server = setupServer();
server.events.on('request:start', ({ request }) => {
  received.push(request.clone());
});
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  received.length = 0;
});
afterAll(() => {
  server.close();
});

function repository(mode: SessionMode = 'signedIn') {
  return createAccessRequestRepository(
    createApiClient<AccessRequestPaths>({
      origin: 'http://localhost',
      credentials: {
        mode: () => mode,
        accessToken: () => Promise.resolve('admin-token'),
        tenantScope: () => ({ kind: 'all' }),
        sessionRejected: vi.fn(),
        demoRejected: vi.fn(),
      },
    }),
  );
}

const DRAFT: AccessRequestDraft = {
  email: 'dana@acme.example',
  name: 'Dana Smith',
  company: 'Acme',
  role: 'Engineering Manager',
  team: '',
  reason: 'We would like to see our metrics.',
  website: '',
};

const DTO = {
  id: '6b0480d6e2f81b78584bc4d6',
  email: 'dana@acme.example',
  name: 'Dana Smith',
  company: 'Acme',
  role: 'Engineering Manager',
  team: null,
  reason: 'We would like to see our metrics.',
  submittedAt: '2026-11-23T09:14:00Z',
};

// @spec ACCESS-FORM-005, ACCESS-FORM-003
describe('submitting an access request', () => {
  it.each(['none', 'demo', 'signedIn'] as const)(
    'posts every field, honeypot included, without Authorization in the %s state',
    async (mode) => {
      server.use(
        http.post(`${API}/access-requests`, () => HttpResponse.json(DTO, { status: 201 })),
      );

      await repository(mode).submit({ ...DRAFT, website: 'http://spam.example' });

      const [request] = received;
      expect(request?.method).toBe('POST');
      expect(request?.headers.get('authorization')).toBeNull();
      expect(await request?.json()).toEqual({ ...DRAFT, website: 'http://spam.example' });
    },
  );

  it('fails with the API’s validation errors', async () => {
    server.use(
      http.post(`${API}/access-requests`, () =>
        HttpResponse.json(
          { status: 400, errors: [{ pointer: '/email', code: 'INVALID_FORMAT', detail: 'Bad.' }] },
          { status: 400 },
        ),
      ),
    );
    await expect(repository('none').submit(DRAFT)).rejects.toMatchObject({
      kind: 'validation',
      details: { fieldErrors: { '/email': ['Bad.'] } },
    });
  });
});

// @spec ACCESS-LIST-003, ACCESS-LIST-008
describe('listing access requests', () => {
  it('asks for 25 non-spam requests from the start and maps them', async () => {
    server.use(
      http.get(`${API}/access-requests`, () =>
        HttpResponse.json({
          items: [DTO, { ...DTO, id: 'x', team: 'Payments' }],
          nextCursor: 'c2',
        }),
      ),
    );

    const page = await repository().list({ cursor: null, suspectedSpam: false });

    expect(page).toEqual({
      requests: [
        { ...DTO, team: null },
        { ...DTO, id: 'x', team: 'Payments' },
      ],
      nextCursor: 'c2',
    });
    const url = new URL(received[0]?.url ?? '');
    expect(Object.fromEntries(url.searchParams)).toEqual({ limit: '25', suspectedSpam: 'false' });
    expect(received[0]?.headers.get('authorization')).toBe('Bearer admin-token');
  });

  it('passes the cursor and the suspected-spam choice', async () => {
    server.use(
      http.get(`${API}/access-requests`, () => HttpResponse.json({ items: [], nextCursor: null })),
    );

    await expect(repository().list({ cursor: 'c2', suspectedSpam: true })).resolves.toEqual({
      requests: [],
      nextCursor: null,
    });
    const url = new URL(received[0]?.url ?? '');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      limit: '25',
      cursor: 'c2',
      suspectedSpam: 'true',
    });
  });
});
