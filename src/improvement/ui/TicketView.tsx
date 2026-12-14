import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useId, useState } from 'react';
import { Link } from 'react-router';
import { isApiError } from '../../platform/api/apiError';
import { formatChange, formatValue, useMetricCatalog } from '../../shared/charting';
import type { TenantId } from '../../shared/domain/tenantId';
import { insightsReportLink } from '../../shared/ui/areaLinks';
import { formatCalendarDateRange } from '../../shared/ui/formatDate';
import { TicketRefused } from '../application/improvementRepository';
import { findMetric, metricInWords } from '../domain/metrics';
import { earlierPhases, missingFor, nextPhase } from '../domain/phases';
import { PHASES, isPhase, type Period, type Phase, type RcaTicket } from '../domain/ticket';
import {
  directionLabel,
  fieldsInWords,
  phaseLabel,
  stateLabel,
  verificationText,
} from '../domain/wording';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { ActionList, type Perform } from './ActionList';
import { formatDay, improvementKeys, locale } from './improvementQueries';
import { TicketForm } from './TicketForms';

const CLOSED_NOTICE = 'This ticket is closed. Reopen it to make changes.';
const DIRTY_REASON = 'Save or discard your changes first.';

const periodText = (period: Period | null) =>
  period === null ? '—' : formatCalendarDateRange(period, locale());

/** What a refused phase, state, or action write tells the user. */
// @spec DMAIC-PHASE-009
function refusalNotice(error: unknown, target: Phase | null): string {
  if (error instanceof TicketRefused) {
    if (error.reason === 'ticket-closed') return CLOSED_NOTICE;
    return `To move to ${target === null ? 'the next phase' : phaseLabel(target)}, first set ${fieldsInWords(error.missing)}.`;
  }
  if (isApiError(error) && error.kind === 'conflict') {
    return 'This ticket changed since you opened it, so nothing was changed.';
  }
  return "The ticket couldn't be changed. Try again.";
}

/** The stored ticket's fields as text, for read-only viewers and closed tickets. */
function TicketText({ ticket }: { ticket: RcaTicket }) {
  const catalog = useMetricCatalog();
  const goal = { INCREASE: 'Increase', DECREASE: 'Decrease' } as const;
  return (
    <dl>
      <dt>Problem</dt>
      <dd>{ticket.problem ?? '—'}</dd>
      <dt>Metric</dt>
      <dd>{ticket.metric === null ? 'No metric yet' : metricInWords(catalog, ticket.metric)}</dd>
      <dt>Goal</dt>
      <dd>{ticket.goal === null ? '—' : goal[ticket.goal]}</dd>
      <dt>Baseline</dt>
      <dd>{periodText(ticket.baseline)}</dd>
      <dt>Root cause</dt>
      <dd>{ticket.rca ?? '—'}</dd>
      <dt>Control</dt>
      <dd>{periodText(ticket.control)}</dd>
    </dl>
  );
}

/** The API's verification outcome with the values behind it. */
// @spec DMAIC-VER-001, DMAIC-VER-002
function VerificationPanel({ ticket }: { ticket: RcaTicket }) {
  const catalog = useMetricCatalog();
  const headingId = useId();
  const { status, baselineValue, controlValue, changePercent } = ticket.verification;
  const found =
    ticket.metric === null
      ? undefined
      : findMetric(catalog, ticket.metric.area, ticket.metric.metric);
  const value = (number: number) =>
    found === undefined
      ? new Intl.NumberFormat(locale()).format(number)
      : formatValue(number, found.metric.unit, locale());
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId}>Verification</h3>
      <p>{verificationText(status)}</p>
      {baselineValue !== null && (
        <p>{`Baseline ${value(baselineValue)} · ${periodText(ticket.baseline)}`}</p>
      )}
      {controlValue !== null && (
        <p>{`Control ${value(controlValue)} · ${periodText(ticket.control)}`}</p>
      )}
      {changePercent !== null && <p>{`Change ${formatChange(changePercent, locale())}`}</p>}
    </section>
  );
}

