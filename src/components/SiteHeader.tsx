"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, Video, Users, LayoutGrid, LogIn, UserRound } from "lucide-react";
import { useAccount } from "@/lib/use-account";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/brand", label: "Brand Studio", icon: Sparkles },
  { href: "/creators", label: "Creators", icon: Users },
  { href: "/deliverables", label: "AI Reviewer", icon: Video },
];

export function SiteHeader() {
  const pathname = usePathname();
  const signedIn = useAccount().kind === "signed-in";
  const AccountIcon = signedIn ? UserRound : LogIn;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-action text-white font-display font-extrabold text-base group-hover:bg-action-strong transition-colors">
            I
          </span>
          <span className="font-display font-extrabold text-lg tracking-tight text-ink">
            Influence<span className="text-action">.me</span>
          </span>
          <span className="hidden md:inline-flex items-center rounded-sm bg-lime px-2 py-0.5 text-[11px] font-semibold text-ink">
            Amplify Gen 3
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-1"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-action-tint text-action font-semibold"
                    : "text-ink-body hover:bg-subtle hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs sm:text-sm"
          >
            <AccountIcon className="h-4 w-4" aria-hidden="true" />
            <span>{signedIn ? "My account" : "Sign in / Demo"}</span>
          </Link>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden border-t border-line bg-surface px-2 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex flex-col items-center gap-0.5 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                active ? "text-action font-semibold" : "text-ink-muted"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
