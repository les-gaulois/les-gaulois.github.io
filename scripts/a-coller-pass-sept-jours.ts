/**
 * Écrit `.cache/a-coller-pass-sept-jours.sql` (hors de Git) : la migration qui rend le pass plus juste (29 novembre 2026 :
 * missions et défi du clan validés pendant une semaine, cible du défi à la médiane des sept jours d'avant, rattrapage unique
 * des missions et défis prouvés), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une
 * dernière ligne de contrôle. À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-pass-sept-jours.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc
 * PGlite (`tests/unit/pass-sept-jours.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129011000";
export const NOM = `${VERSION}_pass_missions_sur_sept_jours`;
export const FICHIER = ".cache/a-coller-pass-sept-jours.sql";
export const ATTENDU = "pass : missions sur sept jours";

const entete = `-- LE PASS PLUS JUSTE (29 novembre 2026), à coller en un seul fichier.
-- Les missions et le défi du clan se valident pendant une semaine ; la cible du défi est la médiane des sept jours d'avant ;
-- les missions et défis de la saison que les faits gardés prouvent sont rendus une fois.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il remplace deux fonctions, en ajoute deux, et ajoute des pas aux comptes ; il n'efface rien et ne change aucun
-- solde ni aucun objet. Collé une seconde fois, il ne change rien de plus.
-- Il suppose le pass déjà installé : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.sentier_regler(uuid)') is null
    or to_regprocedure('internal.sentier_missions_de(uuid,date)') is null
    or to_regprocedure('internal.sentier_ouvrir_jour(date)') is null
    or to_regclass('internal.sentier_gains') is null then
    raise exception 'Le pass n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'pass_missions_sur_sept_jours', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la semaine et la médiane sont en place, les fonctions restent fermées aux visiteurs et aux membres, la
-- migration est notée ; puis le nombre de missions et de défis comptés depuis le début du pass.
select case when to_regprocedure('internal.sentier_regler_jour(uuid,date)') is not null
       and position('sentier_jours_regles' in pg_get_functiondef('internal.sentier_regler(uuid)'::regprocedure)) > 0
       and position('percentile_cont' in pg_get_functiondef('internal.sentier_ouvrir_jour(date)'::regprocedure)) > 0
       and not has_function_privilege('authenticated', 'internal.sentier_regler_jour(uuid,date)', 'execute')
       and not has_function_privilege('anon', 'internal.sentier_regler(uuid)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU} (' || (select count(*) from internal.sentier_gains g where g.source like 'mission/%' or g.source = 'defi')
          || ' missions et défis comptés)'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-pass-sept-jours.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
