import { useQueries, useQuery } from '@tanstack/react-query';
import type { TenantType } from '../shared/domain/tenant';
import type { TenantId } from '../shared/domain/tenantId';
import { signedInUser, useViewer } from './session';
import { useShell } from './shellContext';

/** Tenant Administration invalidates this key after creating a tenant. */
export const TENANT_LIST_KEY = ['tenants', 'list'] as const;
export const DEMO_TENANTS_KEY = ['demo-tenants'] as const;

const tenantDetailsKey = (tenantId: TenantId) => ['tenants', 'details', tenantId] as const;

/** Fetched once per session; Tenant Administration invalidates the list when it changes. */
const ONCE = { staleTime: Infinity, gcTime: Infinity } as const;

export interface TenantChoice {
  readonly tenantId: TenantId;
  /** The tenant's name, or its id until the name has loaded. */
  readonly label: string;
  /** `null` while unknown. */
  readonly type: TenantType | null;
}

export interface Tenancy {
  readonly status: 'ready' | 'loading' | 'failed';
  readonly choices: readonly TenantChoice[];
  /** Whether the choices come from the administrator's tenant list. */
  readonly listed: boolean;
  readonly retry: () => void;
  /** Reloads the administrator's tenant list. */
  readonly reload: () => Promise<unknown>;
  readonly reloading: boolean;
}

/** The signed-in user's tenant choices: the administrator's tenant list, or an editor's tenants. */
// @spec SHELL-TENANT-004, SHELL-TENANT-006
export function useTenancy(): Tenancy {
  const { tenants } = useShell();
  const user = signedInUser(useViewer());
  const isAdmin = user?.tenants.kind === 'all';
  const editorTenants =
    user !== null && user.role !== null && user.tenants.kind === 'listed'
      ? user.tenants.tenants
      : [];

  const list = useQuery({
    queryKey: TENANT_LIST_KEY,
    queryFn: () => tenants.allTenants(),
    enabled: isAdmin,
    ...ONCE,
  });
  const details = useQueries({
    queries: editorTenants.map((tenantId) => ({
      queryKey: tenantDetailsKey(tenantId),
      queryFn: () => tenants.tenant(tenantId),
      ...ONCE,
    })),
  });

  if (isAdmin) {
    return {
      status: list.data ? 'ready' : list.isError && !list.isFetching ? 'failed' : 'loading',
      choices: (list.data ?? []).map(({ tenantId, name, type }) => ({
        tenantId,
        label: name,
        type,
      })),
      listed: true,
      retry: () => void list.refetch(),
      reload: () => list.refetch(),
      reloading: list.isFetching,
    };
  }
  return {
    status: 'ready',
    choices: editorTenants.map((tenantId, index) => {
      const summary = details[index]?.data;
      return { tenantId, label: summary?.name ?? tenantId, type: summary?.type ?? null };
    }),
    listed: false,
    retry: () => undefined,
    reload: () => Promise.resolve(),
    reloading: false,
  };
}

/** The demo-tenant list, in the API's order. */
export function useDemoTenants(enabled: boolean) {
  const { demoTenants } = useShell();
  return useQuery({ queryKey: DEMO_TENANTS_KEY, queryFn: () => demoTenants(), enabled });
}

/** The tenant's name for the area context, from the lists the shell already loads; its id until then. */
// @spec SHELL-COMP-004
export function useTenantName(tenantId: TenantId | null): string | null {
  const viewer = useViewer();
  const demo = viewer !== null && 'demoTenant' in viewer;
  const demoTenants = useDemoTenants(demo && tenantId !== null);
  const { choices } = useTenancy();
  if (tenantId === null) return null;
  const name = demo
    ? demoTenants.data?.find((tenant) => tenant.tenantId === tenantId)?.name
    : choices.find((choice) => choice.tenantId === tenantId)?.label;
  return name ?? tenantId;
}
