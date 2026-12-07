import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAreaContext } from '../shared/ui/areaContext';
import { TENANT_A, editor, renderShell, testAreas } from '../test/renderShell';

function ContextProbe() {
  const { tenantId, range, signedInEmail } = useAreaContext();
  return (
    <>
      <h1>Probe</h1>
      <p>{`tenant ${tenantId ?? 'none'}`}</p>
      <p>{`range ${range ? `${range.from}..${range.to}` : 'none'}`}</p>
      <p>{`email ${signedInEmail ?? 'none'}`}</p>
    </>
  );
}

// @spec SHELL-COMP-004
describe('the area context', () => {
  it('gives an area its tenant, range, and the signed-in user’s email', async () => {
    renderShell({
      path: `/t/${TENANT_A}/code-quality?range=last-7-days`,
      user: editor(),
      today: '2026-08-22',
      areas: testAreas({ 'code-quality': ContextProbe }),
    });

    expect(await screen.findByText(`tenant ${TENANT_A}`)).toBeVisible();
    expect(screen.getByText('range 2026-08-16..2026-08-22')).toBeVisible();
    expect(screen.getByText('email ed@example.com')).toBeVisible();
  });

  it('gives no email outside a signed-in session', async () => {
    renderShell({
      path: '/demo/dddddddddddddddddddddddd/code-quality',
      areas: testAreas({ 'code-quality': ContextProbe }),
    });

    expect(await screen.findByText('email none')).toBeVisible();
  });
});
