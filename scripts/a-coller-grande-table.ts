/**
 * Écrit `.cache/a-coller-grande-table.sql` (hors de Git) : la migration de « La grande table » du casino, le poker en direct
 * entre Gaulois (le pilote, 28 novembre 2026 : « Oui, construis »), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-grande-table.ts`.
 * N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le SQL (piège du dollar double).
 * `tests/unit/grande-table-serveur.test.ts` colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129006000";
export const NOM = `${VERSION}_casino_grande_table`;
export const ATTENDU = "grande table du casino : installée";
export const FICHIER = ".cache/a-coller-grande-table.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  const entete = `-- LA GRANDE TABLE DU CASINO (28 novembre 2026), à coller en un seul fichier.
-- Le poker en direct entre Gaulois : une table de six places, regardée par tous depuis le hall du casino, une file
-- d'attente entre deux parties, une cave de 200 statères rendue en jetons. Le casino ne prend rien.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient une migration, notée comme
-- appliquée : ${NOM}.sql. Il ajoute des tables et des fonctions, remplace la règle du mode GOD sur le journal des
-- statères (deux natures de plus, rien d'effacé), et planifie un réveil chaque minute (pg_cron). Il ne crée aucun statère.
-- Collé une seconde fois, il ne change rien. Il suppose le casino des Gaulois et le duel installés : sinon, il s'arrête sans
-- rien changer.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.casino_commencer()') is null or to_regprocedure('internal.casino_joueur()') is null
     or to_regprocedure('internal.casino_entier(integer)') is null or to_regprocedure('internal.casino_en_essai(uuid)') is null
     or to_regprocedure('internal.duel_gaulois_json(uuid)') is null or to_regprocedure('internal.village_debiter(uuid, text, integer, text)') is null
     or to_regclass('internal.village_god') is null or to_regclass('internal.stateres_mouvements') is null then
    raise exception 'Le casino des Gaulois ou le duel n''est pas installé en entier. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'casino_grande_table', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les appels de la table ouverts aux membres et fermés aux visiteurs, le moteur fermé à tous, les tables, et
-- la migration notée.
select 'grande table du casino : '
  || case when to_regclass('internal.grande_table_places') is not null
       and has_function_privilege('authenticated', 'public.get_grande_table()', 'execute')
       and has_function_privilege('authenticated', 'public.jouer_grande_table(bigint, integer, text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.get_grande_table()', 'execute')
       and not has_function_privilege('authenticated', 'internal.gt_avancer()', 'execute')
       and (select count(*) from supabase_migrations.schema_migrations where version = '${VERSION}') = 1
     then 'installée'
     else 'PAS INSTALLÉE' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-grande-table.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes`);
}
