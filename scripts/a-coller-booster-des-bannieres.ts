/**
 * Écrit `.cache/a-coller-booster-des-bannieres.sql` (hors de Git) : la migration du booster des bannières de la boutique
 * (30 novembre 2026, 20261130004000), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une
 * dernière ligne de contrôle. À coller après les boosters des cadres et des effets (déjà en ligne). À relancer depuis la
 * racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-booster-des-bannieres.ts`. N'envoie rien
 * et ne lit que le dépôt. Le fichier est essayé deux fois de suite sur le banc PGlite
 * (`tests/unit/a-coller-booster-des-bannieres.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261130004000";
export const NOM = `${VERSION}_booster_des_bannieres`;
export const FICHIER = ".cache/a-coller-booster-des-bannieres.sql";
export const ATTENDU = "booster des bannières : installé, doubles au marché";

const entete = `-- LE BOOSTER DES BANNIÈRES (30 novembre 2026), à coller en un seul fichier.
-- Dans « Mon Gaulois », un booster de plus pour les 40 bannières de la boutique (400 statères). Une bannière déjà à soi est
-- un double, qui se vend au marché. Les 20 trésors restent au booster des trésors, jamais au marché.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace des fonctions et la règle du genre des doubles ; il n'efface aucune donnée et ne change
-- aucun solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose les boosters des cadres et des effets déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.cosmetiques_doubles') is null
    or to_regprocedure('public.ouvrir_booster_cosmetique(text, integer)') is null
    or to_regprocedure('internal.marche_est_cosmetique(text)') is null
    or to_regclass('internal.gaulois_bannieres') is null then
    raise exception 'Les boosters des cadres et des effets ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'booster_des_bannieres', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : le booster sait le genre « banniere » et l'écrit « fanion/… » au journal, le marché le connaît, les doubles
-- l'acceptent, les droits n'ont pas bougé, la migration est notée.
select case when position('fanion' in pg_get_functiondef('public.ouvrir_booster_cosmetique(text, integer)'::regprocedure)) > 0
       and internal.marche_est_cosmetique('banniere')
       and position('banniere' in pg_get_constraintdef((select oid from pg_constraint where conname = 'cosmetiques_doubles_genre_check'))) > 0
       and has_function_privilege('authenticated', 'public.ouvrir_booster_cosmetique(text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.ouvrir_booster_cosmetique(text, integer)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-booster-des-bannieres.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
