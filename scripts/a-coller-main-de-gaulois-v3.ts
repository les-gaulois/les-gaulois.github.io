/**
 * Écrit `.cache/a-coller-main-de-gaulois-v3.sql` (hors de Git) : la migration de la version 3 des règles de « La main de
 * Gaulois » (29 novembre 2026 : 13 sortes de pièges, 13 genres de bonus, la doctrine, le chef, la fétiche et la réserve du
 * deck), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * Elle se colle AVANT la mise en ligne du site (l'écran de la version 3 lit les champs et appelle les fonctions qu'elle
 * ajoute), après toutes celles de la main de Gaulois.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-v3.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-parite.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CARTES_DE_LA_MAIN, PIEGE, SORTES } from "../supabase/functions/code-discord/duel/main/regles.ts";

export const VERSION = "20261130003000";
export const NOM = `${VERSION}_main_de_gaulois_v3`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-v3.sql";
/** La dernière ligne quand tout est installé : la version, les pièges et leurs sortes, les cartes du catalogue d'aujourd'hui. */
export const ATTENDU = `main de Gaulois : règles version 3 installées, ${CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE).length} pièges de ${SORTES.length} sortes sur ${CARTES_DE_LA_MAIN.length} cartes`;

const entete = `-- LA MAIN DE GAULOIS, VERSION 3 DES RÈGLES (29 novembre 2026), à coller en un seul fichier, AVANT la mise en ligne du site.
-- Treize sortes de pièges (corsaire, embargo, leurre, SAM, miroir, champ de mines, silo, piège ciblé, blocus, débarquement,
-- trahison, MIRV, retour de flamme), treize genres de bonus, et le deck de chacun : une doctrine, un chef (son Gaulois), une
-- carte fétiche et une réserve de trois cartes. L'effet d'une carte est le même pour tous.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace des fonctions du moteur, ajoute des champs au type du camp, des colonnes aux paquets et
-- aux parties, et des fonctions pour régler son deck, jouer son chef et sa réserve ; il n'efface aucune partie, aucun paquet
-- ni aucun statère. Une partie en cours passe aux nouvelles règles dès sa manche en cours. Collé une seconde fois, il ne
-- change rien de plus. Sans la main de Gaulois, ses salles, son boss et sa version 2, il s'arrête sans rien changer. Si
-- l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_parties') is null or to_regclass('internal.main_matchs') is null or to_regclass('internal.main_boss') is null
    or to_regprocedure('internal.main_camp_v2(internal.main_camp, integer)') is null
    or to_regprocedure('internal.main_ouvrir_au_hasard(internal.main_camp, internal.main_camp, integer)') is null
    or to_regprocedure('internal.main_hache(text)') is null then
    raise exception 'La main de Gaulois, ses salles, son boss ou sa version 2 ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_v3', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, les sortes et les genres des cartes, les champs du camp, le deck des paquets, les droits, la
-- migration notée.
select case when internal.main_version() = 3
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_cartes' and column_name = 'front_g')
       and exists (select 1 from pg_attribute where attrelid = 'internal.main_camp'::regclass and attname = 'sans_defausse' and not attisdropped)
       and to_regclass('internal.main_decks') is not null
       and (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) = ${SORTES.length}
       and not has_function_privilege('authenticated', 'internal.main_camp_v3(internal.main_camp, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.jouer_chef_main_gaulois(bigint, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.echanger_reserve_main_gaulois(bigint, integer, integer, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.regler_deck_main_gaulois(integer, integer, integer, text, text[])', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois : règles version 3 installées, ' || (select count(*) from internal.main_cartes c where c.effet = -1)
       || ' pièges de ' || (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) || ' sortes sur '
       || (select count(*) from internal.main_cartes) || ' cartes'
     else 'PAS INSTALLÉES (version ' || internal.main_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-v3.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
