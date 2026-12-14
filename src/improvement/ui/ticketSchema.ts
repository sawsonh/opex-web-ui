import type { FieldPath } from 'react-hook-form';
import { z } from 'zod';
import { limitedText } from '../../shared/forms';
import { controlStartProblem, periodProblem } from '../domain/periods';
import { requiredIn, type GateField } from '../domain/phases';
import { phaseLabel } from '../domain/wording';
import {
  MAX_TICKET_TEXT_LENGTH,
  MAX_TICKET_TITLE_LENGTH,
  isPhase,
  type Phase,
} from '../domain/ticket';
import type { ActionFormValues, TicketFormValues } from '../domain/ticketForm';

const title = limitedText(MAX_TICKET_TITLE_LENGTH, { required: 'Enter a title' });
const longText = limitedText(MAX_TICKET_TEXT_LENGTH);

/** Where each gate field's "needed" error shows. */
function gateErrorPath(field: GateField, values: TicketFormValues): keyof TicketFormValues {
  switch (field) {
    case 'metric':
      return values.area === '' ? 'area' : 'metric';
    case 'goal':
      return 'goal';
    case 'baseline':
      return 'baselineFrom';
    case 'rca':
      return 'rca';
  }
}

function emptied(field: GateField, values: TicketFormValues): boolean {
  switch (field) {
    case 'metric':
      return values.area === '' || values.metric === '';
    case 'goal':
      return values.goal === '';
    case 'baseline':
      return values.baselineFrom === '' && values.baselineTo === '';
    case 'rca':
      return values.rca.trim() === '';
  }
}

/** A ticket form's checks; `phase` is the stored ticket's, or `null` for a new ticket. */
// @spec DMAIC-NEW-001, DMAIC-EDIT-002, DMAIC-EDIT-003, DMAIC-EDIT-004
export function ticketSchema(phase: string | null) {
  const required: ReadonlyMap<GateField, Phase> =
    phase !== null && isPhase(phase) ? requiredIn(phase) : new Map<GateField, Phase>();
  return z
    .object({
      title,
      problem: longText,
      area: z.string(),
      metric: z.string(),
      project: z.string(),
      goal: z.enum(['', 'INCREASE', 'DECREASE']),
      baselineFrom: z.string(),
      baselineTo: z.string(),
      rca: longText,
      controlFrom: z.string(),
      controlTo: z.string(),
      version: z.number(),
    })
    .superRefine((values, context) => {
      for (const [prefix, from, to] of [
        ['baseline', values.baselineFrom, values.baselineTo],
        ['control', values.controlFrom, values.controlTo],
      ] as const) {
        const problem = periodProblem(from, to);
        if (problem !== null) {
          const path = `${prefix}${problem.field === 'from' ? 'From' : 'To'}`;
          context.addIssue({ code: 'custom', path: [path], message: problem.message });
        }
      }
      const control = controlStartProblem(values.baselineTo, values.controlFrom);
      if (control !== null) {
        context.addIssue({ code: 'custom', path: ['controlFrom'], message: control });
      }
      for (const [field, opens] of required) {
        if (emptied(field, values)) {
          context.addIssue({
            code: 'custom',
            path: [gateErrorPath(field, values)],
            message: `Needed from the ${phaseLabel(opens)} phase on.`,
          });
        }
      }
    });
}

const POINTERS: Readonly<Record<string, FieldPath<TicketFormValues>>> = {
  '/title': 'title',
  '/problem': 'problem',
  '/rca': 'rca',
  '/goal': 'goal',
  '/metric': 'metric',
  '/metric/area': 'area',
  '/metric/metric': 'metric',
  '/metric/project': 'project',
  '/baseline': 'baselineFrom',
  '/baseline/from': 'baselineFrom',
  '/baseline/to': 'baselineTo',
  '/control': 'controlFrom',
  '/control/from': 'controlFrom',
  '/control/to': 'controlTo',
};

/** The ticket form field an API validation pointer names. */
// @spec DMAIC-EDIT-008
export const ticketFieldOf = (pointer: string): FieldPath<TicketFormValues> | undefined =>
  POINTERS[pointer];

export const actionSchema = z.object({ title, description: longText, version: z.number() });

export const actionFieldOf = (pointer: string): FieldPath<ActionFormValues> | undefined =>
  pointer === '/title' ? 'title' : pointer === '/description' ? 'description' : undefined;
