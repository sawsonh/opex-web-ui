import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { dataFailureOf } from '../../platform/api/dataFailure';
import { DataFailure } from '../../shared/ui/DataFailure';
import { formatInstant } from '../../shared/ui/formatDate';
import type { AccessRequest } from '../domain/accessRequest';
import { useAccessRequestRepository } from '../infrastructure/apiAccessRequestRepository';

type CopyState = 'idle' | 'copied' | 'failed';

/** The email with a Copy button, for creating the user in Cognito. */
// @spec ACCESS-LIST-009
function EmailCell({ email }: { readonly email: string }) {
  const [copy, setCopy] = useState<CopyState>('idle');
  return (
    <td>
      {email}{' '}
      <button
        type="button"
        onClick={() => {
          const write =
            typeof navigator.clipboard === 'undefined'
              ? Promise.reject(new Error('No clipboard'))
              : navigator.clipboard.writeText(email);
          write.then(
            () => {
              setCopy('copied');
            },
            () => {
              setCopy('failed');
            },
          );
        }}
      >
        Copy
      </button>
      <span role="status">
        {copy === 'copied' && 'Copied'}
        {copy === 'failed' && "Couldn't copy"}
      </span>
    </td>
  );
}

/** One line until expanded in place. */
// @spec ACCESS-LIST-005
function ReasonCell({ reason }: { readonly reason: string }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <td>
      <span
        id={id}
        className={expanded ? 'reason' : 'reason reason--one-line'}
        style={
          expanded
            ? undefined
            : {
                display: 'inline-block',
                maxWidth: '40ch',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                verticalAlign: 'bottom',
              }
        }
      >
        {reason}
      </span>{' '}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => {
          setExpanded(!expanded);
        }}
      >
        {expanded ? 'Show less' : 'Show more'}
      </button>
    </td>
  );
}

/** Every requester-supplied value is a text node: never markup, Markdown, or a link. */
// @spec ACCESS-LIST-002, ACCESS-LIST-006
function RequestRow({ request }: { readonly request: AccessRequest }) {
  return (
    <tr>
      <td>
        <time dateTime={request.submittedAt}>
          {formatInstant(request.submittedAt, navigator.language)}
        </time>
      </td>
      <td>{request.name}</td>
      <EmailCell email={request.email} />
      <td>{request.company}</td>
      <td>{request.team ?? '—'}</td>
      <td>{request.role}</td>
      <ReasonCell reason={request.reason} />
    </tr>
  );
}

/** The administrator's read-only list of access requests, paged by the API's cursors. */
// @spec ACCESS-LIST-002, ACCESS-LIST-003, ACCESS-LIST-004, ACCESS-LIST-007, ACCESS-LIST-008
// @spec ACCESS-LIST-010
export default function AccessRequestsList() {
  const repository = useAccessRequestRepository();
  const [suspectedSpam, setSuspectedSpam] = useState(false);
  // The cursors of the pages visited, the first page's being `null`; the last is shown.
  const [cursors, setCursors] = useState<readonly (string | null)[]>([null]);
  const cursor = cursors.at(-1) ?? null;
  const page = useQuery({
    queryKey: ['access-requests', { suspectedSpam, cursor }],
    queryFn: () => repository.list({ cursor, suspectedSpam }),
  });
  const failure = page.isError ? dataFailureOf(page.error) : null;

  return (
    <>
      <h1>Access requests</h1>
      <label>
        <input
          type="checkbox"
          checked={suspectedSpam}
          onChange={(event) => {
            setSuspectedSpam(event.target.checked);
            setCursors([null]);
          }}
        />
        Show suspected spam
      </label>
      {page.isPending && <p role="status">Loading…</p>}
      {failure && (
        <DataFailure
          failure={failure}
          onRetry={() => {
            void page.refetch();
          }}
        />
      )}
      {page.data &&
        (page.data.requests.length === 0 ? (
          <p>{suspectedSpam ? 'No suspected spam' : 'No access requests yet'}</p>
        ) : (
          <table aria-label="Access requests">
            <thead>
              <tr>
                <th scope="col">Submitted</th>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Company</th>
                <th scope="col">Team</th>
                <th scope="col">Role</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {page.data.requests.map((request) => (
                <RequestRow key={request.id} request={request} />
              ))}
            </tbody>
          </table>
        ))}
      <nav aria-label="Pages">
        {cursors.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setCursors(cursors.slice(0, -1));
            }}
          >
            Newer
          </button>
        )}
        {page.data?.nextCursor != null && (
          <button
            type="button"
            onClick={() => {
              const next = page.data?.nextCursor;
              if (next != null) setCursors([...cursors, next]);
            }}
          >
            Older
          </button>
        )}
      </nav>
    </>
  );
}
