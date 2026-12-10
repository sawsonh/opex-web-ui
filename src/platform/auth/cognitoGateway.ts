import { createAmplifyContext } from 'aws-amplify';
import { createUserPoolsTokenProvider } from 'aws-amplify/adapter-core';
import {
  confirmResetPassword,
  confirmSignIn,
  fetchAuthSession,
  resetPassword,
  signIn,
  signOut,
  updatePassword,
  type SignInOutput,
} from 'aws-amplify/auth';
import { DefaultTokenStore } from 'aws-amplify/auth/cognito';
import type { Pool } from '../../shared/domain/session';
import { AuthError } from './authError';
import {
  POOL_KEY,
  SESSION_KEY_PREFIX,
  clearSessionEntries,
  type SessionGateway,
} from './sessionGateway';
import { userContextFrom, type UserContext } from './userContext';

type AmplifyContext = ReturnType<typeof createAmplifyContext>;

export type SignInStep =
  | { readonly step: 'done'; readonly user: UserContext }
  | { readonly step: 'newPasswordRequired' }
  | { readonly step: 'totpSetupRequired'; readonly secret: string; readonly otpauthUri: string }
  | { readonly step: 'totpRequired' };

/** Sign-in with passwords and challenges. Every method rejects with an `AuthError`. */
export interface AuthGateway extends SessionGateway {
  signIn(pool: Pool, email: string, password: string): Promise<SignInStep>;
  completeNewPassword(newPassword: string): Promise<SignInStep>;
  completeTotpSetup(code: string): Promise<SignInStep>;
  completeTotp(code: string): Promise<SignInStep>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  requestPasswordReset(pool: Pool, email: string): Promise<void>;
  confirmPasswordReset(pool: Pool, email: string, code: string, newPassword: string): Promise<void>;
}

export interface CognitoPool {
  readonly userPoolId: string;
  readonly clientId: string;
}

/** Amplify's refresh failures that mean the user must sign in again. */
const REFUSED_REFRESH: ReadonlySet<string> = new Set([
  'NotAuthorizedException',
  'TokenRevokedException',
  'UserNotFoundException',
  'PasswordResetRequiredException',
  'UserNotConfirmedException',
  'RefreshTokenReuseException',
]);

function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

/** `refused` is what `NotAuthorizedException` means for the call that failed. */
function toAuthError(
  error: unknown,
  refused: 'invalidCredentials' | 'challengeExpired' = 'invalidCredentials',
): AuthError {
  if (error instanceof AuthError) return error;
  const message = error instanceof Error ? error.message : '';
  switch (nameOf(error)) {
    case 'NotAuthorizedException':
      return new AuthError(/attempts exceeded/i.test(message) ? 'tooManyAttempts' : refused);
    case 'UserNotFoundException':
    case 'UserNotConfirmedException':
      return new AuthError('invalidCredentials');
    case 'SignInException':
      return new AuthError('challengeExpired');
    case 'CodeMismatchException':
    case 'ExpiredCodeException':
    case 'EnableSoftwareTokenMFAException':
      return new AuthError('invalidCode');
    case 'InvalidPasswordException':
    case 'PasswordHistoryPolicyViolationException':
      return new AuthError('passwordPolicy', message);
    case 'PasswordResetRequiredException':
      return new AuthError('passwordResetRequired');
    case 'TooManyRequestsException':
    case 'LimitExceededException':
    case 'TooManyFailedAttemptsException':
      return new AuthError('tooManyAttempts');
    default:
      return new AuthError('network');
  }
}

