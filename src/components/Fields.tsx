import { useId, type ComponentProps, type ReactNode } from "react";

const inputClass = "w-full rounded-md border border-line bg-surface px-3 py-2.5 text-base sm:text-sm text-ink "
  + "placeholder:text-ink-faint aria-invalid:border-error";

export type FieldProps = { label: string; error?: string; hint?: string; optional?: boolean };

export function Field({ label, error, hint, optional, children }: FieldProps & {
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; className: string }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}{optional && <span className="font-normal text-ink-muted"> · optional</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note && `${id}-note`, className: inputClass })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined}
        className={`text-[13px] ${error ? "text-error" : "text-ink-muted"}`}>{note}</p>}
    </div>
  );
}

export function TextField({ label, error, hint, optional, value, onValue, ...input }: FieldProps
  & { value: string; onValue: (value: string) => void } & Omit<ComponentProps<"input">, "value">) {
  return (
    <Field {...{ label, error, hint, optional }}>
      {(props) => <input {...input} {...props} value={value} onChange={(event) => onValue(event.target.value)} />}
    </Field>
  );
}

export function SelectField({ label, error, hint, optional, value, onValue, options, empty }: FieldProps
  & { value: string; onValue: (value: string) => void; options: [string, string][]; empty: string }) {
  return (
    <Field {...{ label, error, hint, optional }}>
      {(props) => (
        <select {...props} value={value} onChange={(event) => onValue(event.target.value)}>
          <option value="">{empty}</option>
          {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      )}
    </Field>
  );
}

/** Long text is never cut, so a paste loses nothing: the count turns into an error instead. */
export function counter(value: string, max: number, error?: string) {
  const count = `${[...value].length} of ${max}`;
  return { error: [...value].length > max ? `${count}. Remove ${[...value].length - max}.` : error, hint: count };
}

export function AreaField({ label, error, optional, value, onValue, max, ...input }: FieldProps
  & { value: string; onValue: (value: string) => void; max: number } & Omit<ComponentProps<"textarea">, "value">) {
  return (
    <Field {...{ label, optional }} {...counter(value, max, error)}>
      {(props) => <textarea rows={4} {...input} {...props} value={value} onChange={(event) => onValue(event.target.value)} />}
    </Field>
  );
}
