import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../platform/api/apiError';
import { useMetricCatalog } from '../../shared/charting';
import type { TenantId } from '../../shared/domain/tenantId';
import { Form, SaveBar, TextField, useConfirmedForm } from '../../shared/forms';
import { TicketRefused } from '../application/improvementRepository';
import { defaultGoal, findMetric } from '../domain/metrics';
import { MAX_TICKET_TEXT_LENGTH, MAX_TICKET_TITLE_LENGTH, type RcaTicket } from '../domain/ticket';
import {
  BLANK_TICKET,
  newTicketOf,
  ticketUpdateOf,
  ticketValues,
  type TicketFormValues,
} from '../domain/ticketForm';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { DateField } from './fields';
import { improvementKeys, searchWith } from './improvementQueries';
import { MetricFields } from './MetricFields';
import { ticketFieldOf, ticketSchema } from './ticketSchema';

/** A refusal of a save is a conflict to the form: the ticket changed or closed underneath. */
export async function asConflict<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    throw error instanceof TicketRefused ? new ApiError('conflict') : error;
  }
}

/** The new-ticket form, prefilled from a chart's link when it names a catalog metric. */
// @spec DMAIC-NEW-001, DMAIC-NEW-002, DMAIC-NEW-003, DMAIC-NEW-004
export function NewTicketForm({ tenantId }: { tenantId: TenantId }) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const catalog = useMetricCatalog();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [initialValues] = useState<TicketFormValues>(() => {
    const found = findMetric(catalog, params.get('area') ?? '', params.get('metric') ?? '');
    if (found === undefined) return BLANK_TICKET;
    return {
      ...BLANK_TICKET,
      area: found.area.area,
      metric: found.metric.id,
      project: params.get('project') ?? '',
      goal: defaultGoal(found.metric.betterDirection) ?? '',
    };
  });
  const [created, setCreated] = useState<string | null>(null);
  const form = useConfirmedForm<TicketFormValues, RcaTicket>({
    formKey: 'improvement/new',
    schema: ticketSchema(null),
    initialValues,
    submit: async (values) => {
      const ticket = await repository.create(tenantId, newTicketOf(values));
      queryClient.setQueryData(improvementKeys.ticket(tenantId, ticket.id), ticket);
      void queryClient.invalidateQueries({ queryKey: improvementKeys.lists(tenantId) });
      setCreated(ticket.id);
      return ticket;
    },
    toValues: () => initialValues,
    fieldPathForApiError: ticketFieldOf,
  });
  // Open the new ticket once the form has settled, so it leaves no draft behind.
  const saved = form.status === 'saved';
  useEffect(() => {
    if (saved && created !== null) {
      void navigate({
        search: searchWith(params, {
          new: null,
          area: null,
          metric: null,
          project: null,
          ticket: created,
        }),
      });
    }
  }, [saved, created, navigate, params]);
  return (
    <section aria-labelledby="new-ticket-heading">
      <h2 id="new-ticket-heading">New RCA ticket</h2>
      <Form form={form} label="New ticket">
        <TextField form={form} name="title" label="Title" limit={MAX_TICKET_TITLE_LENGTH} />
        <TextField
          form={form}
          name="problem"
          label="Problem"
          multiline
          limit={MAX_TICKET_TEXT_LENGTH}
        />
        <MetricFields form={form} tenantId={tenantId} />
        <SaveBar form={form} submitLabel="Create ticket" />
      </Form>
    </section>
  );
}

/** An open ticket's fields, saved with the version they were loaded from. */
// @spec DMAIC-EDIT-001, DMAIC-EDIT-005, DMAIC-EDIT-006, DMAIC-EDIT-008, DMAIC-EDIT-009
export function TicketForm({
  tenantId,
  ticket,
  onDirtyChange,
}: {
  tenantId: TenantId;
  ticket: RcaTicket;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const repository = useImprovementRepository();
  const queryClient = useQueryClient();
  const key = improvementKeys.ticket(tenantId, ticket.id);
  const form = useConfirmedForm<TicketFormValues, RcaTicket>({
    formKey: `improvement/rca/${ticket.id}`,
    schema: ticketSchema(ticket.phase),
    initialValues: ticketValues(ticket),
    submit: async (values) => {
      const saved = await asConflict(
        repository.update(tenantId, ticket.id, ticketUpdateOf(values)),
      );
      queryClient.setQueryData(key, saved);
      void queryClient.invalidateQueries({ queryKey: improvementKeys.lists(tenantId) });
      return saved;
    },
    toValues: ticketValues,
    fieldPathForApiError: ticketFieldOf,
    loadLatest: () =>
      queryClient.query({
        queryKey: key,
        queryFn: () => repository.ticket(tenantId, ticket.id),
        staleTime: 0,
      }),
  });
  const { dirty } = form;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      onDirtyChange(false);
    },
    [onDirtyChange],
  );
  return (
    <Form form={form} label="Ticket details">
      <TextField form={form} name="title" label="Title" limit={MAX_TICKET_TITLE_LENGTH} />
      <TextField
        form={form}
        name="problem"
        label="Problem"
        multiline
        limit={MAX_TICKET_TEXT_LENGTH}
      />
      <MetricFields form={form} tenantId={tenantId} />
      <fieldset>
        <legend>Baseline</legend>
        <DateField form={form} name="baselineFrom" label="Baseline start" />
        <DateField form={form} name="baselineTo" label="Baseline end" />
      </fieldset>
      <TextField
        form={form}
        name="rca"
        label="Root cause"
        multiline
        limit={MAX_TICKET_TEXT_LENGTH}
      />
      <fieldset>
        <legend>Control</legend>
        <DateField form={form} name="controlFrom" label="Control start" />
        <DateField form={form} name="controlTo" label="Control end" />
      </fieldset>
      <SaveBar form={form} submitLabel="Save changes" />
    </Form>
  );
}
