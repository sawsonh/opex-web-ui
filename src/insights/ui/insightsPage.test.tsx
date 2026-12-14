import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DEMO_D,
  INSIGHTS_AREA,
  TENANT_A,
  TEST_ORIGIN,
  editor,
  renderShell,
} from '../../test/renderShell';
import type { ReportDto, ReportSummaryDto } from '../infrastructure/apiPaths';
import {
  FINAL_SUMMARY,
  OLDER_ID,
  REPORT_ID,
  anomaly,
  reportDto,
  summaryDto,
} from '../testing/fixtures';

/** Matches text that contains `text`. */
const containing = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const NEW_ID = '6b0480d6e2f81b78584bc4d7';
/** Periods as `Intl` formats a range, with thin spaces around the dash. */
const PERIOD = 'Nov 1\u2009–\u200930, 2026';
const OLDER_PERIOD = 'Oct 1\u2009–\u200931, 2026';
const PAUSED_BANNER =
  'Insights are paused until Jan 1, 2027. Reports can be read, but new runs and feedback wait until then.';
const PAUSED_PROBLEM = {
  type: 'urn:opex:problem:insights-paused',
  title: 'Insights are paused.',
  status: 409,
  detail: 'Insights are paused until 2027-01-01.',
  resumesOn: '2027-01-01',
};
const CONFLICT = { type: 'urn:opex:problem:conflict', title: 'Conflict', status: 409 };
const FEEDBACK_QUESTION =
  "Submit feedback on 1 anomaly? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts.";

const OLDER: ReportDto = reportDto({
  id: OLDER_ID,
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  status: 'FINAL',
  summary: FINAL_SUMMARY,
  canSubmitFeedback: false,
  canRerun: 'PUBLISH',
  created: { subject: 'ed', pool: 'main', at: '2026-11-02T17:00:00Z' },
});

let list: ReportSummaryDto[] = [];
let olderPage: ReportSummaryDto[] | null = null;
const reports = new Map<string, ReportDto | (() => Response)>();
let availability: () => Response = () => HttpResponse.json({ paused: false, resumesOn: null });
let answerRequest: () => Response = () =>
  HttpResponse.json(reportDto({ id: NEW_ID, status: 'ANALYZING' }), { status: 201 });
let answerFeedback: () => Response = () =>
  HttpResponse.json(reportDto({ status: 'PUBLISHING', canSubmitFeedback: false, canRerun: null }));
let answerRerun: () => Response = () =>
  HttpResponse.json(
    reportDto({ status: 'ANALYZING', anomalies: {}, canSubmitFeedback: false, canRerun: null }),
  );
const posts: { path: string; body: unknown }[] = [];
const counts = { list: 0, availability: 0, report: 0 };

function reset() {
  list = [
    summaryDto(),
    summaryDto({
      id: OLDER_ID,
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      status: 'FINAL',
      healthStatus: 'HEALTHY',
    }),
  ];
  olderPage = null;
  reports.clear();
  reports.set(REPORT_ID, reportDto());
  reports.set(OLDER_ID, OLDER);
  reports.set(NEW_ID, reportDto({ id: NEW_ID, status: 'ANALYZING', anomalies: {} }));
  availability = () => HttpResponse.json({ paused: false, resumesOn: null });
  answerRequest = () =>
    HttpResponse.json(reportDto({ id: NEW_ID, status: 'ANALYZING', anomalies: {} }), {
      status: 201,
    });
  answerFeedback = () =>
    HttpResponse.json(
      reportDto({ status: 'PUBLISHING', canSubmitFeedback: false, canRerun: null }),
    );
  answerRerun = () =>
    HttpResponse.json(
      reportDto({ status: 'ANALYZING', anomalies: {}, canSubmitFeedback: false, canRerun: null }),
    );
  posts.length = 0;
  counts.list = 0;
  counts.availability = 0;
  counts.report = 0;
}
reset();

