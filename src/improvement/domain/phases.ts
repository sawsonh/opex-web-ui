import { PHASES, type Phase, type RcaTicketSummary } from './ticket';

/** A field a phase gate needs. */
export type GateField = 'metric' | 'goal' | 'baseline' | 'rca';

/** What entering each phase needs, beyond what earlier phases needed. */
const GATES: Readonly<Record<Phase, readonly GateField[]>> = {
  DEFINE: [],
  MEASURE: ['metric', 'goal'],
  ANALYZE: ['baseline'],
  IMPROVE: ['rca'],
  CONTROL: [],
};

/** The phase after `phase`, or `null` in Control. */
// @spec DMAIC-PHASE-001
export function nextPhase(phase: Phase): Phase | null {
  return PHASES[PHASES.indexOf(phase) + 1] ?? null;
}

/** Every phase before `phase`, in order. */
// @spec DMAIC-PHASE-003
export function earlierPhases(phase: Phase): readonly Phase[] {
  return PHASES.slice(0, PHASES.indexOf(phase));
}

/** The gate fields the stored ticket lacks for a move to `phase`. */
// @spec DMAIC-PHASE-002
export function missingFor(
  ticket: Pick<RcaTicketSummary, 'metric' | 'goal' | 'baseline' | 'rca'>,
  phase: Phase,
): readonly GateField[] {
  return GATES[phase].filter((field) => ticket[field] === null);
}

/** The gate fields that can't be emptied while a ticket is in `phase`, with the phase each opens. */
// @spec DMAIC-EDIT-004
export function requiredIn(phase: Phase): ReadonlyMap<GateField, Phase> {
  const required = new Map<GateField, Phase>();
  for (const reached of PHASES.slice(0, PHASES.indexOf(phase) + 1)) {
    for (const field of GATES[reached]) required.set(field, reached);
  }
  return required;
}
