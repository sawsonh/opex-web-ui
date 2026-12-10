import { loadAccessRequestsList, loadRequestAccessPage } from '../access-requests';
import { loadSettingsPage, loadTenantsPage } from '../administration';
import {
  DEVELOPMENT_VELOCITY_CATALOG,
  loadDevelopmentVelocityPage,
} from '../dimensions/development-velocity';
import { loadImprovementPage } from '../improvement';
import { loadInsightsPage } from '../insights';
import type { AreaDescriptor, PageDescriptor } from './areaDescriptor';
import { SIGN_IN_PAGES } from './sign-in/signInPages';

// @spec DV-REG-001, DV-REG-003
export const DEVELOPMENT_VELOCITY_AREA: AreaDescriptor = {
  id: 'development-velocity',
  group: 'dimensions',
  label: 'Development Velocity',
  scope: 'tenant',
  path: 'development-velocity',
  capability: 'viewReporting',
  availableInDemo: true,
  usesDateRange: true,
  reportingArea: DEVELOPMENT_VELOCITY_CATALOG,
  load: loadDevelopmentVelocityPage,
};

// @spec INS-AREA-001
export const INSIGHTS_AREA: AreaDescriptor = {
  id: 'insights',
  group: 'insights',
  label: 'Insights',
  scope: 'tenant',
  path: 'insights',
  capability: 'viewInsights',
  availableInDemo: true,
  usesDateRange: false,
  load: loadInsightsPage,
};

// @spec DMAIC-AREA-001
export const IMPROVEMENT_AREA: AreaDescriptor = {
  id: 'improvement',
  group: 'improvement',
  label: 'Improvement',
  scope: 'tenant',
  path: 'improvement',
  capability: 'viewImprovement',
  availableInDemo: false,
  usesDateRange: false,
  load: loadImprovementPage,
};

// @spec ADMIN-SET-001
export const SETTINGS_AREA: AreaDescriptor = {
  id: 'tenant-administration',
  group: 'administration',
  label: 'Settings',
  scope: 'tenant',
  path: 'settings',
  capability: 'editTenantConfiguration',
  availableInDemo: false,
  usesDateRange: false,
  load: loadSettingsPage,
};

// @spec ADMIN-TEN-001
export const TENANTS_AREA: AreaDescriptor = {
  id: 'tenants',
  group: 'administration',
  label: 'Tenants',
  scope: 'global',
  path: '/admin/tenants',
  capability: 'manageTenants',
  availableInDemo: false,
  usesDateRange: false,
  load: loadTenantsPage,
};

// @spec ACCESS-LIST-001
export const ACCESS_REQUESTS_AREA: AreaDescriptor = {
  id: 'access-requests',
  group: 'administration',
  label: 'Access requests',
  scope: 'global',
  path: '/admin/access-requests',
  capability: 'readAccessRequests',
  availableInDemo: false,
  usesDateRange: false,
  load: loadAccessRequestsList,
};

// @spec ACCESS-FORM-001
export const REQUEST_ACCESS_PAGE: PageDescriptor = {
  path: '/request-access',
  title: 'Request access',
  requires: 'any',
  load: loadRequestAccessPage,
};

/** Every area, in navigation order. */
export const AREAS: readonly AreaDescriptor[] = [
  DEVELOPMENT_VELOCITY_AREA,
  INSIGHTS_AREA,
  IMPROVEMENT_AREA,
  SETTINGS_AREA,
  TENANTS_AREA,
  ACCESS_REQUESTS_AREA,
];

/** Every page that is not an area. */
export const PAGES: readonly PageDescriptor[] = [...SIGN_IN_PAGES, REQUEST_ACCESS_PAGE];
