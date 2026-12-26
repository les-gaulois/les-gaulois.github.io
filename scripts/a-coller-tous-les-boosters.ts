/**
 * Écrit `.cache/a-coller-tous-les-boosters.sql` (hors de Git) : la migration de tous les boosters sur Discord (26 décembre 2026),
 * seule, dans une transaction, notée comme appliquée, avec une dernière ligne de contrôle. À relancer depuis la racine du
 * dépôt après tout changement de la migration : `npx tsx scripts/a-coller-tous-les-boosters.ts`. N'envoie rien et ne lit que le
 * dépôt. Essayé sur le banc PGlite (`tests/unit/boosters-discord-tous.test.ts`). Pas de String.replace sur le SQL : « $$ »
 * y deviendrait « $ ».
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261226000400";
export const NOM = `${VERSION}_tous_les_boosters_sur_discord`;
export const FICHIER = ".cache/a-coller-tous-les-boosters.sql";
export const ATTENDU = "tous les boosters sur Discord : installés";

const entete = `-- TOUS LES BOOSTERS SUR DISCORD (26 décembre 2026), à coller en un seul fichier.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'efface rien et ne change aucun solde. Collé une seconde fois, il ne change rien de plus.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('public.discord_boosters(text,boolean)') is null
    or to_regprocedure('public.prendre_palier_d_avant(integer)') is null
    or to_regprocedure('public.ouvrir_booster_cosmetique(text,integer)') is null then
    raise exception 'Le premier fichier des boosters sur Discord n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'tous_les_boosters_sur_discord', array[]::text[])
on conflict (version) do update set name = excluded.name;

commit;

select case when has_function_privilege('service_role', 'public.discord_mes_boosters(text)', 'execute')
       and has_function_privilege('service_role', 'public.discord_ouvrir_booster(text,text,integer,text)', 'execute')
       and has_function_privilege('service_role', 'public.rappels_a_envoyer(integer)', 'execute')
       and not has_function_privilege('authenticated', 'public.discord_ouvrir_booster(text,text,integer,text)', 'execute')
       and not has_function_privilege('anon', 'public.discord_mes_boosters(text)', 'execute')
     then '${ATTENDU}'
     else 'PAS INSTALLÉS' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  return entete + readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd() + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-tous-les-boosters.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`${FICHIER} : écrit.`);
}
