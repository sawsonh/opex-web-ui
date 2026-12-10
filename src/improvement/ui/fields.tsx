import type { ChangeEvent } from 'react';
import type { FieldPath, FieldValues } from 'react-hook-form';
import type { ConfirmedForm } from '../../shared/forms';

function errorOf<Values extends FieldValues>(
  form: ConfirmedForm<Values>,
  name: FieldPath<Values>,
): string | undefined {
  const message = form.methods.getFieldState(name, form.methods.formState).error?.message;
  return typeof message === 'string' ? message : undefined;
}

interface FieldProps<Values extends FieldValues> {
  readonly form: ConfirmedForm<Values>;
  readonly name: FieldPath<Values>;
  readonly label: string;
}

/** A labelled select whose error describes it. */
export function SelectField<Values extends FieldValues>({
  form,
  name,
  label,
  options,
  onChange,
}: FieldProps<Values> & {
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  const id = form.fieldId(name);
  const error = errorOf(form, name);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : `${id}-error`}
        {...form.methods.register(name, onChange === undefined ? {} : { onChange })}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error !== undefined && <p id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/** A labelled date input whose error describes it. */
export function DateField<Values extends FieldValues>({ form, name, label }: FieldProps<Values>) {
  const id = form.fieldId(name);
  const error = errorOf(form, name);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="date"
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : `${id}-error`}
        {...form.methods.register(name)}
      />
      {error !== undefined && <p id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/** A labelled group of radios whose error describes it. */
export function RadioField<Values extends FieldValues>({
  form,
  name,
  label,
  options,
}: FieldProps<Values> & {
  readonly options: readonly { readonly value: string; readonly label: string }[];
}) {
  const id = form.fieldId(name);
  const error = errorOf(form, name);
  return (
    <div
      role="radiogroup"
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-label`}
      aria-invalid={error === undefined ? undefined : true}
      aria-describedby={error === undefined ? undefined : `${id}-error`}
    >
      <p id={`${id}-label`}>{label}</p>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" value={option.value} {...form.methods.register(name)} />{' '}
          {option.label}
        </label>
      ))}
      {error !== undefined && <p id={`${id}-error`}>{error}</p>}
    </div>
  );
}
