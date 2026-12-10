import { describe, expect, it } from 'vitest';
import { directionLabel, fieldsInWords, phaseLabel, stateLabel, verificationText } from './wording';

// @spec DMAIC-VIEW-001, DMAIC-VIEW-002
describe('phase and state wording', () => {
  it('names each phase and state, and shows others as sent', () => {
    expect(['DEFINE', 'MEASURE', 'ANALYZE', 'IMPROVE', 'CONTROL'].map(phaseLabel)).toEqual([
      'Define',
      'Measure',
      'Analyze',
      'Improve',
      'Control',
    ]);
    expect(phaseLabel('SUSTAIN')).toBe('SUSTAIN');
    expect(stateLabel('OPEN')).toBe('Open');
    expect(stateLabel('CLOSED')).toBe('Closed');
    expect(stateLabel('ARCHIVED')).toBe('ARCHIVED');
  });
});

// @spec DMAIC-VIEW-003
describe('direction wording', () => {
  it('reads Up and Down, and others as sent', () => {
    expect(directionLabel('UP')).toBe('Up');
    expect(directionLabel('DOWN')).toBe('Down');
    expect(directionLabel('FLAT')).toBe('FLAT');
  });
});

// @spec DMAIC-PHASE-002, DMAIC-PHASE-009
describe('gate fields in words', () => {
  it('names one, two, or more fields', () => {
    expect(fieldsInWords(['baseline'])).toBe('a baseline');
    expect(fieldsInWords(['metric', 'goal'])).toBe('a metric and a goal');
    expect(fieldsInWords(['metric', 'goal', 'rca'])).toBe('a metric, a goal, and a root cause');
  });

  it('shows a field it doesn’t know as given', () => {
    expect(fieldsInWords(['owner'])).toBe('owner');
  });
});

// @spec DMAIC-VER-001
describe('verification wording', () => {
  it('reads each status, and others as sent', () => {
    expect(verificationText('NOT_STARTED')).toBe(
      'Not started — set a control period to verify the improvement.',
    );
    expect(verificationText('PENDING')).toBe(
      "Waiting for data — the control period isn't fully collected yet.",
    );
    expect(verificationText('NO_DATA')).toBe(
      'No data — the baseline or control period has no value.',
    );
    expect(verificationText('VERIFIED')).toBe('Verified');
    expect(verificationText('NOT_VERIFIED')).toBe('Not verified');
    expect(verificationText('STALE')).toBe('STALE');
  });
});
