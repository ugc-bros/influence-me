"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AreaField, SelectField, TextField } from "@/components/Fields";
import { callApi } from "@/lib/api-client";
import {
  bodyOf,
  clearsTaxProfile,
  countryOptions,
  currencyOf,
  errorsOf,
  formOf,
  refusalOf,
  type Brand,
  type BrandForm,
  type FormErrors,
} from "@/lib/brand-form";

type Props = {
  brand: Brand;
  onEdit: (unsaved: boolean) => void;
  onSaved: (brand: Brand) => void;
};

export function BrandEditor({ brand, onEdit, onSaved }: Props) {
  const [form, setForm] = useState(() => formOf(brand));
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLFormElement>(null);

  useEffect(() => {
    element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [attempts]);

  const field = (name: keyof BrandForm) => ({
    value: form[name],
    error: errors[name]?.[0],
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

  const dropsTaxProfile = clearsTaxProfile(brand.country, form.country);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = errorsOf(form, false);
    if (Object.keys(invalid).length) return refuse(invalid);
    if (
      dropsTaxProfile &&
      !window.confirm(
        "Changing between Mexico and another country deletes your saved tax details, if you already added them. Continue?",
      )
    ) {
      return;
    }

    setBusy(true);
    const result = await callApi<Omit<Brand, "role">>(
      `/api/v1/brands/${brand.id}`,
      bodyOf(form, false),
      "PATCH",
    ).catch(() => ({ data: undefined, code: "internal" }));
    setBusy(false);
    if (!result.data) return refuse(refusalOf(result.code));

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
        <SelectField
          label="Country"
          empty="Choose a country"
          options={countryOptions}
          hint={form.country ? `We will charge you in ${currencyOf(form.country)}.` : undefined}
          {...field("country")}
        />
        {dropsTaxProfile && (
          <p role="status" className="rounded-md bg-pending-bg px-3 py-2 text-sm text-pending">
            Changing between Mexico and another country deletes your saved tax details, if you
            already added them.
          </p>
        )}
        {errors.form && (
          <p role="alert" className="rounded-md bg-error-bg px-3 py-2 text-sm text-error">
            {errors.form[0]}
          </p>
        )}
        <button type="submit" className="btn btn-accent px-7">
          {busy ? "Saving..." : "Save changes"}
        </button>
      </fieldset>
    </form>
  );
}
