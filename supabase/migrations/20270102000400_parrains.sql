-- La bienvenue et le parrain (2 janvier 2027, maquette « Le Discord rangé » validée par le pilote le 1er janvier) : chaque
-- arrivée sur le Discord du clan est saluée dans le salon général, et un membre peut accueillir le nouveau.
--
-- LES RÈGLES DU PILOTE : le parrain a un compte lié sur le site et son premier Gaulois. Le nouveau dit oui ou non, en
-- 30 minutes. Au oui, et seulement là, 500 statères du parrain sont mis de côté. Il a 2 heures pour passer 20 minutes en vocal
-- avec le nouveau : il reprend ses 500 et en gagne 1 000. Il les perd s'il ne vient pas ; jamais si c'est le nouveau qui ne
-- vient pas. Un seul nouveau à la fois, un seul parrain par nouveau, payé une fois à vie.
--
-- - internal.arrivees : une ligne par arrivée, pour ne la saluer qu'une fois ; gardée 30 jours, sauf si elle a eu son parrain.
-- - internal.parrain_missions : qui accueille qui, et où il en est. L'état ne change que sous le verrou de la ligne.
-- - internal.parrain_envois : ce que le robot doit dire, une ligne par mission et par message. Un clic en envoie aussitôt, le
--   passage de chaque minute envoie le reste : un message perdu repart, deux passages croisés n'en font qu'un.
-- - Les statères : trois natures au journal, 'parrain_mise' (-500), 'parrain_rendu' (+500) et 'parrain_gain' (+1 000, la seule
--   création de statères d'ici, voulue par le pilote). Pendant l'essai du mode GOD, comme au duel : aucune mise, et ce qui a
--   été mis avant se rend pour de vrai.
--
-- La fonction code-discord seule, avec la clé de service. Ne supprime rien d'existant et ne change aucun solde en s'installant.

/* ---------- Les tables ---------- */

create table if not exists internal.arrivees_depart (
  id boolean primary key default true check (id),
  depuis timestamptz not null
);

create table if not exists internal.arrivees (
  -- Le numéro du message d'arrivée de Discord.
  message text primary key check (message ~ '^[0-9]{17,20}$'),
  joueur text not null check (joueur ~ '^[0-9]{17,20}$'),
  arrive_le timestamptz not null,
  etat text not null default 'vue' check (etat in ('vue', 'accueillie', 'ignoree')),
  pris_le timestamptz,
  essais integer not null default 0,
  nom text check (char_length(nom) between 1 and 32),
  photo text check (photo ~ '^https://cdn\.discordapp\.com/' and char_length(photo) <= 300),
  -- Le message de bienvenue du robot.
  salon text check (salon ~ '^[0-9]{17,20}$'),
  accueil text check (accueil ~ '^[0-9]{17,20}$'),
  -- Faux : le nouveau a dit « Non merci », ou il a déjà eu son parrain. Personne ne le lui redemande.
  libre boolean not null default true
);
create index if not exists arrivees_joueur on internal.arrivees (joueur, arrive_le);

create table if not exists internal.parrain_missions (
  id bigint generated always as identity primary key,
  arrivee text not null references internal.arrivees (message) on delete cascade,
  nouveau text not null check (nouveau ~ '^[0-9]{17,20}$'),
  parrain_id uuid not null references public.profiles (user_id) on delete cascade,
  parrain text not null check (parrain ~ '^[0-9]{17,20}$'),
  parrain_nom text not null check (char_length(parrain_nom) between 1 and 32),
  etat text not null default 'demande' check (etat in ('demande', 'encours', 'reussie', 'ratee', 'rendue')),
  raison text check (raison in ('refus', 'sans_reponse', 'envoi', 'solde', 'absent', 'quitte', 'panne')),
  demande_le timestamptz not null default now(),
  -- L'heure du oui : les 500 statères sont mis de côté depuis.
  oui_le timestamptz,
  fin timestamptz,
  -- Le dernier relevé des vocaux qui a pu se lire.
  lu_le timestamptz,
  -- En minutes : ensemble en vocal, et le parrain seul à attendre.
  ensemble integer not null default 0,
  attente integer not null default 0,
  vocal text check (vocal ~ '^[0-9]{17,20}$'),
  -- Le message des 20 minutes, dans le chat du vocal, et ceux que le robot efface quand ils ne servent plus.
  suivi jsonb,
  traces jsonb not null default '[]',
  finie_le timestamptz,
  check (etat <> 'encours' or (oui_le is not null and fin is not null and lu_le is not null))
);
create unique index if not exists parrain_un_nouveau_a_la_fois on internal.parrain_missions (parrain_id) where etat in ('demande', 'encours');
create unique index if not exists parrain_un_seul_par_nouveau on internal.parrain_missions (nouveau) where etat in ('demande', 'encours', 'reussie');
create index if not exists parrain_missions_arrivee on internal.parrain_missions (arrivee);

create table if not exists internal.parrain_envois (
  id bigint generated always as identity primary key,
  mission bigint not null references internal.parrain_missions (id) on delete cascade,
  quoi text not null check (quoi in ('question', 'accueil', 'parti', 'attente', 'ensemble', 'moitie', 'rappel', 'fin', 'annule', 'libre')),
  pris_le timestamptz,
  essais integer not null default 0,
  fait_le timestamptz,
  unique (mission, quoi)
);
create index if not exists parrain_envois_a_faire on internal.parrain_envois (id) where fait_le is null;

alter table internal.arrivees_depart enable row level security;
alter table internal.arrivees enable row level security;
alter table internal.parrain_missions enable row level security;
alter table internal.parrain_envois enable row level security;
revoke all on table internal.arrivees_depart from public, anon, authenticated;
revoke all on table internal.arrivees from public, anon, authenticated;
revoke all on table internal.parrain_missions from public, anon, authenticated;
revoke all on table internal.parrain_envois from public, anon, authenticated;

-- Une mission met de côté, rend et paie une seule fois : le journal lui-même refuserait une seconde ligne.
create unique index if not exists stateres_un_parrainage on internal.stateres_mouvements (ref, nature) where nature in ('parrain_mise', 'parrain_rendu', 'parrain_gain');

create or replace function internal.parrain_mise() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 500 $$;
create or replace function internal.parrain_gain() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 1000 $$;

-- Celle de 20261227000700, avec les natures du parrain : 'parrain_mise' est refusée pendant l'essai du mode GOD, 'parrain_rendu'
-- et 'parrain_gain' sont de vrais gains.
create or replace function internal.village_god_mouvement() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.nature ~ '^(god|test)_' then return new; end if;
  if not exists (select 1 from internal.village_god d where d.user_id = new.user_id) then return new; end if;
  if new.nature in ('victoire', 'pronostic_gain', 'pronostic_rendu', 'marche_vente', 'loterie_lot', 'don', 'marche_demande_rendue', 'coffre_rendu',
    'prix_baisse_rendu', 'duel_gain', 'duel_rendu', 'duel_saison', 'points_doubles', 'grande_table_rendu', 'grande_table_cave_rendue', 'marche_une_rendue',
    'parrain_rendu', 'parrain_gain') then
    return new;
  end if;
  if new.nature in ('marche_achat', 'pronostic_mise', 'marche_demande', 'duel_mise', 'grande_table_cave', 'marche_une', 'parrain_mise') then perform internal.fail('mode_god'); end if;
  new.nature := left('test_' || new.nature, 32);
  return new;
end $$;

/* ---------- Les arrivées ---------- */

-- Les arrivées lues dans le salon « nouveaux » : [{ message, joueur }]. Rend la plus ancienne à saluer, une par appel, et la
-- réserve deux minutes : { ok, arrivee: { message, joueur, libre } | null }. Le tout premier appel ne note que le point de départ. Ni
-- celles de plus de deux heures, ni qui sort et revient dans la journée.
create or replace function public.arrivees_prendre(p_arrivees jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_depuis timestamptz;
  v_a internal.arrivees;
begin
  if p_arrivees is null or jsonb_typeof(p_arrivees) <> 'array' or jsonb_array_length(p_arrivees) > 100
    or exists (select 1 from jsonb_array_elements(p_arrivees) e
      where coalesce(e ->> 'message', '') !~ '^[0-9]{17,20}$' or coalesce(e ->> 'joueur', '') !~ '^[0-9]{17,20}$') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  insert into internal.arrivees_depart (id, depuis) values (true, now()) on conflict (id) do nothing;
  if found then return jsonb_build_object('ok', true, 'arrivee', null); end if;
  select d.depuis into v_depuis from internal.arrivees_depart d where d.id;

  -- L'heure d'une arrivée est écrite dans le numéro de son message.
  insert into internal.arrivees (message, joueur, arrive_le, libre)
  select x.message, x.joueur, x.le,
    not exists (select 1 from internal.parrain_missions m where m.nouveau = x.joueur and m.etat = 'reussie')
    -- Un compte du site de plus d'une semaine : il revient, ce n'est pas un nouveau.
    and not exists (select 1 from public.private_links l join public.profiles p on p.user_id = l.user_id
      where l.discord_id = x.joueur and p.created_at < x.le - interval '7 days')
  from (
    select e ->> 'message' as message, e ->> 'joueur' as joueur,
      to_timestamp(((floor((e ->> 'message')::numeric / 4194304) + 1420070400000) / 1000)::double precision) as le
    from jsonb_array_elements(p_arrivees) e
  ) x
  where x.le > v_depuis and x.le > now() - interval '2 hours'
  on conflict (message) do nothing;

  update internal.arrivees a set etat = 'ignoree'
  where a.etat = 'vue' and (a.pris_le is null or a.pris_le < now() - interval '2 minutes')
    and (a.arrive_le <= now() - interval '2 hours' or a.essais >= 3
      or exists (select 1 from internal.arrivees b where b.joueur = a.joueur and b.etat <> 'ignoree' and b.arrive_le < a.arrive_le and b.arrive_le > a.arrive_le - interval '24 hours'));
  delete from internal.arrivees a
  where a.arrive_le < now() - interval '30 days'
    and not exists (select 1 from internal.parrain_missions m where m.arrivee = a.message and m.etat in ('demande', 'encours', 'reussie'));
  -- Une arrivée payée reste, sans le nom ni la photo.
  update internal.arrivees a set nom = null, photo = null
  where a.arrive_le < now() - interval '30 days' and (a.nom is not null or a.photo is not null)
    and not exists (select 1 from internal.parrain_missions m where m.arrivee = a.message and m.etat in ('demande', 'encours'));

  select * into v_a from internal.arrivees a
  where a.etat = 'vue' and (a.pris_le is null or a.pris_le < now() - interval '2 minutes')
  order by a.arrive_le, a.message limit 1 for update skip locked;
  if not found then return jsonb_build_object('ok', true, 'arrivee', null); end if;
  update internal.arrivees a set pris_le = now(), essais = a.essais + 1 where a.message = v_a.message;
  return jsonb_build_object('ok', true, 'arrivee', jsonb_build_object('message', v_a.message, 'joueur', v_a.joueur, 'libre', v_a.libre));
end $$;

-- Le message de bienvenue est posté. Sans lui (`p_accueil` null) : un robot, ou un joueur déjà reparti, à ne pas saluer.
create or replace function public.arrivee_noter(p_message text, p_nom text, p_photo text, p_salon text, p_accueil text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.arrivees a
  set etat = case when p_accueil is null then 'ignoree' else 'accueillie' end, nom = p_nom, photo = p_photo, salon = p_salon, accueil = p_accueil
  where a.message = p_message and a.etat <> 'accueillie';
  return jsonb_build_object('ok', true);
end $$;

-- Quatre Gaulois du clan pour l'image, toujours les mêmes pour une arrivée : des membres validés au pseudo OpenFront public.
create or replace function public.accueil_gaulois(p_graine text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'gaulois', coalesce(jsonb_agg(jsonb_build_object('nom', x.nom, 'tenue', x.tenue)), '[]'::jsonb))
  from (
    select internal.member_pseudo(g.user_id) as nom, m.tenue
    from internal.gaulois g
    join public.profiles p on p.user_id = g.user_id and p.status = 'validated'
    cross join lateral internal.gaulois_montre(g.user_id) m
    where m.tenue is not null and internal.member_pseudo(g.user_id) is not null
    order by md5(coalesce(p_graine, '') || g.user_id::text) limit 4
  ) x
$$;

/* ---------- Une mission ---------- */

create or replace function internal.parrain_a_envoyer(p_mission bigint, p_quoi text[]) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into internal.parrain_envois (mission, quoi) select p_mission, q from unnest(p_quoi) with ordinality u(q, n) order by u.n on conflict (mission, quoi) do nothing
$$;

-- Finit une mission, une seule fois : le premier appel change l'état et règle les statères, les suivants ne font rien.
create or replace function internal.parrain_finir(p_id bigint, p_etat text, p_raison text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.parrain_missions;
begin
  update internal.parrain_missions m set etat = p_etat, raison = p_raison, finie_le = now()
  where m.id = p_id and m.etat in ('demande', 'encours') returning * into v_m;
  if not found then return; end if;
  if v_m.oui_le is not null and p_etat in ('reussie', 'rendue') then
    insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_m.parrain_id, 'parrain_rendu', internal.parrain_mise(), 'parrain/' || v_m.id);
  end if;
  if p_etat = 'reussie' then
    insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_m.parrain_id, 'parrain_gain', internal.parrain_gain(), 'parrain/' || v_m.id);
  end if;
  if p_raison = 'refus' then update internal.arrivees a set libre = false where a.message = v_m.arrivee; end if;
  perform internal.parrain_a_envoyer(p_id, case when p_etat = 'reussie' then array['fin'] when p_raison = 'solde' then array['annule', 'fin', 'libre'] else array['fin', 'libre'] end);
end $$;

-- Pourquoi ce membre ne peut pas accueillir ce nouveau, ou null. Le solde se regarde à part.
create or replace function internal.parrain_refus(p_uid uuid, p_discord text, p_arrivee text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_a internal.arrivees;
  v_m internal.parrain_missions;
begin
  select * into v_a from internal.arrivees a where a.message = p_arrivee and a.etat = 'accueillie';
  if not found then return jsonb_build_object('ok', false, 'error', 'accueil_fini'); end if;
  if v_a.joueur = p_discord then return jsonb_build_object('ok', false, 'error', 'soi_meme'); end if;
  select * into v_m from internal.parrain_missions m where m.nouveau = v_a.joueur and m.etat in ('demande', 'encours', 'reussie');
  if found then return jsonb_build_object('ok', false, 'error', case when v_m.parrain_id = p_uid then 'deja_toi' else 'deja_pris' end, 'parrain', v_m.parrain_nom); end if;
  if not v_a.libre then return jsonb_build_object('ok', false, 'error', 'accueil_fini'); end if;
  if p_uid is null then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  if exists (select 1 from public.profiles p where p.user_id = p_uid and p.status = 'suspended') then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if not exists (select 1 from internal.gaulois g where g.user_id = p_uid) then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  if exists (select 1 from internal.parrain_missions m where m.parrain_id = p_uid and m.etat in ('demande', 'encours')) then
    return jsonb_build_object('ok', false, 'error', 'deja_en_mission');
  end if;
  if exists (select 1 from internal.village_god d where d.user_id = p_uid) then return jsonb_build_object('ok', false, 'error', 'mode_god'); end if;
  return null;
end $$;

-- « Je l'accueille » : { ok: true, nom, nouveau, manque } ; `manque` : les statères qui lui manquent pour s'engager, 0 s'il les a.
-- Rien n'est pris. Refus : accueil_fini, soi_meme, deja_toi, deja_pris, sans_compte, suspended, deja_en_mission, mode_god.
create or replace function public.parrain_proposer(p_discord text, p_arrivee text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord);
  v_refus jsonb := internal.parrain_refus(v_uid, p_discord, p_arrivee);
begin
  if v_refus is not null then return v_refus; end if;
  perform internal.crediter_stateres(v_uid);
  return (select jsonb_build_object('ok', true, 'nom', a.nom, 'nouveau', a.joueur,
      'manque', greatest(0, internal.parrain_mise() - coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0)))
    from internal.arrivees a where a.message = p_arrivee);
end $$;

-- « Je m'engage » : { ok: true, mission, nom }, et le robot demande au nouveau. Rien n'est encore pris. Deux membres ensemble : le
-- second lit « deja_pris ». Mêmes refus, et solde_insuffisant avec `manque`.
create or replace function public.parrain_engager(p_discord text, p_nom text, p_arrivee text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord);
  v_a internal.arrivees;
  v_refus jsonb;
  v_manque bigint;
  v_id bigint;
begin
  if p_nom is null or char_length(p_nom) not between 1 and 32 then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  if v_uid is not null then perform internal.village_verrou(v_uid); end if;
  select * into v_a from internal.arrivees a where a.message = p_arrivee for update;
  v_refus := internal.parrain_refus(v_uid, p_discord, p_arrivee);
  if v_refus is not null then return v_refus; end if;
  perform internal.crediter_stateres(v_uid);
  v_manque := internal.parrain_mise() - coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0);
  if v_manque > 0 then return jsonb_build_object('ok', false, 'error', 'solde_insuffisant', 'manque', v_manque); end if;
  begin
    insert into internal.parrain_missions (arrivee, nouveau, parrain_id, parrain, parrain_nom)
    values (p_arrivee, v_a.joueur, v_uid, p_discord, p_nom) returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'deja_pris');
  end;
  perform internal.parrain_a_envoyer(v_id, array['question', 'accueil']);
  return jsonb_build_object('ok', true, 'mission', v_id, 'nom', v_a.nom);
