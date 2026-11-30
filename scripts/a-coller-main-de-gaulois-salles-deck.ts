/**
 * Écrit `.cache/a-coller-main-de-gaulois-salles-deck.sql` (hors de Git) : la migration du deck dans les salles en direct de
 * « La main de Gaulois » (30 novembre 2026 : la réserve dans la bourse de 28 points, sans carte rare ; fétiche et doctrine
 * libres ; seuls les chefs de tout Gaulois en salle misée ; Pirate et Contre-espion pour un paquet sans deck ; le chef et la
 * réserve jouables en salle), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une
 * dernière ligne de contrôle. Elle se colle AVANT la mise en ligne du site (l'écran appelle les deux fonctions qu'elle
 * ajoute), après la version 3 des règles.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-salles-deck.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-salles-deck.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BOURSE_DE_SALLE, CHEFS_EN_SALLE_MISEE } from "../src/lib/village/contrat-main-salles.ts";

export const VERSION = "20261130005000";
export const NOM = `${VERSION}_main_de_gaulois_salles_deck`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-salles-deck.sql";
/** La dernière ligne quand tout est installé. */
export const ATTENDU = `main de Gaulois : le deck joue dans les salles, ${CHEFS_EN_SALLE_MISEE.length} chefs en salle misée, bourse de ${BOURSE_DE_SALLE} points réserve comprise`;

const entete = `-- LA MAIN DE GAULOIS, LE DECK DANS LES SALLES (30 novembre 2026), à coller en un seul fichier, AVANT la mise en ligne du site.
-- Les salles en direct jouent le deck de chacun. En salle misée : la réserve compte dans les 28 points avec le paquet, sans
-- carte légendaire, de saison ni divine ; la fétiche et la doctrine sont libres ; seuls les trois chefs de tout Gaulois ; un
-- paquet sans deck réglé joue Pirate et Contre-espion. Deux fonctions pour jouer son chef et sa réserve en salle.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute quatre colonnes aux matchs des salles, remplace trois fonctions des salles et en ajoute
-- six ; il n'efface aucun match, aucun paquet ni aucun statère. Un match en cours finit sans deck. Collé une seconde fois, il
-- ne change rien de plus. Sans la version 3 de la main de Gaulois, il s'arrête sans rien changer. Si l'éditeur répond
-- « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_matchs') is null or to_regclass('internal.main_decks') is null
    or to_regprocedure('internal.main_deck_pour(uuid, integer, text[])') is null
    or to_regprocedure('internal.main_vue_au_hasard(internal.main_camp, internal.main_camp, integer)') is null
    or to_regprocedure('internal.main_relancer_au_hasard(internal.main_camp, bigint, integer, integer)') is null then
    raise exception 'La main de Gaulois, ses salles ou sa version 3 ne sont pas installées : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_salles_deck', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les colonnes des matchs, les fonctions et leurs droits, la migration notée.
select case when exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_matchs' and column_name = 'deck_b')
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_matchs' and column_name = 'vue_b')
       and to_regprocedure('internal.main_deck_en_salle_misee(text[], jsonb)') is not null
       and not has_function_privilege('authenticated', 'internal.main_deck_en_salle_misee(text[], jsonb)', 'execute')
       and not has_function_privilege('anon', 'public.jouer_chef_salle_main_gaulois(bigint, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.jouer_chef_salle_main_gaulois(bigint, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.echanger_reserve_salle_main_gaulois(bigint, integer, integer, integer)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois : le deck joue dans les salles, ' || cardinality(internal.main_salle_chefs_permis()) || ' chefs en salle misée, '
       || 'bourse de ' || internal.main_bourse() || ' points réserve comprise'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-salles-deck.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
