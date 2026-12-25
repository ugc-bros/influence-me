import { useId } from "react";
import { AreaField, TextField } from "@/components/Fields";
import { options, type Draft, type Errors, type steps } from "@/lib/brand-onboarding";

type ChoicesProps = {
  label: string;
  options: [string, string][];
  chosen: string[];
  /** Without it, choosing one option replaces the other. */
  multiple?: boolean;
  /** When the title of the step already asks the same. */
  hideLabel?: boolean;
  error?: string;
  onChange: (chosen: string[]) => void;
};

function Choices(props: ChoicesProps) {
  const { label, options, chosen, multiple, hideLabel, error, onChange } = props;
  const id = useId();
  return (
    <fieldset
      className="min-w-0"
      data-invalid={error ? true : undefined}
      aria-describedby={error && `${id}-note`}
    >
      <legend className={hideLabel ? "sr-only" : "mb-2 text-sm font-medium"}>{label}</legend>
      <div className={multiple ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "space-y-2"}>
        {options.map(([key, name]) => (
          <label
            key={key}
            className="card flex min-h-12 cursor-pointer items-center gap-3 px-4 py-3 font-medium hover:border-ink-faint has-checked:border-action has-checked:bg-action-tint"
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={id}
              checked={chosen.includes(key)}
              onChange={({ target }) => {
                if (!multiple) return onChange([key]);
                onChange(target.checked ? [...chosen, key] : chosen.filter((item) => item !== key));
              }}
              className="size-4 shrink-0 accent-action"
            />
            {name}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-note`} role="alert" className="mt-2 text-[13px] text-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

type Props = {
  step: (typeof steps)[number];
  draft: Draft;
  errors: Errors;
  update: (changes: Partial<Draft>) => void;
};

/** The questions of one step. */
export function StepFields({ step: { key, title }, draft, errors, update }: Props) {
  const field = (name: Exclude<keyof Draft, "target_age_ranges">) => ({
    value: draft[name],
    error: errors[name],
    onValue: (value: string) => update({ [name]: value }),
  });

  if (key === "goal" || key === "experience") {
    return (
      <Choices
        label={title}
        hideLabel
        options={options[key]}
        chosen={[draft[key]]}
        error={errors[key]}
        onChange={([value]) => update({ [key]: value })}
      />
    );
  }
  if (key === "target") {
    return (
      <>
        <Choices
          label="Their ages"
          multiple
          options={options.target_age_ranges}
          chosen={draft.target_age_ranges}
          error={errors.target_age_ranges}
          onChange={(target_age_ranges) => update({ target_age_ranges })}
        />
        <AreaField
          label="Describe your customers"
          max={300}
          placeholder="Students who want healthy snacks between classes."
          {...field("target_description")}
        />
      </>
    );
  }
  const website = (
    <TextField
      label="Website"
      optional
      type="url"
      autoComplete="url"
      placeholder="https://yourbrand.com"
      {...field("website_url")}
    />
  );
  if (key === "website") return website;
  return (
    <>
      <TextField label="Brand name" autoComplete="organization" {...field("name")} />
      {website}
      <TextField label="Category" optional placeholder="Food and drinks" {...field("category")} />
      <AreaField
        label="Description"
        optional
        max={500}
        placeholder="What you sell and what makes it different."
        {...field("description")}
      />
    </>
  );
}
