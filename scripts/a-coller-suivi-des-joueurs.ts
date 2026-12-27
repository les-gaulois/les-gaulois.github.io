/**
 * Écrit `.cache/a-coller-suivi-des-joueurs.sql` (hors de Git) : la migration du suivi des joueurs (20261227000900), à coller
 * dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle. À relancer
 * depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-suivi-des-joueurs.ts`. N'envoie
 * rien et ne lit que le dépôt. `tests/unit/suivi-joueurs-serveur.test.ts` colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const NOM = "20261227000900_suivi_des_joueurs";
export const ATTENDU = "suivi des joueurs : installé";
export const FICHIER = ".cache/a-coller-suivi-des-joueurs.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  const entete = `-- LE SUIVI DES JOUEURS (27 décembre 2026), à coller EN ENTIER dans l'éditeur SQL de Supabase, puis « Run ».
-- Il ajoute le salon « suivi » et les dossiers des joueurs. Il n'efface rien et ne touche aucun réglage. Collé une seconde fois, il ne
-- change rien. La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if not (public.robot_discord_salons() ? 'defaites') then
    raise exception 'Le salon des défaites (20261226000600) n''est pas installé. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261227000900', 'suivi_des_joueurs', array[]::text[])
on conflict (version) do nothing;

commit;

select 'suivi des joueurs : '
  || case when public.robot_discord_salons() ? 'suivi'
       and to_regprocedure('public.suivi_agir(bigint, text, text, boolean, text, text)') is not null
       and (select count(*) from supabase_migrations.schema_migrations where version = '20261227000900') = 1
     then 'installé'
     else 'PAS INSTALLÉ' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-suivi-des-joueurs.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes`);
}
