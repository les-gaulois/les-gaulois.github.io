/**
 * Écrit `.cache/a-coller-marche-cours.sql` (hors de Git) : la migration du marché à part (20261129008000, le cours des objets
 * et les ordres qui se croisent seuls), à coller en un seul fichier, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle (docs/direction/35-1-le-marche-a-part.md). À
 * relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-marche-cours.ts`.
 * N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const VERSION = "20261129008000";
export const NOM = `${VERSION}_marche_cours_et_ordres_croises`;
export const FICHIER = ".cache/a-coller-marche-cours.sql";
export const ATTENDU = "marché à part : installé";
const FONCTIONS = [
  "public.get_cours_du_marche()",
  "public.get_cours_d_un_objet(text, text)",
  "public.get_mes_echanges()",
  "public.demander_au_marche(text, text, numeric)",
  "public.vendre_au_marche(text, text, numeric)",
];

const entete = () => `-- LE MARCHÉ À PART (29 novembre 2026), à coller en un seul fichier.
-- Le cours des objets entre Gaulois (ventes des 30 derniers jours, sans aucun nom), la fiche d'un objet, mes échanges, et
-- les ordres qui se croisent seuls : une demande achète aussitôt une offre déjà là à ce prix ou moins, une offre vend
-- aussitôt à une demande déjà là à ce prix ou plus.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient une migration, notée comme
-- appliquée : ${NOM}.sql. Il ajoute huit fonctions et n'en remplace aucune. Il n'efface rien et ne touche aucune donnée.
-- Collé une seconde fois, il ne change rien. Il suppose le marché qui vit et le tableau du marché déjà collés : sinon, il
-- s'arrête sans rien changer.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.marche_demandes') is null or to_regprocedure('public.servir_demande(bigint)') is null
    or to_regprocedure('internal.boutique_tournante_en_place()') is null then
    raise exception 'Le marché qui vit ou le tableau du marché n''est pas installé. Rien n''a changé.';
  end if;
end $$;

`;

const controles = FONCTIONS.map(
  (f) => `to_regprocedure('${f}') is not null
       and has_function_privilege('authenticated', '${f}', 'execute')
       and not has_function_privilege('anon', '${f}', 'execute')`,
).join("\n       and ");

const fin = () => `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261129008000', 'marche_cours_et_ordres_croises', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : les cinq fonctions publiques sont là, fermées aux visiteurs, ouvertes aux comptes connectés (le serveur
-- revérifie le compte validé), et la migration est notée.
select 'marché à part : '
  || case when ${controles}
       and (select count(*) from supabase_migrations.schema_migrations where version = '20261129008000') = 1
     then 'installé' else 'PAS INSTALLÉ' end as controle;
`;

/** Le texte du fichier à coller : l'en-tête, la migration telle quelle, la note et la ligne de contrôle. */
export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete() + sql + fin();
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-marche-cours.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes`);
}
