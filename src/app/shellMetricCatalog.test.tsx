import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMetricCatalog, type ReportingAreaCatalog } from '../shared/charting';
import { TENANT_A, editor, renderShell, testAreas } from '../test/renderShell';

const entry = (area: string): ReportingAreaCatalog => ({
  area,
  title: area,
  sourceItems: { path: 'items', label: 'Item', all: 'All items' },
  metrics: [],
});

function CatalogProbe() {
  const catalog = useMetricCatalog();
  return (
    <>
      <h1>Probe</h1>
      <p>{`catalog ${catalog.map((item) => item.area).join(',') || 'empty'}`}</p>
    </>
  );
}

// @spec SHELL-COMP-006
describe('the metric catalog', () => {
  it('holds the registered areas’ catalog entries, in registry order', async () => {
    const [codeQuality, ...others] = testAreas({ insights: CatalogProbe });
    if (codeQuality === undefined) throw new Error('testAreas lists Code Quality first.');
    const withEntries = [
      { ...codeQuality, reportingArea: entry('code-quality') },
      ...others,
      {
        ...codeQuality,
        id: 'support-health',
        path: 'support-health',
        reportingArea: entry('support-health'),
      },
    ];
    renderShell({ path: `/t/${TENANT_A}/insights`, user: editor(), areas: withEntries });
    expect(await screen.findByText('catalog code-quality,support-health')).toBeVisible();
  });
});
