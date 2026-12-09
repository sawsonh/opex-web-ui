import { useQuery } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';
import { dataFailureOf } from '../../platform/api/dataFailure';
import { ConfirmDialog, Form, SaveBar, useConfirmedForm } from '../../shared/forms';
import type { TenantId } from '../../shared/domain/tenantId';
import { useAreaContext } from '../../shared/ui/areaContext';
import { DataFailure } from '../../shared/ui/DataFailure';
import { formatCalendarDate } from '../../shared/ui/formatDate';
import { describeCollection } from '../domain/collectionStatus';
import type { SourceItem, SourceSystemConfiguration } from '../domain/configuration';
import {
  MAX_ITEMS_PER_SOURCE_SYSTEM,
  SOURCE_SYSTEMS,
  identifierProblem,
  removedItems,
  type SourceSystem,
} from '../domain/sourceSystems';
import { tenantTypeLabel } from '../domain/tenantTypes';
import {
  useTenantConfigurationRepository,
  useTenantRepository,
} from '../infrastructure/apiRepositories';

interface SectionValues {
  items: { key: string }[];
}

const sectionSchema = z.object({ items: z.array(z.object({ key: z.string() })) });

const valuesOf = (configuration: SourceSystemConfiguration): SectionValues => ({
  items: configuration.items.map(({ key }) => ({ key })),
});

/** The API points an item's error at `/items/{index}`. */
type ItemPath = `items.${number}.key`;

const itemPath = (index: number) => `items.${String(index)}.key` as ItemPath;

function fieldForPointer(pointer: string): ItemPath | undefined {
  const match = /^\/items\/(\d+)$/.exec(pointer);
  return match ? itemPath(Number(match[1])) : undefined;
}

/** An item's collection status, in words. */
function CollectionStatus({
  system,
  item,
}: {
  system: SourceSystem;
  item: SourceItem | undefined;
}) {
  const description = describeCollection(system.id, item?.collection ?? null);
  if (description === null) return null;
  return (
    <>
      <span className="collection-status">
        {description.status}
        {description.reason !== null && `: ${description.reason}`}
      </span>{' '}
      {description.collectedThrough !== null && (
        <span>
          Collected through {formatCalendarDate(description.collectedThrough, navigator.language)}
        </span>
      )}
    </>
  );
}

