-- « Les premiers pas du Gaulois » (27 décembre 2026, maquette validée par le pilote : « oui construit »).
--
-- Mesure du 27 décembre 2026 : 347 des 862 membres n'ont jamais joué avec le clan, et 2 des 33 membres à moins de 20 parties
-- actifs mi-novembre l'étaient encore mi-décembre. Rien ne récompensait un joueur avant sa dixième victoire.
--
-- Les règles :
-- - Un « nouveau » est un membre vu avec moins de 20 parties en équipe sous le tag, à une lecture de la liste officielle depuis
--   cette migration. Un membre déjà au-delà ne voit pas la route et ne reçoit rien.
-- - Cinq étapes : première partie (commun), première victoire (peu commun), première partie à plusieurs Gaulois (peu commun),
--   5 parties (épique), 20 parties (mystique). Chacune donne un booster, une fois : un objet de cette rareté, tiré par le serveur
--   parmi ceux que le compte n'a pas, comme un palier du pass. Aucun statère n'est créé ; l'objet reçu sans payer ne se revend
--   pas au jeu. Une étape déjà passée s'ouvre aussi, sauf « à plusieurs »
--   si la partie est trop ancienne pour que le serveur la connaisse : il en faut une autre. Une fois les cinq ouvertes, la route disparaît.
-- - Les parties : le plus grand des deux nombres, celui de la liste officielle (lue une fois par jour, historique entier) et
--   celui des parties relues toutes les 5 minutes (victoires, et parties sans point de 8 jours). Jamais leur somme : aucune
--   partie n'est comptée deux fois. Rien n'est du temps réel.
-- - Une étape ne se prend qu'une fois par compte ET par joueur OpenFront : refaire un compte ne la redonne pas.
-- - Rien pendant un essai du mode GOD.
-- - La mission « nouveau » du pass : gagner une partie avec un Gaulois qui a moins de 20 parties. 20 XP, le double des autres.
--   Elle n'est tirée que si c'est arrivé au moins 3 des 7 derniers jours : pas de mission impossible.
-- - L'affiche « Première victoire avec le clan » : avec celles de la loterie et du pass, pour un nouveau au pseudo public, avec
--   ou sans compte sur le site. Un compte suspendu n'est pas annoncé.
--
-- Trois tables et sept fonctions ajoutées ; cinq fonctions remplacées (sentier_missions, sentier_missions_de,
-- sentier_regler_jour, affiches_a_envoyer, noter_affiches), et la règle d'écriture d'une référence d'affiche élargie. Aucune
-- donnée effacée. Rejouée, elle se remplace par la même.

/* ---------- Les tables ---------- */

-- La dernière lecture de la liste officielle : par empreinte, sans pseudo ni identifiant.
create table if not exists internal.premiers_pas_joueurs (
  empreinte text primary key check (empreinte ~ '^[0-9a-f]{64}$'),
  parties integer not null check (parties >= 0),
  victoires integer not null check (victoires >= 0 and victoires <= parties),
  -- Vu un jour avec moins de internal.premiers_pas_limite() parties : la route lui est ouverte, et le reste.
  nouveau boolean not null,
  -- La première lecture à 20 parties ou plus : une partie commencée avant reste jouée avec un nouveau. '-infinity' : jamais nouveau.
  limite_le timestamptz,
  -- A joué une partie à plusieurs Gaulois : noté, car les parties sans point ne sont gardées que 8 jours.
  ensemble boolean not null default false,
  vu_le timestamptz not null default now()
);

create table if not exists internal.premiers_pas_pris (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  etape integer not null check (etape between 1 and 5),
  empreinte text not null,
  emplacement text not null,
  objet text not null,
  pris_le timestamptz not null default now(),
  primary key (user_id, etape)
);

-- Ce qu'un joueur OpenFront a déjà ouvert, gardé même si son compte du site est supprimé puis refait.
create table if not exists internal.premiers_pas_donnes (
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  etape integer not null check (etape between 1 and 5),
  primary key (empreinte, etape)
);

alter table internal.premiers_pas_joueurs enable row level security;
alter table internal.premiers_pas_pris enable row level security;
alter table internal.premiers_pas_donnes enable row level security;
revoke all on table internal.premiers_pas_joueurs from public, anon, authenticated;
revoke all on table internal.premiers_pas_pris from public, anon, authenticated;
revoke all on table internal.premiers_pas_donnes from public, anon, authenticated;

