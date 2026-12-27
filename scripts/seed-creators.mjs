import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

// Fictional creators with a complete profile, so a brand has someone to choose. It only writes
// to the local stack of this folder, and running it again changes nothing.
const creators = [
  ["ana_belleza", "Ana López", "gold", "CMX", "Skincare that feels like advice from a friend", ["beauty", "skincare"]],
  ["bruno_fit", "Bruno Salas", "silver", "NLE", "Short workouts, honest reviews", ["fitness", "wellness"]],
  ["caro_cocina", "Carolina Ruiz", "bronze", "JAL", "Recipes in under a minute", ["food", "home"]],
  ["diego_tech", "Diego Núñez", "gold", "QUE", "Apps explained without jargon", ["tech", "gaming"]],
  ["eli_viaja", "Elisa Peña", "silver", "YUC", "Weekend trips on a real budget", ["travel", "lifestyle"]],
  ["fer_mascotas", "Fernanda Gil", "bronze", "PUE", "Two dogs, one cat and a camera", ["pets"]],
  ["gabo_finanzas", "Gabriel Ortiz", "silver", "CMX", "Money tips you can use today", ["finance", "education"]],
  ["ivonne_mama", "Ivonne Castro", "bronze", "GUA", "Family life as it really is", ["parenting", "home"]],
  ["kari_moda", "Karina Vega", "gold", "JAL", "Outfits for every body and season", ["fashion", "beauty"]],
  ["leo_games", "Leonardo Díaz", "bronze", "BCN", "Mobile games worth your time", ["gaming", "tech"]],
  ["nora_crea", "Nora Méndez", "silver", "OAX", "Crafts with things you have at home", ["crafts", "home"]],
  ["sofi_wellness", "Sofía Márquez", "gold", "ROO", "Small habits, better days", ["wellness", "fitness"]],
].map(([username, display_name, level, state, tagline, niches]) => ({
  email: `${username}@example.com`, username, display_name, level, state, tagline, niches,
  referral_code: `SEED-${username.toUpperCase()}`,
  bio: `${tagline}. Sample profile for local development.`,
}));

const local = (args, input = "") => JSON.parse(execFileSync("aws", ["amplifygen3", "local", ...args, "--output", "json"], {
  input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, AWS_PAGER: "" },
}) || "null");

const existing = new Set(local(["db", "query", `select email from auth."user" where email like '%@example.com'`]).map(({ email }) => email));
for (const { email, display_name } of creators) {
  // Nobody signs in with this password: the app sends a code to the email.
  if (!existing.has(email)) local(["backend", "user", "create", "--email", email, "--name", display_name, "--email-verified"], randomUUID());
}

const rows = JSON.stringify(creators).replaceAll("'", "''");
const sql = `do $seed$
declare
  item jsonb;
  account text;
begin
  for item in select * from jsonb_array_elements('${rows}'::jsonb) loop
    select id into strict account from auth."user" where email = item->>'email';
    insert into public.users (id, email, display_name)
      values (account, item->>'email', item->>'display_name') on conflict do nothing;
    insert into public.profiles (id, role, display_name)
      values (account, 'creator', item->>'display_name') on conflict do nothing;
    insert into public.creators (user_id, username, display_name, level, status, state, languages, tagline, bio, referral_code)
      values (account, item->>'username', item->>'display_name', item->>'level', 'active', item->>'state', '{es}',
        item->>'tagline', item->>'bio', item->>'referral_code') on conflict do nothing;
    insert into public.creator_niches (creator_id, niche_id)
      select c.id, n.id from public.creators c join public.niches n on item->'niches' ? n.key
       where c.user_id = account on conflict do nothing;
  end loop;
end
$seed$`;

local(["db", "query", sql]);
console.log(`${creators.length} sample creators are ready.`);
