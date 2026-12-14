import { appendFileSync } from 'node:fs';
import { expect, test, type Request, type Response } from '@playwright/test';

const TWO_MINUTES = 2 * 60_000;
const pathOf = (url: string) => new URL(url).pathname;

/** Adds a line to the GitHub Actions job summary when there is one. */
function noteInSummary(text: string): void {
  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary !== undefined && summary !== '') appendFileSync(summary, `${text}\n`);
}

// @spec PIPE-SMOKE-001, PIPE-SMOKE-002, PIPE-SMOKE-003, PIPE-SMOKE-004, PIPE-SMOKE-005, PIPE-SMOKE-006
test('the deployed app serves the demo without credentials', async ({ page }, testInfo) => {
  const requests: Request[] = [];
  const responses: Response[] = [];
  const exceptions: Error[] = [];
  page.on('request', (request) => requests.push(request));
  page.on('response', (response) => responses.push(response));
  page.on('pageerror', (error) => exceptions.push(error));

  const viewDemo = page.getByRole('link', { name: 'View demo' });
  await expect(async () => {
    await page.goto('/');
    await expect(viewDemo).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: TWO_MINUTES });

  const demoTenants = page.waitForResponse(
    (response) => pathOf(response.url()) === '/v1/demo-tenants',
    {
      timeout: TWO_MINUTES,
    },
  );
  await viewDemo.click();
  expect((await demoTenants).status()).toBe(200);

  const noDemo = page.getByRole('heading', { name: 'No demo is available right now' });
  const picker = page.getByRole('list', { name: 'Demo tenants' });
  const inDemo = /\/demo\/[^/]+\/./;
  await expect
    .poll(
      async () =>
        inDemo.test(pathOf(page.url())) || (await noDemo.isVisible()) || (await picker.isVisible()),
      { timeout: TWO_MINUTES },
    )
    .toBe(true);

  if (await noDemo.isVisible()) {
    const note =
      'Smoke test: this environment lists no demo tenants; the reporting checks were skipped.';
    testInfo.annotations.push({ type: 'skipped', description: note });
    noteInSummary(note);
  } else {
    if (await picker.isVisible()) await picker.getByRole('link').first().click();
    await expect(page).toHaveURL(inDemo);
    const tenantId = pathOf(page.url()).split('/')[2] ?? '';
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect
      .poll(
        () =>
          responses.some(
            (response) =>
              pathOf(response.url()).startsWith(`/v1/tenants/${tenantId}/`) &&
              response.status() === 200,
          ),
        { timeout: TWO_MINUTES },
      )
      .toBe(true);
  }

  const authorized: string[] = [];
  for (const request of requests) {
    if ((await request.allHeaders())['authorization'] !== undefined) authorized.push(request.url());
  }
  expect(authorized, 'requests sent with an Authorization header').toEqual([]);
  expect(
    exceptions.map((error) => error.message),
    'uncaught exceptions',
  ).toEqual([]);
});