/* ---------- Les réglages : les changer demande une nouvelle migration ---------- */

create or replace function internal.premiers_pas_limite() returns integer
language sql immutable set search_path = public, pg_temp as $$
  select 20
$$;

-- <premiers-pas> : les cinq étapes et la rareté de leur booster (src/lib/village/premiers-pas.ts, un test compare).
create or replace function internal.premiers_pas_etapes() returns table (etape integer, code text, rarete text)
language sql immutable set search_path = public, pg_temp as $$
  values
    (1, 'partie', 'commun'),
    (2, 'victoire', 'peu-commun'),
    (3, 'ensemble', 'peu-commun'),
    (4, 'parties_5', 'epique'),
    (5, 'parties_20', 'mystique')
$$;
-- </premiers-pas>

/* ---------- Ce qu'un joueur a fait ---------- */

create or replace function internal.premiers_pas_faits(p_empreinte text)
returns table (nouveau boolean, parties integer, victoires integer, ensemble boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with gagnees as (
    select v.partie, v.gaulois
    from internal.stateres_presences pr join internal.stateres_victoires v on v.partie = pr.partie
    where pr.empreinte = p_empreinte
  ),
  autres as (
    select s.partie, exists (select 1 from internal.sentier_presences a where a.partie = s.partie and a.empreinte <> p_empreinte) as ensemble
    from internal.sentier_presences pr join internal.sentier_parties s on s.partie = pr.partie
    where pr.empreinte = p_empreinte
      and not exists (select 1 from internal.stateres_victoires v where v.partie = s.partie)
  )
  select j.nouveau,
    greatest(j.parties, (select count(*) from gagnees) + (select count(*) from autres))::integer,
    greatest(j.victoires, (select count(*) from gagnees))::integer,
    j.ensemble or exists (select 1 from gagnees g where g.gaulois >= 2) or exists (select 1 from autres a where a.ensemble)
  from internal.premiers_pas_joueurs j
  where j.empreinte = p_empreinte
$$;

-- L'étape est-elle atteinte ?
create or replace function internal.premiers_pas_atteinte(p_code text, p_parties integer, p_victoires integer, p_ensemble boolean) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(case p_code
    when 'partie' then p_parties >= 1
    when 'victoire' then p_victoires >= 1
    when 'ensemble' then p_ensemble
    when 'parties_5' then p_parties >= 5
    when 'parties_20' then p_parties >= 20
  end, false)
$$;

revoke all on function internal.premiers_pas_limite() from public, anon, authenticated;
revoke all on function internal.premiers_pas_etapes() from public, anon, authenticated;
revoke all on function internal.premiers_pas_faits(text) from public, anon, authenticated;
revoke all on function internal.premiers_pas_atteinte(text, integer, integer, boolean) from public, anon, authenticated;

/* ---------- Pour le membre ---------- */

-- La route du compte connecté, pour lui seul : { ok: true, route: null }, ou { ok: true, route: { parties, etapes: [{ etape, code,
-- rarete, atteinte, pris: { emplacement, objet } ou null }] } }. `null` : pas un nouveau, pas encore lu dans la liste, compte pas
-- encore validé, sans Gaulois, ou cinq étapes ouvertes.
create or replace function public.get_premiers_pas() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_empreinte text;
  v_f record;
begin
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status, l.openfront_hash into v_status, v_empreinte
  from public.profiles p left join public.private_links l on l.user_id = p.user_id where p.user_id = v_uid;
  if not found then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  select * into v_f from internal.premiers_pas_faits(v_empreinte);
  if v_status <> 'validated' or not found or not v_f.nouveau
     or not exists (select 1 from internal.gaulois g where g.user_id = v_uid)
     or not exists (
       select 1 from internal.premiers_pas_etapes() e
       where not exists (select 1 from internal.premiers_pas_donnes d where d.empreinte = v_empreinte and d.etape = e.etape)
         and not exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape)) then
    return jsonb_build_object('ok', true, 'route', null);
  end if;
  return jsonb_build_object('ok', true, 'route', jsonb_build_object(
    'parties', v_f.parties,
    'etapes', (
      select jsonb_agg(jsonb_build_object(
          'etape', e.etape, 'code', e.code, 'rarete', e.rarete,
          'atteinte', internal.premiers_pas_atteinte(e.code, v_f.parties, v_f.victoires, v_f.ensemble),
          -- Par ce compte, ou par un compte d'avant du même joueur (sans objet à montrer) : les deux refus de l'ouverture.
          'ouverte', exists (select 1 from internal.premiers_pas_donnes d where d.empreinte = v_empreinte and d.etape = e.etape)
            or exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape),
          'pris', (select jsonb_build_object('emplacement', x.emplacement, 'objet', x.objet)
                   from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape))
        order by e.etape)
      from internal.premiers_pas_etapes() e)));
