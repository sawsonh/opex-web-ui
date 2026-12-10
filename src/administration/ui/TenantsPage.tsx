import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { dataFailureOf } from '../../platform/api/dataFailure';
import {
  ConfirmDialog,
  Form,
  SaveBar,
  TextField,
  limitedText,
  useConfirmedForm,
} from '../../shared/forms';
import { TENANT_LIST_KEY, type TenantSummary, type TenantType } from '../../shared/domain/tenant';
import { DataFailure } from '../../shared/ui/DataFailure';
import { MAX_TENANT_NAME_LENGTH, TENANT_TYPES, tenantTypeLabel } from '../domain/tenantTypes';
import { useTenantRepository } from '../infrastructure/apiRepositories';

const TENANTS_KEY = ['administration', 'tenants'] as const;

interface NewTenantValues {
  name: string;
  type: TenantType | '';
}

const BLANK: NewTenantValues = { name: '', type: '' };

const newTenantSchema = z.object({
  name: limitedText(MAX_TENANT_NAME_LENGTH, { required: 'Enter a name' }),
  type: z.string().refine((type) => type !== '', 'Choose a tenant type') as unknown as z.ZodType<
    NewTenantValues['type'],
    NewTenantValues['type']
  >,
});

function fieldForPointer(pointer: string): keyof NewTenantValues | undefined {
  if (pointer === '/name') return 'name';
  if (pointer === '/type') return 'type';
  return undefined;
}

/** Copies `text`; `name` is the button's accessible name when its text alone is ambiguous. */
function CopyButton({ text, label, name }: { text: string; label: string; name?: string }) {
  return (
    <button
      type="button"
      aria-label={name}
      onClick={() => {
        void navigator.clipboard.writeText(text).catch(() => undefined);
      }}
    >
      {label}
    </button>
  );
}

/** The new tenant and the step left to the administrator. */
// @spec ADMIN-TEN-006
function CreatedTenant({ tenant }: { tenant: TenantSummary }) {
  const group = `tenant-${tenant.tenantId}`;
  return (
    <section aria-label={`Created ${tenant.name}`} className="created-tenant">
      <h2>{`Created ${tenant.name}`}</h2>
      <dl>
        <dt>Name</dt>
        <dd>{tenant.name}</dd>
        <dt>Type</dt>
        <dd>{tenantTypeLabel(tenant.type)}</dd>
        <dt>Tenant ID</dt>
        <dd>{tenant.tenantId}</dd>
      </dl>
      <p>
        Create the Cognito group <code>{group}</code> in the main user pool and add the
        tenant&apos;s editors to it.
      </p>
      <CopyButton text={group} label="Copy group name" />
      {tenant.type === 'DEMO' && <p>It can take up to 10 minutes to appear in the public demo.</p>}
      <Link to={`/t/${tenant.tenantId}/settings`}>{`Go to ${tenant.name}'s Settings`}</Link>
    </section>
  );
}

