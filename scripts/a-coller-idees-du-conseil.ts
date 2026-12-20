/**
 * Écrit `.cache/a-coller-idees-du-conseil.sql` (hors de Git) : la migration des trois idées du conseil du 20 décembre 2026
 * (20261220000100 : « Mes statères », la vitrine classée, le salon du marché), à coller en un seul fichier, dans une
 * transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle. À relancer depuis la
 * racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-idees-du-conseil.ts`. N'envoie rien et
 * ne lit que le dépôt. Pas de String.replace sur le SQL (piège du dollar double). `tests/unit/idees-du-conseil-serveur.test.ts`
 * colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const NOMS = ["20261220000100_releve_vitrine_classee_salon_marche"] as const;
export const ATTENDU = "idées du conseil : installé";
export const FICHIER = ".cache/a-coller-idees-du-conseil.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = NOMS.map((nom) => readFileSync(`supabase/migrations/${nom}.sql`, "utf8").split("\r\n").join("\n").trimEnd()).join("\n\n");
  const entete = `-- TROIS IDÉES DU CONSEIL (20 décembre 2026), à coller en un seul fichier.
-- « Mes statères » : le relevé de sa bourse, à son seul titulaire. La vitrine classée par points de rareté, sur tout ce que
-- chaque Gaulois possède. Le salon « marche », à régler dans Direction > Discord, pour les offres et demandes du marché.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient une migration, notée comme
-- appliquée : ${NOMS.join(".sql, ")}.sql. Il ajoute trois fonctions, remplace get_village et les fonctions des salons du
-- robot, et ajoute « marche » aux salons. Il n'efface rien, ne touche aucun objet, aucun statère, aucun réglage. Collé une
-- seconde fois, il ne change rien. Il suppose le village et les salons du robot déjà installés : sinon, il s'arrête sans
-- rien changer.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.gaulois_inventaire') is null or to_regclass('internal.village_god') is null
     or to_regclass('internal.stateres_mouvements') is null or to_regclass('internal.discord_salons') is null
     or to_regclass('internal.discord_salon_checks') is null or to_regprocedure('internal.gaulois_montre(uuid)') is null then
    raise exception 'Le village des Gaulois ou les salons du robot ne sont pas installés. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261220000100', 'releve_vitrine_classee_salon_marche', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : le relevé existe, le salon du marché est connu du robot, et la migration est notée.
select 'idées du conseil : '
  || case when to_regprocedure('public.get_releve_stateres(integer)') is not null
       and to_regprocedure('internal.village_points_du_compte(uuid)') is not null
       and public.robot_discord_salons() ? 'marche'
       and (select count(*) from supabase_migrations.schema_migrations where version = '20261220000100') = 1
     then 'installé'
     else 'PAS INSTALLÉ' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-idees-du-conseil.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes`);
}
