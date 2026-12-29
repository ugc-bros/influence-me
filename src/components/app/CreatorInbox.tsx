"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  Globe,
  Heart,
  Layers,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { useLocale } from "@/lib/i18n";
import {
  DEFAULT_WORKSPACE_PROFILE,
  readWorkspaceProfile,
  subscribeWorkspaceProfile,
  type CreatorSocialId,
} from "@/lib/workspace-preview";
import { PlatformMark } from "@/components/ui/PlatformIcons";
import { CloseButton, SegmentedControl } from "@/components/ui";
import styles from "./CreatorInbox.module.css";

type ChannelFilter = "all" | CreatorSocialId;
type InboxTab = "comments" | "bot";
type StatusFilter = "open" | "auto_sent" | "resolved" | "all";
type BotTone = "friendly" | "direct" | "playful";
type ChannelBotMode = "auto" | "review" | "off";
type TrainSource = "facts" | "brief" | "url";

interface BrandOption {
  id: string;
  name: string;
  initials: string;
  tagEn: string;
  tagEs: string;
  thumb: string;
  defaultLink: string;
  defaultCode: string;
  defaultKeywords: string[];
  briefFactsEn: string;
  briefFactsEs: string;
  defaultUrl: string;
}

interface NestedReply {
  id: string;
  authorType: "bot" | "creator" | "viewer";
  authorLabelEn: string;
  authorLabelEs: string;
  textEn: string;
  textEs: string;
  timeEn: string;
  timeEs: string;
  channelActionEn?: string;
  channelActionEs?: string;
}

interface CommentThread {
  id: string;
  platform: CreatorSocialId;
  kind: "comment" | "dm";
  author: string;
  initials: string;
  avatarTone: "blue" | "violet" | "emerald" | "amber" | "rose";
  brand: string;
  postTitleEn: string;
  postTitleEs: string;
  postThumb: string;
  postViews: string;
  postCommentsCount: number;
  timeShort: string;
  timeEn: string;
  timeEs: string;
  textEn: string;
  textEs: string;
  matchedKeyword?: string;
  liked?: boolean;
  resolved: boolean;
  replies: NestedReply[];
}

interface ChannelAutoConfig {
  id: CreatorSocialId;
  name: string;
  scopeEn: string;
  scopeEs: string;
  mode: ChannelBotMode;
  repliesWeek: number;
}

interface ProductKnowledge {
  id: string;
  brand: string;
  thumb: string;
  link: string;
  code: string;
  keywords: string[];
  factsEn: string;
  factsEs: string;
  enabled: boolean;
}

