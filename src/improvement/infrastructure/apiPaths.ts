/** The improvement endpoints, transcribed from opex-web-api's improvement design until its OAS exists. */

interface Stamp {
  subject: string;
  pool: string;
  at: string;
}

export interface PeriodDto {
  from: string;
  to: string;
}

export interface TicketMetricDto {
  area: string;
  metric: string;
  project: string | null;
}

export interface VerificationDto {
  status: string;
  baselineValue: number | null;
  controlValue: number | null;
  changePercent: number | null;
}

export interface RcaTicketDto {
  id: string;
  title: string;
  problem: string | null;
  metric: TicketMetricDto | null;
  goal: 'INCREASE' | 'DECREASE' | null;
  baseline: PeriodDto | null;
  rca: string | null;
  control: PeriodDto | null;
  phase: string;
  state: string;
  reportId: string | null;
  anomalyId: string | null;
  anomaly: {
    sectionKey: string;
    metric: string;
    scope: string;
    direction: string;
    observation: string;
  } | null;
  version: number;
  created: Stamp;
  updated: Stamp;
  /** Served on one ticket and on write responses, not in the list. */
  verification?: VerificationDto;
}

export interface ActionTicketDto {
  id: string;
  rcaTicketId: string;
  title: string;
  description: string | null;
  status: string;
  version: number;
  created: Stamp;
  updated: Stamp;
}

export interface RcaTicketBody {
  title: string;
  problem: string | null;
  metric: TicketMetricDto | null;
  goal: 'INCREASE' | 'DECREASE' | null;
}

export interface RcaTicketUpdateBody extends RcaTicketBody {
  baseline: PeriodDto | null;
  rca: string | null;
  control: PeriodDto | null;
  version: number;
}

export interface SourceItemsDto {
  range: PeriodDto;
  items: { project: string; configured: boolean; dataThrough: string | null }[];
  nextCursor: null;
}

interface Json<T> {
  headers: Record<string, unknown>;
  content: { 'application/json': T };
}
interface Body<T> {
  content: { 'application/json': T };
}
type List<T> = Json<{ items: T[]; nextCursor: string | null }>;

interface Params<P> {
  query?: never;
  header?: never;
  path: P;
  cookie?: never;
}
interface Paged<P> {
  query?: { limit?: number; cursor?: string };
  header?: never;
  path: P;
  cookie?: never;
}
type TenantPath = { tenantId: string };
type TicketPath = { tenantId: string; rcaTicketId: string };
type ActionPath = { tenantId: string; rcaTicketId: string; actionTicketId: string };

export interface ImprovementPaths {
  '/tenants/{tenantId}/improvement/rca-tickets': {
    get: {
      parameters: {
        query?: { limit?: number; cursor?: string; state?: 'OPEN' | 'CLOSED' };
        header?: never;
        path: TenantPath;
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: List<RcaTicketDto> };
    };
    post: {
      parameters: Params<TenantPath>;
      requestBody: Body<RcaTicketBody>;
      responses: { 201: Json<RcaTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}': {
    get: {
      parameters: Params<TicketPath>;
      requestBody?: never;
      responses: { 200: Json<RcaTicketDto> };
    };
    put: {
      parameters: Params<TicketPath>;
      requestBody: Body<RcaTicketUpdateBody>;
      responses: { 200: Json<RcaTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/phase': {
    post: {
      parameters: Params<TicketPath>;
      requestBody: Body<{ phase: string; version: number }>;
      responses: { 200: Json<RcaTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/close': {
    post: {
      parameters: Params<TicketPath>;
      requestBody: Body<{ version: number }>;
      responses: { 200: Json<RcaTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/reopen': {
    post: {
      parameters: Params<TicketPath>;
      requestBody: Body<{ version: number }>;
      responses: { 200: Json<RcaTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/actions': {
    get: {
      parameters: Paged<TicketPath>;
      requestBody?: never;
      responses: { 200: List<ActionTicketDto> };
    };
    post: {
      parameters: Params<TicketPath>;
      requestBody: Body<{ title: string; description: string | null }>;
      responses: { 201: Json<ActionTicketDto> };
    };
  };
  '/tenants/{tenantId}/improvement/rca-tickets/{rcaTicketId}/actions/{actionTicketId}': {
    put: {
      parameters: Params<ActionPath>;
      requestBody: Body<{
        title: string;
        description: string | null;
        status: string;
        version: number;
      }>;
      responses: { 200: Json<ActionTicketDto> };
    };
  };
  '/tenants/{tenantId}/{area}/{sourceItems}': {
    get: {
      parameters: {
        query: { from: string; to: string };
        header?: never;
        path: { tenantId: string; area: string; sourceItems: string };
        cookie?: never;
      };
      requestBody?: never;
      responses: { 200: Json<SourceItemsDto> };
    };
  };
}
