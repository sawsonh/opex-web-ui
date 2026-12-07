import { render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, useApiClient } from './apiClientContext';
import { createApiClient } from './createApiClient';

// @spec API-PROVIDE-001
describe('useApiClient', () => {
  it('returns the client the composition root provides', () => {
    const api = createApiClient<object>({
      origin: 'http://localhost',
      credentials: {
        mode: () => 'none',
        accessToken: () => Promise.reject(new Error('no session')),
        tenantScope: () => ({ kind: 'listed', tenants: [] }),
        sessionRejected: vi.fn(),
        demoRejected: vi.fn(),
      },
    });
    function Probe() {
      return <p>{useApiClient() === api ? 'same client' : 'another client'}</p>;
    }
    render(
      <ApiClientProvider value={api}>
        <Probe />
      </ApiClientProvider>,
    );
    expect(screen.getByText('same client')).toBeVisible();
  });

  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useApiClient())).toThrow(/outside ApiClientProvider/);
    vi.restoreAllMocks();
  });
});
