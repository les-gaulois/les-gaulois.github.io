/**
 * Écrit `.cache/a-coller-main-de-gaulois-salles.sql` (hors de Git) : la migration de la phase 4 de « La main de Gaulois »
 * (le hasard du serveur et les salles en direct, 28 novembre 2026), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle qui dit sa version et l'interrupteur.
 * Elle se colle APRÈS celle du serveur (20261128002000, `scripts/a-coller-main-de-gaulois.ts`), avant celle de la phase 5.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-salles.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-salles.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129001000";
export const NOM = `${VERSION}_main_de_gaulois_salles`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-salles.sql";
/** La version de ce qui est installé (`internal.main_salles_version()`). */
export const VERSION_DES_SALLES = 1;
/** La dernière ligne quand tout est installé (l'interrupteur fermé, comme au départ). */
export const ATTENDU = `main de Gaulois, hasard, salles et jetons : installés, version ${VERSION_DES_SALLES}, fermée`;

const entete = `-- LA MAIN DE GAULOIS, PHASE 4 (28 novembre 2026), à coller en un seul fichier, APRÈS celui du serveur (20261128002000).
-- Un hasard qu'on ne peut plus retrouver (les pioches mélangées par le serveur, une graine neuve à chaque manche), et les
-- salles en direct entre deux membres (sans mise, ou de 25 à 1 000 statères, avec la bourse égale), et les jetons (100
-- statères par victoire sur un autre membre, 6 par jour, un jour joué avec le clan). FERMÉ : seul le pilote voit les salles,
-- la machine en face ; rien n'est misé, compté ni versé. « Coup pour coup » n'est pas touché.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute des tables, des colonnes et des fonctions ; il n'efface rien. Collé une seconde fois, il
-- ne change rien de plus. Sans la main de Gaulois (20261128002000) ou sans les salles du duel, il s'arrête sans rien changer.
-- Si l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_parties') is null
    or to_regprocedure('internal.main_resoudre(internal.main_camp, internal.main_camp, integer, integer[], bigint)') is null
    or to_regprocedure('internal.main_partie_json(bigint)') is null
    or to_regprocedure('internal.main_finir(bigint, integer, boolean)') is null then
    raise exception 'La main de Gaulois (20261128002000) n''est pas installée : la coller d''abord. Rien n''a changé.';
  end if;
  if to_regclass('internal.duel_cagnotte_mouvements') is null
    or to_regprocedure('internal.duel_salle_trop_d_appels(uuid)') is null
    or to_regprocedure('internal.duel_saison_de_la_cagnotte(date)') is null
    or to_regprocedure('internal.duel_gaulois_json(uuid)') is null
    or to_regprocedure('internal.village_debiter(uuid, text, integer, text)') is null
    or to_regprocedure('internal.village_hasard()') is null then
    raise exception 'Les salles du duel ou le village ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_salles', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, les colonnes du hasard, les tables privées, les jetons, les droits, la tâche de chaque minute, la
-- migration notée.
select case when internal.main_salles_version() = ${VERSION_DES_SALLES}
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_parties' and column_name = 'melanges')
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_parties' and column_name = 'graines')
       and position('main_ouvrir_contre_la_machine' in pg_get_functiondef('public.poser_main_gaulois(bigint, integer, integer[])'::regprocedure)) > 0
       and position('main_paquet_modeste_au_hasard' in pg_get_functiondef('public.commencer_main_gaulois(text, integer)'::regprocedure)) > 0
       and (select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('internal.main_matchs'::regclass, 'internal.main_salle_attentes'::regclass, 'internal.main_jetons'::regclass))
       and not has_table_privilege('authenticated', 'internal.main_matchs', 'select')
       and not has_table_privilege('authenticated', 'internal.main_salle_attentes', 'select')
       and not has_table_privilege('authenticated', 'internal.main_jetons', 'select')
       and internal.main_jeton_stateres() = 100 and internal.main_jetons_par_jour() = 6
       and not has_function_privilege('authenticated', 'internal.main_donner_jeton(uuid, uuid, text)', 'execute')
       and has_function_privilege('authenticated', 'public.get_salles_main_gaulois()', 'execute')
       and has_function_privilege('authenticated', 'public.poser_salle_main_gaulois(bigint, integer, integer[])', 'execute')
       and has_function_privilege('authenticated', 'public.commencer_main_gaulois(text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.get_salles_main_gaulois()', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_salle_finir(bigint, integer, text)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_melanger_au_hasard(integer[])', 'execute')
       and (to_regclass('cron.job') is null or exists (select 1 from cron.job where jobname = 'gal-main-salles'))
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois, hasard, salles et jetons : installés, version ' || internal.main_salles_version() || ', '
       || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end
     else 'PAS INSTALLÉS (version ' || internal.main_salles_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-salles.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
