/**
 * Écrit `.cache/a-coller-main-de-gaulois.sql` (hors de Git) : la migration de « La main de Gaulois » (le moteur du serveur et
 * les parties contre la machine, phases 1 et 2 du chantier, 28 novembre 2026), seule, dans une transaction, notée dans
 * supabase_migrations.schema_migrations, avec une dernière ligne de contrôle qui dit la version installée et l'interrupteur.
 * À relancer depuis la racine du dépôt après tout changement de la migration : `npx tsx scripts/a-coller-main-de-gaulois.ts`.
 * N'envoie rien et ne lit que le dépôt. Le fichier est essayé sur le banc PGlite (`tests/unit/main-serveur.test.ts`).
 * Pas de String.replace sur le SQL : « $$ » y deviendrait « $ » (piège du dollar double).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
/** La version du moteur que cette migration installe (la version 2 des règles est celle de 20261129010000). */
const VERSION_DE_LA_MAIN = 1;

export const VERSION = "20261128002000";
export const NOM = `${VERSION}_main_de_gaulois`;
export const FICHIER = ".cache/a-coller-main-de-gaulois.sql";
/** La dernière ligne quand tout est installé (l'interrupteur fermé, comme au départ). */
export const ATTENDU = `main de Gaulois : installée, version ${VERSION_DE_LA_MAIN}, fermée`;

const entete = `-- LA MAIN DE GAULOIS (28 novembre 2026), à coller en un seul fichier.
-- Le nouveau duel de cartes de « Mon Gaulois » : son moteur sur le serveur, les paquets des membres et les parties contre la
-- machine. FERMÉ : seul le pilote le voit et y joue ; rien n'est compté, annoncé ni gagné (aucun statère, aucun pas du pass).
-- « Coup pour coup » n'est pas touché.
--
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il contient la seule migration ${NOM}.sql,
-- notée comme appliquée. Il ajoute des tables et des fonctions ; il n'efface rien et ne touche ni les statères, ni la
-- garde-robe, ni le duel en ligne. Collé une seconde fois, il ne change rien de plus.
-- Il suppose le village et le duel déjà installés (en ligne depuis le 22 novembre 2026) : sinon, il s'arrête sans rien changer.
-- Si l'éditeur répond « deadlock detected », rien n'a changé : le recoller.
-- La dernière ligne doit dire « ${ATTENDU} ».

begin;

do $$
begin
  if to_regclass('internal.duel_cartes') is null
    or to_regclass('internal.duel_familiers') is null
    or to_regclass('internal.familiers') is null
    or to_regclass('internal.gaulois_familiers') is null
    or to_regclass('internal.gaulois_inventaire') is null
    or to_regclass('internal.stateres_don_titulaire') is null
    or to_regprocedure('internal.village_acheteur()') is null
    or to_regprocedure('internal.village_hasard()') is null
    or to_regprocedure('internal.village_verrou(uuid)') is null
    or to_regprocedure('internal.gaulois_montre(uuid)') is null
    or to_regprocedure('internal.duel_en_essai(uuid)') is null
    or to_regprocedure('internal.duel_jour(timestamptz)') is null
    or to_regprocedure('internal.limit_exceeded(integer)') is null then
    raise exception 'Le village ou le duel ne sont pas installés : rien n''a changé.';
  end if;
end $$;

`;

const fin = `

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('${VERSION}', 'main_de_gaulois', array[]::text[])
on conflict (version) do nothing;

commit;

-- Le contrôle : la version, le paquet de départ, les familles, les tables privées, les droits, la migration notée.
select case when internal.main_version() = ${VERSION_DE_LA_MAIN}
       and cardinality(internal.main_paquet_de_depart()) = 20
       and internal.main_refus_du_paquet(internal.main_paquet_de_depart()) is null
       and (select count(*) from internal.main_familles) = 16
       and (select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('internal.main_paquets'::regclass, 'internal.main_parties'::regclass))
       and not has_table_privilege('authenticated', 'internal.main_parties', 'select')
       and not has_table_privilege('authenticated', 'internal.main_paquets', 'select')
       and has_function_privilege('authenticated', 'public.get_main_gaulois()', 'execute')
       and has_function_privilege('authenticated', 'public.poser_main_gaulois(bigint, integer, integer[])', 'execute')
       and not has_function_privilege('anon', 'public.get_main_gaulois()', 'execute')
       and not has_function_privilege('anon', 'public.commencer_main_gaulois(text, integer)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_resoudre(internal.main_camp, internal.main_camp, integer, integer[], bigint)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_partie_json(bigint)', 'execute')
       and not has_function_privilege('authenticated', 'internal.main_permis(uuid)', 'execute')
       and exists (select 1 from supabase_migrations.schema_migrations where version = '${VERSION}')
     then 'main de Gaulois : installée, version ' || internal.main_version() || ', '
       || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end
     else 'PAS INSTALLÉE (version ' || internal.main_version() || ')' end as controle;
`;

/** Le fichier à coller : la migration, dans une transaction, notée comme appliquée, puis la ligne de contrôle. */
export function texteAColler(): string {
  const migration = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return entete + migration + fin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-main-de-gaulois.ts")) {
  mkdirSync(".cache", { recursive: true });
  const texte = texteAColler();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} : ${texte.split("\n").length} lignes, ${(texte.match(/\$\$/g) ?? []).length} « $$ »`);
  console.log(`Dernière ligne attendue : « ${ATTENDU} »`);
}
