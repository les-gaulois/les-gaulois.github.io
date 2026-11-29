-- La palissade ardente et la course à plusieurs couloirs, au casino des Gaulois (28 novembre 2026, maquette validée par le
-- pilote : « construit »).
--
-- La palissade : une seconde table à choisir avant de lâcher, l'ardente, à côté de la sage (celle de toujours, inchangée).
-- Mise comprise, ses neuf coupes paient, de gauche à droite : 50, 8, 0,5, 0, 0, 0, 0,5, 8 et 50 fois la mise. Le chemin ne
-- change pas (huit choix à une chance sur deux) ; les chances des coupes sur 256 restent 1, 8, 28, 56, 70, 56, 28, 8 et 1.
-- En dixièmes de la mise sur 256 lâchers : 2 × (1 × 500 + 8 × 80 + 28 × 5) = 2 560, soit exactement 256 mises : l'ardente
-- rend en moyenne exactement la mise, comme la sage (2 × (190 + 320 + 420 + 280) + 70 × 2 = 2 560).
-- La course : des jetons sur un ou plusieurs couloirs dans la même course (c0, le couloir 1, à c5, le couloir 6), 200 au plus
-- en tout, comme les paris de la roue et des dés. Chaque couloir paie comme avant (3, 4, 6, 8, 12 et 24 fois, avec 8, 6, 4,
-- 3, 2 et 1 chances sur 24) et rend en moyenne exactement sa mise ; la course entière aussi. Le gagnant est tiré sans
-- regarder les paris. Les règles du site (src/lib/village/casino/palissade.ts et course.ts) disent la même chose ;
-- tests/unit/casino-palissade-course-serveur.test.ts les compare au SQL sur toutes les issues.
--
-- Ce qui s'ajoute, à côté de ce qui existe (les écrans déjà ouverts jouent encore par les appels d'avant) :
-- - internal.casino_palissade_table(p_table) : ce que rendent les neuf coupes d'une table, null pour une table inconnue ;
-- - public.jouer_palissade(p_mise, p_table) : un lâcher sur la table choisie ; public.jouer_palissade(p_mise) reste la sage ;
-- - internal.casino_course_paris() et internal.casino_course_rendu(p_paris, p_gagnant) : les six paris et leur paiement ;
-- - public.jouer_course(p_paris) : une course avec ses paris ; public.jouer_course(p_couloir, p_mise) reste un seul couloir.
-- Mêmes règles d'argent que les coups d'avant : le compte sous son verrou, la mise de départ (200 au plus, en multiples de 10,
-- en chiffres seuls) et la table vérifiées avant le tirage, la mise au journal avant le tirage, le mode GOD sans mise ni gain,
-- et rien qui puisse échouer après le tirage. Aucune contrainte à remplacer : le plus gros rendu, 50 fois 200 = 10 000, tient
-- sous les 50 000 de internal.casino_parties. Ne remplace aucune fonction existante, n'efface rien, ne touche aucune ligne,
-- ne crée aucun statère.

/* ---------- La palissade ardente ---------- */

-- Ce que rendent les neuf coupes de la table p_table, de gauche à droite, en dixièmes de la mise : la sage (celle de
-- toujours, internal.casino_palissade_dixiemes) ou l'ardente ; null pour une autre table.
create or replace function internal.casino_palissade_table(p_table text) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select case p_table
    when 'sage' then internal.casino_palissade_dixiemes()
    when 'ardente' then array[500, 80, 5, 0, 0, 0, 5, 80, 500]
  end
$$;