const INSIGHTS = `${TEST_ORIGIN}/v1/tenants/:tenantId/insights`;
const server = setupServer(
  http.get(`${TEST_ORIGIN}/v1/demo-tenants`, () =>
    HttpResponse.json({ items: [{ tenantId: DEMO_D, name: 'Demo Shop' }] }),
  ),
  http.get(`${INSIGHTS}/availability`, () => {
    counts.availability += 1;
    return availability();
  }),
  http.get(`${INSIGHTS}/reports`, ({ request }) => {
    counts.list += 1;
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor === 'older') return HttpResponse.json({ items: olderPage ?? [], nextCursor: null });
    return HttpResponse.json({ items: list, nextCursor: olderPage === null ? null : 'older' });
  }),
  http.get(`${INSIGHTS}/reports/:reportId`, ({ params }) => {
    counts.report += 1;
    const found = reports.get(String(params.reportId));
    if (found === undefined) return HttpResponse.json(null, { status: 404 });
    return typeof found === 'function' ? found() : HttpResponse.json(found);
  }),
  http.post(`${INSIGHTS}/reports`, async ({ request }) => {
    posts.push({ path: 'reports', body: await request.json() });
    return answerRequest();
  }),
  http.post(`${INSIGHTS}/reports/:reportId/feedback`, async ({ request }) => {
    posts.push({ path: 'feedback', body: await request.json() });
    return answerFeedback();
  }),
  http.post(`${INSIGHTS}/reports/:reportId/reruns`, async ({ request }) => {
    posts.push({ path: 'reruns', body: await request.json() });
    return answerRerun();
  }),
);
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  reset();
  vi.useRealTimers();
});
afterAll(() => {
  server.close();
});

function openInsights(search = '') {
  return renderShell({
    path: `/t/${TENANT_A}/insights${search}`,
    user: editor(),
    today: '2026-12-09',
    areas: [INSIGHTS_AREA],
  });
}

const reportView = (period = PERIOD) => screen.findByRole('region', { name: period });
const reportList = () => screen.findByRole('region', { name: 'Reports' });
const anomalyCard = (view: HTMLElement) =>
  within(view).findByRole('article', { name: 'PR Cycle Time · All repositories · Up' });

async function confirm(dialogName: string, button: string) {
  const dialog = await screen.findByRole('alertdialog', { name: dialogName });
  fireEvent.click(within(dialog).getByRole('button', { name: button }));
}

async function answerAll(
  shell: ReturnType<typeof openInsights>,
  card: HTMLElement,
  verdict: 'Legitimate issue' | 'False flag' = 'False flag',
) {
  const verdicts = within(card).getByRole('radiogroup', { name: 'Verdict' });
  await shell.user.click(within(verdicts).getByRole('radio', { name: verdict }));
  const question = within(card).getByRole('radiogroup', { name: 'Was the team short-staffed?' });
  await shell.user.click(within(question).getByRole('radio', { name: 'No' }));
}

// @spec INS-AREA-003
describe('choosing a report', () => {
  it('opens the newest report by default', async () => {
    openInsights();
    const view = await reportView();
    expect(within(view).getByText('Awaiting feedback')).toBeVisible();
  });

  it('opens the report the link names', async () => {
    openInsights(`?report=${OLDER_ID}`);
    expect(await reportView(OLDER_PERIOD)).toBeVisible();
    expect(screen.queryByRole('region', { name: PERIOD })).toBeNull();
  });

  it('ignores a malformed report id', async () => {
    openInsights('?report=not-an-id');
    expect(await reportView()).toBeVisible();
    await waitFor(() => {
      expect(counts.report).toBe(1);
    });
  });

  it('moves to another report from the list', async () => {
    const shell = openInsights();
    await reportView();
    await shell.user.click(within(await reportList()).getByRole('link', { name: /Oct 1\s–\s31/ }));
    expect(await reportView(OLDER_PERIOD)).toBeVisible();
    expect(shell.location()).toContain(`report=${OLDER_ID}`);
  });
});

// @spec INS-AREA-004
describe('a report that doesn’t exist', () => {
  it('says so and links to the newest report', async () => {
    const shell = openInsights(`?report=${'f'.repeat(24)}`);
    expect(await screen.findByText("This report doesn't exist.")).toBeVisible();
    await shell.user.click(screen.getByRole('link', { name: 'Go to the newest report' }));
    expect(await reportView()).toBeVisible();
  });
});

// @spec INS-AREA-002, INS-AREA-005
describe('insights in the demo', () => {
  it('shows the report read-only, without reading availability', async () => {
    reports.set(
      REPORT_ID,
      reportDto({ status: 'FINAL', summary: FINAL_SUMMARY, canRerun: 'PUBLISH' }),
    );
    renderShell({ path: `/demo/${DEMO_D}/insights`, today: '2026-12-09', areas: [INSIGHTS_AREA] });
    const view = await reportView();
    expect(within(view).getByText('Delivery slowed in November.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Request a report' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Rerun/ })).toBeNull();
    expect(counts.availability).toBe(0);
  });

  it('shows no feedback form even when feedback is open', async () => {
    renderShell({ path: `/demo/${DEMO_D}/insights`, today: '2026-12-09', areas: [INSIGHTS_AREA] });
    const view = await reportView();
    await anomalyCard(view);
    expect(within(view).queryByRole('radiogroup', { name: 'Verdict' })).toBeNull();
    expect(within(view).queryByRole('button', { name: 'Submit feedback' })).toBeNull();
  });
});

