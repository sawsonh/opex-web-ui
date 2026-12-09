import { Component, Suspense, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import type { DateRange } from '../../shared/domain/dateRange';
import type { TenantId } from '../../shared/domain/tenantId';
import { can } from '../../platform/auth/capabilities';
import { AreaContextProvider } from '../../shared/ui/areaContext';
import { signedInUser, useViewer } from '../session';
import type { LazyComponent } from '../areaDescriptor';
import { forgetLazyComponent, isChunkLoadError, lazyComponent } from '../lazyComponents';
import { Loading } from '../pages/StatusPages';
import { useShell } from '../shellContext';
import { useTenantName } from '../tenants';

interface BoundaryProps {
  readonly resetKey: string;
  readonly onRetry: () => void;
  readonly reload: () => void;
  readonly children: ReactNode;
}

interface BoundaryState {
  readonly error: unknown;
  /** The reset key the error happened under; a new key gives the area a fresh start. */
  readonly key: string;
}

/** Contains an area's failures, so the top bar and navigation keep working. */
// @spec SHELL-FAIL-001, SHELL-FAIL-002
class AreaBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): Partial<BoundaryState> | null {
    return props.resetKey === state.key ? null : { error: null, key: props.resetKey };
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (isChunkLoadError(error)) {
      return (
        <div role="alert">
          <p>A new version of OpEx is available.</p>
          <button type="button" onClick={this.props.reload}>
            Reload
          </button>
        </div>
      );
    }
    return (
      <div role="alert">
        <p>This section failed to load.</p>
        <button type="button" onClick={this.props.onRetry}>
          Retry
        </button>
      </div>
    );
  }
}

export interface AreaViewProps {
  readonly load: LazyComponent;
  readonly tenantId: TenantId | null;
  readonly range: DateRange | null;
}

/** An area or page: loaded lazily, inside a failure boundary, given its tenant and range. */
// @spec SHELL-COMP-003, SHELL-COMP-004, SHELL-COMP-005, SHELL-FAIL-001, SHELL-FAIL-002
export function AreaView({ load, tenantId, range }: AreaViewProps) {
  const { reload, today } = useShell();
  const viewer = useViewer();
  const signedInEmail = signedInUser(viewer)?.email ?? null;
  const tenantName = useTenantName(tenantId);
  const location = useLocation();
  const [attempt, setAttempt] = useState(0);
  const Area = lazyComponent(load);
  return (
    <AreaBoundary
      resetKey={`${location.key}:${String(attempt)}`}
      reload={reload}
      onRetry={() => {
        forgetLazyComponent(load);
        setAttempt(attempt + 1);
      }}
    >
      <Suspense fallback={<Loading />}>
        <AreaContextProvider
          value={{
            tenantId,
            tenantName,
            range,
            signedInEmail,
            today: today(),
            may: (capability) => can(viewer, capability, tenantId ?? undefined),
          }}
        >
          {/* lazyComponent returns the same component for a loader on every render, so the
              area keeps its state; only a retry replaces it. */}
          {/* eslint-disable-next-line react-hooks/static-components */}
          <Area />
        </AreaContextProvider>
      </Suspense>
    </AreaBoundary>
  );
}
