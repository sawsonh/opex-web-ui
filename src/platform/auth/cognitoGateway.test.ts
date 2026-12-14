import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeJwt } from '../../test/jwt';
import { memoryStorage, storedEntries } from '../../test/memoryStorage';
import { createCognitoGateway, type AuthGateway } from './cognitoGateway';
import { SESSION_KEY_PREFIX } from './sessionGateway';

// Real Amplify against a fake Cognito endpoint: only the network is replaced.

const COGNITO = 'https://cognito-idp.eu-west-1.amazonaws.com/';
const TENANT = '6b0480d6e2f81b78584bc4d6';
const EMAIL = 'ana@example.com';
const mainPool = { userPoolId: 'eu-west-1_main', clientId: 'mainclient' };
const adminPool = { userPoolId: 'eu-west-1_admin', clientId: 'adminclient' };

interface Call {
  readonly operation: string;
  readonly body: Record<string, unknown>;
}
type Reply = JsonBodyType | Response | Promise<Response>;

const calls: Call[] = [];
let replies: Record<string, (body: Record<string, unknown>) => Reply>;

const server = setupServer(
  http.post(COGNITO, async ({ request }) => {
    const operation = request.headers.get('x-amz-target')?.split('.')[1] ?? '';
    const body = (await request.json()) as Record<string, unknown>;
    calls.push({ operation, body });
    const reply = await replies[operation]?.(body);
    if (reply === undefined) throw new Error(`Unexpected Cognito call: ${operation}`);
    return reply instanceof Response ? reply : HttpResponse.json(reply as JsonBodyType);
  }),
);

function cognitoError(type: string, message = type): Response {
  return HttpResponse.json({ __type: type, message }, { status: 400 });
}

/** One-hour tokens; `serial` makes them distinguishable. */
function tokens(serial: string) {
  const iat = Math.floor(Date.now() / 1000);
  const claims = { sub: 'user-1', iat, exp: iat + 3600, jti: serial, origin_jti: 'origin' };
  return {
    AccessToken: fakeJwt({ ...claims, 'cognito:groups': ['opex-editor', `tenant-${TENANT}`] }),
    IdToken: fakeJwt({ ...claims, email: EMAIL }),
    RefreshToken: `refresh-${serial}`,
    ExpiresIn: 3600,
    TokenType: 'Bearer',
  };
}

const signedInReply = () => ({
  AuthenticationResult: tokens('first'),
  ChallengeParameters: {},
});

async function serialOf(token: Promise<string>): Promise<unknown> {
  const payload = (await token).split('.')[1] ?? '';
  return (JSON.parse(atob(payload)) as { jti?: unknown }).jti;
}

function letTokensExpire(): void {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * 3600 * 1000 });
}

function operations(): string[] {
  return calls.map(({ operation }) => operation);
}

function callTo(operation: string): Record<string, unknown> | undefined {
  return calls.find((call) => call.operation === operation)?.body;
}

function gatewayWith(storage = memoryStorage()): AuthGateway {
  return createCognitoGateway({ mainPool, adminPool, storage });
}

async function signedInGateway(storage = memoryStorage()) {
  const gateway = gatewayWith(storage);
  await gateway.signIn('main', EMAIL, 'correct horse');
  calls.length = 0;
  return gateway;
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  calls.length = 0;
  replies = {
    InitiateAuth: () => ({
      ChallengeName: 'PASSWORD_VERIFIER',
      ChallengeParameters: {
        USER_ID_FOR_SRP: 'user-1',
        USERNAME: 'user-1',
        SRP_B: 'abcdef0123456789',
        SALT: 'aa11',
        SECRET_BLOCK: btoa('secret block'),
      },
    }),
    RespondToAuthChallenge: () => signedInReply(),
  };
});
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});
afterAll(() => {
  server.close();
});

// @spec AUTH-SIGNIN-001, AUTH-SIGNIN-002
describe('signing in', () => {
  it.each([
    ['main', mainPool.clientId],
    ['admin', adminPool.clientId],
  ] as const)(
    'uses SRP against the %s pool, never sending the password',
    async (pool, clientId) => {
      const result = await gatewayWith().signIn(pool, EMAIL, 'correct horse');
      expect(result).toMatchObject({
        step: 'done',
        user: { pool, userId: 'user-1', email: EMAIL },
      });
      expect(callTo('InitiateAuth')).toMatchObject({
        AuthFlow: 'USER_SRP_AUTH',
        ClientId: clientId,
      });
      expect(callTo('RespondToAuthChallenge')).toMatchObject({ ClientId: clientId });
      expect(JSON.stringify(calls)).not.toContain('correct horse');
    },
  );
});