/** Sign-in and sessions for the QA and PROD profiles, through Amplify Auth. */
// @spec AUTH-SIGNIN-001, AUTH-SIGNIN-002, AUTH-SIGNIN-003, AUTH-SIGNIN-004, AUTH-SIGNIN-005
// @spec AUTH-SIGNIN-006, AUTH-SIGNIN-007, AUTH-SIGNIN-008, AUTH-SIGNIN-009, AUTH-SIGNIN-010
// @spec AUTH-SIGNIN-011, AUTH-SIGNIN-015, AUTH-PWD-001, AUTH-PWD-002, AUTH-PWD-004
// @spec AUTH-TOKEN-001, AUTH-TOKEN-002, AUTH-TOKEN-003, AUTH-TOKEN-004, AUTH-TOKEN-005
// @spec AUTH-TOKEN-006, AUTH-TOKEN-007, AUTH-END-001, AUTH-END-003
export function createCognitoGateway(options: {
  readonly mainPool: CognitoPool;
  readonly adminPool: CognitoPool;
  readonly storage: Storage;
}): AuthGateway {
  const { storage } = options;

  /** Amplify's token storage. Without a pool marker the session is over, so writes are dropped. */
  const tokenStorage = {
    getItem: (key: string) => Promise.resolve(storage.getItem(SESSION_KEY_PREFIX + key)),
    setItem: (key: string, value: string) => {
      if (storedPool() !== null) storage.setItem(SESSION_KEY_PREFIX + key, value);
      return Promise.resolve();
    },
    removeItem: (key: string) => {
      storage.removeItem(SESSION_KEY_PREFIX + key);
      return Promise.resolve();
    },
    clear: () => {
      clearSessionEntries(storage);
      return Promise.resolve();
    },
  };

  function connect({ userPoolId, clientId }: CognitoPool) {
    const Auth = { Cognito: { userPoolId, userPoolClientId: clientId } };
    const tokenProvider = createUserPoolsTokenProvider(Auth, tokenStorage);
    const tokenStore = new DefaultTokenStore();
    tokenStore.setAuthConfig(Auth);
    tokenStore.setKeyValueStorage(tokenStorage);
    return { context: createAmplifyContext({ Auth }, { Auth: { tokenProvider } }), tokenStore };
  }
  const pools = { main: connect(options.mainPool), admin: connect(options.adminPool) };

  let signInAttempt: { readonly pool: Pool; readonly email: string } | undefined;
  let tokenRequest: Promise<string> | undefined;

  function storedPool(): Pool | null {
    const pool = storage.getItem(POOL_KEY);
    return pool === 'main' || pool === 'admin' ? pool : null;
  }

  /** The stored user, read without contacting Cognito. */
  async function storedUser(): Promise<UserContext | null> {
    const pool = storedPool();
    const tokens = pool && (await pools[pool].tokenStore.loadTokens());
    if (!pool || !tokens) return null;
    return userContextFrom({
      pool,
      accessToken: tokens.accessToken.toString(),
      idToken: tokens.idToken?.toString() ?? '',
    });
  }

  async function storedAccessToken(pool: Pool): Promise<string | undefined> {
    return (await pools[pool].tokenStore.loadTokens())?.accessToken.toString();
  }

  async function toStep({ nextStep }: SignInOutput, email: string): Promise<SignInStep> {
    switch (nextStep.signInStep) {
      case 'DONE': {
        const user = await storedUser();
        if (user === null) throw new AuthError('network');
        return { step: 'done', user };
      }
      case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
        return { step: 'newPasswordRequired' };
      case 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP': {
        const setup = nextStep.totpSetupDetails;
        return {
          step: 'totpSetupRequired',
          secret: setup.sharedSecret,
          otpauthUri: setup.getSetupUri('OpEx', email).toString(),
        };
      }
      case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE':
        return { step: 'totpRequired' };
      case 'RESET_PASSWORD':
        throw new AuthError('passwordResetRequired');
      case 'CONFIRM_SIGN_UP':
        throw new AuthError('invalidCredentials');
      default:
        throw new AuthError('network');
    }
  }

  /** Runs one sign-in request; the pool marker outlives it only if it completes the sign-in. */
  async function advance(
    attempt: { readonly pool: Pool; readonly email: string },
    request: (context: AmplifyContext) => Promise<SignInOutput>,
  ): Promise<SignInStep> {
    storage.setItem(POOL_KEY, attempt.pool);
    let step: SignInStep | undefined;
    try {
      step = await toStep(await request(pools[attempt.pool].context), attempt.email);
      return step;
    } finally {
      if (step?.step === 'done') signInAttempt = undefined;
      else clearSessionEntries(storage);
    }
  }

  async function answerChallenge(challengeResponse: string): Promise<SignInStep> {
    if (signInAttempt === undefined) throw new AuthError('challengeExpired');
    try {
      return await advance(signInAttempt, (context) =>
        confirmSignIn(context, { challengeResponse }),
      );
    } catch (error) {
      throw toAuthError(error, 'challengeExpired');
    }
  }

  async function currentAccessToken(pool: Pool, forceRefresh: boolean): Promise<string> {
    let token: string | undefined;
    try {
      const session = await fetchAuthSession(pools[pool].context, { forceRefresh });
      token = session.tokens?.accessToken.toString();
    } catch (error) {
      throw new AuthError(REFUSED_REFRESH.has(nameOf(error)) ? 'sessionEnded' : 'network');
    }
    if (token === undefined) throw new AuthError('sessionEnded');
    return token;
  }

  return {
    sessionEndedMessage: 'Your session has ended. Sign in again.',

    async signIn(pool, email, password) {
      signInAttempt = { pool, email };
      try {
        return await advance(signInAttempt, (context) =>
          signIn(context, { username: email, password }),
        );
      } catch (error) {
        throw toAuthError(error);
      }
    },
    completeNewPassword: answerChallenge,
    completeTotpSetup: answerChallenge,
    completeTotp: answerChallenge,

    async changePassword(oldPassword, newPassword) {
      const pool = storedPool();
      if (pool === null) throw new AuthError('sessionEnded');
      try {
        await updatePassword(pools[pool].context, { oldPassword, newPassword });
      } catch (error) {
        throw toAuthError(error);
      }
    },

    async requestPasswordReset(pool, email) {
      try {
        await resetPassword(pools[pool].context, { username: email });
      } catch (error) {
        // These reveal whether the account exists, so they look like success.
        const revealing = ['UserNotFoundException', 'InvalidParameterException'];
        const authError = toAuthError(error);
        if (revealing.includes(nameOf(error)) || authError.kind === 'invalidCredentials') return;
        throw authError;
      }
    },

    async confirmPasswordReset(pool, email, code, newPassword) {
      try {
        await confirmResetPassword(pools[pool].context, {
          username: email,
          confirmationCode: code,
          newPassword,
        });
      } catch (error) {
        const authError = toAuthError(error);
        throw authError.kind === 'invalidCredentials' ? new AuthError('invalidCode') : authError;
      }
    },

    async accessToken({ forceRefresh = false } = {}) {
      const pool = storedPool();
      if (pool === null) throw new AuthError('sessionEnded');
      const rejected = forceRefresh ? await storedAccessToken(pool) : undefined;
      // Share a request in progress, unless it only returned the token the caller is replacing.
      while (tokenRequest !== undefined) {
        const token = await tokenRequest;
        if (token !== rejected) return token;
      }
      tokenRequest = currentAccessToken(pool, forceRefresh).finally(() => {
        tokenRequest = undefined;
      });
      return tokenRequest;
    },

    async signOut() {
      const pool = storedPool();
      if (pool !== null) await signOut(pools[pool].context);
      clearSessionEntries(storage);
    },

    restore: storedUser,
  };
}
