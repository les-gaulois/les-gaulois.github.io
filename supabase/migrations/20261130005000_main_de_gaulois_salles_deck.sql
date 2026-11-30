-- La main de Gaulois : le deck de la version 3 dans les salles en direct (30 novembre 2026, maquette « Le deck dans les
-- salles » validée par le pilote : « Oui, construis »).
--
-- Jusqu'ici, les salles jouaient les cartes de la version 3 sans le deck (doctrine, chef, fétiche, réserve). Désormais :
-- - salle sans mise : le deck réglé du paquet joue tel quel (internal.main_deck_pour), chefs des Gaulois uniques compris ;
-- - salle misée, la bourse égale : la réserve compte dans les 28 points avec le paquet, sans carte légendaire, de saison ni
--   divine ; la fétiche et la doctrine sont libres ; seuls les trois chefs de tout Gaulois ; ce qui dépasse reste dehors
--   (jamais un refus d'entrée) ; un paquet sans deck réglé joue Pirate et Contre-espion. Même règle que deckEnSalleMisee de
--   src/lib/village/contrat-main-salles.ts ; l'essai : scripts/essai-main-salles-deck.ts (pire cas 50,3 sur 100, borne 55).
-- - deux fonctions pour l'écran : jouer son chef (la relance pioche tout de suite) et échanger une carte de sa réserve, une
--   fois par match, comme contre la machine ;
-- - l'écran du match voit son deck (doctrine, chef, réserve, fétiche), le deck d'en face (sa doctrine, son chef et s'il a
--   servi, jamais s'il le prépare) et la carte que montre l'espion, ou la main que montre l'augure.
--
-- Rien d'autre ne change : ni le moteur, ni les mises, ni la bourse du paquet à l'entrée. Un match en cours finit sans deck.
-- Aucune donnée n'est effacée. Rejouée, elle se remplace par la même.

/* ---------- Le deck d'un match ---------- */

-- Le deck joué par chaque camp (tel que posé au début : null pour la machine d'un essai), et la carte de la main d'en face
-- que montre l'espion de chacun à la manche en cours (-1 : aucune).
alter table internal.main_matchs add column if not exists deck_a jsonb;
alter table internal.main_matchs add column if not exists deck_b jsonb;
alter table internal.main_matchs add column if not exists vue_a integer not null default -1;
alter table internal.main_matchs add column if not exists vue_b integer not null default -1;

-- Les chefs permis en salle misée : Relance, Grand coup et Contre-espion (CHEFS_EN_SALLE_MISEE).
create or replace function internal.main_salle_chefs_permis() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[1, 2, 3] $$;

-- Le deck d'un paquet sans deck réglé, en salle misée : la doctrine Pirate et le chef Contre-espion (DECK_DE_SALLE_MISEE).
create or replace function internal.main_deck_de_salle_misee() returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('doctrine', 1, 'chef', 3, 'fetiche', null, 'reserve', '[]'::jsonb)
$$;

-- Le deck qui joue en salle misée (deckEnSalleMisee) : sans deck, celui de la salle misée ; sinon le chef d'un Gaulois
-- unique reste dehors, les cartes rares de la réserve aussi, puis les dernières de la réserve tant que paquet et réserve
-- dépassent la bourse. La doctrine et la fétiche restent.
create or replace function internal.main_deck_en_salle_misee(p_paquet text[], p_deck jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_chef integer;
  v_reserve text[] := '{}';
  v_x text;
begin
  if p_deck is null then return internal.main_deck_de_salle_misee(); end if;
  v_chef := coalesce((p_deck ->> 'chef')::integer, 0);
  if v_chef <> 0 and not (v_chef = any (internal.main_salle_chefs_permis())) then v_chef := 0; end if;
  foreach v_x in array coalesce(array(select r.x from jsonb_array_elements_text(coalesce(p_deck -> 'reserve', '[]'::jsonb)) with ordinality r(x, o) order by r.o), '{}') loop
    if coalesce((select c.rar from internal.main_cartes c where c.objet = v_x), 99) < 5 then v_reserve := v_reserve || v_x; end if;
  end loop;
  while cardinality(v_reserve) > 0 and internal.main_bourse_du_paquet(p_paquet) + internal.main_bourse_du_paquet(v_reserve) > internal.main_bourse() loop
    v_reserve := v_reserve[1:cardinality(v_reserve) - 1];
  end loop;
  return jsonb_build_object('doctrine', coalesce((p_deck ->> 'doctrine')::integer, 0), 'chef', v_chef,
    'fetiche', coalesce(p_deck -> 'fetiche', 'null'::jsonb), 'reserve', to_jsonb(v_reserve));
end $$;

-- Le deck d'un joueur dans une salle : celui qu'il a réglé pour ce paquet (ce qui ne se joue plus retiré), passé par la
-- bourse égale en salle misée. Null pour la machine.
create or replace function internal.main_deck_de_salle(p_uid uuid, p_numero integer, p_paquet text[], p_mise integer) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_uid is null then return null; end if;
  if p_mise = 0 then return internal.main_deck_pour(p_uid, p_numero, p_paquet); end if;
  return internal.main_deck_en_salle_misee(p_paquet,
    case when exists (select 1 from internal.main_decks d where d.user_id = p_uid and d.numero = p_numero)
      then internal.main_deck_pour(p_uid, p_numero, p_paquet) end);
end $$;

/* ---------- Le match : son début et ses manches ---------- */

-- Ouvre la manche suivante d'un match (ou la première) : ses camps, son hasard, son temps ; et la carte que montre l'espion
-- de chacun, tirée par le serveur hors de la graine du moteur.
create or replace function internal.main_salle_ouvrir(p_id bigint, p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_secondes integer) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_o record;
  v_ouverte timestamptz := now() + make_interval(secs => p_secondes);
begin
  v_o := internal.main_ouvrir_au_hasard(p_c0, p_c1, p_num);
  update internal.main_matchs m
  set camp_a = v_o.o_c0, camp_b = v_o.o_c1, manche = p_num, graine = v_o.o_g, graines = m.graines || v_o.o_g,
    melanges = m.melanges || v_o.o_melanges, jete_a = 0, jete_b = 0, pose_a = null, pose_b = null,
    vue_a = internal.main_vue_au_hasard(v_o.o_c0, v_o.o_c1, 0), vue_b = internal.main_vue_au_hasard(v_o.o_c1, v_o.o_c0, 0),
    ouverte_le = v_ouverte, limite = v_ouverte + make_interval(secs => internal.main_salle_secondes()),
    machine_le = case when m.essai then v_ouverte + make_interval(secs => 1 + least(7, floor(internal.village_hasard() * 8)::integer)) end
  where m.id = p_id;
end $$;

-- Commence un match : `p_a` attendait, `p_b` le rejoint (null : la machine, dans un essai). Comme avant, et chacun joue son
-- deck (internal.main_deck_de_salle), posé sur son camp avant la première manche.
create or replace function internal.main_salle_commencer(p_a uuid, p_numero_a integer, p_paquet_a text[], p_familier_a text,
  p_b uuid, p_numero_b integer, p_paquet_b text[], p_familier_b text, p_mise integer, p_essai boolean) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n record;
  v_id bigint;
  v_u uuid;
  v_da jsonb := internal.main_deck_de_salle(p_a, p_numero_a, p_paquet_a, p_mise);
  v_db jsonb := internal.main_deck_de_salle(p_b, p_numero_b, p_paquet_b, p_mise);
  v_c0 internal.main_camp;
  v_c1 internal.main_camp;
  v_ouverte timestamptz := now() + make_interval(secs => internal.main_salle_entree());
  v_compte boolean := not p_essai and coalesce((select o.ouvert from internal.main_ouverte o where o.id), false)
    and not internal.duel_en_essai(p_a) and not internal.duel_en_essai(p_b);
begin
  v_n := internal.main_nouveau_duel_au_hasard(p_paquet_a, p_paquet_b, array[-1, case when p_essai then 1 else -1 end],
    coalesce(internal.main_familier(p_familier_a), array[-1, 0]) || coalesce(internal.main_familier(p_familier_b), array[-1, 0]));
  v_c0 := case when v_da is null then v_n.o_c0 else internal.main_camp_avec_le_deck(v_n.o_c0, v_da) end;
  v_c1 := case when v_db is null then v_n.o_c1 else internal.main_camp_avec_le_deck(v_n.o_c1, v_db) end;
  insert into internal.main_matchs (mise, essai, compte, jour, joueur_a, joueur_b, numero_a, numero_b, paquet_a, paquet_b,
    familier_a, familier_b, camp_a, camp_b, graine, melanges, ouverte_le, limite, deck_a, deck_b)
  values (p_mise, p_essai, v_compte, internal.duel_jour(now()), p_a, p_b, p_numero_a, p_numero_b, p_paquet_a, p_paquet_b,
    p_familier_a, p_familier_b, v_c0, v_c1, 1, v_n.o_melanges, v_ouverte, v_ouverte + interval '1 second', v_da, v_db)
  returning id into v_id;
  perform internal.main_salle_ouvrir(v_id, v_c0, v_c1, 1, internal.main_salle_entree());
  if not p_essai and p_mise > 0 then
    -- Les deux mises, dans l'ordre des comptes (règle du journal des statères) ; 'solde_insuffisant' annule tout.
    for v_u in select x from unnest(array[p_a, p_b]) x order by x loop
      perform internal.village_debiter(v_u, 'duel_mise', p_mise, 'main/salle/' || v_id);
    end loop;
  end if;
  delete from internal.main_salle_attentes a where a.user_id = p_a or a.user_id = p_b;
  return v_id;
end $$;

/* ---------- Ce que voit chacun ---------- */

-- Un match tel que le voit un de ses joueurs (MatchDeLaMain du contrat), comme avant, et le deck : de ton côté, l'état de
-- la version 3 de ton camp (internal.main_v3_json), ta réserve et ta fétiche ; d'en face, sa doctrine, son chef et s'il a
-- servi (jamais s'il le prépare, ni ses pièges armés autrement qu'en nombre), et les cartes de sa main que tu vois.
create or replace function internal.main_match_vu(p_id bigint, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'match', m.id,
    'mise', m.mise,
    'essai', m.essai,
    'compte', m.compte,
    -- Ton camp dans le moteur (0 : tu attendais ; 1 : tu as rejoint) : celui des rapports des manches.
    'cote', case when x.moi_a then 0 else 1 end,
    'adversaire', case when m.essai then null when x.moi_a then internal.duel_gaulois_json(m.joueur_b) else internal.duel_gaulois_json(m.joueur_a) end,
    'manche', m.manche,
    'ouverte_le', m.ouverte_le,
    'limite', m.limite,
    'fini', m.fini,
    'verdict', case when m.verdict is null then null when x.moi_a then m.verdict else -m.verdict end,
    'fin', m.fin,
    'gain', case when not m.fini or m.essai or m.mise = 0 then null
      when m.verdict = 0 then m.mise
      when (m.verdict = 1) = x.moi_a then coalesce(m.gain, 0)
      else 0 end,
    'cagnotte', m.cagnotte,
    -- Le jeton que ce match t'a donné (null : aucun) ; `verse` : ses statères sont dans ton solde.
    'jeton', (select jsonb_build_object('stateres', internal.main_jeton_stateres(), 'verse', j.verse_le is not null)
      from internal.main_jetons j where j.user_id = p_uid and j.ref = 'main/salle/' || m.id),
    'commence_le', m.commence_le,
    'fini_le', m.fini_le,
    'moi', internal.main_camp_public(x.mon_camp) || jsonb_build_object(
      'numero', case when x.moi_a then m.numero_a else m.numero_b end,
      'paquet', to_jsonb(internal.main_ids(x.mon_camp)),
      'familier', case when x.moi_a then m.familier_a else m.familier_b end,
      'main', to_jsonb(coalesce((x.mon_camp).main, '{}')),
      'defausse', to_jsonb(coalesce((x.mon_camp).defausse, '{}')),
      'jetees', internal.main_nombre(x.mon_jete),
      'pose', case when x.ma_pose is null then null else to_jsonb(internal.main_places_du_masque((x.mon_camp).main, x.ma_pose)) end,
      'v3', internal.main_v3_json(x.mon_camp, false),
      'reserve', to_jsonb(coalesce((x.mon_camp).reserve, '{}')),
      'fetiche', coalesce(x.mon_deck -> 'fetiche', 'null'::jsonb)),
    'autre', internal.main_camp_public(x.son_camp) || jsonb_build_object(
      'familier', case when x.moi_a then m.familier_b else m.familier_a end,
      'main', coalesce(cardinality((x.son_camp).main), 0),
      'defausse', coalesce(cardinality((x.son_camp).defausse), 0),
      'jetees', case when m.fini then 0 else internal.main_nombre(x.son_jete) end,
      'posees', case when m.fini or x.sa_pose is null then 0 else internal.main_nombre(x.sa_pose) end,
      'v3', internal.main_v3_json(x.son_camp, true),
      'vues', case when m.fini then '[]'::jsonb else internal.main_vues(x.mon_camp, x.son_camp, x.sa_pose, x.ma_vue) end),
    'manches', coalesce((
      select jsonb_agg(jsonb_build_object(
          'jetees', jsonb_build_array(internal.main_nombre((e.v -> 'defausses' ->> 0)::integer), internal.main_nombre((e.v -> 'defausses' ->> 1)::integer)),
          'cartes', jsonb_build_array(
            (select coalesce(jsonb_agg(ia.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 0) with ordinality as p(p, o)),
            (select coalesce(jsonb_agg(ib.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 1) with ordinality as p(p, o))),
          'rapport', e.v -> 'rapport') order by e.i)
      from jsonb_array_elements(m.manches) with ordinality as e(v, i)), '[]'::jsonb))
  from internal.main_matchs m
  cross join lateral (select m.joueur_a is not distinct from p_uid as moi_a) y
  cross join lateral (select y.moi_a,
      case when y.moi_a then m.camp_a else m.camp_b end as mon_camp, case when y.moi_a then m.camp_b else m.camp_a end as son_camp,
      case when y.moi_a then m.jete_a else m.jete_b end as mon_jete, case when y.moi_a then m.jete_b else m.jete_a end as son_jete,
      case when y.moi_a then m.pose_a else m.pose_b end as ma_pose, case when y.moi_a then m.pose_b else m.pose_a end as sa_pose,
      case when y.moi_a then m.deck_a else m.deck_b end as mon_deck, case when y.moi_a then m.vue_a else m.vue_b end as ma_vue) x
  cross join lateral (select internal.main_ids(m.camp_a) as ids) ia
  cross join lateral (select internal.main_ids(m.camp_b) as ids) ib
  where m.id = p_id and (m.joueur_a = p_uid or m.joueur_b = p_uid)
$$;

/* ---------- Le chef et la réserve, en salle ---------- */

-- Ton chef, à la manche p_manche du match p_match, avant ta pose : la relance jette toute ta main et en pioche autant (tout
-- de suite, la défausse mélangée par le serveur) ; un autre chef se prépare pour la pose de cette manche, ou se retire (un
-- second appel), sauf l'augure, qui a déjà montré la main d'en face. Une fois par match. Rend l'état des salles.
create or replace function public.jouer_chef_salle_main_gaulois(p_match bigint, p_manche integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_m internal.main_matchs%rowtype;
  v_a boolean;
  v_c internal.main_camp;
  v_r record;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    v_m := internal.main_match_a_jouer(v_uid, p_match, p_manche);
    v_a := v_m.joueur_a = v_uid;
    v_c := internal.main_camp_v3(case when v_a then v_m.camp_a else v_m.camp_b end, v_m.manche);
    if v_c.chef = 0 or v_c.chef_fait or (v_c.chef = 11 and v_c.chef_manche) then perform internal.fail('chef_refuse'); end if;
    if v_c.chef = 1 then
      v_r := internal.main_relancer_au_hasard(v_c, v_m.graine, v_m.manche, case when v_a then 0 else 1 end);
      if v_a then
        update internal.main_matchs m set camp_a = v_r.o_c, graine = v_r.o_g, melanges = m.melanges || v_r.o_melanges where m.id = v_m.id;
      else
        update internal.main_matchs m set camp_b = v_r.o_c, graine = v_r.o_g, melanges = m.melanges || v_r.o_melanges where m.id = v_m.id;
      end if;
    else
      v_c.chef_manche := not v_c.chef_manche;
      if v_a then
        update internal.main_matchs m set camp_a = v_c where m.id = v_m.id;
      else
        update internal.main_matchs m set camp_b = v_c where m.id = v_m.id;
      end if;
    end if;
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta réserve, une fois par match, à la manche p_manche, avant ta pose : la carte de ta main à la place p_place de ton paquet
-- contre la carte de rang p_k (0 à 2) de ta réserve. Rend l'état des salles.
create or replace function public.echanger_reserve_salle_main_gaulois(p_match bigint, p_manche integer, p_place integer, p_k integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_m internal.main_matchs%rowtype;
  v_a boolean;
  v_c internal.main_camp;
  v_j integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    v_m := internal.main_match_a_jouer(v_uid, p_match, p_manche);
    v_a := v_m.joueur_a = v_uid;
    v_c := internal.main_camp_v3(case when v_a then v_m.camp_a else v_m.camp_b end, v_m.manche);
    v_j := array_position(v_c.main, p_place);
    if p_place is null or v_j is null or p_k is null then perform internal.fail('cartes_invalides'); end if;
    if coalesce(v_c.reserve_faite, false) or p_k not between 0 and coalesce(cardinality(v_c.reserve), 0) - 1
      or exists (select 1 from generate_series(0, coalesce(cardinality(v_c.otages), 0) / 3 - 1) g where v_c.otages[g * 3 + 1] = p_place) then
      perform internal.fail('reserve_refusee');
    end if;
    v_c := internal.main_echanger_reserve(v_c, v_j - 1, p_k);
    if v_a then
      update internal.main_matchs m set camp_a = v_c where m.id = v_m.id;
    else
      update internal.main_matchs m set camp_b = v_c where m.id = v_m.id;
    end if;
    return internal.main_salles_etat(v_uid);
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
    'internal.main_salle_chefs_permis()', 'internal.main_deck_de_salle_misee()', 'internal.main_deck_en_salle_misee(text[], jsonb)',
    'internal.main_deck_de_salle(uuid, integer, text[], integer)',
    'internal.main_salle_ouvrir(bigint, internal.main_camp, internal.main_camp, integer, integer)',
    'internal.main_salle_commencer(uuid, integer, text[], text, uuid, integer, text[], text, integer, boolean)',
    'internal.main_match_vu(bigint, uuid)',
    'public.jouer_chef_salle_main_gaulois(bigint, integer)', 'public.echanger_reserve_salle_main_gaulois(bigint, integer, integer, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

-- Les fonctions de l'écran, pour les membres connectés seulement (chacune revérifie le compte, l'interrupteur et le match).
grant execute on function public.jouer_chef_salle_main_gaulois(bigint, integer) to authenticated;
grant execute on function public.echanger_reserve_salle_main_gaulois(bigint, integer, integer, integer) to authenticated;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : le deck joue dans les salles, ' || cardinality(internal.main_salle_chefs_permis()) || ' chefs en salle misée, '
  || 'bourse de ' || internal.main_bourse() || ' points réserve comprise' as controle;
