import { Link } from 'react-router';
import type { TenantId } from '../../domain/tenantId';

export interface NoSourceItemsProps {
  /** The source items' plural noun, e.g. "repositories". */
  readonly noun: string;
  /** The tenant whose Settings to link to; `null` for someone who may not configure it. */
  readonly settingsFor: TenantId | null;
}

// @spec CHART-KIT-009
export function NoSourceItems({ noun, settingsFor }: NoSourceItemsProps) {
  return (
    <div className="no-source-items">
      <p>No {noun} are configured for this tenant</p>
      {settingsFor !== null && <Link to={`/t/${settingsFor}/settings`}>Go to Settings</Link>}
    </div>
  );
}
