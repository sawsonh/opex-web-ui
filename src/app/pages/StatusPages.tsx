import { Link } from 'react-router';

export function Loading() {
  return <p role="status">Loading…</p>;
}

// @spec SHELL-ROUTE-006
export function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <Link to="/">Go to OpEx home</Link>
    </>
  );
}

// @spec SHELL-ROUTE-007, SHELL-TENANT-002
export function NotPermitted() {
  return (
    <>
      <h1>You don&apos;t have access to this page</h1>
      <Link to="/">Go to OpEx home</Link>
    </>
  );
}

// @spec AUTH-CLAIMS-006
export function NoAccessYet() {
  return (
    <>
      <h1>Your account has no access yet</h1>
      <p>An administrator needs to add you to a tenant.</p>
      <Link to="/request-access">Request access</Link>
    </>
  );
}
