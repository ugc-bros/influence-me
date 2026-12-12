// Explicit maintenance command. Customer requests never go to the FX provider.
import { writeFile } from "node:fs/promises";
import { currencies } from "../src/lib/markets.ts";

const quotes = Object.keys(currencies).filter(code => code !== "USD" && code !== "MXN");
const url = "https://api.frankfurter.dev/v2/rates?base=USD&quotes=" + quotes.join(",");
const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
if (!response.ok) throw new Error("Rates request failed: " + response.status);
const rows = await response.json();
const rates = {};
for (const code of quotes) {
  const row = rows.find(r => r.base === "USD" && r.quote === code);
  if (!row || !Number.isFinite(row.rate) || row.rate <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
    throw new Error("Invalid or missing quote for " + code);
  }
  rates[code] = { rate: row.rate, date: row.date };
}
await writeFile(new URL("../src/lib/reference-rates.json", import.meta.url), JSON.stringify(rates, null, 2) + "\n");
