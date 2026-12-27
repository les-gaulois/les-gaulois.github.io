/**
 * Écrit `.cache/a-coller-marche-sans-plafond.sql` (hors de Git) : le marché sans plafond de prix (27 décembre 2026,
 * 20261227000400), dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de
 * contrôle. À relancer après tout changement de la migration : `npx tsx scripts/a-coller-marche-sans-plafond.ts`. N'envoie
 * rien et ne lit que le dépôt. Essayé deux fois de suite sur le banc PGlite (`tests/unit/a-coller-marche-sans-plafond.test.ts`).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261227000400";
export const NOM = `${VERSION}_marche_sans_plafond`;
export const FICHIER = ".cache/a-coller-marche-sans-plafond.sql";
export const ATTENDU = "marché : sans plafond de prix";

const entete = `-- LE MARCHÉ SANS PLAFOND DE PRIX (27 décembre 2026), à coller en un seul fichier.
-- Dans « Mon Gaulois », le vendeur et l'acheteur fixent leur prix : le prix de la rareté n'est plus qu'un repère.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il ajoute une fonction et en remplace huit ; il
-- n'efface aucune donnée, ne change aucun solde ni aucune offre. Collé une seconde fois, il ne change rien de plus.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.marche_deja_a_soi(uuid, text, text)') is null or to_regprocedure('public.demander_au_marche(text, text, numeric)') is null then
    raise exception 'Le marché des cadres et des effets n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'marche_sans_plafond', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les huit fonctions lisent la nouvelle borne, les droits n'ont pas bougé, la migration est notée.
select case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('internal', 'public') and p.proname <> 'marche_prix_max' and p.prosrc like '%internal.marche_prix_max(%') = 8
       and has_function_privilege('authenticated', 'public.vendre_au_marche(text, text, numeric)', 'execute')
       and not has_function_privilege('anon', 'public.vendre_au_marche(text, text, numeric)', 'execute')
       and not has_function_privilege('authenticated', 'internal.marche_prix_max(text, text)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-marche-sans-plafond.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
