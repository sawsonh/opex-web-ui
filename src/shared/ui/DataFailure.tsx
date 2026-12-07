export type DataFailureState =
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'defect'; readonly description: string };

export interface DataFailureProps {
  readonly failure: DataFailureState;
  readonly onRetry?: () => void;
}

export function DataFailure(_props: DataFailureProps): never {
  throw new Error('Not implemented');
}
