import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import type { AuthGateway } from '../../platform/auth/cognitoGateway';
import type { Pool } from '../../shared/domain/session';
import { NotFound } from '../pages/StatusPages';
import { useShell } from '../shellContext';
import { Problem, signInPath, useAttempt, usePool } from './authForm';

type Step = 'email' | 'code' | 'done';

// @spec AUTH-PWD-001, AUTH-PWD-003, AUTH-PWD-005, AUTH-SIGNIN-009, AUTH-SIGNIN-010
// @spec AUTH-SIGNIN-018
function ResetPassword({ gateway, pool }: { readonly gateway: AuthGateway; readonly pool: Pool }) {
  const attempt = useAttempt();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  function sendCode(event: SyntheticEvent) {
    event.preventDefault();
    const address = email.trim();
    void attempt
      .run(async () => {
        await gateway.requestPasswordReset(pool, address);
        return true;
      })
      .then((sent) => {
        if (sent) {
          setEmail(address);
          setStep('code');
        }
      });
  }

  function reset(event: SyntheticEvent) {
    event.preventDefault();
    void attempt
      .run(async () => {
        await gateway.confirmPasswordReset(pool, email, code.trim(), newPassword);
        return true;
      })
      .then((done) => {
        if (done) setStep('done');
      });
  }

  if (step === 'done') {
    return (
      <>
        <p role="status">Your password has been reset.</p>
        <Link to={signInPath(pool)}>Sign in</Link>
      </>
    );
  }
  return (
    <>
      <Problem attempt={attempt} pool={pool} />
      {step === 'email' ? (
        <form onSubmit={sendCode}>
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
            />
          </label>
          <button type="submit" disabled={attempt.busy}>
            Send code
          </button>
        </form>
      ) : (
        <>
          <p>If {email} has an account, a code has been sent to it.</p>
          <form onSubmit={reset}>
            <label>
              Code
              <input
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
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
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                }}
              />
            </label>
            <button type="submit" disabled={attempt.busy}>
              Reset password
            </button>
          </form>
        </>
      )}
      <Link to={signInPath(pool)}>Back to sign in</Link>
    </>
  );
}

/** `/sign-in/forgot` and `/admin/sign-in/forgot`; not found in LOCAL. */
// @spec AUTH-LOCAL-002
export default function ForgotPasswordPage() {
  const { signIn } = useShell();
  const pool = usePool();
  if (signIn.kind === 'local') return <NotFound />;
  return (
    <>
      <h1>Reset your password</h1>
      <ResetPassword gateway={signIn.gateway} pool={pool} />
    </>
  );
}
