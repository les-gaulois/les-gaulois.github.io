/**
 * Écrit `.cache/a-coller-duel-cagnotte-gardee.sql` (hors de Git) : la migration qui garde la cagnotte de la saison des
 * duels pour le nouveau duel (20261128003000, choix du pilote du 28 novembre 2026 : « Garde-la au nouveau »), à coller en un
 * seul fichier, dans une transaction, notée dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-duel-cagnotte-gardee.ts`.
 * N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le SQL (piège du dollar double).
 * `tests/unit/duel-cagnotte-gardee.test.ts` colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const NOM = "20261128003000_duel_cagnotte_gardee";
export const ATTENDU = "cagnotte du duel : gardée pour le nouveau duel (saison-1)";
export const FICHIER = ".cache/a-coller-duel-cagnotte-gardee.sql";

/** Le texte du fichier à coller. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  const entete = `-- LA CAGNOTTE DU DUEL GARDÉE POUR LE NOUVEAU DUEL (28 novembre 2026), à coller en un seul fichier.
-- Ton choix : « Garde-la au nouveau ». La cagnotte de la saison 1 ne se partage pas le mardi 29 décembre 2026 à 21 h 30 entre
-- les trois premiers de « Coup pour coup » : elle reste entière, pour la saison du nouveau duel (« La main de Gaulois »), dont
-- la règle de partage te sera proposée avant. Le tableau du duel dit que la cagnotte est gardée.
--
-- À coller une fois le site du jour en ligne (il sait lire une saison sans date de partage).
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient une migration, notée comme
-- appliquée : ${NOM}.sql. Il ajoute une petite table (les saisons gardées) et remplace une fonction (l'heure du partage). Il
-- n'efface rien, ne change aucune ligne, ne crée ni ne déplace aucun statère. Collé une seconde fois, il ne change rien. Il
-- suppose le tableau du duel installé : sinon, il s'arrête sans rien changer ; de même si la saison 1 est déjà partagée.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.duel_saisons_partagees') is null or to_regclass('internal.sentier_saisons') is null
     or to_regprocedure('internal.duel_semaine_fin(date)') is null or to_regprocedure('internal.duel_semaine_de(timestamptz)') is null
     or to_regprocedure('internal.duel_saison_fin(text)') is null then
    raise exception 'Le tableau du duel n''est pas installé. Rien n''a changé.';
  end if;
  if exists (select 1 from internal.duel_saisons_partagees p where p.saison = 'saison-1') then
    raise exception 'La saison 1 est déjà partagée. Rien n''a changé.';
  end if;
end $$;

`;
  const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261128003000', 'duel_cagnotte_gardee', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la saison 1 gardée, sans heure de partage, et la migration notée.
select 'cagnotte du duel : '
  || case when exists (select 1 from internal.duel_saisons_gardees g where g.saison = 'saison-1')
       and internal.duel_saison_partage_le('saison-1') is null
       and exists (select 1 from supabase_migrations.schema_migrations where version = '20261128003000')
     then 'gardée pour le nouveau duel (saison-1)'
     else 'PAS GARDÉE' end as controle;
`;
  return entete + sql + fin;
}

if (process.argv[1] && /a-coller-duel-cagnotte-gardee\.ts$/.test(process.argv[1].split("\\").join("/"))) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(`Écrit : ${FICHIER} (dernière ligne attendue : « ${ATTENDU} »)`);
}
