import type { FailureTrace } from '../ui/FailureDetail';

/** Why a save did not succeed, as forms present it. */
export type SaveFailure =
  | {
      readonly kind: 'validation';
      readonly fieldErrors: Readonly<Record<string, readonly string[]>>;
      readonly detail?: string;
    }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'network'; readonly trace?: FailureTrace }
  | { readonly kind: 'server'; readonly trace?: FailureTrace }
  | { readonly kind: 'rateLimited'; readonly retryAfterSeconds?: number }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'defect'; readonly description: string; readonly trace?: FailureTrace };
