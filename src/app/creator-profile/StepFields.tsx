"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { limits } from "@/lib/creator-fields";
import { platforms, type Draft, type FieldsProps, type Key, type Platform } from "./profile";
import { languages, states, taxRegimes } from "./steps";

const inputClass = "w-full rounded-md border border-line bg-surface px-3 py-2.5 text-base sm:text-sm text-ink "
  + "placeholder:text-ink-faint aria-invalid:border-error";

type FieldProps = { label: string; error?: string; hint?: string; optional?: boolean };

function Field({ label, error, hint, optional, children }: FieldProps & {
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

function TextField({ label, error, hint, optional, value, onValue, ...input }: FieldProps
  & { value: string; onValue: (value: string) => void } & Omit<ComponentProps<"input">, "value">) {
  return (
    <Field {...{ label, error, hint, optional }}>
      {(props) => <input {...input} {...props} value={value} onChange={(event) => onValue(event.target.value)} />}
    </Field>
  );
}

/** Long text is never cut, so a paste loses nothing: the count turns into an error instead. */
function counter(value: string, max: number, error?: string) {
  const count = `${[...value].length} of ${max}`;
  return { error: [...value].length > max ? `${count}. Remove ${[...value].length - max}.` : error, hint: count };
}

function AreaField({ label, error, optional, value, onValue, max, ...input }: FieldProps
  & { value: string; onValue: (value: string) => void; max: number } & Omit<ComponentProps<"textarea">, "value">) {
  return (
    <Field {...{ label, optional }} {...counter(value, max, error)}>
      {(props) => <textarea rows={4} {...input} {...props} value={value} onChange={(event) => onValue(event.target.value)} />}
    </Field>
  );
}

function SelectField({ label, error, hint, optional, value, onValue, options, empty }: FieldProps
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

/** Options that turn on and off. */
function Chips({ label, options, chosen, onChange }: {
  label: string; options: [string, string][]; chosen: string[]; onChange: (chosen: string[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([key, name]) => {
        const on = chosen.includes(key);
        return (
          <button key={key} type="button" aria-pressed={on}
            onClick={() => onChange(on ? chosen.filter((item) => item !== key) : [...chosen, key])}
            className={`min-h-10 cursor-pointer rounded-full border px-3.5 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none ${
              on ? "border-action bg-action text-white" : "border-line bg-surface text-ink-body hover:border-ink-faint"}`}>
            {name}
          </button>
        );
      })}
    </div>
  );
}

function AccountFields({ draft, update, errors }: FieldsProps) {
  const { accounts } = draft;
  const set = (index: number, handle: string) =>
    update({ accounts: accounts.map((account, i) => (i === index ? { platform: account.platform, handle } : account)) });
  return (
    <div className="space-y-3">
      {accounts.map((account, index) => {
        const { name, base } = platforms[account.platform];
        const note = `account-${index}-note`;
        return (
          <div key={index} className="space-y-1.5">
            <div className={`flex items-center rounded-md border bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action ${
              errors[index] ? "border-error" : "border-line"}`}>
              <span className="pl-3 text-sm text-ink-muted" aria-hidden="true">{base}</span>
              <input value={account.handle} onChange={(event) => set(index, limits.handle(event.target.value))}
                aria-label={`Your ${name} handle`} aria-invalid={Boolean(errors[index])} aria-describedby={errors[index] && note}
                autoFocus={!account.handle} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="your_handle"
                className="min-w-0 flex-1 bg-transparent py-2.5 pr-2 text-base outline-none placeholder:text-ink-faint sm:text-sm" />
              <button type="button" aria-label={`Remove ${name}`} onClick={() => update({ accounts: accounts.filter((_, i) => i !== index) })}
                className="grid size-11 shrink-0 cursor-pointer place-items-center text-ink-muted hover:text-ink">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            {errors[index] && <p id={note} role="alert" className="text-[13px] text-error">{errors[index]}</p>}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(platforms) as Platform[]).map((platform) => (
          <button key={platform} type="button" onClick={() => update({ accounts: [...accounts, { platform, handle: "" }] })}
            className="btn btn-secondary min-h-10 px-3.5 py-2">
            <Plus className="size-4" aria-hidden="true" />{platforms[platform].name}
          </button>
        ))}
      </div>
    </div>
  );
}

function DetailsFields({ draft, update, errors }: FieldsProps) {
  const { details } = draft;
  const field = (name: keyof Draft["details"]) => ({
    error: errors[name], value: details[name], onValue: (value: string) => update({ details: { ...details, [name]: limits[name](value) } }),
  });
  return (
    <>
      <TextField label="Legal first name" autoComplete="given-name" {...field("legal_first_name")} />
      <TextField label="Last names" autoComplete="family-name" {...field("legal_last_name")} />
      <TextField label="Date of birth" type="date" autoComplete="bday" {...field("birth_date")} />
      <TextField label="Phone" type="tel" autoComplete="tel" optional hint="10 digits, or a + and the country code." {...field("phone")} />
      <TextField label="City" autoComplete="address-level2" optional {...field("city")} />
    </>
  );
}

function TaxFields({ draft, update, errors }: FieldsProps) {
  const { taxes } = draft;
  const field = (name: Exclude<keyof Draft["taxes"], "consent">) => ({
    error: errors[name], value: taxes[name], onValue: (value: string) => update({ taxes: { ...taxes, [name]: limits[name](value) } }),
  });
  const official = { autoCapitalize: "characters", spellCheck: false, autoComplete: "off" };
  return (
    <>
      <TextField label="RFC" placeholder="13 characters" {...official} {...field("rfc")} />
      <TextField label="CURP" optional placeholder="18 characters" {...official} {...field("curp")} />
      <TextField label="Name on your tax certificate" {...field("legal_name")} />
      <SelectField label="Tax regime" empty="Choose your regime" options={Object.entries(taxRegimes)
        .map(([key, name]): [string, string] => [key, `${key} · ${name}`]).sort((a, b) => Number(b[0] === "626") - Number(a[0] === "626"))}
        {...field("tax_regime")} />
      <TextField label="Postal code of your tax address" inputMode="numeric" autoComplete="off" {...field("zip_code")} />
      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-body">
          <input type="checkbox" checked={taxes.consent} aria-invalid={Boolean(errors.consent)} className="mt-0.5 size-4 accent-action"
            onChange={(event) => update({ taxes: { ...taxes, consent: event.target.checked } })} />
          I agree that Onset may use my tax details to withhold and report my taxes.
        </label>
        {errors.consent && <p role="alert" className="mt-1.5 text-[13px] text-error">{errors.consent}</p>}
      </div>
    </>
  );
}

/** The questions of one step. */
export function StepFields({ step, niches, draft, update, errors }: FieldsProps & { step: Key; niches: [string, string][] }) {
  const username = draft.username.trim().toLowerCase();
  return (
    <>
      {step === "profile" && <>
        <TextField label="Username" placeholder="ana_ugc" autoCapitalize="none" spellCheck={false} autoComplete="off"
          hint={username ? `Brands will see you as @${username}` : "Letters, numbers and underscores."} error={errors.username}
          value={draft.username} onValue={(value) => update({ username: limits.username(value) })} />
        <TextField label="Display name" placeholder="Ana G." autoComplete="name" error={errors.display_name}
          value={draft.display_name} onValue={(value) => update({ display_name: limits.display_name(value) })} />
      </>}
      {step === "about" && <>
        <TextField label="Tagline" placeholder="Skincare and makeup UGC" {...counter(draft.tagline, 90, errors.tagline)}
          value={draft.tagline} onValue={(tagline) => update({ tagline })} />
        <AreaField label="Bio" max={300} error={errors.bio} placeholder="How you film, brands you have worked with and the stories you like to tell."
          value={draft.bio} onValue={(bio) => update({ bio })} />
        <SelectField label="State" empty="Choose your state" options={Object.entries(states)} error={errors.state}
          value={draft.state} onValue={(state) => update({ state })} />
        <div className="space-y-2">
          <p className="text-sm font-medium">Languages you film in</p>
          <Chips label="Languages" options={Object.entries(languages)} chosen={draft.languages} onChange={(chosen) => update({ languages: chosen })} />
          {errors.languages && <p role="alert" className="text-[13px] text-error">{errors.languages}</p>}
        </div>
      </>}
      {step === "niches" && <Chips label="Niches" options={niches} chosen={draft.niches} onChange={(chosen) => update({ niches: chosen })} />}
      {step === "accounts" && <AccountFields {...{ draft, update, errors }} />}
      {step === "details" && <DetailsFields {...{ draft, update, errors }} />}
      {step === "taxes" && <TaxFields {...{ draft, update, errors }} />}
      {errors.list && <p role="alert" className="text-sm text-error">{errors.list}</p>}
    </>
  );
}
