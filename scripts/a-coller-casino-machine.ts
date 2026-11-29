/**
 * Écrit `.cache/a-coller-casino-machine.sql` (hors de Git) : la migration des trois forges et de la fournaise de la machine
 * du forgeron (maquette « plus d'adrénaline » du 28 novembre 2026, validée par le pilote), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle (docs/direction/43-le-casino-des-gaulois.md).
 * À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-casino-machine.ts`. N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le SQL
 * (piège du dollar double). `tests/unit/casino-machine-serveur.test.ts` colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129004200";
export const NOM = `${VERSION}_casino_forges_et_fournaise`;
export const ATTENDU = "forges et fournaise : installées";
export const FICHIER = ".cache/a-coller-casino-machine.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  const entete = `-- LA MACHINE DU FORGERON : LES TROIS FORGES ET LA FOURNAISE (maquette du 28 novembre 2026), à coller en un seul fichier.
-- La forge douce, la vive et l'ardente, chacune avec sa table ; la fournaise (trois braises, les coups de marteau, la forge
-- blanche), tirée avant que les rouleaux tournent. Chaque forge rend exactement la mise en moyenne.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient une migration, notée comme
-- appliquée : ${NOM}.sql. Il ajoute les règles des forges et un nouvel appel, public.jouer_machine(p_mise, p_forge) ; le
-- tirage d'avant, public.jouer_machine(p_mise), reste tel quel. Il n'efface rien, ne touche aucune table ni aucune ligne, ne
-- crée aucun statère. Collé une seconde fois, il ne change rien. Il suppose le casino déjà installé : sinon, il s'arrête sans
-- rien changer.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.casino_entier(integer)') is null
     or to_regprocedure('internal.casino_mise(integer)') is null
     or to_regprocedure('internal.casino_commencer()') is null
     or to_regprocedure('internal.casino_nouvelle_partie(uuid, text, boolean, integer, jsonb)') is null
     or to_regprocedure('internal.casino_finir(uuid, bigint, integer, jsonb)') is null
     or to_regprocedure('public.jouer_machine(integer)') is null then
    raise exception 'Le casino des Gaulois n''est pas installé. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'casino_forges_et_fournaise', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : sur 10 000 tirages, chaque forge donne 100 fournaises et rend exactement la mise (la ligne 8 350, la
-- fournaise 100 fois 16,5) ; une fournaise se lit à trois braises ; le nouveau tirage est ouvert aux membres et fermé aux
-- visiteurs, l'ancien aussi ; les règles sont fermées à tous ; la migration est notée.
select 'forges et fournaise : '
  || case when (select bool_and(
                  (select count(*) from generate_series(0, 9999) r where internal.casino_forge_resultat(r, f) = 5) = 100
                  and (select sum(case when internal.casino_forge_resultat(r, f) between 0 and 4
                                       then (internal.casino_forge_fois(f))[internal.casino_forge_resultat(r, f) + 1] else 0 end)
                       from generate_series(0, 9999) r) = 8350)
                from unnest(array['douce', 'vive', 'ardente']) f)
       and internal.casino_forge_lire(array[5, 0, 1, 2, 5, 3, 1, 0, 5]) = 5
       and internal.casino_forge_lire(array[1, 3, 5, 2, 3, 5, 0, 3, 5]) is null
       and internal.casino_fournaise_fois('{"braises": [{"case": 0, "fois": 20}, {"case": 4, "fois": 3}], "blanche": true}'::jsonb) = 73
       and has_function_privilege('authenticated', 'public.jouer_machine(integer, text)', 'execute')
       and not has_function_privilege('anon', 'public.jouer_machine(integer, text)', 'execute')
       and has_function_privilege('authenticated', 'public.jouer_machine(integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.casino_forge_fournaise(integer[])', 'execute')
       and not has_function_privilege('anon', 'internal.casino_forge_cases(integer)', 'execute')
       and (select count(*) from supabase_migrations.schema_migrations where version = '${VERSION}') = 1
     then 'installées'
     else 'PAS INSTALLÉES' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1] && /a-coller-casino-machine\.ts$/.test(process.argv[1].split("\\").join("/"))) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`Écrit : ${FICHIER} (dernière ligne attendue : « ${ATTENDU} »)`);
}
