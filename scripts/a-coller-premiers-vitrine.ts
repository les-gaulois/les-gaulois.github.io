/**
 * Écrit `.cache/a-coller-premiers-vitrine.sql` (hors de Git) : la migration 20261227000500 (les quatre premiers de la vitrine,
 * pour le panneau des rôles), à coller en un seul fichier, dans une transaction, avec une dernière ligne de contrôle.
 * `npx tsx scripts/a-coller-premiers-vitrine.ts`. N'envoie rien et ne lit que le dépôt. Pas de String.replace sur le SQL
 * (piège du dollar double). `tests/unit/premiers-vitrine.test.ts` colle ce fichier deux fois sur le banc PGlite.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const NOM = "20261227000500_premiers_de_la_vitrine";
export const ATTENDU = "premiers de la vitrine : installé";
export const FICHIER = ".cache/a-coller-premiers-vitrine.sql";

export function texteAColler(): string {
  const sql = readFileSync(`supabase/migrations/${NOM}.sql`, "utf8").split("\r\n").join("\n").trimEnd();
  return `-- LES PREMIERS DE LA VITRINE (27 décembre 2026), pour le panneau des rôles sur Discord.
-- À coller EN ENTIER dans l'éditeur SQL de Supabase (SQL Editor), puis « Run ». Il ajoute une fonction de lecture, que seul
-- le site lit. Il n'efface rien et ne touche aucune donnée. Collé une seconde fois, il ne change rien.
-- La dernière ligne doit dire : « ${ATTENDU} ».

begin;

${sql}

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261227000500', 'premiers_de_la_vitrine', array[]::text[])
on conflict (version) do nothing;

commit;

select 'premiers de la vitrine : '
  || case when (public.premiers_de_la_vitrine() ->> 'ok')::boolean
       and has_function_privilege('service_role', 'public.premiers_de_la_vitrine()', 'execute')
       and not has_function_privilege('anon', 'public.premiers_de_la_vitrine()', 'execute')
       and not has_function_privilege('authenticated', 'public.premiers_de_la_vitrine()', 'execute')
       and (select count(*) from supabase_migrations.schema_migrations where version = '20261227000500') = 1
     then 'installé'
     else 'PAS INSTALLÉ' end as controle;
`;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/a-coller-premiers-vitrine.ts")) {
  mkdirSync(".cache", { recursive: true });
  writeFileSync(FICHIER, texteAColler());
  console.log(FICHIER);
}