/** One source system's list as its own confirmed form. */
// @spec ADMIN-SET-002, ADMIN-EDIT-001, ADMIN-EDIT-002, ADMIN-EDIT-003, ADMIN-EDIT-004
// @spec ADMIN-EDIT-005, ADMIN-EDIT-006, ADMIN-EDIT-007, ADMIN-EDIT-008, ADMIN-EDIT-009
// @spec ADMIN-EDIT-010, ADMIN-EDIT-013, ADMIN-EDIT-014
function SourceSystemSection({
  tenantId,
  system,
  loaded,
}: {
  tenantId: TenantId;
  system: SourceSystem;
  loaded: SourceSystemConfiguration;
}) {
  const repository = useTenantConfigurationRepository();
  const headingId = useId();
  const inputId = useId();
  const [base, setBase] = useState(loaded);
  const version = useRef(loaded.version);
  const adoptBase = (configuration: SourceSystemConfiguration) => {
    version.current = configuration.version;
    setBase(configuration);
  };
  const initialValues = useMemo(() => valuesOf(loaded), [loaded]);
  const form = useConfirmedForm<SectionValues, SourceSystemConfiguration>({
    formKey: `tenant-config/${system.id}`,
    schema: sectionSchema,
    initialValues,
    submit: async (values) => {
      const saved = await repository.save(
        tenantId,
        system.id,
        values.items.map(({ key }) => key),
        version.current,
      );
      adoptBase(saved);
      return saved;
    },
    toValues: valuesOf,
    fieldPathForApiError: fieldForPointer,
    loadLatest: async () => {
      const latest = (await repository.load(tenantId))[system.id];
      adoptBase(latest);
      return latest;
    },
  });

  const watched = useWatch({ control: form.methods.control, name: 'items' });
  const current = watched.map(({ key }) => key);
  const baseKeys = base.items.map(({ key }) => key);
  const removed = removedItems(baseKeys, current);
  const atLimit = current.length >= MAX_ITEMS_PER_SOURCE_SYSTEM;

  const [entry, setEntry] = useState('');
  const [entryProblem, setEntryProblem] = useState<string | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState<readonly string[] | null>(null);

  const setItems = (keys: readonly string[]) => {
    form.methods.setValue(
      'items',
      keys.map((key) => ({ key })),
      { shouldDirty: true },
    );
  };
  const addEntry = () => {
    const identifier = entry.trim();
    const problem = identifierProblem(system, identifier, current);
    setEntryProblem(problem);
    if (problem !== null) return;
    setItems([...current, identifier]);
    setEntry('');
  };

  const guarded = {
    ...form,
    onSubmit: (event?: { preventDefault(): void }) => {
      event?.preventDefault();
      if (removed.length > 0) setConfirmingRemoval(removed);
      else form.onSubmit();
    },
  };
  const itemError = (index: number) => form.methods.formState.errors.items?.[index]?.key?.message;
  const hintId = `${inputId}-hint`;
  const problemId = `${inputId}-problem`;
  const limitId = `${inputId}-limit`;

  return (
    <section aria-labelledby={headingId} className="source-system">
      <h2 id={headingId}>{system.label}</h2>
      <p aria-live="polite">{`${String(current.length)} of ${String(MAX_ITEMS_PER_SOURCE_SYSTEM)} selected`}</p>
      <Form form={guarded}>
        <ul>
          {current.map((key, index) => {
            const error = itemError(index);
            const stored = base.items.find((item) => item.key === key);
            return (
              <li key={key} id={form.fieldId(itemPath(index))} tabIndex={-1}>
                <span>{key}</span>{' '}
                {stored === undefined ? (
                  <span>New</span>
                ) : (
                  <CollectionStatus system={system} item={stored} />
                )}{' '}
                <button
                  type="button"
                  aria-label={`Remove ${key}`}
                  onClick={() => {
                    setItems(current.filter((other) => other !== key));
                  }}
                >
                  Remove
                </button>
                {error !== undefined && <p>{error}</p>}
              </li>
            );
          })}
          {removed.map((key) => (
            <li key={`removed-${key}`}>
              <span>{key}</span> <span>Will be removed</span>{' '}
              <button
                type="button"
                aria-label={`Keep ${key}`}
                disabled={atLimit}
                onClick={() => {
                  setItems([...current, key]);
                }}
              >
                Keep
              </button>
            </li>
          ))}
        </ul>
        <div className="field">
          <label htmlFor={inputId}>{`Add a ${system.itemNoun.one}`}</label>
          <p id={hintId}>{system.identifierHint}</p>
          <input
            id={inputId}
            type="text"
            value={entry}
            disabled={atLimit}
            aria-invalid={entryProblem === null ? undefined : true}
            aria-describedby={[
              hintId,
              entryProblem === null ? null : problemId,
              atLimit ? limitId : null,
            ]
              .filter((id) => id !== null)
              .join(' ')}
            onChange={(event) => {
              setEntry(event.target.value);
              setEntryProblem(null);
            }}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              addEntry();
            }}
          />
          <button type="button" disabled={atLimit} onClick={addEntry}>
            Add
          </button>
          {entryProblem !== null && <p id={problemId}>{entryProblem}</p>}
          {atLimit && <p id={limitId}>Remove an item to add another</p>}
        </div>
        <SaveBar form={guarded} submitLabel="Save changes" />
        {form.status === 'saved' && !form.dirty && (
          <p>Saved. The next daily collection uses this list.</p>
        )}
      </Form>
      {confirmingRemoval !== null && (
        <ConfirmDialog
          title={`Collection will stop for: ${confirmingRemoval.join(', ')}. Data already collected stays visible.`}
          cancelLabel="Cancel"
          confirmLabel="Save"
          onCancel={() => {
            setConfirmingRemoval(null);
          }}
          onConfirm={() => {
            setConfirmingRemoval(null);
            form.onSubmit();
          }}
        />
      )}
    </section>
  );
}

/** A tenant's source-system configuration, one form per source system. */
// @spec ADMIN-SET-002, ADMIN-SET-003, ADMIN-SET-004, ADMIN-SET-006
export default function SettingsPage() {
  const { tenantId, tenantName } = useAreaContext();
  if (tenantId === null) throw new Error('Settings are shown only for a tenant.');
  const tenants = useTenantRepository();
  const configurations = useTenantConfigurationRepository();
  const tenant = useQuery({
    queryKey: ['administration', 'tenant', tenantId],
    queryFn: () => tenants.tenant(tenantId),
  });
  const configuration = useQuery({
    queryKey: ['administration', 'configuration', tenantId],
    queryFn: () => configurations.load(tenantId),
    staleTime: Infinity,
  });
  const name = tenant.data?.name ?? tenantName ?? tenantId;
  const type = tenant.data === undefined ? '—' : tenantTypeLabel(tenant.data.type);
  const failure = configuration.isError ? dataFailureOf(configuration.error) : null;

  return (
    <>
      <h1>Settings</h1>
      <p>{`${name} · ${type}`}</p>
      {tenant.data?.type === 'DEMO' && (
        <p className="banner">
          This is a public demo tenant. Anyone can view its reporting data and insights without
          signing in.
        </p>
      )}
      {configuration.data !== undefined ? (
        SOURCE_SYSTEMS.map((system) => (
          <SourceSystemSection
            key={system.id}
            tenantId={tenantId}
            system={system}
            loaded={configuration.data[system.id]}
          />
        ))
      ) : configuration.isError && !configuration.isFetching ? (
        failure !== null && (
          <DataFailure failure={failure} onRetry={() => void configuration.refetch()} />
        )
      ) : (
        <p role="status">Loading settings…</p>
      )}
    </>
  );
}
