"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Clapperboard,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  Plus,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UploadCloud,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { OnsetMark } from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { getAmplifyBrowserClient } from "@/lib/amplify-client";
import { meQuery } from "@/lib/api-client";
import { useLocale } from "@/lib/i18n";
import { DEMO_CAMPAIGNS, reviewQueue } from "@/lib/brand-demo";
import { useAccount, type Account } from "@/lib/use-account";
import { useBrands } from "./brand/BrandProfileCard";
import { useCreator } from "./CreatorProfileCard";
import { marketplace, useMarketCampaigns } from "./brand/MarketCampaigns";
import { useBrandDemo } from "@/lib/use-brand-demo";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  saveWorkspaceProfile,
  subscribeWorkspaceProfile,
  type WorkspaceRole,
} from "@/lib/workspace-preview";
import styles from "./AppShell.module.css";

interface NavItem {
  href: string;
  labelEn: string;
  labelEs: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  badgeKey?: "reviews";
  exact?: boolean;
  /** Also shown in the bottom tab bar on phones. */
  tab?: boolean;
  children?: readonly { href: string; labelEn: string; labelEs: string }[];
}

interface NavSection {
  labelEn: string;
  labelEs: string;
  items: readonly NavItem[];
}

// Outside its hub nobody asks for the brand or the creator.
const NO_ACCOUNT: Account = { kind: "loading" };

const BRAND_SECTIONS: readonly NavSection[] = [
  {
    labelEn: "Brand Hub",
    labelEs: "Brand Hub",
    items: [
      {
        href: "/app/brand",
        labelEn: "Home",
        labelEs: "Inicio",
        icon: LayoutDashboard,
        exact: true,
        tab: true,
      },
      {
        href: "/app/brand/reviews",
        labelEn: "Review",
        labelEs: "Revisar",
        icon: Clapperboard,
        badgeKey: "reviews",
        tab: true,
      },
      {
        href: "/app/brand/campaigns",
        labelEn: "Campaigns",
        labelEs: "Campañas",
        icon: Megaphone,
        tab: true,
        // Active campaigns hang under Campaigns, like channels in Buffer.
        children: DEMO_CAMPAIGNS.map((c) => ({
          href: `/app/brand/campaigns/${c.id}`,
          labelEn: c.title.en,
          labelEs: c.title.es,
        })),
      },
      {
        href: "/app/brand/creators",
        labelEn: "Creators",
        labelEs: "Creadores",
        icon: Users,
      },
      {
        href: "/app/brand/contracts",
        labelEn: "Contracts",
        labelEs: "Contratos",
        icon: FileText,
      },
      {
        href: "/app/brand/calendar",
        labelEn: "Calendar",
        labelEs: "Calendario",
        icon: CalendarDays,
        tab: true,
      },
      {
        href: "/app/brand/results",
        labelEn: "Results",
        labelEs: "Resultados",
        icon: BarChart3,
      },
      {
        href: "/app/brand/payouts",
        labelEn: "Payouts",
        labelEs: "Pagos",
        icon: Wallet,
      },
    ],
  },
];

const CREATOR_SECTIONS: readonly NavSection[] = [
  {
    labelEn: "Studio",
    labelEs: "Estudio",
    items: [
      {
        href: "/app/creator",
        labelEn: "Home",
        labelEs: "Inicio",
        icon: LayoutDashboard,
        exact: true,
        tab: true,
      },
      {
        href: "/app/creator/calendar",
        labelEn: "Publish",
        labelEs: "Publicar",
        icon: CalendarDays,
        tab: true,
      },
      {
        href: "/app/creator/inbox",
        labelEn: "Inbox",
        labelEs: "Inbox",
        icon: MessageSquareText,
        badge: "3",
        tab: true,
      },
      {
        href: "/app/creator/analytics",
        labelEn: "Analytics",
        labelEs: "Métricas",
        icon: BarChart3,
      },
    ],
  },
  {
    labelEn: "Monetize",
    labelEs: "Ingresos",
    items: [
      {
        href: "/app/creator/opportunities",
        labelEn: "Brand Deals",
        labelEs: "Campañas",
        icon: Sparkles,
        badge: "3",
        tab: true,
      },
      {
        href: "/app/creator/contracts",
        labelEn: "Contracts",
        labelEs: "Contratos",
        icon: FileText,
      },
      {
        href: "/app/creator/submissions",
        labelEn: "Campaign Videos",
        labelEs: "Entregas",
        icon: UploadCloud,
      },
      {
        href: "/app/creator/portfolio",
        labelEn: "Media Kit",
        labelEs: "Media Kit",
        icon: UserRound,
      },
      {
        href: "/app/creator/earnings",
        labelEn: "Payouts",
        labelEs: "Pagos",
        icon: Wallet,
      },
    ],
  },
];