/** Name and a deliberately chosen type; a demo tenant is confirmed before it is created. */
// @spec ADMIN-TEN-004, ADMIN-TEN-005, ADMIN-TEN-007
function NewTenantForm({ onCreated }: { onCreated: (tenant: TenantSummary) => void }) {
  const repository = useTenantRepository();
  const queryClient = useQueryClient();
  const headingId = useId();
  const typeLabelId = useId();
  const [confirmingDemo, setConfirmingDemo] = useState<string | null>(null);
  const form = useConfirmedForm<NewTenantValues, TenantSummary>({
    formKey: 'tenants/new',
    schema: newTenantSchema,
    initialValues: BLANK,
    submit: async (values) => {
      const created = await repository.create(values.name.trim(), values.type as TenantType);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: TENANTS_KEY }),
        queryClient.invalidateQueries({ queryKey: TENANT_LIST_KEY }),
      ]);
      onCreated(created);
      return created;
    },
    toValues: () => BLANK,
    fieldPathForApiError: fieldForPointer,
  });
  const typeError = form.methods.formState.errors.type?.message;
  const typeErrorId = `${form.fieldId('type')}-error`;
  const guarded = {
    ...form,
    onSubmit: (event?: { preventDefault(): void }) => {
      event?.preventDefault();
      const values = form.methods.getValues();
      if (values.type === 'DEMO' && newTenantSchema.safeParse(values).success) {
        setConfirmingDemo(values.name.trim());
      } else {
        form.onSubmit();
      }
    },
  };

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>New tenant</h2>
      <Form form={guarded}>
        <TextField form={form} name="name" label="Name" limit={MAX_TENANT_NAME_LENGTH} />
        <div
          role="radiogroup"
          id={form.fieldId('type')}
          tabIndex={-1}
          aria-labelledby={typeLabelId}
          aria-invalid={typeError === undefined ? undefined : true}
          aria-describedby={typeError === undefined ? undefined : typeErrorId}
        >
          <p id={typeLabelId}>Type</p>
          {TENANT_TYPES.map(({ type, label, description }) => {
            const descriptionId = `${form.fieldId('type')}-${type}-description`;
            return (
              <div key={type}>
                <label>
                  <input
                    type="radio"
                    value={type}
                    aria-describedby={description === undefined ? undefined : descriptionId}
                    {...form.methods.register('type')}
                  />
                  {label}
                </label>
                {description !== undefined && <p id={descriptionId}>{description}</p>}
              </div>
            );
          })}
          {typeError !== undefined && <p id={typeErrorId}>{typeError}</p>}
        </div>
        <SaveBar form={guarded} submitLabel="Create tenant" />
      </Form>
      {confirmingDemo !== null && (
        <ConfirmDialog
          title={`Create a public demo tenant? Anyone will be able to view ${confirmingDemo}'s reporting data and insights without signing in.`}
          cancelLabel="Cancel"
          confirmLabel="Create"
          onCancel={() => {
            setConfirmingDemo(null);
          }}
          onConfirm={() => {
            setConfirmingDemo(null);
            form.onSubmit();
          }}
        />
      )}
    </section>
  );
}

/** The administrator's tenants, and creating one. */
// @spec ADMIN-TEN-002, ADMIN-TEN-003
export default function TenantsPage() {
  const repository = useTenantRepository();
  const tenants = useQuery({ queryKey: TENANTS_KEY, queryFn: () => repository.list() });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<TenantSummary | null>(null);
  const failure = tenants.isError ? dataFailureOf(tenants.error) : null;

  return (
    <>
      <h1>Tenants</h1>
      <p>A tenant&apos;s type can be changed only by hand in MongoDB Atlas.</p>
      <button
        type="button"
        onClick={() => {
          setCreated(null);
          setCreating(true);
        }}
      >
        New tenant
      </button>
      {creating && (
        <NewTenantForm
          onCreated={(tenant) => {
            setCreating(false);
            setCreated(tenant);
          }}
        />
      )}
      {created !== null && <CreatedTenant tenant={created} />}
      {tenants.data !== undefined ? (
        <table aria-label="Tenants">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Tenant ID</th>
            </tr>
          </thead>
          <tbody>
            {tenants.data.map((tenant) => (
              <tr key={tenant.tenantId}>
                <th scope="row">
                  <Link to={`/t/${tenant.tenantId}/settings`}>{tenant.name}</Link>
                </th>
                <td>{tenantTypeLabel(tenant.type)}</td>
                <td>
                  <span>{tenant.tenantId}</span>{' '}
                  <CopyButton
                    text={tenant.tenantId}
                    label="Copy"
                    name={`Copy the tenant ID of ${tenant.name}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : tenants.isError && !tenants.isFetching ? (
        failure !== null && <DataFailure failure={failure} onRetry={() => void tenants.refetch()} />
      ) : (
        <p role="status">Loading tenants…</p>
      )}
    </>
  );
}
