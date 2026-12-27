"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  Check,
  Crown,
  Layers,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n";
import { useAccount } from "@/lib/use-account";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  saveWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorPlanId,
  type CreatorSocialId,
  type CreatorStudioProfileItem,
  type CreatorTeamMember,
} from "@/lib/workspace-preview";
import { CloseButton, SegmentedControl } from "@/components/ui";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { CreatorProfileCard } from "./CreatorProfileCard";
import styles from "./CreatorSettings.module.css";

type SettingsTab = "profiles" | "team" | "plan";

const PLAN_LIMITS: Record<CreatorPlanId, number> = {
  starter: 2,
  pro: 4,
  studio: 10,
};

const ALL_CHANNELS: readonly { id: CreatorSocialId; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
];

const PLANS: readonly {
  id: CreatorPlanId;
  name: string;
  priceUsd: string;
  profiles: number;
  seats: number;
  descEn: string;
  descEs: string;
  perksEn: readonly string[];
  perksEs: readonly string[];
}[] = [
  {
    id: "starter",
    name: "Starter",
    priceUsd: "$0",
    profiles: 2,
    seats: 1,
    descEn: "For solo creators starting with 2 profiles.",
    descEs: "Para creadores que inician con 2 perfiles.",
    perksEn: [
      "Up to 2 profiles (4 networks each)",
      "10 scheduled posts per cycle",
      "Public Media Kit & open Brand Deals",
    ],
    perksEs: [
      "Hasta 2 perfiles (4 redes c/u)",
      "10 publicaciones programadas",
      "Media Kit público y campañas abiertas",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceUsd: "$19",
    profiles: 4,
    seats: 3,
    descEn: "AI best-time heatmap, Auto-Reply bot & team access.",
    descEs: "Mejores horas con IA, Bot de respuestas y equipo.",
    perksEn: [
      "Up to 4 profiles · Unlimited scheduling",
      "Auto-Reply comment bot + AI hooks",
      "Up to 3 collaborators with approvals",
    ],
    perksEs: [
      "Hasta 4 perfiles · Agenda ilimitada",
      "Bot automático de comentarios + IA",
      "Hasta 3 colaboradores con aprobación",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    priceUsd: "$49",
    profiles: 10,
    seats: 8,
    descEn: "For multi-brand creators and UGC teams.",
    descEs: "Para creadores multimarca y equipos UGC.",
    perksEn: [
      "Up to 10 profiles across all 4 networks",
      "Up to 8 editors & managers",
      "Priority brand deal invites & custom roles",
    ],
    perksEs: [
      "Hasta 10 perfiles en las 4 redes",
      "Hasta 8 editores y managers",
      "Invitaciones prioritarias y roles avanzados",
    ],
  },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (!parts[0]) return "ON";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

export function CreatorSettings() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const account = useAccount();
  // The API keeps one profile per creator. Only the demo has several.
  const single = account.kind !== "demo" && account.kind !== "signed-out";

  const [tab, setTab] = useState<SettingsTab>("profiles");
  const [requireApproval, setRequireApproval] = useState(true);

  // Slide-over Add Profile drawer
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [profileDrawerClosing, setProfileDrawerClosing] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileHandle, setNewProfileHandle] = useState("");
  const [newProfileKind, setNewProfileKind] = useState<"personal" | "brand">(
    "brand",
  );
  const [newProfileChannels, setNewProfileChannels] = useState<
    CreatorSocialId[]
  >(["tiktok", "instagram", "youtube", "facebook"]);

  // Slide-over Invite Collaborator drawer
  const [inviteDrawerOpen, setInviteDrawerOpen] = useState(false);
  const [inviteDrawerClosing, setInviteDrawerClosing] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"Editor" | "Manager">("Editor");
  const [inviteScopeIds, setInviteScopeIds] = useState<string[]>(() =>
    profile.creatorProfiles.map((p) => p.id),
  );

  const nextIdRef = useRef(1);

  const limit = PLAN_LIMITS[profile.creatorPlan];
  const canAddProfile = profile.creatorProfiles.length < limit;

  function closeProfileDrawer() {
    if (!profileDrawerOpen || profileDrawerClosing) return;
    setProfileDrawerClosing(true);
    window.setTimeout(() => {
      setProfileDrawerOpen(false);
      setProfileDrawerClosing(false);
    }, 175);
  }

  function closeInviteDrawer() {
    if (!inviteDrawerOpen || inviteDrawerClosing) return;
    setInviteDrawerClosing(true);
    window.setTimeout(() => {
      setInviteDrawerOpen(false);
      setInviteDrawerClosing(false);
    }, 175);
  }

  useEffect(() => {
    if (!profileDrawerOpen && !inviteDrawerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (profileDrawerOpen) {
          setProfileDrawerClosing(true);
          window.setTimeout(() => {
            setProfileDrawerOpen(false);
            setProfileDrawerClosing(false);
          }, 175);
        }
        if (inviteDrawerOpen) {
          setInviteDrawerClosing(true);
          window.setTimeout(() => {
            setInviteDrawerOpen(false);
            setInviteDrawerClosing(false);
          }, 175);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profileDrawerOpen, inviteDrawerOpen]);

  function handleSelectPlan(plan: CreatorPlanId) {
    saveWorkspaceProfile({ creatorPlan: plan });
    toast.success(
      es
        ? `Plan ${plan.toUpperCase()} activo · 14 días gratis incluidos`
        : `${plan.toUpperCase()} plan active · 14-day free trial included`,
    );
  }

  function handleSwitchProfile(id: string) {
    saveWorkspaceProfile({ activeCreatorProfileId: id });
    const picked = profile.creatorProfiles.find((p) => p.id === id);
    toast.success(
      es
        ? `Perfil activo: ${picked?.name ?? ""}`
        : `Switched to ${picked?.name ?? ""}`,
    );
  }

  function handleToggleChannelOnProfile(
    profileId: string,
    channel: CreatorSocialId,
  ) {
    const nextProfiles = profile.creatorProfiles.map((item) => {
      if (item.id !== profileId) return item;
      const exists = item.channels.includes(channel);
      if (exists && item.channels.length === 1) return item;
      const nextChannels = exists
        ? item.channels.filter((c) => c !== channel)
        : [...item.channels, channel];
      return { ...item, channels: nextChannels };
    });
    saveWorkspaceProfile({ creatorProfiles: nextProfiles });
  }

  function handleRemoveProfile(id: string) {
    if (profile.creatorProfiles.length <= 1) return;
    const next = profile.creatorProfiles.filter((p) => p.id !== id);
    const activeId =
      profile.activeCreatorProfileId === id
        ? next[0].id
        : profile.activeCreatorProfileId;
    saveWorkspaceProfile({
      creatorProfiles: next,
      activeCreatorProfileId: activeId,
    });
    toast.success(es ? "Perfil eliminado" : "Profile removed");
  }

  function handleAddProfile(e: FormEvent) {
    e.preventDefault();
    if (!canAddProfile) return;
    const cleanName = newProfileName.trim();
    if (!cleanName) return;
    const cleanHandle =
      "@" +
      (newProfileHandle.trim() || cleanName)
        .toLowerCase()
        .replace(/^@/, "")
        .replace(/[^a-z0-9._-]/g, "");

    const created: CreatorStudioProfileItem = {
      id: `prof-${nextIdRef.current++}`,
      name: cleanName,
      handle: cleanHandle,
      kind: newProfileKind,
      channels: newProfileChannels.length ? newProfileChannels : ["tiktok"],
    };

    saveWorkspaceProfile({
      creatorProfiles: [...profile.creatorProfiles, created],
      activeCreatorProfileId: created.id,
    });
    setNewProfileName("");
    setNewProfileHandle("");
    closeProfileDrawer();
    toast.success(
      es
        ? `Perfil "${cleanName}" creado y conectado`
        : `Profile "${cleanName}" created and active`,
    );
  }

  function handleInviteMember(e: FormEvent) {
    e.preventDefault();
    const cleanName = inviteName.trim();
    const cleanEmail = inviteEmail.trim();
    if (!cleanName || !cleanEmail) return;

    const newMember: CreatorTeamMember = {
      id: `tm-${nextIdRef.current++}`,
      name: cleanName,
      email: cleanEmail,
      role: inviteRole,
      status: "Invited",
    };

    saveWorkspaceProfile({
      creatorTeam: [...profile.creatorTeam, newMember],
    });
    setInviteName("");
    setInviteEmail("");
    closeInviteDrawer();
    toast.success(
      es
        ? `Invitación enviada a ${cleanName} (${inviteRole})`
        : `Invite sent to ${cleanName} (${inviteRole})`,
    );
  }

  function handleChangeMemberRole(id: string, role: "Editor" | "Manager") {
    const next = profile.creatorTeam.map((m) =>
      m.id === id ? { ...m, role } : m,
    );
    saveWorkspaceProfile({ creatorTeam: next });
    toast.success(
      es ? `Rol actualizado a ${role}` : `Role updated to ${role}`,
    );
  }

  function handleRemoveMember(id: string) {
    saveWorkspaceProfile({
      creatorTeam: profile.creatorTeam.filter((m) => m.id !== id),
    });
    toast.success(es ? "Acceso revocado" : "Access removed");
  }

  const usedPct = Math.min(
    100,
    Math.round((profile.creatorProfiles.length / limit) * 100),
  );

  return (
    <div className={styles.page}>
      {/* Clean Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.titleLine}>
            <h1>{es ? "Perfiles y equipo" : "Profiles & Team"}</h1>
            <span className={styles.planPill}>
              <Sparkles size={11} />
              <span>
                {profile.creatorPlan.toUpperCase()} ·{" "}
                {es ? "14 días gratis" : "14-day trial"}
              </span>
            </span>
          </div>
          <p className={styles.headerSub}>
            {es
              ? "Administra tus perfiles conectados y controla quién puede ayudarte a publicar"
              : "Manage your connected profiles and control what collaborators can access"}
          </p>
        </div>

        <div className={styles.headerActions}>
          {tab === "team" ? (
            <button
              type="button"
              onClick={() => {
                setInviteDrawerClosing(false);
                setInviteScopeIds(profile.creatorProfiles.map((p) => p.id));
                setInviteDrawerOpen(true);
              }}
              className={styles.primaryBtn}
            >
              <UserPlus size={15} className={styles.limeAccent} />
              <span>{es ? "Invitar colaborador" : "Invite collaborator"}</span>
            </button>
          ) : single ? null : (
            <button
              type="button"
              disabled={!canAddProfile}
              onClick={() => {
                setProfileDrawerClosing(false);
                setProfileDrawerOpen(true);
              }}
              className={styles.primaryBtn}
            >
              <Plus size={16} strokeWidth={2.4} className={styles.limeAccent} />
              <span>
                {canAddProfile
                  ? es
                    ? "Nuevo perfil"
                    : "New profile"
                  : es
                    ? "Límite del plan"
                    : "Plan limit reached"}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Motion Spring Tab Bar */}
      <div className={styles.tabRow}>
        <SegmentedControl
          label={es ? "Configuración de estudio" : "Studio settings"}
          variant="studio"
          role="tablist"
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "profiles" as const,
              label: single ? (es ? "Perfil" : "Profile") : es ? "Perfiles" : "Profiles",
              icon: <Layers size={14} />,
              count: single ? undefined : profile.creatorProfiles.length,
            },
            {
              value: "team" as const,
              label: es ? "Equipo y permisos" : "Team & Access",
              icon: <Users size={14} />,
              count: profile.creatorTeam.length,
            },
            {
              value: "plan" as const,
              label: es ? "Plan" : "Plan",
              icon: <Crown size={14} />,
            },
          ]}
        />

        {!single && (
        <div className={styles.usageMeter}>
          <span>
            <strong>
              {profile.creatorProfiles.length}/{limit}
            </strong>{" "}
            {es ? "perfiles en uso" : "profiles used"}
          </span>
          <div className={styles.usageBar} aria-hidden="true">
            <div
              className={styles.usageFill}
              style={{ width: `${usedPct}%` }}
            />
          </div>
        </div>
        )}
      </div>

      {/* ============================================================
          TAB 1: CONNECTED CREATOR PROFILES
         ============================================================ */}
      {single && (
        // Hidden instead of removed, so another tab does not discard what was written.
        <div hidden={tab !== "profiles"} className="max-w-3xl">
          <CreatorProfileCard key={account.kind === "signed-in" ? account.id : account.kind} account={account} />
        </div>
      )}
      {!single && tab === "profiles" && (
        <section className={styles.profilesGrid} aria-label="Connected profiles">
          {profile.creatorProfiles.map((item) => {
            const isActive = item.id === profile.activeCreatorProfileId;
            return (
              <article
                key={item.id}
                className={[
                  styles.profileCard,
                  isActive ? styles.profileCardActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className={styles.profileTop}>
                  <div className={styles.profileLead}>
                    <span className={styles.profileAvatar}>
                      {initials(item.name)}
                    </span>
                    <div>
                      <div className={styles.profileNameLine}>
                        <h2>{item.name}</h2>
                        <span className={styles.kindTag}>
                          {item.kind === "personal"
                            ? es
                              ? "Personal"
                              : "Personal"
                            : "Brand Canvas"}
                        </span>
                      </div>
                      <span className={styles.profileHandle}>
                        {item.handle} · {item.channels.length}/4{" "}
                        {es ? "redes" : "networks"}
                      </span>
                    </div>
                  </div>

                  <div className={styles.profileActions}>
                    {isActive ? (
                      <span className={styles.activePill}>
                        <Check size={11} strokeWidth={3} />
                        <span>{es ? "Activo" : "Active"}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSwitchProfile(item.id)}
                        className={styles.switchBtn}
                      >
                        {es ? "Usar perfil" : "Switch"}
                      </button>
                    )}

                    {profile.creatorProfiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveProfile(item.id)}
                        className={styles.iconDangerBtn}
                        aria-label={es ? "Eliminar perfil" : "Remove profile"}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Interactive 4-Network Connections */}
                <div className={styles.channelsBlock}>
                  <span className={styles.overline}>
                    {es
                      ? "Redes conectadas (clic para activar o pausar)"
                      : "Connected channels (click to toggle)"}
                  </span>
                  <div className={styles.channelPills}>
                    {ALL_CHANNELS.map((ch) => {
                      const connected = item.channels.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() =>
                            handleToggleChannelOnProfile(item.id, ch.id)
                          }
                          className={[
                            styles.channelChip,
                            connected ? styles.channelChipOn : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <PlatformMark platform={ch.id} size={15} />
                          <span>{ch.name}</span>
                          <span
                            className={[
                              styles.connDot,
                              connected ? styles.connDotOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}

          {canAddProfile && (
            <button
              type="button"
              onClick={() => {
                setProfileDrawerClosing(false);
                setProfileDrawerOpen(true);
              }}
              className={styles.addProfileTile}
            >
              <span className={styles.addTileIcon}>
                <Plus size={20} />
              </span>
              <strong>
                {es ? "Agregar otro perfil" : "Add another profile"}
              </strong>
              <span>
                {es
                  ? "Ideal para una cuenta Canvas de marca o tu segundo canal."
                  : "Great for a dedicated brand Canvas account or second channel."}
              </span>
            </button>
          )}
        </section>
      )}

      {/* ============================================================
          TAB 2: TEAM & CLEAR ACCESS PERMISSIONS
         ============================================================ */}
      {tab === "team" && (
        <div className={styles.teamStack}>
          {/* Safety Approval Control */}
          <button
            type="button"
            onClick={() => {
              const next = !requireApproval;
              setRequireApproval(next);
              toast.success(
                next
                  ? es
                    ? "Aprobación obligatoria activada"
                    : "Publish approval protection turned ON"
                  : es
                    ? "Publicación directa habilitada para Managers"
                    : "Direct publish enabled for Managers",
              );
            }}
            className={styles.approvalBanner}
          >
            <span className={styles.approvalIcon}>
              <ShieldCheck size={19} />
            </span>
            <div className={styles.approvalCopy}>
              <strong>
                {es
                  ? "Requerir mi aprobación antes de publicar"
                  : "Require my approval before anything goes live"}
              </strong>
              <span>
                {es
                  ? "Editores y managers preparan borradores, pero nada se publica sin tu clic."
                  : "Collaborators queue drafts and captions, nothing publishes until you approve."}
              </span>
            </div>
            <span
              className={[
                styles.toggleSwitch,
                requireApproval ? styles.toggleSwitchOn : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-hidden="true"
            />
          </button>

          {/* Crystal-Clear Role Permissions Reference */}
          <div className={styles.rolesGrid}>
            <article className={styles.roleCard}>
              <div className={styles.roleHead}>
                <h3>Editor</h3>
                <span className={styles.rolePill}>
                  {es ? "Solo borradores" : "Drafts only"}
                </span>
              </div>
              <ul className={styles.permList}>
                <li className={styles.permYes}>
                  <Check size={13} strokeWidth={2.8} />
                  <span>
                    {es
                      ? "Subir cortes de video y redactar captions"
                      : "Upload video cuts & write captions"}
                  </span>
                </li>
                <li className={styles.permYes}>
                  <Check size={13} strokeWidth={2.8} />
                  <span>
                    {es
                      ? "Proponer horarios en el calendario"
                      : "Suggest slots on Publish calendar"}
                  </span>
                </li>
                <li className={styles.permNo}>
                  <Lock size={12} />
                  <span>
                    {es
                      ? "Sin acceso a Pagos, Banco ni contratos"
                      : "No access to Payouts, Bank or contracts"}
                  </span>
                </li>
              </ul>
            </article>

            <article className={styles.roleCard}>
              <div className={styles.roleHead}>
                <h3>Manager</h3>
                <span className={styles.rolePillBlue}>
                  {es ? "Operación completa" : "Full operations"}
                </span>
              </div>
              <ul className={styles.permList}>
                <li className={styles.permYes}>
                  <Check size={13} strokeWidth={2.8} />
                  <span>
                    {es
                      ? "Programar, publicar y responder comentarios"
                      : "Schedule posts & reply to comments"}
                  </span>
                </li>
                <li className={styles.permYes}>
                  <Check size={13} strokeWidth={2.8} />
                  <span>
                    {es
                      ? "Postular a campañas de marcas con tu Media Kit"
                      : "Apply to Brand Deals with your Media Kit"}
                  </span>
                </li>
                <li className={styles.permNo}>
                  <Lock size={12} />
                  <span>
                    {es
                      ? "Nunca puede cambiar tu cuenta bancaria ni retirar fondos"
                      : "Never allowed to change bank or withdraw payouts"}
                  </span>
                </li>
              </ul>
            </article>
          </div>

          {/* Active Collaborators List */}
          <section className={styles.membersCard} aria-label="Collaborators">
            <div className={styles.membersHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "Personas con acceso" : "People with access"}
                </span>
                <h2>
                  {profile.creatorTeam.length}{" "}
                  {profile.creatorTeam.length === 1
                    ? es
                      ? "colaborador"
                      : "collaborator"
                    : es
                      ? "colaboradores"
                      : "collaborators"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setInviteDrawerClosing(false);
                  setInviteScopeIds(profile.creatorProfiles.map((p) => p.id));
                  setInviteDrawerOpen(true);
                }}
                className={styles.ghostBtn}
              >
                <UserPlus size={14} />
                <span>{es ? "Invitar" : "Invite"}</span>
              </button>
            </div>

            <div className={styles.membersList}>
              {profile.creatorTeam.map((member) => (
                <div key={member.id} className={styles.memberRow}>
                  <div className={styles.memberLead}>
                    <span className={styles.memberAvatar}>
                      {initials(member.name)}
                    </span>
                    <div className={styles.memberCopy}>
                      <div className={styles.memberNameRow}>
                        <strong>{member.name}</strong>
                        <span
                          className={[
                            styles.statusTag,
                            member.status === "Active"
                              ? styles.statusActive
                              : styles.statusPending,
                          ].join(" ")}
                        >
                          {member.status === "Active"
                            ? es
                              ? "Activo"
                              : "Active"
                            : es
                              ? "Invitado"
                              : "Invited"}
                        </span>
                      </div>
                      <span>
                        {member.email} · {profile.creatorProfiles.length}{" "}
                        {es ? "perfiles" : "profiles"}
                      </span>
                    </div>
                  </div>

                  <div className={styles.memberRight}>
                    <SegmentedControl
                      label={es ? "Rol de colaborador" : "Collaborator role"}
                      variant="studio"
                      size="sm"
                      value={member.role}
                      onChange={(nextRole) =>
                        handleChangeMemberRole(member.id, nextRole)
                      }
                      options={[
                        { value: "Editor" as const, label: "Editor" },
                        { value: "Manager" as const, label: "Manager" },
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id)}
                      className={styles.iconDangerBtn}
                      aria-label={es ? "Quitar acceso" : "Remove access"}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ============================================================
          TAB 3: CREATOR PLAN & 14-DAY TRIAL
         ============================================================ */}
      {tab === "plan" && (
        <section className={styles.plansGrid} aria-label="Creator plans">
          {PLANS.map((plan) => {
            const current = profile.creatorPlan === plan.id;
            return (
              <article
                key={plan.id}
                className={[
                  styles.planCard,
                  current ? styles.planCardCurrent : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className={styles.planHead}>
                  <h2>{plan.name}</h2>
                  {current && (
                    <span className={styles.activePill}>
                      <Check size={11} strokeWidth={3} />
                      <span>{es ? "Plan actual" : "Current"}</span>
                    </span>
                  )}
                </div>

                <div className={styles.planPriceRow}>
                  <strong>{plan.priceUsd}</strong>
                  <span>USD / {es ? "mes" : "mo"}</span>
                </div>

                <p className={styles.planDesc}>
                  {es ? plan.descEs : plan.descEn}
                </p>

                <ul className={styles.planPerks}>
                  {(es ? plan.perksEs : plan.perksEn).map((perk) => (
                    <li key={perk}>
                      <Check size={13} strokeWidth={2.8} />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={current}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={[
                    styles.planBtn,
                    current ? styles.planBtnCurrent : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {current
                    ? es
                      ? "14 días gratis activos"
                      : "14-day free trial active"
                    : es
                      ? "Probar 14 días gratis"
                      : "Start 14-day free trial"}
                </button>
              </article>
            );
          })}
        </section>
      )}

      {/* ============================================================
          SLIDE-OVER DRAWER: ADD NEW PROFILE
         ============================================================ */}
      {profileDrawerOpen && (
        <div
          className={[
            styles.drawerBackdrop,
            profileDrawerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-profile-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeProfileDrawer();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              profileDrawerClosing ? styles.drawerOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "Nuevo espacio" : "New profile"}
                </span>
                <h2 id="new-profile-title">
                  {es ? "Agregar perfil de creador" : "Add creator profile"}
                </h2>
              </div>
              <CloseButton
                onClick={closeProfileDrawer}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <form onSubmit={handleAddProfile} className={styles.drawerForm}>
              <div className={styles.drawerBody}>
                <div className={styles.field}>
                  <label htmlFor="np-name" className={styles.overline}>
                    {es ? "Nombre del perfil" : "Profile name"}
                  </label>
                  <input
                    id="np-name"
                    required
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="Parlate Canvas"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="np-handle" className={styles.overline}>
                    {es ? "Usuario (@handle)" : "Handle"}
                  </label>
                  <input
                    id="np-handle"
                    value={newProfileHandle}
                    onChange={(e) => setNewProfileHandle(e.target.value)}
                    placeholder="@parlate.creator"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <span className={styles.overline}>
                    {es ? "Tipo de cuenta" : "Profile type"}
                  </span>
                  <SegmentedControl
                    label={es ? "Tipo de perfil" : "Profile type"}
                    variant="studio"
                    size="sm"
                    fullWidth
                    value={newProfileKind}
                    onChange={setNewProfileKind}
                    options={[
                      {
                        value: "brand" as const,
                        label: "Brand Canvas",
                      },
                      {
                        value: "personal" as const,
                        label: es ? "Personal" : "Personal",
                      },
                    ]}
                  />
                </div>

                <div className={styles.field}>
                  <span className={styles.overline}>
                    {es ? "Redes a conectar" : "Networks to connect"}
                  </span>
                  <div className={styles.channelPills}>
                    {ALL_CHANNELS.map((ch) => {
                      const on = newProfileChannels.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() =>
                            setNewProfileChannels((prev) =>
                              prev.includes(ch.id)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== ch.id)
                                  : prev
                                : [...prev, ch.id],
                            )
                          }
                          className={[
                            styles.channelChip,
                            on ? styles.channelChipOn : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <PlatformMark platform={ch.id} size={15} />
                          <span>{ch.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={styles.drawerFoot}>
                <button type="submit" className={styles.drawerPrimaryBtn}>
                  <Plus size={15} className={styles.limeAccent} />
                  <span>{es ? "Crear perfil" : "Create profile"}</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* ============================================================
          SLIDE-OVER DRAWER: INVITE COLLABORATOR
         ============================================================ */}
      {inviteDrawerOpen && (
        <div
          className={[
            styles.drawerBackdrop,
            inviteDrawerClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-member-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeInviteDrawer();
          }}
        >
          <aside
            className={[
              styles.drawerPanel,
              inviteDrawerClosing ? styles.drawerOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.drawerHead}>
              <div>
                <span className={styles.overline}>
                  {es ? "Permisos del equipo" : "Team access"}
                </span>
                <h2 id="invite-member-title">
                  {es ? "Invitar colaborador" : "Invite collaborator"}
                </h2>
              </div>
              <CloseButton
                onClick={closeInviteDrawer}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <form onSubmit={handleInviteMember} className={styles.drawerForm}>
              <div className={styles.drawerBody}>
                <div className={styles.field}>
                  <label htmlFor="inv-name" className={styles.overline}>
                    {es ? "Nombre" : "Name"}
                  </label>
                  <input
                    id="inv-name"
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Sofía López"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="inv-email" className={styles.overline}>
                    {es ? "Correo electrónico" : "Email address"}
                  </label>
                  <input
                    id="inv-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="sofia@studio.com"
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <span className={styles.overline}>
                    {es ? "Nivel de acceso" : "Access level"}
                  </span>
                  <SegmentedControl
                    label={es ? "Nivel de acceso" : "Access level"}
                    variant="studio"
                    size="sm"
                    fullWidth
                    value={inviteRole}
                    onChange={setInviteRole}
                    options={[
                      { value: "Editor" as const, label: "Editor" },
                      { value: "Manager" as const, label: "Manager" },
                    ]}
                  />
                  <p className={styles.roleExplain}>
                    {inviteRole === "Editor"
                      ? es
                        ? "Puede subir cortes y preparar borradores. Nunca puede publicar sin tu aprobación ni ver tus pagos."
                        : "Can upload cuts and prepare drafts. Cannot publish without your approval or view payouts."
                      : es
                        ? "Puede publicar, responder comentarios y postular a campañas. Nunca puede cambiar tu cuenta bancaria."
                        : "Can publish, reply to comments, and apply to Brand Deals. Never allowed to edit bank details."}
                  </p>
                </div>

                <div className={styles.field}>
                  <span className={styles.overline}>
                    {es ? "Perfiles autorizados" : "Allowed profiles"}
                  </span>
                  <div className={styles.scopeChecks}>
                    {profile.creatorProfiles.map((p) => {
                      const on = inviteScopeIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setInviteScopeIds((prev) =>
                              prev.includes(p.id)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== p.id)
                                  : prev
                                : [...prev, p.id],
                            )
                          }
                          className={[
                            styles.scopeOption,
                            on ? styles.scopeOptionOn : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        >
                          <div>
                            <strong>{p.name}</strong>
                            <span>{p.handle}</span>
                          </div>
                          <span
                            className={[
                              styles.checkBadge,
                              on ? styles.checkBadgeOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <Check size={11} strokeWidth={3} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className={styles.drawerFoot}>
                <button type="submit" className={styles.drawerPrimaryBtn}>
                  <UserPlus size={15} className={styles.limeAccent} />
                  <span>{es ? "Enviar invitación" : "Send invite"}</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
