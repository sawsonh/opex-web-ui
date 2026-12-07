import { useState, type SyntheticEvent } from 'react';
import type { AuthGateway } from '../../platform/auth/cognitoGateway';
import { NotFound } from '../pages/StatusPages';
import { signedInUser } from '../session';
import { useShell } from '../shellContext';
import { Problem, useAttempt } from './authForm';

// @spec AUTH-PWD-002, AUTH-PWD-003, AUTH-PWD-006, AUTH-SIGNIN-010
function ChangePassword({ gateway }: { readonly gateway: AuthGateway }) {
  const { session } = useShell();
  const attempt = useAttempt();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [changed, setChanged] = useState(false);
  const pool = signedInUser(session.viewer())?.pool ?? 'main';

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setChanged(false);
    void attempt
      .run(async () => {
        await gateway.changePassword(current, next);
        return true;
      })
      .then((done) => {
        if (!done) return;
        setCurrent('');
        setNext('');
        setChanged(true);
      });
  }

  return (
    <>
      {changed && <p role="status">Your password has been changed.</p>}
      <Problem
        attempt={attempt}
        pool={pool}
        overrides={{ invalidCredentials: 'Your current password is incorrect' }}
      />
      <form onSubmit={submit}>
        <label>
          Current password
          <input
            type="password"
            name="current-password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(event) => {
              setCurrent(event.target.value);
            }}
          />
        </label>
        <label>
          New password
          <input
            type="password"
            name="new-password"
            autoComplete="new-password"
            required
            value={next}
            onChange={(event) => {
              setNext(event.target.value);
            }}
          />
        </label>
        <button type="submit" disabled={attempt.busy}>
          Change password
        </button>
      </form>
    </>
  );
}

/** `/account/password`, for Cognito sessions; not found in LOCAL. */
// @spec AUTH-LOCAL-002
export default function ChangePasswordPage() {
  const { signIn } = useShell();
  if (signIn.kind === 'local') return <NotFound />;
  return (
    <>
      <h1>Change password</h1>
      <ChangePassword gateway={signIn.gateway} />
    </>
  );
}
