import { useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Form, SaveBar, TextField, useConfirmedForm } from '../../shared/forms';
import { useAreaContext } from '../../shared/ui/areaContext';
import { ACCESS_REQUEST_LIMITS } from '../domain/accessRequest';
import { useAccessRequestRepository } from '../infrastructure/apiAccessRequestRepository';
import {
  BLANK_REQUEST,
  accessRequestSchema,
  fieldForPointer,
  type AccessRequestValues,
} from './accessRequestSchema';

/** Off-screen rather than `display: none`, which some bots detect and skip. */
const OFF_SCREEN = {
  position: 'absolute',
  left: '-10000px',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
} as const;

const CONFIRMATION =
  "Thanks — your request has been sent. If it's approved, you'll receive an email with a temporary password.";

/** The same in every case, and repeating nothing that was sent. */
// @spec ACCESS-FORM-006
function Confirmation() {
  const location = useLocation();
  const navigate = useNavigate();
  // The router's first entry has the key 'default'; any other came from inside the app.
  const cameFromApp = location.key !== 'default';
  return (
    <>
      <p role="status">{CONFIRMATION}</p>
      {cameFromApp ? (
        <button type="button" onClick={() => void navigate(-1)}>
          Back
        </button>
      ) : (
        <Link to="/">Go to OpEx</Link>
      )}
    </>
  );
}

/** The public access-request form, in every session state. */
// @spec ACCESS-FORM-001, ACCESS-FORM-002, ACCESS-FORM-003, ACCESS-FORM-004, ACCESS-FORM-005
// @spec ACCESS-FORM-007
export default function RequestAccessPage() {
  const repository = useAccessRequestRepository();
  const { signedInEmail } = useAreaContext();
  const initialValues = useMemo<AccessRequestValues>(
    () => ({ ...BLANK_REQUEST, email: signedInEmail ?? '' }),
    [signedInEmail],
  );
  const form = useConfirmedForm<AccessRequestValues, AccessRequestValues>({
    formKey: 'access-request',
    schema: accessRequestSchema,
    initialValues,
    submit: async (values) => {
      await repository.submit(values);
      return values;
    },
    toValues: (values) => values,
    fieldPathForApiError: fieldForPointer,
    keepsDrafts: false,
  });
  const websiteId = form.fieldId('website');

  return (
    <>
      <h1>Request access</h1>
      {form.status === 'saved' ? (
        <Confirmation />
      ) : (
        <Form form={form}>
          <TextField
            form={form}
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            limit={ACCESS_REQUEST_LIMITS.email}
          />
          <TextField
            form={form}
            name="name"
            label="Name"
            autoComplete="name"
            limit={ACCESS_REQUEST_LIMITS.name}
          />
          <TextField
            form={form}
            name="company"
            label="Company"
            autoComplete="organization"
            limit={ACCESS_REQUEST_LIMITS.company}
          />
          <TextField
            form={form}
            name="role"
            label="Role at the company"
            autoComplete="organization-title"
            limit={ACCESS_REQUEST_LIMITS.role}
          />
          <TextField
            form={form}
            name="team"
            label="Team you want access to"
            description="Optional"
            limit={ACCESS_REQUEST_LIMITS.team}
          />
          <TextField
            form={form}
            name="reason"
            label="Reason"
            multiline
            limit={ACCESS_REQUEST_LIMITS.reason}
          />
          {/* The honeypot: people never see or reach it, so only bots fill it in. */}
          <div aria-hidden="true" className="honeypot" style={OFF_SCREEN}>
            <label htmlFor={websiteId}>Website</label>
            <input
              id={websiteId}
              type="text"
              tabIndex={-1}
              autoComplete="off"
              {...form.methods.register('website')}
            />
          </div>
          <SaveBar form={form} submitLabel="Send request" />
        </Form>
      )}
    </>
  );
}