// @spec AUTH-SIGNIN-003
describe('a required new password', () => {
  it('is asked for and completes the challenge', async () => {
    const gateway = gatewayWith();
    replies.RespondToAuthChallenge = () => ({
      ChallengeName: 'NEW_PASSWORD_REQUIRED',
      ChallengeParameters: { requiredAttributes: '[]', userAttributes: '{}' },
      Session: 'session-1',
    });
    await expect(gateway.signIn('main', EMAIL, 'temporary')).resolves.toEqual({
      step: 'newPasswordRequired',
    });

    replies.RespondToAuthChallenge = () => signedInReply();
    await expect(gateway.completeNewPassword('brand new')).resolves.toMatchObject({ step: 'done' });
    expect(calls.at(-1)?.body).toMatchObject({
      ChallengeName: 'NEW_PASSWORD_REQUIRED',
      ChallengeResponses: { NEW_PASSWORD: 'brand new' },
    });
  });
});

async function startTotpSetup(gateway: AuthGateway) {
  replies.AssociateSoftwareToken = () => ({ SecretCode: 'TOTPSECRET', Session: 'session-2' });
  replies.RespondToAuthChallenge = () => ({
    ChallengeName: 'MFA_SETUP',
    ChallengeParameters: { MFAS_CAN_SETUP: '["SOFTWARE_TOKEN_MFA"]' },
    Session: 'session-1',
  });
  return gateway.signIn('admin', EMAIL, 'correct horse');
}

// @spec AUTH-SIGNIN-004, AUTH-SIGNIN-006
describe('authenticator setup', () => {
  it('returns the secret and an otpauth URI, and completes with the first code', async () => {
    const gateway = gatewayWith();
    const setup = await startTotpSetup(gateway);
    expect(setup).toMatchObject({ step: 'totpSetupRequired', secret: 'TOTPSECRET' });
    const uri = new URL(setup.step === 'totpSetupRequired' ? setup.otpauthUri : '');
    expect(uri.protocol).toBe('otpauth:');
    expect(decodeURIComponent(uri.pathname)).toContain(`OpEx:${EMAIL}`);
    expect(uri.searchParams.get('secret')).toBe('TOTPSECRET');
    expect(uri.searchParams.get('issuer')).toBe('OpEx');

    replies.VerifySoftwareToken = () => ({ Status: 'SUCCESS', Session: 'session-3' });
    replies.RespondToAuthChallenge = () => signedInReply();
    await expect(gateway.completeTotpSetup('123456')).resolves.toMatchObject({
      step: 'done',
      user: { role: 'opex-admin' },
    });
    expect(callTo('VerifySoftwareToken')).toMatchObject({ UserCode: '123456' });
  });

  // @spec AUTH-SIGNIN-009
  it('lets the user correct a wrong first code', async () => {
    const gateway = gatewayWith();
    await startTotpSetup(gateway);
    replies.VerifySoftwareToken = () => cognitoError('EnableSoftwareTokenMFAException');
    await expect(gateway.completeTotpSetup('000000')).rejects.toMatchObject({
      kind: 'invalidCode',
    });
    replies.VerifySoftwareToken = () => ({ Status: 'SUCCESS', Session: 'session-3' });
    replies.RespondToAuthChallenge = () => signedInReply();
    await expect(gateway.completeTotpSetup('123456')).resolves.toMatchObject({ step: 'done' });
  });
});

async function startTotp(gateway: AuthGateway) {
  replies.RespondToAuthChallenge = () => ({
    ChallengeName: 'SOFTWARE_TOKEN_MFA',
    ChallengeParameters: {},
    Session: 'session-1',
  });
  return gateway.signIn('admin', EMAIL, 'correct horse');
}

// @spec AUTH-SIGNIN-005
describe('an authenticator code', () => {
  it('is asked for and completes the challenge', async () => {
    const gateway = gatewayWith();
    await expect(startTotp(gateway)).resolves.toEqual({ step: 'totpRequired' });
    replies.RespondToAuthChallenge = () => signedInReply();
    await expect(gateway.completeTotp('123456')).resolves.toMatchObject({ step: 'done' });
    expect(calls.at(-1)?.body).toMatchObject({
      ChallengeResponses: { SOFTWARE_TOKEN_MFA_CODE: '123456' },
    });
  });

  // @spec AUTH-SIGNIN-009
  it.each(['CodeMismatchException', 'ExpiredCodeException'])(
    'can be corrected after %s',
    async (type) => {
      const gateway = gatewayWith();
      await startTotp(gateway);
      replies.RespondToAuthChallenge = () => cognitoError(type);
      await expect(gateway.completeTotp('000000')).rejects.toMatchObject({ kind: 'invalidCode' });
      replies.RespondToAuthChallenge = () => signedInReply();
      await expect(gateway.completeTotp('123456')).resolves.toMatchObject({ step: 'done' });
    },
  );
});