// @spec INS-LIST-001, INS-LIST-003
describe('the report list', () => {
  it('lists each report with its period, state, and request time; the shown one is current', async () => {
    list = [
      summaryDto(),
      summaryDto({
        id: OLDER_ID,
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
        status: 'FINAL',
        healthStatus: 'WARNING',
      }),
      summaryDto({
        id: NEW_ID,
        periodStart: '2026-09-01',
        periodEnd: '2026-09-30',
        status: 'FAILED',
        paused: { resumesOn: '2027-01-01' },
      }),
    ];
    openInsights();
    const region = await reportList();
    const links = await within(region).findAllByRole('link');
    expect(links).toHaveLength(3);
    // toHaveTextContent folds the thin spaces into ordinary ones.
    expect(links[0]).toHaveTextContent('Nov 1 – 30, 2026');
    expect(links[0]).toHaveTextContent('Awaiting feedback');
    expect(links[0]).toHaveTextContent('Dec 2, 2026, 9:14 AM');
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).toHaveTextContent('Warning');
    expect(links[1]).not.toHaveAttribute('aria-current');
    expect(links[2]).toHaveTextContent('Paused');
    expect(links[2]).toHaveAttribute('href', expect.stringContaining(`report=${NEW_ID}`));
  });
});

// @spec INS-LIST-002
describe('older reports', () => {
  it('load on request and append', async () => {
    olderPage = [summaryDto({ id: NEW_ID, periodStart: '2026-08-01', periodEnd: '2026-08-31' })];
    const shell = openInsights();
    const region = await reportList();
    await shell.user.click(
      await within(region).findByRole('button', { name: 'Show older reports' }),
    );
    await waitFor(() => {
      expect(within(region).getAllByRole('link')).toHaveLength(3);
    });
    expect(within(region).getAllByRole('link')[2]).toHaveTextContent('Aug 1 – 31, 2026');
    expect(within(region).queryByRole('button', { name: 'Show older reports' })).toBeNull();
  });
});

// @spec INS-LIST-004
describe('a tenant with no reports', () => {
  it('says so and offers the request form', async () => {
    list = [];
    openInsights();
    expect(await screen.findByText('No reports yet.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Request a report' })).toBeVisible();
  });
});

// @spec INS-LIST-006
describe('reads that fail', () => {
  it('show the list’s failure with a retry', async () => {
    server.use(http.get(`${INSIGHTS}/reports`, () => new HttpResponse(null, { status: 503 })));
    openInsights(`?report=${REPORT_ID}`);
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible();
    expect(await reportView()).toBeVisible();
  });

  it('show the report’s failure with a retry, keeping the list', async () => {
    reports.set(REPORT_ID, () => new HttpResponse(null, { status: 503 }));
    openInsights();
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible();
    expect(within(await reportList()).getAllByRole('link')).toHaveLength(2);
  });
});

// @spec INS-READ-001, INS-READ-004, INS-READ-006, INS-READ-010
describe('a published report', () => {
  it('shows its header, overall summary, and each section’s summary', async () => {
    openInsights(`?report=${OLDER_ID}`);
    const view = await reportView(OLDER_PERIOD);
    expect(within(view).getByText('Published')).toBeVisible();
    expect(within(view).getByText('Requested Nov 2, 2026, 9:00 AM')).toBeVisible();
    const overall = within(view).getByRole('region', { name: 'Overall' });
    expect(overall).toHaveTextContent('Warning');
    expect(overall).toHaveTextContent('Delivery slowed in November.');
    expect(overall).toHaveTextContent('Cycle time rose in Development Velocity.');
    const section = within(view).getByRole('region', { name: 'Development Velocity' });
    expect(section).toHaveTextContent('Warning');
    expect(section).toHaveTextContent('Pull requests took longer to merge.');
    expect(section).toHaveTextContent('PR Cycle Time rose 17%.');
    expect(section).toHaveTextContent('Based on: PR Cycle Time');
  });

  it('says when a summary couldn’t be written', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'FINAL',
        summary: {
          overall: { outcome: 'FAILED', failureReason: 'Model unavailable' },
          sections: { development_velocity: { outcome: 'FAILED', failureReason: 'Timed out' } },
        },
      }),
    );
    openInsights();
    const view = await reportView();
    expect(view).toHaveTextContent("The overall summary couldn't be written: Model unavailable");
    expect(view).toHaveTextContent("This section's summary couldn't be written: Timed out");
  });
});

