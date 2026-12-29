// Local estimates only. The USD and MXN subscription catalogs are independent.
export const currencies = {
  USD: { name: "US dollar", symbol: "$" },
  MXN: { name: "Mexican peso", symbol: "$" },
  EUR: { name: "Euro", symbol: "€" },
  GBP: { name: "British pound", symbol: "£" },
  CAD: { name: "Canadian dollar", symbol: "$" },
  AUD: { name: "Australian dollar", symbol: "$" },
  BRL: { name: "Brazilian real", symbol: "R$" },
  ARS: { name: "Argentine peso", symbol: "$" },
  CLP: { name: "Chilean peso", symbol: "$" },
  COP: { name: "Colombian peso", symbol: "$" },
  PEN: { name: "Peruvian sol", symbol: "S/" },
} as const;
export type DisplayCurrency = keyof typeof currencies;
export const currencyOptions = Object.entries(currencies).map(([value, item]) => ({
  value: value as DisplayCurrency, label: value, detail: item.name,
}));

const market: Record<string, DisplayCurrency> = {
  MX: "MXN", US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", BR: "BRL",
  AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN",
};
for (const country of "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA".split(" ")) {
  market[country] = "EUR";
}

export function currencyForCountry(countryCode: string): DisplayCurrency {
  const region = countryCode.trim().toUpperCase();
  return market[region] ?? "USD";
}

// A country header is only a display hint. Never use it as payment authorization.
export function displayCurrency(preference?: string, country?: string | null, languages?: string | null): DisplayCurrency {
  if (preference && Object.hasOwn(currencies, preference)) return preference as DisplayCurrency;
  const region = country?.trim().toUpperCase();
  if (region && /^[A-Z]{2}$/.test(region) && region !== "XX") return market[region] ?? "USD";
  const primary = languages?.split(/[,;]/)[0]?.trim();
  if (primary) {
    try {
      return market[new Intl.Locale(primary).region ?? ""] ?? "USD";
    } catch {
      // A missing or malformed language tag is not a country.
    }
  }
  return "USD";
}

const TIMEZONE_CURRENCY: Record<string, DisplayCurrency> = {
  "America/Mexico_City": "MXN",
  "America/Monterrey": "MXN",
  "America/Cancun": "MXN",
  "America/Merida": "MXN",
  "America/Tijuana": "MXN",
  "America/Hermosillo": "MXN",
  "America/Mazatlan": "MXN",
  "America/Chihuahua": "MXN",
  "America/Ciudad_Juarez": "MXN",
  "America/Bahia_Banderas": "MXN",
  "America/Matamoros": "MXN",
  "America/Ojinaga": "MXN",
  "Mexico/General": "MXN",
  "Mexico/BajaNorte": "MXN",
  "Mexico/BajaSur": "MXN",
  "America/Bogota": "COP",
  "America/Lima": "PEN",
  "America/Santiago": "CLP",
  "America/Sao_Paulo": "BRL",
  "America/Fortaleza": "BRL",
  "America/Recife": "BRL",
  "America/Manaus": "BRL",
  "America/Toronto": "CAD",
  "America/Vancouver": "CAD",
  "America/Edmonton": "CAD",
  "America/Halifax": "CAD",
  "Europe/London": "GBP",
  "Europe/Madrid": "EUR",
  "Europe/Paris": "EUR",
  "Europe/Berlin": "EUR",
  "Europe/Rome": "EUR",
  "Europe/Amsterdam": "EUR",
  "Europe/Brussels": "EUR",
  "Europe/Lisbon": "EUR",
  "Europe/Vienna": "EUR",
  "Europe/Dublin": "EUR",
};

/**
 * Client-side fallback when no CDN country header or user preference cookie is set.
 * Maps the browser's IANA timezone (or locale region) to a supported display currency.
 */
export function detectBrowserCurrency(): DisplayCurrency | null {
  if (typeof window === "undefined") return null;
  if (document.cookie.includes("onset-currency=")) return null;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) {
      if (Object.hasOwn(TIMEZONE_CURRENCY, tz)) return TIMEZONE_CURRENCY[tz];
      if (tz.startsWith("America/Argentina/")) return "ARS";
      if (tz.startsWith("Australia/")) return "AUD";
    }
    const lang = navigator.language;
    if (lang) {
      const region = new Intl.Locale(lang).region;
      if (region && Object.hasOwn(market, region)) return market[region];
    }
  } catch {
    // Ignore restricted Intl environments.
  }
  return null;
}
