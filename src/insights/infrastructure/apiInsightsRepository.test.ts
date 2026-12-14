import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../platform/api/apiError';
import { createApiClient } from '../../platform/api/createApiClient';
import type { TenantId } from '../../shared/domain/tenantId';
import { InsightsPaused } from '../application/insightsRepository';
import { REPORT_PAGE_SIZE } from '../domain/report';
import { FINAL_SUMMARY, REPORT_ID, anomaly, reportDto, summaryDto } from '../testing/fixtures';
import { createInsightsRepository } from './apiInsightsRepository';

const TENANT = 'aaaaaaaaaaaaaaaaaaaaaaaa' as TenantId;
const INSIGHTS = `http://localhost/v1/tenants/${TENANT}/insights`;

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

function repository() {
  return createInsightsRepository(
    createApiClient<object>({
      origin: 'http://localhost',
      credentials: {
        mode: () => 'signedIn',
        accessToken: () => Promise.resolve('token'),
        tenantScope: () => ({ kind: 'all' }),
        sessionRejected: vi.fn(),
        demoRejected: vi.fn(),
      },
    }),
  );
}

const PAUSED = {
  type: 'urn:opex:problem:insights-paused',
  title: 'Insights are paused.',
  status: 409,
  detail: 'Insights are paused until 2027-01-01.',
  resumesOn: '2027-01-01',
};

// @spec INS-API-001
describe('reading a report', () => {
  it('maps every part the report has', async () => {
    server.use(
      http.get(`${INSIGHTS}/reports/${REPORT_ID}`, () =>
        HttpResponse.json({
          ...reportDto({
            status: 'FAILED',
            failure: {
              workflow: 'PUBLISH',
              step: null,
              kind: 'ACCESS_DENIED',
              reason: 'Denied',
              at: 'x',
            },
            paused: { resumesOn: '2027-01-01' },
            summary: FINAL_SUMMARY,
            feedback: [
              {
                anomalyId: 'a1',
                verdict: 'LEGITIMATE',
                answers: [{ questionId: 'q1', choiceId: null, otherText: 'Holidays' }],
              },
            ],
            canSubmitFeedback: false,
            canRerun: 'PUBLISH',
          }),
          unknownField: 'ignored',
        }),
      ),
    );
    const report = await repository().report(TENANT, REPORT_ID);
    expect(report).toEqual({
      id: REPORT_ID,
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      status: 'FAILED',
      failure: { workflow: 'PUBLISH', kind: 'ACCESS_DENIED', reason: 'Denied' },
      paused: { resumesOn: '2027-01-01' },
      metricSections: ['development_velocity'],
      anomalies: {
        development_velocity: { outcome: 'COMPLETED', failureReason: null, items: [anomaly()] },
      },
      summary: {
        overall: {
          outcome: 'COMPLETED',
          failureReason: null,
          executiveSummary: 'Delivery slowed in November.',
          healthStatus: 'WARNING',
          healthRationale: 'Cycle time rose in Development Velocity.',
          healthBasis: [],
        },
        sections: {
          development_velocity: {
            outcome: 'COMPLETED',
            failureReason: null,
            executiveSummary: 'Pull requests took longer to merge.',
            healthStatus: 'WARNING',
            healthRationale: 'PR Cycle Time rose 17%.',
            healthBasis: ['totalCycleTimeMinutes'],
          },
        },
      },
      feedback: {
        a1: {
          verdict: 'LEGITIMATE',
          answers: [{ questionId: 'q1', choiceId: null, otherText: 'Holidays' }],
        },
      },
      requestedAt: '2026-12-02T17:14:00Z',
      canSubmitFeedback: false,
      canRerun: 'PUBLISH',
    });
  });

  it('treats absent parts as not yet produced', async () => {
    const bare: Record<string, unknown> = { ...reportDto({ status: 'ANALYZING' }) };
    delete bare.metrics;
    delete bare.anomalies;
    server.use(http.get(`${INSIGHTS}/reports/${REPORT_ID}`, () => HttpResponse.json(bare)));
    const report = await repository().report(TENANT, REPORT_ID);
    expect(report).toMatchObject({
      metricSections: null,
      anomalies: null,
      summary: null,
      feedback: null,
    });
  });

  it('maps a failed section’s summary and anomalies with their reasons', async () => {
    server.use(
      http.get(`${INSIGHTS}/reports/${REPORT_ID}`, () =>
        HttpResponse.json(
          reportDto({
            anomalies: {
              test_coverage: { outcome: 'FAILED', failureReason: 'bad enum', items: [] },
            },
            summary: { sections: { test_coverage: { outcome: 'FAILED', failureReason: 'down' } } },
          }),
        ),
      ),
    );
    const report = await repository().report(TENANT, REPORT_ID);
    expect(report.anomalies?.test_coverage).toEqual({
      outcome: 'FAILED',
      failureReason: 'bad enum',
      items: [],
    });
    expect(report.summary).toEqual({
      overall: null,
      sections: {
        test_coverage: {
          outcome: 'FAILED',
          failureReason: 'down',
          executiveSummary: null,
          healthStatus: null,
          healthRationale: null,
          healthBasis: [],
        },
      },
    });
  });
});

