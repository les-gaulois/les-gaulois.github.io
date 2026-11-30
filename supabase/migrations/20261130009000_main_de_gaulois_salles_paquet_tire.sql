-- La main de Gaulois : en salle misée, un paquet par match, tiré au sort et joué des deux côtés (30 novembre 2026,
-- maquette « La bourse percée » : le pilote a choisi « Paquet tiré au sort »).
--
-- La mesure (scripts/essai-main-salles-pieges.ts) : sous la bourse de 28 points, un paquet bien choisi battait le paquet de
-- départ jusqu'à 99 fois sur 100 (des pièges qui ne valent rien en points, un emplacement entassé) ; aucune règle de points,
-- de pièges ni de forme ne descendait sous la borne de 55. Un paquet joué des deux côtés : 50.
--
-- Désormais, en salle misée :
-- - chacun entre avec son paquet, sans familier, comme avant ; plus de bourse : aucun paquet n'est refusé pour ses points ;
-- - au début du match, le serveur tire l'un des deux paquets (internal.village_hasard, hors de la graine du moteur) ; les
--   deux camps jouent ce paquet-là, avec le deck réglé de son propriétaire tel qu'il joue sans mise (doctrine, chef, fétiche,
--   réserve ; internal.main_deck_pour) ; le match garde lequel (`tire`), et chacun le voit (`paquet_tire`).
-- La salle sans mise ne change pas : chacun son paquet, son deck et son familier.
--
-- Une colonne ajoutée aux matchs, une fonction ajoutée, quatre fonctions des salles remplacées. Aucun match, paquet ni
-- statère effacé ; un match en cours finit comme il a commencé. Les fonctions de la bourse restent : seule la machine de
-- l'essai (la main fermée, internal.main_salles_balayer) s'en sert encore pour choisir son paquet de défense ; si le sort
-- tire le sien, les deux camps jouent sans deck. Rejouée, elle se remplace par la même.

/* ---------- Le paquet du match ---------- */

-- Le paquet joué des deux côtés d'un match misé : 0 celui de a (qui attendait), 1 celui de b ; null sans mise, ou pour un
-- match commencé avant cette règle.
alter table internal.main_matchs add column if not exists tire smallint check (tire in (0, 1));

-- Le tirage du paquet d'un match misé : l'un des deux, une chance sur deux, par le hasard du serveur.
create or replace function internal.main_salle_tirer() returns integer
language sql volatile set search_path = public, pg_temp as $$
  select case when internal.village_hasard() < 0.5 then 0 else 1 end
$$;

/* ---------- L'entrée : plus de bourse ---------- */

