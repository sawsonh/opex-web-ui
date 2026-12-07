import type { DataFailureState } from '../../shared/ui/DataFailure';

export function dataFailureOf(_error: unknown): DataFailureState | null {
  throw new Error('Not implemented');
}
