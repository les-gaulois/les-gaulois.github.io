/**
 * Écrit `.cache/a-coller-premiers-pas-sur-discord.sql` (hors de Git) : les boosters des premiers pas annoncés sur Discord
 * (27 décembre 2026), dans une transaction, notée dans supabase_migrations.schema_migrations, avec une ligne de contrôle.
 * `npx tsx scripts/a-coller-premiers-pas-sur-discord.ts`. N'envoie rien et ne lit que le dépôt.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const migration = readFileSync("supabase/migrations/20261227000600_premiers_pas_sur_discord.sql", "utf8").split("\r\n").join("\n").trimEnd();
const ATTENDU = "premiers pas sur Discord : installés";
const texte = `-- LES PREMIERS PAS SUR DISCORD (27 décembre 2026), à coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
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
values ('20261227000600', 'premiers_pas_sur_discord', array[]::text[])
on conflict (version) do nothing;

commit;

select case when pg_get_functiondef('public.achats_du_village(bigint)'::regprocedure) like '%premiers_pas_pris%'
       and pg_get_functiondef('public.mentions_discord(text, text[])'::regprocedure) like '%premiers_pas_pris%'
       and has_function_privilege('service_role', 'public.achats_du_village(bigint)', 'execute')
       and not has_function_privilege('authenticated', 'public.achats_du_village(bigint)', 'execute')
       and not has_function_privilege('anon', 'public.mentions_discord(text, text[])', 'execute')
     then '${ATTENDU}' else 'PAS INSTALLÉS' end as controle;
`;

mkdirSync(".cache", { recursive: true });
writeFileSync(".cache/a-coller-premiers-pas-sur-discord.sql", texte);
console.log(`.cache/a-coller-premiers-pas-sur-discord.sql : ${texte.split("\n").length} lignes`);
