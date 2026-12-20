import { readFileSync, writeFileSync } from "node:fs";
import creators from "../src/lib/demo-creators.json" with { type: "json" };

const target = new URL("../seed.sql", import.meta.url);
const fields = Object.keys(creators[0]);
if (fields.some((field) => !/^[a-z_]+$/.test(field))) {
  throw new Error("Invalid seed column");
}
const columns = fields.join(", ");
const rows = JSON.stringify(creators, null, 2).replaceAll("'", "''");
const sql = `-- Generated with pnpm seed:generate from src/lib/demo-creators.json
-- Apply with aws amplifygen3 local backend seed
insert into public.creator_profiles (${columns})
select ${columns}
from jsonb_populate_recordset(null::public.creator_profiles, '${rows}'::jsonb)
on conflict (handle) do nothing;
`;

if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== sql) {
    throw new Error("seed.sql is out of sync. Run pnpm seed:generate.");
  }
} else {
  writeFileSync(target, sql);
}
