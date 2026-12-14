import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { AuthError } from '../../platform/auth/authError';
import type { UserContext } from '../../platform/auth/userContext';
import type { Pool } from '../../shared/domain/session';
import { useShell } from '../shellContext';
import { safeReturnTo } from './returnTo';

const THROTTLE_SECONDS = 30;

/** The pool a sign-in route belongs to: `/admin/…` routes are the admin pool's. */
export function usePool(): Pool {
  return useLocation().pathname.startsWith('/admin/') ? 'admin' : 'main';
}

export function signInPath(pool: Pool): string {
  return pool === 'admin' ? '/admin/sign-in' : '/sign-in';
}

export function forgotPath(pool: Pool): string {
  return `${signInPath(pool)}/forgot`;
}

function asAuthError(error: unknown): AuthError {
  return error instanceof AuthError ? error : new AuthError('network');
}

export interface Attempt {
  /** True while a request is in flight or a throttle countdown runs. */
  readonly busy: boolean;
  /** What to tell the user about the last failure, if anything. */
  readonly problem: AuthError | null;
  /** Seconds left before another attempt, while throttled. */
  readonly secondsLeft: number;
  /** Runs `action` unless busy; resolves to its result, or `undefined` if it failed. */
  run<T>(action: () => Promise<T>, onError?: (error: AuthError) => void): Promise<T | undefined>;
}

/** One request to Cognito at a time, its failure, and the countdown after throttling. */
// @spec AUTH-SIGNIN-008, AUTH-SIGNIN-016, AUTH-SIGNIN-017
export function useAttempt(): Attempt {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<AuthError | null>(null);
  const [throttledUntil, setThrottledUntil] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (throttledUntil === null) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((throttledUntil - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        setThrottledUntil(null);
        setProblem(null);
      }
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, [throttledUntil]);

  const busy = pending || secondsLeft > 0;
  const run = useCallback(
    async <T,>(action: () => Promise<T>, onError?: (error: AuthError) => void) => {
      if (inFlight.current || secondsLeft > 0) return undefined;
      inFlight.current = true;
      setPending(true);
      setProblem(null);
      try {
        return await action();
      } catch (thrown) {
        const error = asAuthError(thrown);
        setProblem(error);
        if (error.kind === 'tooManyAttempts') {
          setThrottledUntil(Date.now() + THROTTLE_SECONDS * 1000);
          setSecondsLeft(THROTTLE_SECONDS);
        }
        onError?.(error);
        return undefined;
      } finally {
        inFlight.current = false;
        setPending(false);
      }
    },
    [secondsLeft],
  );
  return { busy, problem, secondsLeft, run };
}

/** The message for a failed request; `overrides` replaces it for some kinds. */
export function Problem({
  attempt,
  pool,
  overrides = {},
}: {
  readonly attempt: Attempt;
  readonly pool: Pool;
  readonly overrides?: Partial<Record<AuthError['kind'], string>>;
}) {
  const { problem, secondsLeft } = attempt;
  if (problem === null) return null;
  const override = overrides[problem.kind];
  let message: ReactNode;
  if (override !== undefined) message = override;
  else {
    switch (problem.kind) {
      case 'invalidCredentials':
        message = 'Email or password is incorrect';
        break;
      case 'invalidCode':
        message = 'That code is not valid. Try again.';
        break;
      case 'passwordPolicy':
        message = problem.message;
        break;
      case 'passwordResetRequired':
        message = (
          <>
            You need to reset your password. <Link to={forgotPath(pool)}>Forgot password</Link>
          </>
        );
        break;
      case 'tooManyAttempts':
        message = `Too many attempts. Try again in ${String(secondsLeft)} seconds.`;
        break;
      case 'challengeExpired':
        message = 'Sign-in took too long. Start again.';
        break;
      case 'network':
      case 'sessionEnded':
        message = "Can't reach the sign-in service. Try again.";
    }
  }
  return <p role="alert">{message}</p>;
}

/** Marks the tab signed in and leaves the sign-in page for return-to, or else home. */
// @spec AUTH-SIGNIN-012
export function useCompleteSignIn(): (user: UserContext) => void {
  const { session } = useShell();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (user) => {
    session.signedIn(user);
    const to = safeReturnTo(params.get('returnTo'), window.location.origin) ?? '/';
    void navigate(to, { replace: true });
  };
}
