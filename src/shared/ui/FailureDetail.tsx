import { createContext, useContext, type ReactNode } from 'react';

/** What a failed request can be traced by. */
export interface FailureTrace {
  /** The correlation ID the API logged the request under. */
  readonly reference?: string;
  readonly request?: {
    readonly method: string;
    readonly path: string;
    /** The response's status and detail, or why there was none. */
    readonly outcome: string;
  };
}

const FailureDetailContext = createContext(false);

/** Whether failures show their request line; the composition root sets it from the profile. */
export function FailureDetailProvider({
  value,
  children,
}: {
  readonly value: boolean;
  readonly children: ReactNode;
}) {
  return <FailureDetailContext.Provider value={value}>{children}</FailureDetailContext.Provider>;
}

/** The reference, in every profile, and the request line while the failure detail is enabled. */
// @spec SHELL-FAIL-005, SHELL-FAIL-006, FORM-SAVE-013
export function FailureDetail({ trace }: { readonly trace: FailureTrace | undefined }) {
  const detailed = useContext(FailureDetailContext);
  if (trace === undefined) return null;
  const { reference, request } = trace;
  return (
    <>
      {reference !== undefined && <p className="failure-reference">{`Reference: ${reference}`}</p>}
      {detailed && request !== undefined && (
        <p className="failure-request">{`${request.method} ${request.path} → ${request.outcome}`}</p>
      )}
    </>
  );
}
