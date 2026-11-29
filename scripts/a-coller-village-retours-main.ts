/**
 * Écrit `.cache/a-coller-village-retours-main.sql` (hors de Git) : la migration qui fait compter « La main de Gaulois » dans
 * la ligne « Joué un duel » de « Qui revient » (29 novembre 2026, à l'ouverture du nouveau duel à tous), seule, dans une
 * transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À coller après `.cache/a-coller-village-retours.sql`. À relancer depuis la racine du dépôt après tout changement de la
 * migration : `npx tsx scripts/a-coller-village-retours-main.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est
 * essayé sur le banc PGlite (`tests/unit/village-retours.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129007100";
export const NOM = `${VERSION}_village_retours_main`;
export const FICHIER = ".cache/a-coller-village-retours-main.sql";
export const ATTENDU = "qui revient : le nouveau duel est compté";

const entete = `-- QUI REVIENT, LE NOUVEAU DUEL COMPTÉ (29 novembre 2026), à coller en un seul fichier.
-- Dans l'onglet Village de la Direction, la ligne « Joué un duel » de « Qui revient » compte aussi « La main de Gaulois ».
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace une fonction de lecture ; il n'efface rien, n'écrit aucune ligne et ne change aucun
-- solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose « Qui revient » et la main de Gaulois déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('public.get_village_retours()') is null
    or to_regprocedure('internal.retours_venues()') is null
    or to_regclass('internal.main_parties') is null
    or to_regclass('internal.main_matchs') is null then
    raise exception '« Qui revient » ou la main de Gaulois ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'village_retours_main', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la fonction lit bien les parties et les matchs de la main, ses droits n'ont pas bougé, la migration est notée.
select case when position('internal.main_parties' in pg_get_functiondef('public.get_village_retours()'::regprocedure)) > 0
       and position('internal.main_matchs' in pg_get_functiondef('public.get_village_retours()'::regprocedure)) > 0
       and has_function_privilege('authenticated', 'public.get_village_retours()', 'execute')
       and not has_function_privilege('anon', 'public.get_village_retours()', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-village-retours-main.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