// @spec AUTH-SIGNIN-007
describe('refused credentials', () => {
  it('look the same whatever the cause', async () => {
    const causes = [
      cognitoError('NotAuthorizedException', 'Incorrect username or password.'),
      cognitoError('NotAuthorizedException', 'User is disabled.'),
      cognitoError('UserNotFoundException', 'User does not exist.'),
    ];
    const errors: unknown[] = [];
    for (const cause of causes) {
      replies.InitiateAuth = () => cause;
      errors.push(
        await gatewayWith()
          .signIn('main', EMAIL, 'pw')
          .catch((error: unknown) => error),
      );
    }
    expect(errors[0]).toMatchObject({ kind: 'invalidCredentials' });
    expect(errors.map(String)).toEqual(errors.map(() => String(errors[0])));
  });
});

// @spec AUTH-SIGNIN-008
describe('throttling', () => {
  it.each([
    ['TooManyRequestsException', undefined],
    ['LimitExceededException', undefined],
    ['NotAuthorizedException', 'Password attempts exceeded'],
  ])('is tooManyAttempts for %s %s', async (type, message) => {
    replies.InitiateAuth = () => cognitoError(type, message);
    await expect(gatewayWith().signIn('main', EMAIL, 'pw')).rejects.toMatchObject({
      kind: 'tooManyAttempts',
    });
  });

  it('is tooManyAttempts for too many wrong reset codes', async () => {
    replies.ConfirmForgotPassword = () => cognitoError('TooManyFailedAttemptsException');
    await expect(
      gatewayWith().confirmPasswordReset('main', EMAIL, '000000', 'brand new'),
    ).rejects.toMatchObject({ kind: 'tooManyAttempts' });
  });
});

// @spec AUTH-SIGNIN-010
describe('a new password the pool rejects', () => {
  it('carries the pool’s message', async () => {
    replies.ConfirmForgotPassword = () =>
      cognitoError('InvalidPasswordException', 'Password not long enough');
    await expect(
      gatewayWith().confirmPasswordReset('main', EMAIL, '123456', 'short'),
    ).rejects.toMatchObject({ kind: 'passwordPolicy', message: 'Password not long enough' });
  });
});

// @spec AUTH-SIGNIN-011
describe('a forced password reset', () => {
  it('is reported as passwordResetRequired', async () => {
    replies.InitiateAuth = () => cognitoError('PasswordResetRequiredException');
    await expect(gatewayWith().signIn('main', EMAIL, 'pw')).rejects.toMatchObject({
      kind: 'passwordResetRequired',
    });
  });
});

// @spec AUTH-SIGNIN-015
describe('an expired challenge', () => {
  it('is challengeExpired when Cognito’s challenge session has run out', async () => {
    const gateway = gatewayWith();
    await startTotp(gateway);
    replies.RespondToAuthChallenge = () =>
      cognitoError('NotAuthorizedException', 'Invalid session for the user, session is expired.');
    await expect(gateway.completeTotp('123456')).rejects.toMatchObject({
      kind: 'challengeExpired',
    });
  });

  it('is challengeExpired when no sign-in is in progress', async () => {
    await expect(gatewayWith().completeTotp('123456')).rejects.toMatchObject({
      kind: 'challengeExpired',
    });
  });
});

describe('an unreachable or failing Cognito', () => {
  it.each([
    ['a network failure', () => HttpResponse.error()],
    ['an internal error', () => cognitoError('InternalErrorException')],
  ])('is network for %s', async (_name, reply) => {
    replies.InitiateAuth = reply;
    await expect(gatewayWith().signIn('main', EMAIL, 'pw')).rejects.toMatchObject({
      kind: 'network',
    });
  });
});

