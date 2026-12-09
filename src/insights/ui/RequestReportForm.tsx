import { useId, useState, type SyntheticEvent } from 'react';
import { isApiError } from '../../platform/api/apiError';
import { resolvePreset, type CalendarDate } from '../../shared/domain/dateRange';
import type { TenantId } from '../../shared/domain/tenantId';
import { InsightsPaused } from '../application/insightsRepository';
import { periodProblem } from '../domain/period';
import type { Report } from '../domain/report';
import { useInsightsRepository } from '../infrastructure/apiInsightsRepository';

type Field = 'start' | 'end';
const API_FIELDS: Readonly<Record<string, Field>> = {
  '/periodStart': 'start',
  '/periodEnd': 'end',
};

/** A report request with its own period of at most 60 days. */
// @spec INS-REQ-001, INS-REQ-002, INS-REQ-003, INS-REQ-004
export function RequestReportForm({
  tenantId,
  today,
  pausedReason,
  onRequested,
  onPaused,
}: {
  tenantId: TenantId;
  today: CalendarDate;
  pausedReason: string | null;
  onRequested: (report: Report) => void;
  onPaused: (resumesOn: string) => void;
}) {
  const repository = useInsightsRepository();
  const headingId = useId();
  const id = useId();
  const [period, setPeriod] = useState({ start: '', end: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const choose = (field: Field, value: string) => {
    setPeriod((current) => ({ ...current, [field]: value }));
    setErrors({});
  };
  const applyPreset = (preset: 'last-7-days' | 'last-30-days') => {
    const range = resolvePreset(preset, today);
    setPeriod({ start: range.from, end: range.to });
    setErrors({});
  };

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    const problem = periodProblem(period.start, period.end, today);
    if (problem !== null) {
      setErrors({ [problem.field]: problem.message });
      return;
    }
    setSending(true);
    setFailure(null);
    try {
      onRequested(await repository.request(tenantId, period.start, period.end));
    } catch (error) {
      if (error instanceof InsightsPaused) onPaused(error.resumesOn);
      else if (isApiError(error) && error.kind === 'validation') {
        const placed: Partial<Record<Field, string>> = {};
        const unplaced: string[] = [];
        for (const [pointer, messages] of Object.entries(error.details.fieldErrors ?? {})) {
          const field = API_FIELDS[pointer];
          if (field === undefined) unplaced.push(...messages);
          else placed[field] = messages.join(' ');
        }
        setErrors(placed);
        if (unplaced.length > 0 || Object.keys(placed).length === 0) {
          setFailure(unplaced.length > 0 ? unplaced.join(' ') : (error.details.detail ?? null));
        }
      } else setFailure("The report couldn't be requested. Try again.");
    } finally {
      setSending(false);
    }
  };

  const dateField = (field: Field, label: string) => {
    const inputId = `${id}-${field}`;
    const error = errors[field];
    return (
      <div className="field">
        <label htmlFor={inputId}>{label}</label>
        <input
          id={inputId}
          type="date"
          value={period[field]}
          max={today}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : `${inputId}-error`}
          onChange={(event) => {
            choose(field, event.target.value);
          }}
        />
        {error !== undefined && <p id={`${inputId}-error`}>{error}</p>}
      </div>
    );
  };

  return (
    <section aria-labelledby={headingId} className="request-report">
      <h2 id={headingId}>Request a report</h2>
      <form noValidate onSubmit={(event) => void submit(event)}>
        <p>
          <button
            type="button"
            onClick={() => {
              applyPreset('last-7-days');
            }}
          >
            Last 7 days
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              applyPreset('last-30-days');
            }}
          >
            Last 30 days
          </button>
        </p>
        {dateField('start', 'Start date')}
        {dateField('end', 'End date')}
        {failure !== null && <p role="alert">{failure}</p>}
        <button type="submit" disabled={sending || pausedReason !== null}>
          Request report
        </button>
        {pausedReason !== null && <p>{pausedReason}</p>}
      </form>
    </section>
  );
}
