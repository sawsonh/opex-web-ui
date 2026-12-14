import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TENANT_A, editor, renderShell, type ShellScenario } from '../test/renderShell';

async function landOn(scenario: ShellScenario) {
  const shell = renderShell({ user: editor(), ...scenario });
  await screen.findByRole('heading', { level: 1 });
  return shell;
}

const CODE_QUALITY = `/t/${TENANT_A}/code-quality`;

function rangeControl() {
  return screen.getByRole('combobox', { name: 'Date range' });
}

/** The resolved dates beside the control, with Intl's thin spaces made plain. */
function resolvedDates() {
  return screen.getByTestId('resolved-range').textContent.replace(/\s/g, ' ');
}

// @spec SHELL-RANGE-003, SHELL-RANGE-004, SHELL-RANGE-005, SHELL-RANGE-006
describe('the date range control', () => {
  it('is shown for an area that uses the date range', async () => {
    await landOn({ path: CODE_QUALITY });
    expect(
      within(screen.getByRole('banner')).getByRole('combobox', { name: 'Date range' }),
    ).toBeVisible();
  });

  it('is not shown for an area that does not', async () => {
    await landOn({ path: `/t/${TENANT_A}/insights` });
    expect(screen.queryByRole('combobox', { name: 'Date range' })).not.toBeInTheDocument();
    expect(screen.getByText('range: none')).toBeVisible();
  });

  it('defaults to the last 30 days, showing the resolved dates', async () => {
    await landOn({ path: CODE_QUALITY, today: '2026-08-22' });
    expect(rangeControl()).toHaveDisplayValue('Last 30 days');
    expect(resolvedDates()).toBe('Jul 24 – Aug 22, 2026');
    expect(screen.getByText('range: 2026-07-24 to 2026-08-22')).toBeVisible();
  });

  it('reads a preset from the query string and resolves it against today', async () => {
    await landOn({ path: `${CODE_QUALITY}?range=last-7-days`, today: '2026-09-30' });
    expect(rangeControl()).toHaveDisplayValue('Last 7 days');
    expect(resolvedDates()).toBe('Sep 24 – 30, 2026');
    expect(screen.getByText('range: 2026-09-24 to 2026-09-30')).toBeVisible();
  });

  it('reads a custom range from the query string', async () => {
    await landOn({ path: `${CODE_QUALITY}?from=2026-08-01&to=2026-08-10` });
    expect(rangeControl()).toHaveDisplayValue('Custom range');
    expect(screen.getByLabelText('From')).toHaveValue('2026-08-01');
    expect(screen.getByLabelText('To')).toHaveValue('2026-08-10');
    expect(screen.getByText('range: 2026-08-01 to 2026-08-10')).toBeVisible();
  });

  it('offers every preset and a custom range', async () => {
    await landOn({ path: CODE_QUALITY });
    expect(
      within(rangeControl())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Last 7 days',
      'Last 30 days',
      'Last 90 days',
      'Last quarter',
      'Year to date',
      'Custom range',
    ]);
  });
});

// @spec SHELL-RANGE-003, SHELL-RANGE-008
describe('changing the date range', () => {
  it('writes the preset to the query string and pushes a history entry', async () => {
    const shell = await landOn({ path: `${CODE_QUALITY}?range=last-7-days` });
    await shell.user.selectOptions(rangeControl(), 'Last 90 days');
    expect(shell.location()).toBe(`${CODE_QUALITY}?range=last-90-days`);
    expect(await screen.findByText('range: 2026-05-25 to 2026-08-22')).toBeVisible();

    await shell.router.navigate(-1);
    expect(await screen.findByText('range: 2026-08-16 to 2026-08-22')).toBeVisible();
    expect(shell.location()).toBe(`${CODE_QUALITY}?range=last-7-days`);
  });

  it('applies a custom range from the From and To dates', async () => {
    const shell = await landOn({ path: CODE_QUALITY });
    await shell.user.selectOptions(rangeControl(), 'Custom range');
    await shell.user.clear(screen.getByLabelText('From'));
    await shell.user.type(screen.getByLabelText('From'), '2026-08-01');
    await shell.user.clear(screen.getByLabelText('To'));
    await shell.user.type(screen.getByLabelText('To'), '2026-08-10');
    await shell.user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(shell.location()).toBe(`${CODE_QUALITY}?from=2026-08-01&to=2026-08-10`);
    expect(await screen.findByText('range: 2026-08-01 to 2026-08-10')).toBeVisible();
  });

  it('cannot apply a custom range that starts after it ends or ends after today', async () => {
    const shell = await landOn({ path: CODE_QUALITY, today: '2026-08-22' });
    await shell.user.selectOptions(rangeControl(), 'Custom range');
    const from = screen.getByLabelText('From');
    const to = screen.getByLabelText('To');
    expect(to).toHaveAttribute('max', '2026-08-22');

    await shell.user.clear(from);
    await shell.user.type(from, '2026-08-10');
    await shell.user.clear(to);
    await shell.user.type(to, '2026-08-01');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    await shell.user.clear(to);
    await shell.user.type(to, '2026-08-23');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });

  it('keeps other query parameters', async () => {
    const shell = await landOn({ path: `${CODE_QUALITY}?tab=bugs` });
    await shell.user.selectOptions(rangeControl(), 'Year to date');
    expect(shell.location()).toBe(`${CODE_QUALITY}?tab=bugs&range=year-to-date`);
  });
});