// @spec AUTH-PWD-001
describe('password reset', () => {
  it('requests a code for the given pool and confirms with it', async () => {
    replies.ForgotPassword = () => ({ CodeDeliveryDetails: { DeliveryMedium: 'EMAIL' } });
    replies.ConfirmForgotPassword = () => ({});
    const gateway = gatewayWith();
    await gateway.requestPasswordReset('admin', EMAIL);
    await gateway.confirmPasswordReset('admin', EMAIL, '123456', 'brand new');
    expect(callTo('ForgotPassword')).toMatchObject({
      ClientId: adminPool.clientId,
      Username: EMAIL,
    });
    expect(callTo('ConfirmForgotPassword')).toMatchObject({
      ClientId: adminPool.clientId,
      ConfirmationCode: '123456',
      Password: 'brand new',
    });
  });

  // @spec AUTH-SIGNIN-009
  it('reports a wrong code as invalidCode', async () => {
    replies.ConfirmForgotPassword = () => cognitoError('CodeMismatchException');
    await expect(
      gatewayWith().confirmPasswordReset('main', EMAIL, '000000', 'brand new'),
    ).rejects.toMatchObject({ kind: 'invalidCode' });
  });
});

// @spec AUTH-PWD-004
describe('password reset for an account that cannot be reset', () => {
  it.each([
    ['UserNotFoundException', 'User does not exist.'],
    ['NotAuthorizedException', 'User is disabled.'],
    ['InvalidParameterException', 'There is no registered/verified email.'],
  ])('reports nothing for %s', async (type, message) => {
    replies.ForgotPassword = () => cognitoError(type, message);
    await expect(gatewayWith().requestPasswordReset('main', EMAIL)).resolves.toBeUndefined();
  });

  it('rejects the code of an unknown account like any wrong code', async () => {
    replies.ConfirmForgotPassword = () => cognitoError('UserNotFoundException');
    await expect(
      gatewayWith().confirmPasswordReset('main', EMAIL, '123456', 'brand new'),
    ).rejects.toMatchObject({ kind: 'invalidCode' });
  });
});

// @spec AUTH-PWD-002
describe('changing the password while signed in', () => {
  it('sends the current and new passwords', async () => {
    const gateway = await signedInGateway();
    replies.ChangePassword = () => ({});
    await gateway.changePassword('correct horse', 'brand new');
    expect(callTo('ChangePassword')).toMatchObject({
      PreviousPassword: 'correct horse',
      ProposedPassword: 'brand new',
    });
  });

  it('reports a wrong current password as invalidCredentials', async () => {
    const gateway = await signedInGateway();
    replies.ChangePassword = () => cognitoError('NotAuthorizedException');
    await expect(gateway.changePassword('wrong', 'brand new')).rejects.toMatchObject({
      kind: 'invalidCredentials',
    });
  });
});

// @spec AUTH-TOKEN-001
describe('token storage', () => {
  it.each(['main', 'admin'] as const)(
    'uses only the tab’s session entries for the %s pool',
    async (pool) => {
      const storage = memoryStorage();
      await gatewayWith(storage).signIn(pool, EMAIL, 'correct horse');
      const entries = storedEntries(storage);
      expect(Object.values(entries)).toContain('refresh-first');
      expect(Object.keys(entries).filter((key) => !key.startsWith(SESSION_KEY_PREFIX))).toEqual([]);
      expect(storedEntries(localStorage)).toEqual({});
    },
  );

  it('holds no session entries after a refused sign-in', async () => {
    replies.InitiateAuth = () => cognitoError('NotAuthorizedException');
    const storage = memoryStorage();
    await expect(gatewayWith(storage).signIn('main', EMAIL, 'pw')).rejects.toThrow();
    expect(storedEntries(storage)).toEqual({});
  });
});

// @spec AUTH-TOKEN-002
describe('access tokens', () => {
  it('come from storage while current', async () => {
    const gateway = await signedInGateway();
    await expect(serialOf(gateway.accessToken())).resolves.toBe('first');
    expect(calls).toEqual([]);
  });

  it('are refreshed when expired', async () => {
    const gateway = await signedInGateway();
    letTokensExpire();
    replies.GetTokensFromRefreshToken = () => ({ AuthenticationResult: tokens('second') });
    await expect(serialOf(gateway.accessToken())).resolves.toBe('second');
  });

  it('are refreshed on request', async () => {
    const gateway = await signedInGateway();
    replies.GetTokensFromRefreshToken = () => ({ AuthenticationResult: tokens('second') });
    await expect(serialOf(gateway.accessToken({ forceRefresh: true }))).resolves.toBe('second');
    expect(callTo('GetTokensFromRefreshToken')).toMatchObject({ RefreshToken: 'refresh-first' });
  });
});

// @spec AUTH-TOKEN-004
describe('restoring a session', () => {
  it.each(['main', 'admin'] as const)(
    'recovers the %s-pool user without contacting Cognito, even if expired',
    async (pool) => {
      const storage = memoryStorage();
      const signedIn = await gatewayWith(storage).signIn(pool, EMAIL, 'correct horse');
      calls.length = 0;
      letTokensExpire();
      const user = await gatewayWith(storage).restore();
      expect(signedIn).toEqual({ step: 'done', user });
      expect(user?.pool).toBe(pool);
      expect(calls).toEqual([]);
    },
  );

  it('finds nothing in a tab with no session', async () => {
    await expect(gatewayWith().restore()).resolves.toBeNull();
  });
});

