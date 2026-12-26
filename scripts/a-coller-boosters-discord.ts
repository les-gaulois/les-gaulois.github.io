/**
 * Écrit `.cache/a-coller-boosters-discord.sql` (hors de Git) : la migration des boosters sur Discord (26 décembre 2026),
 * seule, dans une transaction, notée comme appliquée, avec une dernière ligne de contrôle. À relancer depuis la racine du
 * dépôt après tout changement de la migration : `npx tsx scripts/a-coller-boosters-discord.ts`. N'envoie rien et ne lit que le
 * dépôt. Essayé sur le banc PGlite (`tests/unit/boosters-discord-serveur.test.ts`). Pas de String.replace sur le SQL : « $$ »
 * y deviendrait « $ ».
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261226000200";
export const NOM = `${VERSION}_boosters_sur_discord`;
export const FICHIER = ".cache/a-coller-boosters-discord.sql";
export const ATTENDU = "boosters sur Discord : installés";

const entete = `-- LES BOOSTERS SUR DISCORD (26 décembre 2026), à coller en un seul fichier.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'efface rien et ne change aucun solde. Collé une seconde fois, il ne change rien de plus.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.loterie_boosters') is null
    or to_regclass('internal.village_god') is null
    or to_regprocedure('internal.sentier_saison_d_avant(date)') is null then
    raise exception 'La saison 2 du pass n''est pas installée : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'boosters_sur_discord', array[]::text[])
-- Ce numéro a d'abord servi, le 26 décembre 2026, à noter l'achat du marché sur Discord, renuméroté depuis en 20261226000300.
on conflict (version) do update set name = excluded.name;

commit;

select case when has_function_privilege('service_role', 'public.discord_boosters(text,boolean)', 'execute')
       and has_function_privilege('service_role', 'public.discord_rappel(text,boolean,text)', 'execute')
       and has_function_privilege('service_role', 'public.rappels_a_envoyer(integer)', 'execute')
       and has_function_privilege('service_role', 'public.rappel_rendu(text,text)', 'execute')
       and not has_function_privilege('authenticated', 'public.discord_boosters(text,boolean)', 'execute')
       and not has_function_privilege('anon', 'public.rappels_a_envoyer(integer)', 'execute')
       and exists (select 1 from cron.job where jobname = 'gal-rappels')
     then '${ATTENDU}, message privé le lundi à 19 h'
     else 'PAS INSTALLÉS' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  return entete + readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd() + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-boosters-discord.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`${FICHIER} : écrit.`);
}