end $$;

-- Ouvre le booster d'une étape atteinte : { ok: true, etape, objet: { emplacement, objet, rarete, double } }. Refus : ceux d'un
-- achat (not_validated, no_gaulois…), mode_god, unknown_palier, palier_pas_atteint, deja_pris.
create or replace function public.ouvrir_premier_pas(p_etape integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_empreinte text;
  v_f record;
  v_code text;
  v_rarete text;
  v_emplacement text;
  v_objet text;
  v_quantite integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    select e.code, e.rarete into v_code, v_rarete from internal.premiers_pas_etapes() e where e.etape = p_etape;
    if v_code is null then perform internal.fail('unknown_palier'); end if;
    select l.openfront_hash into v_empreinte from public.private_links l where l.user_id = v_uid;
    select * into v_f from internal.premiers_pas_faits(v_empreinte);
    if not found or not v_f.nouveau or not internal.premiers_pas_atteinte(v_code, v_f.parties, v_f.victoires, v_f.ensemble) then
      perform internal.fail('palier_pas_atteint');
    end if;
    insert into internal.premiers_pas_donnes (empreinte, etape) values (v_empreinte, p_etape) on conflict do nothing;
    if not found or exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = p_etape) then
      perform internal.fail('deja_pris');
    end if;
    -- Un objet que le compte n'a pas d'abord ; à égalité, le hasard. Comme internal.sentier_prendre.
    select o.emplacement, o.objet into v_emplacement, v_objet
    from internal.gaulois_objets o
    where o.rarete = v_rarete and not o.gratuit
    order by exists (select 1 from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = o.emplacement and i.objet = o.objet),
             internal.village_hasard()
    limit 1;
    if v_objet is null then perform internal.fail('invalid_request'); end if;
    insert into internal.gaulois_inventaire as i (user_id, emplacement, objet, quantite, origine)
    values (v_uid, v_emplacement, v_objet, 1, 'pochette')
    on conflict (user_id, emplacement, objet) do update
      set quantite = i.quantite + 1, origine = excluded.origine, acquis_le = now()
    returning i.quantite into v_quantite;
    insert into internal.premiers_pas_pris (user_id, etape, empreinte, emplacement, objet)
    values (v_uid, p_etape, v_empreinte, v_emplacement, v_objet);
    return jsonb_build_object('ok', true, 'etape', p_etape,
      'objet', jsonb_build_object('emplacement', v_emplacement, 'objet', v_objet, 'rarete', v_rarete, 'double', v_quantite > 1));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.get_premiers_pas() from public, anon, authenticated;
revoke all on function public.ouvrir_premier_pas(integer) from public, anon, authenticated;
grant execute on function public.get_premiers_pas() to authenticated;
grant execute on function public.ouvrir_premier_pas(integer) to authenticated;

/* ---------- La lecture de la liste, par la GitHub Action ---------- */

