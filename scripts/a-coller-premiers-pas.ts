/**
 * Écrit `.cache/a-coller-premiers-pas.sql` (hors de Git) : les mentions du robot Discord et « Les premiers pas du Gaulois »
 * (27 décembre 2026), deux migrations dans une transaction, notées dans supabase_migrations.schema_migrations, avec une
 * dernière ligne de contrôle. À relancer après tout changement de l'une d'elles : `npx tsx scripts/a-coller-premiers-pas.ts`.
 * N'envoie rien et ne lit que le dépôt.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const NOMS = ["20261227000100_mentions_discord", "20261227000200_premiers_pas"];
const migrations = NOMS.map((nom) => readFileSync(`supabase/migrations/${nom}.sql`, "utf8").split("\r\n").join("\n").trimEnd());
const ATTENDU = "premiers pas et mentions : installés";

const entete = `-- LES PREMIERS PAS DU GAULOIS ET LES MENTIONS SUR DISCORD (27 décembre 2026), à coller en un seul fichier.
-- Un nouveau (moins de 20 parties avec le clan) a sa route de cinq boosters dans « Mon Gaulois » ; le pass a une mission de
-- plus ; le robot peut mentionner sur Discord le joueur dont parle un message.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il n'efface rien et ne crée aucun statère.
-- Collé une seconde fois, il ne change rien.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('public.affiches_a_envoyer()') is null or to_regprocedure('public.get_pass_d_avant()') is null then
    raise exception 'Les affiches ou la saison 2 du pass ne sont pas installées : collez-les d''abord. Rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ${NOMS.map((n) => `('${n.slice(0, 14)}', '${n.slice(15)}', array[]::text[])`).join(", ")}
on conflict (version) do nothing;

commit;

-- Le contrôle : tout est là, et chaque fonction n'est ouverte qu'à qui de droit.
select case when has_function_privilege('authenticated', 'public.get_premiers_pas()', 'execute')
       and has_function_privilege('authenticated', 'public.ouvrir_premier_pas(integer)', 'execute')
       and not has_function_privilege('anon', 'public.get_premiers_pas()', 'execute')
       and not has_function_privilege('authenticated', 'public.mentions_discord(text,text[])', 'execute')
       and not has_function_privilege('authenticated', 'public.noter_premiers_pas(jsonb)', 'execute')
       and has_function_privilege('service_role', 'public.mentions_discord(text,text[])', 'execute')
       and has_function_privilege('service_role', 'public.noter_premiers_pas(jsonb)', 'execute')
       and pg_get_functiondef('public.affiches_a_envoyer()'::regprocedure) like '%premieres%'
       and (select count(*) from supabase_migrations.schema_migrations where version in (${NOMS.map((n) => `'${n.slice(0, 14)}'`).join(", ")})) = ${NOMS.length}
     then '${ATTENDU}' else 'PAS INSTALLÉS' end as controle;
`;

mkdirSync(".cache", { recursive: true });
const texte = entete + migrations.join("\n\n") + fin;
writeFileSync(".cache/a-coller-premiers-pas.sql", texte);
console.log(`.cache/a-coller-premiers-pas.sql : ${texte.split("\n").length} lignes`);
