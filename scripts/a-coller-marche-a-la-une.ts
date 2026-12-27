/**
 * Écrit `.cache/a-coller-marche-a-la-une.sql` (hors de Git) : la migration de « À la une » au marché (27 décembre
 * 2026), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-marche-a-la-une.ts`.
 * N'envoie rien et ne lit que le dépôt. Essayé sur le banc PGlite (`tests/unit/marche-a-la-une-serveur.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261227000700";
export const NOM = `${VERSION}_marche_a_la_une`;
export const FICHIER = ".cache/a-coller-marche-a-la-une.sql";
export const ATTENDU = "à la une du marché : installé";

const entete = `-- À LA UNE DU MARCHÉ (27 décembre 2026), à coller en un seul fichier.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'efface rien et ne change aucun solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose l'achat au marché depuis Discord déjà installé : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit être « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.marche_offres_visibles()') is null
    or to_regprocedure('internal.marche_rarete(text,text)') is null
    or to_regclass('internal.marche_messages') is null then
    raise exception 'L''achat au marché depuis Discord n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'marche_a_la_une', array[]::text[])
on conflict (version) do nothing;

commit;

select case when to_regclass('internal.marche_unes') is not null
       and has_function_privilege('service_role', 'public.discord_payer_une(text, bigint, integer)', 'execute')
       and not has_function_privilege('anon', 'public.discord_payer_une(text, bigint, integer)', 'execute')
       and not has_function_privilege('authenticated', 'public.discord_payer_une(text, bigint, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.get_marche_a_la_une()', 'execute')
       and not has_function_privilege('anon', 'public.get_marche_a_la_une()', 'execute')
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  return entete + readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd() + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-marche-a-la-une.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`${FICHIER} écrit : à coller en entier dans l'éditeur SQL de Supabase.`);
}
