/**
 * Écrit `.cache/a-coller-boosters-cosmetiques.sql` (hors de Git) : les deux migrations des boosters des cadres et des effets
 * (29 novembre 2026) — les boosters et leurs doubles (20261130000100), puis le marché ouvert à ces doubles (20261130000200)
 * — dans une seule transaction, notées dans supabase_migrations.schema_migrations, avec une dernière ligne de contrôle.
 * À relancer depuis la racine du dépôt après tout changement d'une des deux migrations :
 * `npx tsx scripts/a-coller-boosters-cosmetiques.ts`. N'envoie rien et ne lit que le dépôt. Le fichier est essayé deux fois
 * de suite sur le banc PGlite (`tests/unit/a-coller-boosters-cosmetiques.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const MIGRATIONS = [
  { version: "20261130000100", nom: "boosters_des_cadres_et_des_effets" },
  { version: "20261130000200", nom: "marche_des_cadres_et_des_effets" },
] as const;
export const FICHIER = ".cache/a-coller-boosters-cosmetiques.sql";
export const ATTENDU = "boosters des cadres et des effets : installés, marché ouvert à leurs doubles";

const entete = `-- LES BOOSTERS DES CADRES ET DES EFFETS (29 novembre 2026), à coller en un seul fichier.
-- Dans « Mon Gaulois », deux boosters de plus : celui des cadres et celui des effets de la carte (400 statères). Un cadre
-- ou un effet déjà à soi est un double, qui se vend au marché entre membres.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient les migrations
-- ${MIGRATIONS.map((m) => `${m.version}_${m.nom}.sql`).join(" et ")}, notées comme appliquées. Il ajoute une table et des
-- fonctions, et remplace des fonctions du marché ; il n'efface aucune donnée et ne change aucun solde. Collé une seconde
-- fois, il ne change rien de plus.
-- Il suppose les rayons Cartes et Cadres et le marché déjà installés : sinon, il s'arrête sans rien changer.
-- La dernière ligne doit commencer par « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.cadres') is null
    or to_regclass('internal.cartes') is null
    or to_regclass('internal.gaulois_cadres') is null
    or to_regclass('internal.gaulois_cartes') is null
    or to_regclass('internal.marche_offres') is null
    or to_regclass('internal.marche_demandes') is null
    or to_regprocedure('public.vendre_au_marche(text, text, numeric)') is null
    or to_regprocedure('internal.banniere_prix(text)') is null then
    raise exception 'Les rayons Cartes et Cadres ou le marché ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ${MIGRATIONS.map((m) => `('${m.version}', '${m.nom}', array[]::text[])`).join(", ")}
on conflict (version) do nothing;

commit;

-- Le contrôle : les deux boosters s'ouvrent aux seuls membres connectés, la table des doubles existe, le marché lit les
-- doubles, et les deux migrations sont notées.
select case when to_regclass('internal.cosmetiques_doubles') is not null
       and has_function_privilege('authenticated', 'public.ouvrir_booster_cosmetique(text, integer)', 'execute')
       and not has_function_privilege('anon', 'public.ouvrir_booster_cosmetique(text, integer)', 'execute')
       and has_function_privilege('authenticated', 'public.get_boosters_cosmetiques()', 'execute')
       and position('cosmetique_retirer_double' in pg_get_functiondef('public.mettre_en_vente(text, text, numeric)'::regprocedure)) > 0
       and (select count(*) from supabase_migrations.schema_migrations where version in (${MIGRATIONS.map((m) => `'${m.version}'`).join(", ")})) = ${MIGRATIONS.length}
     then '${ATTENDU}'
     else 'PAS INSTALLÉ' end as controle;
`;

/** Le fichier à coller : les deux migrations, dans une transaction, notées comme appliquées, puis la ligne de contrôle. */
export function texteAColler(): string {
  const corps = MIGRATIONS.map((m) => readFileSync(`supabase/migrations/${m.version}_${m.nom}.sql`, "utf8").split("\r\n").join("\n").trimEnd()).join("\n\n");
  return entete + corps + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-boosters-cosmetiques.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
