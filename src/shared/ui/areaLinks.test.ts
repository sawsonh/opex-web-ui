import { describe, expect, it } from 'vitest';
import { insightsReportLink, newRcaTicketLink } from './areaLinks';

// @spec DMAIC-LINK-001
describe('links between areas', () => {
  it('open Improvement’s new-ticket form with a metric, and a scope when given', () => {
    expect(newRcaTicketLink({ area: 'development-velocity', metric: 'pr-cycle-time' })).toBe(
      '../improvement?new=&area=development-velocity&metric=pr-cycle-time',
    );
    expect(
      newRcaTicketLink({
        area: 'development-velocity',
        metric: 'pr-cycle-time',
        project: 'acme/api',
      }),
    ).toBe('../improvement?new=&area=development-velocity&metric=pr-cycle-time&project=acme%2Fapi');
  });

  it('open an Insights report', () => {
    expect(insightsReportLink('6b0480d6e2f81b78584bc4d6')).toBe(
      '../insights?report=6b0480d6e2f81b78584bc4d6',
    );
  });
});