-- Note les parties de chaque membre de la liste : [{ hash, parties, victoires }]. Tout ou rien. { ok: true, joueurs, nouveaux }.
-- `null` : ne note rien, dit seulement combien de joueurs sont déjà notés.
create or replace function public.noter_premiers_pas(p_entries jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_entries is not null then
    if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 5000
       or exists (
         select 1 from jsonb_array_elements(p_entries) e
         where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'hash', '') !~ '^[0-9a-f]{64}$'
           or coalesce(e ->> 'parties', '') !~ '^[0-9]{1,7}$'
           or coalesce(e ->> 'victoires', '') !~ '^[0-9]{1,7}$'
           or case when coalesce(e ->> 'parties', '') ~ '^[0-9]{1,7}$' and coalesce(e ->> 'victoires', '') ~ '^[0-9]{1,7}$'
                then (e ->> 'victoires')::integer > (e ->> 'parties')::integer else true end) then
      return internal.error_json('invalid_request', '');
    end if;
    insert into internal.premiers_pas_joueurs as j (empreinte, parties, victoires, nouveau, limite_le)
    select e ->> 'hash', max((e ->> 'parties')::integer), max((e ->> 'victoires')::integer), max((e ->> 'parties')::integer) < internal.premiers_pas_limite(),
      case when max((e ->> 'parties')::integer) >= internal.premiers_pas_limite() then '-infinity'::timestamptz end
    from jsonb_array_elements(p_entries) e
    group by e ->> 'hash'
    on conflict (empreinte) do update
      set parties = excluded.parties, victoires = excluded.victoires, nouveau = j.nouveau or excluded.nouveau, vu_le = now(),
          -- Un ancien repassé sous la limite (liste corrigée) redevient un nouveau.
          limite_le = case when excluded.nouveau then null when j.nouveau then coalesce(j.limite_le, now()) else j.limite_le end;
    -- Avant que les parties sans point ne s'effacent (8 jours) : qui a joué à plusieurs.
    update internal.premiers_pas_joueurs j set ensemble = true
    where j.nouveau and not j.ensemble and (
      exists (select 1 from internal.stateres_presences pr join internal.stateres_victoires v on v.partie = pr.partie
              where pr.empreinte = j.empreinte and v.gaulois >= 2)
      or exists (select 1 from internal.sentier_presences pr join internal.sentier_presences a on a.partie = pr.partie and a.empreinte <> pr.empreinte
                 where pr.empreinte = j.empreinte));
  end if;
  return jsonb_build_object('ok', true,
    'joueurs', (select count(*) from internal.premiers_pas_joueurs),
    'nouveaux', (select count(*) from internal.premiers_pas_joueurs j where j.nouveau));
end $$;

revoke all on function public.noter_premiers_pas(jsonb) from public, anon, authenticated;
grant execute on function public.noter_premiers_pas(jsonb) to service_role;

/* ---------- La mission « nouveau » du pass ---------- */

-- Les parties gagnées un jour où jouait un Gaulois à moins de 20 parties, autre que `p_sauf`.
create or replace function internal.premiers_pas_victoires_du_jour(p_jour date, p_sauf text) returns setof text
language sql stable security definer set search_path = public, pg_temp as $$
  select v.partie
  from internal.stateres_victoires v
  where v.debut >= internal.sentier_minuit(p_jour) and v.debut < internal.sentier_minuit(p_jour + 1)
    and exists (
      select 1 from internal.stateres_presences pr join internal.premiers_pas_joueurs j on j.empreinte = pr.empreinte
      where pr.partie = v.partie and pr.empreinte is distinct from p_sauf
        and j.nouveau and v.debut < coalesce(j.limite_le, 'infinity'))
$$;

