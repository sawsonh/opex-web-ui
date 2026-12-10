import type { Anomaly, FeedbackEntry, Verdict } from './report';

export const MAX_OTHER_ANSWER_LENGTH = 1000;
export const MAX_RCA_LENGTH = 4000;
export const MAX_ACTION_TITLE_LENGTH = 200;

/** The value of a question's answer that means "Other". */
export const OTHER_CHOICE = 'other';

/** One anomaly's answers as the form holds them. */
export interface AnomalyFeedbackValues {
  verdict: Verdict | '';
  answers: { choice: string; otherText: string }[];
  rca: string;
  action: string;
}

/** Blank values for each anomaly, in order. */
// @spec INS-FB-001
export function blankFeedback(anomalies: readonly Anomaly[]): AnomalyFeedbackValues[] {
  return anomalies.map((anomaly) => ({
    verdict: '',
    answers: anomaly.questionnaire.map(() => ({ choice: '', otherText: '' })),
    rca: '',
    action: '',
  }));
}

/** The submission for valid form values: one entry per anomaly, text trimmed. */
// @spec INS-FB-002, INS-FB-007
export function feedbackEntries(
  anomalies: readonly Anomaly[],
  values: readonly AnomalyFeedbackValues[],
): FeedbackEntry[] {
  return anomalies.map((anomaly, index) => {
    const value = values[index];
    if (value === undefined || value.verdict === '') {
      throw new Error(`Feedback for ${anomaly.anomalyId} is incomplete.`);
    }
    const answers = anomaly.questionnaire.map((question, at) => {
      const answer = value.answers[at];
      return answer?.choice === OTHER_CHOICE
        ? { questionId: question.questionId, otherText: answer.otherText.trim() }
        : { questionId: question.questionId, choiceId: answer?.choice ?? '' };
    });
    if (value.verdict === 'FALSE_FLAG') {
      return { anomalyId: anomaly.anomalyId, verdict: value.verdict, answers };
    }
    const action = value.action.trim();
    return {
      anomalyId: anomaly.anomalyId,
      verdict: value.verdict,
      answers,
      rca: value.rca.trim(),
      ...(action === '' ? {} : { action: { title: action } }),
    };
  });
}

// @spec INS-FB-005
export function feedbackConfirmation(anomalyCount: number): string {
  const counted = anomalyCount === 1 ? '1 anomaly' : `${String(anomalyCount)} anomalies`;
  return `Submit feedback on ${counted}? It can't be changed afterwards. An RCA ticket is opened for each legitimate issue, and publishing starts.`;
}
