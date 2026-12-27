"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AreaField, SelectField, TextField } from "@/components/Fields";
import { callApi } from "@/lib/api-client";
import {
  bodyOf,
  countryOptions,
  currencyOf,
  emptyForm,
  errorsOf,
  formOf,
  refusalOf,
  type Brand,
  type BrandForm,
  type FormErrors,
} from "@/lib/brand-form";
import { rememberedReferral, rememberReferral } from "./referral";

type Props = {
  /** Missing while it is being created. */
  brand?: Brand;
  referral: string;
  onEdit: (unsaved: boolean) => void;
  onSaved: (brand: Brand) => void;
};

export function BrandEditor({ brand, referral, onEdit, onSaved }: Props) {
  const [form, setForm] = useState(() =>
    brand ? formOf(brand) : emptyForm(referral || rememberedReferral()),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  const isNew = !brand;

  useEffect(() => {
    element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  const field = (name: keyof BrandForm) => ({
    value: form[name],
    error: errors[name],
    onValue: (value: string) => {
      setForm({ ...form, [name]: value });
      setErrors({ ...errors, [name]: undefined, form: undefined });
      onEdit(true);
    },
  });

  function refuse(found: FormErrors) {
    setErrors(found);
    setAttempts(attempts + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = errorsOf(form, isNew);
    if (Object.keys(invalid).length) return refuse(invalid);

    setBusy(true);
    const path = isNew ? "/api/v1/brands" : `/api/v1/brands/${brand.id}`;
    const result = await callApi<Omit<Brand, "role">>(
      path,
      bodyOf(form, isNew),
      isNew ? "POST" : "PATCH",
    ).catch(() => ({ data: undefined, code: "internal" }));
    setBusy(false);
    if (!result.data) return refuse(refusalOf(result.code));

    if (isNew) rememberReferral("");
    const saved = { ...result.data, role: "owner" };
    setErrors({});
    setForm(formOf(saved));
    onSaved(saved);
  }

  return (
    <form ref={element} onSubmit={submit} noValidate className="mt-8">
      <fieldset disabled={busy} className="min-w-0 space-y-6">
        <legend className="sr-only">Brand details</legend>
        <TextField label="Brand name" autoComplete="organization" {...field("name")} />
        {!isNew && (
          <>
            <TextField
              label="Website"
              optional
              type="url"
              autoComplete="url"
              placeholder="https://yourbrand.com"
              {...field("website_url")}
            />
            <TextField
              label="Category"
              optional
              placeholder="Food and drinks"
              {...field("category")}
            />
            <AreaField
              label="Description"
              optional
              max={500}
              placeholder="What you sell and what makes it different."
              {...field("description")}
            />
          </>
        )}
        <SelectField
          label="Country"
          empty="Choose a country"
          options={countryOptions}
          hint={form.country ? `We will charge you in ${currencyOf(form.country)}.` : undefined}
          {...field("country")}
        />
        {isNew && (
          <TextField
            label="Referral code"
            optional
            hint="If a creator invited you, write their code. You cannot add it later."
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            {...field("referral_code")}
          />
        )}
        {errors.form && (
          <p role="alert" className="rounded-md bg-error-bg px-3 py-2 text-sm text-error">
            {errors.form}
          </p>
        )}
        <button type="submit" className="btn btn-accent px-7">
          {busy ? "Saving..." : isNew ? "Create brand" : "Save changes"}
        </button>
      </fieldset>
    </form>
  );
}
