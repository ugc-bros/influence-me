"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Clapperboard, MapPin, Rocket, Sparkles } from "lucide-react";
import { ButtonAccentIcon, OnsetButtonLink } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { missingSteps, type Draft, type Key } from "@/lib/creator-onboarding";
import { useLocale } from "@/lib/i18n";
import { initialsOf, languages, states, steps } from "./creator-options";
import styles from "./CreatorOnboarding.module.css";

type Props = { draft: Draft; niches: [string, string][] };

const placeOf = (draft: Draft, es: boolean) => states[draft.state]
  ?? (draft.country && new Intl.DisplayNames([es ? "es" : "en"], { type: "region" }).of(draft.country));
const chosen = ({ draft, niches }: Props) => niches.filter(([id]) => draft.niches.includes(id));
const networks = (draft: Draft) => [...new Set(draft.accounts.map(({ platform }) => platform))];

/** Goes once over what was saved, before the kit. */
export function KitBuild({ onReady, ...props }: Props & { onReady: () => void }) {
  const { draft } = props;
  const es = useLocale()[0] === "es";
  const [tick, setTick] = useState(0);
  const tasks: [string, ReactNode][] = [
    [es ? "Tu perfil y nichos" : "Your profile & niches", (
      <div key="content" className={styles.simPillRow}>
        <span className={styles.simPill}>{draft.display_name}</span><span className={styles.simPill}>@{draft.username}</span>
        {chosen(props).map(([id, name]) => <span key={id} className={styles.simPillAccent}>{name}</span>)}
      </div>
    )],
    [es ? "Tus canales" : "Your channels", (
      <div key="content" className={styles.simPillRow}>
        {draft.accounts.map(({ platform, handle }) => (
          <span key={platform + handle} className={`${styles.simPill} inline-flex items-center gap-1`}><PlatformMark platform={platform} size={14} />@{handle}</span>
        ))}
      </div>
    )],
    [es ? "Tu presentación" : "Your introduction", <small key="bio">{draft.tagline}</small>],
    [es ? "Tu Media Kit" : "Your Media Kit", <small key="kit">onset.so/{draft.username}</small>],
  ];

  useEffect(() => {
    const timer = window.setTimeout(() => (tick < 4 ? setTick(tick + 1) : onReady()), 700);
    return () => window.clearTimeout(timer);
  }, [tick, onReady]);

  return (
    <>
      <div className={styles.sparkBadge} aria-hidden="true"><Sparkles size={22} /></div>
      <div className={styles.buildHeading} role="status">
        <h1>{es ? "Armando tu Creator Studio" : "Building your Creator Studio"}</h1>
        <p>{es ? "Reunimos lo que guardaste en tu Media Kit." : "Putting what you saved into your Media Kit."}</p>
      </div>
      <div className={styles.buildBarTrack}>
        <div className={styles.buildBarFill} style={{ width: `${Math.max(4, tick * 25)}%`, transition: "width 600ms ease" }} />
      </div>
      <div className={styles.taskStack}>
        {tasks.map(([title, content], i) => (
          <div key={title} className={[styles.taskCard, tick === i ? styles.taskCardActive : tick > i ? styles.taskCardDone : ""].join(" ")}>
            <span className={styles.taskCircle}>{tick > i ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
            <div className={styles.taskBody}>
              <strong>{title}</strong>
              <div className={`${styles.simSlot} ${tick >= i ? styles.simSlotVisible : ""}`}>{content}</div>
            </div>
          </div>
        ))}
      </div>
      <button type="button" onClick={onReady} className={styles.subtleTextBtn}>{es ? "Ver Media Kit ahora →" : "Skip to Media Kit →"}</button>
    </>
  );
}

/** The Media Kit with what the creator saved. What Onset cannot measure yet says so instead of showing a figure. */
export function CreatorKit({ unsaved, onOpen, ...props }: Props & { unsaved: Key[]; onOpen: (key: Key) => void }) {
  const { draft } = props;
  const es = useLocale()[0] === "es";
  const lang = es ? 1 : 0;
  const missing = missingSteps(draft);
  const place = placeOf(draft, es);
  const pending = es ? "Pendiente" : "Pending";
  const links = (keys: Key[]) => keys.map((key) => (
    <button key={key} type="button" onClick={() => onOpen(key)} className={styles.suggestionChip}>{steps[key].name[lang]}</button>
  ));
  return (
    <div className={styles.kitStage}>
      {missing.length > 0 && <div className={styles.suggestionRow}><span>{es ? "Te falta:" : "Still missing:"}</span>{links(missing)}</div>}
      {unsaved.length > 0 && <div role="status" className={styles.suggestionRow}><span>{es ? "Tienes cambios sin guardar en:" : "You have unsaved changes in:"}</span>{links(unsaved)}</div>}
      <article aria-label="Media Kit" className={styles.kitGridCard}>
        <div className={styles.kitLeftCol}>
          <div className={styles.kitIdentity}>
            <span className={styles.kitInitials} aria-hidden="true">{initialsOf(draft.display_name)}</span>
            <div className={styles.kitIdentityText}>
              <strong>{draft.display_name}</strong>
              <span className={styles.kitMetaLine}>@{draft.username}{place && <> · <MapPin size={12} aria-hidden="true" />{place}</>}</span>
            </div>
          </div>
          {draft.tagline && <p className="break-words font-medium">{draft.tagline}</p>}
          {draft.bio && <p className={`${styles.kitBio} whitespace-pre-line break-words`}>{draft.bio}</p>}
          {draft.languages.length > 0 && <p className={styles.kitBio}>{draft.languages.map((code) => languages[code]?.[lang] ?? code).join(", ")}</p>}
          <div className={styles.kitStats2x2}>
            <div className={styles.kitMetric}><strong className={styles.kitPending}>{pending}</strong><span>{es ? "Vistas 30d" : "30d views"}</span></div>
            <div className={styles.kitMetric}><strong className={styles.kitPending}>{pending}</strong><span>{es ? "A tiempo" : "On-time"}</span></div>
            <div className={styles.kitMetric}><strong>{networks(draft).length}/4</strong><span>{es ? "Canales" : "Channels"}</span></div>
            <div className={styles.kitMetric}><strong>{es ? "Día 9" : "Day 9"}</strong><span>{es ? "Pago seguro" : "Protected"}</span></div>
          </div>
          <div className={styles.kitChips}>{chosen(props).map(([id, name]) => <span key={id} className={styles.kitNiche}>{name}</span>)}</div>
          <div className={styles.kitIcons}>
            {networks(draft).map((platform) => <span key={platform} className={styles.kitIconChip}><PlatformMark platform={platform} size={18} /></span>)}
          </div>
          <p className={`${styles.kitBio} break-words`}>onset.so/{draft.username} · {es ? "tu página pública estará disponible pronto" : "your public page is coming soon"}</p>
        </div>
        <div className={styles.kitRightCol}>
          <div className={styles.kitShowcaseHead}><span className={styles.liveSyncTag}>{es ? "REELS DESTACADOS" : "FEATURED REELS"}</span></div>
          <div className={styles.reelRow}>
            {[1, 2, 3].map((slot) => (
              <div key={slot} className={styles.reelEmpty}>
                <Clapperboard size={22} aria-hidden="true" />{es ? "Aquí irá uno de tus videos" : "One of your videos goes here"}
              </div>
            ))}
          </div>
        </div>
      </article>
      <footer className={styles.actions}>
        <button type="button" onClick={() => onOpen("profile")} className={styles.subtleTextBtn}>{es ? "Editar mi perfil" : "Edit my profile"}</button>
        <OnsetButtonLink href="/app/creator" variant="primary" size="lg">
          <span>{es ? "Abrir Creator Studio" : "Open Creator Studio"}</span>
          <ButtonAccentIcon><Rocket size={17} /></ButtonAccentIcon>
        </OnsetButtonLink>
      </footer>
    </div>
  );
}
