-- « La main de Gaulois » : regarder un match en direct (28 novembre 2026). Maquette faite du vrai écran, vue et acceptée par
-- le pilote (« Tout, direct compris », puis « Oui, construis-le »). Elle se colle après la phase 4 (20261129001000, les
-- salles) et la phase 5 (20261129002000, les boss). Formes des réponses : src/lib/village/contrat-main-direct.ts.
--
-- - LA LISTE (get_matchs_en_direct_main_gaulois) : les matchs en cours dans les salles de la main, au plus 20, les plus
--   misés d'abord : la salle, la manche, et pour chaque camp le nom, la tenue, la bannière et le territoire. La machine d'un
--   essai n'a ni nom ni tenue (null) : l'écran la dessine.
-- - LE MATCH VU DE CÔTÉ (regarder_match_main_gaulois) : les deux camps, et de chacun SEULEMENT DES NOMBRES pour sa main, sa
--   pioche, sa défausse, ce qu'il a jeté et posé cette manche ; jamais une carte en main ni une carte posée avant la
--   révélation, jamais le paquet, la graine ni les pioches mélangées. Puis la dernière manche jouée : les cartes révélées des
--   deux camps, les scores, les combinaisons, le coup et les territoires. Un match fini se regarde encore 10 minutes.
-- - LE RYTHME : celui des salles (l'écran relit chaque seconde, sans abonnement temps réel), compté dans la même limite
--   d'appels par minute (internal.duel_salle_trop_d_appels). On ne fait que regarder : aucune mise, aucun geste, rien
--   d'écrit hors de ce compteur.
-- - FERMÉE : comme toute la main, seul le titulaire (internal.main_joueur) peut regarder ; il ne voit alors que ses propres
--   essais contre la machine.
--
-- Rien d'autre ne change : ni le moteur, ni les salles, ni leurs tables. Rejouée, elle se remplace par la même.

-- La version de ce qui est installé ici (celle que dit la ligne de contrôle).
create or replace function internal.main_direct_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- Au plus combien de matchs dans la liste, et combien de temps un match fini se regarde encore.
create or replace function internal.main_direct_max() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 20 $$;
create or replace function internal.main_direct_apres_la_fin() returns interval
language sql immutable set search_path = public, pg_temp as $$ select interval '10 minutes' $$;

-- Un joueur d'un match, vu de côté : son nom, sa tenue, sa bannière (comme son adversaire les voit), son territoire. Sans
-- compte (la machine d'un essai, ou un compte effacé) : nom, tenue et bannière à null.
create or replace function internal.main_direct_joueur(p_uid uuid, p_c internal.main_camp) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(internal.duel_gaulois_json(p_uid) - 'familier', jsonb_build_object('nom', null, 'tenue', null, 'banniere', null))
    || jsonb_build_object('vie', p_c.vie, 'vie_max', p_c.vie_max)
$$;

-- Un camp vu de côté : des nombres seulement. La pose cachée compte dans la main du moteur jusqu'à la révélation : elle
-- s'en retire ici, et ne se dit qu'en nombre.
create or replace function internal.main_direct_camp(p_uid uuid, p_c internal.main_camp, p_familier text, p_jete integer, p_pose integer, p_fini boolean)
returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select internal.main_direct_joueur(p_uid, p_c) || jsonb_build_object(
    'familier', p_familier,
    'main', greatest(0, coalesce(cardinality(p_c.main), 0) - case when p_fini or p_pose is null then 0 else internal.main_nombre(p_pose) end),
    'pioche', coalesce(cardinality(p_c.pioche), 0),
    'defausse', coalesce(cardinality(p_c.defausse), 0),
    'posees', case when p_fini or p_pose is null then 0 else internal.main_nombre(p_pose) end,
    'jetees', case when p_fini then 0 else internal.main_nombre(p_jete) end)
$$;

-- Un match vu de côté (MatchVuDeCote du contrat). Le camp 0 est celui qui attendait (a), le camp 1 celui qui l'a rejoint (b).
create or replace function internal.main_match_de_cote(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'match', m.id,
    'mise', m.mise,
    'essai', m.essai,
    'manche', m.manche,
    'ouverte_le', m.ouverte_le,
    'limite', m.limite,
    'fini', m.fini,
    'vainqueur', case m.verdict when 1 then 0 when -1 then 1 end,
    'camps', jsonb_build_array(
      internal.main_direct_camp(m.joueur_a, m.camp_a, m.familier_a, m.jete_a, m.pose_a, m.fini),
      internal.main_direct_camp(case when m.essai then null else m.joueur_b end, m.camp_b, m.familier_b, m.jete_b, m.pose_b, m.fini)),
    -- La dernière manche jouée, révélée ; le territoire d'après, celui des camps maintenant.
    'derniere', (
      select jsonb_build_object(
          'num', (e.v -> 'rapport' ->> 'num')::integer,
          'cartes', jsonb_build_array(
            (select coalesce(jsonb_agg(m.paquet_a[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 0) with ordinality as p(p, o)),
            (select coalesce(jsonb_agg(m.paquet_b[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 1) with ordinality as p(p, o))),
          'scores', e.v -> 'rapport' -> 'scores',
          'combinaisons', e.v -> 'rapport' -> 'combinaisons',
          'gagnant', (e.v -> 'rapport' ->> 'gagnant')::integer,
          'degats', (e.v -> 'rapport' ->> 'degats')::integer,
          'vieAvant', e.v -> 'rapport' -> 'vieAvant',
          'vieApres', jsonb_build_array((m.camp_a).vie, (m.camp_b).vie))
      from jsonb_array_elements(m.manches) with ordinality as e(v, i)
      order by e.i desc
      limit 1))
  from internal.main_matchs m
  where m.id = p_id
$$;

/* ---------- Pour les membres ---------- */

-- Les matchs en cours dans les salles de la main, à regarder (ListeDesMatchsEnDirect du contrat).
create or replace function public.get_matchs_en_direct_main_gaulois() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  begin
    v_uid := internal.main_joueur();
    if internal.duel_salle_trop_d_appels(v_uid) then perform internal.fail('rate_limited'); end if;
    return jsonb_build_object(
      'ok', true,
      'maintenant', now(),
      'matchs', coalesce((
        select jsonb_agg(jsonb_build_object(
            'match', x.id, 'mise', x.mise, 'essai', x.essai, 'manche', x.manche,
            'camps', jsonb_build_array(
              internal.main_direct_joueur(x.joueur_a, x.camp_a),
              internal.main_direct_joueur(case when x.essai then null else x.joueur_b end, x.camp_b)))
          order by x.mise desc, x.id)
        from (select m.* from internal.main_matchs m where not m.fini order by m.mise desc, m.id limit internal.main_direct_max()) x), '[]'::jsonb));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Un match vu de côté, relu chaque seconde pendant qu'on le regarde (RegardDuMatch du contrat) ; `match` à null quand il
-- n'existe pas, ou qu'il est fini depuis plus de 10 minutes.
create or replace function public.regarder_match_main_gaulois(p_match bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  begin
    v_uid := internal.main_joueur();
    if internal.duel_salle_trop_d_appels(v_uid) then perform internal.fail('rate_limited'); end if;
    if p_match is null then perform internal.fail('invalid_request'); end if;
    return jsonb_build_object(
      'ok', true,
      'maintenant', now(),
      'match', (select internal.main_match_de_cote(m.id) from internal.main_matchs m
        where m.id = p_match and (not m.fini or m.fini_le > now() - internal.main_direct_apres_la_fin())));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.main_direct_version()', 'internal.main_direct_max()', 'internal.main_direct_apres_la_fin()',
    'internal.main_direct_joueur(uuid, internal.main_camp)',
    'internal.main_direct_camp(uuid, internal.main_camp, text, integer, integer, boolean)',
    'internal.main_match_de_cote(bigint)',
    'public.get_matchs_en_direct_main_gaulois()', 'public.regarder_match_main_gaulois(bigint)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

-- Les deux fonctions de l'écran, pour les membres connectés seulement (chacune revérifie le compte et l'interrupteur).
grant execute on function public.get_matchs_en_direct_main_gaulois() to authenticated;
grant execute on function public.regarder_match_main_gaulois(bigint) to authenticated;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois, match en direct : installé, version ' || internal.main_direct_version() || ', '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
