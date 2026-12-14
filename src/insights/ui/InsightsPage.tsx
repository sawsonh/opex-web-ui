import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { dataFailureOf } from '../../platform/api/dataFailure';
import { isApiError } from '../../platform/api/apiError';
import { draftKey, Form, useFormsEnvironment } from '../../shared/forms';
import type { TenantId } from '../../shared/domain/tenantId';
import { useAreaContext } from '../../shared/ui/areaContext';
import { DataFailure } from '../../shared/ui/DataFailure';
import { formatCalendarDate } from '../../shared/ui/formatDate';
import { IN_PROGRESS_POLL_MS, type Report, type Workflow } from '../domain/report';
import { reportSectionKeys } from '../domain/sections';
import { isInProgress } from '../domain/wording';
import { useInsightsRepository } from '../infrastructure/apiInsightsRepository';
import {
  anomaliesInOrder,
  feedbackFormKey,
  FeedbackSubmit,
  useConfirmedSubmission,
  useFeedbackForm,
} from './FeedbackForm';
import { insightsKeys, isReportId, locale } from './insightsQueries';
import { ReportList, ReportsRegion } from './ReportList';
import { ReportView } from './ReportView';
import { RequestReportForm } from './RequestReportForm';
import { RerunButton } from './RerunButton';

interface Pause {
  readonly until: string | null;
  readonly reason: string | null;
  readonly onPaused: (resumesOn: string) => void;
}

/** The report with its feedback form, which needs the report's anomalies to exist. */
function FeedbackReport({
  tenantId,
  report,
  actions,
  pause,
  onSubmitted,
  onChanged,
}: {
  tenantId: TenantId;
  report: Report;
  actions: React.ReactNode;
  pause: Pause;
  onSubmitted: () => void;
  onChanged: () => void;
}) {
  const anomalies = anomaliesInOrder(report, reportSectionKeys(report));
  const form = useFeedbackForm({
    tenantId,
    report,
    anomalies,
    onSubmitted,
    onPaused: pause.onPaused,
    onChanged,
  });
  const { guarded, dialog } = useConfirmedSubmission(form, anomalies.length);
  return (
    <Form form={guarded}>
      <ReportView report={report} actions={actions} form={form}>
        <FeedbackSubmit
          form={guarded}
          anomalyCount={anomalies.length}
          pausedReason={pause.reason}
        />
      </ReportView>
      {dialog}
    </Form>
  );
}

