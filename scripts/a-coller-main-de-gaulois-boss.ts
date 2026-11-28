/**
 * Écrit `.cache/a-coller-main-de-gaulois-boss.sql` (hors de Git) : la migration de la phase 5 de « La main de Gaulois » (le
 * boss du jour, les pas du pass et l'annonce de la plus belle combinaison, 28 novembre 2026), seule, dans une transaction,
 * notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle qui dit sa version. Elle se colle en
 * dernier : après 20261128002000_main_de_gaulois et 20261129001000_main_de_gaulois_salles, sans quoi elle s'arrête sans
 * rien changer. À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-main-de-gaulois-boss.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le
 * banc PGlite (`tests/unit/main-boss-serveur.test.ts`). Pas de String.replace sur le SQL : « $$ » y deviendrait « $ ».
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BOSS_DE_LA_MAIN } from "../supabase/functions/code-discord/duel/main/boss.ts";

export const VERSION = "20261129002000";
export const NOM = `${VERSION}_main_de_gaulois_boss`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-boss.sql";
/** La version de la phase 5 (`internal.main_boss_version()`). */
export const VERSION_DES_BOSS = 1;
/** La dernière ligne quand tout est installé (le jeu fermé, comme au départ). */
export const ATTENDU = `main de Gaulois, boss du jour : installés, version ${VERSION_DES_BOSS}, ${BOSS_DE_LA_MAIN.length} boss, fermée`;

const entete = `-- LA MAIN DE GAULOIS, PHASE 5 (28 novembre 2026), à coller en un seul fichier, EN DERNIER.
-- Le boss du jour (les onze Gaulois uniques, un paquet à thème chacun), les pas du pass des victoires et l'annonce de la plus
-- belle combinaison sur Discord. Toujours FERMÉ : seul le pilote y joue ; rien n'est compté, annoncé ni gagné tant que le
-- jeu n'est pas ouvert. Jamais de statère. « Coup pour coup » n'est pas touché.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run », APRÈS les fichiers de la main de Gaulois
-- (a-coller-main-de-gaulois.sql) et de ses salles (phase 4). Il contient la seule migration ${NOM}.sql, notée comme
-- appliquée. Il ajoute deux tables et des fonctions, et deux colonnes aux parties ; il n'efface rien. Collé une seconde fois,
-- il ne change rien de plus. Sans les phases d'avant, il s'arrête sans rien changer.
-- Si l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_parties') is null
    or to_regprocedure('internal.main_partie_json(bigint)') is null
    or to_regprocedure('internal.main_nouveau_duel_au_hasard(text[], text[], integer[], integer[])') is null
    or to_regprocedure('internal.main_ouvrir_contre_la_machine(internal.main_camp, internal.main_camp, integer)') is null
    or to_regprocedure('internal.sentier_saison_du(date)') is null
    or to_regprocedure('internal.duel_victoires_avec_pas()') is null
    or to_regprocedure('internal.duel_gaulois_json(uuid)') is null
    or to_regprocedure('internal.member_pseudo(uuid)') is null
    or not exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_parties' and column_name = 'melanges') then
    raise exception 'La main de Gaulois ou ses salles ne sont pas installées : collez-les d''abord ; rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_boss', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, les onze boss et leurs paquets permis, les droits, la migration notée.
select case when internal.main_boss_version() = ${VERSION_DES_BOSS}
       and (select count(*) from internal.main_boss) = ${BOSS_DE_LA_MAIN.length}
       and (select bool_and(internal.main_refus_du_paquet(b.paquet) is null and internal.main_familier(b.familier) is not null) from internal.main_boss b)
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'main_parties' and column_name = 'boss')
       and has_function_privilege('authenticated', 'public.get_boss_main_gaulois()', 'execute')
       and has_function_privilege('authenticated', 'public.commencer_boss_main_gaulois(integer)', 'execute')
       and not has_function_privilege('anon', 'public.get_boss_main_gaulois()', 'execute')
       and not has_function_privilege('authenticated', 'public.main_annonces_a_envoyer()', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_finir(bigint, integer, boolean)', 'execute')
       and not has_table_privilege('authenticated', 'internal.main_annonces', 'select')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois, boss du jour : installés, version ' || internal.main_boss_version() || ', '
       || (select count(*) from internal.main_boss) || ' boss, '
       || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end
     else 'PAS INSTALLÉE (version ' || internal.main_boss_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-boss.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
