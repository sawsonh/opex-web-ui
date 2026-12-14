import type { TenantId } from '../../shared/domain/tenantId';

export const insightsKeys = {
  all: (tenantId: TenantId) => ['insights', tenantId] as const,
  reports: (tenantId: TenantId) => ['insights', tenantId, 'reports'] as const,
  report: (tenantId: TenantId, reportId: string) =>
    ['insights', tenantId, 'report', reportId] as const,
  availability: (tenantId: TenantId) => ['insights', tenantId, 'availability'] as const,
};

/** A report id as the API forms them: 24 lowercase hexadecimal characters. */
export const isReportId = (value: string | null): value is string =>
  value !== null && /^[0-9a-f]{24}$/.test(value);

export const locale = () => navigator.language;