// @spec INS-LIST-001, INS-LIST-002
describe('listing reports', () => {
  it('reads a page of 25, then the next by cursor', async () => {
    server.use(
      http.get(`${INSIGHTS}/reports`, ({ request }) =>
        HttpResponse.json({
          items: [summaryDto({ status: 'FINAL', healthStatus: 'WARNING' })],
          nextCursor: new URL(request.url).searchParams.has('cursor') ? null : 'next',
        }),
      ),
    );
    const first = await repository().reports(TENANT, null);
    expect(first).toEqual({
      items: [
        {
          id: REPORT_ID,
          periodStart: '2026-11-01',
          periodEnd: '2026-11-30',
          status: 'FINAL',
          paused: null,
          overallHealth: 'WARNING',
          requestedAt: '2026-12-02T17:14:00Z',
        },
      ],
      nextCursor: 'next',
    });
    await repository().reports(TENANT, 'next');
    expect(received.map((request) => new URL(request.url).search)).toEqual([
      `?limit=${String(REPORT_PAGE_SIZE)}`,
      `?limit=${String(REPORT_PAGE_SIZE)}&cursor=next`,
    ]);
  });
});

// @spec INS-PAUSE-001
describe('availability', () => {
  it('reads whether insights are paused', async () => {
    server.use(
      http.get(`${INSIGHTS}/availability`, () =>
        HttpResponse.json({ paused: true, resumesOn: '2027-01-01' }),
      ),
    );
    expect(await repository().availability(TENANT)).toEqual({
      paused: true,
      resumesOn: '2027-01-01',
    });
  });
});

// @spec INS-REQ-003, INS-FB-007, INS-RERUN-002
describe('writes', () => {
  it('request a report, submit feedback, and rerun, each answering with the report', async () => {
    server.use(
      http.post(`${INSIGHTS}/reports`, () =>
        HttpResponse.json(reportDto({ status: 'ANALYZING' }), { status: 201 }),
      ),
      http.post(`${INSIGHTS}/reports/${REPORT_ID}/feedback`, () =>
        HttpResponse.json(reportDto({ status: 'PUBLISHING' })),
      ),
      http.post(`${INSIGHTS}/reports/${REPORT_ID}/reruns`, () =>
        HttpResponse.json(reportDto({ status: 'ANALYZING' })),
      ),
    );
    const entries = [
      {
        anomalyId: 'a1',
        verdict: 'FALSE_FLAG' as const,
        answers: [{ questionId: 'q1', choiceId: 'c2' }],
      },
    ];
    expect((await repository().request(TENANT, '2026-11-01', '2026-11-30')).status).toBe(
      'ANALYZING',
    );
    expect((await repository().submitFeedback(TENANT, REPORT_ID, entries)).status).toBe(
      'PUBLISHING',
    );
    expect((await repository().rerun(TENANT, REPORT_ID, 'ANALYZE')).status).toBe('ANALYZING');
    expect(await Promise.all(received.map((request) => request.json()))).toEqual([
      { periodStart: '2026-11-01', periodEnd: '2026-11-30' },
      { entries },
      { workflow: 'ANALYZE' },
    ]);
  });
});

// @spec INS-PAUSE-003
describe('a paused refusal', () => {
  it('becomes InsightsPaused with its resume date', async () => {
    server.use(http.post(`${INSIGHTS}/reports`, () => HttpResponse.json(PAUSED, { status: 409 })));
    const failure: unknown = await repository()
      .request(TENANT, '2026-11-01', '2026-11-30')
      .catch((caught: unknown) => caught);
    expect(failure).toBeInstanceOf(InsightsPaused);
    expect(failure).toMatchObject({ resumesOn: '2027-01-01' });
  });

  it('while any other conflict passes through', async () => {
    server.use(
      http.post(`${INSIGHTS}/reports/${REPORT_ID}/reruns`, () =>
        HttpResponse.json(
          { type: 'urn:opex:problem:conflict', status: 409, title: 'Conflict' },
          { status: 409 },
        ),
      ),
    );
    const failure: unknown = await repository()
      .rerun(TENANT, REPORT_ID, 'PUBLISH')
      .catch((caught: unknown) => caught);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ kind: 'conflict' });
  });
});
