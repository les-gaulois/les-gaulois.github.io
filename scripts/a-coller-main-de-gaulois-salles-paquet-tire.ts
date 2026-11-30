/**
 * Écrit `.cache/a-coller-main-de-gaulois-salles-paquet-tire.sql` (hors de Git) : la migration du paquet tiré au sort des
 * salles misées de « La main de Gaulois » (30 novembre 2026, maquette « La bourse percée » : plus de bourse ; au début d'un
 * match misé, le serveur tire l'un des deux paquets et les deux camps le jouent, avec son deck), seule, dans une
 * transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle. Elle se colle AVANT la
 * mise en ligne du site, après celle du deck dans les salles (20261130005000).
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-salles-paquet-tire.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-salles-paquet-tire.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261130009000";
export const NOM = `${VERSION}_main_de_gaulois_salles_paquet_tire`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-salles-paquet-tire.sql";
/** La dernière ligne quand tout est installé. */
export const ATTENDU = "main de Gaulois : en salle misée, un paquet tiré au sort et joué des deux côtés";

const entete = `-- LA MAIN DE GAULOIS, LE PAQUET TIRÉ AU SORT (30 novembre 2026), à coller en un seul fichier, AVANT la mise en ligne du site.
-- En salle misée, plus de bourse : chacun entre avec son paquet ; au début du match, le serveur tire l'un des deux et les
-- deux Gaulois le jouent, avec son deck. La salle sans mise ne change pas.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute une colonne aux matchs des salles, une fonction, et remplace quatre fonctions des salles ;
-- il n'efface aucun match, aucun paquet ni aucun statère. Un match en cours finit comme il a commencé. Collé une seconde
-- fois, il ne change rien de plus. Sans le deck dans les salles (20261130005000), il s'arrête sans rien changer. Si
-- l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_matchs') is null
    or to_regprocedure('internal.main_deck_de_salle(uuid, integer, text[], integer)') is null
    or to_regprocedure('internal.main_camp_avec_le_deck(internal.main_camp, jsonb)') is null
    or not exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_matchs' and column_name = 'deck_b') then
    raise exception 'Le deck dans les salles de la main de Gaulois n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_salles_paquet_tire', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la colonne des matchs, les fonctions et leurs droits, la migration notée.
select case when exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_matchs' and column_name = 'tire')
       and to_regprocedure('internal.main_salle_tirer()') is not null
       and not has_function_privilege('authenticated', 'internal.main_salle_tirer()', 'execute')
       and not has_function_privilege('anon', 'public.entrer_salle_main_gaulois(integer, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.entrer_salle_main_gaulois(integer, integer)', 'execute')
       and position('main_salle_tirer' in pg_get_functiondef('internal.main_salle_commencer(uuid, integer, text[], text, uuid, integer, text[], text, integer, boolean)'::regprocedure)) > 0
       and position('paquet_tire' in pg_get_functiondef('internal.main_match_vu(bigint, uuid)'::regprocedure)) > 0
       and position('main_bourse' in pg_get_functiondef('public.entrer_salle_main_gaulois(integer, integer)'::regprocedure)) = 0
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-salles-paquet-tire.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
