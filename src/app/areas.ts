import { loadAccessRequestsList, loadRequestAccessPage } from '../access-requests';
import { loadDevelopmentVelocityPage } from '../dimensions/development-velocity';
import type { AreaDescriptor, PageDescriptor } from './areaDescriptor';
import { SIGN_IN_PAGES } from './sign-in/signInPages';

// @spec DV-REG-001
export const DEVELOPMENT_VELOCITY_AREA: AreaDescriptor = {
  id: 'development-velocity',
  group: 'dimensions',
  label: 'Development Velocity',
  scope: 'tenant',
  path: 'development-velocity',
  capability: 'viewReporting',
  availableInDemo: true,
  usesDateRange: true,
  load: loadDevelopmentVelocityPage,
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
export const AREAS: readonly AreaDescriptor[] = [DEVELOPMENT_VELOCITY_AREA, ACCESS_REQUESTS_AREA];

/** Every page that is not an area. */
export const PAGES: readonly PageDescriptor[] = [...SIGN_IN_PAGES, REQUEST_ACCESS_PAGE];