// @spec SHELL-RANGE-007
describe('a link whose date range is not valid', () => {
  it.each([
    'range=last-31-days',
    'from=2026-08-10&to=2026-08-01',
    'from=2026-08-01&to=2026-08-23',
    'from=2026-02-30&to=2026-03-01',
  ])('is replaced by the default, telling the user: %s', async (query) => {
    const shell = await landOn({ path: `${CODE_QUALITY}?${query}`, today: '2026-08-22' });
    expect(screen.getByRole('status')).toHaveTextContent(
      "The link's date range wasn't valid, so the last 30 days are shown.",
    );
    expect(rangeControl()).toHaveDisplayValue('Last 30 days');
    expect(shell.location()).toBe(CODE_QUALITY);
    expect(screen.getByText('range: 2026-07-24 to 2026-08-22')).toBeVisible();
  });

  it('is replaced without adding a history entry', async () => {
    const shell = await landOn({ path: `${CODE_QUALITY}?range=bogus` });
    expect(shell.router.state.historyAction).toBe('REPLACE');
  });
});

// @spec SHELL-RANGE-007
describe('a link whose custom range is longer than the API allows', () => {
  it('is replaced by the default over 366 days, and kept at 366', async () => {
    const shell = await landOn({
      path: `${CODE_QUALITY}?from=2025-08-21&to=2026-08-22`,
      today: '2026-08-22',
    });
    expect(screen.getByRole('status')).toHaveTextContent("The link's date range wasn't valid");
    expect(shell.location()).toBe(CODE_QUALITY);
  });

  it('keeps a range of exactly 366 days', async () => {
    const shell = await landOn({
      path: `${CODE_QUALITY}?from=2025-08-22&to=2026-08-22`,
      today: '2026-08-22',
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(shell.location()).toBe(`${CODE_QUALITY}?from=2025-08-22&to=2026-08-22`);
  });
});

// @spec SHELL-RANGE-010
describe('the custom range control', () => {
  it('will not apply more than 366 days, and says why', async () => {
    const shell = await landOn({ path: CODE_QUALITY, today: '2026-08-22' });
    await shell.user.selectOptions(rangeControl(), 'Custom range');
    const from = screen.getByLabelText('From');
    await shell.user.clear(from);
    await shell.user.type(from, '2025-08-21');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(screen.getByText('Choose at most 366 days.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Apply' })).toHaveAccessibleDescription(
      'Choose at most 366 days.',
    );

    await shell.user.clear(from);
    await shell.user.type(from, '2025-08-22');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
    expect(screen.queryByText('Choose at most 366 days.')).toBeNull();
  });
});

// @spec SHELL-RANGE-011
describe('navigation links', () => {
  it('keep the date range and granularity, and drop the page’s own parameters', async () => {
    await landOn({
      path: `${CODE_QUALITY}?range=last-90-days&granularity=week&compare=acme%2Fapi&tab=bugs`,
    });
    const nav = screen.getByRole('navigation', { name: 'Areas' });
    expect(within(nav).getByRole('link', { name: 'Insights' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/insights?range=last-90-days&granularity=week`,
    );
    expect(within(nav).getByRole('link', { name: 'Code Quality' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/code-quality?range=last-90-days&granularity=week`,
    );
  });

  it('keep a custom range', async () => {
    await landOn({ path: `${CODE_QUALITY}?from=2026-08-01&to=2026-08-10&compare=x` });
    expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute(
      'href',
      `/t/${TENANT_A}/insights?from=2026-08-01&to=2026-08-10`,
    );
  });
});
