import { describe, expect, it } from 'vitest';
import {
  MAX_ACTION_TITLE_LENGTH,
  MAX_OTHER_ANSWER_LENGTH,
  MAX_RCA_LENGTH,
  OTHER_CHOICE,
  blankFeedback,
  feedbackConfirmation,
  feedbackEntries,
} from './feedback';
import type { Anomaly } from './report';

const question = (questionId: string) => ({
  questionId,
  question: `${questionId}?`,
  choices: [
    { choiceId: `${questionId}-yes`, text: 'Yes' },
    { choiceId: `${questionId}-no`, text: 'No' },
  ],
});
const suggestion = { determined: true, text: 's' };
const anomaly = (anomalyId: string, questions: string[]): Anomaly => ({
  anomalyId,
  metric: 'm',
  scope: 'combined',
  direction: 'UP',
  observation: 'o',
  questionnaire: questions.map(question),
  hypothesizedRca: suggestion,
  recommendedAction: suggestion,
});
const A = anomaly('a1', ['q1', 'q2']);
const B = anomaly('b1', ['q3']);

describe('feedback limits', () => {
  it('match the HLD’s business rules', () => {
    expect([MAX_OTHER_ANSWER_LENGTH, MAX_RCA_LENGTH, MAX_ACTION_TITLE_LENGTH]).toEqual([
      1000, 4000, 200,
    ]);
  });
});

// @spec INS-FB-001
describe('blank feedback', () => {
  it('has a verdict and one answer per question for each anomaly', () => {
    expect(blankFeedback([A, B])).toEqual([
      {
        verdict: '',
        answers: [
          { choice: '', otherText: '' },
          { choice: '', otherText: '' },
        ],
        rca: '',
        action: '',
      },
      { verdict: '', answers: [{ choice: '', otherText: '' }], rca: '', action: '' },
    ]);
  });
});

// @spec INS-FB-002, INS-FB-007
describe('the feedback submission', () => {
  it('sends a legitimate issue’s RCA and action, trimmed, and its chosen or Other answers', () => {
    expect(
      feedbackEntries(
        [A, B],
        [
          {
            verdict: 'LEGITIMATE',
            answers: [
              { choice: 'q1-yes', otherText: 'ignored' },
              { choice: OTHER_CHOICE, otherText: '  Holidays  ' },
            ],
            rca: '  One reviewer.  ',
            action: ' Add a reviewer ',
          },
          {
            verdict: 'FALSE_FLAG',
            answers: [{ choice: 'q3-no', otherText: '' }],
            rca: 'typed before switching',
            action: 'typed before switching',
          },
        ],
      ),
    ).toEqual([
      {
        anomalyId: 'a1',
        verdict: 'LEGITIMATE',
        answers: [
          { questionId: 'q1', choiceId: 'q1-yes' },
          { questionId: 'q2', otherText: 'Holidays' },
        ],
        rca: 'One reviewer.',
        action: { title: 'Add a reviewer' },
      },
      {
        anomalyId: 'b1',
        verdict: 'FALSE_FLAG',
        answers: [{ questionId: 'q3', choiceId: 'q3-no' }],
      },
    ]);
  });

  it('leaves out an action item left blank', () => {
    const [entry] = feedbackEntries(
      [B],
      [
        {
          verdict: 'LEGITIMATE',
          answers: [{ choice: 'q3-yes', otherText: '' }],
          rca: 'r',
          action: '  ',
        },
      ],
    );
    expect(entry).not.toHaveProperty('action');
    expect(entry).toHaveProperty('rca', 'r');
  });
});

// @spec INS-FB-005
describe('the feedback confirmation', () => {
  it('counts one anomaly in the singular', () => {
    expect(feedbackConfirmation(1)).toBe(
      "Submit feedback on 1 anomaly? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts.",
    );
  });

  it('counts several anomalies in the plural', () => {
    expect(feedbackConfirmation(3)).toBe(
      "Submit feedback on 3 anomalies? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts.",
    );
  });
});
