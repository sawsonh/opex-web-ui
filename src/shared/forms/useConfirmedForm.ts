import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useForm,
  useWatch,
  type DefaultValues,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from 'react-hook-form';
import type { ZodType } from 'zod';
import { useAreaContext } from '../ui/areaContext';
import { draftClearings, draftKey, draftStore } from './drafts';
import { draftOf, sameValues, valuesFromDraft } from './draftValues';
import { useFormsEnvironment } from './formsEnvironment';
import type { SaveFailure } from './saveFailure';

const DRAFT_DELAY_MS = 500;

export interface ConfirmedFormOptions<Values extends FieldValues, Saved> {
  /** Stable id, e.g. `tenant-config/github`; also the prefix of field ids. */
  readonly formKey: string;
  readonly schema: ZodType<Values, Values>;
  readonly initialValues: Values;
  /** The area's mutation; it invalidates what the write affects. */
  readonly submit: (values: Values) => Promise<Saved>;
  readonly toValues: (saved: Saved) => Values;
  readonly fieldPathForApiError?: (apiField: string) => FieldPath<Values> | undefined;
  readonly sensitiveFields?: readonly FieldPath<Values>[];
  readonly loadLatest?: () => Promise<Saved>;
  /** Default true; the public access-request form passes false. */
  readonly keepsDrafts?: boolean;
}

export type SaveStatus = 'editing' | 'submitting' | 'saved' | 'rejected' | 'conflict' | 'failed';

export interface SummaryError {
  /** The field's id, or `null` for an error no field claims. */
  readonly fieldId: string | null;
  readonly message: string;
}

export interface ConfirmedForm<Values extends FieldValues> {
  readonly formKey: string;
  readonly methods: UseFormReturn<Values>;
  readonly fieldId: (name: FieldPath<Values>) => string;
  readonly status: SaveStatus;
  /** True while the values differ from the last confirmed ones. */
  readonly dirty: boolean;
  readonly failure: SaveFailure | null;
  readonly summary: readonly SummaryError[];
  /** Callback refs for the `<form>` element and the error summary. */
  readonly attachForm: (node: HTMLFormElement | null) => void;
  readonly attachSummary: (node: HTMLDivElement | null) => void;
  readonly onSubmit: (event?: { preventDefault(): void }) => void;
  readonly retry: () => void;
  /** When Retry may next be used, in `Date.now()` milliseconds; `null` when not limited. */
  readonly retryAvailableAt: number | null;
  readonly canLoadLatest: boolean;
  /** Replaces the values with the API's current record; call after the user confirms. */
  readonly loadLatest: () => Promise<void>;
  readonly draftRestored: boolean;
  readonly discardDraft: () => void;
}

function idFor(formKey: string, name: string): string {
  return `${formKey}-${name}`.replace(/[^A-Za-z0-9_-]/g, '-');
}

function passwordFieldNames(form: HTMLFormElement | null): string[] {
  if (form === null) return [];
  return Array.from(form.querySelectorAll<HTMLInputElement>('input[type="password"]'))
    .map((input) => input.name)
    .filter((name) => name !== '');
}

