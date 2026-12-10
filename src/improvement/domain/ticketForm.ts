import type { Goal, NewAction, NewTicket, Period, RcaTicket, TicketUpdate } from './ticket';

/** A ticket form's values: selects and dates as strings, empty when unset. */
export interface TicketFormValues {
  readonly title: string;
  readonly problem: string;
  /** Dimension route segment, or '' for no metric. */
  readonly area: string;
  readonly metric: string;
  /** Source item, or '' for the whole tenant. */
  readonly project: string;
  readonly goal: Goal | '';
  /** `YYYY-MM-DD`, or '' when unset; likewise the other dates. */
  readonly baselineFrom: string;
  readonly baselineTo: string;
  readonly rca: string;
  readonly controlFrom: string;
  readonly controlTo: string;
  /** The version of the ticket these values were loaded from. */
  readonly version: number;
}

export interface ActionFormValues {
  readonly title: string;
  readonly description: string;
  readonly version: number;
}

export const BLANK_TICKET: TicketFormValues = {
  title: '',
  problem: '',
  area: '',
  metric: '',
  project: '',
  goal: '',
  baselineFrom: '',
  baselineTo: '',
  rca: '',
  controlFrom: '',
  controlTo: '',
  version: 0,
};

const text = (value: string) => {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const period = (from: string, to: string): Period | null =>
  from === '' && to === '' ? null : { from, to };

/** A stored ticket as form values. */
// @spec DMAIC-EDIT-001
export function ticketValues(ticket: RcaTicket): TicketFormValues {
  return {
    title: ticket.title,
    problem: ticket.problem ?? '',
    area: ticket.metric?.area ?? '',
    metric: ticket.metric?.metric ?? '',
    project: ticket.metric?.project ?? '',
    goal: ticket.goal ?? '',
    baselineFrom: ticket.baseline?.from ?? '',
    baselineTo: ticket.baseline?.to ?? '',
    rca: ticket.rca ?? '',
    controlFrom: ticket.control?.from ?? '',
    controlTo: ticket.control?.to ?? '',
    version: ticket.version,
  };
}

/** The creation body: text trimmed, empty text and an unchosen metric or goal as `null`. */
// @spec DMAIC-NEW-002
export function newTicketOf(values: TicketFormValues): NewTicket {
  return {
    title: values.title.trim(),
    problem: text(values.problem),
    metric:
      values.area === '' || values.metric === ''
        ? null
        : {
            area: values.area,
            metric: values.metric,
            project: values.project === '' ? null : values.project,
          },
    goal: values.goal === '' ? null : values.goal,
  };
}

/** The save body, with the form's version. */
// @spec DMAIC-EDIT-005
export function ticketUpdateOf(values: TicketFormValues): TicketUpdate {
  return {
    ...newTicketOf(values),
    baseline: period(values.baselineFrom, values.baselineTo),
    rca: text(values.rca),
    control: period(values.controlFrom, values.controlTo),
    version: values.version,
  };
}

/** An action's body: text trimmed, an empty description as `null`. */
// @spec DMAIC-ACT-002
export function newActionOf(values: Pick<ActionFormValues, 'title' | 'description'>): NewAction {
  return { title: values.title.trim(), description: text(values.description) };
}
