import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useMetricCatalog } from '../../shared/charting';
import type { TenantId } from '../../shared/domain/tenantId';
import type { ConfirmedForm } from '../../shared/forms';
import { useAreaContext } from '../../shared/ui/areaContext';
import { defaultGoal, findMetric } from '../domain/metrics';
import { SOURCE_ITEM_LOOKBACK_DAYS } from '../domain/ticket';
import type { TicketFormValues } from '../domain/ticketForm';
import { useImprovementRepository } from '../infrastructure/apiImprovementRepository';
import { RadioField, SelectField } from './fields';
import { improvementKeys } from './improvementQueries';
import { LoadFailure } from './LoadFailure';

const MS_PER_DAY = 86_400_000;
const daysBefore = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - days * MS_PER_DAY).toISOString().slice(0, 10);

const GOALS = [
  { value: 'DECREASE', label: 'Decrease' },
  { value: 'INCREASE', label: 'Increase' },
] as const;

type TicketForm = ConfirmedForm<TicketFormValues>;

/** The scopes of a chosen metric: the whole tenant, the dimension's source items, the kept one. */
// @spec DMAIC-CAT-004, DMAIC-CAT-005
function ScopeField({
  form,
  tenantId,
  area,
  path,
  all,
}: {
  form: TicketForm;
  tenantId: TenantId;
  area: string;
  path: string;
  all: string;
}) {
  const { today } = useAreaContext();
  const repository = useImprovementRepository();
  const project = useWatch({ control: form.methods.control, name: 'project' });
  const items = useQuery({
    queryKey: improvementKeys.sourceItems(tenantId, area),
    queryFn: () =>
      repository.sourceItems(tenantId, area, path, {
        from: daysBefore(today, SOURCE_ITEM_LOOKBACK_DAYS),
        to: today,
      }),
  });
  const listed = items.data ?? [];
  const kept = project !== '' && !listed.includes(project) ? [project] : [];
  return (
    <>
      <SelectField
        form={form}
        name="project"
        label="Scope"
        options={[
          { value: '', label: all },
          ...[...listed, ...kept].map((item) => ({ value: item, label: item })),
        ]}
      />
      {items.isError && (
        <LoadFailure
          error={items.error}
          onRetry={() => {
            void items.refetch();
          }}
        />
      )}
    </>
  );
}

/** Dimension, metric, scope, and goal, from the reporting dimensions' catalog. */
// @spec DMAIC-CAT-002, DMAIC-CAT-003, DMAIC-CAT-006
export function MetricFields({ form, tenantId }: { form: TicketForm; tenantId: TenantId }) {
  const catalog = useMetricCatalog();
  const { setValue, getValues, control } = form.methods;
  const [area, metric] = useWatch({ control, name: ['area', 'metric'] });
  const unknown = area !== '' && metric !== '' && findMetric(catalog, area, metric) === undefined;
  const [choosing, setChoosing] = useState(false);
  const entry = catalog.find((candidate) => candidate.area === area);
  const change = { shouldDirty: true } as const;

  if (unknown && !choosing) {
    return (
      <>
        <p>{`Metric: ${area} / ${metric}`}</p>
        <button
          type="button"
          onClick={() => {
            setValue('area', '', change);
            setValue('metric', '', change);
            setValue('project', '', change);
            setChoosing(true);
          }}
        >
          Choose another metric
        </button>
        <RadioField form={form} name="goal" label="Goal" options={GOALS} />
      </>
    );
  }
  return (
    <>
      <SelectField
        form={form}
        name="area"
        label="Dimension"
        options={[
          { value: '', label: 'None' },
          ...catalog.map((item) => ({ value: item.area, label: item.title })),
        ]}
        onChange={() => {
          setValue('metric', '', change);
          setValue('project', '', change);
        }}
      />
      {entry !== undefined && (
        <SelectField
          form={form}
          name="metric"
          label="Metric"
          options={[
            { value: '', label: 'Choose a metric' },
            ...entry.metrics.map((item) => ({ value: item.id, label: item.label })),
          ]}
          onChange={(event) => {
            const chosen = entry.metrics.find((item) => item.id === event.target.value);
            if (chosen !== undefined && getValues('goal') === '') {
              setValue('goal', defaultGoal(chosen.betterDirection) ?? '', change);
            }
          }}
        />
      )}
      {entry !== undefined && metric !== '' && (
        <ScopeField
          form={form}
          tenantId={tenantId}
          area={entry.area}
          path={entry.sourceItems.path}
          all={entry.sourceItems.all}
        />
      )}
      <RadioField form={form} name="goal" label="Goal" options={GOALS} />
    </>
  );
}
