"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Video } from "lucide-react";
import { OptionCards } from "@/app/onboarding/OptionCards";
import { workspacePath, type AccountType, type Me } from "@/lib/account-type";
import { useLocale } from "@/lib/i18n";
import { createRole, loadAccount, type LoadedAccount } from "./account";

const looks = {
  creator: {
    title: "Creator account",
    icon: Video,
    band: "bg-lime text-ink",
    links: [
      { href: "/app/creator", label: "Creator Studio" },
      { href: "/onboarding?role=creator", label: "Creator profile" },
      { href: "/app/creator/submissions", label: "Campaign Videos" },
    ],
  },
  brand: {
    title: "Brand account",
    icon: Building2,
    band: "bg-action text-white",
    links: [
      { href: "/app/brand", label: "Brand Hub" },
      { href: "/brand-profile", label: "Brand profile" },
      { href: "/app/brand/campaigns", label: "Campaigns" },
      { href: "/app/brand/reviews", label: "Review" },
    ],
  },
};

/** What the person can open from their account, depending on whether it is a brand or a creator. */
export function AccountOptions({ userId, opensApp }: { userId: string; opensApp: boolean }) {
  const router = useRouter();
  const [account, setAccount] = useState<LoadedAccount | "loading" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadAccount(userId)
      .catch(() => null)
      .then((loaded) => {
        if (current) setAccount(loaded ?? "error");
      });
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  const workspace = opensApp && typeof account === "object" && account.types.length ? workspacePath(account.types) : null;
  useEffect(() => {
    if (workspace) router.replace(workspace);
  }, [workspace, router]);

  if (account === "loading" || workspace) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Loading your account...
      </p>
    );
  }
  if (account === "error") {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-error">
          We could not load your account.
        </p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setAccount("loading");
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  const { me, types, hasRole } = account;
  if (!types.length) {
    return (
      <TypeChoice
        onChoose={(type) => {
          if (!hasRole) createRole(userId, me, type).catch(() => {});
        }}
      />
    );
  }
  return types.map((type) => <TypePanel key={type} type={type} me={me} />);
}

function TypePanel({ type, me }: { type: AccountType; me: Me }) {
  const { title, icon: Icon, band, links } = looks[type];
  return (
    <section aria-labelledby={`${type}-account`} className="card overflow-hidden">
      <h2
        id={`${type}-account`}
        className={`flex items-center gap-2 px-4 py-3 text-lg font-bold ${band}`}
      >
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        {title}
      </h2>
      <div className="space-y-4 p-4">
        {type === "brand" && (
          <ul className="space-y-1 text-sm">
            {me.brands.map(({ id, name, role }) => (
              <li key={id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words font-semibold text-ink">{name}</span>
                <span className="shrink-0 text-ink-muted">
                  {role === "owner" ? "Owner" : "Member"}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {links.map(({ href, label }, index) => (
            <Link
              key={href}
              href={href}
              className={`btn ${index === 0 ? "btn-primary" : "btn-secondary"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function TypeChoice({ onChoose }: { onChoose: (type: AccountType) => void }) {
  const es = useLocale()[0] === "es";
  const router = useRouter();
  return (
    <section aria-labelledby="account-type" className="space-y-3">
      <h2 id="account-type" className="text-lg font-bold text-ink">
        {es ? "¿Cómo usarás Onset?" : "How will you use Onset?"}
      </h2>
      <p className="text-sm text-ink-muted">
        {es
          ? "Cada cuenta es de una marca o de un creador. Para ser ambos, usa un correo distinto para cada una."
          : "An account is for a brand or for a creator. To be both, use a different email for each."}
      </p>
      <OptionCards<AccountType>
        chosen={null}
        onPick={(type) => {
          onChoose(type);
          router.push(`/onboarding?role=${type}`, { transitionTypes: ["setup-open"] });
        }}
        options={[
          {
            id: "brand", icon: Building2, iconBg: "linear-gradient(135deg, #eef3ff 0%, #dfe9ff 100%)", iconColor: "#2948e8",
            title: es ? "Soy una marca" : "I'm a brand",
            sub: es ? "Crea campañas y trabaja con creadores." : "Create campaigns and work with creators.",
          },
          {
            id: "creator", icon: Video, iconBg: "linear-gradient(135deg, #ecfdf5 0%, #d8fae8 100%)", iconColor: "#0f766e",
            title: es ? "Soy creador" : "I'm a creator",
            sub: es ? "Arma tu perfil y haz videos para marcas." : "Build your profile and make videos for brands.",
          },
        ]}
      />
    </section>
  );
}
