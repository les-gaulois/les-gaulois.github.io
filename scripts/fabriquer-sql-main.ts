/**
 * Les blocs de données de la migration de « La main de Gaulois », écrits depuis le moteur partagé
 * (`supabase/functions/code-discord/duel/main/`) : pour l'instant les seize familles, leurs pièces et leur bonus. Le serveur
 * n'en garde qu'une copie : le TypeScript fait foi, et `tests/unit/main-parite.test.ts` vérifie que la dernière migration
 * qui porte le bloc l'a recopié tel quel. Les cartes, elles, se lisent dans `internal.duel_cartes` (vue
 * `internal.main_cartes`), que tient à jour la migration du duel après chaque objet ajouté.
 *
 * Usage : `npx tsx scripts/fabriquer-sql-main.ts <migration.sql>` remplace, dans ce fichier encore non appliqué, le contenu
 * de chaque bloc `-- <main-…>` … `-- </main-…>` par sa version à jour ; sans argument, imprime les blocs.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { CHAMPS_DU_BONUS, FAMILLES } from "../supabase/functions/code-discord/duel/main/regles.ts";

const texte = (s: string): string => `'${s.replace(/'/g, "''")}'`;

/** Les blocs, dans l'ordre où la migration les attend. */
export function blocsSqlDeLaMain(): Record<string, string> {
  const lignes = FAMILLES.map((f, rang) => `  (${rang}, ${texte(f.id)}, ${f.pieces}, '{${CHAMPS_DU_BONUS.map((k) => f.bonus[k]).join(",")}}')`);
  return {
    familles: [
      "-- <main-familles> : écrit par scripts/fabriquer-sql-main.ts ; ne pas modifier à la main.",
      "insert into internal.main_familles (rang, famille, pieces, bonus) values",
      lignes.join(",\n"),
      "on conflict (rang) do update set famille = excluded.famille, pieces = excluded.pieces, bonus = excluded.bonus;",
      "-- </main-familles>",
    ].join("\n"),
  };
}

/** Le texte d'un bloc dans une migration (de sa ligne d'ouverture à sa ligne de fermeture), ou null. */
export function blocDansLaMigration(sql: string, nom: string): string | null {
  const a = sql.indexOf(`-- <main-${nom}>`), b = sql.indexOf(`-- </main-${nom}>`);
  return a < 0 || b < 0 ? null : sql.slice(a, b + `-- </main-${nom}>`.length);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/fabriquer-sql-main.ts")) {
  const blocs = blocsSqlDeLaMain(), fichier = process.argv[2];
  if (!fichier) for (const b of Object.values(blocs)) console.log(b + "\n");
  else {
    let sql = readFileSync(fichier, "utf8").replace(/\r\n/g, "\n");
    for (const [nom, b] of Object.entries(blocs)) {
      const ancien = blocDansLaMigration(sql, nom);
      if (!ancien) throw new Error(`bloc main-${nom} absent de ${fichier}`);
      sql = sql.split(ancien).join(b);
    }
    writeFileSync(fichier, sql);
    console.log(`${fichier} : ${Object.keys(blocs).length} bloc(s) à jour`);
  }
}
