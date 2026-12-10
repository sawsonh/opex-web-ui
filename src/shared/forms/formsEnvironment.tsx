import { createContext, useContext } from 'react';
import type { SaveFailure } from './saveFailure';
import type { UnsavedChanges } from './unsavedChanges';

/** What the shell gives forms; see the Forms design, Composition. */
export interface FormsEnvironment {
  /** `null` for a failure that shows nothing. */
  failureOf(error: unknown): SaveFailure | null;
  /** The signed-in user's id; `null` writes no drafts. */
  readonly draftOwner: string | null;
  readonly storage: Storage;
  readonly unsavedChanges: UnsavedChanges;
}

export const FormsProvider = createContext<FormsEnvironment | null>(null);

export function useFormsEnvironment(): FormsEnvironment {
  const environment = useContext(FormsProvider);
  if (environment === null) throw new Error('A form is used outside FormsProvider.');
  return environment;
}
