import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AreaDescriptor } from './areaDescriptor';
import { TENANT_A, editor, renderShell, testAreas } from '../test/renderShell';

beforeEach(() => {
  // React reports caught render errors to the console; these tests cause them on purpose.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** The test areas, with Code Quality's loader replaced. */
function areasWithCodeQuality(load: AreaDescriptor['load']): AreaDescriptor[] {
  return testAreas().map((area) => (area.id === 'code-quality' ? { ...area, load } : area));
}

// @spec SHELL-FAIL-001
describe('an area that throws while rendering', () => {
  it('is replaced by a retryable message while the top bar and navigation keep working', async () => {
    let failing = true;
    function Fragile() {
      if (failing) throw new Error('render failed');
      return <h1>Code Quality</h1>;
    }
    const shell = renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      areas: areasWithCodeQuality(() => Promise.resolve({ default: Fragile })),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('This section failed to load');
    expect(screen.getByRole('banner')).toBeVisible();
    const navigation = screen.getByRole('navigation', { name: 'Areas' });

    failing = false;
    await shell.user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Code Quality' })).toBeVisible();

    failing = true;
    await shell.router.navigate(`/t/${TENANT_A}/code-quality?range=last-7-days`);
    await screen.findByRole('alert');
    await shell.user.click(within(navigation).getByRole('link', { name: 'Insights' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Insights' })).toBeVisible();
  });
});

// @spec SHELL-FAIL-002
describe('an area whose code fails to load', () => {
  it('says a new version is available and offers to reload', async () => {
    const shell = renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      areas: areasWithCodeQuality(() =>
        Promise.reject(
          new TypeError('Failed to fetch dynamically imported module: /assets/code-quality.js'),
        ),
      ),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A new version of OpEx is available',
    );
    await shell.user.click(screen.getByRole('button', { name: 'Reload' }));
    expect(shell.reload).toHaveBeenCalledTimes(1);
  });

  it('treats other loading failures as a section failure', async () => {
    renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      areas: areasWithCodeQuality(() => Promise.reject(new Error('module evaluation failed'))),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('This section failed to load');
  });
});