-- Un lâcher sur la table p_table : { ok, partie, jeu, mise, rendu, god, solde_apres, mise_du_jour, reste_du_jour, table,
-- chemin, coupe }. Le chemin : huit choix, 0 à gauche, 1 à droite, une chance sur deux chacun ; la coupe : le nombre de pas
-- à droite ; elle paie ce que dit la table. Une table inconnue est refusée avant le tirage (pari_invalide).
create or replace function public.jouer_palissade(p_mise integer, p_table text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_god boolean;
  v_mise integer;
  v_dixiemes integer[];
  v_partie bigint;
  v_chemin integer[];
  v_coupe integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_commencer();
    v_mise := internal.casino_mise(p_mise);
    v_dixiemes := internal.casino_palissade_table(p_table);
    if v_dixiemes is null then perform internal.fail('pari_invalide'); end if;
    v_god := internal.casino_en_essai(v_uid);
    v_partie := internal.casino_nouvelle_partie(v_uid, 'palissade', v_god, v_mise, jsonb_build_object('mise', v_mise, 'table', p_table));
    select array_agg(internal.casino_entier(2) order by i) into v_chemin from generate_series(1, 8) i;
    v_coupe := (select sum(c) from unnest(v_chemin) c)::integer;
    return internal.casino_finir(v_uid, v_partie,
      v_mise * v_dixiemes[v_coupe + 1] / 10,
      jsonb_build_object('jeu', 'palissade', 'table', p_table, 'chemin', to_jsonb(v_chemin), 'coupe', v_coupe));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- La course à plusieurs couloirs ---------- */

-- Les six paris de la course, dans l'ordre du contrat (PARIS_DE_LA_COURSE de src/lib/village/contrat-casino.ts).
create or replace function internal.casino_course_paris() returns text[]
language sql immutable set search_path = public, pg_temp as $$ select array['c0', 'c1', 'c2', 'c3', 'c4', 'c5'] $$;

-- Ce que rend chaque pari quand le couloir p_gagnant gagne, mise comprise : { total, par_pari }. Seul le pari du gagnant
-- rend quelque chose, sa mise fois ce que paie son couloir (internal.casino_course_fois).
create or replace function internal.casino_course_rendu(p_paris jsonb, p_gagnant integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('total', coalesce(sum(t.g), 0), 'par_pari', coalesce(jsonb_object_agg(t.k, t.g), '{}'::jsonb))
  from (
    select j.key as k, case when j.key = 'c' || p_gagnant::text then (j.value #>> '{}')::numeric::integer * (internal.casino_course_fois())[p_gagnant + 1] else 0 end as g
    from jsonb_each(p_paris) j
  ) t
$$;

-- Une course avec ses paris : { ok, partie, jeu, mise, rendu, god, solde_apres, mise_du_jour, reste_du_jour, gagnant,
-- par_pari }. Les paris vérifiés comme ceux de la roue (internal.casino_paris) ; le gagnant tiré ensuite, sans les regarder.
create or replace function public.jouer_course(p_paris jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_god boolean;
  v_mise integer;
  v_partie bigint;
  v_gagnant integer;
  v_r jsonb;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_commencer();
    v_mise := internal.casino_paris(p_paris, internal.casino_course_paris());
    v_god := internal.casino_en_essai(v_uid);
    v_partie := internal.casino_nouvelle_partie(v_uid, 'course', v_god, v_mise, p_paris);
    v_gagnant := internal.casino_course_couloir(internal.casino_entier(24));
    v_r := internal.casino_course_rendu(p_paris, v_gagnant);
    return internal.casino_finir(v_uid, v_partie, (v_r ->> 'total')::integer,
      jsonb_build_object('jeu', 'course', 'gagnant', v_gagnant, 'par_pari', v_r -> 'par_pari'));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les droits ---------- */

-- Les règles restent fermées aux visiteurs et aux membres ; les deux coups s'ouvrent aux seuls comptes connectés, comme
-- ceux d'avant.
revoke all on function internal.casino_palissade_table(text) from public, anon, authenticated;
revoke all on function internal.casino_course_paris() from public, anon, authenticated;
revoke all on function internal.casino_course_rendu(jsonb, integer) from public, anon, authenticated;
revoke all on function public.jouer_palissade(integer, text) from public, anon, authenticated;
grant execute on function public.jouer_palissade(integer, text) to authenticated;
revoke all on function public.jouer_course(jsonb) from public, anon, authenticated;
grant execute on function public.jouer_course(jsonb) to authenticated;
