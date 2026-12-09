import type { Report } from './report';

const STATUS_WORDS: Readonly<Record<string, string>> = {
  ANALYZING: 'Analyzing',
  PENDING_FEEDBACK: 'Awaiting feedback',
  PUBLISHING: 'Publishing',
  FINAL: 'Published',
};

const HEALTH_WORDS: Readonly<Record<string, string>> = {
  HEALTHY: 'Healthy',
  STABLE: 'Stable',
  WARNING: 'Warning',
  CRITICAL: 'Critical',
};

/** A report's status in words; any status the UI doesn't know is shown as sent. */
// @spec INS-READ-001
export function reportStatusLabel(report: Pick<Report, 'status' | 'failure'>): string {
  if (report.status === 'FAILED' && report.failure !== null) {
    return report.failure.workflow === 'ANALYZE' ? 'Analysis failed' : 'Publishing failed';
  }
  return STATUS_WORDS[report.status] ?? report.status;
}

// @spec INS-READ-010
export function healthLabel(status: string): string {
  return HEALTH_WORDS[status] ?? status;
}

export function isInProgress(status: string): boolean {
  return status === 'ANALYZING' || status === 'PUBLISHING';
}
