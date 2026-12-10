import type { MetricData, MetricRequest, SourceItemData } from '../../../shared/charting';
import type { DateRange } from '../../../shared/domain/dateRange';
import type { TenantId } from '../../../shared/domain/tenantId';

/** Development Velocity's reads; the adapter maps the API's shapes to Charting's. */
export interface DevelopmentVelocityRepository {
  metric(tenantId: TenantId, metricId: string, request: MetricRequest): Promise<MetricData>;
  repositories(tenantId: TenantId, range: DateRange): Promise<readonly SourceItemData[]>;
}
