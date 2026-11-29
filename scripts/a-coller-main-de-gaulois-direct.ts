/**
 * Écrit `.cache/a-coller-main-de-gaulois-direct.sql` (hors de Git) : la migration « regarder un match en direct » de « La
 * main de Gaulois » (28 novembre 2026), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec
 * une dernière ligne de contrôle qui dit sa version et l'interrupteur. Elle se colle APRÈS celle des salles (20261129001000,
 * `scripts/a-coller-main-de-gaulois-salles.ts`) et celle des boss (20261129002000).
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois-direct.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-direct.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129004000";
export const NOM = `${VERSION}_main_de_gaulois_direct`;
export const FICHIER = ".cache/a-coller-main-de-gaulois-direct.sql";
/** La version de ce qui est installé (`internal.main_direct_version()`). */
export const VERSION_DU_DIRECT = 1;
/** La dernière ligne quand tout est installé (l'interrupteur fermé, comme aujourd'hui). */
export const ATTENDU = `main de Gaulois, match en direct : installé, version ${VERSION_DU_DIRECT}, fermée`;

const entete = `-- LA MAIN DE GAULOIS : REGARDER UN MATCH EN DIRECT (28 novembre 2026), à coller en un seul fichier, APRÈS ceux des salles
-- (20261129001000) et des boss (20261129002000).
-- Deux fonctions de lecture : la liste des matchs en cours dans les salles, et un match vu de côté. Celui qui regarde ne voit
-- que des nombres pour les mains et les poses cachées ; les cartes seulement une fois la manche révélée. FERMÉ : seul le
-- pilote peut regarder (ses essais contre la machine). Aucune table ni donnée n'est touchée.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'ajoute que des fonctions ; il n'efface rien. Collé une seconde fois, il ne change rien de plus.
-- Sans les salles de la main (20261129001000), il s'arrête sans rien changer.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.main_matchs') is null
    or to_regprocedure('internal.main_joueur()') is null
    or to_regprocedure('internal.main_nombre(integer)') is null
    or to_regprocedure('internal.duel_salle_trop_d_appels(uuid)') is null
    or to_regprocedure('internal.duel_gaulois_json(uuid)') is null then
    raise exception 'Les salles de la main de Gaulois (20261129001000) ne sont pas installées : les coller d''abord. Rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois_direct', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, les droits (les membres connectés seulement), la migration notée.
select case when internal.main_direct_version() = ${VERSION_DU_DIRECT}
       and has_function_privilege('authenticated', 'public.get_matchs_en_direct_main_gaulois()', 'execute')
       and has_function_privilege('authenticated', 'public.regarder_match_main_gaulois(bigint)', 'execute')
       and not has_function_privilege('anon', 'public.get_matchs_en_direct_main_gaulois()', 'execute')
       and not has_function_privilege('anon', 'public.regarder_match_main_gaulois(bigint)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_match_de_cote(bigint)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_direct_camp(uuid, internal.main_camp, text, integer, integer, boolean)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois, match en direct : installé, version ' || internal.main_direct_version() || ', '
       || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end
     else 'PAS INSTALLÉ (version ' || internal.main_direct_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois-direct.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
