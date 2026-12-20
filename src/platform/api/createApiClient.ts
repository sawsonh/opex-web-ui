import createClient, { type Client, type Middleware } from 'openapi-fetch';
import { isTenantId, type TenantId } from '../../shared/domain/tenantId';
import {
  ApiError,
  isApiError,
  type ApiErrorDetails,
  type FailedRequest,
  type RefusalReason,
} from './apiError';
import { ACCESS_REQUESTS_PATH, DEMO_READ_ROUTES, DEMO_TENANTS_PATH } from './routes';
import type { SessionCredentials } from './sessionCredentials';

export interface DemoTenant {
  readonly tenantId: TenantId;
  readonly name: string;
}

export interface ApiClientOptions {
  /** The page's own origin, e.g. `window.location.origin`. */
  readonly origin: string;
  readonly credentials: SessionCredentials;
  readonly demoReadRoutes?: readonly string[];
  readonly timeoutMs?: number;
  /** A new correlation ID for each send; a random UUID by default. */
  readonly correlationId?: () => string;
}

export interface ApiResult<T> {
  readonly data?: T;
  readonly error?: unknown;
  readonly response: Response;
}

export interface ApiClient<Paths extends object> {
  readonly client: Client<Paths>;
  /** Awaits a client call, returning its data or throwing an `ApiError`. */
  call<T>(request: Promise<ApiResult<T>>): Promise<T>;
  demoTenants(): Promise<readonly DemoTenant[]>;
  invalidateDemoTenants(): void;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const CORRELATION_HEADER = 'X-Correlation-Id';

/** What a sent attempt is known by when it fails. */
interface Attempt {
  readonly reference: string;
  readonly request: FailedRequest;
}

function requestOf(request: Request): FailedRequest {
  return { method: request.method.toUpperCase(), path: new URL(request.url).pathname };
}

/** The error with its attempt's reference and request added; an aborted request gets neither. */
function traced(error: ApiError, attempt: Attempt | undefined, response?: Response): ApiError {
  if (error.kind === 'aborted' || attempt === undefined) return error;
  const reference = response?.headers.get(CORRELATION_HEADER) ?? attempt.reference;
  const request =
    response === undefined ? attempt.request : { ...attempt.request, status: response.status };
  return new ApiError(error.kind, { ...error.details, reference, request });
}

function refused(reason: RefusalReason): ApiError {
  return new ApiError('refused', { reason });
}

function errorName(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'name' in error
    ? String(error.name)
    : undefined;
}

/** Maps a thrown fetch failure (never an HTTP status) to an `ApiError`. */
function transportError(error: unknown): ApiError {
  if (isApiError(error)) return error;
  const name = errorName(error);
  if (name === 'TimeoutError') return new ApiError('network', { timedOut: true });
  if (name === 'AbortError') return new ApiError('aborted');
  return new ApiError('network', { timedOut: false });
}

/**
 * The field errors of an RFC 9457 validation problem: each `errors` entry's `detail`, keyed by
 * its `pointer`, or its `parameter` when it has no pointer. Entries without both are left out.
 */
// @spec API-ERR-002
function problemFieldErrors(
  value: unknown,
): Readonly<Record<string, readonly string[]>> | undefined {
  if (!Array.isArray(value)) return undefined;
  const fieldErrors: Record<string, string[]> = {};
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { pointer, parameter, detail } = entry as Record<string, unknown>;
    let key: string | undefined;
    if (typeof pointer === 'string') key = pointer;
    else if (typeof parameter === 'string') key = parameter;
    if (key === undefined || typeof detail !== 'string') continue;
    (fieldErrors[key] ??= []).push(detail);
  }
  return Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined;
}

/** Maps an HTTP error response and its parsed body (if JSON) to an `ApiError`. */
// @spec API-ERR-005
function statusError(response: Response, body: unknown): ApiError {
  const error = mappedStatusError(response, body);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return error;
  return new ApiError(error.kind, {
    ...error.details,
    problem: body as Readonly<Record<string, unknown>>,
  });
}

