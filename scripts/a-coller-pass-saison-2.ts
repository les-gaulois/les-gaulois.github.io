/**
 * Écrit `.cache/a-coller-pass-saison-2.sql` (hors de Git) : la migration de la saison 2 du pass (26 décembre 2026), seule,
 * dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle. À relancer
 * depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-pass-saison-2.ts`. N'envoie rien
 * et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/pass-saison-2.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261226000100";
export const NOM = `${VERSION}_pass_saison_2`;
export const FICHIER = ".cache/a-coller-pass-saison-2.sql";
export const ATTENDU = "saison 2 du pass : installée";

const entete = `-- LA SAISON 2 DU PASS (26 décembre 2026), à coller en un seul fichier, avant le mardi 29 décembre 2026.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'efface rien et ne change aucun solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose le pass et le duel déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.pass_insignes') is null
    or to_regclass('internal.duel_cartes') is null
    or to_regprocedure('internal.sentier_jours_regles()') is null then
    raise exception 'Le pass ou le duel n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'pass_saison_2', array[]::text[])
on conflict (version) do nothing;

commit;

select case when exists (select 1 from internal.sentier_saisons where saison = 'saison-2' and debut = date '2026-12-29' and fin = date '2027-02-08' and objet = 'cape-aurore')
       and (select count(*) from internal.sentier_paliers where saison = 'saison-2') = 30
       and exists (select 1 from internal.duel_cartes where objet = 'cape-aurore')
       and has_function_privilege('authenticated', 'public.prendre_palier_d_avant(integer)', 'execute')
       and not has_function_privilege('anon', 'public.prendre_palier_d_avant(integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.sentier_prendre(integer,boolean)', 'execute')
     then '${ATTENDU}, du 29 décembre au 8 février'
     else 'PAS INSTALLÉE' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  return entete + readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd() + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-pass-saison-2.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`${FICHIER} écrit : à coller en entier dans l'éditeur SQL de Supabase.`);
}
