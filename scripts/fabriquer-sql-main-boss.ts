/**
 * Le bloc des boss du jour de « La main de Gaulois » dans la migration 20261129002000_main_de_gaulois_boss, écrit depuis
 * `supabase/functions/code-discord/duel/main/boss.ts`, qui fait foi : leur rang dans le cycle, leur titre, leur paquet, leur
 * familier, leur territoire en plus et la machine qui les joue. `tests/unit/main-boss-serveur.test.ts` vérifie que la
 * migration l'a recopié tel quel.
 *
 * Usage : `npx tsx scripts/fabriquer-sql-main-boss.ts <migration.sql>` remplace le bloc `-- <main-boss>` … `-- </main-boss>`
 * de ce fichier encore non appliqué ; sans argument, imprime le bloc.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { BOSS_DE_LA_MAIN } from "../supabase/functions/code-discord/duel/main/boss.ts";
import { NIVEAUX_DE_LA_MAIN, MACHINE_DU_NIVEAU } from "../src/lib/village/contrat-main.ts";
import { blocDansLaMigration } from "./fabriquer-sql-main.ts";

const texte = (s: string): string => `'${s.replace(/'/g, "''")}'`;
const niveauDe = (machine: number): string => {
  const n = NIVEAUX_DE_LA_MAIN.find((x) => MACHINE_DU_NIVEAU[x] === machine);
  if (!n) throw new Error("machine inconnue");
  return n;
};

export function blocSqlDesBoss(): string {
  const lignes = BOSS_DE_LA_MAIN.map((b, rang) => {
    const paquet: string[] = [];
    for (let i = 0; i < b.paquet.length; i += 8) paquet.push("     " + b.paquet.slice(i, i + 8).map(texte).join(", "));
    return `  (${texte(b.id)}, ${rang}, ${texte(b.titre)}, ${texte(b.theme)}, array[\n${paquet.join(",\n")}]::text[],\n   ${texte(b.familier)}, ${b.territoire}, ${texte(niveauDe(b.machine))})`;
  });
  return [
    "-- <main-boss> : écrit par scripts/fabriquer-sql-main-boss.ts ; ne pas modifier à la main.",
    "insert into internal.main_boss (boss, rang, titre, theme, paquet, familier, territoire, niveau) values",
    lignes.join(",\n"),
    "on conflict (boss) do update set rang = excluded.rang, titre = excluded.titre, theme = excluded.theme, paquet = excluded.paquet,",
    "  familier = excluded.familier, territoire = excluded.territoire, niveau = excluded.niveau;",
    "-- </main-boss>",
  ].join("\n");
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/fabriquer-sql-main-boss.ts")) {
  const fichier = process.argv[2];
  if (!fichier) console.log(blocSqlDesBoss());
  else {
    const sql = readFileSync(fichier, "utf8").replace(/\r\n/g, "\n");
    const ancien = blocDansLaMigration(sql, "boss");
    if (!ancien) throw new Error(`bloc main-boss absent de ${fichier}`);
    writeFileSync(fichier, sql.split(ancien).join(blocSqlDesBoss()));
    console.log(`${fichier} : bloc des boss à jour`);
  }
}
