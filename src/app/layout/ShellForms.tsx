import { useMemo, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import { saveFailureOf } from '../../platform/api/saveFailure';
import { DiscardChangesDialog } from '../../shared/forms/dialogs';
import { FormsProvider, type FormsEnvironment } from '../../shared/forms/formsEnvironment';
import { useShell } from '../shellContext';

/**
 * Forms' environment for every route, and the router's one unsaved-changes blocker. Navigation
 * the session asked for, and changes of only the query string or hash, go through unasked.
 */
// @spec FORM-GUARD-001, FORM-GUARD-003
export function ShellForms({
  draftOwner,
  children,
}: {
  readonly draftOwner: string | null;
  readonly children: ReactNode;
}) {
  const { unsavedChanges, draftStorage } = useShell();
  const environment = useMemo<FormsEnvironment>(
    () => ({ failureOf: saveFailureOf, draftOwner, storage: draftStorage, unsavedChanges }),
    [draftOwner, draftStorage, unsavedChanges],
  );
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (unsavedChanges.consumeAllowance()) return false;
    if (currentLocation.pathname === nextLocation.pathname) return false;
    return unsavedChanges.anyDirty();
  });
  return (
    <FormsProvider value={environment}>
      {children}
      {blocker.state === 'blocked' && (
        <DiscardChangesDialog
          onStay={() => {
            blocker.reset();
          }}
          onDiscard={() => {
            unsavedChanges.discardAll();
            blocker.proceed();
          }}
        />
      )}
    </FormsProvider>
  );
}
