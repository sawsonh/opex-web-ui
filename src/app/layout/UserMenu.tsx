import { useState } from 'react';
import { Link } from 'react-router';
import type { UserContext } from '../../platform/auth/userContext';
import { useShell } from '../shellContext';

// @spec SHELL-LAYOUT-002
export function UserMenu({ user }: { readonly user: UserContext }) {
  const { config, session } = useShell();
  const [open, setOpen] = useState(false);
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
            <button type="button" onClick={() => void session.signOut()}>
              Sign out
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
