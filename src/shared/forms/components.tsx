import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useController, useWatch, type FieldPath, type FieldValues } from 'react-hook-form';
import { codePointLength, formatWait, overLimitMessage } from './limits';
import type { SaveFailure } from './saveFailure';
import type { ConfirmedForm } from './useConfirmedForm';

interface FieldProps<Values extends FieldValues> {
  readonly form: ConfirmedForm<Values>;
  readonly name: FieldPath<Values>;
  readonly label: string;
  readonly description?: string;
}

function fieldError<Values extends FieldValues>(
  form: ConfirmedForm<Values>,
  name: FieldPath<Values>,
): string | undefined {
  const message = form.methods.getFieldState(name, form.methods.formState).error?.message;
  return typeof message === 'string' ? message : undefined;
}

function describedBy(...ids: readonly (string | false | undefined)[]): string | undefined {
  const present = ids.filter((id): id is string => typeof id === 'string');
  return present.length === 0 ? undefined : present.join(' ');
}

const numberFormat = new Intl.NumberFormat();

/** The errors of the last attempt, each linking to its field. */
// @spec FORM-VAL-002, FORM-SAVE-004
function ErrorSummary<Values extends FieldValues>({
  form,
}: {
  readonly form: ConfirmedForm<Values>;
}) {
  const headingId = useId();
  const { attachSummary } = form;
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      attachSummary(node);
    },
    [attachSummary],
  );
  if (form.summary.length === 0) return null;
  return (
    <div role="region" aria-labelledby={headingId} tabIndex={-1} ref={attach}>
      <h2 id={headingId}>Check the following</h2>
      <ul>
        {form.summary.map(({ fieldId, message }, index) => (
          <li key={`${fieldId ?? '-'}-${String(index)}`}>
            {fieldId === null ? (
              message
            ) : (
              <a
                href={`#${fieldId}`}
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById(fieldId)?.focus();
                }}
              >
                {message}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// @spec FORM-DRAFT-003
export function Form<Values extends FieldValues>({
  form,
  children,
}: {
  readonly form: ConfirmedForm<Values>;
  readonly children: ReactNode;
}) {
  const { attachForm } = form;
  const attach = useCallback(
    (node: HTMLFormElement | null) => {
      attachForm(node);
    },
    [attachForm],
  );
  return (
    <form ref={attach} noValidate onSubmit={form.onSubmit}>
      {form.draftRestored && (
        <p>
          Restored your unsaved changes{' '}
          <button type="button" onClick={form.discardDraft}>
            Discard draft
          </button>
        </p>
      )}
      <ErrorSummary form={form} />
      {children}
    </form>
  );
}

/** A labelled text input or textarea, with its description, error, and length counter. */
// @spec FORM-VAL-003, FORM-LIMIT-002, FORM-LIMIT-003, FORM-LIMIT-004
export function TextField<Values extends FieldValues>({
  form,
  name,
  label,
  description,
  limit,
  multiline = false,
  type = 'text',
  autoComplete,
}: FieldProps<Values> & {
  readonly limit?: number;
  readonly multiline?: boolean;
  readonly type?: 'text' | 'email' | 'password';
  readonly autoComplete?: string;
}) {
  const id = form.fieldId(name);
  const value: unknown = useWatch({ control: form.methods.control, name });
  const length = typeof value === 'string' ? codePointLength(value) : 0;
  const over = limit === undefined ? 0 : length - limit;
  const error = fieldError(form, name) ?? (over > 0 ? overLimitMessage(over) : undefined);
  const showCounter = limit !== undefined && over <= 0 && length >= limit * 0.8;
  const ids = {
    description: description === undefined ? undefined : `${id}-description`,
    error: error === undefined ? undefined : `${id}-error`,
    counter: showCounter ? `${id}-counter` : undefined,
  };
  const inputProps = {
    id,
    ...form.methods.register(name),
    'aria-invalid': error === undefined ? undefined : true,
    'aria-describedby': describedBy(ids.description, ids.error, ids.counter),
    ...(autoComplete === undefined ? {} : { autoComplete }),
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {ids.description !== undefined && <p id={ids.description}>{description}</p>}
      {multiline ? <textarea {...inputProps} /> : <input type={type} {...inputProps} />}
      {ids.counter !== undefined && limit !== undefined && (
        <p id={ids.counter} aria-live="polite">
          {`${numberFormat.format(length)} / ${numberFormat.format(limit)}`}
        </p>
      )}
      {ids.error !== undefined && <p id={ids.error}>{error}</p>}
    </div>
  );
}

/** A labelled group of checkboxes, with an optional count limit. */
// @spec FORM-VAL-003, FORM-LIMIT-005, FORM-LIMIT-006
export function ChoiceField<Values extends FieldValues>({
  form,
  name,
  label,
  description,
  options,
  limit,
  limitReason,
}: FieldProps<Values> & {
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly limit?: number;
  readonly limitReason?: string;
}) {
  const id = form.fieldId(name);
  const { field } = useController({ control: form.methods.control, name });
  const selected: readonly string[] = Array.isArray(field.value) ? (field.value as string[]) : [];
  const atLimit = limit !== undefined && selected.length >= limit;
  const error = fieldError(form, name);
  const ids = {
    description: description === undefined ? undefined : `${id}-description`,
    error: error === undefined ? undefined : `${id}-error`,
    reason: atLimit && limitReason !== undefined ? `${id}-limit` : undefined,
  };
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      aria-invalid={error === undefined ? undefined : true}
      aria-describedby={describedBy(ids.description, ids.error)}
    >
      <legend>{label}</legend>
      {ids.description !== undefined && <p id={ids.description}>{description}</p>}
      {limit !== undefined && (
        <p aria-live="polite">{`${String(selected.length)} of ${String(limit)} selected`}</p>
      )}
      {options.map((option) => {
        const checked = selected.includes(option.value);
        const disabled = atLimit && !checked;
        return (
          <label key={option.value}>
            <input
              type="checkbox"
              name={name}
              value={option.value}
              checked={checked}
              disabled={disabled}
              aria-describedby={disabled ? ids.reason : undefined}
              onBlur={field.onBlur}
              onChange={() => {
                field.onChange(
                  checked
                    ? selected.filter((value) => value !== option.value)
                    : [...selected, option.value],
                );
              }}
            />
            {option.label}
          </label>
        );
      })}
      {ids.reason !== undefined && <p id={ids.reason}>{limitReason}</p>}
      {ids.error !== undefined && <p id={ids.error}>{error}</p>}
    </fieldset>
  );
}

/** A modal question with two answers; focus starts on the safe one. */
export function ConfirmDialog({
  title,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  readonly title: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancel.current?.focus();
  }, []);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <button type="button" ref={cancel} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button type="button" onClick={onConfirm}>
        {confirmLabel}
      </button>
    </div>
  );
}

/** "Discard unsaved changes?" with Stay and Discard. */
// @spec FORM-GUARD-001, FORM-GUARD-004
export function DiscardChangesDialog({
  onStay,
  onDiscard,
}: {
  readonly onStay: () => void;
  readonly onDiscard: () => void;
}) {
  return (
    <ConfirmDialog
      title="Discard unsaved changes?"
      cancelLabel="Stay"
      confirmLabel="Discard"
      onCancel={onStay}
      onConfirm={onDiscard}
    />
  );
}

function failureMessage(failure: SaveFailure): string {
  switch (failure.kind) {
    case 'conflict':
      return 'This changed since you opened it.';
    case 'network':
      return "Couldn't reach OpEx";
    case 'server':
      return "OpEx couldn't save this";
    case 'rateLimited':
      return failure.retryAfterSeconds === undefined
        ? 'Too many requests — try again later'
        : `Too many requests — try again in ${formatWait(failure.retryAfterSeconds)}`;
    case 'forbidden':
      return "Your account isn't permitted to do this";
    case 'defect':
    case 'validation':
      return 'Something went wrong.';
  }
}

/** Re-renders once `at` has passed, so a disabled Retry becomes usable. */
function useNowAfter(at: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (at === null) return undefined;
    const timer = setTimeout(
      () => {
        setNow(Date.now());
      },
      Math.max(0, at - Date.now()),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [at]);
  return now;
}

/** Submit, its status, and what to do after a failure. */
// @spec FORM-SAVE-001, FORM-SAVE-002, FORM-SAVE-005, FORM-SAVE-006, FORM-SAVE-007, FORM-SAVE-008
export function SaveBar<Values extends FieldValues>({
  form,
  submitLabel = 'Save',
}: {
  readonly form: ConfirmedForm<Values>;
  readonly submitLabel?: string;
}) {
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const now = useNowAfter(form.retryAvailableAt);
  const { failure, status } = form;
  const submitting = status === 'submitting';
  const retryable = failure !== null && ['network', 'server', 'rateLimited'].includes(failure.kind);
  const retryWaiting = form.retryAvailableAt !== null && now < form.retryAvailableAt;
  let statusText = '';
  if (submitting) statusText = 'Saving…';
  else if (status === 'saved' && !form.dirty) statusText = 'Saved';
  return (
    <div className="save-bar">
      {failure !== null && (status === 'failed' || status === 'conflict') && (
        <div role="alert">
          <p>{failureMessage(failure)}</p>
          {retryable && (
            <button type="button" disabled={retryWaiting || submitting} onClick={form.retry}>
              Retry
            </button>
          )}
          {failure.kind === 'conflict' && form.canLoadLatest && (
            <button
              type="button"
              onClick={() => {
                setConfirmingReplace(true);
              }}
            >
              Load latest version
            </button>
          )}
        </div>
      )}
      {confirmingReplace && (
        <ConfirmDialog
          title="Replace your changes with the latest version?"
          cancelLabel="Cancel"
          confirmLabel="Replace"
          onCancel={() => {
            setConfirmingReplace(false);
          }}
          onConfirm={() => {
            setConfirmingReplace(false);
            void form.loadLatest();
          }}
        />
      )}
      <button type="submit" disabled={submitting}>
        {submitLabel}
      </button>
      <p role="status" aria-live="polite">
        {statusText}
      </p>
    </div>
  );
}
