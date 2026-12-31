"use client";

import { useState, useSyncExternalStore } from "react";
import { CreditCard, RotateCcw, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { resetBrandDemo, updateBrandDemo } from "@/lib/brand-demo";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import { dayDate, fmtDay, useBrandDemo, useToday } from "@/lib/use-brand-demo";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  saveWorkspaceProfile,
  subscribeWorkspaceProfile,
  type WorkspaceProfile,
} from "@/lib/workspace-preview";
import { BrandPlanCard } from "./BrandPlanCard";
import { BrandProfileCard, useBrands } from "./BrandProfileCard";
import { PageHeader } from "./bits";
import hub from "./hub.module.css";
import styles from "./settings.module.css";

const NOTIFY = [
  { id: "review", en: "A video is ready to review", es: "Un video está listo para revisar" },
  { id: "objection", en: "The window to object opens (Day 7)", es: "Se abre la ventana para objetar (Día 7)" },
  { id: "released", en: "A payment is released (Day 9)", es: "Se libera un pago (Día 9)" },
  { id: "weekly", en: "Weekly results summary", es: "Resumen semanal de resultados" },
] as const;

export function BrandSettings() {
  const [locale] = useLocale();
  const es = locale === "es";
  const profile = useSyncExternalStore(subscribeWorkspaceProfile, readWorkspaceProfile, () => DEFAULT_WORKSPACE_PROFILE);
  const account = useAccount();
  const demo = account.kind === "demo" || account.kind === "signed-out";
  const brands = useBrands(account);
  const name = demo ? profile.brandName : brands.brand?.name;

  return (
    <div className={hub.page}>
      <PageHeader title={es ? "Ajustes" : "Settings"} meta={name ? [name] : []} />
      <div className={styles.grid}>
        <div className={styles.column}>
          {/* Keyed by the saved values so the form refills after a reset. */}
          {demo
            ? <ProfileCard key={`${profile.brandName}|${profile.brandWebsite}|${profile.brandSummary}`} es={es} profile={profile} />
            : <BrandProfileCard {...brands} />}
          <TeamCard es={es} />
        </div>
        <div className={styles.column}>
          {demo ? <PlanCard es={es} /> : <BrandPlanCard {...brands} />}
          <NotifyCard es={es} />
          <section className={hub.card}>
            <div className={hub.cardHead}>
              <h2>{es ? "Demo" : "Demo"}</h2>
            </div>
            <p className={hub.muted} style={{ fontSize: "0.84rem" }}>
              {es
                ? "Regresa las revisiones, objeciones y briefs de ejemplo a su estado inicial."
                : "Puts the sample reviews, objections and briefs back to the start."}
            </p>
            <button
              type="button"
              className={hub.quietBtn}
              onClick={() => {
                resetBrandDemo();
                toast.success(es ? "Demo reiniciada" : "Demo reset");
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              {es ? "Reiniciar demo" : "Reset demo"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

function ProfileCard({ es, profile }: { es: boolean; profile: WorkspaceProfile }) {
  const [name, setName] = useState(profile.brandName);
  const [site, setSite] = useState(profile.brandWebsite);
  const [summary, setSummary] = useState(profile.brandSummary);
  const changed = name !== profile.brandName || site !== profile.brandWebsite || summary !== profile.brandSummary;

  return (
    <section className={hub.card} aria-label={es ? "Perfil de marca" : "Brand profile"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Perfil de marca" : "Brand profile"}</h2>
      </div>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          saveWorkspaceProfile({ brandName: name.trim(), brandWebsite: site.trim(), brandSummary: summary.trim() });
          toast.success(es ? "Perfil guardado" : "Profile saved");
        }}
      >
        <label className={hub.field}>
          <span>{es ? "Nombre" : "Name"}</span>
          <input value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className={hub.field}>
          <span>{es ? "Sitio web" : "Website"}</span>
          <input value={site} onChange={(event) => setSite(event.target.value)} type="url" inputMode="url" />
        </label>
        <label className={hub.field}>
          <span>{es ? "Qué vendes" : "What you sell"}</span>
          <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} />
          <span className={hub.hint}>
            {es ? "La IA lo usa para escribir cada brief." : "AI uses it to write every brief."}
          </span>
        </label>
        <div className={hub.actions}>
          <button type="submit" className={hub.primaryBtn} disabled={!changed || !name.trim()}>
            {es ? "Guardar" : "Save"}
          </button>
        </div>
      </form>
    </section>
  );
}

function TeamCard({ es }: { es: boolean }) {
  const state = useBrandDemo();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "reviewer">("reviewer");

  return (
    <section className={hub.card} aria-label={es ? "Equipo" : "Team"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Equipo" : "Team"}</h2>
        <span className={hub.muted} style={{ fontSize: "0.8rem" }}>
          {es ? "Los revisores aprueban videos; los admins también pagan" : "Reviewers approve videos; admins also pay"}
        </span>
      </div>
      <ul className={styles.team}>
        <li>
          <span className={styles.initial} aria-hidden="true">
            T
          </span>
          <span className={styles.member}>
            <strong>{es ? "Tú" : "You"}</strong>
            <span>{es ? "Dueño de la cuenta" : "Account owner"}</span>
          </span>
          <span className={`${hub.chip} ${hub.chip_scheduled}`}>Admin</span>
        </li>
        {state.team.map((m) => (
          <li key={m.email}>
            <span className={styles.initial} aria-hidden="true">
              {m.email[0]?.toUpperCase()}
            </span>
            <span className={styles.member}>
              <strong>{m.email}</strong>
              <span>{es ? "Invitación enviada" : "Invite sent"}</span>
            </span>
            <span className={`${hub.chip} ${m.role === "admin" ? hub.chip_scheduled : hub.chip_planned}`}>
              {m.role === "admin" ? "Admin" : es ? "Revisor" : "Reviewer"}
            </span>
            <button
              type="button"
              className={hub.iconBtn}
              aria-label={es ? `Quitar a ${m.email}` : `Remove ${m.email}`}
              onClick={() => updateBrandDemo((s) => ({ team: s.team.filter((x) => x.email !== m.email) }))}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className={styles.invite}
        onSubmit={(event) => {
          event.preventDefault();
          const value = email.trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            toast.error(es ? "Escribe un correo válido" : "Enter a valid email");
            return;
          }
          if (state.team.some((m) => m.email === value)) return;
          updateBrandDemo((s) => ({ team: [...s.team, { email: value, role }] }));
          setEmail("");
          toast.success(es ? `Invitación lista para ${value} (demo: no se envía correo)` : `Invite ready for ${value} (demo: no email is sent)`);
        }}
      >
        <label className={hub.field}>
          <span className={styles.srOnly}>{es ? "Correo" : "Email"}</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={es ? "correo@empresa.com" : "name@company.com"}
            autoComplete="off"
          />
        </label>
        <label className={hub.field}>
          <span className={styles.srOnly}>{es ? "Rol" : "Role"}</span>
          <select value={role} onChange={(event) => setRole(event.target.value as "admin" | "reviewer")}>
            <option value="reviewer">{es ? "Revisor" : "Reviewer"}</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button type="submit" className={hub.quietBtn}>
          <UserPlus size={15} aria-hidden="true" />
          {es ? "Invitar" : "Invite"}
        </button>
      </form>
    </section>
  );
}

function PlanCard({ es }: { es: boolean }) {
  const today = useToday();
  const ends = fmtDay(dayDate(today, 30), es);
  return (
    <section id="plan" className={hub.card} aria-label={es ? "Plan y tarjeta" : "Plan and card"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Plan y tarjeta" : "Plan and card"}</h2>
      </div>
      <div className={styles.plan}>
        <div>
          <strong>PRO</strong>
          <span>
            {es ? `Prueba gratis hasta el ${ends}` : `Free trial until ${ends}`}
          </span>
        </div>
        <span className={styles.planPrice}>
          {es ? "10 % por semana pagada" : "10% of each paid week"}
        </span>
      </div>
      <p className={hub.muted} style={{ fontSize: "0.82rem" }}>
        {es
          ? "Sin mensualidad: Onset cobra el 10 % de lo que pagas a creadores, más 4.5 % de procesamiento."
          : "No monthly fee: Onset takes 10% of what you pay creators, plus 4.5% processing."}
      </p>
      <div className={styles.cardRow}>
        <CreditCard size={18} aria-hidden="true" />
        <span>
          <strong>Visa •••• 4242</strong>
          <span>{es ? "Tarjeta de prueba de Stripe · vence 12/30" : "Stripe test card · expires 12/30"}</span>
        </span>
        <button
          type="button"
          className={hub.textLink}
          onClick={() => toast(es ? "En la demo se usa la tarjeta de prueba de Stripe." : "The demo uses Stripe's test card.")}
        >
          {es ? "Cambiar" : "Change"}
        </button>
      </div>
    </section>
  );
}

function NotifyCard({ es }: { es: boolean }) {
  const state = useBrandDemo();
  return (
    <section className={hub.card} aria-label={es ? "Avisos" : "Notifications"}>
      <div className={hub.cardHead}>
        <h2>{es ? "Avisos por correo" : "Email notifications"}</h2>
      </div>
      <ul className={styles.toggles}>
        {NOTIFY.map((n) => {
          const on = state.notify[n.id] !== false;
          return (
            <li key={n.id}>
              <span>{es ? n.es : n.en}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={es ? n.es : n.en}
                className={`${styles.switch} ${on ? styles.switchOn : ""}`}
                onClick={() => updateBrandDemo((s) => ({ notify: { ...s.notify, [n.id]: !on } }))}
              >
                <i />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
