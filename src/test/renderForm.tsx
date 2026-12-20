import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { z } from 'zod';
import { ApiError, type ApiErrorDetails, type ApiErrorKind } from '../platform/api/apiError';
import { saveFailureOf } from '../platform/api/saveFailure';
import type { TenantId } from '../shared/domain/tenantId';
import {
  ChoiceField,
  Form,
  FormsProvider,
  SaveBar,
  TextField,
  createUnsavedChanges,
  limitedText,
  useConfirmedForm,
  type ConfirmedFormOptions,
  type UnsavedChanges,
} from '../shared/forms';
import { AreaContextProvider } from '../shared/ui/areaContext';
import { memoryStorage } from './memoryStorage';

export interface TeamSettings {
  name: string;
  description: string;
  repos: string[];
  token: string;
  note: string;
}

export const FORM_KEY = 'team-settings';

export const BLANK: TeamSettings = { name: '', description: '', repos: [], token: '', note: '' };

export const teamSettingsSchema = z.object({
  name: limitedText(40, { required: 'Enter a name' }),
  description: limitedText(10),
  repos: z.array(z.string()).max(2),
  token: z.string(),
  note: z.string(),
});

/** An `ApiError`, for tests outside `platform` that cannot import it. */
export function apiError(kind: ApiErrorKind, details: ApiErrorDetails = {}): ApiError {
  return new ApiError(kind, details);
}

type Options = Partial<ConfirmedFormOptions<TeamSettings, TeamSettings>>;

/** A sample form using every Forms component; mount it inside a `FormsProvider`. */
export function TeamSettingsForm({ options = {} }: { readonly options?: Options }) {
  const form = useConfirmedForm<TeamSettings, TeamSettings>({
    formKey: FORM_KEY,
    schema: teamSettingsSchema,
    initialValues: BLANK,
    submit: (values) => Promise.resolve(values),
    toValues: (saved) => saved,
    sensitiveFields: ['note'],
    ...options,
  });
  return (
    <Form form={form}>
      <TextField form={form} name="name" label="Name" description="Shown to your team" />
      <TextField form={form} name="description" label="Description" multiline limit={10} />
      <ChoiceField
        form={form}
        name="repos"
        label="Repositories"
        options={[
          { value: 'api', label: 'api' },
          { value: 'web', label: 'web' },
          { value: 'worker', label: 'worker' },
        ]}
        limit={2}
        limitReason="You can select up to 2 repositories"
      />
      <TextField form={form} name="token" label="Token" type="password" />
      <TextField form={form} name="note" label="Private note" />
      <SaveBar form={form} />
    </Form>
  );
}

export interface FormScenario {
  readonly options?: Options;
  readonly draftOwner?: string | null;
  readonly tenantId?: TenantId | null;
  readonly storage?: Storage;
  readonly unsavedChanges?: UnsavedChanges;
  /** Wraps the form, for a test that needs a provider around it. */
  readonly wrap?: (form: ReactNode) => ReactNode;
}

/** Renders the sample form with Forms' environment as the shell provides it. */
export function renderForm(scenario: FormScenario = {}) {
  const storage = scenario.storage ?? memoryStorage();
  const unsavedChanges = scenario.unsavedChanges ?? createUnsavedChanges();
  const submit = vi.fn(
    scenario.options?.submit ?? ((values: TeamSettings) => Promise.resolve(values)),
  );
  const wrap = scenario.wrap ?? ((form: ReactNode) => form);
  const view = render(
    wrap(
      <FormsProvider
        value={{
          failureOf: saveFailureOf,
          draftOwner: scenario.draftOwner === undefined ? 'user-1' : scenario.draftOwner,
          storage,
          unsavedChanges,
        }}
      >
        <AreaContextProvider
          value={{
            tenantId: scenario.tenantId ?? null,
            today: '2026-08-22',
            tenantName: null,
            range: null,
            signedInEmail: null,
            may: () => false,
          }}
        >
          <TeamSettingsForm options={{ ...scenario.options, submit }} />
        </AreaContextProvider>
      </FormsProvider>,
    ),
  );
  return { ...view, user: userEvent.setup(), storage, unsavedChanges, submit };
}
