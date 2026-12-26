/**
 * Écrit `.cache/a-coller-marche-discord.sql` (hors de Git) : la migration de l'achat au marché depuis Discord (26 décembre
 * 2026), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-marche-discord.ts`.
 * N'envoie rien et ne lit que le dépôt. Essayé sur le banc PGlite (`tests/unit/marche-discord-serveur.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261226000300";
export const NOM = `${VERSION}_marche_achat_sur_discord`;
export const FICHIER = ".cache/a-coller-marche-discord.sql";
export const ATTENDU = "achat au marché depuis Discord : installé";

const entete = `-- ACHETER AU MARCHÉ DEPUIS DISCORD (26 décembre 2026), à coller en un seul fichier.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il n'efface rien et ne change aucun solde. Collé une seconde fois, il ne change rien de plus.
-- Il suppose le marché déjà installé : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit être « ${ATTENDU} ».

begin;

do $$
begin
  if to_regprocedure('internal.marche_offres_visibles()') is null
    or to_regprocedure('internal.marche_deja_a_soi(uuid,text,text)') is null
    or to_regprocedure('public.acheter_offre(bigint)') is null then
    raise exception 'Le marché n''est pas installé : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'marche_achat_sur_discord', array[]::text[])
on conflict (version) do nothing;

commit;

select case when to_regclass('internal.marche_messages') is not null
       and has_function_privilege('service_role', 'public.discord_acheter_offre(text, bigint)', 'execute')
       and not has_function_privilege('anon', 'public.discord_acheter_offre(text, bigint)', 'execute')
       and not has_function_privilege('authenticated', 'public.discord_acheter_offre(text, bigint)', 'execute')
       and (select count(*) from pg_trigger where tgname in ('marche_offres_fermee', 'marche_offres_retiree', 'marche_demandes_fermee', 'marche_demandes_retiree')) = 4
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  return entete + readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd() + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-marche-discord.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`${FICHIER} écrit : à coller en entier dans l'éditeur SQL de Supabase.`);
}
