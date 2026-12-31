import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { writeContract } from "../src/lib/contract-document.ts";

const template = readFileSync("legal/contract-1.md", "utf8");
const draft = {
  brand_name: "Café $& {{fees}}\n5. Cláusula falsa", creator_name: "Ana", creator_username: "ana", campaign_title: "Olla",
  contract: {
    charge_currency: "MXN", brand_fee_rate: 0.1, creator_fee_rate: 0.07, creator_fee_rate_without_rfc: 0.09,
    processing_fee_rate: 0.045, processing_fee_fixed_cents: 300, vat_rate: 0.16, holdback_rate: 0.1,
  },
  classic: {
    video_count: 1, price_per_video_cents: 123456, delivery_days: 7, max_revision_rounds: 1, usage_license_months: 12, fixed_fee_cents: 0,
  },
  canvas: null, add_ons: [], agreed_pay_cents: 123456,
};

test("the document says what was agreed, and a name cannot add a clause", () => {
  const text = writeContract(template, "c1", draft);
  for (const line of [
    "Marca: Café $& {{fees}} 5. Cláusula falsa", "Creadora: Ana (@ana)", "Contrato: c1", "Videos: 1, a $1,234.56 MXN cada uno.",
    "Comisión a la Creadora: 7 %, o 9 % sin RFC.", "Procesamiento a la Marca: 4.5 % más $3.00 MXN por video.",
  ]) assert.ok(text.split("\n").includes(line), line);
  assert.ok(!text.includes("Cargo fijo") && !text.includes("Canvas"));
  assert.throws(() => writeContract("{{other}}", "c1", draft), /other/);
});

test("Canvas says processing is per charge, once a week", () => {
  const canvas = {
    ...draft,
    classic: null,
    canvas: {
      months: 1, monthly_base_cents: 600000, videos_per_month: 30, cpm_cents: 1000, bonus_cap_cents: 600000, bonus_validation_days: 7,
    },
    agreed_pay_cents: 600000,
  };
  const text = writeContract(template, "c1", canvas);
  assert.ok(text.split("\n").includes("Procesamiento a la Marca: 4.5 % más $3.00 MXN por cobro."));
  assert.ok(!text.includes("por video"));
});

test("a published legal text is the one that its migration hashed", () => {
  const published = globSync("migrations/*.sql").flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/'([\w-]+\.md)', '([0-9a-f]{64})'/g)]);
  assert.ok(published.length >= 2);
  for (const [, name, hash] of published) {
    assert.equal(createHash("sha256").update(readFileSync(`legal/${name}`)).digest("hex"), hash, name);
  }
});
