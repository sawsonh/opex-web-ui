import { useState } from 'react';
import { Link } from 'react-router';
import type { UserContext } from '../../platform/auth/userContext';
import { DiscardChangesDialog } from '../../shared/forms/dialogs';
import { useShell } from '../shellContext';

/** The signed-in user's menu. Sign-out asks first while any form has unsaved changes. */
// @spec SHELL-LAYOUT-002, FORM-GUARD-004, AUTH-END-001
export function UserMenu({ user }: { readonly user: UserContext }) {
  const { config, session, unsavedChanges } = useShell();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const signOut = () => {
    void session.signOut();
  };
  return (
    <div className="user-menu">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {user.email}
      </button>
      {open && (
        <ul>
          {config.auth.kind === 'cognito' && (
            <li>
              <Link to="/account/password">Change password</Link>
            </li>
          )}
          <li>
            <button
              type="button"
              onClick={() => {
                if (unsavedChanges.anyDirty()) setConfirming(true);
                else signOut();
              }}
            >
              Sign out
            </button>
          </li>
        </ul>
      )}
      {confirming && (
        <DiscardChangesDialog
          onStay={() => {
            setConfirming(false);
          }}
          onDiscard={() => {
            setConfirming(false);
            unsavedChanges.discardAll();
            signOut();
          }}
        />
      )}
    </div>
  );
}