/** A tenant's reports: the list, the chosen report, requests, feedback, and reruns. */
// @spec INS-AREA-003, INS-AREA-004, INS-AREA-005, INS-LIST-004, INS-LIST-005, INS-LIST-006
// @spec INS-PAUSE-001, INS-PAUSE-002, INS-PAUSE-005, INS-REQ-005
export default function InsightsPage() {
  const { tenantId, today, may } = useAreaContext();
  if (tenantId === null) throw new Error('Insights are shown only for a tenant.');
  const repository = useInsightsRepository();
  const queryClient = useQueryClient();
  const forms = useFormsEnvironment();
  const [searchParams, setSearchParams] = useSearchParams();
  const canRun = may('requestInsightsRun');
  const canGiveFeedback = may('giveAnomalyFeedback');

  const list = useInfiniteQuery({
    queryKey: insightsKeys.reports(tenantId),
    queryFn: ({ pageParam }) => repository.reports(tenantId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];

  const named = searchParams.get('report');
  const reportId = isReportId(named) ? named : (items[0]?.id ?? null);

  const report = useQuery({
    queryKey: insightsKeys.report(tenantId, reportId ?? '-'),
    queryFn: () => repository.report(tenantId, reportId ?? ''),
    enabled: reportId !== null,
    refetchInterval: (query) =>
      isInProgress(query.state.data?.status ?? '') ? IN_PROGRESS_POLL_MS : false,
  });

  const availability = useQuery({
    queryKey: insightsKeys.availability(tenantId),
    queryFn: () => repository.availability(tenantId),
    enabled: canRun,
    retry: false,
  });

  const [refusedUntil, setRefusedUntil] = useState<string | null>(null);
  // A notice belongs to the report it was given for, and isn't shown for another.
  const [noticeFor, setNoticeFor] = useState<{ reportId: string | null; text: string } | null>(
    null,
  );
  const [requesting, setRequesting] = useState(false);

  const pausedUntil =
    refusedUntil ?? (availability.data?.paused === true ? availability.data.resumesOn : null);
  const pauseMessage =
    pausedUntil === null
      ? null
      : `Insights are paused until ${formatCalendarDate(pausedUntil, locale())}. Reports can be read, but new runs and feedback wait until then.`;
  const pause: Pause = {
    until: pausedUntil,
    reason: pauseMessage === null ? null : 'Insights are paused.',
    onPaused: (resumesOn) => {
      setRefusedUntil(resumesOn);
      void queryClient.invalidateQueries({ queryKey: insightsKeys.availability(tenantId) });
    },
  };

  // The list follows the shown report's status, so its entry stays in step.
  const status = report.data?.status;
  const seen = useRef<{ id: string | null; status: string | undefined }>({
    id: null,
    status: undefined,
  });
  useEffect(() => {
    const previous = seen.current;
    seen.current = { id: reportId, status };
    if (previous.id === reportId && previous.status !== undefined && previous.status !== status) {
      void queryClient.invalidateQueries({ queryKey: insightsKeys.reports(tenantId) });
    }
  }, [reportId, status, queryClient, tenantId]);

  const notice = noticeFor !== null && noticeFor.reportId === reportId ? noticeFor.text : null;
  const setNotice = (text: string) => {
    setNoticeFor({ reportId, text });
  };

  const showReport = (next: Report) => {
    queryClient.setQueryData(insightsKeys.report(tenantId, next.id), next);
  };
  const reloadReport = () => {
    if (reportId === null) return;
    void queryClient.invalidateQueries({ queryKey: insightsKeys.report(tenantId, reportId) });
  };

  const onRerun = (next: Report, workflow: Workflow) => {
    showReport(next);
    if (workflow === 'ANALYZE' && forms.draftOwner !== null) {
      try {
        forms.storage.removeItem(draftKey(forms.draftOwner, tenantId, feedbackFormKey(next.id)));
      } catch {
        // A draft that can't be removed is discarded by the next sign-out.
      }
    }
  };

  const listFailure = list.isError ? dataFailureOf(list.error) : null;
  const reportNotFound = isApiError(report.error) && report.error.kind === 'notFound';
  const reportFailure = report.isError && !reportNotFound ? dataFailureOf(report.error) : null;
  const shown = report.data;

  const actions =
    shown !== undefined && canRun && shown.canRerun !== null ? (
      <RerunButton
        tenantId={tenantId}
        report={shown}
        workflow={shown.canRerun}
        disabled={pausedUntil !== null}
        onRerun={onRerun}
        onPaused={pause.onPaused}
        onNotice={setNotice}
      />
    ) : null;

  const feedbackOpen = shown !== undefined && shown.canSubmitFeedback && canGiveFeedback;

  return (
    <>
      <h1>Insights</h1>
      {canRun && pauseMessage !== null && (
        <p role="status" className="banner">
          {pauseMessage}
        </p>
      )}
      {notice !== null && <p role="status">{notice}</p>}
      <ReportsRegion>
        {list.data !== undefined ? (
          items.length === 0 ? (
            <p>No reports yet.</p>
          ) : (
            <ReportList
              items={items}
              shownId={shown?.id ?? reportId}
              hasOlder={list.hasNextPage}
              loadingOlder={list.isFetchingNextPage}
              onShowOlder={() => void list.fetchNextPage()}
            />
          )
        ) : listFailure !== null && !list.isFetching ? (
          <DataFailure failure={listFailure} onRetry={() => void list.refetch()} />
        ) : (
          <p role="status">Loading reports…</p>
        )}
        {canRun && (
          <button
            type="button"
            disabled={pausedUntil !== null}
            aria-expanded={requesting}
            onClick={() => {
              setRequesting(!requesting);
            }}
          >
            Request a report
          </button>
        )}
      </ReportsRegion>
      {canRun && requesting && (
        <RequestReportForm
          tenantId={tenantId}
          today={today}
          pausedReason={pause.reason}
          onPaused={pause.onPaused}
          onRequested={(created) => {
            showReport(created);
            setRequesting(false);
            void queryClient.invalidateQueries({ queryKey: insightsKeys.reports(tenantId) });
            setSearchParams({ report: created.id });
          }}
        />
      )}
      {reportNotFound ? (
        <p>
          This report doesn&apos;t exist. <Link to="?">Go to the newest report</Link>
        </p>
      ) : shown !== undefined ? (
        feedbackOpen ? (
          <FeedbackReport
            // A report whose anomalies change gets a new form: answers follow anomaly order.
            key={[
              shown.id,
              ...anomaliesInOrder(shown, reportSectionKeys(shown)).map((a) => a.anomalyId),
            ].join(':')}
            tenantId={tenantId}
            report={shown}
            actions={actions}
            pause={pause}
            onSubmitted={() => {
              setNotice('Feedback submitted. Publishing has started.');
            }}
            onChanged={() => {
              setNotice(
                "This report changed since you opened it, so your feedback wasn't submitted.",
              );
              reloadReport();
            }}
          />
        ) : (
          <ReportView report={shown} actions={actions} form={null} />
        )
      ) : reportFailure !== null && !report.isFetching ? (
        <DataFailure failure={reportFailure} onRetry={() => void report.refetch()} />
      ) : reportId !== null ? (
        <p role="status">Loading the report…</p>
      ) : null}
    </>
  );
}
