import { Link, Navigate } from 'react-router';
import { DataFailure } from '../../shared/ui/DataFailure';
import { signedInUser, useViewer } from '../session';
import { useDemoTenants } from '../tenants';
import { Loading } from './StatusPages';

/** `/demo`: opens the only demo tenant, or lets the visitor choose one. */
// @spec SHELL-DEMO-001, SHELL-DEMO-002, SHELL-DEMO-003, SHELL-DEMO-004, AUTH-STATE-004
export function DemoPicker() {
  const signedIn = signedInUser(useViewer()) !== null;
  const demoTenants = useDemoTenants(!signedIn);
  if (signedIn) return <Navigate to="/" replace />;
  if (demoTenants.data === undefined) {
    return demoTenants.isError && !demoTenants.isFetching ? (
      <DataFailure failure={{ kind: 'unavailable' }} onRetry={() => void demoTenants.refetch()} />
    ) : (
      <Loading />
    );
  }
  const [only, ...others] = demoTenants.data;
  if (only === undefined) {
    return (
      <>
        <h1>No demo is available right now</h1>
        <ul>
          <li>
            <Link to="/sign-in">Sign in</Link>
          </li>
          <li>
            <Link to="/request-access">Request access</Link>
          </li>
        </ul>
      </>
    );
  }
  if (others.length === 0) return <Navigate to={`/demo/${only.tenantId}`} replace />;
  return (
    <>
      <h1>Choose a demo</h1>
      <ul aria-label="Demo tenants">
        {demoTenants.data.map((tenant) => (
          <li key={tenant.tenantId}>
            <Link to={`/demo/${tenant.tenantId}`}>{tenant.name}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
