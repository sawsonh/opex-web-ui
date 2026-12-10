import { useId, type ReactNode } from 'react';
import {
  formatCalendarDate,
  formatCalendarDateRange,
  formatInstant,
} from '../../shared/ui/formatDate';
import type { Anomaly, Report, SubmittedFeedback, SummaryPart } from '../domain/report';
import { metricTitle, reportSectionKeys, scopeLabel, sectionTitle } from '../domain/sections';
import { healthLabel, isInProgress, reportStatusLabel } from '../domain/wording';
import { AnomalyQuestions, type FeedbackForm } from './FeedbackForm';
import { locale } from './insightsQueries';

function Region({
  title,
  level,
  className,
  children,
}: {
  title: string;
  level: 2 | 3;
  className?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={headingId} className={className}>
      <Heading id={headingId}>{title}</Heading>
      {children}
    </section>
  );
}

/** A health status in words, with a marker shaped by status so color is never the only cue. */
// @spec INS-READ-010
function Health({ status }: { status: string }) {
  return (
    <p className={`health health-${status.toLowerCase()}`}>
      <span aria-hidden="true" className="health-marker" />
      {healthLabel(status)}
    </p>
  );
}

function SummaryBody({ part, failedText }: { part: SummaryPart; failedText: string }) {
  if (part.outcome === 'FAILED') return <p>{`${failedText}: ${part.failureReason ?? ''}`}</p>;
  return (
    <>
      {part.healthStatus !== null && <Health status={part.healthStatus} />}
      {part.executiveSummary !== null && <p>{part.executiveSummary}</p>}
      {part.healthRationale !== null && <p>{part.healthRationale}</p>}
    </>
  );
}

const DIRECTIONS: Readonly<Record<string, string>> = { UP: 'Up', DOWN: 'Down' };

function Suggestion({
  label,
  determined,
  text,
}: {
  label: string;
  determined: boolean;
  text: string;
}) {
  return <p>{determined ? `${label}: ${text}` : `${label}: Couldn't suggest one: ${text}`}</p>;
}

function Submitted({ anomaly, feedback }: { anomaly: Anomaly; feedback: SubmittedFeedback }) {
  return (
    <dl className="submitted-feedback">
      <dt>Verdict</dt>
      <dd>{feedback.verdict === 'LEGITIMATE' ? 'Legitimate issue' : 'False flag'}</dd>
      {feedback.answers.map((answer) => {
        const question = anomaly.questionnaire.find((q) => q.questionId === answer.questionId);
        const choice = question?.choices.find((c) => c.choiceId === answer.choiceId);
        return (
          <div key={answer.questionId}>
            <dt>{question?.question ?? answer.questionId}</dt>
            <dd>
              {answer.otherText !== null
                ? `Other: ${answer.otherText}`
                : (choice?.text ?? answer.choiceId ?? '')}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

// @spec INS-READ-007, INS-READ-009
function AnomalyCard({
  sectionKey,
  anomaly,
  feedback,
  form,
  index,
}: {
  sectionKey: string;
  anomaly: Anomaly;
  feedback: SubmittedFeedback | undefined;
  form: FeedbackForm | null;
  index: number;
}) {
  const headingId = useId();
  const title = [
    metricTitle(sectionKey, anomaly.metric),
    scopeLabel(sectionKey, anomaly.scope),
    DIRECTIONS[anomaly.direction] ?? anomaly.direction,
  ].join(' · ');
  return (
    <article aria-labelledby={headingId} className="anomaly">
      <h4 id={headingId}>{title}</h4>
      <p>{anomaly.observation}</p>
      <Suggestion label="Suggested root cause" {...anomaly.hypothesizedRca} />
      <Suggestion label="Suggested action" {...anomaly.recommendedAction} />
      {feedback !== undefined && <Submitted anomaly={anomaly} feedback={feedback} />}
      {form !== null && <AnomalyQuestions form={form} index={index} anomaly={anomaly} />}
    </article>
  );
}

/** The report's status, summaries, sections, and anomalies; the feedback form when open. */
// @spec INS-READ-001, INS-READ-002, INS-READ-003, INS-READ-004, INS-READ-005, INS-READ-006
// @spec INS-READ-008, INS-PAUSE-004
export function ReportView({
  report,
  actions,
  form,
  children,
}: {
  report: Report;
  actions: ReactNode;
  form: FeedbackForm | null;
  children?: ReactNode;
}) {
  const period = formatCalendarDateRange(
    { from: report.periodStart, to: report.periodEnd },
    locale(),
  );
  const keys = reportSectionKeys(report);
  let anomalyIndex = 0;
  return (
    <Region title={period} level={2} className="report">
      <p className="report-status">{reportStatusLabel(report)}</p>
      {isInProgress(report.status) && (
        <p>
          {report.status === 'ANALYZING'
            ? "The report's figures and anomalies are being prepared."
            : 'The executive summaries are being written.'}{' '}
          This page updates by itself.
        </p>
      )}
      {report.status === 'FAILED' &&
        (report.paused !== null ? (
          <p>{`Paused by the monthly spending guard until ${formatCalendarDate(report.paused.resumesOn, locale())}`}</p>
        ) : (
          report.failure !== null && <p>{report.failure.reason}</p>
        ))}
      <p>{`Requested ${formatInstant(report.requestedAt, locale())}`}</p>
      {actions}
      {report.summary?.overall != null && (
        <Region title="Overall" level={3}>
          <SummaryBody
            part={report.summary.overall}
            failedText="The overall summary couldn't be written"
          />
        </Region>
      )}
      {keys.map((key) => {
        const summary = report.summary?.sections[key];
        const anomalies = report.anomalies?.[key];
        return (
          <Region key={key} title={sectionTitle(key)} level={3} className="report-section">
            {summary === undefined ? (
              <p>Not summarized yet.</p>
            ) : (
              <SummaryBody part={summary} failedText="This section's summary couldn't be written" />
            )}
            {summary?.outcome === 'COMPLETED' && summary.healthBasis.length > 0 && (
              <p>{`Based on: ${summary.healthBasis.map((metric) => metricTitle(key, metric)).join(', ')}`}</p>
            )}
            {anomalies !== undefined &&
              (anomalies.outcome === 'FAILED' ? (
                <p>{`Anomalies couldn't be analyzed for this section: ${anomalies.failureReason ?? ''}`}</p>
              ) : anomalies.items.length === 0 ? (
                <p>No anomalies flagged.</p>
              ) : (
                anomalies.items.map((anomaly) => (
                  <AnomalyCard
                    key={anomaly.anomalyId}
                    sectionKey={key}
                    anomaly={anomaly}
                    feedback={report.feedback?.[anomaly.anomalyId]}
                    form={form}
                    index={anomalyIndex++}
                  />
                ))
              ))}
          </Region>
        );
      })}
      {children}
    </Region>
  );
}
