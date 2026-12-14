import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataFailure } from './DataFailure';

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
