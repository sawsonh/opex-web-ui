import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useWatch, type FieldPath } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, isApiError } from '../../platform/api/apiError';
import type { TenantId } from '../../shared/domain/tenantId';
import {
  ConfirmDialog,
  SaveBar,
  TextField,
  codePointLength,
  overLimitMessage,
  useConfirmedForm,
  type ConfirmedForm,
} from '../../shared/forms';
import { InsightsPaused } from '../application/insightsRepository';
import {
  MAX_ACTION_TITLE_LENGTH,
  MAX_OTHER_ANSWER_LENGTH,
  MAX_RCA_LENGTH,
  OTHER_CHOICE,
  blankFeedback,
  feedbackEntries,
  type AnomalyFeedbackValues,
} from '../domain/feedback';
import type { Anomaly, Report } from '../domain/report';
import { useInsightsRepository } from '../infrastructure/apiInsightsRepository';
import { insightsKeys } from './insightsQueries';

export interface FeedbackValues {
  entries: AnomalyFeedbackValues[];
}

/** An index as a field-path segment. */
const at = (index: number) => String(index) as `${number}`;

type Issue = (path: (string | number)[], message: string) => void;

function checkText(
  text: string,
  limit: number,
  path: (string | number)[],
  empty: string,
  issue: Issue,
) {
  if (text.trim() === '') issue(path, empty);
  else if (codePointLength(text) > limit)
    issue(path, overLimitMessage(codePointLength(text) - limit));
}

const entrySchema = z
  .object({
    verdict: z.enum(['LEGITIMATE', 'FALSE_FLAG', '']),
    answers: z.array(z.object({ choice: z.string(), otherText: z.string() })),
    rca: z.string(),
    action: z.string(),
  })
  .superRefine((entry, context) => {
    const issue: Issue = (path, message) => {
      context.addIssue({ code: 'custom', path, message });
    };
    if (entry.verdict === '') issue(['verdict'], 'Choose a verdict');
    entry.answers.forEach((answer, index) => {
      if (answer.choice === '') issue(['answers', index, 'choice'], 'Answer this question');
      else if (answer.choice === OTHER_CHOICE) {
        checkText(
          answer.otherText,
          MAX_OTHER_ANSWER_LENGTH,
          ['answers', index, 'otherText'],
          'Enter your answer',
          issue,
        );
      }
    });
    if (entry.verdict === 'LEGITIMATE') {
      checkText(entry.rca, MAX_RCA_LENGTH, ['rca'], 'Write the root cause', issue);
      const over = codePointLength(entry.action) - MAX_ACTION_TITLE_LENGTH;
      if (over > 0) issue(['action'], overLimitMessage(over));
    }
  });

const feedbackSchema = z.object({ entries: z.array(entrySchema) });

/** API pointers into `/entries/{i}/…` name the matching field of the i-th anomaly. */
function fieldForPointer(pointer: string): FieldPath<FeedbackValues> | undefined {
  const match = /^\/entries\/(\d+)(?:\/(.*))?$/.exec(pointer);
  if (match === null) return undefined;
  const entry = `entries.${String(Number(match[1]))}` as const;
  const rest = match[2] ?? '';
  const answer = /^answers\/(\d+)(?:\/(choiceId|otherText))?$/.exec(rest);
  if (answer !== null) {
    const leaf = answer[2] === 'otherText' ? 'otherText' : 'choice';
    return `${entry}.answers.${String(Number(answer[1]))}.${leaf}` as FieldPath<FeedbackValues>;
  }
  if (rest === 'rca') return `${entry}.rca` as FieldPath<FeedbackValues>;
  if (rest.startsWith('action')) return `${entry}.action` as FieldPath<FeedbackValues>;
  return `${entry}.verdict` as FieldPath<FeedbackValues>;
}

/** Thrown to end a submission the page has handled itself, leaving the values as typed. */
const handled = () => new ApiError('aborted');

export function feedbackFormKey(reportId: string): string {
  return `insights-feedback/${reportId}`;
}

/** The report's anomalies, in the order the feedback form asks about them. */
export function anomaliesInOrder(report: Report, sectionKeys: readonly string[]): Anomaly[] {
  return sectionKeys.flatMap((key) => report.anomalies?.[key]?.items ?? []);
}

/** One submission covering every anomaly of the report. */
// @spec INS-FB-005, INS-FB-006, INS-FB-007, INS-FB-008, INS-FB-009, INS-FB-010, INS-FB-011
export function useFeedbackForm({
  tenantId,
  report,
  anomalies,
  onSubmitted,
  onPaused,
  onChanged,
}: {
  tenantId: TenantId;
  report: Report;
  anomalies: readonly Anomaly[];
  onSubmitted: (report: Report) => void;
  onPaused: (resumesOn: string) => void;
  onChanged: () => void;
}) {
  const repository = useInsightsRepository();
  const queryClient = useQueryClient();
  const [initialValues] = useState<FeedbackValues>(() => ({ entries: blankFeedback(anomalies) }));
  return useConfirmedForm<FeedbackValues, Report>({
    formKey: feedbackFormKey(report.id),
    schema: feedbackSchema,
    initialValues,
    submit: async (values) => {
      try {
        const saved = await repository.submitFeedback(
          tenantId,
          report.id,
          feedbackEntries(anomalies, values.entries),
        );
        queryClient.setQueryData(insightsKeys.report(tenantId, report.id), saved);
        onSubmitted(saved);
        return saved;
      } catch (error) {
        if (error instanceof InsightsPaused) {
          onPaused(error.resumesOn);
          throw handled();
        }
        if (isApiError(error) && error.kind === 'conflict') {
          onChanged();
          throw handled();
        }
        throw error;
      }
    },
    toValues: () => initialValues,
    fieldPathForApiError: fieldForPointer,
  });
}

