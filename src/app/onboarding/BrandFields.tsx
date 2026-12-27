"use client";

import { Megaphone, RefreshCw, Sparkles, Target, TrendingUp, Video, type LucideIcon } from "lucide-react";
import { currencyOf, type BrandForm, type FormErrors } from "@/lib/brand-form";
import { options, type Draft, type Errors, type Key } from "@/lib/brand-onboarding";
import type { Text } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { Chips, CountryField, Field, Problem, TextField } from "./CreatorFields";
import { OptionCards } from "./OptionCards";
import styles from "./CreatorOnboarding.module.css";

const blue = { iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)", iconColor: "#2948e8" };
const green = { iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)", iconColor: "#0f766e" };
const violet = { iconBg: "linear-gradient(135deg, #f3efff 0%, #e7dfff 100%)", iconColor: "#5b3df5" };
const orange = { iconBg: "linear-gradient(135deg, #fff5eb 0%, #ffe8cf 100%)", iconColor: "#c2570b" };

const looks: Record<string, { icon: LucideIcon; sub: Text; iconBg: string; iconColor: string }> = {
  paid_ads: { icon: Target, sub: ["Videos made to run as ads.", "Videos pensados para pauta."], ...blue },
  own_channels: { icon: TrendingUp, sub: ["Your brand publishes them.", "Los publica tu marca."], ...green },
  creator_posts: { icon: Megaphone, sub: ["Each creator publishes to their own audience.", "Cada creador publica para su propia audiencia."], ...violet },
  not_sure: { icon: Sparkles, sub: ["You can decide later.", "Puedes decidirlo después."], ...orange },
  none: { icon: Sparkles, sub: ["This would be your first time.", "Esta sería tu primera vez."], ...blue },
  some: { icon: Video, sub: ["You have already tried it.", "Ya lo has probado."], ...green },
  regular: { icon: RefreshCw, sub: ["It is part of how you work.", "Es parte de cómo trabajan."], ...violet },
};

/** What it takes to create the brand. The rest of its data comes later. */
export function NewBrandFields({ form, update, errors }: { form: BrandForm; update: (changes: Partial<BrandForm>) => void; errors: FormErrors }) {
  const es = useLocale()[0] === "es";
  const currency = currencyOf(form.country);
  return (
    <>
      <div className={styles.fieldGrid}>
        <TextField required label={es ? "Nombre de tu marca" : "Brand name"} hint={es ? "Como la verán los creadores." : "How creators see it."}
          autoComplete="organization" error={errors.name} value={form.name} onValue={(name) => update({ name })} />
        <CountryField error={errors.country} value={form.country} onValue={(country) => update({ country })}
          hint={!form.country ? (es ? "Define tu moneda." : "It sets your currency.") : es ? `Te cobraremos en ${currency}.` : `We will charge you in ${currency}.`} />
      </div>
      <TextField label={es ? "Código de referido (opcional)" : "Referral code (optional)"} autoCapitalize="characters" autoComplete="off" spellCheck={false}
        hint={es ? "Si te invitó un creador, escribe su código. No podrás agregarlo después." : "If a creator invited you, write their code. You cannot add it later."}
        error={errors.referral_code} value={form.referral_code} onValue={(referral_code) => update({ referral_code })} />
    </>
  );
}

type Props = { step: Key; draft: Draft; errors: Errors; update: (changes: Partial<Draft>) => void; onPick: (changes: Partial<Draft>) => void };

/** The questions of one step. */
export function BrandFields({ step, draft, errors, update, onPick }: Props) {
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const count = (value: string, max: number) => `${[...value].length} ${es ? "de" : "of"} ${max}`;

  if (step === "goal" || step === "experience") {
    return (
      <>
        <OptionCards chosen={draft[step]} onPick={(id) => onPick({ [step]: id })}
          options={options[step].map(([id, name]) => ({ ...looks[id], id, title: name[lang], sub: looks[id].sub[lang] }))} />
        <Problem of={errors[step]} />
      </>
    );
  }
  if (step === "target") {
    return (
      <>
        <div className={styles.field}>
          <p className="text-[0.94rem] font-semibold">{es ? "Sus edades" : "Their ages"} <span aria-hidden="true" className="text-error">*</span></p>
          <Chips label={es ? "Sus edades" : "Their ages"} options={options.target_age_ranges.map(([id, name]) => [id, name[lang]])}
            chosen={draft.target_age_ranges} onChange={(target_age_ranges) => update({ target_age_ranges })} />
          <Problem of={errors.target_age_ranges} />
        </div>
        <Field required label={es ? "Describe a tus clientes" : "Describe your customers"} hint={count(draft.target_description, 300)} error={errors.target_description}>
          {(props) => (
            <textarea {...props} aria-required rows={4} className={`${styles.input} ${styles.area}`} value={draft.target_description}
              onChange={(event) => update({ target_description: event.target.value })}
              placeholder={es ? "Estudiantes que quieren botanas saludables entre clases." : "Students who want healthy snacks between classes."} />
          )}
        </Field>
      </>
    );
  }
  const website = (
    <TextField label={es ? "Sitio web" : "Website"} type="url" autoComplete="url" placeholder={es ? "tumarca.com" : "yourbrand.com"}
      error={errors.website_url} value={draft.website_url} onValue={(website_url) => update({ website_url })} />
  );
  if (step === "website") return website;
  return (
    <>
      <div className={styles.fieldGrid}>
        <TextField required label={es ? "Nombre de tu marca" : "Brand name"} autoComplete="organization"
          error={errors.name} value={draft.name} onValue={(name) => update({ name })} />
        {website}
      </div>
      <TextField label={es ? "Categoría" : "Category"} placeholder={es ? "Alimentos y bebidas" : "Food and drinks"}
        error={errors.category} value={draft.category} onValue={(category) => update({ category })} />
      <Field label={es ? "Descripción" : "Description"} hint={count(draft.description, 500)} error={errors.description}>
        {(props) => (
          <textarea {...props} rows={4} className={`${styles.input} ${styles.area}`} value={draft.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder={es ? "Qué vendes y qué lo hace diferente." : "What you sell and what makes it different."} />
        )}
      </Field>
    </>
  );
}
