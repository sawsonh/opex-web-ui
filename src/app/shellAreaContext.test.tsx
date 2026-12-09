import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAreaContext } from '../shared/ui/areaContext';
import { DEMO_D, TENANT_A, editor, renderShell, testAreas } from '../test/renderShell';

function ContextProbe() {
  const { tenantId, tenantName, range, signedInEmail, today, may } = useAreaContext();
  return (
    <>
      <h1>Probe</h1>
      <p>{`tenant ${tenantId ?? 'none'}`}</p>
      <p>{`name ${tenantName ?? 'none'}`}</p>
      <p>{`range ${range ? `${range.from}..${range.to}` : 'none'}`}</p>
      <p>{`email ${signedInEmail ?? 'none'}`}</p>
      <p>{`today ${today}`}</p>
      <p>{`configure ${String(may('editTenantConfiguration'))}`}</p>
      <p>{`tenants ${String(may('manageTenants'))}`}</p>
    </>
  );
}

// @spec SHELL-COMP-005
describe('the area context’s today', () => {
  it('is the shell clock’s date', async () => {
    renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      today: '2026-12-09',
      areas: testAreas({ 'code-quality': ContextProbe }),
    });
    expect(await screen.findByText('today 2026-12-09')).toBeVisible();
  });
});

// @spec SHELL-COMP-004
describe('the area context', () => {
  it('gives an area its tenant and its name, range, the user’s email, and capabilities', async () => {
    renderShell({
      path: `/t/${TENANT_A}/code-quality?range=last-7-days`,
      user: editor(),
      today: '2026-08-22',
      areas: testAreas({ 'code-quality': ContextProbe }),
    });

    expect(await screen.findByText(`tenant ${TENANT_A}`)).toBeVisible();
    expect(await screen.findByText('name Acme Payments')).toBeVisible();
    expect(screen.getByText('range 2026-08-16..2026-08-22')).toBeVisible();
    expect(screen.getByText('email ed@example.com')).toBeVisible();
    expect(screen.getByText('configure true')).toBeVisible();
    expect(screen.getByText('tenants false')).toBeVisible();
  });

  it('names the tenant by its id while its name is unavailable', async () => {
    renderShell({
      path: `/t/${TENANT_A}/code-quality`,
      user: editor(),
      tenants: { tenant: () => Promise.reject(new Error('offline')) },
      areas: testAreas({ 'code-quality': ContextProbe }),
    });
    expect(await screen.findByText(`name ${TENANT_A}`)).toBeVisible();
  });

  it('gives no email and no editing in the demo', async () => {
    renderShell({
      path: `/demo/${DEMO_D}/code-quality`,
      areas: testAreas({ 'code-quality': ContextProbe }),
    });

    expect(await screen.findByText('email none')).toBeVisible();
    expect(await screen.findByText('name Demo Shop')).toBeVisible();
    expect(screen.getByText('configure false')).toBeVisible();
  });
});
