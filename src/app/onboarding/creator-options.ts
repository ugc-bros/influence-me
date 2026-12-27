import type { CatalogItem } from "@/lib/catalog";
import type { Key, Text } from "@/lib/creator-onboarding";

type Step = { name: Text; title: Text; text: Text; isPrivate?: boolean };

export const steps: Record<Key, Step> = {
  focus: {
    name: ["Focus", "Objetivo"],
    title: ["How do you want to use Onset Studio?", "¿Cómo quieres usar Onset Studio?"],
    text: ["We use it to tailor Onset to your goal.", "Lo usamos para adaptar Onset a tu meta."],
  },
  profile: {
    name: ["Profile", "Perfil"],
    title: ["Tell us about yourself.", "Cuéntanos sobre ti."],
    text: ["This is the public profile brands will find.", "Este es el perfil público que encontrarán las marcas."],
  },
  about: {
    name: ["About you", "Sobre ti"],
    title: ["Introduce yourself in a few words.", "Preséntate en pocas palabras."],
    text: ["It is the first thing a brand reads before watching your videos.", "Es lo primero que lee una marca antes de ver tus videos."],
  },
  accounts: {
    name: ["Channels", "Canales"],
    title: ["Add your core channels.", "Agrega tus canales principales."],
    text: ["Turn on the networks where you post and write your handle.", "Activa las redes en las que publicas y escribe tu usuario."],
  },
  details: {
    name: ["Private details", "Datos privados"],
    title: ["Now, what only you can see.", "Ahora, lo que solo ves tú."],
    text: ["We need your legal name for your contracts. It never shows on your profile.", "Necesitamos tu nombre legal para tus contratos. Nunca sale en tu perfil."],
    isPrivate: true,
  },
  taxes: {
    name: ["Tax details", "Datos fiscales"],
    title: ["Do you have an RFC?", "¿Tienes RFC?"],
    text: ["This is optional. We use it to work out your tax withholdings.", "Es opcional. Lo usamos para calcular tus retenciones de impuestos."],
    isPrivate: true,
  },
  package: {
    name: ["Package", "Paquete"],
    title: ["Which Studio package interests you?", "¿Qué paquete de Studio te interesa?"],
    text: ["We only save your choice. Nothing is charged and no subscription starts.", "Solo guardamos tu elección. No se cobra nada ni empieza una suscripción."],
  },
};

export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join("").toUpperCase();

export const states: Record<string, string> = {
  AGU: "Aguascalientes", BCN: "Baja California", BCS: "Baja California Sur", CAM: "Campeche", CHP: "Chiapas", CHH: "Chihuahua",
  CMX: "Ciudad de México", COA: "Coahuila", COL: "Colima", DUR: "Durango", MEX: "Estado de México", GUA: "Guanajuato",
  GRO: "Guerrero", HID: "Hidalgo", JAL: "Jalisco", MIC: "Michoacán", MOR: "Morelos", NAY: "Nayarit", NLE: "Nuevo León",
  OAX: "Oaxaca", PUE: "Puebla", QUE: "Querétaro", ROO: "Quintana Roo", SLP: "San Luis Potosí", SIN: "Sinaloa", SON: "Sonora",
  TAB: "Tabasco", TAM: "Tamaulipas", TLA: "Tlaxcala", VER: "Veracruz", YUC: "Yucatán", ZAC: "Zacatecas",
};

export const languages: Record<string, Text> = {
  es: ["Spanish", "Español"], en: ["English", "Inglés"], fr: ["French", "Francés"], pt: ["Portuguese", "Portugués"],
  de: ["German", "Alemán"], it: ["Italian", "Italiano"], ja: ["Japanese", "Japonés"], ko: ["Korean", "Coreano"], zh: ["Chinese", "Chino"],
};

/** With their official names, as they appear on a tax certificate. */
export const taxRegimes: Record<string, string> = {
  626: "Simplificado de Confianza (RESICO)", 612: "Actividades Empresariales y Profesionales", 625: "Plataformas Tecnológicas",
  605: "Sueldos y Salarios", 606: "Arrendamiento", 607: "Enajenación o Adquisición de Bienes", 608: "Demás ingresos",
  610: "Residentes en el Extranjero", 611: "Dividendos", 614: "Intereses", 615: "Obtención de premios",
  616: "Sin obligaciones fiscales", 621: "Incorporación Fiscal",
};

const nicheNames: Record<string, string> = {
  beauty: "Makeup and hair", skincare: "Skincare", fashion: "Fashion", fitness: "Fitness and sports", wellness: "Health and wellness",
  food: "Food and recipes", parenting: "Parenting and family", pets: "Pets", home: "Home and decor", crafts: "Crafts",
  tech: "Tech and apps", gaming: "Gaming", travel: "Travel", finance: "Finance and business", education: "Education", lifestyle: "Lifestyle",
};

/** Id and name. The catalog has them in Spanish, and one added to it later shows that name in English too. */
export const nicheOptions = (niches: CatalogItem[], es = false) =>
  niches.map(({ id, key, name }): [string, string] => [id, es ? name : nicheNames[key] ?? name])
    .sort((a, b) => a[1].localeCompare(b[1], es ? "es" : "en"));
