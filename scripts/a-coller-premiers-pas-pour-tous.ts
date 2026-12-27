/**
 * Écrit `.cache/a-coller-premiers-pas-pour-tous.sql` (hors de Git) : « Les premiers pas du Gaulois » ouverts aux anciens
 * (27 décembre 2026), dans une transaction, notée dans supabase_migrations.schema_migrations, avec une ligne de contrôle.
 * `npx tsx scripts/a-coller-premiers-pas-pour-tous.ts`. N'envoie rien et ne lit que le dépôt.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const migration = readFileSync("supabase/migrations/20261227000300_premiers_pas_pour_tous.sql", "utf8").split("\r\n").join("\n").trimEnd();
const ATTENDU = "premiers pas pour tous : installés";
const texte = `-- LES PREMIERS PAS DU GAULOIS, POUR TOUS (27 décembre 2026), à coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Il n'efface rien et ne crée aucun statère. Collé une seconde fois, il ne change rien.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.premiers_pas_joueurs') is null then
    raise exception 'Les premiers pas ne sont pas installés : collez-les d''abord. Rien n''a changé.';
  end if;
end $$;

${migration}

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261227000300', 'premiers_pas_pour_tous', array[]::text[])
on conflict (version) do nothing;

commit;

select case when pg_get_functiondef('public.get_premiers_pas()'::regprocedure) not like '%v_f.nouveau%'
       and pg_get_functiondef('public.ouvrir_premier_pas(integer)'::regprocedure) not like '%v_f.nouveau%'
       and has_function_privilege('authenticated', 'public.ouvrir_premier_pas(integer)', 'execute')
       and not has_function_privilege('anon', 'public.get_premiers_pas()', 'execute')
       and not has_function_privilege('authenticated', 'public.noter_premiers_pas(jsonb)', 'execute')
     then '${ATTENDU}' else 'PAS INSTALLÉS' end as controle;
`;

mkdirSync(".cache", { recursive: true });
writeFileSync(".cache/a-coller-premiers-pas-pour-tous.sql", texte);
console.log(`.cache/a-coller-premiers-pas-pour-tous.sql : ${texte.split("\n").length} lignes`);
