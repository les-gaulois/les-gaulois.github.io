/**
 * Écrit `.cache/a-coller-appels-en-vocal.sql` (hors de Git) : la migration « L'appel en vocal » (29 novembre 2026, idée
 * d'un membre retenue par le pilote, avec la liste des vocaux du clan et « je veux plus qu'on puisse coller le lien
 * openfront »), seule, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de
 * contrôle. À relancer depuis la racine du dépôt après tout changement de la migration :
 * `npx tsx scripts/a-coller-appels-en-vocal.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc
 * PGlite (`tests/unit/appels-en-vocal.test.ts`). Pas de String.replace sur le SQL : « $$ » y deviendrait « $ ».
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129009000";
export const NOM = `${VERSION}_appels_en_vocal`;
export const FICHIER = ".cache/a-coller-appels-en-vocal.sql";
/** Le début de la dernière ligne quand tout est installé ; suit le nombre de vocaux. */
export const ATTENDU = "appel en vocal : installé";

const entete = `-- L'APPEL EN VOCAL (29 novembre 2026), à coller en un seul fichier.
-- L'appel du clan ne prend plus de lien OpenFront : on choisit son vocal, et Discord reçoit « Rejoignez @pseudo en
-- Vocal 1 ».
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute la liste des sept vocaux et une colonne aux appels, et remplace trois fonctions des
-- appels ; il n'efface aucune donnée. Collé une seconde fois, il ne change rien de plus.
-- Il suppose les appels sur Discord déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.lobby_calls') is null
    or to_regclass('internal.discord_calls') is null
    or to_regclass('internal.discord_member_pings') is null
    or to_regprocedure('internal.discord_ping_state(uuid)') is null
    or to_regprocedure('internal.discord_post(text,text,boolean)') is null
    or to_regprocedure('internal.discord_unpost(bigint)') is null
    or to_regprocedure('internal.require_rank(integer)') is null then
    raise exception 'Les appels sur Discord ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'appels_en_vocal', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la nouvelle signature ouverte aux seuls comptes connectés, l'ancienne retirée, la liste des vocaux
-- fermée au site, la migration notée ; puis le nombre de vocaux où l'on peut appeler.
select case when to_regprocedure('public.save_lobby_call(text,boolean)') is not null
       and to_regprocedure('public.save_lobby_call(text,text,boolean)') is null
       and has_function_privilege('authenticated', 'public.save_lobby_call(text,boolean)', 'execute')
       and not has_function_privilege('anon', 'public.save_lobby_call(text,boolean)', 'execute')
       and not has_table_privilege('authenticated', 'internal.appel_vocaux', 'select')
       and exists (select 1 from information_schema.columns where table_schema = 'internal' and table_name = 'lobby_calls' and column_name = 'vocal_id')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then '${ATTENDU} (' || (select count(*) from internal.appel_vocaux) || ' vocaux)'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-appels-en-vocal.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
}