function mappedStatusError(response: Response, body: unknown): ApiError {
  const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const detail = typeof record.detail === 'string' ? { detail: record.detail } : {};
  const { status } = response;
  switch (status) {
    case 401:
      return new ApiError('unauthorized');
    case 403:
      return new ApiError('forbidden', detail);
    case 404:
      return new ApiError('notFound');
    case 409:
      return new ApiError('conflict', detail);
    case 400:
    case 422: {
      const fieldErrors = problemFieldErrors(record.errors);
      return new ApiError('validation', { ...detail, ...(fieldErrors ? { fieldErrors } : {}) });
    }
    case 429: {
      const retryAfter = Number(response.headers.get('Retry-After'));
      const details: ApiErrorDetails =
        response.headers.has('Retry-After') && Number.isFinite(retryAfter)
          ? { retryAfterSeconds: retryAfter }
          : {};
      return new ApiError('rateLimited', details);
    }
    default:
      return new ApiError('server', { status });
  }
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

function demoTenantsFrom(body: unknown): DemoTenant[] {
  const items =
    typeof body === 'object' && body !== null ? (body as { items?: unknown }).items : undefined;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: unknown): DemoTenant[] => {
    if (typeof item !== 'object' || item === null) return [];
    const { tenantId, name } = item as Record<string, unknown>;
    return isTenantId(tenantId) && typeof name === 'string' ? [{ tenantId, name }] : [];
  });
}

/**
 * The one path every `/v1` request takes: base path, credentials, request guards, 401
 * recovery, timeouts, and error mapping. Domain-free; areas call it through their adapters.
 */