end $$;

-- Le nouveau répond : { ok: true, etat }. « encours » : les 500 statères sont mis de côté et les 2 heures commencent. « rendue » :
-- il a dit non, ou le parrain ne peut plus les mettre de côté. Refus : trop_tard (30 minutes passées, ou mission déjà finie), pas_toi.
create or replace function public.parrain_repondre(p_mission bigint, p_discord text, p_oui boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.parrain_missions;
begin
  select * into v_m from internal.parrain_missions m where m.id = p_mission for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'trop_tard'); end if;
  if v_m.nouveau is distinct from p_discord then return jsonb_build_object('ok', false, 'error', 'pas_toi'); end if;
  if v_m.etat <> 'demande' then return jsonb_build_object('ok', false, 'error', 'trop_tard'); end if;
  if v_m.demande_le <= now() - interval '30 minutes' then
    perform internal.parrain_finir(p_mission, 'rendue', 'sans_reponse');
    return jsonb_build_object('ok', false, 'error', 'trop_tard');
  end if;
  if p_oui is not true then
    perform internal.parrain_finir(p_mission, 'rendue', 'refus');
    return jsonb_build_object('ok', true, 'etat', 'rendue');
  end if;
  perform internal.village_verrou(v_m.parrain_id);
  begin
    if exists (select 1 from public.profiles p where p.user_id = v_m.parrain_id and p.status = 'suspended') then perform internal.fail('suspended'); end if;
    perform internal.crediter_stateres(v_m.parrain_id);
    perform internal.village_debiter(v_m.parrain_id, 'parrain_mise', internal.parrain_mise(), 'parrain/' || p_mission);
  exception when sqlstate 'GA001' then
    -- Plus assez de statères, essai du mode GOD ou compte suspendu : rien n'est pris.
    perform internal.parrain_finir(p_mission, 'rendue', 'solde');
    return jsonb_build_object('ok', true, 'etat', 'rendue');
  end;
  update internal.parrain_missions m set etat = 'encours', oui_le = now(), lu_le = now(), fin = now() + interval '2 hours' where m.id = p_mission;
  perform internal.parrain_a_envoyer(p_mission, array['parti']);
  return jsonb_build_object('ok', true, 'etat', 'encours');
