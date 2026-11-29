/**
 * Écrit `.cache/a-coller-casino-palissade-course.sql` (hors de Git) : la migration de la palissade ardente et de la course à
 * plusieurs couloirs (maquette validée le 28 novembre 2026), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle (docs/direction/43-le-casino-des-gaulois.md).
 * À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-casino-palissade-course.ts`. N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le
 * SQL (piège du dollar double). `tests/unit/casino-palissade-course-serveur.test.ts` colle ce fichier deux fois sur le banc
 * PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129004100";
export const NOM = `${VERSION}_casino_palissade_ardente_course_paris`;
export const ATTENDU = "palissade ardente et course : installées";
export const FICHIER = ".cache/a-coller-casino-palissade-course.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  const entete = `-- LA PALISSADE ARDENTE ET LA COURSE À PLUSIEURS COULOIRS (28 novembre 2026), à coller en un seul fichier.
-- La palissade : une seconde table, l'ardente (50, 8, 0,5, 0, 0, 0, 0,5, 8 et 50 fois la mise), à côté de la sage. La
-- course : des jetons sur plusieurs couloirs dans la même course, 200 au plus en tout. Chacune rend exactement la mise en
-- moyenne, comme avant.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run », AVANT la mise en ligne du site. Il contient
-- une migration, notée comme appliquée : ${NOM}.sql. Il ajoute deux appels (jouer_palissade avec sa table, jouer_course
-- avec ses paris) à côté de ceux d'avant, qui restent, et trois règles. Il n'efface rien, ne touche aucune ligne, ne crée
-- aucun statère. Collé une seconde fois, il ne change rien. Il suppose le casino déjà installé : sinon, il s'arrête sans
-- rien changer.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.casino_palissade_dixiemes()') is null
     or to_regprocedure('internal.casino_course_fois()') is null
     or to_regprocedure('internal.casino_course_couloir(integer)') is null
     or to_regprocedure('internal.casino_paris(jsonb, text[])') is null
     or to_regprocedure('internal.casino_finir(uuid, bigint, integer, jsonb)') is null
     or to_regprocedure('public.jouer_palissade(integer)') is null
     or to_regprocedure('public.jouer_course(integer, integer)') is null then
    raise exception 'Le casino des Gaulois n''est pas installé. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'casino_palissade_ardente_course_paris', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les deux tables de la palissade, le paiement d'une course à trois couloirs, les appels d'avant toujours là,
-- les nouveaux ouverts aux membres et fermés aux visiteurs, les règles fermées à tous, et la migration notée.
select 'palissade ardente et course : '
  || case when internal.casino_palissade_table('ardente') = array[500, 80, 5, 0, 0, 0, 5, 80, 500]
       and internal.casino_palissade_table('sage') = internal.casino_palissade_dixiemes()
       and internal.casino_palissade_table('autre') is null
       and (internal.casino_course_rendu('{"c0": 50, "c3": 20, "c5": 10}'::jsonb, 5) ->> 'total')::integer = 240
       and (internal.casino_course_rendu('{"c0": 50, "c3": 20, "c5": 10}'::jsonb, 1) ->> 'total')::integer = 0
       and to_regprocedure('public.jouer_palissade(integer)') is not null
       and to_regprocedure('public.jouer_course(integer, integer)') is not null
       and has_function_privilege('authenticated', 'public.jouer_palissade(integer, text)', 'execute')
       and not has_function_privilege('anon', 'public.jouer_palissade(integer, text)', 'execute')
       and has_function_privilege('authenticated', 'public.jouer_course(jsonb)', 'execute')
       and not has_function_privilege('anon', 'public.jouer_course(jsonb)', 'execute')
       and not has_function_privilege('authenticated', 'internal.casino_course_rendu(jsonb, integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.casino_palissade_table(text)', 'execute')
       and (select count(*) from supabase_migrations.schema_migrations where version = '${VERSION}') = 1
     then 'installées'
     else 'PAS INSTALLÉES' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1] && /a-coller-casino-palissade-course\.ts$/.test(process.argv[1].split("\\").join("/"))) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`Écrit : ${FICHIER} (dernière ligne attendue : « ${ATTENDU} »)`);
}
