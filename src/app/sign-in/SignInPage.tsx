import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import type { AuthGateway, SignInStep } from '../../platform/auth/cognitoGateway';
import type { LocalGateway } from '../../platform/auth/localGateway';
import type { UserContext } from '../../platform/auth/userContext';
import type { LocalIdentity } from '../../platform/config/profileConfig';
import type { Pool } from '../../shared/domain/session';
import { signedInUser } from '../session';
import { useShell } from '../shellContext';
import { Problem, forgotPath, useAttempt, useCompleteSignIn, usePool } from './authForm';
import { QrCode } from './QrCode';

type Step =
  | { readonly kind: 'credentials' }
  | { readonly kind: 'newPassword' }
  | { readonly kind: 'totpSetup'; readonly secret: string; readonly otpauthUri: string }
  | { readonly kind: 'totp' };

function submitted(handler: () => void) {
  return (event: SyntheticEvent) => {
    event.preventDefault();
    handler();
  };
}

function CodeInput({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  return (
    <label>
      Authenticator code
      <input
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        required
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

/** Email and password, then whichever challenges Cognito asks for. */
// @spec AUTH-SIGNIN-001, AUTH-SIGNIN-002, AUTH-SIGNIN-003, AUTH-SIGNIN-004, AUTH-SIGNIN-005
// @spec AUTH-SIGNIN-007, AUTH-SIGNIN-009, AUTH-SIGNIN-010, AUTH-SIGNIN-011, AUTH-SIGNIN-015
// @spec AUTH-SIGNIN-018, AUTH-PWD-003
function CognitoSignIn({ gateway, pool }: { readonly gateway: AuthGateway; readonly pool: Pool }) {
  const complete = useCompleteSignIn();
  const attempt = useAttempt();
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');

  async function advance(action: () => Promise<SignInStep>) {
    const next = await attempt.run(action, (error) => {
      if (error.kind === 'challengeExpired') setStep({ kind: 'credentials' });
    });
    if (next === undefined) return;
    setCode('');
    switch (next.step) {
      case 'done':
        complete(next.user);
        return;
      case 'newPasswordRequired':
        setStep({ kind: 'newPassword' });
        return;
      case 'totpSetupRequired':
        setStep({ kind: 'totpSetup', secret: next.secret, otpauthUri: next.otpauthUri });
        return;
      case 'totpRequired':
        setStep({ kind: 'totp' });
    }
  }

  const problem = <Problem attempt={attempt} pool={pool} />;
  switch (step.kind) {
    case 'credentials':
      return (
        <>
          {problem}
          <form
            onSubmit={submitted(() => {
              void advance(() => gateway.signIn(pool, email.trim(), password));
            })}
          >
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
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                }}
              />
            </label>
            <button type="submit" disabled={attempt.busy}>
              Sign in
            </button>
          </form>
          <Link to={forgotPath(pool)}>Forgot password</Link>
        </>
      );
    case 'newPassword':
      return (
        <>
          <p>Choose a new password to finish signing in.</p>
          {problem}
          <form
            onSubmit={submitted(() => {
              void advance(() => gateway.completeNewPassword(newPassword));
            })}
          >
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
              Set password
            </button>
          </form>
        </>
      );
    case 'totpSetup':
      return (
        <>
          <p>Scan this code with your authenticator app, then enter the code it shows.</p>
          <QrCode text={step.otpauthUri} label="QR code for your authenticator app" />
          <p>
            Or enter this key: <code>{step.secret}</code>
          </p>
          {problem}
          <form
            onSubmit={submitted(() => {
              void advance(() => gateway.completeTotpSetup(code.trim()));
            })}
          >
            <CodeInput value={code} onChange={setCode} />
            <button type="submit" disabled={attempt.busy}>
              Verify
            </button>
          </form>
        </>
      );
    case 'totp':
      return (
        <>
          {problem}
          <form
            onSubmit={submitted(() => {
              void advance(() => gateway.completeTotp(code.trim()));
            })}
          >
            <CodeInput value={code} onChange={setCode} />
            <button type="submit" disabled={attempt.busy}>
              Verify
            </button>
          </form>
        </>
      );
  }
}

/** The development identities, in place of the form. */
// @spec AUTH-LOCAL-001, AUTH-LOCAL-002
function LocalSignIn({
  gateway,
  identities,
  pool,
}: {
  readonly gateway: LocalGateway;
  readonly identities: readonly LocalIdentity[];
  readonly pool: Pool;
}) {
  const complete = useCompleteSignIn();
  const attempt = useAttempt();
  return (
    <>
      <Problem attempt={attempt} pool={pool} />
      <ul aria-label="Development identities">
        {identities.map(({ label }) => (
          <li key={label}>
            <button
              type="button"
              disabled={attempt.busy}
              onClick={() => {
                void attempt
                  .run(() => gateway.signInAs(label))
                  .then((user) => {
                    if (user) complete(user);
                  });
              }}
            >
              Sign in as {label}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// @spec AUTH-SIGNIN-013
function AlreadySignedIn({ user }: { readonly user: UserContext }) {
  const { session } = useShell();
  return (
    <>
      <p>{`You're signed in as ${user.email}`}</p>
      <Link to="/">Go to OpEx</Link>
      <button type="button" onClick={() => void session.signOut()}>
        Sign out
      </button>
    </>
  );
}

/** `/sign-in` and `/admin/sign-in`. */
// @spec AUTH-SIGNIN-014
export default function SignInPage() {
  const { session, signIn } = useShell();
  const pool = usePool();
  const user = signedInUser(session.viewer());
  return (
    <>
      <h1>{pool === 'admin' ? 'Administrator sign in' : 'Sign in'}</h1>
      {user ? (
        <AlreadySignedIn user={user} />
      ) : (
        <>
          {signIn.kind === 'local' ? (
            <LocalSignIn gateway={signIn.gateway} identities={signIn.identities} pool={pool} />
          ) : (
            <CognitoSignIn gateway={signIn.gateway} pool={pool} />
          )}
          <p>
            No account? <Link to="/request-access">Request access</Link>
          </p>
        </>
      )}
    </>
  );
}
