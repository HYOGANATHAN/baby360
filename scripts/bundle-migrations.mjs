// Baby 360 - assemble les migrations en un seul fichier SQL, à coller dans
// l'éditeur SQL d'un projet Supabase vide. Tout passe ou rien (transaction).
// Le jeu de démonstration (seed.sql) n'est volontairement PAS inclus.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const out = [
  "-- Baby 360 : schéma complet (" + files.length + " migrations), généré par scripts/bundle-migrations.mjs",
  "-- À exécuter UNE fois dans l'éditeur SQL d'un projet Supabase vide. Sans données de démonstration.",
  "begin;",
  ...files.flatMap((f) => ["", `-- >>> ${f}`, readFileSync(join(dir, f), "utf8").trim()]),
  "",
  "commit;",
  "",
].join("\n");
mkdirSync("supabase/deploy", { recursive: true });
writeFileSync("supabase/deploy/schema.sql", out);
console.log(`supabase/deploy/schema.sql : ${files.length} migrations, ${Math.round(out.length / 1024)} Ko`);
