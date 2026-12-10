import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ApiError, isApiError } from '../../platform/api/apiError';
import type { TenantId } from '../../shared/domain/tenantId';
import { Form, SaveBar, TextField, useConfirmedForm } from '../../shared/forms';
import { LoadFailure } from './LoadFailure';
import { TicketRefused } from '../application/improvementRepository';
import {
  MAX_TICKET_TEXT_LENGTH,
  MAX_TICKET_TITLE_LENGTH,
  type ActionTicket,
} from '../domain/ticket';
import { newActionOf, type ActionFormValues } from '../domain/ticketForm';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { improvementKeys } from './improvementQueries';
import { actionFieldOf, actionSchema } from './ticketSchema';
import { asConflict } from './TicketForms';

/** Runs a phase, state, or action write, reloading and explaining the ticket on a refusal. */
export type Perform = (write: () => Promise<unknown>, onDone: () => void) => void;

interface ActionContext {
  readonly tenantId: TenantId;
  readonly ticketId: string;
}

const BLANK_ACTION: ActionFormValues = { title: '', description: '', version: 0 };

// @spec DMAIC-ACT-002, DMAIC-ACT-003
function NewActionForm({
  tenantId,
  ticketId,
  onRefused,
}: ActionContext & { onRefused: (error: unknown) => Promise<void> }) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const form = useConfirmedForm<ActionFormValues, ActionTicket>({
    formKey: `improvement/rca/${ticketId}/new-action`,
    schema: actionSchema,
    initialValues: BLANK_ACTION,
    submit: async (values) => {
      try {
        const created = await repository.createAction(tenantId, ticketId, newActionOf(values));
        void queryClient.invalidateQueries({
          queryKey: improvementKeys.actions(tenantId, ticketId),
        });
        return created;
      } catch (error) {
        const refused =
          error instanceof TicketRefused || (isApiError(error) && error.kind === 'conflict');
        if (!refused) throw error;
        await onRefused(error);
        throw new ApiError('aborted');
      }
    },
    toValues: () => BLANK_ACTION,
    fieldPathForApiError: actionFieldOf,
  });
  return (
    <Form form={form} label="New action">
      <TextField form={form} name="title" label="Title" limit={MAX_TICKET_TITLE_LENGTH} />
      <TextField
        form={form}
        name="description"
        label="Description"
        multiline
        limit={MAX_TICKET_TEXT_LENGTH}
      />
      <SaveBar form={form} submitLabel="Add action" />
    </Form>
  );
}

// @spec DMAIC-ACT-005
function EditActionForm({ tenantId, ticketId, action }: ActionContext & { action: ActionTicket }) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const toValues = (saved: ActionTicket): ActionFormValues => ({
    title: saved.title,
    description: saved.description ?? '',
    version: saved.version,
  });
  const form = useConfirmedForm<ActionFormValues, ActionTicket>({
    formKey: `improvement/action/${action.id}`,
    schema: actionSchema,
    initialValues: toValues(action),
    submit: async (values) => {
      const saved = await asConflict(
        repository.updateAction(tenantId, ticketId, action.id, {
          ...newActionOf(values),
          status: action.status,
          version: values.version,
        }),
      );
      void queryClient.invalidateQueries({ queryKey: improvementKeys.actions(tenantId, ticketId) });
      return saved;
    },
    toValues,
    fieldPathForApiError: actionFieldOf,
    loadLatest: async () => {
      let cursor: string | null = null;
      do {
        const page = await repository.actions(tenantId, ticketId, cursor);
        const found = page.items.find((item) => item.id === action.id);
        if (found !== undefined) return found;
        cursor = page.nextCursor;
      } while (cursor !== null);
      throw new ApiError('notFound');
    },
  });
  return (
    <Form form={form} label="Edit action">
      <TextField form={form} name="title" label="Title" limit={MAX_TICKET_TITLE_LENGTH} />
      <TextField
        form={form}
        name="description"
        label="Description"
        multiline
        limit={MAX_TICKET_TEXT_LENGTH}
      />
      <SaveBar form={form} submitLabel="Save action" />
    </Form>
  );
}

function ActionItem({
  tenantId,
  ticketId,
  action,
  editable,
  busy,
  perform,
}: ActionContext & {
  action: ActionTicket;
  editable: boolean;
  busy: boolean;
  perform: Perform;
}) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const headingId = useId();
  const [editing, setEditing] = useState(false);
  const done = action.status === 'DONE';
  return (
    <article aria-labelledby={headingId}>
      <h4 id={headingId}>{action.title}</h4>
      {action.description !== null && <p>{action.description}</p>}
      <p>{`Status: ${done ? 'Done' : action.status === 'OPEN' ? 'Open' : action.status}`}</p>
      {editable && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              perform(
                () =>
                  repository.updateAction(tenantId, ticketId, action.id, {
                    title: action.title,
                    description: action.description,
                    status: done ? 'OPEN' : 'DONE',
                    version: action.version,
                  }),
                () => {
                  void queryClient.invalidateQueries({
                    queryKey: improvementKeys.actions(tenantId, ticketId),
                  });
                },
              );
            }}
          >
            {done ? 'Mark open' : 'Mark done'}
          </button>
          <button
            type="button"
            aria-expanded={editing}
            onClick={() => {
              setEditing((open) => !open);
            }}
          >
            Edit
          </button>
          {editing && <EditActionForm tenantId={tenantId} ticketId={ticketId} action={action} />}
        </>
      )}
    </article>
  );
}

/** The RCA ticket's action tickets, oldest first, with writers' controls on an open ticket. */
// @spec DMAIC-ACT-001, DMAIC-ACT-004
export function ActionList({
  tenantId,
  ticketId,
  editable,
  busy,
  perform,
  onRefused,
}: ActionContext & {
  editable: boolean;
  busy: boolean;
  perform: Perform;
  onRefused: (error: unknown) => Promise<void>;
}) {
  const repository = useImprovementRepository();
  const headingId = useId();
  const [adding, setAdding] = useState(false);
  const actions = useInfiniteQuery({
    queryKey: improvementKeys.actions(tenantId, ticketId),
    queryFn: ({ pageParam }) => repository.actions(tenantId, ticketId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = actions.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId}>Action tickets</h3>
      {actions.isError ? (
        <LoadFailure
          error={actions.error}
          onRetry={() => {
            void actions.refetch();
          }}
        />
      ) : actions.data !== undefined && items.length === 0 ? (
        <p>No actions yet.</p>
      ) : (
        items.map((action) => (
          <ActionItem
            key={action.id}
            tenantId={tenantId}
            ticketId={ticketId}
            action={action}
            editable={editable}
            busy={busy}
            perform={perform}
          />
        ))
      )}
      {actions.hasNextPage && (
        <button
          type="button"
          disabled={actions.isFetchingNextPage}
          onClick={() => {
            void actions.fetchNextPage();
          }}
        >
          Show more actions
        </button>
      )}
      {editable && (
        <>
          <button
            type="button"
            aria-expanded={adding}
            onClick={() => {
              setAdding((open) => !open);
            }}
          >
            Add an action
          </button>
          {adding && (
            <NewActionForm tenantId={tenantId} ticketId={ticketId} onRefused={onRefused} />
          )}
        </>
      )}
    </section>
  );
}
