import { createContext, useContext } from 'react';
import type { ApiClient } from './createApiClient';

export const ApiClientProvider = createContext<ApiClient<object> | null>(null);

/** The one client the composition root created, typed by the `paths` the caller uses. */
// @spec API-PROVIDE-001
export function useApiClient<Paths extends object>(): ApiClient<Paths> {
  const client = useContext(ApiClientProvider);
  if (client === null) throw new Error('useApiClient is used outside ApiClientProvider.');
  return client;
}
