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
