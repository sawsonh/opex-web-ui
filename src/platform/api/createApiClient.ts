import type { Client } from 'openapi-fetch';
import type { TenantId } from '../../shared/domain/tenantId';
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

export function createApiClient<Paths extends object>(
  _options: ApiClientOptions,
): ApiClient<Paths> {
  throw new Error('Not implemented');
}
