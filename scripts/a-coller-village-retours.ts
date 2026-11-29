/**
 * Écrit `.cache/a-coller-village-retours.sql` (hors de Git) : la migration « Qui revient » (le pilote, 28 novembre 2026,
 * sur la maquette du bloc de l'onglet Village de la Direction : « Oui, construis-le »), seule, dans une transaction, notée
 * dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle (« Qui revient » de docs/DIRECTION.md).
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-village-retours.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/village-retours.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129007000";
export const NOM = `${VERSION}_village_retours`;
export const FICHIER = ".cache/a-coller-village-retours.sql";
/** Le début de la dernière ligne quand tout est installé ; suivent le nombre de Gaulois et le premier jour noté. */
export const ATTENDU = "qui revient : installé";

const entete = `-- QUI REVIENT (28 novembre 2026), à coller en un seul fichier.
-- En tête de l'onglet Village de la Direction : les jours où chaque Gaulois ouvre Mon Gaulois, combien reviennent, et ce
-- qu'ils font dans le jeu.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute trois fonctions de lecture ; il n'efface rien, n'écrit aucune ligne et ne change aucun
-- solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose le village, le pass, le duel, le casino et le marché déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.gaulois') is null
    or to_regclass('internal.sentier_visites') is null
    or to_regclass('internal.sentier_pris') is null
    or to_regclass('internal.loterie_boosters') is null
    or to_regclass('internal.duel_parties') is null
    or to_regclass('internal.duel_matchs') is null
    or to_regclass('internal.casino_parties') is null
    or to_regclass('internal.forge_fusions') is null
    or to_regclass('internal.marche_offres') is null
    or to_regclass('internal.stateres_mouvements') is null
    or to_regprocedure('internal.sentier_jour(timestamptz)') is null
    or to_regprocedure('internal.require_rank(integer)') is null then
    raise exception 'Le village, le pass, le duel, le casino ou le marché ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'village_retours', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les trois fonctions, la lecture ouverte aux seuls comptes connectés (le rang se vérifie dedans), les deux
-- listes fermées au site, la migration notée ; puis le nombre de Gaulois comptés et le premier jour de visite noté.
select case when to_regprocedure('public.get_village_retours()') is not null
       and has_function_privilege('authenticated', 'public.get_village_retours()', 'execute')
       and not has_function_privilege('anon', 'public.get_village_retours()', 'execute')
       and not has_function_privilege('authenticated', 'internal.retours_gaulois()', 'execute')
       and not has_function_privilege('authenticated', 'internal.retours_venues()', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU} (' || (select count(*) from internal.retours_gaulois()) || ' Gaulois, visites notées depuis le '
       || coalesce((select min(v.jour)::text from internal.sentier_visites v), 'aucun jour') || ')'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-village-retours.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} (… Gaulois, visites notées depuis le …) »`);
}