// @spec AUTH-TOKEN-005
describe('concurrent token requests', () => {
  it('share one refresh', async () => {
    const gateway = await signedInGateway();
    letTokensExpire();
    replies.GetTokensFromRefreshToken = async () => {
      await delay(20);
      return HttpResponse.json({ AuthenticationResult: tokens('second') });
    };
    const [first, second] = await Promise.all([
      gateway.accessToken(),
      gateway.accessToken({ forceRefresh: true }),
    ]);
    expect(first).toBe(second);
    expect(operations()).toEqual(['GetTokensFromRefreshToken']);
  });

  it('share one failure', async () => {
    const gateway = await signedInGateway();
    letTokensExpire();
    replies.GetTokensFromRefreshToken = () => cognitoError('InternalErrorException');
    await Promise.all(
      [1, 2, 3].map(() => expect(gateway.accessToken()).rejects.toMatchObject({ kind: 'network' })),
    );
    expect(operations()).toEqual(['GetTokensFromRefreshToken']);
  });

  it('refresh on request even when an ordinary request is already reading the token', async () => {
    const gateway = await signedInGateway();
    replies.GetTokensFromRefreshToken = () => ({ AuthenticationResult: tokens('second') });
    const [ordinary, forced] = await Promise.all([
      serialOf(gateway.accessToken()),
      serialOf(gateway.accessToken({ forceRefresh: true })),
    ]);
    expect([ordinary, forced]).toEqual(['first', 'second']);
  });
});

// @spec AUTH-TOKEN-006
describe('a refresh that outlives the session', () => {
  it('stores no tokens', async () => {
    const storage = memoryStorage();
    const gateway = await signedInGateway(storage);
    replies.GetTokensFromRefreshToken = () => {
      storage.clear();
      return { AuthenticationResult: tokens('second') };
    };
    await gateway.accessToken({ forceRefresh: true }).catch(() => undefined);
    expect(storedEntries(storage)).toEqual({});
  });
});

// @spec AUTH-END-003
describe('a refused refresh', () => {
  it.each(['NotAuthorizedException', 'UserNotFoundException', 'RefreshTokenReuseException'])(
    'is sessionEnded for %s',
    async (type) => {
      const gateway = await signedInGateway();
      replies.GetTokensFromRefreshToken = () => cognitoError(type);
      await expect(gateway.accessToken({ forceRefresh: true })).rejects.toMatchObject({
        kind: 'sessionEnded',
      });
    },
  );
});

// @spec AUTH-TOKEN-007
describe('a refresh that fails for another reason', () => {
  it.each([
    ['being offline', () => HttpResponse.error()],
    ['throttling', () => cognitoError('TooManyRequestsException')],
    ['an internal error', () => cognitoError('InternalErrorException')],
  ])('is network for %s, and the session recovers', async (_name, reply) => {
    const gateway = await signedInGateway();
    replies.GetTokensFromRefreshToken = reply;
    await expect(gateway.accessToken({ forceRefresh: true })).rejects.toMatchObject({
      kind: 'network',
    });
    replies.GetTokensFromRefreshToken = () => ({ AuthenticationResult: tokens('second') });
    await expect(serialOf(gateway.accessToken({ forceRefresh: true }))).resolves.toBe('second');
  });
});

// @spec AUTH-END-001
describe('signing out', () => {
  it('revokes the refresh token and clears the tokens', async () => {
    const storage = memoryStorage();
    const gateway = await signedInGateway(storage);
    replies.RevokeToken = () => ({});
    await gateway.signOut();
    expect(callTo('RevokeToken')).toMatchObject({ Token: 'refresh-first' });
    expect(Object.values(storedEntries(storage))).not.toContain('refresh-first');
  });
});

// @spec AUTH-TOKEN-003
describe('token hygiene', () => {
  it('logs no tokens, even when a refresh fails', async () => {
    const logged: unknown[] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => logged.push(...(args as unknown[])));
    }
    const gateway = await signedInGateway();
    replies.GetTokensFromRefreshToken = () => cognitoError('NotAuthorizedException');
    const error: unknown = await gateway
      .accessToken({ forceRefresh: true })
      .catch((reason: unknown) => reason);
    vi.restoreAllMocks();
    expect(JSON.stringify([logged, String(error), error])).not.toMatch(/refresh-first|eyJ/);
  });
});
