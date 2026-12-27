"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Video } from "lucide-react";
import type { AccountType, Me } from "@/lib/account-type";
import { createRole, loadAccount, type LoadedAccount } from "./account";

const looks = {
  creator: {
    title: "Creator account",
    icon: Video,
    band: "bg-lime text-ink",
    links: [
      { href: "/creator-profile", label: "Creator profile" },
      { href: "/app/creator", label: "Creator Studio" },
      { href: "/app/creator/submissions", label: "Campaign Videos" },
    ],
  },
  brand: {
    title: "Brand account",
    icon: Building2,
    band: "bg-action text-white",
    links: [
      { href: "/brand-profile", label: "Brand profile" },
      { href: "/app/brand", label: "Brand Hub" },
      { href: "/app/brand/campaigns", label: "Campaigns" },
      { href: "/app/brand/reviews", label: "Review" },
    ],
  },
};

const choices = [
  {
    type: "brand",
    href: "/brand-profile",
    title: "I'm a brand",
    text: "Create campaigns and work with creators.",
  },
  {
    type: "creator",
    href: "/creator-profile",
    title: "I'm a creator",
    text: "Build your profile and make videos for brands.",
  },
] as const;

/** What the person can open from their account, depending on whether it is a brand or a creator. */
export function AccountOptions({ userId }: { userId: string }) {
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

  if (account === "loading") {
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
  return (
    <section aria-labelledby="account-type" className="space-y-3">
      <h2 id="account-type" className="text-lg font-bold text-ink">
        How will you use Onset?
      </h2>
      <p className="text-sm text-ink-muted">
        An account is for a brand or for a creator. To be both, use a different email for each.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {choices.map(({ type, href, title, text }) => {
          const { icon: Icon, band } = looks[type];
          return (
            <Link
              key={type}
              href={href}
              onClick={() => onChoose(type)}
              className="card flex flex-col gap-2 p-4 hover:border-action"
            >
              <span className={`grid size-9 place-items-center rounded-md ${band}`}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="flex items-center justify-between gap-2 font-bold text-ink">
                {title}
                <ArrowRight className="size-4 text-action" aria-hidden="true" />
              </span>
              <span className="text-sm text-ink-muted">{text}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