function initials(label: string): string {
  const parts = label.trim().split(/\s+/);
  if (!parts[0]) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [locale] = useLocale();
  const es = locale === "es";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    function onPointer(event: PointerEvent) {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setProfileMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const profile = useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
  const brandDemo = useBrandDemo();
  const account = useAccount();
  const userId = account.kind === "signed-in" ? account.id : "";
  const isAdmin = useQuery({ ...meQuery(userId), enabled: userId !== "" }).data?.data?.is_admin;
  // The sample campaigns are only for the demo. A real account gets its own from the API.
  const demo = !signingOut && (account.kind === "demo" || account.kind === "signed-out");
  const inBrand = !pathname.startsWith("/app/creator");
  const { brand } = useBrands(inBrand ? account : NO_ACCOUNT);
  const { creator } = useCreator(inBrand ? NO_ACCOUNT : account);
  const published = useMarketCampaigns(brand?.id).data?.data?.campaigns?.filter(({ status }) => status === "published") ?? [];
  const badges = { reviews: demo ? reviewQueue(brandDemo).length : 0 };

  // Full-bleed campaign builder wizard owns its own 3-column stepper + Copilot rail.
  if (pathname === "/app/brand/campaigns/new") {
    return <>{children}</>;
  }

  const activeRole: WorkspaceRole = pathname.startsWith("/app/creator")
    ? "creator"
    : "brand";
  const isCreator = activeRole === "creator";
  const navSections = isCreator ? CREATOR_SECTIONS : demo ? BRAND_SECTIONS : BRAND_SECTIONS.map((section) => ({
    ...section,
    items: section.items.map((item) => item.children ? {
      ...item,
      children: published.map(({ id, title }) => ({ href: `${marketplace}/${id}`, labelEn: title, labelEs: title })),
    } : item),
  }));
  const publicHomeHref = isCreator ? "/for-creators" : "/";
  const setupHref = isCreator ? "/onboarding?role=creator" : "/onboarding";
  const workspaceName = isCreator
    ? demo ? profile.creatorName : creator?.display_name ?? ""
    : demo ? profile.brandName : brand?.name ?? "";

  const activeCreatorProfile =
    profile.creatorProfiles.find(
      (p) => p.id === profile.activeCreatorProfileId,
    ) ?? profile.creatorProfiles[0];

  const allItems = navSections.flatMap((sec) => sec.items);
  const currentItem = allItems.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const tabs = allItems.filter((item) => item.tab);
  const topName =
    (isCreator && demo && activeCreatorProfile?.name) || workspaceName;
  const topTitle = currentItem
    ? es
      ? currentItem.labelEs
      : currentItem.labelEn
    : pathname.startsWith("/app/creator/settings")
      ? es
        ? "Perfiles y equipo"
        : "Profiles & Team"
      : pathname.startsWith("/app/brand/settings")
        ? es
          ? "Ajustes"
          : "Settings"
        : isCreator
        ? "Creator Studio"
        : "Brand Hub";

  function handleRoleChange(next: WorkspaceRole) {
    saveWorkspaceProfile({ role: next });
    setDrawerOpen(false);
    router.push(next === "creator" ? "/app/creator" : "/app/brand");
  }

  async function handleSignOut() {
    setSigningOut(true);
    const result = await getAmplifyBrowserClient()?.auth.signOut().catch(() => null);
    const failed = es ? "No se pudo cerrar la sesión. Inténtalo de nuevo." : "Could not sign out. Please try again.";
    // The SDK forgets the session even when the server refuses. A full load reads the real one
    // again, so /login offers the retry, and it drops the cached data of this account.
    window.location.assign(result && !result.error ? "/login" : `/login?error=${encodeURIComponent(failed)}`);
  }

  function handleSelectCreatorProfile(id: string) {
    saveWorkspaceProfile({ activeCreatorProfileId: id });
    setProfileMenuOpen(false);
  }

  const identity = (
    <>
      <span className={styles.profileAvatar} aria-hidden="true">
        {initials(workspaceName)}
      </span>
      <div className={styles.profileSwitchMeta}>
        <strong>{workspaceName}</strong>
        <span>
          {isCreator ? creator && `@${creator.username}` : es ? "Brand Hub · Activo" : "Brand Hub · Active"}
        </span>
      </div>
    </>
  );

  return (
    <div className={`${styles.appShell} ${styles.appShellCreator}`}>
      <div
        className={[styles.backdrop, drawerOpen ? styles.backdropOpen : ""]
          .filter(Boolean)
          .join(" ")}
        aria-hidden="true"
        onClick={() => setDrawerOpen(false)}
      />

      <aside
        id="app-sidebar"
        className={[
          styles.sidebar,
          styles.sidebarCreator,
          drawerOpen ? styles.sidebarOpen : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label={isCreator ? "Creator Studio sidebar" : "Brand Hub sidebar"}
      >
        <div className={styles.sidebarTop}>
          <Link
            href={publicHomeHref}
            className={styles.logo}
            aria-label={
              isCreator ? "Onset for Creators home" : "Onset for Brands home"
            }
          >
            <OnsetMark size={28} tone="light" />
            <span>Onset</span>
          </Link>
          <button
            type="button"
            aria-label={es ? "Cerrar menú" : "Close sidebar"}
            className={styles.closeMobile}
            onClick={() => setDrawerOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Identity card of a brand or of a real creator, who has one profile */}
        {(!isCreator || !demo) && (
          <div ref={profileMenuRef} className={styles.profileSwitchWrap}>
            {account.kind === "signed-in" || signingOut ? (
              <>
                <button
                  type="button"
                  className={styles.profileSwitchBtn}
                  aria-label={[es ? "Cuenta" : "Account", workspaceName].filter(Boolean).join(" · ")}
                  aria-controls="account-menu"
                  aria-expanded={profileMenuOpen}
                  onClick={() => setProfileMenuOpen((v) => !v)}
                >
                  {identity}
                  <ChevronsUpDown size={15} className={styles.profileChevron} aria-hidden="true" />
                </button>
                <div
                  id="account-menu"
                  className={styles.profileMenu}
                  hidden={!profileMenuOpen}
                  inert={!profileMenuOpen}
                >
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className={`${styles.profileOption} text-[0.82rem] font-medium`}
                  >
                    <span className={styles.profileOptionLeft}>
                      <LogOut size={15} aria-hidden="true" />
                      {signingOut
                        ? es ? "Cerrando sesión..." : "Signing out..."
                        : es ? "Cerrar sesión" : "Sign out"}
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.profileSwitchBtn} style={{ cursor: "default" }}>{identity}</div>
            )}
          </div>
        )}

        {/* Creator active social profile switcher (clean card + animated open/close) */}
        {isCreator && demo && activeCreatorProfile && (
          <div ref={profileMenuRef} className={styles.profileSwitchWrap}>
            <button
              type="button"
              className={styles.profileSwitchBtn}
              aria-haspopup="listbox"
              aria-expanded={profileMenuOpen}
              onClick={() => setProfileMenuOpen((v) => !v)}
            >
              <span className={styles.profileAvatar} aria-hidden="true">
                {initials(activeCreatorProfile.name)}
              </span>
              <div className={styles.profileSwitchMeta}>
                <strong>{activeCreatorProfile.name}</strong>
                <span>
                  {activeCreatorProfile.handle} ·{" "}
                  {activeCreatorProfile.channels.length}{" "}
                  {es ? "redes" : "networks"}
                </span>
              </div>
              <ChevronsUpDown
                size={15}
                className={styles.profileChevron}
                aria-hidden="true"
              />
            </button>

            <div
              className={styles.profileMenu}
              role="listbox"
              aria-label={es ? "Cambiar perfil" : "Switch profile"}
              hidden={!profileMenuOpen}
              inert={!profileMenuOpen}
            >
              {profile.creatorProfiles.map((item) => {
                const selected = item.id === activeCreatorProfile.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelectCreatorProfile(item.id)}
                    className={[
                      styles.profileOption,
                      selected ? styles.profileOptionActive : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.profileOptionLeft}>
                      <span
                        className={styles.profileOptionAvatar}
                        aria-hidden="true"
                      >
                        {initials(item.name)}
                      </span>
                      <span className={styles.profileOptionCopy}>
                        <strong>{item.name}</strong>
                        <small>
                          {item.handle} · {item.channels.length}{" "}
                          {es ? "redes" : "networks"}
                        </small>
                      </span>
                    </span>
                    {selected && (
                      <Check
                        size={15}
                        strokeWidth={2.6}
                        className={styles.profileOptionCheck}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}

              <div className={styles.profileMenuDivider} role="separator" />

              <Link
                href="/app/creator/settings"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setDrawerOpen(false);
                }}
                className={styles.profileManageLink}
              >
                <Plus size={14} aria-hidden="true" />
                <span>
                  {es ? "Administrar perfiles" : "Manage profiles"}
                </span>
              </Link>
            </div>
          </div>
        )}

        <nav
          aria-label={
            isCreator ? "Creator Studio navigation" : "Brand Hub navigation"
          }
          className={styles.navStack}
        >
          {navSections.map((section) => (
            <div key={section.labelEn} className={styles.navGroup}>
              <span className={styles.navSectionLabel}>
                {es ? section.labelEs : section.labelEn}
              </span>
              {section.items.map(
                ({ href, labelEn, labelEs, icon: Icon, badge, badgeKey, exact, children }) => {
                  const childActive = children?.some((c) => pathname === c.href);
                  const active = exact
                    ? pathname === href
                    : !childActive &&
                      (pathname === href || pathname.startsWith(`${href}/`));
                  const count = badgeKey ? String(badges[badgeKey] || "") : demo ? badge : undefined;
                  return (
                    <div key={href} className={styles.navGroup}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setDrawerOpen(false)}
                        className={[
                          styles.navItem,
                          active ? styles.navItemActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {active && (
                          <motion.span
                            layoutId="nav-active-pill"
                            className={styles.navPill}
                            transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.7 }}
                            aria-hidden="true"
                          />
                        )}
                        <span className={styles.navItemLeft}>
                          <Icon size={17} aria-hidden="true" />
                          <span>{es ? labelEs : labelEn}</span>
                        </span>
                        {count && (
                          <span
                            className={[
                              styles.navBadge,
                              active ? "" : styles.navBadgeMuted,
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {count}
                          </span>
                        )}
                      </Link>
                      {children?.map((child) => {
                        const on = pathname === child.href;
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            aria-current={on ? "page" : undefined}
                            onClick={() => setDrawerOpen(false)}
                            className={[styles.navSub, on ? styles.navSubActive : ""]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <span className={styles.navSubDot} aria-hidden="true" />
                            <span>{es ? child.labelEs : child.labelEn}</span>
                          </Link>
                        );
                      })}
                    </div>
                  );
                },
              )}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {isAdmin && [
            { href: "/admin/creators", name: es ? "Admin · Creadoras" : "Admin · Creators" },
            { href: "/admin/objections", name: es ? "Admin · Objeciones" : "Admin · Objections" },
            { href: "/admin/refunds", name: es ? "Admin · Reembolsos" : "Admin · Refunds" },
          ].map(({ href, name }) => (
            <Link key={href} href={href} className={styles.navItem}>
              <span className={styles.navItemLeft}>
                <ShieldCheck size={16} aria-hidden="true" />
                <span>{name}</span>
              </span>
            </Link>
          ))}
          {isCreator ? (
            <>
              <Link
                href="/app/creator/settings"
                onClick={() => setDrawerOpen(false)}
                className={[
                  styles.navItem,
                  pathname.startsWith("/app/creator/settings")
                    ? styles.navItemActive
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.navItemLeft}>
                  <Settings2 size={16} aria-hidden="true" />
                  <span>{es ? "Perfiles y equipo" : "Profiles & Team"}</span>
                </span>
              </Link>

              <button
                type="button"
                onClick={() => handleRoleChange("brand")}
                className={styles.switchHubBtn}
              >
                <span>{es ? "Ir a Brand Hub" : "Switch to Brand Hub"}</span>
                <ArrowLeft
                  size={14}
                  style={{ transform: "rotate(180deg)" }}
                  aria-hidden="true"
                />
              </button>

              <div className={styles.utilityLinks}>
                <Link href={setupHref} onClick={() => setDrawerOpen(false)}>
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>{es ? "Configurar" : "Setup"}</span>
                </Link>
                <Link
                  href={publicHomeHref}
                  transitionTypes={["nav-back"]}
                  onClick={() => setDrawerOpen(false)}
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>{es ? "Landing" : "Site"}</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <Link
                href="/app/brand/settings"
                onClick={() => setDrawerOpen(false)}
                className={[
                  styles.navItem,
                  pathname.startsWith("/app/brand/settings")
                    ? styles.navItemActive
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.navItemLeft}>
                  <Settings2 size={16} aria-hidden="true" />
                  <span>{es ? "Ajustes" : "Settings"}</span>
                </span>
              </Link>

              <button
                type="button"
                onClick={() => handleRoleChange("creator")}
                className={styles.switchHubBtn}
              >
                <span>
                  {es ? "Ir a Creator Studio" : "Switch to Creator Studio"}
                </span>
                <ArrowLeft
                  size={14}
                  style={{ transform: "rotate(180deg)" }}
                  aria-hidden="true"
                />
              </button>

              <div className={styles.utilityLinks}>
                <Link href={setupHref} onClick={() => setDrawerOpen(false)}>
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>{es ? "Configurar" : "Setup"}</span>
                </Link>
                <Link
                  href={publicHomeHref}
                  transitionTypes={["nav-back"]}
                  onClick={() => setDrawerOpen(false)}
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>{es ? "Landing" : "Site"}</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>

      <div className={`${styles.mainArea} ${styles.mainAreaCreator}`}>
        <header className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <button
              type="button"
              aria-label={
                topName
                  ? `${topName} · ${es ? "Abrir navegación" : "Open navigation"}`
                  : es
                    ? "Abrir navegación"
                    : "Open navigation"
              }
              aria-controls="app-sidebar"
              aria-expanded={drawerOpen}
              className={styles.mobileToggle}
              onClick={() => setDrawerOpen(true)}
            >
              <span className={styles.profileAvatar} aria-hidden="true">
                {initials(topName)}
              </span>
              <strong>{topName}</strong>
            </button>

            {isCreator && demo && activeCreatorProfile ? (
              <div className={styles.breadcrumb}>
                <span className={styles.crumbMuted}>
                  {activeCreatorProfile.name}
                </span>
                <ChevronRight
                  size={14}
                  className={styles.crumbSep}
                  aria-hidden="true"
                />
                <span className={styles.topBarTitle}>{topTitle}</span>
                <span className={styles.syncPill}>
                  <span className={styles.syncDot} aria-hidden="true" />
                  <span>
                    {activeCreatorProfile.channels.length}/4{" "}
                    {es ? "conectadas" : "synced"}
                  </span>
                </span>
              </div>
            ) : (
              <div className={styles.breadcrumb}>
                <span className={styles.crumbMuted}>{workspaceName}</span>
                <ChevronRight
                  size={14}
                  className={styles.crumbSep}
                  aria-hidden="true"
                />
                <span className={styles.topBarTitle}>{topTitle}</span>
                {!isCreator && (
                  <span className={styles.syncPill}>
                    <span className={styles.syncDot} aria-hidden="true" />
                    <span>
                      {demo ? DEMO_CAMPAIGNS.length : published.length} {es ? "activas" : "active"}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={styles.topBarRight}>
            {isCreator ? demo && (
              <Link
                href="/app/creator/settings"
                className={styles.trialBadgeLink}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>
                  {profile.creatorPlan.toUpperCase()} ·{" "}
                  {es ? "14 días gratis" : "14-day trial"}
                </span>
              </Link>
            ) : demo && (
              <Link href="/app/brand/settings#plan" className={styles.trialBadgeLink}>
                <Sparkles size={13} aria-hidden="true" />
                <span>
                  {es ? "PRO · 1 mes gratis" : "PRO · 1-month trial"}
                </span>
              </Link>
            )}
            <LanguageSwitcher compact />
          </div>
        </header>

        <div className={styles.content}>
          <AnimatePresence initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <nav
        className={styles.tabBar}
        aria-label={es ? "Accesos rápidos" : "Quick navigation"}
      >
        {tabs.map(({ href, labelEn, labelEs, icon: Icon, badge, badgeKey }) => {
          const count = badgeKey ? String(badges[badgeKey] || "") : demo ? badge : undefined;
          return (
            <Link
              key={href}
              href={href}
              aria-current={currentItem?.href === href ? "page" : undefined}
              className={styles.tab}
            >
              <span className={styles.tabIcon}>
                <Icon size={21} aria-hidden="true" />
                {count && <span className={styles.tabBadge}>{count}</span>}
              </span>
              <span>{es ? labelEs : labelEn}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-controls="app-sidebar"
          aria-expanded={drawerOpen}
          data-current={currentItem?.tab ? undefined : "true"}
          className={styles.tab}
          onClick={() => setDrawerOpen(true)}
        >
          <span className={styles.tabIcon}>
            <Menu size={21} aria-hidden="true" />
          </span>
          <span>{es ? "Más" : "More"}</span>
        </button>
      </nav>
    </div>
  );
}
