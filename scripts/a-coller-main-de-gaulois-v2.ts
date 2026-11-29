/**
 * Écrit `.cache/a-coller-main-de-gaulois-v2.sql` (hors de Git) : la migration de la version 2 des règles de « La main de
 * Gaulois » (29 novembre 2026 : l'effet de chaque carte, les pièges, les fronts, le coup et la mêlée, le nouveau paquet de
 * départ, les boss et la bourse réglés de nouveau), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle. Elle se colle AVANT la mise en ligne du site
 * (l'écran de la version 2 lit les champs qu'elle ajoute), après toutes celles de la main de Gaulois.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-v2.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-parite.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CARTES_DE_LA_MAIN, PIEGE } from "../supabase/functions/code-discord/duel/main/regles.ts";

export const VERSION = "20261129010000";
export const NOM = `${VERSION}_main_de_gaulois_v2`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-v2.sql";
/** La dernière ligne quand tout est installé : la version et le nombre de pièges (les cartes du catalogue d'aujourd'hui). */
export const ATTENDU = `main de Gaulois : règles version 2 installées, ${CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).length} pièges sur ${CARTES_DE_LA_MAIN.length} cartes`;

const entete = `-- LA MAIN DE GAULOIS, VERSION 2 DES RÈGLES (29 novembre 2026), à coller en un seul fichier, AVANT la mise en ligne du site.
-- Chaque carte multiplie le score (plus quand sa condition tient), une carte sur trois de la base au mystique est un piège
-- qui vole le plus gros multiplicateur d'en face, un front par manche, le coup selon l'écart, la mêlée, dos au mur, 230 de
-- territoire ; plus de mots-clés, de rôles ni de bonus de famille. Le paquet de départ, le territoire des boss et les points
-- de la bourse des salles misées sont réglés de nouveau.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace des fonctions du moteur, ajoute quatre champs au type du camp et change des réglages
-- (familles, paquet de départ, boss, bourse) ; il n'efface aucune partie, aucun paquet ni aucun statère. Une partie en cours
-- passe aux nouvelles règles dès sa manche en cours. Collé une seconde fois, il ne change rien de plus. Sans la main de Gaulois,
-- ses salles et son boss, il s'arrête sans rien changer. Si l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_parties') is null or to_regclass('internal.main_matchs') is null or to_regclass('internal.main_boss') is null
    or to_regprocedure('internal.main_resoudre(internal.main_camp, internal.main_camp, integer, integer[], bigint)') is null
    or to_regprocedure('internal.main_ouvrir_au_hasard(internal.main_camp, internal.main_camp, integer)') is null
    or to_regprocedure('internal.main_bourse_points()') is null then
    raise exception 'La main de Gaulois, ses salles ou son boss ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_v2', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, l'effet des cartes, les champs du camp, la bourse, les droits, la migration notée.
select case when internal.main_version() = 2
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_cartes' and column_name = 'effet')
       and exists (select 1 from pg_attribute where attrelid = 'internal.main_camp'::regclass and attname = 'effets' and not attisdropped)
       and (select bool_and(c.k = array_fill(0, array[23])) from internal.main_cartes c)
       and (internal.main_bourse_points())[6] = 12
       and cardinality(internal.main_paquet_de_depart()) = 20 and internal.main_refus_du_paquet(internal.main_paquet_de_depart()) is null
       and not has_function_privilege('authenticated', 'internal.main_camp_v2(internal.main_camp, integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_effet(text, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.poser_main_gaulois(bigint, integer, integer[])', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois : règles version 2 installées, ' || (select count(*) from internal.main_cartes c where c.effet = -1)
       || ' pièges sur ' || (select count(*) from internal.main_cartes) || ' cartes'
     else 'PAS INSTALLÉES (version ' || internal.main_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-v2.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
