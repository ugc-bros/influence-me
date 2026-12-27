"use client";

import { useEffect, useId, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import { ComboboxSelect } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { callApi } from "@/lib/api-client";
import { countries } from "@/lib/brand-input";
import { limits } from "@/lib/creator-fields";
import { usernameRules } from "@/lib/creator-input";
import { platforms, type Draft, type Errors, type Key, type Platform } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { findCountry } from "@/lib/locations";
import { languages, states, taxRegimes } from "./creator-options";
import styles from "./CreatorOnboarding.module.css";

type Props = { draft: Draft; update: (changes: Partial<Draft>) => void; errors: Errors };

const useSpanish = () => useLocale()[0] === "es";
const classes = (...names: (string | false)[]) => names.filter(Boolean).join(" ");

export function Problem({ id, of }: { id?: string; of?: [string, string] }) {
  const es = useSpanish();
  return of ? <p id={id} role="alert" className={styles.fieldError}>{of[es ? 1 : 0]}</p> : null;
}

type FieldProps = { label: string; hint?: string; required?: boolean; error?: [string, string] };

export function Field({ label, hint, required, error, children }: FieldProps & {
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <div className={styles.fieldHead}>
        <label htmlFor={id}>{label} {required && <span aria-hidden="true">*</span>}</label>
        {hint && <small id={`${id}-hint`}>{hint}</small>}
      </div>
      {children({
        id, "aria-invalid": Boolean(error),
        "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
      })}
      <Problem id={`${id}-error`} of={error} />
    </div>
  );
}

export function TextField({ label, hint, required, error, value, onValue, ...input }: FieldProps
  & { value: string; onValue: (value: string) => void } & Omit<ComponentProps<"input">, "value">) {
  return (
    <Field {...{ label, hint, required, error }}>
      {(props) => <input {...input} {...props} aria-required={required} className={styles.input} value={value} onChange={(event) => onValue(event.target.value)} />}
    </Field>
  );
}

function SelectField({ label, hint, required, error, value, onValue, options, empty }: FieldProps
  & { value: string; onValue: (value: string) => void; options: [string, string][]; empty: string }) {
  return (
    <Field {...{ label, hint, required, error }}>
      {(props) => (
        <select {...props} aria-required={required} className={styles.input} value={value} onChange={(event) => onValue(event.target.value)}>
          <option value="">{empty}</option>
          {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Chips({ label, options, chosen, onChange, max = Infinity }: {
  label: string; options: [string, string][]; chosen: string[]; onChange: (chosen: string[]) => void; max?: number;
}) {
  return (
    <div role="group" aria-label={label} className={styles.chipWrap}>
      {options.map(([key, name]) => {
        const on = chosen.includes(key);
        return (
          <button key={key} type="button" aria-pressed={on} disabled={!on && chosen.length >= max}
            onClick={() => onChange(on ? chosen.filter((item) => item !== key) : [...chosen, key])}
            className={classes(styles.chip, on && styles.chipActive, "disabled:cursor-default disabled:opacity-50")}>
            {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}<span>{name}</span>
          </button>
        );
      })}
    </div>
  );
}

type Checked = { username: string; available: boolean; suggestions: string[] };

function UsernameField({ draft, update, errors }: Props) {
  const es = useSpanish();
  const [checked, setChecked] = useState<Checked | null>(null);
  const username = usernameRules.safeParse(draft).data?.username;

  useEffect(() => {
    if (!username) return;
    let current = true;
    const timer = window.setTimeout(() => {
      // Without an answer there is no badge: saving the step says whether it is taken.
      callApi<Checked>(`/api/v1/usernames/${username}`).then(({ data }) => { if (current && data) setChecked(data); }, () => {});
    }, 300);
    return () => { current = false; window.clearTimeout(timer); };
  }, [username]);

  const found = checked?.username === username ? checked : null;
  const taken = found?.available === false;
  return (
    <Field required label={es ? "Usuario público" : "Public handle"} error={errors.username}
      hint={es ? "Letras sin acento, números y guion bajo." : "Letters, numbers and underscores."}>
      {(props) => <>
        <div className={classes(styles.prefixInput, (taken || props["aria-invalid"]) && styles.prefixInputError)}>
          <span className={styles.inputPrefix} aria-hidden="true">onset.so/</span>
          <input {...props} aria-required placeholder="daniela_studio" autoCapitalize="none" spellCheck={false} autoComplete="off"
            value={draft.username} onChange={(event) => update({ username: limits.username(event.target.value) })} />
          <span role="status">
            {found && (taken
              ? <span className={styles.takenBadge}><X size={12} strokeWidth={3} aria-hidden="true" />{es ? "Ocupado" : "Taken"}</span>
              : <span className={styles.availBadge}><Check size={12} strokeWidth={3} aria-hidden="true" />{es ? "Disponible" : "Available"}</span>)}
          </span>
        </div>
        {taken && found.suggestions.length > 0 && (
          <div className={styles.suggestionRow}>
            <span>{es ? "Prueba disponibles:" : "Try available:"}</span>
            {found.suggestions.map((idea) => (
              <button key={idea} type="button" onClick={() => update({ username: idea })} className={styles.suggestionChip}>{idea}</button>
            ))}
          </div>
        )}
      </>}
    </Field>
  );
}

const flag = (code: string) => String.fromCodePoint(...[...code].map((letter) => letter.charCodeAt(0) + 127397));

export function CountryField({ value, onValue, ...field }: { hint?: string; error?: [string, string]; value: string; onValue: (country: string) => void }) {
  const es = useSpanish();
  const options = useMemo(() => {
    const names = [new Intl.DisplayNames(["en"], { type: "region" }), new Intl.DisplayNames(["es"], { type: "region" })];
    return countries.map((code) => {
      const [english, spanish] = names.map((list) => list.of(code) ?? code);
      return { value: code, label: es ? spanish : english, prefix: flag(code), meta: code, keywords: `${english} ${spanish}` };
    }).sort((a, b) => a.label.localeCompare(b.label, es ? "es" : "en"));
  }, [es]);
  return (
    <Field required label={es ? "País" : "Country"} {...field}>
      {({ id }) => (
        <ComboboxSelect id={id} value={value} options={options} ariaLabel={es ? "País" : "Country"} onChange={onValue}
          placeholder={es ? "Selecciona tu país" : "Select your country"} searchPlaceholder={es ? "Buscar país..." : "Search country..."}
          emptyLabel={es ? "Sin coincidencias" : "No countries found"} />
      )}
    </Field>
  );
}

/** Name, username, country and state. */
export function IdentityFields({ onCountry, ...props }: Props & { onCountry?: (code: string) => void }) {
  const { draft, update, errors } = props;
  const es = useSpanish();
  return (
    <>
      <div className={styles.fieldGrid}>
        <TextField required label={es ? "Nombre visible" : "Display name"} hint={es ? "Como te verán las marcas." : "How brands see you."}
          placeholder={es ? "ej. Daniela Rivera" : "e.g. Daniela Rivera"} autoComplete="name" error={errors.display_name}
          value={draft.display_name} onValue={(value) => update({ display_name: limits.display_name(value) })} />
        <UsernameField {...props} />
      </div>
      <div className={styles.fieldGrid}>
        <CountryField hint={es ? "Para envíos y campañas locales." : "Matches local shipping & campaigns."} error={errors.country}
          value={draft.country} onValue={(country) => { update({ country, state: "" }); onCountry?.(country); }} />
        {draft.country === "MX" && (
          <Field required label={es ? "Estado" : "State"} hint={es ? "Sale en tu perfil. Tu ciudad no." : "It shows on your profile. Your city does not."} error={errors.state}>
            {({ id }) => (
              <ComboboxSelect id={id} value={draft.state} options={Object.entries(states).map(([value, label]) => ({ value, label }))}
                onChange={(state) => update({ state })} ariaLabel={es ? "Estado" : "State"} placeholder={es ? "Selecciona tu estado" : "Select your state"}
                searchPlaceholder={es ? "Buscar estado..." : "Search state..."} emptyLabel={es ? "Sin coincidencias" : "No states found"} />
            )}
          </Field>
        )}
      </div>
    </>
  );
}

function ProfileFields({ niches, onCountry, ...props }: Props & { niches: [string, string][]; onCountry: (code: string) => void }) {
  const { draft, update, errors } = props;
  const es = useSpanish();
  return (
    <>
      <IdentityFields {...props} onCountry={onCountry} />
      <div className={styles.field}>
        <div className={styles.fieldHeadRow}>
          <div className={styles.fieldHead}>
            <p className="text-[0.94rem] font-semibold">{es ? "Tus nichos de contenido" : "Content niches"} <span aria-hidden="true" className="text-error">*</span></p>
            <small>{es ? "Elige hasta 3 temas en los que grabas mejor." : "Pick up to 3 topics you create for best."}</small>
          </div>
          <span className={styles.countTag}>{draft.niches.length}/3</span>
        </div>
        <Chips label={es ? "Nichos" : "Niches"} options={niches} max={3} chosen={draft.niches} onChange={(chosen) => update({ niches: chosen })} />
        <Problem of={errors.niches} />
      </div>
    </>
  );
}

export function AboutFields({ draft, update, errors }: Props) {
  const es = useSpanish();
  const count = (value: string, max: number) => `${[...value].length} ${es ? "de" : "of"} ${max}`;
  return (
    <>
      <TextField label={es ? "Frase" : "Tagline"} hint={count(draft.tagline, 90)} error={errors.tagline}
        placeholder={es ? "UGC de skincare y maquillaje" : "Skincare and makeup UGC"} value={draft.tagline} onValue={(tagline) => update({ tagline })} />
      <Field label="Bio" hint={count(draft.bio, 300)} error={errors.bio}>
        {(props) => (
          <textarea {...props} rows={4} className={classes(styles.input, styles.area)} value={draft.bio} onChange={(event) => update({ bio: event.target.value })}
            placeholder={es ? "Cómo grabas, con qué marcas has trabajado y qué historias te gusta contar."
              : "How you film, brands you have worked with and the stories you like to tell."} />
        )}
      </Field>
      <div className={styles.field}>
        <p className="text-[0.94rem] font-semibold">{es ? "Idiomas en los que grabas" : "Languages you film in"}</p>
        <Chips label={es ? "Idiomas" : "Languages"} options={Object.entries(languages).map(([key, name]) => [key, name[es ? 1 : 0]])}
          chosen={draft.languages} onChange={(chosen) => update({ languages: chosen })} />
        <Problem of={errors.languages} />
      </div>
    </>
  );
}

const channels: Record<Platform, { text: [string, string]; tint: string }> = {
  tiktok: { text: ["Short videos", "Videos cortos"], tint: "#f2f5ff" },
  instagram: { text: ["Reels & Stories", "Reels e Historias"], tint: "#fff3f7" },
  youtube: { text: ["Shorts & videos", "Shorts y videos"], tint: "#fff3f3" },
  facebook: { text: ["Reels & posts", "Reels y publicaciones"], tint: "#eff5ff" },
};

function ChannelFields({ draft, update, errors }: Props) {
  const es = useSpanish();
  const { accounts } = draft;
  const add = (platform: Platform) => update({ accounts: [...accounts, { platform, handle: "" }] });
  return (
    <div className={styles.channelGrid}>
      {(Object.keys(platforms) as Platform[]).map((platform) => {
        const { name, base } = platforms[platform];
        const mine = accounts.flatMap((account, index) => (account.platform === platform ? [{ ...account, index }] : []));
        const on = mine.length > 0;
        return (
          <div key={platform} className={classes(styles.channelCard, styles.channelEdit, on && styles.channelCardOn)}>
            <div className="flex items-center justify-between gap-3">
              <div className={styles.channelLeft}>
                <span className={styles.channelIconBox} style={{ background: channels[platform].tint }}><PlatformMark platform={platform} size={28} /></span>
                <div className={styles.channelMeta}><strong>{name}</strong><span>{channels[platform].text[es ? 1 : 0]}</span></div>
              </div>
              <button type="button" role="switch" aria-checked={on} aria-label={name} className={styles.switchBtn}
                onClick={() => (on ? update({ accounts: accounts.filter((account) => account.platform !== platform) }) : add(platform))}>
                <span className={classes(styles.switchTrack, on && styles.switchTrackOn)}><span className={styles.switchThumb} /></span>
              </button>
            </div>
            {mine.map(({ handle, index }) => (
              <div key={index} className="grid gap-1.5">
                <div className={classes(styles.prefixInput, Boolean(errors[index]) && styles.prefixInputError)}>
                  <span className={styles.inputPrefix} aria-hidden="true">@</span>
                  <input value={handle} aria-label={es ? `Tu usuario de ${name}` : `Your ${name} handle`} placeholder={base + (es ? "tu_usuario" : "your_handle")}
                    aria-invalid={Boolean(errors[index])} aria-describedby={errors[index] && `account-${index}-error`}
                    autoFocus={!handle} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    onChange={(event) => update({ accounts: accounts.map((account, i) =>
                      (i === index ? { platform, handle: limits.handle(event.target.value, platform) } : account)) })} />
                  {mine.length > 1 && (
                    <button type="button" aria-label={es ? `Quitar ${handle || name}` : `Remove ${handle || name}`} className="px-3 text-ink-muted"
                      onClick={() => update({ accounts: accounts.filter((_, i) => i !== index) })}><X size={15} aria-hidden="true" /></button>
                  )}
                </div>
                <Problem id={`account-${index}-error`} of={errors[index]} />
              </div>
            ))}
            {on && (
              <button type="button" onClick={() => add(platform)} className={classes(styles.subtleTextBtn, "inline-flex items-center gap-1 justify-self-start")}>
                <Plus size={14} aria-hidden="true" />{es ? "Agregar otra cuenta" : "Add another account"}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DetailsFields({ draft, update, errors }: Props) {
  const es = useSpanish();
  const { details } = draft;
  const set = (name: keyof Draft["details"], value: string) => update({ details: { ...details, [name]: limits[name](value) } });
  const field = (name: keyof Draft["details"]) => ({ error: errors[name], value: details[name], onValue: (value: string) => set(name, value) });
  const cities = (findCountry(draft.country)?.cities ?? []).map((city) => ({ value: city, label: city }));
  return (
    <>
      <div className={styles.fieldGrid}>
        <TextField required label={es ? "Nombre legal" : "Legal first name"} autoComplete="given-name" {...field("legal_first_name")} />
        <TextField required label={es ? "Apellidos" : "Last names"} autoComplete="family-name" {...field("legal_last_name")} />
      </div>
      <div className={styles.fieldGrid}>
        <TextField required type="date" label={es ? "Fecha de nacimiento" : "Date of birth"} autoComplete="bday"
          hint={es ? "Necesitas tener 18 años." : "You need to be 18."} {...field("birth_date")} />
        <TextField type="tel" label={es ? "Teléfono (opcional)" : "Phone (optional)"} autoComplete="tel"
          hint={es ? "10 dígitos, o + y la clave de tu país." : "10 digits, or a + and the country code."} {...field("phone")} />
      </div>
      <Field label={es ? "Ciudad (opcional)" : "City (optional)"} error={errors.city} hint={es ? "Elige de la lista o escribe la tuya." : "Pick from the list or type yours."}>
        {({ id }) => (
          <ComboboxSelect id={id} value={details.city} options={cities} onChange={(city) => set("city", city)} allowCustom
            customActionPrefix={es ? "Usar" : "Use"} ariaLabel={es ? "Ciudad" : "City"} placeholder={es ? "Selecciona tu ciudad" : "Select your city"}
            searchPlaceholder={es ? "Buscar o escribir ciudad..." : "Search or type city..."} emptyLabel={es ? "Escribe el nombre de tu ciudad" : "Type your city name"} />
        )}
      </Field>
      {details.city && <button type="button" onClick={() => set("city", "")} className={classes(styles.subtleTextBtn, "justify-self-start")}>{es ? "Quitar ciudad" : "Clear city"}</button>}
    </>
  );
}

function TaxFields({ draft, update, errors }: Props) {
  const es = useSpanish();
  const { taxes } = draft;
  const field = (name: Exclude<keyof Draft["taxes"], "consent">) => ({
    error: errors[name], value: taxes[name], onValue: (value: string) => update({ taxes: { ...taxes, [name]: limits[name](value) } }),
  });
  const official = { autoCapitalize: "characters", spellCheck: false, autoComplete: "off" };
  const regimes = Object.entries(taxRegimes).map(([key, name]): [string, string] => [key, `${key} · ${name}`])
    .sort((a, b) => Number(b[0] === "626") - Number(a[0] === "626"));
  return (
    <>
      <div className={styles.fieldGrid}>
        <TextField required label="RFC" placeholder={es ? "13 caracteres" : "13 characters"} {...official} {...field("rfc")} />
        <TextField label={es ? "CURP (opcional)" : "CURP (optional)"} placeholder={es ? "18 caracteres" : "18 characters"} {...official} {...field("curp")} />
      </div>
      <TextField required label={es ? "Nombre en tu constancia fiscal" : "Name on your tax certificate"} {...field("legal_name")} />
      <div className={styles.fieldGrid}>
        <SelectField required label={es ? "Régimen fiscal" : "Tax regime"} empty={es ? "Elige tu régimen" : "Choose your regime"} options={regimes} {...field("tax_regime")} />
        <TextField required label={es ? "Código postal fiscal" : "Postal code of your tax address"} inputMode="numeric" autoComplete="off" {...field("zip_code")} />
      </div>
      <div>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-body">
          <input type="checkbox" checked={taxes.consent} aria-invalid={Boolean(errors.consent)} className="mt-0.5 size-4 accent-action"
            onChange={(event) => update({ taxes: { ...taxes, consent: event.target.checked } })} />
          {es ? "Acepto que Onset use mis datos fiscales para retener y declarar mis impuestos." : "I agree that Onset may use my tax details to withhold and report my taxes."}
        </label>
        <Problem of={errors.consent} />
      </div>
    </>
  );
}

/** The questions of the steps that are forms. */
export function CreatorFields({ step, niches, onCountry, ...props }: Props & {
  step: Key; niches: [string, string][]; onCountry: (code: string) => void;
}) {
  if (step === "profile") return <ProfileFields {...props} niches={niches} onCountry={onCountry} />;
  if (step === "about") return <AboutFields {...props} />;
  if (step === "accounts") return <ChannelFields {...props} />;
  if (step === "details") return <DetailsFields {...props} />;
  return step === "taxes" ? <TaxFields {...props} /> : null;
}