end $$;

-- Chaque minute : ferme les questions sans réponse, puis rend les missions dont il faut lire les vocaux, dix au plus, la moins
-- récemment lue d'abord : { ok, missions: [{ id, parrain, nouveau }] }.
create or replace function public.parrain_en_cours() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m record;
begin
  for v_m in select m.id, case when m.etat = 'encours' then 'panne' when m.demande_le <= now() - interval '30 minutes' then 'sans_reponse' else 'envoi' end as raison
    from internal.parrain_missions m
    where (m.etat = 'demande' and m.demande_le <= now() - interval '30 minutes')
      -- La question n'a jamais pu partir : le parrain n'attend pas pour rien.
      or (m.etat = 'demande' and m.demande_le <= now() - interval '6 minutes'
        and exists (select 1 from internal.parrain_envois e where e.mission = m.id and e.quoi = 'question' and e.fait_le is null))
      -- Deux heures sans qu'un vocal ait pu se lire : ce n'est la faute de personne.
      or (m.etat = 'encours' and m.lu_le <= now() - interval '2 hours')
    order by m.id for update skip locked loop
    perform internal.parrain_finir(v_m.id, 'rendue', v_m.raison);
  end loop;
  return jsonb_build_object('ok', true, 'missions', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'parrain', x.parrain, 'nouveau', x.nouveau))
    from (select m.id, m.parrain, m.nouveau from internal.parrain_missions m where m.etat = 'encours' order by m.lu_le, m.id limit 10) x), '[]'::jsonb));