// @spec INS-READ-005, INS-READ-006, INS-READ-007, INS-READ-011
describe('anomalies', () => {
  it('show the metric, scope, direction, observation, and suggestions', async () => {
    openInsights();
    const view = await reportView();
    const section = within(view).getByRole('region', { name: 'Development Velocity' });
    expect(section).toHaveTextContent('Not summarized yet.');
    const card = await anomalyCard(view);
    expect(card).toHaveTextContent('PR Cycle Time rose 17% to 32 hours.');
    expect(card).toHaveTextContent('Reviews waited on one reviewer.');
    expect(card).toHaveTextContent("Couldn't suggest one: Too little data to recommend one.");
  });

  it('name a project scope and an unknown section as given', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        anomalies: {
          support_health: {
            outcome: 'COMPLETED',
            items: [anomaly({ metric: 'mttaMinutes', scope: 'PX1Y2Z3', direction: 'DOWN' })],
          },
        },
      }),
    );
    openInsights();
    const view = await reportView();
    const section = within(view).getByRole('region', { name: 'Support health' });
    expect(
      within(section).getByRole('article', { name: 'mttaMinutes · PX1Y2Z3 · Down' }),
    ).toBeVisible();
  });
});

// @spec INS-READ-008
describe('a section’s anomaly analysis', () => {
  it('says when it failed, and when it flagged nothing', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        anomalies: {
          development_velocity: { outcome: 'COMPLETED', items: [] },
          test_coverage: { outcome: 'FAILED', failureReason: 'Invalid answer', items: [] },
        },
      }),
    );
    openInsights();
    const view = await reportView();
    expect(within(view).getByRole('region', { name: 'Development Velocity' })).toHaveTextContent(
      'No anomalies flagged.',
    );
    expect(within(view).getByRole('region', { name: 'Test coverage' })).toHaveTextContent(
      "Anomalies couldn't be analyzed for this section: Invalid answer",
    );
  });
});

// @spec INS-READ-009
describe('submitted feedback', () => {
  it('shows each anomaly’s verdict and answers', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'FINAL',
        canSubmitFeedback: false,
        feedback: [
          {
            anomalyId: 'a1',
            verdict: 'LEGITIMATE',
            answers: [{ questionId: 'q1', choiceId: null, otherText: 'Holidays' }],
          },
        ],
      }),
    );
    openInsights();
    const card = await anomalyCard(await reportView());
    expect(card).toHaveTextContent('Legitimate issue');
    expect(card).toHaveTextContent('Was the team short-staffed?');
    expect(card).toHaveTextContent('Other: Holidays');
  });

  it('shows a chosen answer by its text', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'PUBLISHING',
        canSubmitFeedback: false,
        feedback: [
          {
            anomalyId: 'a1',
            verdict: 'FALSE_FLAG',
            answers: [{ questionId: 'q1', choiceId: 'c1', otherText: null }],
          },
        ],
      }),
    );
    openInsights();
    const card = await anomalyCard(await reportView());
    expect(card).toHaveTextContent('False flag');
    expect(within(card).getByText('Yes')).toBeVisible();
  });
});

// @spec INS-READ-003
describe('a failed report', () => {
  it('shows which workflow failed and why, keeping an earlier summary', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'FAILED',
        failure: {
          workflow: 'PUBLISH',
          step: 'publish_summary',
          kind: 'ERROR',
          reason: 'Model error',
          at: 'x',
        },
        summary: FINAL_SUMMARY,
        canSubmitFeedback: false,
        canRerun: 'PUBLISH',
      }),
    );
    openInsights();
    const view = await reportView();
    expect(within(view).getByText('Publishing failed')).toBeVisible();
    expect(view).toHaveTextContent('Model error');
    expect(view).toHaveTextContent('Delivery slowed in November.');
  });

  it('shows a paused report’s resume date in place of the failure', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'FAILED',
        failure: {
          workflow: 'ANALYZE',
          step: null,
          kind: 'ACCESS_DENIED',
          reason: 'Denied',
          at: 'x',
        },
        paused: { resumesOn: '2027-01-01' },
        canSubmitFeedback: false,
      }),
    );
    openInsights();
    const view = await reportView();
    expect(view).toHaveTextContent('Paused by the monthly spending guard until Jan 1, 2027');
    expect(view).not.toHaveTextContent('Denied');
  });
});

