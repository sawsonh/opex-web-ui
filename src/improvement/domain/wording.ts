const PHASE_LABELS: Readonly<Record<string, string>> = {
  DEFINE: 'Define',
  MEASURE: 'Measure',
  ANALYZE: 'Analyze',
  IMPROVE: 'Improve',
  CONTROL: 'Control',
};

const STATE_LABELS: Readonly<Record<string, string>> = { OPEN: 'Open', CLOSED: 'Closed' };

const VERIFICATION_TEXT: Readonly<Record<string, string>> = {
  NOT_STARTED: 'Not started — set a control period to verify the improvement.',
  PENDING: "Waiting for data — the control period isn't fully collected yet.",
  NO_DATA: 'No data — the baseline or control period has no value.',
  VERIFIED: 'Verified',
  NOT_VERIFIED: 'Not verified',
};

const FIELD_WORDS: Readonly<Record<string, string>> = {
  metric: 'a metric',
  goal: 'a goal',
  baseline: 'a baseline',
  rca: 'a root cause',
};

const DIRECTIONS: Readonly<Record<string, string>> = { UP: 'Up', DOWN: 'Down' };

/** "Define" … "Control", or the value as sent. */
// @spec DMAIC-VIEW-001, DMAIC-VIEW-002
export function phaseLabel(phase: string): string {
  return PHASE_LABELS[phase] ?? phase;
}

/** "Open" or "Closed", or the value as sent. */
export function stateLabel(state: string): string {
  return STATE_LABELS[state] ?? state;
}

/** The Verification region's status line. */
// @spec DMAIC-VER-001
export function verificationText(status: string): string {
  return VERIFICATION_TEXT[status] ?? status;
}

/** Gate fields (`GateField`, or the API's names) in words: "a metric and a goal"; unknown names as given. */
// @spec DMAIC-PHASE-002, DMAIC-PHASE-009
export function fieldsInWords(fields: readonly string[]): string {
  const words = fields.map((field) => FIELD_WORDS[field] ?? field);
  if (words.length <= 2) return words.join(' and ');
  return `${words.slice(0, -1).join(', ')}, and ${String(words.at(-1))}`;
}

/** "Up" or "Down", or the value as sent. */
export function directionLabel(direction: string): string {
  return DIRECTIONS[direction] ?? direction;
}