/** Forward, back, close, and reopen, each checked against the stored ticket. */
// @spec DMAIC-PHASE-001, DMAIC-PHASE-002, DMAIC-PHASE-003, DMAIC-PHASE-005, DMAIC-PHASE-007
function PhaseControls({
  ticket,
  phase,
  dirty,
  busy,
  onMove,
  onClose,
  onReopen,
}: {
  ticket: RcaTicket;
  phase: Phase;
  dirty: boolean;
  busy: boolean;
  onMove: (to: Phase) => void;
  onClose: () => void;
  onReopen: () => void;
}) {
  const ids = { dirty: useId(), needs: useId(), back: useId() };
  const earlier = earlierPhases(phase);
  const [back, setBack] = useState<Phase | ''>('');
  const backTo = back === '' ? earlier[0] : back;

  if (ticket.state !== 'OPEN') {
    return (
      <button type="button" disabled={busy} onClick={onReopen}>
        Reopen ticket
      </button>
    );
  }
  const next = nextPhase(phase);
  const missing = next === null ? [] : missingFor(ticket, next);
  const describedBy = (...parts: (string | false)[]) =>
    parts.filter((part): part is string => part !== false).join(' ') || undefined;
  return (
    <div className="phase-controls">
      {dirty && <p id={ids.dirty}>{DIRTY_REASON}</p>}
      {next !== null && (
        <>
          <button
            type="button"
            disabled={busy || dirty || missing.length > 0}
            aria-describedby={describedBy(dirty && ids.dirty, missing.length > 0 && ids.needs)}
            onClick={() => {
              onMove(next);
            }}
          >
            {`Move to ${phaseLabel(next)}`}
          </button>
          {missing.length > 0 && <p id={ids.needs}>{`Needs ${fieldsInWords(missing)} first.`}</p>}
        </>
      )}
      {earlier.length > 0 && backTo !== undefined && (
        <>
          <label htmlFor={ids.back}>Move back to</label>
          <select
            id={ids.back}
            value={backTo}
            onChange={(event) => {
              setBack(event.target.value as Phase);
            }}
          >
            {earlier.map((option) => (
              <option key={option} value={option}>
                {phaseLabel(option)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || dirty}
            aria-describedby={describedBy(dirty && ids.dirty)}
            onClick={() => {
              onMove(backTo);
            }}
          >
            Move
          </button>
        </>
      )}
      <button
        type="button"
        disabled={busy || dirty}
        aria-describedby={describedBy(dirty && ids.dirty)}
        onClick={onClose}
      >
        Close ticket
      </button>
    </div>
  );
}

/** One RCA ticket: phases, origin, fields, verification, and action tickets. */
// @spec DMAIC-VIEW-001, DMAIC-VIEW-002, DMAIC-VIEW-003, DMAIC-EDIT-007, DMAIC-EDIT-010
// @spec DMAIC-PHASE-004, DMAIC-PHASE-006, DMAIC-PHASE-008, DMAIC-VER-003, DMAIC-AREA-006
export function TicketView({
  tenantId,
  ticket,
  canWrite,
}: {
  tenantId: TenantId;
  ticket: RcaTicket;
  canWrite: boolean;
}) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const headingId = useId();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // The form starts from the stored version while it has no unsaved changes.
  const [formBase, setFormBase] = useState(ticket.version);
  if (!dirty && formBase !== ticket.version) setFormBase(ticket.version);

  const key = improvementKeys.ticket(tenantId, ticket.id);
  const reload = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: improvementKeys.actions(tenantId, ticket.id) }),
      ]).then(() => undefined),
    [queryClient, key, tenantId, ticket.id],
  );
  const run = (write: () => Promise<unknown>, onDone: () => void, target: Phase | null) => {
    setBusy(true);
    setNotice(null);
    write()
      .then(onDone)
      .catch(async (error: unknown) => {
        setNotice(refusalNotice(error, target));
        await reload();
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const ticketWrite = (write: () => Promise<RcaTicket>, target: Phase | null = null) => {
    let saved: RcaTicket | null = null;
    run(
      async () => {
        saved = await write();
      },
      () => {
        if (saved !== null) queryClient.setQueryData(key, saved);
        void queryClient.invalidateQueries({ queryKey: improvementKeys.lists(tenantId) });
      },
      target,
    );
  };
  const perform: Perform = (write, onDone) => {
    run(write, onDone, null);
  };
  const onActionRefused = async (error: unknown) => {
    setNotice(refusalNotice(error, null));
    await reload();
  };

  const phase = isPhase(ticket.phase) ? ticket.phase : null;
  const open = ticket.state === 'OPEN';
  const editable = canWrite && open;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>{ticket.title}</h2>
      <ol aria-label="Phases">
        {PHASES.map((step) => (
          <li key={step} aria-current={step === ticket.phase ? 'step' : undefined}>
            {phaseLabel(step)}
          </li>
        ))}
      </ol>
      {phase === null && <p>{phaseLabel(ticket.phase)}</p>}
      <p>{stateLabel(ticket.state)}</p>
      <p>{`Opened ${formatDay(ticket.createdAt)}`}</p>
      <p>{`Updated ${formatDay(ticket.updatedAt)}`}</p>
      {canWrite && phase !== null && (
        <PhaseControls
          ticket={ticket}
          phase={phase}
          dirty={dirty}
          busy={busy}
          onMove={(to) => {
            ticketWrite(() => repository.movePhase(tenantId, ticket.id, to, ticket.version), to);
          }}
          onClose={() => {
            ticketWrite(() => repository.close(tenantId, ticket.id, ticket.version));
          }}
          onReopen={() => {
            ticketWrite(() => repository.reopen(tenantId, ticket.id, ticket.version));
          }}
        />
      )}
      {notice !== null && <p role="status">{notice}</p>}
      {ticket.origin !== null && (
        <div className="origin">
          <p>Opened from anomaly feedback</p>
          <p>{ticket.origin.observation}</p>
          <p>{`${ticket.origin.scope} · ${directionLabel(ticket.origin.direction)}`}</p>
          <Link to={insightsReportLink(ticket.origin.reportId)} relative="path">
            Open the report
          </Link>
        </div>
      )}
      {editable ? (
        <TicketForm
          key={`${ticket.id}:${String(formBase)}`}
          tenantId={tenantId}
          ticket={ticket}
          onDirtyChange={setDirty}
        />
      ) : (
        <>
          {!open && <p>{CLOSED_NOTICE}</p>}
          <TicketText ticket={ticket} />
        </>
      )}
      {ticket.phase === 'CONTROL' && <VerificationPanel ticket={ticket} />}
      <ActionList
        tenantId={tenantId}
        ticketId={ticket.id}
        editable={editable}
        busy={busy}
        perform={perform}
        onRefused={onActionRefused}
      />
    </section>
  );
}
