import { dataFailureOf } from '../../../platform/api/dataFailure';
import { DimensionPage } from '../../../shared/charting';
import { useAreaContext } from '../../../shared/ui/areaContext';
import { DEVELOPMENT_VELOCITY_METRICS } from '../domain/metrics';
import { useDevelopmentVelocityRepository } from '../infrastructure/apiDevelopmentVelocityRepository';

const SOURCE_ITEMS = {
  heading: 'Repository',
  noun: { one: 'repository', other: 'repositories' },
  defaultSort: { metricId: 'pr-cycle-time', descending: true },
} as const;

/** The kit over GitHub repositories, reading the area context's tenant. */
// @spec DV-PAGE-001, DV-PAGE-002, DV-PAGE-003, DV-PAGE-004
export default function DevelopmentVelocityPage() {
  const { tenantId } = useAreaContext();
  const repository = useDevelopmentVelocityRepository();
  if (tenantId === null) throw new Error('Development Velocity is shown only for a tenant.');
  return (
    <DimensionPage
      area="development-velocity"
      title="Development Velocity"
      metrics={DEVELOPMENT_VELOCITY_METRICS}
      sourceItems={SOURCE_ITEMS}
      loadMetric={(metricId, request) => repository.metric(tenantId, metricId, request)}
      loadSourceItems={(range) => repository.repositories(tenantId, range)}
      failureOf={dataFailureOf}
    />
  );
}
