import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { isApiError } from '../../platform/api/apiError';
import { ConfirmDialog } from '../../shared/forms';
import type { TenantId } from '../../shared/domain/tenantId';
import { InsightsPaused } from '../application/insightsRepository';
import type { Report, Workflow } from '../domain/report';
import { useInsightsRepository } from '../infrastructure/apiInsightsRepository';
import { insightsKeys } from './insightsQueries';

const WORDING: Readonly<Record<Workflow, { label: string; question: string }>> = {
  ANALYZE: {
    label: 'Rerun analysis',
    question:
      "Rerun the analysis? It replaces this report's figures and anomalies, and any feedback you've started is discarded.",
  },
  PUBLISH: {
    label: 'Rerun publishing',
    question: "Rerun publishing? It replaces this report's executive summaries.",
  },
};

/** Reruns the workflow the API says is open, after confirming. */
// @spec INS-RERUN-001, INS-RERUN-002, INS-RERUN-003, INS-RERUN-004
export function RerunButton({
  tenantId,
  report,
  workflow,
  disabled,
  onRerun,
  onPaused,
  onNotice,
}: {
  tenantId: TenantId;
  report: Report;
  workflow: Workflow;
  disabled: boolean;
  onRerun: (report: Report, workflow: Workflow) => void;
  onPaused: (resumesOn: string) => void;
  onNotice: (notice: string) => void;
}) {
  const repository = useInsightsRepository();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const { label, question } = WORDING[workflow];

  const rerun = async () => {
    setSending(true);
    try {
      onRerun(await repository.rerun(tenantId, report.id, workflow), workflow);
    } catch (error) {
      if (error instanceof InsightsPaused) onPaused(error.resumesOn);
      else if (isApiError(error) && error.kind === 'conflict') {
        onNotice('This report changed since you opened it.');
        void queryClient.invalidateQueries({ queryKey: insightsKeys.report(tenantId, report.id) });
      } else onNotice("The rerun couldn't be started. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled || sending}
        onClick={() => {
          setConfirming(true);
        }}
      >
        {label}
      </button>
      {confirming && (
        <ConfirmDialog
          title={question}
          cancelLabel="Cancel"
          confirmLabel="Rerun"
          onCancel={() => {
            setConfirming(false);
          }}
          onConfirm={() => {
            setConfirming(false);
            void rerun();
          }}
        />
      )}
    </>
  );
}