// @spec API-TRANS-001, API-TRANS-002, API-TRANS-003
// @spec API-AUTHZ-001, API-AUTHZ-002, API-AUTHZ-003, API-AUTHZ-004
// @spec API-GUARD-001, API-GUARD-002, API-GUARD-003, API-GUARD-004, API-GUARD-005, API-GUARD-006
// @spec API-DEMO-001, API-DEMO-002, API-DEMO-003, API-DEMO-004
// @spec API-401-001, API-401-002, API-401-003, API-401-004, API-401-005
// @spec API-ERR-001, API-ERR-002, API-ERR-003, API-ERR-004, API-ERR-006, API-ERR-007
// @spec API-TRANS-004
export function createApiClient<Paths extends object>(options: ApiClientOptions): ApiClient<Paths> {
  const { credentials } = options;
  const baseUrl = `${options.origin}/v1`;
  const demoReadRoutes = options.demoReadRoutes ?? DEMO_READ_ROUTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const newCorrelationId = options.correlationId ?? (() => globalThis.crypto.randomUUID());
  const send = (request: Request): Promise<Response> => globalThis.fetch(request);
  /** The attempt each response answered, so a failure can name it. */
  const attempts = new WeakMap<Response, Attempt>();

  /** Stamps a new correlation ID on the request and sends it, remembering the attempt. */
  async function sendAttempt(request: Request): Promise<Response> {
    const reference = newCorrelationId();
    const headers = new Headers(request.headers);
    headers.set(CORRELATION_HEADER, reference);
    const attempt = { reference, request: requestOf(request) };
    let response: Response;
    try {
      response = await send(new Request(request, { headers }));
    } catch (error) {
      throw traced(transportError(error), attempt);
    }
    attempts.set(response, attempt);
    return response;
  }

  let demoList: Promise<readonly DemoTenant[]> | undefined;
  let lastRefresh: { readonly replaced: string; readonly token: Promise<string> } | undefined;

  interface InFlight {
    readonly replay: Request;
    readonly token: string | undefined;
    readonly timer: ReturnType<typeof setTimeout>;
  }
  const inFlight = new Map<string, InFlight>();

  function settle(id: string): InFlight | undefined {
    const entry = inFlight.get(id);
    inFlight.delete(id);
    if (entry) clearTimeout(entry.timer);
    return entry;
  }

  async function loadDemoTenants(): Promise<readonly DemoTenant[]> {
    const response = await sendAttempt(
      new Request(`${baseUrl}${DEMO_TENANTS_PATH}`, { signal: AbortSignal.timeout(timeoutMs) }),
    );
    const body = await parseJson(response);
    if (!response.ok) throw traced(statusError(response, body), attempts.get(response), response);
    return demoTenantsFrom(body);
  }

  function demoTenants(): Promise<readonly DemoTenant[]> {
    demoList ??= loadDemoTenants().catch((error: unknown) => {
      demoList = undefined;
      throw error;
    });
    return demoList;
  }

  function invalidateDemoTenants(): void {
    demoList = undefined;
  }

  /** Auth ends the session itself when a refresh is refused; any other failure is temporary. */
  async function accessToken(tokenOptions?: { forceRefresh: true }): Promise<string> {
    try {
      return await credentials.accessToken(tokenOptions);
    } catch {
      throw credentials.mode() === 'signedIn'
        ? new ApiError('network', { timedOut: false })
        : new ApiError('unauthorized');
    }
  }

  /**
   * One forced refresh per rejected token, shared by every request that was sent with it.
   * Keyed by that token so a refresh never serves a later session in the same page.
   */
  function replacementFor(rejected: string): Promise<string> {
    if (lastRefresh?.replaced === rejected) return lastRefresh.token;
    const token = accessToken({ forceRefresh: true });
    lastRefresh = { replaced: rejected, token };
    token.catch(() => {
      if (lastRefresh?.token === token) lastRefresh = undefined;
    });
    return token;
  }

  async function authorize(
    method: string,
    schemaPath: string,
    tenantId: unknown,
  ): Promise<string | undefined> {
    if (tenantId !== undefined && !isTenantId(tenantId)) throw refused('tenant');
    const isPublic =
      (method === 'POST' && schemaPath === ACCESS_REQUESTS_PATH) ||
      (method === 'GET' && schemaPath === DEMO_TENANTS_PATH);
    if (isPublic) return undefined;

    switch (credentials.mode()) {
      case 'none':
        throw refused('no-session');
      case 'demo': {
        const allowed =
          method === 'GET' &&
          demoReadRoutes.includes(schemaPath) &&
          tenantId !== undefined &&
          (await demoTenants()).some((tenant) => tenant.tenantId === tenantId);
        if (!allowed) throw refused('demo');
        return undefined;
      }
      case 'signedIn': {
        const scope = credentials.tenantScope();
        if (
          scope.kind === 'listed' &&
          tenantId !== undefined &&
          !scope.tenants.includes(tenantId)
        ) {
          throw refused('tenant');
        }
        return accessToken();
      }
    }
  }

  const middleware: Middleware = {
    async onRequest({ request, schemaPath, params, id }) {
      const method = request.method.toUpperCase();
      let token: string | undefined;
      try {
        token = await authorize(method, schemaPath, params.path?.tenantId);
      } catch (error) {
        if (!isApiError(error) || error.kind !== 'refused') throw error;
        throw new ApiError('refused', { ...error.details, request: requestOf(request) });
      }

      const headers = new Headers(request.headers);
      headers.delete('Authorization');
      if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);

      const timeout = new AbortController();
      const timer = setTimeout(() => {
        timeout.abort(new DOMException('The request timed out.', 'TimeoutError'));
      }, timeoutMs);
      const prepared = new Request(request, {
        headers,
        signal: AbortSignal.any([request.signal, timeout.signal]),
      });
      inFlight.set(id, { replay: prepared.clone(), token, timer });
      return prepared;
    },

    async onResponse({ response, id }) {
      const entry = settle(id);
      if (response.status !== 401 || entry === undefined) return undefined;

      if (entry.token === undefined) {
        if (credentials.mode() === 'demo') {
          invalidateDemoTenants();
          credentials.demoRejected();
        }
        return undefined;
      }

      const token = await replacementFor(entry.token);
      const headers = new Headers(entry.replay.headers);
      headers.set('Authorization', `Bearer ${token}`);
      const retried = await sendAttempt(new Request(entry.replay, { headers }));
      if (retried.status === 401) credentials.sessionRejected();
      return retried;
    },

    onError({ error, id }) {
      settle(id);
      return transportError(error);
    },
  };

  const client = createClient<Paths>({ baseUrl, fetch: sendAttempt });
  client.use(middleware);

  async function call<T>(request: Promise<ApiResult<T>>): Promise<T> {
    let result: ApiResult<T>;
    try {
      result = await request;
    } catch (error) {
      throw transportError(error);
    }
    if (result.response.ok) return result.data as T;
    const { response } = result;
    throw traced(statusError(response, result.error), attempts.get(response), response);
  }

  return { client, call, demoTenants, invalidateDemoTenants };
}