/** Form state, validation, the confirmed save, drafts, and the unsaved-changes guard. */
// @spec FORM-VAL-001, FORM-VAL-002, FORM-SAVE-001, FORM-SAVE-002, FORM-SAVE-003, FORM-SAVE-004
// @spec FORM-SAVE-005, FORM-SAVE-006, FORM-SAVE-007, FORM-SAVE-008, FORM-SAVE-009, FORM-SAVE-010
// @spec FORM-SAVE-011, FORM-GUARD-001, FORM-GUARD-002, FORM-DRAFT-001, FORM-DRAFT-002
// @spec FORM-DRAFT-003, FORM-DRAFT-004, FORM-DRAFT-006, FORM-DRAFT-008
export function useConfirmedForm<Values extends FieldValues, Saved>(
  options: ConfirmedFormOptions<Values, Saved>,
): ConfirmedForm<Values> {
  const { formKey, schema, initialValues, submit, toValues, fieldPathForApiError } = options;
  const environment = useFormsEnvironment();
  const { tenantId } = useAreaContext();
  const keepsDrafts = options.keepsDrafts !== false;
  const owner = keepsDrafts ? environment.draftOwner : null;
  const key = owner === null ? null : draftKey(owner, tenantId, formKey);
  // The draft write waiting for its delay; deleting the draft cancels it.
  const pendingDraft = useRef<(() => void) | null>(null);
  const drafts = useMemo(() => draftStore(environment.storage, key), [environment.storage, key]);
  const removeDraft = useCallback(() => {
    pendingDraft.current = null;
    drafts.remove();
  }, [drafts]);
  const sensitive = useMemo(
    () => new Set<string>(options.sensitiveFields ?? []),
    [options.sensitiveFields],
  );

  // A stored draft is read once, when the form mounts.
  const [start] = useState(() => {
    const raw = drafts.read();
    if (raw === null) return { values: initialValues, restored: false };
    const restored = valuesFromDraft(raw, initialValues, sensitive);
    if (restored === null) {
      drafts.remove();
      return { values: initialValues, restored: false };
    }
    return { values: restored, restored: !sameValues(restored, initialValues) };
  });

  const methods = useForm<Values>({
    defaultValues: start.values as DefaultValues<Values>,
    resolver: zodResolver(schema as never) as unknown as Resolver<Values>,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const values = useWatch({ control: methods.control }) as Values;

  // The last values the API confirmed: state for rendering, mirrored in a ref for callbacks.
  const [confirmed, setConfirmed] = useState<Values>(initialValues);
  const confirmedRef = useRef<Values>(initialValues);
  useEffect(() => {
    confirmedRef.current = confirmed;
  }, [confirmed]);
  const formNode = useRef<HTMLFormElement | null>(null);
  const summaryNode = useRef<HTMLDivElement | null>(null);
  const attachForm = useCallback((node: HTMLFormElement | null) => {
    formNode.current = node;
  }, []);
  const attachSummary = useCallback((node: HTMLDivElement | null) => {
    summaryNode.current = node;
  }, []);
  const inFlight = useRef(false);
  const [status, setStatus] = useState<SaveStatus>('editing');
  const [failure, setFailure] = useState<SaveFailure | null>(null);
  const [unplaced, setUnplaced] = useState<readonly string[]>([]);
  const [retryAvailableAt, setRetryAvailableAt] = useState<number | null>(null);
  const [draftRestored, setDraftRestored] = useState(start.restored);
  const [summaryFocusRequest, setSummaryFocusRequest] = useState(0);

  const dirty = !sameValues(values, confirmed);
  const isDirty = useCallback(
    () => !sameValues(methods.getValues(), confirmedRef.current),
    [methods],
  );

  /** Shows the API's record as the form's values: after a save, or loading the latest. */
  const adopt = useCallback(
    (next: Values) => {
      confirmedRef.current = next;
      setConfirmed(next);
      methods.reset(next);
      removeDraft();
      setDraftRestored(false);
    },
    [methods, removeDraft],
  );

  // Drafts follow the values: written 500 ms after a change while dirty, deleted when clean.
  useEffect(() => {
    if (key === null) return undefined;
    if (!dirty) {
      removeDraft();
      return undefined;
    }
    const omitted = new Set([...sensitive, ...passwordFieldNames(formNode.current)]);
    const draft = JSON.stringify(draftOf(methods.getValues(), omitted));
    const clearingsNow = draftClearings();
    const write = () => {
      pendingDraft.current = null;
      if (draftClearings() === clearingsNow) drafts.write(draft);
    };
    pendingDraft.current = write;
    const timer = setTimeout(write, DRAFT_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [key, dirty, values, drafts, removeDraft, sensitive, methods]);

  // A form that unmounts with a write pending writes it at once.
  // @spec FORM-DRAFT-009
  useEffect(
    () => () => {
      pendingDraft.current?.();
    },
    [],
  );

  // The browser's own leave-page prompt, while dirty.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty]);

  // The shell's guard asks every form; discarding resets to the confirmed values.
  useEffect(
    () =>
      environment.unsavedChanges.register({
        isDirty,
        discard: () => {
          removeDraft();
          methods.reset(confirmedRef.current);
          setDraftRestored(false);
        },
      }),
    [environment.unsavedChanges, isDirty, removeDraft, methods],
  );

  useEffect(() => {
    if (summaryFocusRequest > 0) summaryNode.current?.focus();
  }, [summaryFocusRequest]);

  const fail = useCallback(
    (error: unknown) => {
      const next = environment.failureOf(error);
      if (next === null) {
        setStatus('editing');
        return;
      }
      if (next.kind === 'validation') {
        const messages: string[] = [];
        for (const [apiField, fieldMessages] of Object.entries(next.fieldErrors)) {
          const path = fieldPathForApiError?.(apiField);
          if (path === undefined) messages.push(...fieldMessages);
          else methods.setError(path, { type: 'server', message: fieldMessages.join(' ') });
        }
        if (Object.keys(next.fieldErrors).length === 0 && next.detail !== undefined) {
          messages.push(next.detail);
        }
        setUnplaced(messages);
        setStatus('rejected');
        setSummaryFocusRequest((count) => count + 1);
        return;
      }
      if (next.kind === 'defect') {
        const reference = next.trace?.reference;
        console.error(
          `OpEx: a save failed unexpectedly: ${next.description}${reference === undefined ? '' : ` (reference ${reference})`}`,
        );
      }
      setRetryAvailableAt(
        next.kind === 'rateLimited' && next.retryAfterSeconds !== undefined
          ? Date.now() + next.retryAfterSeconds * 1000
          : null,
      );
      setFailure(next);
      setStatus(next.kind === 'conflict' ? 'conflict' : 'failed');
    },
    [environment, fieldPathForApiError, methods],
  );

  const send = useCallback(
    async (submitted: Values) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setStatus('submitting');
      setFailure(null);
      setUnplaced([]);
      try {
        adopt(toValues(await submit(submitted)));
        setStatus('saved');
      } catch (error) {
        fail(error);
      } finally {
        inFlight.current = false;
      }
    },
    [submit, toValues, adopt, fail],
  );

  const onSubmit = useCallback(
    (event?: { preventDefault(): void }) => {
      event?.preventDefault();
      if (inFlight.current) return;
      setUnplaced([]);
      void methods.handleSubmit(send, () => {
        setStatus('rejected');
        setSummaryFocusRequest((count) => count + 1);
      })();
    },
    [methods, send],
  );

  const errors: FieldErrors<Values> = methods.formState.errors;
  const summary: SummaryError[] = [
    ...Object.keys(initialValues).flatMap((name) => {
      const message = (errors as Record<string, { message?: unknown } | undefined>)[name]?.message;
      return typeof message === 'string' ? [{ fieldId: idFor(formKey, name), message }] : [];
    }),
    ...unplaced.map((message) => ({ fieldId: null, message })),
  ];

  return {
    formKey,
    methods,
    fieldId: (name) => idFor(formKey, name),
    status,
    dirty,
    failure,
    summary: status === 'rejected' ? summary : [],
    attachSummary,
    attachForm,
    onSubmit,
    retry: () => {
      onSubmit();
    },
    retryAvailableAt,
    canLoadLatest: options.loadLatest !== undefined,
    loadLatest: async () => {
      if (options.loadLatest === undefined) return;
      try {
        adopt(toValues(await options.loadLatest()));
        setFailure(null);
        setStatus('editing');
      } catch (error) {
        fail(error);
      }
    },
    draftRestored,
    discardDraft: () => {
      removeDraft();
      methods.reset(confirmedRef.current);
      setDraftRestored(false);
    },
  };
}
