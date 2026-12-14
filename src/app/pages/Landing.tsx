import { Link } from 'react-router';

// @spec SHELL-ROUTE-001
export function Landing() {
  return (
    <>
      <h1>Operational Excellence reporting</h1>
      <p>
        See how engineering teams are doing on code quality, delivery, throughput, and support, with
        insights on what changed and why.
      </p>
      <ul>
        <li>
          <Link to="/demo">View demo</Link>
        </li>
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