const CHANNELS: readonly { id: CreatorSocialId; name: string }[] = [
  { id: "tiktok", name: "TikTok" },
  { id: "instagram", name: "Instagram" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
];

const INITIAL_CHANNEL_AUTO: ChannelAutoConfig[] = [
  {
    id: "instagram",
    name: "Instagram",
    scopeEn: "Comments & Auto-DM",
    scopeEs: "Comentarios y Auto-DM",
    mode: "auto",
    repliesWeek: 48,
  },
  {
    id: "tiktok",
    name: "TikTok",
    scopeEn: "Video comments",
    scopeEs: "Comentarios en videos",
    mode: "review",
    repliesWeek: 24,
  },
  {
    id: "youtube",
    name: "YouTube",
    scopeEn: "Shorts comments",
    scopeEs: "Comentarios en Shorts",
    mode: "review",
    repliesWeek: 16,
  },
  {
    id: "facebook",
    name: "Facebook",
    scopeEn: "Reels & Messenger",
    scopeEs: "Reels y Messenger",
    mode: "auto",
    repliesWeek: 12,
  },
];

const INITIAL_PRODUCTS: ProductKnowledge[] = [
  {
    id: "pk-kora",
    brand: "Kora Fit",
    thumb: "/creators/reel-fitness.jpg",
    link: "onset.so/daniela-ugc/kora-fit",
    code: "DANIELA15",
    keywords: ["LINK", "MAT", "ANDROID", "STRETCH"],
    factsEn:
      "5-minute post-run recovery & mobility routines. Works on both iOS & Android with a 14-day free trial.",
    factsEs:
      "Rutinas de movilidad y recuperación de 5 min post-carrera. Funciona en iOS y Android con 14 días gratis.",
    enabled: true,
  },
  {
    id: "pk-orbit",
    brand: "Orbit Notes",
    thumb: "/creators/reel-productivity.jpg",
    link: "onset.so/daniela-ugc/orbit",
    code: "ORBITDANI",
    keywords: ["APP", "OFFLINE", "LECTURES", "NOTES"],
    factsEn:
      "Records voice lectures 100% offline and turns them into organized study summaries & flashcards once back online.",
    factsEs:
      "Graba clases por voz 100% sin internet y las convierte en resúmenes y tarjetas de estudio al reconectarte.",
    enabled: true,
  },
  {
    id: "pk-luma",
    brand: "Luma Glow",
    thumb: "/creators/reel-skincare.jpg",
    link: "onset.so/daniela-ugc/luma-spf",
    code: "DANIELA15",
    keywords: ["INFO", "SPF", "PILL", "CODE"],
    factsEn:
      "Invisible mineral SPF 50 with zero white cast and zero pilling under foundation. Ships across Mexico & US.",
    factsEs:
      "Bloqueador mineral SPF 50 invisible, cero efecto blanco y cero rollitos bajo la base. Envío a MX y US.",
    enabled: true,
  },
];

const INITIAL_THREADS: CommentThread[] = [
  {
    id: "cm-1",
    platform: "youtube",
    kind: "comment",
    author: "@mateo.study",
    initials: "MS",
    avatarTone: "violet",
    brand: "Orbit Notes",
    postTitleEn: "3 study hacks for messy voice notes",
    postTitleEs: "3 trucos de estudio con notas de voz",
    postThumb: "/creators/reel-productivity.jpg",
    postViews: "31.2K",
    postCommentsCount: 14,
    timeShort: "14m",
    timeEn: "14m ago",
    timeEs: "Hace 14 min",
    textEn: "Wait does Orbit Notes actually work offline during lectures too?",
    textEs: "Oye, ¿Orbit Notes de verdad funciona sin internet durante clase?",
    resolved: false,
    replies: [],
  },
  {
    id: "cm-2",
    platform: "instagram",
    kind: "dm",
    author: "@valeria.mx",
    initials: "VM",
    avatarTone: "rose",
    brand: "Luma Glow",
    postTitleEn: "Morning SPF routine + Auto-DM keyword",
    postTitleEs: "Rutina SPF de mañana + Auto-DM",
    postThumb: "/creators/reel-skincare.jpg",
    postViews: "54.1K",
    postCommentsCount: 29,
    timeShort: "32m",
    timeEn: "32m ago",
    timeEs: "Hace 32 min",
    textEn: "Does the mineral SPF pill under foundation? Also do you have a code?",
    textEs: "¿El bloqueador mineral hace rollitos con base? ¿Tienes código?",
    matchedKeyword: "SPF",
    resolved: false,
    replies: [],
  },
  {
    id: "cm-3",
    platform: "tiktok",
    kind: "comment",
    author: "@diego.runs",
    initials: "DR",
    avatarTone: "amber",
    brand: "Kora Fit",
    postTitleEn: "Morning mobility myth bust (3s hook)",
    postTitleEs: "Mito de movilidad matutina (hook 3 s)",
    postThumb: "/creators/reel-fitness.jpg",
    postViews: "82.4K",
    postCommentsCount: 41,
    timeShort: "49m",
    timeEn: "49m ago",
    timeEs: "Hace 49 min",
    textEn: "Is Kora Fit available on Android or iPhone only?",
    textEs: "¿Kora Fit está disponible para Android o solo iPhone?",
    resolved: false,
    replies: [],
  },
  {
    id: "cm-4",
    platform: "instagram",
    kind: "comment",
    author: "@camila.fit",
    initials: "CF",
    avatarTone: "blue",
    brand: "Kora Fit",
    postTitleEn: "Post-run recovery stretch routine",
    postTitleEs: "Rutina de estiramiento post-carrera",
    postThumb: "/creators/reel-fitness.jpg",
    postViews: "24.6K",
    postCommentsCount: 18,
    timeShort: "1h",
    timeEn: "1h ago",
    timeEs: "Hace 1 h",
    textEn: "LINK! What recovery app are you using in this reel?",
    textEs: "LINK! ¿Qué app de recuperación usas en este reel?",
    matchedKeyword: "LINK",
    liked: true,
    resolved: false,
    replies: [
      {
        id: "r-4a",
        authorType: "bot",
        authorLabelEn: "Onset Bot · Auto-DM",
        authorLabelEs: "Bot Onset · Auto-DM",
        textEn:
          "Hey! Just sent the Kora Fit link straight to your DMs. 5-minute post-run routines + 14-day free trial with code DANIELA15.",
        textEs:
          "¡Hola! Te mandé el link de Kora Fit directo por DM. Rutinas de 5 min post-carrera y 14 días gratis con código DANIELA15.",
        timeEn: "1h ago",
        timeEs: "Hace 1 h",
        channelActionEn: "Auto-replied publicly + sent IG DM",
        channelActionEs: "Respondido en comentario + DM enviado",
      },
      {
        id: "r-4b",
        authorType: "viewer",
        authorLabelEn: "@camila.fit",
        authorLabelEs: "@camila.fit",
        textEn: "Got it, thank you!!",
        textEs: "¡Listo, ya me llegó, gracias!!",
        timeEn: "54m ago",
        timeEs: "Hace 54 min",
      },
    ],
  },
  {
    id: "cm-5",
    platform: "facebook",
    kind: "comment",
    author: "@laura.wellness",
    initials: "LW",
    avatarTone: "emerald",
    brand: "Luma Glow",
    postTitleEn: "Glass skin SPF layering test",
    postTitleEs: "Prueba SPF efecto glass skin",
    postThumb: "/creators/reel-skincare.jpg",
    postViews: "16.5K",
    postCommentsCount: 9,
    timeShort: "2h",
    timeEn: "2h ago",
    timeEs: "Hace 2 h",
    textEn: "INFO please! Where can I order it in Mexico?",
    textEs: "INFO porfa, ¿dónde lo puedo pedir en México?",
    matchedKeyword: "INFO",
    liked: true,
    resolved: true,
    replies: [
      {
        id: "r-5a",
        authorType: "bot",
        authorLabelEn: "Onset Bot · Messenger",
        authorLabelEs: "Bot Onset · Messenger",
        textEn:
          "Sent you the Luma Glow link via Messenger! They ship across Mexico & US, and code DANIELA15 gives you 15% off.",
        textEs:
          "¡Te envié el link de Luma Glow por Messenger! Hacen envíos a todo México y con DANIELA15 tienes 15% off.",
        timeEn: "2h ago",
        timeEs: "Hace 2 h",
        channelActionEn: "Auto-replied + sent Messenger link",
        channelActionEs: "Respondido + enlace en Messenger",
      },
    ],
  },
];

const SAVED_TEMPLATES = [
  {
    id: "tpl-link",
    labelEn: "Link in DM",
    labelEs: "Link por DM",
    textEn: "Just sent the direct link straight to your DMs!",
    textEs: "¡Te acabo de mandar el link directo por mensaje privado!",
  },
  {
    id: "tpl-code",
    labelEn: "Code 15%",
    labelEs: "Código 15%",
    textEn: "Use code DANIELA15 for 15% off through the link in my bio.",
    textEs: "Usa mi código DANIELA15 para 15% de descuento desde el link en mi bio.",
  },
  {
    id: "tpl-thanks",
    labelEn: "Thanks",
    labelEs: "Gracias",
    textEn: "Thank you so much for watching! Let me know if you try it out.",
    textEs: "¡Muchas gracias por verlo! Cuéntame qué tal te funciona si lo pruebas.",
  },
] as const;

const KEYWORD_SUGGESTIONS = ["LINK", "INFO", "CODE", "APP", "PRICE", "DM"] as const;

const CAMPAIGN_BRAND_PRESETS: readonly BrandOption[] = [
  {
    id: "brand-parlate",
    name: "Parlate",
    initials: "PA",
    tagEn: "Brand campaign",
    tagEs: "Campaña de marca",
    thumb: "/creators/reel-productivity.jpg",
    defaultLink: "onset.so/daniela-ugc/parlate",
    defaultCode: "PARLATE15",
    defaultKeywords: ["LINK", "APP", "INFO"],
    briefFactsEn:
      "Voice AI meeting & lecture recap app. Summarizes notes in 10 seconds on iOS & Mac with a 14-day free trial.",
    briefFactsEs:
      "App de notas por voz con IA. Resume juntas y clases en 10 segundos en iOS y Mac con 14 días gratis.",
    defaultUrl: "https://parlate.app",
  },
  {
    id: "brand-orbit",
    name: "Orbit Notes",
    initials: "ON",
    tagEn: "Brand campaign",
    tagEs: "Campaña de marca",
    thumb: "/creators/reel-productivity.jpg",
    defaultLink: "onset.so/daniela-ugc/orbit",
    defaultCode: "ORBITDANI",
    defaultKeywords: ["APP", "INFO", "LINK"],
    briefFactsEn:
      "Works 100% offline during lectures and converts voice recordings into clean flashcards and study summaries.",
    briefFactsEs:
      "Funciona 100% sin internet en clase y convierte grabaciones de voz en tarjetas y resúmenes de estudio.",
    defaultUrl: "https://orbitnotes.app",
  },
  {
    id: "brand-luma",
    name: "Luma Glow",
    initials: "LG",
    tagEn: "Brand campaign",
    tagEs: "Campaña de marca",
    thumb: "/creators/reel-skincare.jpg",
    defaultLink: "onset.so/daniela-ugc/luma-spf",
    defaultCode: "DANIELA15",
    defaultKeywords: ["INFO", "CODE", "LINK"],
    briefFactsEn:
      "Invisible mineral SPF 50 with zero white cast and zero pilling under makeup. Ships across Mexico & US.",
    briefFactsEs:
      "Bloqueador mineral SPF 50 invisible, cero efecto blanco y no hace rollitos bajo el maquillaje. Envío a MX y US.",
    defaultUrl: "https://lumaglow.co",
  },
];

function useWorkspaceProfile() {
  return useSyncExternalStore(
    subscribeWorkspaceProfile,
    readWorkspaceProfile,
    () => DEFAULT_WORKSPACE_PROFILE,
  );
}

function generateBotReplyFromKnowledge(
  question: string,
  brandHint: string | null,
  products: ProductKnowledge[],
  tone: BotTone,
  channelBioLink: string,
  defaultCode: string,
  es: boolean,
  variant = 0,
): { text: string; matchedBrand: string | null } {
  const q = question.toLowerCase();
  const matchedProduct =
    products.find(
      (p) =>
        p.enabled &&
        (brandHint === p.brand ||
          q.includes(p.brand.toLowerCase()) ||
          p.keywords.some((kw) => q.includes(kw.toLowerCase()))),
    ) ??
    products.find((p) => p.enabled && brandHint === p.brand) ??
    null;

  const altTone: BotTone =
    variant % 3 === 1
      ? "direct"
      : variant % 3 === 2
        ? "playful"
        : tone;

  const opener =
    altTone === "playful"
      ? es
        ? "¡Hola! Qué buena pregunta: "
        : "Hey! Love this question: "
      : altTone === "direct"
        ? ""
        : es
          ? "¡Hola! "
          : "Hey! ";

  if (matchedProduct) {
    const facts = es ? matchedProduct.factsEs : matchedProduct.factsEn;
    const codePart = matchedProduct.code
      ? es
        ? ` Usa mi código ${matchedProduct.code}`
        : ` Use code ${matchedProduct.code}`
      : "";
    const linkPart = es
      ? ` · Link: ${matchedProduct.link}`
      : ` · Link: ${matchedProduct.link}`;
    return {
      text: `${opener}${facts}${codePart}${linkPart}`,
      matchedBrand: matchedProduct.brand,
    };
  }

  return {
    text: es
      ? `${opener}Todos mis links y código (${defaultCode}) están en ${channelBioLink}.`
      : `${opener}All my product links and code (${defaultCode}) are right at ${channelBioLink}.`,
    matchedBrand: null,
  };
}

export function CreatorInbox() {
  const profile = useWorkspaceProfile();
  const [locale] = useLocale();
  const es = locale === "es";

  const nextIdRef = useRef(1);
  const [tab, setTab] = useState<InboxTab>("comments");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const channelPickerRef = useRef<HTMLDivElement>(null);

  // Metricool Dual-Pane Comments State
  const [threads, setThreads] = useState<CommentThread[]>(INITIAL_THREADS);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(INITIAL_THREADS[0].id);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [draftInput, setDraftInput] = useState("");
  const [variantByThread, setVariantByThread] = useState<Record<string, number>>(
    {},
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Per-Channel Bot Modes (Auto-send vs Review first vs Off)
  const [channelConfigs, setChannelConfigs] = useState<ChannelAutoConfig[]>(
    INITIAL_CHANNEL_AUTO,
  );

  // Channel & Product Knowledge Base
  const [botTone, setBotTone] = useState<BotTone>("friendly");
  const [channelBioLink, setChannelBioLink] = useState(
    `onset.so/${profile.creatorHandle}`,
  );
  const [defaultCode, setDefaultCode] = useState("DANIELA15");
  const [channelRules, setChannelRules] = useState(
    "Keep answers concise, warm, and natural. Never invent pricing; if unsure, share the link in bio.",
  );
  const [products, setProducts] =
    useState<ProductKnowledge[]>(INITIAL_PRODUCTS);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Live Bot Tester
  const [simChannel, setSimChannel] = useState<CreatorSocialId>("instagram");
  const [simQuestion, setSimQuestion] = useState(
    "Does Orbit Notes work offline during lectures?",
  );

  // Train Brand Knowledge Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productModalClosing, setProductModalClosing] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState<string>("brand-parlate");
  const [customBrandName, setCustomBrandName] = useState("");
  const [trainSource, setTrainSource] = useState<TrainSource>("brief");
  const [newProdLink, setNewProdLink] = useState("onset.so/daniela-ugc/parlate");
  const [newProdCode, setNewProdCode] = useState("PARLATE15");
  const [newProdKeywords, setNewProdKeywords] = useState<string[]>([
    "LINK",
    "APP",
    "INFO",
  ]);
  const [newProdUrl, setNewProdUrl] = useState("https://parlate.app");
  const [newProdFacts, setNewProdFacts] = useState("");

  const brandOptions = useMemo<BrandOption[]>(() => {
    const fromProfiles: BrandOption[] = profile.creatorProfiles.map((cp) => {
      const words = cp.name.trim().split(/\s+/);
      const initials =
        words.length >= 2
          ? `${words[0][0]}${words[1][0]}`.toUpperCase()
          : cp.name.slice(0, 2).toUpperCase();
      const slug = cp.handle.replace(/^@/, "");
      const isPersonal = cp.kind === "personal";
      return {
        id: `prof-${cp.id}`,
        name: cp.name,
        initials,
        tagEn: isPersonal ? "Personal brand" : "Brand channel",
        tagEs: isPersonal ? "Marca personal" : "Canal de marca",
        thumb: isPersonal
          ? "/creators/reel-skincare.jpg"
          : "/creators/reel-fitness.jpg",
        defaultLink: `onset.so/${slug}`,
        defaultCode: defaultCode,
        defaultKeywords: isPersonal
          ? ["LINK", "INFO", "DM"]
          : ["LINK", "CODE", "APP"],
        briefFactsEn: isPersonal
          ? `Personal creator channel for ${cp.name} (${cp.handle}). Answers collaboration inquiries, media kit requests, and links in bio.`
          : `Dedicated brand channel for ${cp.name} (${cp.handle}). 5-minute daily recovery routines, iOS & Android app with 14-day free trial.`,
        briefFactsEs: isPersonal
          ? `Marca personal de ${cp.name} (${cp.handle}). Responde dudas de colaboraciones, media kit y enlaces en bio.`
          : `Canal oficial de marca ${cp.name} (${cp.handle}). Rutinas diarias de recuperación de 5 min en iOS y Android con 14 días gratis.`,
        defaultUrl: `https://onset.so/${slug}`,
      };
    });

    return [...fromProfiles, ...CAMPAIGN_BRAND_PRESETS];
  }, [profile.creatorProfiles, defaultCode]);

  const activeModalBrand =
    selectedBrandId === "custom"
      ? null
      : (brandOptions.find((b) => b.id === selectedBrandId) ?? brandOptions[0]);

  function openTrainModal(initialBrandId?: string) {
    const target =
      brandOptions.find((b) => b.id === initialBrandId) ??
      brandOptions.find((b) => b.id === "brand-parlate") ??
      brandOptions[0];
    if (target) {
      setSelectedBrandId(target.id);
      setNewProdLink(target.defaultLink);
      setNewProdCode(target.defaultCode);
      setNewProdKeywords(target.defaultKeywords);
      setNewProdUrl(target.defaultUrl);
      setNewProdFacts("");
    }
    setTrainSource("brief");
    setCustomBrandName("");
    setProductModalClosing(false);
    setProductModalOpen(true);
  }

  function handleSelectModalBrand(id: string) {
    setSelectedBrandId(id);
    if (id === "custom") {
      setNewProdLink("");
      setNewProdCode(defaultCode);
      setNewProdKeywords(["LINK", "INFO"]);
      setNewProdUrl("");
      setNewProdFacts("");
      return;
    }
    const found = brandOptions.find((b) => b.id === id);
    if (found) {
      setNewProdLink(found.defaultLink);
      setNewProdCode(found.defaultCode);
      setNewProdKeywords(found.defaultKeywords);
      setNewProdUrl(found.defaultUrl);
      if (trainSource === "brief") {
        setNewProdFacts(es ? found.briefFactsEs : found.briefFactsEn);
      }
    }
  }

  function toggleModalKeyword(kw: string) {
    setNewProdKeywords((prev) =>
      prev.includes(kw) ? prev.filter((k) => k !== kw) : [...prev, kw],
    );
  }

  function autofillFromBrief() {
    if (!activeModalBrand) return;
    setNewProdFacts(
      es ? activeModalBrand.briefFactsEs : activeModalBrand.briefFactsEn,
    );
    setNewProdLink(activeModalBrand.defaultLink);
    setNewProdCode(activeModalBrand.defaultCode);
    setNewProdKeywords(activeModalBrand.defaultKeywords);
  }

  function notify(msg: string) {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  }

  function closeProductModal() {
    if (!productModalOpen || productModalClosing) return;
    setProductModalClosing(true);
    window.setTimeout(() => {
      setProductModalOpen(false);
      setProductModalClosing(false);
    }, 180);
  }

  useEffect(() => {
    if (!channelPickerOpen) return;
    function onPointer(e: PointerEvent) {
      if (!channelPickerRef.current?.contains(e.target as Node)) {
        setChannelPickerOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setChannelPickerOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [channelPickerOpen]);

  useEffect(() => {
    if (!productModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setProductModalClosing(true);
        window.setTimeout(() => {
          setProductModalOpen(false);
          setProductModalClosing(false);
        }, 180);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [productModalOpen]);

  const channelScopedThreads = useMemo(
    () =>
      channelFilter === "all"
        ? threads
        : threads.filter((t) => t.platform === channelFilter),
    [threads, channelFilter],
  );

  const pendingAiThreads = useMemo(
    () =>
      channelScopedThreads.filter(
        (t) =>
          !t.resolved &&
          !t.replies.some(
            (r) => r.authorType === "bot" || r.authorType === "creator",
          ),
      ),
    [channelScopedThreads],
  );

  const openCount = channelScopedThreads.filter((t) => !t.resolved).length;
  const autoSentCount = channelScopedThreads.filter((t) =>
    t.replies.some((r) => r.authorType === "bot"),
  ).length;
  const resolvedCount = channelScopedThreads.filter((t) => t.resolved).length;

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channelScopedThreads.filter((t) => {
      if (statusFilter === "open" && t.resolved) return false;
      if (
        statusFilter === "auto_sent" &&
        !t.replies.some((r) => r.authorType === "bot")
      ) {
        return false;
      }
      if (statusFilter === "resolved" && !t.resolved) return false;
      if (q) {
        const hay = `${t.author} ${t.brand} ${t.postTitleEn} ${t.postTitleEs} ${t.textEn} ${t.textEs}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [channelScopedThreads, statusFilter, searchQuery]);

  const activeThread =
    filteredThreads.find((t) => t.id === selectedId) ??
    filteredThreads[0] ??
    null;

  const activeChannelObj =
    channelFilter === "all"
      ? null
      : (CHANNELS.find((c) => c.id === channelFilter) ?? null);

  const activeThreadChannelCfg = activeThread
    ? (channelConfigs.find((c) => c.id === activeThread.platform) ?? null)
    : null;

  const activeChannelsOnCount = channelConfigs.filter(
    (c) => c.mode !== "off",
  ).length;
  const allChannelsAuto = channelConfigs.every((c) => c.mode === "auto");

  const activeAiDraft = useMemo(() => {
    if (!activeThread) return null;
    const alreadyAnswered = activeThread.replies.some(
      (r) => r.authorType === "bot" || r.authorType === "creator",
    );
    if (alreadyAnswered || activeThread.resolved) return null;
    return generateBotReplyFromKnowledge(
      es ? activeThread.textEs : activeThread.textEn,
      activeThread.brand,
      products,
      botTone,
      channelBioLink,
      defaultCode,
      es,
      variantByThread[activeThread.id] ?? 0,
    );
  }, [
    activeThread,
    es,
    products,
    botTone,
    channelBioLink,
    defaultCode,
    variantByThread,
  ]);

  function selectThread(id: string) {
    setSelectedId(id);
    setDraftInput("");
    setMobileShowThread(true);
  }

  function advanceToNextOpen(currentId: string) {
    if (statusFilter !== "open") return;
    const idx = filteredThreads.findIndex((t) => t.id === currentId);
    const next = filteredThreads[idx + 1] ?? filteredThreads[idx - 1];
    if (next) setSelectedId(next.id);
  }

  function approveAiDraftForThread(thread: CommentThread, text: string) {
    nextIdRef.current += 1;
    const reply: NestedReply = {
      id: `rep-ai-${nextIdRef.current}`,
      authorType: "bot",
      authorLabelEn: "Onset Bot · Approved",
      authorLabelEs: "Bot Onset · Aprobado",
      textEn: text,
      textEs: text,
      timeEn: "Just now",
      timeEs: "Ahora",
      channelActionEn:
        thread.kind === "dm"
          ? "Sent via direct message"
          : "Published as comment reply",
      channelActionEs:
        thread.kind === "dm"
          ? "Enviado por mensaje directo"
          : "Publicado como respuesta",
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === thread.id
          ? { ...t, resolved: true, replies: [...t.replies, reply] }
          : t,
      ),
    );
    advanceToNextOpen(thread.id);
    notify(
      es
        ? `Respuesta IA enviada a ${thread.author}`
        : `AI reply posted to ${thread.author}`,
    );
  }

  function approveAllPendingAi() {
    if (pendingAiThreads.length === 0) return;
    const count = pendingAiThreads.length;
    const pendingIds = new Set(pendingAiThreads.map((t) => t.id));

    setThreads((prev) =>
      prev.map((t) => {
        if (!pendingIds.has(t.id)) return t;
        nextIdRef.current += 1;
        const generated = generateBotReplyFromKnowledge(
          es ? t.textEs : t.textEn,
          t.brand,
          products,
          botTone,
          channelBioLink,
          defaultCode,
          es,
          variantByThread[t.id] ?? 0,
        );
        return {
          ...t,
          resolved: true,
          replies: [
            ...t.replies,
            {
              id: `rep-batch-${nextIdRef.current}`,
              authorType: "bot",
              authorLabelEn: "Onset Bot · Batch approved",
              authorLabelEs: "Bot Onset · Aprobado en lote",
              textEn: generated.text,
              textEs: generated.text,
              timeEn: "Just now",
              timeEs: "Ahora",
              channelActionEn:
                t.kind === "dm"
                  ? "Sent via DM"
                  : "Published to thread",
              channelActionEs:
                t.kind === "dm"
                  ? "Enviado por DM"
                  : "Publicado en el hilo",
            },
          ],
        };
      }),
    );

    notify(
      es
        ? `${count} respuestas IA publicadas en 1 clic`
        : `${count} AI replies published in 1 click`,
    );
  }

  function sendManualReply(resolveAfter: boolean) {
    if (!activeThread) return;
    const text = draftInput.trim();
    if (!text) return;
    nextIdRef.current += 1;
    const reply: NestedReply = {
      id: `rep-man-${nextIdRef.current}`,
      authorType: "creator",
      authorLabelEn: "You",
      authorLabelEs: "Tú",
      textEn: text,
      textEs: text,
      timeEn: "Just now",
      timeEs: "Ahora",
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              resolved: resolveAfter ? true : t.resolved,
              replies: [...t.replies, reply],
            }
          : t,
      ),
    );
    setDraftInput("");
    if (resolveAfter) advanceToNextOpen(activeThread.id);
    notify(
      resolveAfter
        ? es
          ? "Respuesta publicada y resuelta"
          : "Reply posted & resolved"
        : es
          ? "Respuesta publicada"
          : "Reply posted",
    );
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    sendManualReply(false);
  }

  function handleInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendManualReply(false);
    }
  }

  function toggleLike(id: string) {
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, liked: !t.liked } : t)),
    );
  }

  function toggleResolved(id: string) {
    const target = threads.find((t) => t.id === id);
    if (!target) return;
    const next = !target.resolved;
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, resolved: next } : t)),
    );
    if (next) advanceToNextOpen(id);
    notify(
      next
        ? es
          ? "Comentario resuelto"
          : "Marked resolved"
        : es
          ? "Comentario reabierto"
          : "Reopened",
    );
  }

  function setChannelMode(id: CreatorSocialId, mode: ChannelBotMode) {
    setChannelConfigs((prev) =>
      prev.map((c) => (c.id === id ? { ...c, mode } : c)),
    );
    const ch = channelConfigs.find((c) => c.id === id);
    if (ch) {
      const label =
        mode === "auto"
          ? es
            ? "Auto-envío activo"
            : "Autopilot ON"
          : mode === "review"
            ? es
              ? "Modo borrador IA (1 clic)"
              : "1-click AI draft review"
            : es
              ? "Bot pausado"
              : "Bot paused";
      notify(`${ch.name} · ${label}`);
    }
  }

  function toggleAllChannelsAutopilot() {
    const nextMode: ChannelBotMode = allChannelsAuto ? "review" : "auto";
    setChannelConfigs((prev) => prev.map((c) => ({ ...c, mode: nextMode })));
    notify(
      nextMode === "auto"
        ? es
          ? "Auto-envío activado en los 4 canales"
          : "Autopilot enabled on all 4 channels"
        : es
          ? "Canales cambiados a revisión en 1 clic"
          : "Channels switched to 1-click AI review",
    );
  }

  function updateProductField(id: string, patch: Partial<ProductKnowledge>) {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  }

  function deleteProduct(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    if (editingProductId === id) setEditingProductId(null);
    notify(es ? "Producto eliminado del bot" : "Product removed from bot");
  }

  function handleAddProduct(e: FormEvent) {
    e.preventDefault();
    const brand =
      selectedBrandId === "custom"
        ? customBrandName.trim()
        : (activeModalBrand?.name ?? "");
    if (!brand) return;
    nextIdRef.current += 1;
    const kws = newProdKeywords.length > 0 ? newProdKeywords : ["LINK", "INFO"];
    const fallbackFactsEn =
      trainSource === "url" && newProdUrl.trim()
        ? `Synced automatically from ${newProdUrl.trim()}. Answers product FAQs and shares your creator code.`
        : activeModalBrand?.briefFactsEn ||
          `Official ${brand} details and creator link.`;
    const fallbackFactsEs =
      trainSource === "url" && newProdUrl.trim()
        ? `Sincronizado desde ${newProdUrl.trim()}. Responde FAQs del producto y comparte tu código.`
        : activeModalBrand?.briefFactsEs ||
          `Información oficial de ${brand} y enlace de creador.`;
    const created: ProductKnowledge = {
      id: `pk-new-${nextIdRef.current}`,
      brand,
      thumb: activeModalBrand?.thumb ?? "/creators/reel-fitness.jpg",
      link:
        newProdLink.trim() ||
        `onset.so/${profile.creatorHandle}/${brand.toLowerCase().replace(/\s+/g, "-")}`,
      code: newProdCode.trim().toUpperCase() || defaultCode,
      keywords: kws,
      factsEn: newProdFacts.trim() || fallbackFactsEn,
      factsEs: newProdFacts.trim() || fallbackFactsEs,
      enabled: true,
    };
    setProducts((prev) => [
      created,
      ...prev.filter((p) => p.brand.toLowerCase() !== brand.toLowerCase()),
    ]);
    setCustomBrandName("");
    setNewProdFacts("");
    closeProductModal();
    notify(
      es
        ? `Bot entrenado con la información de ${brand}`
        : `Bot trained with ${brand} knowledge`,
    );
  }

  const simulatedResult = useMemo(
    () =>
      generateBotReplyFromKnowledge(
        simQuestion,
        null,
        products,
        botTone,
        channelBioLink,
        defaultCode,
        es,
      ),
    [simQuestion, products, botTone, channelBioLink, defaultCode, es],
  );

  const simChannelMode =
    channelConfigs.find((c) => c.id === simChannel)?.mode ?? "off";

  return (
    <div className={styles.page}>
      {/* Clean Single-Row Studio Header */}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{es ? "Comentarios y Bot" : "Inbox"}</h1>
          <p className={styles.headerSub}>
            <span className={styles.headerHandle}>@{profile.creatorHandle}</span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.headerMetric}>
              <strong>{openCount}</strong> {es ? "abiertos" : "open"}
            </span>
            <span className={styles.metaDot} aria-hidden="true">
              ·
            </span>
            <span className={styles.headerMetric}>
              <strong>
                {activeChannelsOnCount}/{channelConfigs.length}
              </strong>{" "}
              {es ? "canales con bot activo" : "channels with bot active"}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          {/* Animated Channel Picker */}
          <div ref={channelPickerRef} className={styles.channelPickerWrap}>
            <button
              type="button"
              className={styles.channelPickerBtn}
              aria-haspopup="listbox"
              aria-expanded={channelPickerOpen}
              aria-label={es ? "Filtrar por red" : "Filter by channel"}
              onClick={() => setChannelPickerOpen((v) => !v)}
            >
              {activeChannelObj ? (
                <PlatformMark platform={activeChannelObj.id} size={16} />
              ) : (
                <Layers
                  size={15}
                  className={styles.allIcon}
                  aria-hidden="true"
                />
              )}
              <span>
                {activeChannelObj
                  ? activeChannelObj.name
                  : es
                    ? "Todas las redes"
                    : "All channels"}
              </span>
              <span className={styles.pickerCount}>{openCount}</span>
              <ChevronDown
                size={14}
                className={styles.pickerChevron}
                aria-hidden="true"
              />
            </button>

            <div
              role="listbox"
              aria-label={es ? "Canales" : "Channels"}
              className={styles.channelPickerMenu}
              hidden={!channelPickerOpen}
              inert={!channelPickerOpen}
            >
              <button
                type="button"
                role="option"
                aria-selected={channelFilter === "all"}
                onClick={() => {
                  setChannelFilter("all");
                  setChannelPickerOpen(false);
                }}
                className={[
                  styles.pickerOption,
                  channelFilter === "all" ? styles.pickerOptionActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <span className={styles.pickerOptionLeft}>
                  <span className={styles.pickerOptionIcon}>
                    <Layers size={15} aria-hidden="true" />
                  </span>
                  <span>{es ? "Todas las redes" : "All channels"}</span>
                </span>
                <span className={styles.pickerOptionRight}>
                  <span className={styles.pickerOptionBadge}>
                    {threads.filter((t) => !t.resolved).length}
                  </span>
                  {channelFilter === "all" && (
                    <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                  )}
                </span>
              </button>

              <div className={styles.pickerDivider} role="separator" />

              {CHANNELS.map((ch) => {
                const active = channelFilter === ch.id;
                const count = threads.filter(
                  (t) => !t.resolved && t.platform === ch.id,
                ).length;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setChannelFilter(ch.id);
                      setChannelPickerOpen(false);
                    }}
                    className={[
                      styles.pickerOption,
                      active ? styles.pickerOptionActive : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.pickerOptionLeft}>
                      <PlatformMark platform={ch.id} size={18} />
                      <span>{ch.name}</span>
                    </span>
                    <span className={styles.pickerOptionRight}>
                      <span className={styles.pickerOptionBadge}>{count}</span>
                      {active && (
                        <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reusable Animated Comments vs Auto-Reply Bot Switch */}
          <SegmentedControl
            label={es ? "Modo de Inbox" : "Inbox view"}
            variant="studio"
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "comments" as const,
                label: es ? "Comentarios" : "Comments",
                icon: <MessageSquareText size={14} />,
              },
              {
                value: "bot" as const,
                label: es ? "Bot automático" : "Auto-Reply Bot",
                icon: <Bot size={14} />,
              },
            ]}
          />

          <button
            type="button"
            onClick={() => {
              setTab("bot");
              openTrainModal();
            }}
            className={styles.primaryBtn}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>{es ? "Entrenar marca" : "Train brand"}</span>
          </button>
        </div>
      </header>

      {/* ============================================================
          TAB 1: METRICOOL DUAL-PANE COMMENTS STUDIO
          (Post Preview + Nested Comment Thread + 1-Click AI Approval)
         ============================================================ */}
      {tab === "comments" ? (
        <section
          className={[
            styles.metricoolShell,
            mobileShowThread ? styles.mobileThreadOpen : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-label={es ? "Comentarios por publicación" : "Comments inbox"}
        >
          {/* LEFT PANE: Compact Metricool Queue + 1-Click Batch AI Bar */}
          <aside className={styles.queuePane}>
            <div className={styles.queueTop}>
              <SegmentedControl
                label={es ? "Estado de comentarios" : "Comment status"}
                variant="studio"
                size="sm"
                fullWidth
                role="tablist"
                value={statusFilter === "all" ? "open" : statusFilter}
                onChange={setStatusFilter}
                options={[
                  {
                    value: "open" as const,
                    label: es ? "Abiertos" : "Open",
                    count: openCount,
                  },
                  {
                    value: "auto_sent" as const,
                    label: es ? "Bot" : "Auto-sent",
                    count: autoSentCount,
                  },
                  {
                    value: "resolved" as const,
                    label: es ? "Resueltos" : "Resolved",
                    count: resolvedCount,
                  },
                ]}
              />

              <div className={styles.searchWrap}>
                <Search
                  size={14}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    es ? "Buscar comentario o post..." : "Search comment or post..."
                  }
                  className={styles.searchInput}
                />
              </div>

              {/* 1-Click Batch Efficiency Bar for Pre-Drafted AI Replies */}
              {pendingAiThreads.length > 0 && statusFilter === "open" && (
                <div className={styles.batchAiBar}>
                  <span className={styles.batchAiCopy}>
                    <Sparkles size={13} />
                    <span>
                      {pendingAiThreads.length}{" "}
                      {es ? "borradores IA listos" : "AI replies ready"}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={approveAllPendingAi}
                    className={styles.batchAiBtn}
                  >
                    <CheckCheck size={13} />
                    <span>{es ? "Aprobar todos" : "Approve all"}</span>
                  </button>
                </div>
              )}
            </div>

            <div className={styles.queueList}>
              {filteredThreads.length === 0 ? (
                <div className={styles.emptyQueue}>
                  <CheckCircle2 size={22} className={styles.emptyIcon} />
                  <strong>
                    {statusFilter === "open"
                      ? es
                        ? "¡Todo respondido!"
                        : "All caught up!"
                      : es
                        ? "Sin comentarios aquí"
                        : "No comments here"}
                  </strong>
                  <span>
                    {es
                      ? "Tu bot sigue activo monitoreando tus canales."
                      : "Your AI bot continues monitoring active channels."}
                  </span>
                </div>
              ) : (
                filteredThreads.map((item) => {
                  const isActive = activeThread?.id === item.id;
                  const hasBotReply = item.replies.some(
                    (r) => r.authorType === "bot",
                  );
                  const hasCreatorReply = item.replies.some(
                    (r) => r.authorType === "creator",
                  );
                  const hasPendingAi =
                    !item.resolved && !hasBotReply && !hasCreatorReply;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectThread(item.id)}
                      className={[
                        styles.queueItem,
                        isActive ? styles.queueItemActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {/* Metricool Signature: Post Thumbnail + Platform Corner Badge */}
                      <div className={styles.postThumbBadgeWrap}>
                        <Image
                          src={item.postThumb}
                          alt={item.brand}
                          width={38}
                          height={48}
                          className={styles.queuePostThumb}
                        />
                        <span className={styles.queuePlatformPin}>
                          <PlatformMark platform={item.platform} size={13} />
                        </span>
                      </div>

                      <div className={styles.queueItemBody}>
                        <div className={styles.queueItemTop}>
                          <strong className={styles.queueAuthor}>
                            {item.author}
                          </strong>
                          <span className={styles.queueTime}>
                            {item.timeShort}
                          </span>
                        </div>

                        <p className={styles.queueSnippet}>
                          {es ? item.textEs : item.textEn}
                        </p>

                        <div className={styles.queueItemFoot}>
                          <span className={styles.queueBrandMeta}>
                            {item.kind === "dm"
                              ? "DM"
                              : es
                                ? "Comentario"
                                : "Comment"}{" "}
                            · {item.brand}
                          </span>
                          {hasPendingAi ? (
                            <span className={styles.aiReadyPill}>
                              <Sparkles size={9} />
                              <span>{es ? "IA lista" : "AI ready"}</span>
                            </span>
                          ) : hasBotReply ? (
                            <span className={styles.botSentPill}>
                              <Zap size={9} />
                              <span>{es ? "Auto" : "Auto"}</span>
                            </span>
                          ) : (
                            <span className={styles.donePill}>
                              <Check size={9} />
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT PANE: Visual Post Preview Card + Authentic Nested Comment Thread */}
          <div className={styles.threadPane}>
            {activeThread ? (
              <>
                {/* 1. Metricool Visual Post Context Header Card */}
                <div className={styles.postShowcase}>
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className={styles.mobileBackBtn}
                    aria-label={es ? "Volver" : "Back"}
                  >
                    <ArrowLeft size={16} />
                  </button>

                  <div className={styles.showcaseThumbWrap}>
                    <Image
                      src={activeThread.postThumb}
                      alt={activeThread.brand}
                      width={54}
                      height={68}
                      className={styles.showcaseThumb}
                    />
                    <span className={styles.playPin} aria-hidden="true">
                      <Play size={10} fill="currentColor" />
                    </span>
                  </div>

                  <div className={styles.showcaseInfo}>
                    <div className={styles.showcaseMetaRow}>
                      <span className={styles.showcasePlatformPill}>
                        <PlatformMark platform={activeThread.platform} size={13} />
                        <span>
                          {CHANNELS.find((c) => c.id === activeThread.platform)
                            ?.name ?? activeThread.platform}{" "}
                          ·{" "}
                          {activeThread.kind === "dm"
                            ? "DM"
                            : es
                              ? "Publicación"
                              : "Post"}
                        </span>
                      </span>
                      <span className={styles.metaDot}>·</span>
                      <span className={styles.showcaseBrand}>
                        {activeThread.brand}
                      </span>
                      <span className={styles.metaDot}>·</span>
                      <span className={styles.showcaseStats}>
                        <Eye size={12} /> {activeThread.postViews}
                      </span>
                      <span className={styles.showcaseStats}>
                        <MessageCircle size={12} />{" "}
                        {activeThread.postCommentsCount}
                      </span>
                    </div>

                    <h2 className={styles.showcaseTitle}>
                      {es ? activeThread.postTitleEs : activeThread.postTitleEn}
                    </h2>
                  </div>

                  {/* Quick Channel Bot Mode Control Right on the Thread Header! */}
                  <div className={styles.showcaseActions}>
                    {activeThreadChannelCfg && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextMode: ChannelBotMode =
                            activeThreadChannelCfg.mode === "auto"
                              ? "review"
                              : activeThreadChannelCfg.mode === "review"
                                ? "off"
                                : "auto";
                          setChannelMode(activeThreadChannelCfg.id, nextMode);
                        }}
                        className={[
                          styles.botModeChip,
                          activeThreadChannelCfg.mode === "auto"
                            ? styles.botModeAuto
                            : activeThreadChannelCfg.mode === "review"
                              ? styles.botModeReview
                              : styles.botModeOff,
                        ].join(" ")}
                        title={
                          es
                            ? "Cambiar modo del bot para este canal"
                            : "Cycle bot mode for this channel"
                        }
                      >
                        <Bot size={13} />
                        <span>
                          {activeThreadChannelCfg.mode === "auto"
                            ? es
                              ? "Bot: Auto"
                              : "Bot: Auto"
                            : activeThreadChannelCfg.mode === "review"
                              ? es
                                ? "Bot: 1-clic"
                                : "Bot: 1-click"
                              : es
                                ? "Bot: Off"
                                : "Bot: Off"}
                        </span>
                      </button>
                    )}

                    <Link
                      href="/app/creator/calendar"
                      className={styles.viewPostIconBtn}
                      title={es ? "Ver en Publish" : "View in Publish"}
                    >
                      <ArrowUpRight size={15} />
                    </Link>
                  </div>
                </div>

                {/* 2. Authentic Native Nested Comment Thread */}
                <div className={styles.nestedStream}>
                  {/* Parent Viewer Comment */}
                  <article className={styles.parentComment}>
                    <span
                      className={[
                        styles.avatar,
                        styles[`avatar_${activeThread.avatarTone}`],
                      ].join(" ")}
                    >
                      {activeThread.initials}
                    </span>

                    <div className={styles.parentBody}>
                      <div className={styles.parentHead}>
                        <div className={styles.parentAuthorGroup}>
                          <strong>{activeThread.author}</strong>
                          <span className={styles.commentTime}>
                            {es ? activeThread.timeEs : activeThread.timeEn}
                          </span>
                          {activeThread.matchedKeyword && (
                            <span className={styles.kwTag}>
                              <Zap size={10} />
                              <span>{activeThread.matchedKeyword}</span>
                            </span>
                          )}
                        </div>

                        <div className={styles.parentMiniActions}>
                          <button
                            type="button"
                            onClick={() => toggleLike(activeThread.id)}
                            className={[
                              styles.miniIconBtn,
                              activeThread.liked ? styles.likedOn : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            aria-label={es ? "Me gusta" : "Like"}
                          >
                            <Heart
                              size={13}
                              fill={activeThread.liked ? "currentColor" : "none"}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleResolved(activeThread.id)}
                            className={[
                              styles.resolveBtn,
                              activeThread.resolved ? styles.resolveBtnDone : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {activeThread.resolved ? (
                              <>
                                <RotateCcw size={12} />
                                <span>{es ? "Reabrir" : "Reopen"}</span>
                              </>
                            ) : (
                              <>
                                <Check size={12} strokeWidth={2.6} />
                                <span>{es ? "Resolver" : "Resolve"}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <p className={styles.parentText}>
                        {es ? activeThread.textEs : activeThread.textEn}
                      </p>

                      {/* Indented Nested Replies & Pre-Drafted AI Bot Suggestion */}
                      <div className={styles.nestedBranch}>
                        {activeThread.replies.map((rep) => (
                          <div
                            key={rep.id}
                            className={[
                              styles.nestedReplyItem,
                              rep.authorType === "bot"
                                ? styles.nestedBotReply
                                : rep.authorType === "creator"
                                  ? styles.nestedCreatorReply
                                  : styles.nestedViewerReply,
                            ].join(" ")}
                          >
                            <div className={styles.nestedReplyHead}>
                              <span className={styles.nestedAuthor}>
                                {rep.authorType === "bot" && (
                                  <Bot size={12} className={styles.botIconInline} />
                                )}
                                <strong>
                                  {es ? rep.authorLabelEs : rep.authorLabelEn}
                                </strong>
                              </span>
                              <span className={styles.commentTime}>
                                {es ? rep.timeEs : rep.timeEn}
                              </span>
                              {rep.channelActionEn && (
                                <span className={styles.deliveryTag}>
                                  <Check size={10} />
                                  <span>
                                    {es
                                      ? rep.channelActionEs
                                      : rep.channelActionEn}
                                  </span>
                                </span>
                              )}
                            </div>
                            <p className={styles.nestedReplyText}>
                              {es ? rep.textEs : rep.textEn}
                            </p>
                          </div>
                        ))}

                        {/* LIVE PRE-DRAFTED AI BOT SUGGESTION (1-Click Approve & Post!) */}
                        {activeAiDraft && (
                          <div className={styles.aiSuggestionCard}>
                            <div className={styles.aiSuggestionHead}>
                              <span className={styles.aiSuggestionBadge}>
                                <Sparkles size={12} />
                                <span>
                                  {es
                                    ? "Respuesta sugerida por tu Bot"
                                    : "Pre-drafted by your AI Bot"}
                                </span>
                              </span>
                              {activeAiDraft.matchedBrand && (
                                <button
                                  type="button"
                                  onClick={() => setTab("bot")}
                                  className={styles.sourceKnowledgeLink}
                                >
                                  <BookOpen size={11} />
                                  <span>{activeAiDraft.matchedBrand}</span>
                                </button>
                              )}
                            </div>

                            <p className={styles.aiSuggestionText}>
                              {activeAiDraft.text}
                            </p>

                            <div className={styles.aiSuggestionActions}>
                              <button
                                type="button"
                                onClick={() =>
                                  approveAiDraftForThread(
                                    activeThread,
                                    activeAiDraft.text,
                                  )
                                }
                                className={styles.approvePostBtn}
                              >
                                <Check size={13} strokeWidth={2.6} />
                                <span>
                                  {es
                                    ? "Aprobar y responder"
                                    : "Approve & post"}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setDraftInput(activeAiDraft.text)
                                }
                                className={styles.secondaryMiniBtn}
                              >
                                <Pencil size={12} />
                                <span>{es ? "Editar" : "Edit"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setVariantByThread((prev) => ({
                                    ...prev,
                                    [activeThread.id]:
                                      (prev[activeThread.id] ?? 0) + 1,
                                  }))
                                }
                                className={styles.secondaryMiniBtn}
                                title={es ? "Otro tono" : "Try another tone"}
                              >
                                <RefreshCw size={12} />
                                <span>{es ? "Otra versión" : "Regenerate"}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                </div>

                {/* 3. Slim Native Reply Bar Pinned Cleanly at Bottom */}
                <form
                  onSubmit={handleManualSubmit}
                  className={styles.slimComposer}
                >
                  <div className={styles.savedChipsRow}>
                    {SAVED_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setDraftInput(es ? tpl.textEs : tpl.textEn)
                        }
                        className={styles.savedChip}
                      >
                        {es ? tpl.labelEs : tpl.labelEn}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setTab("bot")}
                      className={styles.editBotLink}
                    >
                      <Bot size={12} />
                      <span>
                        {es ? "Editar info del bot" : "Edit bot knowledge"}
                      </span>
                    </button>
                  </div>

                  <div className={styles.slimInputRow}>
                    <input
                      value={draftInput}
                      onChange={(e) => setDraftInput(e.target.value)}
                      onKeyDown={handleInputKeyDown}
                      placeholder={
                        es
                          ? `Responder en el hilo a ${activeThread.author}...`
                          : `Reply in thread to ${activeThread.author}...`
                      }
                      className={styles.slimInput}
                    />
                    {!activeThread.resolved && (
                      <button
                        type="button"
                        disabled={!draftInput.trim()}
                        onClick={() => sendManualReply(true)}
                        className={styles.slimResolveSend}
                      >
                        <Check size={13} />
                        <span>{es ? "Enviar y cerrar" : "Send & resolve"}</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={!draftInput.trim()}
                      className={styles.slimSendBtn}
                    >
                      <span>{es ? "Enviar" : "Reply"}</span>
                      <Send size={13} />
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className={styles.emptyDetail}>
                <CheckCircle2 size={26} className={styles.emptyIcon} />
                <h3>
                  {es ? "Sin comentarios pendientes" : "No comments selected"}
                </h3>
                <p>
                  {es
                    ? "Selecciona un comentario de la izquierda o revisa los respondidos por tu Bot."
                    : "Pick a comment on the left or inspect replies handled automatically by your Bot."}
                </p>
              </div>
            )}
          </div>
        </section>
      ) : (
        /* ============================================================
           TAB 2: AI AUTO-REPLY BOT CONFIGURATION & PRODUCT KNOWLEDGE
           ============================================================ */
        <div className={styles.botPage}>
          {/* Step 1: Per-Channel Bot Mode (Autopilot vs 1-Click Review vs Off) */}
          <section className={styles.channelCardsSection}>
            <div className={styles.sectionBar}>
              <div>
                <span className={styles.railOverline}>
                  {es ? "Paso 1 · Canales" : "Step 1 · Channels"}
                </span>
                <h2>
                  {es
                    ? "Cómo responde tu bot en cada red"
                    : "How your bot replies per channel"}
                </h2>
              </div>
              <button
                type="button"
                onClick={toggleAllChannelsAutopilot}
                className={[
                  styles.masterToggleBtn,
                  allChannelsAuto ? styles.masterToggleBtnOn : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <Zap size={14} />
                <span>
                  {allChannelsAuto
                    ? es
                      ? "Auto-envío activo en los 4 canales"
                      : "Autopilot ON for all 4 channels"
                    : es
                      ? "Activar auto-envío en todos"
                      : "Enable autopilot on all channels"}
                </span>
              </button>
            </div>

            <div className={styles.channelCardsGrid}>
              {channelConfigs.map((ch) => (
                <article
                  key={ch.id}
                  className={[
                    styles.channelCard,
                    ch.mode !== "off" ? styles.channelCardOn : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <div className={styles.channelCardTop}>
                    <div className={styles.channelCardLead}>
                      <PlatformMark platform={ch.id} size={20} />
                      <div>
                        <strong>{ch.name}</strong>
                        <span className={styles.channelCardScope}>
                          {es ? ch.scopeEs : ch.scopeEn}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3-State Efficient Mode Selector: Auto / 1-Click / Off */}
                  <div className={styles.channelModePills}>
                    {(
                      [
                        { id: "auto", en: "Auto", es: "Auto" },
                        { id: "review", en: "1-click", es: "1-clic" },
                        { id: "off", en: "Off", es: "Off" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChannelMode(ch.id, m.id)}
                        className={[
                          styles.modeMiniBtn,
                          ch.mode === m.id ? styles.modeMiniBtnActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {es ? m.es : m.en}
                      </button>
                    ))}
                  </div>

                  <span className={styles.channelCardStat}>
                    <strong>{ch.repliesWeek}</strong>{" "}
                    {es ? "respuestas esta semana" : "replies this week"}
                  </span>
                </article>
              ))}
            </div>
          </section>

          {/* Step 2 & 3: Knowledge Base + Live Bot Simulator */}
          <div className={styles.botStudioGrid}>
            <div className={styles.knowledgeCol}>
              {/* Channel Profile & Voice */}
              <section className={styles.studioCard}>
                <div className={styles.studioCardHead}>
                  <div>
                    <span className={styles.railOverline}>
                      {es ? "Paso 2 · Tu canal" : "Step 2 · Your channel"}
                    </span>
                    <h2>
                      {es
                        ? "Información del canal y tono de voz"
                        : "Channel info & voice"}
                    </h2>
                  </div>
                  <span className={styles.savedBadge}>
                    <Check size={12} />
                    <span>{es ? "Sincronizado" : "Live"}</span>
                  </span>
                </div>

                <div className={styles.toneRow}>
                  {(
                    [
                      {
                        id: "friendly",
                        en: "Friendly & casual",
                        es: "Cercano y natural",
                      },
                      {
                        id: "direct",
                        en: "Direct & concise",
                        es: "Directo y breve",
                      },
                      {
                        id: "playful",
                        en: "Warm & playful",
                        es: "Energético UGC",
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBotTone(t.id)}
                      className={[
                        styles.toneChip,
                        botTone === t.id ? styles.toneChipActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {es ? t.es : t.en}
                    </button>
                  ))}
                </div>

                <div className={styles.formTwoCol}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="bot-bio-link">
                      {es ? "Enlace principal en bio" : "Primary bio link"}
                    </label>
                    <input
                      id="bot-bio-link"
                      value={channelBioLink}
                      onChange={(e) => setChannelBioLink(e.target.value)}
                      className={styles.studioInput}
                    />
                  </div>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="bot-default-code">
                      {es ? "Código de descuento base" : "Default creator code"}
                    </label>
                    <input
                      id="bot-default-code"
                      value={defaultCode}
                      onChange={(e) =>
                        setDefaultCode(e.target.value.toUpperCase())
                      }
                      className={styles.studioInput}
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="bot-channel-rules">
                    {es
                      ? "Reglas generales del canal"
                      : "General instructions for the bot"}
                  </label>
                  <textarea
                    id="bot-channel-rules"
                    rows={2}
                    value={channelRules}
                    onChange={(e) => setChannelRules(e.target.value)}
                    className={styles.studioTextarea}
                  />
                </div>
              </section>

              {/* Product & Brand Campaign Knowledge */}
              <section className={styles.studioCard}>
                <div className={styles.studioCardHead}>
                  <div>
                    <span className={styles.railOverline}>
                      {es ? "Paso 3 · Productos" : "Step 3 · Products"}
                    </span>
                    <h2>
                      {es
                        ? "Información de productos y campañas"
                        : "Product & campaign knowledge"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTrainModal()}
                    className={styles.ghostSmallBtn}
                  >
                    <Plus size={14} />
                    <span>{es ? "Entrenar marca" : "Train brand"}</span>
                  </button>
                </div>

                <div className={styles.productList}>
                  {products.map((prod) => {
                    const isEditing = editingProductId === prod.id;
                    return (
                      <article
                        key={prod.id}
                        className={[
                          styles.productCard,
                          !prod.enabled ? styles.productCardPaused : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <div className={styles.productHead}>
                          <div className={styles.productLead}>
                            <Image
                              src={prod.thumb}
                              alt={prod.brand}
                              width={38}
                              height={48}
                              className={styles.productThumb}
                            />
                            <div className={styles.productLeadCopy}>
                              <div className={styles.productTitleRow}>
                                <strong>{prod.brand}</strong>
                                <span className={styles.codePill}>
                                  {prod.code}
                                </span>
                              </div>
                              <span className={styles.productLink}>
                                {prod.link}
                              </span>
                            </div>
                          </div>

                          <div className={styles.productHeadActions}>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProductId(isEditing ? null : prod.id)
                              }
                              className={styles.iconCircleBtn}
                              aria-label={es ? "Editar" : "Edit"}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={prod.enabled}
                              onClick={() =>
                                updateProductField(prod.id, {
                                  enabled: !prod.enabled,
                                })
                              }
                              className={[
                                styles.toggleSwitch,
                                prod.enabled ? styles.toggleSwitchOn : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              <span className={styles.toggleThumb} />
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className={styles.productEditor}>
                            <div className={styles.formTwoCol}>
                              <div className={styles.fieldGroup}>
                                <label>{es ? "Enlace" : "Product link"}</label>
                                <input
                                  value={prod.link}
                                  onChange={(e) =>
                                    updateProductField(prod.id, {
                                      link: e.target.value,
                                    })
                                  }
                                  className={styles.studioInput}
                                />
                              </div>
                              <div className={styles.fieldGroup}>
                                <label>{es ? "Código" : "Discount code"}</label>
                                <input
                                  value={prod.code}
                                  onChange={(e) =>
                                    updateProductField(prod.id, {
                                      code: e.target.value.toUpperCase(),
                                    })
                                  }
                                  className={styles.studioInput}
                                />
                              </div>
                            </div>
                            <div className={styles.fieldGroup}>
                              <label>
                                {es
                                  ? "Datos clave y preguntas frecuentes"
                                  : "Key facts & FAQs for the bot"}
                              </label>
                              <textarea
                                rows={2}
                                value={es ? prod.factsEs : prod.factsEn}
                                onChange={(e) =>
                                  updateProductField(
                                    prod.id,
                                    es
                                      ? { factsEs: e.target.value }
                                      : { factsEn: e.target.value },
                                  )
                                }
                                className={styles.studioTextarea}
                              />
                            </div>
                            <div className={styles.productEditorFoot}>
                              <button
                                type="button"
                                onClick={() => deleteProduct(prod.id)}
                                className={styles.deleteTextBtn}
                              >
                                <Trash2 size={13} />
                                <span>{es ? "Eliminar" : "Remove"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProductId(null);
                                  notify(
                                    es
                                      ? `Conocimiento de ${prod.brand} actualizado`
                                      : `${prod.brand} knowledge updated`,
                                  );
                                }}
                                className={styles.approvePostBtn}
                              >
                                <Check size={13} />
                                <span>{es ? "Guardar" : "Done"}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className={styles.productFacts}>
                              {es ? prod.factsEs : prod.factsEn}
                            </p>
                            <div className={styles.keywordRow}>
                              {prod.keywords.map((kw) => (
                                <span key={kw} className={styles.kwTag}>
                                  <Zap size={10} />
                                  <span>{kw}</span>
                                </span>
                              ))}
                            </div>
                          </>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Live Bot Simulator */}
            <aside className={styles.simColumn}>
              <section className={styles.simCard}>
                <div className={styles.studioCardHead}>
                  <div>
                    <span className={styles.railOverline}>
                      {es ? "Prueba en vivo" : "Live preview"}
                    </span>
                    <h2>
                      {es ? "Prueba tu bot" : "Test how your bot replies"}
                    </h2>
                  </div>
                  <Bot size={18} className={styles.railIcon} />
                </div>

                <div className={styles.simChannelRow}>
                  {CHANNELS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSimChannel(ch.id)}
                      className={[
                        styles.simChannelBtn,
                        simChannel === ch.id ? styles.simChannelBtnActive : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <PlatformMark platform={ch.id} size={14} />
                      <span>{ch.name}</span>
                    </button>
                  ))}
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="sim-q">
                    {es ? "Simula un comentario" : "Sample viewer comment"}
                  </label>
                  <input
                    id="sim-q"
                    value={simQuestion}
                    onChange={(e) => setSimQuestion(e.target.value)}
                    placeholder={
                      es
                        ? "Ej. ¿Tienen código para el SPF?"
                        : "e.g. LINK for the recovery app?"
                    }
                    className={styles.studioInput}
                  />
                </div>

                <div className={styles.simPresetRow}>
                  {(es
                    ? [
                        "LINK para Kora Fit",
                        "¿Orbit Notes funciona sin internet?",
                        "¿El SPF hace rollitos?",
                      ]
                    : [
                        "LINK for Kora Fit?",
                        "Does Orbit Notes work offline?",
                        "Does the SPF pill?",
                      ]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSimQuestion(preset)}
                      className={styles.simPresetChip}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className={styles.simPreviewBox}>
                  <div className={styles.simPreviewHead}>
                    <span className={styles.simBotTag}>
                      <Sparkles size={11} />
                      <span>
                        {es ? "Respuesta generada" : "Generated reply"}
                      </span>
                    </span>
                    <span
                      className={[
                        styles.simStatusTag,
                        simChannelMode === "auto"
                          ? styles.simStatusOn
                          : simChannelMode === "review"
                            ? styles.simStatusReview
                            : styles.simStatusOff,
                      ].join(" ")}
                    >
                      {simChannelMode === "auto"
                        ? es
                          ? "Auto-envío"
                          : "Autopilot"
                        : simChannelMode === "review"
                          ? es
                            ? "Revisión 1-clic"
                            : "1-click review"
                          : es
                            ? "Pausado"
                            : "Paused"}
                    </span>
                  </div>
                  <p className={styles.simPreviewText}>
                    {simulatedResult.text}
                  </p>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}

      {/* Smooth Toast Feedback */}
      {toastMsg && (
        <div className={styles.toast} role="status" aria-live="polite">
          <CheckCircle2 size={15} className={styles.toastIcon} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Elevated Brand & Channel Bot Training Modal */}
      {productModalOpen && (
        <div
          className={[
            styles.modalBackdrop,
            productModalClosing ? styles.backdropOut : "",
          ]
            .filter(Boolean)
            .join(" ")}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeProductModal();
          }}
        >
          <form
            onSubmit={handleAddProduct}
            className={[
              styles.composerModal,
              productModalClosing ? styles.modalOut : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className={styles.modalHead}>
              <div className={styles.modalHeadLead}>
                <span className={styles.modalHeadIcon} aria-hidden="true">
                  <Bot size={19} />
                </span>
                <div>
                  <h2 id="add-product-title">
                    {es
                      ? "Entrenar bot para una marca"
                      : "Train bot for a brand"}
                  </h2>
                  <span>
                    {es
                      ? "Elige un canal o campaña para que el bot conteste con su información"
                      : "Select a channel or brand profile so your bot answers accurately"}
                  </span>
                </div>
              </div>
              <CloseButton
                onClick={closeProductModal}
                label={es ? "Cerrar" : "Close"}
              />
            </div>

            <div className={styles.modalBody}>
              {/* 1. Brand / Channel Profile Picker Grid */}
              <div className={styles.modalSection}>
                <div className={styles.modalLabelRow}>
                  <span className={styles.modalOverline}>
                    {es ? "1. Selecciona la marca o canal" : "1. Select brand or channel"}
                  </span>
                  <span className={styles.modalHelperBadge}>
                    {brandOptions.length} {es ? "disponibles" : "connected"}
                  </span>
                </div>

                <div className={styles.brandPickerGrid}>
                  {brandOptions.map((opt) => {
                    const active = selectedBrandId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectModalBrand(opt.id)}
                        className={[
                          styles.brandOptionCard,
                          active ? styles.brandOptionActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span className={styles.brandInitials}>
                          {opt.initials}
                        </span>
                        <span className={styles.brandOptionCopy}>
                          <strong>{opt.name}</strong>
                          <span>{es ? opt.tagEs : opt.tagEn}</span>
                        </span>
                        {active && (
                          <span className={styles.brandCheckDot} aria-hidden="true">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => handleSelectModalBrand("custom")}
                    className={[
                      styles.brandOptionCard,
                      styles.brandOptionCustom,
                      selectedBrandId === "custom"
                        ? styles.brandOptionActive
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span className={styles.brandCustomPlus}>
                      <Plus size={14} />
                    </span>
                    <span className={styles.brandOptionCopy}>
                      <strong>{es ? "Otra marca" : "Custom brand"}</strong>
                      <span>{es ? "Escribir nombre" : "Type manually"}</span>
                    </span>
                  </button>
                </div>

                {selectedBrandId === "custom" && (
                  <input
                    required
                    value={customBrandName}
                    onChange={(e) => setCustomBrandName(e.target.value)}
                    placeholder={
                      es
                        ? "Nombre de la marca o producto..."
                        : "Enter brand or product name..."
                    }
                    className={styles.studioInput}
                  />
                )}
              </div>

              {/* 2. Training Source Selector */}
              <div className={styles.modalSection}>
                <span className={styles.modalOverline}>
                  {es ? "2. Cómo entrenar al bot" : "2. Training source"}
                </span>
                <div className={styles.sourceTabs}>
                  {(
                    [
                      {
                        id: "brief",
                        icon: FileText,
                        en: "Campaign brief",
                        es: "Brief de marca",
                      },
                      {
                        id: "facts",
                        icon: BookOpen,
                        en: "Facts & FAQs",
                        es: "Datos y FAQs",
                      },
                      {
                        id: "url",
                        icon: Globe,
                        en: "Website URL",
                        es: "Sitio web",
                      },
                    ] as const
                  ).map((src) => {
                    const Icon = src.icon;
                    const active = trainSource === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setTrainSource(src.id);
                          if (
                            src.id === "brief" &&
                            activeModalBrand &&
                            !newProdFacts.trim()
                          ) {
                            setNewProdFacts(
                              es
                                ? activeModalBrand.briefFactsEs
                                : activeModalBrand.briefFactsEn,
                            );
                          }
                        }}
                        className={[
                          styles.sourceTabBtn,
                          active ? styles.sourceTabBtnActive : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <Icon size={14} />
                        <span>{es ? src.es : src.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Structured Fields Based on Training Mode */}
              <div className={styles.formTwoCol}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="np-link">
                    {es ? "Enlace de destino" : "Destination link"}
                  </label>
                  <input
                    id="np-link"
                    value={newProdLink}
                    onChange={(e) => setNewProdLink(e.target.value)}
                    placeholder="onset.so/daniela-ugc/brand"
                    className={styles.studioInput}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor="np-code">
                    {es ? "Código del creador" : "Creator code"}
                  </label>
                  <input
                    id="np-code"
                    value={newProdCode}
                    onChange={(e) =>
                      setNewProdCode(e.target.value.toUpperCase())
                    }
                    placeholder="DANIELA15"
                    className={styles.studioInput}
                  />
                </div>
              </div>

              {trainSource === "url" ? (
                <div className={styles.fieldGroup}>
                  <label htmlFor="np-url">
                    {es ? "URL oficial del producto" : "Product website URL"}
                  </label>
                  <input
                    id="np-url"
                    type="url"
                    value={newProdUrl}
                    onChange={(e) => setNewProdUrl(e.target.value)}
                    placeholder="https://brand.com/product"
                    className={styles.studioInput}
                  />
                </div>
              ) : (
                <div className={styles.fieldGroup}>
                  <div className={styles.modalLabelRow}>
                    <label htmlFor="np-facts">
                      {es
                        ? "Información entrenada y FAQs"
                        : "Trained facts & FAQs"}
                    </label>
                    {activeModalBrand && (
                      <button
                        type="button"
                        onClick={autofillFromBrief}
                        className={styles.autofillLinkBtn}
                      >
                        <Sparkles size={11} />
                        <span>
                          {es ? "Autocompletar desde brief" : "Auto-fill from brief"}
                        </span>
                      </button>
                    )}
                  </div>
                  <textarea
                    id="np-facts"
                    rows={3}
                    value={newProdFacts}
                    onChange={(e) => setNewProdFacts(e.target.value)}
                    placeholder={
                      es
                        ? "Ej. Beneficios clave, compatibilidad, envíos y prueba gratis..."
                        : "e.g. Key benefits, pricing/trial info, shipping & top FAQs..."
                    }
                    className={styles.studioTextarea}
                  />
                </div>
              )}

              {/* 4. Interactive Trigger Keywords */}
              <div className={styles.modalSection}>
                <span className={styles.modalOverline}>
                  {es ? "Palabras clave que disparan el bot" : "Trigger keywords"}
                </span>
                <div className={styles.kwPickerRow}>
                  {KEYWORD_SUGGESTIONS.map((kw) => {
                    const on = newProdKeywords.includes(kw);
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => toggleModalKeyword(kw)}
                        className={[
                          styles.kwToggleChip,
                          on ? styles.kwToggleChipOn : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <Zap size={10} />
                        <span>{kw}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className={styles.modalFoot}>
              <span className={styles.modalSummary}>
                <Sparkles size={13} className={styles.modalSummaryIcon} />
                <span>
                  {selectedBrandId === "custom"
                    ? customBrandName.trim() ||
                      (es ? "Marca personalizada" : "Custom brand")
                    : activeModalBrand?.name}{" "}
                  · {newProdKeywords.length}{" "}
                  {es ? "palabras clave" : "keywords"}
                </span>
              </span>
              <div className={styles.modalFootBtns}>
                <button
                  type="button"
                  onClick={closeProductModal}
                  className={styles.ghostBtn}
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={
                    selectedBrandId === "custom" && !customBrandName.trim()
                  }
                  className={styles.submitModalBtn}
                >
                  <span>{es ? "Guardar y entrenar" : "Train & save"}</span>
                  <ArrowRight size={15} className={styles.limeArrow} />
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