// @spec INS-READ-002, INS-LIST-005
describe('a report in progress', () => {
  it('updates by itself every 10 seconds until it settles, and refreshes the list', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reports.set(
      REPORT_ID,
      reportDto({ status: 'ANALYZING', anomalies: {}, canSubmitFeedback: false, canRerun: null }),
    );
    openInsights();
    const view = await reportView();
    expect(within(view).getByText('Analyzing')).toBeVisible();
    expect(view).toHaveTextContent('This page updates by itself.');
    const listReads = counts.list;
    reports.set(REPORT_ID, reportDto());
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    // Feedback opens, so the report is shown anew inside its form.
    await waitFor(async () => {
      expect(within(await reportView()).getByText('Awaiting feedback')).toBeVisible();
    });
    await waitFor(() => {
      expect(counts.list).toBeGreaterThan(listReads);
    });
    const reads = counts.report;
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(counts.report).toBe(reads);
  });
});

// @spec INS-REQ-001, INS-REQ-003, INS-REQ-005
describe('requesting a report', () => {
  it('sends the chosen period and opens the new report', async () => {
    const shell = openInsights();
    await reportView();
    await shell.user.click(screen.getByRole('button', { name: 'Request a report' }));
    const form = await screen.findByRole('region', { name: 'Request a report' });
    await shell.user.click(within(form).getByRole('button', { name: 'Last 30 days' }));
    expect(within(form).getByLabelText('Start date')).toHaveValue('2026-11-10');
    expect(within(form).getByLabelText('End date')).toHaveValue('2026-12-09');
    const listReads = counts.list;
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    await waitFor(() => {
      expect(posts).toEqual([
        { path: 'reports', body: { periodStart: '2026-11-10', periodEnd: '2026-12-09' } },
      ]);
    });
    await waitFor(() => {
      expect(shell.location()).toContain(`report=${NEW_ID}`);
    });
    // The new report's view replaces the old one once its details arrive.
    await waitFor(() => {
      expect(
        within(screen.getByRole('region', { name: PERIOD })).getByText('Analyzing'),
      ).toBeVisible();
    });
    expect(counts.list).toBeGreaterThan(listReads);
  });

  it('offers last 7 days and custom dates', async () => {
    const shell = openInsights();
    await shell.user.click(await screen.findByRole('button', { name: 'Request a report' }));
    const form = await screen.findByRole('region', { name: 'Request a report' });
    await shell.user.click(within(form).getByRole('button', { name: 'Last 7 days' }));
    expect(within(form).getByLabelText('Start date')).toHaveValue('2026-12-03');
    fireEvent.change(within(form).getByLabelText('Start date'), {
      target: { value: '2026-11-01' },
    });
    fireEvent.change(within(form).getByLabelText('End date'), { target: { value: '2026-11-30' } });
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    await waitFor(() => {
      expect(posts[0]?.body).toEqual({ periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    });
  });
});

// @spec INS-REQ-002
describe('a period the rules refuse', () => {
  it('is explained and not sent', async () => {
    const shell = openInsights();
    await shell.user.click(await screen.findByRole('button', { name: 'Request a report' }));
    const form = await screen.findByRole('region', { name: 'Request a report' });
    fireEvent.change(within(form).getByLabelText('Start date'), {
      target: { value: '2026-10-01' },
    });
    fireEvent.change(within(form).getByLabelText('End date'), { target: { value: '2026-12-08' } });
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    expect(
      await within(form).findByText('Choose at most 60 days.', { exact: false }),
    ).toBeVisible();
    fireEvent.change(within(form).getByLabelText('End date'), { target: { value: '2026-12-10' } });
    fireEvent.change(within(form).getByLabelText('Start date'), {
      target: { value: '2026-12-01' },
    });
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    await waitFor(() => {
      expect(within(form).getByLabelText('End date')).toHaveAccessibleDescription(
        containing('Choose an end no later than today.'),
      );
    });
    expect(posts).toEqual([]);
  });
});

// @spec INS-REQ-004
describe('a period the API refuses', () => {
  it('shows the API’s reason on the end date', async () => {
    answerRequest = () =>
      HttpResponse.json(
        {
          type: 'urn:opex:problem:validation',
          title: 'The request is not valid.',
          status: 400,
          errors: [
            {
              pointer: '/periodEnd',
              code: 'OUT_OF_RANGE',
              detail: 'Data is available through 2026-12-07.',
            },
          ],
        },
        { status: 400 },
      );
    const shell = openInsights();
    await shell.user.click(await screen.findByRole('button', { name: 'Request a report' }));
    const form = await screen.findByRole('region', { name: 'Request a report' });
    await shell.user.click(within(form).getByRole('button', { name: 'Last 7 days' }));
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    await waitFor(() => {
      expect(within(form).getByLabelText('End date')).toHaveAccessibleDescription(
        containing('Data is available through 2026-12-07.'),
      );
    });
  });
});

// @spec INS-FB-001, INS-FB-002
describe('the feedback form', () => {
  it('asks a verdict and each question, and the RCA only for a legitimate issue', async () => {
    const shell = openInsights();
    const card = await anomalyCard(await reportView());
    expect(within(card).getByRole('radiogroup', { name: 'Verdict' })).toBeVisible();
    const question = within(card).getByRole('radiogroup', { name: 'Was the team short-staffed?' });
    expect(within(question).getAllByRole('radio')).toHaveLength(3);
    for (const choice of ['Yes', 'No', 'Other']) {
      expect(within(question).getByRole('radio', { name: choice })).toBeVisible();
    }
    expect(within(card).queryByLabelText('Root cause')).toBeNull();
    await shell.user.click(within(card).getByRole('radio', { name: 'Legitimate issue' }));
    expect(within(card).getByLabelText('Root cause')).toBeVisible();
    expect(within(card).getByLabelText('Action item')).toBeVisible();
    await shell.user.click(within(question).getByRole('radio', { name: 'Other' }));
    expect(within(card).getByLabelText('Your answer')).toBeVisible();
  });
});

// @spec INS-FB-003
describe('incomplete feedback', () => {
  it('marks what’s missing and sends nothing', async () => {
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await waitFor(() => {
      expect(within(card).getByRole('radiogroup', { name: 'Verdict' })).toHaveAccessibleDescription(
        containing('Choose a verdict'),
      );
    });
    expect(
      within(card).getByRole('radiogroup', { name: 'Was the team short-staffed?' }),
    ).toHaveAccessibleDescription(containing('Answer this question'));
    await shell.user.click(within(card).getByRole('radio', { name: 'Legitimate issue' }));
    await shell.user.click(within(card).getByRole('radio', { name: 'Other' }));
    await shell.user.type(within(card).getByLabelText('Your answer'), '   ');
    await shell.user.type(within(card).getByLabelText('Root cause'), '  ');
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await waitFor(() => {
      expect(within(card).getByLabelText('Root cause')).toHaveAccessibleDescription(
        containing('Write the root cause'),
      );
    });
    expect(within(card).getByLabelText('Your answer')).toHaveAccessibleDescription(
      containing('Enter your answer'),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(posts).toEqual([]);
  });

  it('marks an action item over 200 characters', async () => {
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await answerAll(shell, card, 'Legitimate issue');
    await shell.user.type(within(card).getByLabelText('Root cause'), 'One reviewer.');
    fireEvent.change(within(card).getByLabelText('Action item'), {
      target: { value: 'a'.repeat(201) },
    });
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await waitFor(() => {
      expect(within(card).getByLabelText('Action item')).toHaveAccessibleDescription(
        containing('1 character over the limit'),
      );
    });
    expect(posts).toEqual([]);
  });
});

// @spec INS-FB-004
describe('the suggestions', () => {
  it('are copied into the write-up only on request, and only when determined', async () => {
    const shell = openInsights();
    const card = await anomalyCard(await reportView());
    await shell.user.click(within(card).getByRole('radio', { name: 'Legitimate issue' }));
    expect(within(card).getByLabelText('Root cause')).toHaveValue('');
    expect(within(card).queryByRole('button', { name: 'Use the suggested action' })).toBeNull();
    await shell.user.click(
      within(card).getByRole('button', { name: 'Use the suggested root cause' }),
    );
    expect(within(card).getByLabelText('Root cause')).toHaveValue(
      'Reviews waited on one reviewer.',
    );
  });
});

// @spec INS-FB-005, INS-FB-007, INS-FB-009
describe('submitting feedback', () => {
  it('confirms, sends every anomaly’s entry, and shows publishing', async () => {
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await answerAll(shell, card, 'Legitimate issue');
    await shell.user.type(within(card).getByLabelText('Root cause'), ' One reviewer. ');
    await shell.user.type(within(card).getByLabelText('Action item'), 'Add a reviewer');
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await confirm(FEEDBACK_QUESTION, 'Submit');
    await waitFor(() => {
      expect(posts).toEqual([
        {
          path: 'feedback',
          body: {
            entries: [
              {
                anomalyId: 'a1',
                verdict: 'LEGITIMATE',
                answers: [{ questionId: 'q1', choiceId: 'c2' }],
                rca: 'One reviewer.',
                action: { title: 'Add a reviewer' },
              },
            ],
          },
        },
      ]);
    });
    expect(await screen.findByText('Feedback submitted. Publishing has started.')).toBeVisible();
    expect(within(await reportView()).getByText('Publishing')).toBeVisible();
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    const shell = openInsights();
    const view = await reportView();
    await answerAll(shell, await anomalyCard(view));
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await confirm(FEEDBACK_QUESTION, 'Cancel');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(posts).toEqual([]);
  });
});

// @spec INS-FB-006
describe('a report with no anomalies', () => {
  it('publishes without a confirmation', async () => {
    reports.set(
      REPORT_ID,
      reportDto({ anomalies: { development_velocity: { outcome: 'COMPLETED', items: [] } } }),
    );
    const shell = openInsights();
    const view = await reportView();
    expect(
      within(view).getByText(
        'No anomalies were flagged. Publishing writes the executive summaries.',
      ),
    ).toBeVisible();
    await shell.user.click(within(view).getByRole('button', { name: 'Publish report' }));
    await waitFor(() => {
      expect(posts).toEqual([{ path: 'feedback', body: { entries: [] } }]);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// @spec INS-FB-008
describe('feedback the API rejects', () => {
  it('shows each error on its field and keeps every value', async () => {
    answerFeedback = () =>
      HttpResponse.json(
        {
          type: 'urn:opex:problem:validation',
          status: 400,
          title: 'The request is not valid.',
          errors: [
            {
              pointer: '/entries/0/rca',
              code: 'TOO_LONG',
              detail: 'Must be at most 4000 characters.',
            },
          ],
        },
        { status: 400 },
      );
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await answerAll(shell, card, 'Legitimate issue');
    await shell.user.type(within(card).getByLabelText('Root cause'), 'One reviewer.');
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await confirm(FEEDBACK_QUESTION, 'Submit');
    await waitFor(() => {
      expect(within(card).getByLabelText('Root cause')).toHaveAccessibleDescription(
        containing('Must be at most 4000 characters.'),
      );
    });
    expect(within(card).getByLabelText('Root cause')).toHaveValue('One reviewer.');
  });
});

// @spec INS-FB-010
describe('feedback on a report that moved on', () => {
  it('reloads the report, keeps the draft, and says why', async () => {
    answerFeedback = () => HttpResponse.json(CONFLICT, { status: 409 });
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await answerAll(shell, card, 'Legitimate issue');
    await shell.user.type(within(card).getByLabelText('Root cause'), 'One reviewer.');
    const reads = counts.report;
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await confirm(FEEDBACK_QUESTION, 'Submit');
    expect(
      await screen.findByText(
        "This report changed since you opened it, so your feedback wasn't submitted.",
      ),
    ).toBeVisible();
    await waitFor(() => {
      expect(counts.report).toBeGreaterThan(reads);
    });
    expect(within(card).getByLabelText('Root cause')).toHaveValue('One reviewer.');
  });
});

// @spec INS-FB-011
describe('the feedback draft', () => {
  it('is kept under the report’s form key', async () => {
    const shell = openInsights();
    const card = await anomalyCard(await reportView());
    await shell.user.click(within(card).getByRole('radio', { name: 'Legitimate issue' }));
    await shell.user.type(within(card).getByLabelText('Root cause'), 'Draft cause');
    await waitFor(() => {
      expect(
        shell.draftStorage.getItem(
          `opex:draft:user-editor:${TENANT_A}:insights-feedback/${REPORT_ID}`,
        ),
      ).toContain('Draft cause');
    });
  });
});

// @spec INS-RERUN-001, INS-RERUN-002, INS-RERUN-003
describe('reruns', () => {
  it('rerun publishing on a published report after confirming', async () => {
    reports.set(
      REPORT_ID,
      reportDto({
        status: 'FINAL',
        summary: FINAL_SUMMARY,
        canSubmitFeedback: false,
        canRerun: 'PUBLISH',
      }),
    );
    answerRerun = () =>
      HttpResponse.json(
        reportDto({ status: 'PUBLISHING', canSubmitFeedback: false, canRerun: null }),
      );
    const shell = openInsights();
    const view = await reportView();
    await shell.user.click(within(view).getByRole('button', { name: 'Rerun publishing' }));
    await confirm("Rerun publishing? It replaces this report's executive summaries.", 'Rerun');
    await waitFor(() => {
      expect(posts).toEqual([{ path: 'reruns', body: { workflow: 'PUBLISH' } }]);
    });
    expect(await within(view).findByText('Publishing')).toBeVisible();
    expect(within(view).queryByRole('button', { name: /Rerun/ })).toBeNull();
  });

  it('rerun the analysis, discarding the feedback draft', async () => {
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await shell.user.click(within(card).getByRole('radio', { name: 'Legitimate issue' }));
    await shell.user.type(within(card).getByLabelText('Root cause'), 'Draft cause');
    const key = `opex:draft:user-editor:${TENANT_A}:insights-feedback/${REPORT_ID}`;
    await waitFor(() => {
      expect(shell.draftStorage.getItem(key)).not.toBeNull();
    });
    await shell.user.click(within(view).getByRole('button', { name: 'Rerun analysis' }));
    await confirm(
      "Rerun the analysis? It replaces this report's figures and anomalies, and any feedback you've started is discarded.",
      'Rerun',
    );
    // The report leaves its feedback form, so it's shown anew.
    await waitFor(async () => {
      expect(within(await reportView()).getByText('Analyzing')).toBeVisible();
    });
    await waitFor(() => {
      expect(shell.draftStorage.getItem(key)).toBeNull();
    });
  });

  it('send nothing when cancelled', async () => {
    const shell = openInsights();
    const view = await reportView();
    await shell.user.click(within(view).getByRole('button', { name: 'Rerun analysis' }));
    const dialog = await screen.findByRole('alertdialog');
    await shell.user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(posts).toEqual([]);
  });
});

// @spec INS-RERUN-004
describe('a rerun of a report that moved on', () => {
  it('reloads the report and says why', async () => {
    answerRerun = () => HttpResponse.json(CONFLICT, { status: 409 });
    const shell = openInsights();
    const view = await reportView();
    const reads = counts.report;
    await shell.user.click(within(view).getByRole('button', { name: 'Rerun analysis' }));
    await confirm(
      "Rerun the analysis? It replaces this report's figures and anomalies, and any feedback you've started is discarded.",
      'Rerun',
    );
    expect(await screen.findByText('This report changed since you opened it.')).toBeVisible();
    await waitFor(() => {
      expect(counts.report).toBeGreaterThan(reads);
    });
  });
});

// @spec INS-PAUSE-001, INS-PAUSE-004
describe('paused insights', () => {
  it('are announced, and every run and submission waits', async () => {
    availability = () => HttpResponse.json({ paused: true, resumesOn: '2027-01-01' });
    openInsights();
    expect(await screen.findByText(PAUSED_BANNER)).toBeVisible();
    const view = await reportView();
    expect(screen.getByRole('button', { name: 'Request a report' })).toBeDisabled();
    expect(within(view).getByRole('button', { name: 'Rerun analysis' })).toBeDisabled();
    expect(within(view).getByRole('button', { name: 'Submit feedback' })).toBeDisabled();
  });
});

// @spec INS-PAUSE-005
describe('availability that can’t be read', () => {
  it('leaves insights usable, with no message', async () => {
    availability = () => new HttpResponse(null, { status: 503 });
    openInsights();
    const view = await reportView();
    await waitFor(() => {
      expect(counts.availability).toBeGreaterThan(0);
    });
    expect(within(view).getByRole('button', { name: 'Rerun analysis' })).toBeEnabled();
    expect(screen.queryByText(/Insights are paused/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });
});

// @spec INS-PAUSE-002
describe('a write refused as paused', () => {
  it('shows the pause, rereads availability, and keeps the feedback', async () => {
    answerFeedback = () => HttpResponse.json(PAUSED_PROBLEM, { status: 409 });
    const shell = openInsights();
    const view = await reportView();
    const card = await anomalyCard(view);
    await answerAll(shell, card, 'Legitimate issue');
    await shell.user.type(within(card).getByLabelText('Root cause'), 'One reviewer.');
    const availabilityReads = counts.availability;
    await shell.user.click(within(view).getByRole('button', { name: 'Submit feedback' }));
    await confirm(FEEDBACK_QUESTION, 'Submit');
    expect(await screen.findByText(PAUSED_BANNER)).toBeVisible();
    await waitFor(() => {
      expect(counts.availability).toBeGreaterThan(availabilityReads);
    });
    expect(within(card).getByLabelText('Root cause')).toHaveValue('One reviewer.');
  });

  it('shows the pause for a refused request', async () => {
    answerRequest = () => HttpResponse.json(PAUSED_PROBLEM, { status: 409 });
    const shell = openInsights();
    await shell.user.click(await screen.findByRole('button', { name: 'Request a report' }));
    const form = await screen.findByRole('region', { name: 'Request a report' });
    await shell.user.click(within(form).getByRole('button', { name: 'Last 7 days' }));
    await shell.user.click(within(form).getByRole('button', { name: 'Request report' }));
    expect(await screen.findByText(PAUSED_BANNER)).toBeVisible();
  });
});