end $$;

-- Un relevé des vocaux qui a pu se lire : « ensemble », « attente » (le parrain y est sans le nouveau), « absent » (le parrain n'y
-- est pas) ou « quitte » (le nouveau n'est plus sur le serveur). Il vaut une minute. Une panne n'appelle pas cette fonction : les
-- minutes sans relevé, comme celles où le parrain attend, repoussent la fin d'autant.
create or replace function public.parrain_releve(p_mission bigint, p_lecture text, p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.parrain_missions;
  v_minutes integer;
begin
  if p_lecture is null or p_lecture not in ('ensemble', 'attente', 'absent', 'quitte') or p_salon !~ '^[0-9]{17,20}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  select * into v_m from internal.parrain_missions m where m.id = p_mission for update;
  if not found or v_m.etat <> 'encours' then return jsonb_build_object('ok', true, 'etat', v_m.etat); end if;
  -- Un quart de minute de tolérance pour un réveil en avance. La lecture avance de minutes entières (`lu_le`, plus bas) : appeler
  -- plus souvent n'en fait pas gagner.
  v_minutes := floor(extract(epoch from now() - v_m.lu_le) / 60 + 0.25)::integer;
  -- Deux passages croisés ne comptent pas deux fois la même minute.
  if v_minutes < 1 then return jsonb_build_object('ok', true, 'etat', v_m.etat); end if;
  update internal.parrain_missions m set
    lu_le = m.lu_le + make_interval(mins => v_minutes),
    fin = m.fin + make_interval(mins => v_minutes - 1 + case when p_lecture = 'attente' then 1 else 0 end),
    ensemble = m.ensemble + case when p_lecture = 'ensemble' then 1 else 0 end,
    attente = case p_lecture when 'ensemble' then 0 when 'attente' then m.attente + 1 else m.attente end,
    vocal = coalesce(p_salon, m.vocal)
  where m.id = p_mission returning * into v_m;
  if p_lecture = 'quitte' then perform internal.parrain_finir(p_mission, 'rendue', 'quitte');
  elsif v_m.ensemble >= 20 then perform internal.parrain_finir(p_mission, 'reussie', null);
  elsif v_m.attente >= 10 then perform internal.parrain_finir(p_mission, 'rendue', 'absent');
  elsif now() >= v_m.fin then perform internal.parrain_finir(p_mission, 'ratee', null);
  else
    if p_lecture = 'attente' then perform internal.parrain_a_envoyer(p_mission, array['attente']); end if;
    if p_lecture = 'ensemble' then perform internal.parrain_a_envoyer(p_mission, case when v_m.ensemble >= 10 then array['ensemble', 'moitie'] else array['ensemble'] end); end if;
    if v_m.fin - now() <= interval '30 minutes' then perform internal.parrain_a_envoyer(p_mission, array['rappel']); end if;
  end if;
  return jsonb_build_object('ok', true, 'etat', (select m.etat from internal.parrain_missions m where m.id = p_mission));
end $$;

/* ---------- Ce que le robot doit dire ---------- */

-- Les messages à envoyer, `p_max` au plus, d'une mission ou de toutes, réservés 90 secondes et essayés trois fois. Un message qui n'a
-- plus de sens (« On t'attend » quand la mission est finie) ne part pas.
create or replace function public.parrain_a_dire(p_mission bigint, p_max integer) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  with a_prendre as materialized (
    select e.id
    from internal.parrain_envois e join internal.parrain_missions m on m.id = e.mission
    where e.fait_le is null and e.essais < 3 and (e.pris_le is null or e.pris_le < now() - interval '90 seconds')
      and (p_mission is null or e.mission = p_mission)
      and case when e.quoi = 'question' then m.etat = 'demande' when e.quoi in ('parti', 'attente', 'ensemble', 'moitie', 'rappel') then m.etat = 'encours' else true end
    order by e.id limit least(greatest(coalesce(p_max, 1), 0), 10) for update of e skip locked
  ),
  pris as (
    update internal.parrain_envois e set pris_le = now(), essais = e.essais + 1 from a_prendre x where e.id = x.id returning e.id, e.mission, e.quoi
  )
  select jsonb_build_object('ok', true, 'envois', coalesce(jsonb_agg(jsonb_build_object(
    'mission', m.id, 'quoi', p.quoi, 'etat', m.etat, 'raison', m.raison,
    'parrain', m.parrain, 'parrain_nom', m.parrain_nom, 'nouveau', m.nouveau, 'nouveau_nom', a.nom,
    'ensemble', m.ensemble, 'fin', extract(epoch from m.fin)::bigint, 'reste', ceil(extract(epoch from m.fin - now()) / 60)::integer,
    'vocal', m.vocal, 'suivi', m.suivi, 'traces', m.traces,
    'arrivee', a.message, 'photo', a.photo, 'salon', a.salon, 'accueil', a.accueil, 'libre', a.libre,
    -- Qui l'accueille maintenant : l'image de bienvenue dit toujours l'état du moment.
    'accueillant', (select jsonb_build_object('joueur', c.parrain, 'nom', c.parrain_nom) from internal.parrain_missions c
      where c.nouveau = m.nouveau and c.etat in ('demande', 'encours', 'reussie'))) order by p.id), '[]'::jsonb))
  from pris p join internal.parrain_missions m on m.id = p.mission join internal.arrivees a on a.message = m.arrivee
$$;

-- Le message est parti. Ceux du salon général et du vocal se retiennent, pour s'effacer quand ils ne servent plus : la question au
-- oui, le reste à la fin.
create or replace function public.parrain_dit(p_mission bigint, p_quoi text, p_salon text, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_trace jsonb := case when p_salon ~ '^[0-9]{17,20}$' and p_message ~ '^[0-9]{17,20}$' then jsonb_build_object('salon', p_salon, 'message', p_message) end;
begin
  update internal.parrain_envois e set fait_le = now() where e.mission = p_mission and e.quoi = p_quoi;
  update internal.parrain_missions m set
    traces = case when p_quoi = 'fin' then '[]'::jsonb when p_quoi = 'parti' then jsonb_build_array(v_trace) else m.traces || v_trace end,
    suivi = case when p_quoi = 'ensemble' then v_trace else m.suivi end
  where m.id = p_mission and (p_quoi = 'fin' or (v_trace is not null and p_quoi in ('question', 'parti', 'attente', 'ensemble')));
  return jsonb_build_object('ok', true);
end $$;

/* ---------- Droits ---------- */

revoke all on function internal.parrain_mise() from public, anon, authenticated;
revoke all on function internal.parrain_gain() from public, anon, authenticated;
revoke all on function internal.village_god_mouvement() from public, anon, authenticated;
revoke all on function internal.parrain_a_envoyer(bigint, text[]) from public, anon, authenticated;
revoke all on function internal.parrain_finir(bigint, text, text) from public, anon, authenticated;
revoke all on function internal.parrain_refus(uuid, text, text) from public, anon, authenticated;
revoke all on function public.arrivees_prendre(jsonb) from public, anon, authenticated;
revoke all on function public.arrivee_noter(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.accueil_gaulois(text) from public, anon, authenticated;
revoke all on function public.parrain_proposer(text, text) from public, anon, authenticated;
revoke all on function public.parrain_engager(text, text, text) from public, anon, authenticated;
revoke all on function public.parrain_repondre(bigint, text, boolean) from public, anon, authenticated;
revoke all on function public.parrain_en_cours() from public, anon, authenticated;
revoke all on function public.parrain_releve(bigint, text, text) from public, anon, authenticated;
revoke all on function public.parrain_a_dire(bigint, integer) from public, anon, authenticated;
revoke all on function public.parrain_dit(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.arrivees_prendre(jsonb) to service_role;
grant execute on function public.arrivee_noter(text, text, text, text, text) to service_role;
grant execute on function public.accueil_gaulois(text) to service_role;
grant execute on function public.parrain_proposer(text, text) to service_role;
grant execute on function public.parrain_engager(text, text, text) to service_role;
grant execute on function public.parrain_repondre(bigint, text, boolean) to service_role;
grant execute on function public.parrain_en_cours() to service_role;
grant execute on function public.parrain_releve(bigint, text, text) to service_role;
grant execute on function public.parrain_a_dire(bigint, integer) to service_role;
grant execute on function public.parrain_dit(bigint, text, text, text) to service_role;
