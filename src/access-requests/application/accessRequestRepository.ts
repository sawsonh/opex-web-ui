import type { AccessRequest, AccessRequestDraft } from '../domain/accessRequest';

export interface AccessRequestPage {
  readonly requests: readonly AccessRequest[];
  /** The cursor of the next, older page; `null` on the last page. */
  readonly nextCursor: string | null;
}

export interface AccessRequestRepository {
  submit(draft: AccessRequestDraft): Promise<void>;
  list(query: {
    readonly cursor: string | null;
    readonly suspectedSpam: boolean;
  }): Promise<AccessRequestPage>;
}