-- Les missions qui peuvent être tirées. Celles de 20261116001100, et « nouveau » les semaines où elle est faisable : à plusieurs
-- Gaulois dont un nouveau, au moins 3 des 7 derniers jours.
create or replace function internal.sentier_missions() returns table (code text, facile boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.code, m.facile
  from (values
    ('partie', true),
    ('vocal', true),
    ('pochette', true),
    ('parties_3', false),
    ('victoire', false),
    ('points_3', false),
    ('equipe', false)
  ) as m (code, facile)
  union all
  select 'nouveau', false
  where (
    select count(*) from generate_series(internal.sentier_jour(now()) - 7, internal.sentier_jour(now()) - 1, interval '1 day') d
    where exists (
      select 1 from internal.premiers_pas_victoires_du_jour(d::date, null) p
      join internal.stateres_victoires v on v.partie = p where v.gaulois >= 2)
  ) >= 3
$$;

-- Celle de 20261116001100, avec « nouveau » en plus.
create or replace function internal.sentier_missions_de(p_user uuid, p_jour date)
returns table (code text, rang integer, fait numeric, cible numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.code, m.rang::integer,
    case m.code
      when 'partie' then least(f.parties, 1)
      when 'parties_3' then least(f.parties, 3)
      when 'victoire' then least(f.victoires, 1)
      when 'points_3' then least(f.points, 3)
      when 'equipe' then case when f.equipe then 1 else 0 end
      when 'vocal' then case when f.vocal then 1 else 0 end
      when 'pochette' then least(f.pochettes, 1)
      when 'nouveau' then case when exists (
        select 1 from public.private_links l
        cross join lateral internal.premiers_pas_victoires_du_jour(p_jour, l.openfront_hash) p
        join internal.stateres_presences pr on pr.partie = p and pr.empreinte = l.openfront_hash
        where l.user_id = p_user) then 1 else 0 end
      else 0
    end::numeric,
    case m.code when 'parties_3' then 3 when 'points_3' then 3 else 1 end::numeric
  from internal.sentier_jours j
  cross join lateral unnest(j.missions) with ordinality as m (code, rang)
  cross join internal.sentier_faits(p_user, p_jour) f
  where j.jour = p_jour
$$;

-- Celle de 20261129011000 ; seuls les pas de « nouveau » changent : le double d'une mission.
create or replace function internal.sentier_regler_jour(p_user uuid, p_jour date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_saison text := internal.sentier_saison_du(p_jour);
  v_defi integer;
begin
  if v_saison is null then return; end if;
  insert into internal.sentier_gains (user_id, saison, jour, source, pas)
  select p_user, v_saison, p_jour, 'mission/' || m.code, internal.sentier_pas_mission() * case when m.code = 'nouveau' then 2 else 1 end
  from internal.sentier_missions_de(p_user, p_jour) m
  where m.fait >= m.cible
  on conflict (user_id, jour, source) do nothing;
  select j.defi into v_defi from internal.sentier_jours j where j.jour = p_jour;
  if v_defi is not null and internal.sentier_points_du_clan(p_jour) >= v_defi
     and (select f.parties from internal.sentier_faits(p_user, p_jour) f) >= 1 then
    insert into internal.sentier_gains (user_id, saison, jour, source, pas)
    values (p_user, v_saison, p_jour, 'defi', internal.sentier_pas_defi())
    on conflict (user_id, jour, source) do nothing;
  end if;
end $$;

revoke all on function internal.premiers_pas_victoires_du_jour(date, text) from public, anon, authenticated;
revoke all on function internal.sentier_missions() from public, anon, authenticated;
revoke all on function internal.sentier_missions_de(uuid, date) from public, anon, authenticated;
revoke all on function internal.sentier_regler_jour(uuid, date) from public, anon, authenticated;

/* ---------- L'affiche de la première victoire ---------- */

alter table internal.affiches_notees drop constraint if exists affiches_notees_ref_check;
alter table internal.affiches_notees add constraint affiches_notees_ref_check check (ref ~ '^(loterie|pass|victoire)/[a-z0-9/-]{1,60}$');

-- Celle de 20261220000200, avec « premieres » en plus. Une ref « victoire/ » porte le résumé d'une empreinte : elle ne va ni sur
-- Discord, ni dans data/.
create or replace function public.affiches_a_envoyer() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'loteries', coalesce((
      select jsonb_agg(jsonb_build_object(
          'ref', 'loterie/' || t.tirage,
          'tirage', t.tirage,
          'tire_le', t.tire_le,
          'gagnants', (
            select jsonb_agg(jsonb_build_object(
                'rang', p.rang,
                'gain', l.gain,
                'boosters', l.p_surprise + l.p_familiers + l.p_bannieres + l.p_modeles + l.p_stateres,
                'nom', coalesce(internal.member_pseudo(p.user_id), 'Gaulois n° ' || pr.gaul_number),
                'discord', nullif(btrim(pl.discord_name), ''),
                'tenue', m.tenue,
                'banniere', m.banniere)
              order by p.rang)
            from internal.loterie_parts p
            join internal.loterie_lots() l on l.rang = p.rang
            join public.profiles pr on pr.user_id = p.user_id and pr.status = 'validated'
            left join public.private_links pl on pl.user_id = p.user_id
            left join internal.gaulois_montre(p.user_id) m on true
            where p.tirage = t.tirage and p.rang is not null))
        order by t.tirage)
      from internal.loterie_tirages t
      where t.tire_le > now() - interval '48 hours'
        and exists (select 1 from internal.loterie_parts p where p.tirage = t.tirage and p.rang is not null)
        and not exists (select 1 from internal.affiches_notees n where n.ref = 'loterie/' || t.tirage)), '[]'::jsonb),
    'pass', coalesce((
      select jsonb_agg(jsonb_build_object(
          'ref', 'pass/' || x.saison || '/' || coalesce(pr.gaul_number::text, md5(x.user_id::text)),
          'le', x.pris_le,
          'saison', s.nom,
          'paliers', s.paliers,
          'emplacement', x.emplacement,
          'objet', x.objet,
          'nom', coalesce(internal.member_pseudo(x.user_id), 'Gaulois n° ' || pr.gaul_number),
          'discord', nullif(btrim(pl.discord_name), ''),
          'tenue', m.tenue,
          'banniere', m.banniere)
        order by x.pris_le)
      from internal.sentier_pris x
      join internal.sentier_saisons s on s.saison = x.saison and s.paliers = x.palier
      join public.profiles pr on pr.user_id = x.user_id and pr.status = 'validated'
      left join public.private_links pl on pl.user_id = x.user_id
      left join internal.gaulois_montre(x.user_id) m on true
      where x.pris_le > now() - interval '48 hours'
        -- Un compte en essai (mode GOD) n'annonce rien.
        and not exists (select 1 from internal.village_god d where d.user_id = x.user_id)
        and not exists (
          select 1 from internal.affiches_notees n
          where n.ref = 'pass/' || x.saison || '/' || coalesce(pr.gaul_number::text, md5(x.user_id::text)))), '[]'::jsonb),
    -- La première victoire d'un nouveau : la seule que le serveur lui connaisse, et la liste officielle n'en comptait pas
    -- d'autre à sa dernière lecture (les victoires de plus de deux mois ne sont plus gardées ici). Dans le doute, pas d'affiche.
    'premieres', coalesce((
      select jsonb_agg(jsonb_build_object(
          'ref', 'victoire/' || md5(x.empreinte),
          'le', x.le,
          'nom', r.username,
          'tenue', m.tenue,
          'banniere', m.banniere)
        order by x.le)
      from (
        select pr.empreinte, min(v.debut) as le,
          count(*) filter (where v.notee_le <= lu.vu_le) as connues
        from internal.stateres_presences pr
        join internal.stateres_victoires v on v.partie = pr.partie
        join internal.premiers_pas_joueurs lu on lu.empreinte = pr.empreinte and lu.nouveau
        group by pr.empreinte
        having min(v.debut) > now() - interval '48 hours'
      ) x
      join internal.premiers_pas_joueurs j on j.empreinte = x.empreinte and j.victoires <= x.connues
      join public.clan_roster r on r.public_id_hash = x.empreinte and nullif(btrim(r.username), '') is not null
      left join public.private_links l on l.openfront_hash = x.empreinte
      left join public.profiles p on p.user_id = l.user_id
      left join internal.gaulois_montre(p.user_id) m on p.status = 'validated'
      where p.status is distinct from 'suspended'
        and not exists (select 1 from internal.affiches_notees n where n.ref = 'victoire/' || md5(x.empreinte))), '[]'::jsonb))
$$;

-- Celle de 20261220000200, avec « victoire/ » en plus. Note ce qui est parti (ou laissé), et oublie les notes de plus de trente jours : la lecture ne remonte qu'à 48 heures.
create or replace function public.noter_affiches(p_refs text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n integer;
begin
  if p_refs is null or cardinality(p_refs) > 100 then return internal.error_json('invalid_request', ''); end if;
  insert into internal.affiches_notees (ref)
  select distinct r from unnest(p_refs) r where r ~ '^(loterie|pass|victoire)/[a-z0-9/-]{1,60}$'
  on conflict (ref) do nothing;
  get diagnostics v_n = row_count;
  delete from internal.affiches_notees n where n.notee_le < now() - interval '30 days';
  return jsonb_build_object('ok', true, 'notees', v_n);
end $$;

revoke all on function public.affiches_a_envoyer() from public, anon, authenticated;
revoke all on function public.noter_affiches(text[]) from public, anon, authenticated;
grant execute on function public.affiches_a_envoyer() to service_role;
grant execute on function public.noter_affiches(text[]) to service_role;