export type FeedbackForm = ConfirmedForm<FeedbackValues>;

/** One anomaly's questions. */
// @spec INS-FB-001, INS-FB-002, INS-FB-003, INS-FB-004
export function AnomalyQuestions({
  form,
  index,
  anomaly,
}: {
  form: FeedbackForm;
  index: number;
  anomaly: Anomaly;
}) {
  const entry = `entries.${at(index)}` as const;
  const verdict = useWatch({ control: form.methods.control, name: `${entry}.verdict` });
  const verdictPath = `${entry}.verdict` as const;
  return (
    <div className="anomaly-feedback">
      <RadioGroup
        form={form}
        name={verdictPath}
        label="Verdict"
        options={[
          { value: 'LEGITIMATE', label: 'Legitimate issue' },
          { value: 'FALSE_FLAG', label: 'False flag' },
        ]}
      />
      {anomaly.questionnaire.map((question, position) => {
        const answer = `${entry}.answers.${at(position)}` as const;
        return (
          <div key={question.questionId}>
            <RadioGroup
              form={form}
              name={`${answer}.choice`}
              label={question.question}
              options={[
                ...question.choices.map(({ choiceId, text }) => ({ value: choiceId, label: text })),
                { value: OTHER_CHOICE, label: 'Other' },
              ]}
            />
            <OtherAnswer form={form} answer={answer} />
          </div>
        );
      })}
      {verdict === 'LEGITIMATE' && (
        <>
          <TextField
            form={form}
            name={`${entry}.rca`}
            label="Root cause"
            limit={MAX_RCA_LENGTH}
            multiline
          />
          {anomaly.hypothesizedRca.determined && (
            <button
              type="button"
              onClick={() => {
                form.methods.setValue(`${entry}.rca`, anomaly.hypothesizedRca.text, {
                  shouldDirty: true,
                });
              }}
            >
              Use the suggested root cause
            </button>
          )}
          <TextField
            form={form}
            name={`${entry}.action`}
            label="Action item"
            limit={MAX_ACTION_TITLE_LENGTH}
          />
          {anomaly.recommendedAction.determined && (
            <button
              type="button"
              onClick={() => {
                form.methods.setValue(`${entry}.action`, anomaly.recommendedAction.text, {
                  shouldDirty: true,
                });
              }}
            >
              Use the suggested action
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** The free-text answer, shown while "Other" is chosen. */
function OtherAnswer({
  form,
  answer,
}: {
  form: FeedbackForm;
  answer: `entries.${number}.answers.${number}`;
}) {
  const choice: string | undefined = useWatch({
    control: form.methods.control,
    name: `${answer}.choice`,
  });
  if (choice !== OTHER_CHOICE) return null;
  return (
    <TextField
      form={form}
      name={`${answer}.otherText`}
      label="Your answer"
      limit={MAX_OTHER_ANSWER_LENGTH}
    />
  );
}

function RadioGroup({
  form,
  name,
  label,
  options,
}: {
  form: FeedbackForm;
  name: FieldPath<FeedbackValues>;
  label: string;
  options: readonly { value: string; label: string }[];
}) {
  const id = form.fieldId(name);
  const message = form.methods.getFieldState(name, form.methods.formState).error?.message;
  const error = typeof message === 'string' ? message : undefined;
  return (
    <div
      role="radiogroup"
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-label`}
      aria-invalid={error === undefined ? undefined : true}
      aria-describedby={error === undefined ? undefined : `${id}-error`}
    >
      <p id={`${id}-label`}>{label}</p>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" value={option.value} {...form.methods.register(name)} />{' '}
          {option.label}
        </label>
      ))}
      {error !== undefined && <p id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/**
 * The form as the page wires it: submitting validates first, then asks for confirmation when
 * there are anomalies; with none, it submits at once.
 */
// @spec INS-FB-005, INS-FB-006
export function useConfirmedSubmission(form: FeedbackForm, anomalyCount: number) {
  const [confirming, setConfirming] = useState(false);
  const guarded: FeedbackForm = {
    ...form,
    onSubmit: (event) => {
      event?.preventDefault();
      if (anomalyCount === 0) {
        form.onSubmit();
        return;
      }
      void form.methods.trigger().then((valid) => {
        if (valid) setConfirming(true);
        else form.onSubmit();
      });
    },
  };
  const dialog = confirming ? (
    <ConfirmDialog
      title={`Submit feedback on ${String(anomalyCount)} anomalies? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts.`}
      cancelLabel="Cancel"
      confirmLabel="Submit"
      onCancel={() => {
        setConfirming(false);
      }}
      onConfirm={() => {
        setConfirming(false);
        form.onSubmit();
      }}
    />
  ) : null;
  return { guarded, dialog };
}

/** The form's submit controls; while insights are paused, a disabled button with the reason. */
export function FeedbackSubmit({
  form,
  anomalyCount,
  pausedReason,
}: {
  form: FeedbackForm;
  anomalyCount: number;
  pausedReason: string | null;
}) {
  const label = anomalyCount === 0 ? 'Publish report' : 'Submit feedback';
  return (
    <>
      {anomalyCount === 0 && (
        <p>No anomalies were flagged. Publishing writes the executive summaries.</p>
      )}
      {pausedReason === null ? (
        <SaveBar form={form} submitLabel={label} />
      ) : (
        <p>
          <button type="submit" disabled>
            {label}
          </button>{' '}
          {pausedReason}
        </p>
      )}
    </>
  );
}
