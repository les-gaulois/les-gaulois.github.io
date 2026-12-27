/**
 * Écrit `.cache/a-coller-semaine.sql` (hors de Git) : « La semaine du guerrier » (27 décembre 2026), dans une transaction, notée
 * dans supabase_migrations.schema_migrations, avec une ligne de contrôle. `npx tsx scripts/a-coller-semaine.ts`. N'envoie rien et
 * ne lit que le dépôt.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const migration = readFileSync("supabase/migrations/20261227000800_semaine_du_guerrier.sql", "utf8").split("\r\n").join("\n").trimEnd();
const ATTENDU = "semaine du guerrier : installée";
const texte = `-- LA SEMAINE DU GUERRIER (27 décembre 2026), à coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Il n'efface rien et ne crée aucun statère. Collé une seconde fois, il ne change rien.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'premiers_pas_pris' and column_name = 'annonce') then
    raise exception 'Les premiers pas sur Discord ne sont pas installés : collez-les d''abord. Rien n''a changé.';
  end if;
  if not exists (select 1 from internal.sentier_saisons s where date '2026-12-29' between s.debut and s.fin) then
    raise exception 'La saison 2 du pass n''est pas installée : collez-la d''abord. Rien n''a changé.';
  end if;
end $$;

${migration}

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261227000800', 'semaine_du_guerrier', array[]::text[])
on conflict (version) do nothing;

commit;

select case when (select count(*) from internal.modeles m where not m.en_booster) = 2
       and (select count(*) from internal.modeles m where m.en_booster) = 11
       and has_function_privilege('authenticated', 'public.get_semaine()', 'execute')
       and has_function_privilege('authenticated', 'public.choisir_creature(text)', 'execute')
       and not has_function_privilege('anon', 'public.get_semaine()', 'execute')
       and not has_function_privilege('anon', 'public.ouvrir_semaine(date, integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.semaine_noter(uuid)', 'execute')
       and not has_function_privilege('authenticated', 'public.achats_du_village(bigint)', 'execute')
       and exists (select 1 from cron.job j where j.jobname = 'gal-semaine')
     then '${ATTENDU}' else 'PAS INSTALLÉE' end as controle;
`;

mkdirSync(".cache", { recursive: true });
writeFileSync(".cache/a-coller-semaine.sql", texte);
console.log(`.cache/a-coller-semaine.sql : ${texte.split("\n").length} lignes`);
