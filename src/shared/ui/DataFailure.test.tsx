import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataFailure } from './DataFailure';
import { FailureDetailProvider } from './FailureDetail';

afterEach(() => {
  vi.restoreAllMocks();
});

// @spec SHELL-FAIL-003
describe('DataFailure', () => {
  it('says the account is not permitted, with no retry', () => {
    render(<DataFailure failure={{ kind: 'forbidden' }} onRetry={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent("Your account isn't permitted to do this");
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says the data could not be loaded, and retries on request', async () => {
    const onRetry = vi.fn();
    render(<DataFailure failure={{ kind: 'unavailable' }} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this data");
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says something went wrong for a defect, and logs only its description', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<DataFailure failure={{ kind: 'defect', description: 'refused (demo)' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]).toEqual(['OpEx: a data request failed unexpectedly: refused (demo)']);
  });

  it('logs a defect once, not on every render', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = { kind: 'defect', description: 'notFound' } as const;
    const { rerender } = render(<DataFailure failure={failure} />);
    rerender(<DataFailure failure={failure} />);
    expect(log).toHaveBeenCalledTimes(1);
  });
});

const TRACE = {
  reference: 'ref-1',
  request: {
    method: 'GET',
    path: '/v1/tenants/64656d6f0000000000000001/configuration',
    outcome: '404 No resource exists at this path.',
  },
};
const REQUEST_LINE =
  'GET /v1/tenants/64656d6f0000000000000001/configuration → 404 No resource exists at this path.';

// @spec SHELL-FAIL-005
describe('DataFailure, reference', () => {
  it('shows the reference below a defect', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<DataFailure failure={{ kind: 'defect', description: 'notFound', trace: TRACE }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByText('Reference: ref-1')).toBeVisible();
  });

  it('shows the reference below an unavailable read, with its retry', () => {
    render(<DataFailure failure={{ kind: 'unavailable', trace: TRACE }} onRetry={vi.fn()} />);
    expect(screen.getByText('Reference: ref-1')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });

  it('shows no reference line when the failure has none', () => {
    render(<DataFailure failure={{ kind: 'unavailable' }} />);
    expect(screen.queryByText(/Reference:/)).not.toBeInTheDocument();
  });

  it('does not show the request without the failure detail enabled', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<DataFailure failure={{ kind: 'defect', description: 'notFound', trace: TRACE }} />);
    expect(screen.queryByText(REQUEST_LINE)).not.toBeInTheDocument();
  });
});

// @spec SHELL-FAIL-006
describe('DataFailure, request detail', () => {
  it('shows the request and its outcome while the failure detail is enabled', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <FailureDetailProvider value={true}>
        <DataFailure failure={{ kind: 'defect', description: 'notFound', trace: TRACE }} />
      </FailureDetailProvider>,
    );
    expect(screen.getByText('Reference: ref-1')).toBeVisible();
    expect(screen.getByText(REQUEST_LINE)).toBeVisible();
  });

  it('shows the request of a refusal, which has no reference', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const request = { method: 'GET', path: '/v1/tenants/x', outcome: 'not sent (refused: tenant)' };
    render(
      <FailureDetailProvider value={true}>
        <DataFailure
          failure={{ kind: 'defect', description: 'refused (tenant)', trace: { request } }}
        />
      </FailureDetailProvider>,
    );
    expect(screen.queryByText(/Reference:/)).not.toBeInTheDocument();
    expect(screen.getByText('GET /v1/tenants/x → not sent (refused: tenant)')).toBeVisible();
  });

  it('shows no request when the failure detail is disabled', () => {
    render(
      <FailureDetailProvider value={false}>
        <DataFailure failure={{ kind: 'unavailable', trace: TRACE }} />
      </FailureDetailProvider>,
    );
    expect(screen.queryByText(REQUEST_LINE)).not.toBeInTheDocument();
  });
});

// @spec SHELL-FAIL-008
describe('DataFailure, console log', () => {
  it('logs the kind and the reference, and nothing of the request', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <FailureDetailProvider value={true}>
        <DataFailure failure={{ kind: 'defect', description: 'notFound', trace: TRACE }} />
      </FailureDetailProvider>,
    );
    expect(log.mock.calls).toEqual([
      ['OpEx: a data request failed unexpectedly: notFound (reference ref-1)'],
    ]);
  });
});
