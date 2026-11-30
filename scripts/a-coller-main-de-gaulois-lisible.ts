/**
 * Écrit `.cache/a-coller-main-de-gaulois-lisible.sql` (hors de Git) : la migration des règles lisibles de « La main de
 * Gaulois » (version 4, 30 novembre 2026 : plus de fronts, de mêlée ni de dos au mur hors dernier carré ; condition et deux
 * genres par emplacement ; six pièges), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec
 * une dernière ligne de contrôle. Elle se colle AVANT la mise en ligne du site (l'écran explique les règles de la version 4),
 * après toutes celles de la main de Gaulois.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-lisible.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-parite.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CARTES_DE_LA_MAIN, PIEGE } from "../supabase/functions/code-discord/duel/main/regles.ts";

export const VERSION = "20261201000000";
export const NOM = `${VERSION}_main_de_gaulois_lisible`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-lisible.sql";
const SORTES_EN_JEU = new Set(CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).map((c) => c.sorte)).size;
/** La dernière ligne quand tout est installé : la version, les pièges et leurs sortes, les cartes du catalogue d'aujourd'hui. */
export const ATTENDU = `main de Gaulois : règles lisibles installées (version 4), ${CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).length} pièges de ${SORTES_EN_JEU} sortes sur ${CARTES_DE_LA_MAIN.length} cartes`;

const entete = `-- LA MAIN DE GAULOIS, RÈGLES LISIBLES (version 4, 30 novembre 2026), à coller en un seul fichier, AVANT la mise en ligne du site.
-- Moins de règles, et chacune se voit : plus de front qui change une règle à chaque manche, plus de mêlée, le dos au mur
-- seulement avec la doctrine du dernier carré ; la condition d'une carte vient de son emplacement ; deux bonus par
-- emplacement ; six pièges (corsaire, leurre, miroir, trahison, champ de mines, silo).
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace des fonctions du moteur et la vue des cartes ; il n'efface aucune partie, aucun paquet
-- ni aucun statère. Une partie en cours passe aux nouvelles règles dès sa manche en cours. Collé une seconde fois, il ne
-- change rien de plus. Sans la version 3, il s'arrête sans rien changer. Si l'éditeur répond « deadlock detected », rien
-- n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_lisible', array[]::text[])
on conflict (version) do nothing;

commit;

select case when internal.main_version() = 4
       and to_regprocedure('internal.main_effet(text, integer, integer)') is not null
       and to_regprocedure('internal.main_genre(text, integer, integer, integer)') is not null
       and (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) = ${SORTES_EN_JEU}
       and not has_function_privilege('authenticated', 'internal.main_effet(text, integer, integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_genre(text, integer, integer, integer)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois : règles lisibles installées (version ' || internal.main_version() || '), '
       || (select count(*) from internal.main_cartes c where c.effet = -1) || ' pièges de '
       || (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) || ' sortes sur '
       || (select count(*) from internal.main_cartes) || ' cartes'
     else 'PAS INSTALLÉES (version ' || internal.main_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-lisible.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