-- Pourquoi ce compte ne peut pas jouer maintenant dans la salle `p_mise` avec ce paquet (numéro, cartes, familier joué), ou
-- null. En salle misée : pas d'essai du mode GOD, 10 matchs par jour, et la mise dans son solde. Plus de bourse : le paquet
-- du match est tiré au sort entre les deux et joué des deux côtés (internal.main_salle_commencer).
create or replace function internal.main_salle_refus(p_uid uuid, p_mise integer, p_numero integer, p_paquet text[], p_familier text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_status public.member_status;
  v_refus text;
begin
  select p.status into v_status from public.profiles p where p.user_id = p_uid;
  if v_status is distinct from 'validated' then return 'not_validated'; end if;
  if not exists (select 1 from internal.gaulois g where g.user_id = p_uid) then return 'no_gaulois'; end if;
  if not internal.main_permis(p_uid) then return 'main_fermee'; end if;
  if p_numero = 0 then
    if p_paquet is distinct from internal.main_paquet_de_depart() then return 'paquet_inconnu'; end if;
    if p_familier is not null and p_familier is distinct from internal.main_familier_du_depart(p_uid) then return 'familier_non_possede'; end if;
  else
    v_refus := internal.main_refus_du_paquet_de(p_uid, p_paquet, p_familier);
    if v_refus is not null then return v_refus; end if;
  end if;
  if p_mise > 0 then
    if internal.duel_en_essai(p_uid) then return 'mode_god'; end if;
    if internal.main_salle_matchs_du_jour(p_uid, internal.duel_jour(now())) >= internal.main_salle_par_jour() then return 'trop_de_matchs'; end if;
    if internal.duel_salle_solde(p_uid) < p_mise then return 'solde_insuffisant'; end if;
  end if;
  return null;
end $$;

-- Entre dans la salle `p_mise` avec le paquet `p_numero` (0 : le paquet de départ ; 1 à 3 : un paquet enregistré), fixé
-- en entrant, avec son familier dans la salle sans mise : rejoint le premier Gaulois qui y attend et peut jouer (le match
-- commence ; en salle misée, les deux mises sont prises), sinon attend. Quitte l'attente d'une autre salle.
create or replace function public.entrer_salle_main_gaulois(p_mise integer, p_numero integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_ouvert boolean := coalesce((select o.ouvert from internal.main_ouverte o where o.id), false);
  v_paquet text[];
  v_familier text;
  v_refus text;
  v_w internal.main_salle_attentes%rowtype;
  v_adv uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    if p_mise is null or not (p_mise = any (internal.main_salles_mises())) then perform internal.fail('salle_inconnue'); end if;
    if p_numero is null or p_numero not between 0 and 3 then perform internal.fail('invalid_request'); end if;
    if exists (select 1 from internal.main_matchs m where not m.fini and (m.joueur_a = v_uid or m.joueur_b = v_uid)) then
      perform internal.fail('match_en_cours');
    end if;
    if p_numero = 0 then
      v_paquet := internal.main_paquet_de_depart();
      v_familier := internal.main_familier_du_depart(v_uid);
    else
      select p.cartes, p.familier into v_paquet, v_familier from internal.main_paquets p where p.user_id = v_uid and p.numero = p_numero;
      if not found then perform internal.fail('paquet_inconnu'); end if;
    end if;
    -- Aucun familier en salle misée.
    if p_mise > 0 then v_familier := null; end if;
    if not v_ouvert then
      -- L'essai du titulaire : il attend, la machine viendra ; rien n'est misé.
      v_refus := internal.main_salle_refus(v_uid, 0, p_numero, v_paquet, v_familier);
      if v_refus is not null then perform internal.fail(v_refus); end if;
      insert into internal.main_salle_attentes as a (user_id, mise, numero, paquet, familier) values (v_uid, p_mise, p_numero, v_paquet, v_familier)
      on conflict (user_id) do update set mise = excluded.mise, numero = excluded.numero, paquet = excluded.paquet, familier = excluded.familier,
        entre_le = now(), vu_le = now();
      return internal.main_salles_etat(v_uid);
    end if;
    v_refus := internal.main_salle_refus(v_uid, p_mise, p_numero, v_paquet, v_familier);
    if v_refus is not null then perform internal.fail(v_refus); end if;
    delete from internal.main_salle_attentes a where a.user_id = v_uid;
    -- Le premier qui attend dans cette salle et peut jouer ; ceux qui ne le peuvent plus quittent la salle. Le choix se fait
    -- sans verrou ; puis les deux comptes, et eux seuls, se verrouillent dans l'ordre : deux appels ne s'attendent jamais en
    -- croix.
    for v_w in select * from internal.main_salle_attentes a where a.mise = p_mise and a.user_id <> v_uid order by a.entre_le, a.user_id loop
      if internal.main_salle_refus(v_w.user_id, p_mise, v_w.numero, v_w.paquet, v_w.familier) is not null
         or exists (select 1 from internal.main_matchs m where not m.fini and (m.joueur_a = v_w.user_id or m.joueur_b = v_w.user_id)) then
        delete from internal.main_salle_attentes a where a.user_id = v_w.user_id;
        continue;
      end if;
      v_adv := v_w.user_id;
      exit;
    end loop;
    if v_adv is not null then
      perform internal.village_verrou(least(v_uid, v_adv));
      perform internal.village_verrou(greatest(v_uid, v_adv));
      -- Relu sous les verrous : s'il ne peut plus jouer (il vient de dépenser), il sort de la salle et tu attends à sa place.
      if internal.main_salle_refus(v_w.user_id, p_mise, v_w.numero, v_w.paquet, v_w.familier) is null then
        perform internal.main_salle_commencer(v_w.user_id, v_w.numero, v_w.paquet, v_w.familier, v_uid, p_numero, v_paquet, v_familier, p_mise, false);
        return internal.main_salles_etat(v_uid);
      end if;
      delete from internal.main_salle_attentes a where a.user_id = v_adv;
    end if;
    insert into internal.main_salle_attentes (user_id, mise, numero, paquet, familier) values (v_uid, p_mise, p_numero, v_paquet, v_familier);
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Le début du match : le paquet tiré ---------- */

-- Commence un match : `p_a` attendait, `p_b` le rejoint (null : la machine, dans un essai). Sans mise, comme avant : chacun
-- joue son paquet et son deck. En salle misée, le serveur tire l'un des deux paquets (internal.main_salle_tirer) et les deux
-- camps le jouent, avec le deck réglé de son propriétaire tel qu'il joue sans mise ; le match garde lequel (`tire`).
create or replace function internal.main_salle_commencer(p_a uuid, p_numero_a integer, p_paquet_a text[], p_familier_a text,
  p_b uuid, p_numero_b integer, p_paquet_b text[], p_familier_b text, p_mise integer, p_essai boolean) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n record;
  v_id bigint;
  v_u uuid;
  -- En salle misée, le paquet du match : 0 celui de a, 1 celui de b ; et son deck, tel qu'il joue sans mise (null : la machine).
  v_tire integer := case when p_mise > 0 then internal.main_salle_tirer() end;
  v_dt jsonb := case v_tire when 0 then internal.main_deck_de_salle(p_a, p_numero_a, p_paquet_a, 0)
    when 1 then internal.main_deck_de_salle(p_b, p_numero_b, p_paquet_b, 0) end;
  v_pa text[] := case when v_tire = 1 then p_paquet_b else p_paquet_a end;
  v_pb text[] := case when v_tire = 0 then p_paquet_a else p_paquet_b end;
  v_da jsonb := case when v_tire is null then internal.main_deck_de_salle(p_a, p_numero_a, p_paquet_a, p_mise) else v_dt end;
  v_db jsonb := case when v_tire is null then internal.main_deck_de_salle(p_b, p_numero_b, p_paquet_b, p_mise) else v_dt end;
  v_c0 internal.main_camp;
  v_c1 internal.main_camp;
  v_ouverte timestamptz := now() + make_interval(secs => internal.main_salle_entree());
  v_compte boolean := not p_essai and coalesce((select o.ouvert from internal.main_ouverte o where o.id), false)
    and not internal.duel_en_essai(p_a) and not internal.duel_en_essai(p_b);
begin
  v_n := internal.main_nouveau_duel_au_hasard(v_pa, v_pb, array[-1, case when p_essai then 1 else -1 end],
    coalesce(internal.main_familier(p_familier_a), array[-1, 0]) || coalesce(internal.main_familier(p_familier_b), array[-1, 0]));
  v_c0 := case when v_da is null then v_n.o_c0 else internal.main_camp_avec_le_deck(v_n.o_c0, v_da) end;
  v_c1 := case when v_db is null then v_n.o_c1 else internal.main_camp_avec_le_deck(v_n.o_c1, v_db) end;
  insert into internal.main_matchs (mise, essai, compte, jour, joueur_a, joueur_b, numero_a, numero_b, paquet_a, paquet_b,
    familier_a, familier_b, camp_a, camp_b, graine, melanges, ouverte_le, limite, deck_a, deck_b, tire)
  values (p_mise, p_essai, v_compte, internal.duel_jour(now()), p_a, p_b, p_numero_a, p_numero_b, v_pa, v_pb,
    p_familier_a, p_familier_b, v_c0, v_c1, 1, v_n.o_melanges, v_ouverte, v_ouverte + interval '1 second', v_da, v_db, v_tire)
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

-- Un match tel que le voit un de ses joueurs (MatchDeLaMain du contrat), comme avant ; en salle misée, le paquet que le sort
-- a choisi (`paquet_tire` : 'moi' ou 'autre', null sans mise ou avant le tirage) ; et le deck : de ton côté, l'état de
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
    'paquet_tire', case when m.tire is null then null when (m.tire = 0) = x.moi_a then 'moi' else 'autre' end,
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

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.main_salle_tirer()', 'internal.main_salle_refus(uuid, integer, integer, text[], text)',
    'internal.main_salle_commencer(uuid, integer, text[], text, uuid, integer, text[], text, integer, boolean)',
    'internal.main_match_vu(bigint, uuid)', 'public.entrer_salle_main_gaulois(integer, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

-- L'entrée dans une salle, pour les membres connectés seulement (elle revérifie le compte, l'interrupteur et le paquet).
grant execute on function public.entrer_salle_main_gaulois(integer, integer) to authenticated;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : en salle misée, un paquet tiré au sort et joué des deux côtés' as controle;
