/**
 * Écrit `.cache/a-coller-boutique-retiree.sql` (hors de Git) : la migration qui retire la boutique de « Mon Gaulois » (30
 * novembre 2026, 20261130010000), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une
 * dernière ligne de contrôle. À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-boutique-retiree.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est essayé deux fois de
 * suite sur le banc PGlite (`tests/unit/a-coller-boutique-retiree.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261130010000";
export const NOM = `${VERSION}_boutique_retiree`;
export const FICHIER = ".cache/a-coller-boutique-retiree.sql";
export const ATTENDU = "boutique : fermée, le marché et les boosters à sa place";

const entete = `-- LA BOUTIQUE RETIRÉE (30 novembre 2026), à coller en un seul fichier.
-- Dans « Mon Gaulois », la boutique laisse la place au marché et aux boosters : le serveur refuse désormais tout achat à la
-- boutique (objets, bannières, effets, cadres, Gaulois uniques). L'étal du jour du pass reste ouvert.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace cinq fonctions ; il n'efface aucune donnée, ne change aucun solde ni aucun prix.
-- Collé une seconde fois, il ne change rien de plus.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'boutique_retiree', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les cinq achats refusent, l'étal du jour est toujours là, les droits n'ont pas bougé, la migration est notée.
select case when public.acheter_objet('tete', 'bandeau', 100) ->> 'error' = 'boutique_fermee'
       and public.acheter_banniere('', 0) ->> 'error' = 'boutique_fermee'
       and public.acheter_carte('', 0) ->> 'error' = 'boutique_fermee'
       and public.acheter_cadre('', 0) ->> 'error' = 'boutique_fermee'
       and public.acheter_modele('', 0) ->> 'error' = 'boutique_fermee'
       and to_regprocedure('public.acheter_a_l_etal(text, text, integer)') is not null
       and has_function_privilege('authenticated', 'public.acheter_objet(text, text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.acheter_objet(text, text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.acheter_modele(text, integer)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-boutique-retiree.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
