import type { CatalogItem } from "@/lib/catalog";
import type { Key } from "./profile";

/** Private steps do not show on the card. Only the first one has to be done before the rest. */
export const steps: { key: Key; name: string; title: string; text: string; isPrivate?: boolean }[] = [
  { key: "profile", name: "Your name", title: "How will brands find you?", text: "This is the name on your card. You can change it later." },
  { key: "about", name: "About you", title: "Introduce yourself in a few words", text: "It is the first thing a brand reads before watching your videos." },
  { key: "niches", name: "Niches", title: "What do you film?", text: "Choose the topics you want campaigns for." },
  { key: "accounts", name: "Social accounts", title: "Where do you post?", text: "Write your handle or paste the link to your account." },
  { key: "details", name: "Private details", title: "Now, what only you can see", text: "We need your legal name for your contracts. It never shows on your card.", isPrivate: true },
  { key: "taxes", name: "Tax details", title: "Do you have an RFC?", text: "This is optional. We use it to work out your tax withholdings.", isPrivate: true },
];

export const states: Record<string, string> = {
  AGU: "Aguascalientes", BCN: "Baja California", BCS: "Baja California Sur", CAM: "Campeche", CHP: "Chiapas", CHH: "Chihuahua",
  CMX: "Ciudad de México", COA: "Coahuila", COL: "Colima", DUR: "Durango", MEX: "Estado de México", GUA: "Guanajuato",
  GRO: "Guerrero", HID: "Hidalgo", JAL: "Jalisco", MIC: "Michoacán", MOR: "Morelos", NAY: "Nayarit", NLE: "Nuevo León",
  OAX: "Oaxaca", PUE: "Puebla", QUE: "Querétaro", ROO: "Quintana Roo", SLP: "San Luis Potosí", SIN: "Sinaloa", SON: "Sonora",
  TAB: "Tabasco", TAM: "Tamaulipas", TLA: "Tlaxcala", VER: "Veracruz", YUC: "Yucatán", ZAC: "Zacatecas",
};

export const languages: Record<string, string> = {
  es: "Spanish", en: "English", fr: "French", pt: "Portuguese", de: "German", it: "Italian", ja: "Japanese", ko: "Korean", zh: "Chinese",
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

/** Id and English name. A niche added to the catalog later shows the name it has there. */
export const nicheOptions = (niches: CatalogItem[]) =>
  niches.map(({ id, key, name }): [string, string] => [id, nicheNames[key] ?? name]).sort((a, b) => a[1].localeCompare(b[1], "en"));
