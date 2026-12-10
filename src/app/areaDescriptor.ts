import type { ComponentType } from 'react';
import type { Capability } from '../platform/auth/capabilities';
import type { ReportingAreaCatalog } from '../shared/charting';

export type LazyComponent = () => Promise<{ default: ComponentType }>;

/** One area: a section of the app with its own route and navigation entry. */
export interface AreaDescriptor {
  readonly id: string;
  readonly group: 'dimensions' | 'insights' | 'improvement' | 'administration';
  readonly label: string;
  /** `tenant`: under `/t/{tenantId}` (and `/demo/{tenantId}`); `global`: a path of its own. */
  readonly scope: 'tenant' | 'global';
  /** `tenant`: one path segment; `global`: the full path. */
  readonly path: string;
  readonly capability: Capability;
  readonly availableInDemo: boolean;
  readonly usesDateRange: boolean;
  /** A reporting dimension's metric catalog entry, for naming its metrics on tickets. */
  readonly reportingArea?: ReportingAreaCatalog;
  readonly load: LazyComponent;
}

/** A page that is not an area: sign-in, change password, the access-request form. */
export interface PageDescriptor {
  readonly path: string;
  readonly title: string;
  /** `any`: every session state; `signedIn`: sends others to sign in. */
  readonly requires: 'any' | 'signedIn';
  readonly load: LazyComponent;
}
