-- Les Gaulois de ceux qui viennent (28 novembre 2026).
--
-- Le QG entre dans « Mon Gaulois » (parties « Appel », « Pari », « Conseil ») et montre le vrai Gaulois de chaque membre
-- qui annonce son heure de jeu (« Ce soir je joue ») ou qui vient à un événement, demande du pilote : « je veux voir le
-- vrai perso gaulois au lieu des icônes de personne ». Jusqu'ici, le serveur ne nommait que les membres qui avaient choisi
-- de se montrer sur le mur du QG ; les autres n'étaient que comptés.
--
-- Ce qui change :
-- - `get_qg` (les événements) et `get_qg_tools` (les heures) nomment aussi les membres qui ont annoncé leur heure ou leur
--   venue APRÈS cette migration : l'écran le leur dit avant le clic (« Ton Gaulois y paraîtra »). Ce qui a été annoncé
--   avant reste seulement compté, comme promis alors : l'instant de cette migration est gardé dans
--   `internal.noms_montres_depuis`.
-- - Le nom donné est celui de la vitrine (`internal.village_nom`), pour retrouver le Gaulois du membre ; son rôle aussi. Sa
--   photo Discord, dont l'adresse contient son identifiant Discord, n'est donnée que s'il a choisi de se montrer.
--
-- - Le mur des membres, ses GG et les parrains ne sont plus montrés par le site : `get_qg` et `get_qg_tools` ne donnent plus
--   leurs listes (dont les pseudos Discord des parrains). Les choix déjà faits restent gardés, sans être montrés.
--
-- Rien n'est supprimé ni vidé. Les deux fonctions sont recopiées de leurs dernières versions
-- (20261109000100_qg_des_membres.sql et 20261115000400_pronostics_avec_mise.sql), seule la liste des visages change.

create table if not exists internal.noms_montres_depuis (
  depuis timestamptz not null
);
insert into internal.noms_montres_depuis (depuis) select now() where not exists (select 1 from internal.noms_montres_depuis);
alter table internal.noms_montres_depuis enable row level security;
revoke all on internal.noms_montres_depuis from public, anon, authenticated;

-- L'instant à partir duquel une annonce montre le Gaulois de son auteur. Sans ligne : jamais.
create or replace function internal.noms_montres_depuis() returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select min(depuis) from internal.noms_montres_depuis), 'infinity'::timestamptz)
$$;

-- Le visage d'un membre qui vient : le nom de la vitrine, le rôle, la photo Discord seulement s'il a choisi de se montrer.
create or replace function internal.face_qui_vient(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'name', internal.village_nom(p.display_name, p.gaul_number),
    'role', p.role,
    'avatar', case when p.show_to_members then internal.discord_avatar(p.user_id) end
  )
  from public.profiles p where p.user_id = p_user
$$;

revoke all on function internal.noms_montres_depuis() from public, anon, authenticated;
revoke all on function internal.face_qui_vient(uuid) from public, anon, authenticated;

-- Les événements : ceux qui viennent, dont ceux qui ont dit « Je viens » après cette migration.
create or replace function public.get_qg() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_polls jsonb;
  v_events jsonb;
  v_ideas jsonb;
  v_wall jsonb;
  v_detail text;
begin
  v_actor := internal.require_rank(1);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.is_open desc, coalesce(t.ended_at, t.created_at) desc), '[]') into v_polls from (
    (select p.id, p.question, p.options, p.created_at, p.closes_at, true as is_open, null::timestamptz as ended_at,
       internal.poll_counts(p) as counts,
       (select v.choice from internal.poll_votes v where v.poll_id = p.id and v.user_id = v_actor) as mine
     from public.polls p where internal.poll_is_open(p)
     order by p.created_at desc limit 3)
    union all
    (select p.id, p.question, p.options, p.created_at, p.closes_at, false as is_open, coalesce(p.closed_at, p.closes_at) as ended_at,
       internal.poll_counts(p) as counts,
       (select v.choice from internal.poll_votes v where v.poll_id = p.id and v.user_id = v_actor) as mine
     from public.polls p where not internal.poll_is_open(p)
     order by coalesce(p.closed_at, p.closes_at) desc limit 30)
  ) t;

  with upcoming as (
    select e.*,
      row_number() over (partition by coalesce(e.series_id::text, e.id::text) order by e.starts_at) as rank_in_series,
      count(*) over (partition by coalesce(e.series_id::text, e.id::text)) as series_left,
      max(e.starts_at) over (partition by coalesce(e.series_id::text, e.id::text)) as series_until
    from public.site_events e
    where e.starts_at >= now()
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.starts_at), '[]') into v_events from (
    select u.id, u.title, u.description, u.url, u.starts_at,
      internal.going_count(u.id) as going,
      exists (select 1 from internal.event_attendance a where a.event_id = u.id and a.user_id = v_actor) as mine,
      case when u.series_id is null then null else jsonb_build_object('left', u.series_left, 'until', u.series_until) end as series,
      (select coalesce(jsonb_agg(internal.face_qui_vient(f.user_id) order by f.display_name), '[]') from (
        select pr.user_id, pr.display_name
        from internal.event_attendance a
        join public.profiles pr on pr.user_id = a.user_id and pr.status = 'validated'
        where a.event_id = u.id and (pr.show_to_members or a.created_at >= internal.noms_montres_depuis())
        order by pr.display_name limit 12
      ) f) as faces
    from upcoming u where u.rank_in_series = 1 order by u.starts_at limit 10
  ) t;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') into v_ideas from (
    (select i.id, i.body, i.status, i.staff_note, i.created_at, i.decided_at, pr.display_name as author,
       i.author_id = v_actor as mine,
       internal.idea_support_count(i.id) as supports,
       exists (select 1 from internal.idea_supports s where s.idea_id = i.id and s.user_id = v_actor) as supported
     from internal.ideas i
     join public.profiles pr on pr.user_id = i.author_id and pr.status = 'validated'
     where i.status = 'open'
     order by i.created_at desc limit 100)
    union all
    (select i.id, i.body, i.status, i.staff_note, i.created_at, i.decided_at, pr.display_name as author,
       i.author_id = v_actor as mine,
       internal.idea_support_count(i.id) as supports,
       exists (select 1 from internal.idea_supports s where s.idea_id = i.id and s.user_id = v_actor) as supported
     from internal.ideas i
     join public.profiles pr on pr.user_id = i.author_id and pr.status = 'validated'
     where i.status <> 'open'
     order by i.decided_at desc nulls last limit 50)
  ) t;

  select coalesce(jsonb_agg(internal.member_face(t.user_id) order by t.role_rank desc, t.display_name), '[]') into v_wall from (
    select p.user_id, p.display_name, internal.rank_of(p.role) as role_rank
    from public.profiles p
    where p.status = 'validated' and p.show_to_members
    order by internal.rank_of(p.role) desc, p.display_name limit 300
  ) t;

  return jsonb_build_object(
    'ok', true,
    'me', (select jsonb_build_object('visible', p.show_to_members, 'avatar', internal.discord_avatar(p.user_id)) from public.profiles p where p.user_id = v_actor),
    'members', (select count(*) from public.profiles where status = 'validated'),
    'welcome', (select jsonb_build_object('body', value ->> 'body', 'updated_at', updated_at) from public.app_state where key = 'welcome'),
    'polls', v_polls,
    'events', v_events,
    'ideas', v_ideas,
    -- Le mur des membres n'est plus montré (28 novembre 2026) : sa liste n'est plus donnée.
    'wall', '[]'::jsonb
  );
exception when sqlstate 'GA001' then
  get stacked diagnostics v_detail = pg_exception_detail;
  return internal.error_json(sqlerrm, v_detail);
end $$;

-- Les heures de « Ce soir je joue » : ceux qui jouent, dont ceux qui ont noté leur heure après cette migration.
create or replace function public.get_qg_tools() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_week date;
  v_target date;
  v_plans jsonb;
  v_wall jsonb;
  v_mentors jsonb;
  v_closed jsonb;
  v_detail text;
begin
  v_actor := internal.require_rank(1);
  v_week := internal.paris_monday();
  v_target := internal.prediction_week();

  delete from internal.play_plans where plays_at + interval '1 hour' <= now();
  delete from internal.gg where week < v_week - 7;
  perform internal.prediction_forget_old();

  select coalesce(jsonb_agg(jsonb_build_object('at', h.plays_at, 'count', h.members, 'faces', h.faces) order by h.plays_at), '[]') into v_plans from (
    select pp.plays_at, count(*) as members,
      (select coalesce(jsonb_agg(internal.face_qui_vient(f.user_id) order by f.display_name), '[]') from (
        select p2.user_id, p2.display_name
        from internal.play_plans q
        join public.profiles p2 on p2.user_id = q.user_id and p2.status = 'validated'
        where q.plays_at = pp.plays_at and (p2.show_to_members or q.updated_at >= internal.noms_montres_depuis())
        order by p2.display_name limit 12
      ) f) as faces
    from internal.play_plans pp
    join public.profiles p on p.user_id = pp.user_id and p.status = 'validated'
    where pp.plays_at + interval '1 hour' > now()
    group by pp.plays_at
  ) h;

  select coalesce(jsonb_agg(internal.member_face(t.user_id) || jsonb_build_object('number', t.gaul_number, 'gg', t.gg, 'given', t.given) order by t.role_rank desc, t.display_name), '[]') into v_wall from (
    select p.user_id, p.gaul_number, p.display_name, internal.rank_of(p.role) as role_rank,
      internal.gg_count(p.user_id, v_week) as gg,
      exists (select 1 from internal.gg g where g.week = v_week and g.giver_id = v_actor and g.receiver_id = p.user_id) as given
    from public.profiles p
    where p.status = 'validated' and p.show_to_members
    order by internal.rank_of(p.role) desc, p.display_name limit 300
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
      'name', t.display_name,
      'role', t.role,
      'avatar', case when t.shown then internal.discord_avatar(t.user_id) end,
      'discord', t.discord_name,
      'mine', t.user_id = v_actor
    ) order by t.since), '[]') into v_mentors from (
    select m.user_id, m.since, p.display_name, p.role, p.show_to_members as shown, l.discord_name
    from internal.mentors m
    join public.profiles p on p.user_id = m.user_id and p.status = 'validated'
    left join public.private_links l on l.user_id = m.user_id
    order by m.since limit 50
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
      'week', w.week,
      'closes_at', internal.prediction_closes(w.week),
      'pot', (select coalesce(sum(pr.mise), 0) from internal.predictions pr where pr.week = w.week and pr.mise > 0),
      'result', (select jsonb_build_object('outcome', r.outcome, 'wins', r.wins, 'pot', r.pot, 'at', r.settled_at) from internal.prediction_results r where r.week = w.week),
      'guesses', (
        select coalesce(jsonb_agg(jsonb_build_object(
            'name', case when p.status = 'validated' then p.display_name else 'Compte suspendu' end,
            'wins', pr.wins, 'mine', pr.user_id = v_actor, 'stake', coalesce(pr.mise, 0), 'gain', pr.gain
          ) order by pr.wins, p.display_name), '[]')
        from internal.predictions pr
        join public.profiles p on p.user_id = pr.user_id and (p.status = 'validated' or pr.mise > 0)
        where pr.week = w.week
      )
    ) order by w.week desc), '[]') into v_closed
  from (select v_week as week union all select v_week - 7) w
  where internal.prediction_closes(w.week) <= now();

  return jsonb_build_object(
    'ok', true,
    'me', jsonb_build_object(
      'number', (select gaul_number from public.profiles where user_id = v_actor),
      'pseudo', internal.member_pseudo(v_actor),
      'mentor', exists (select 1 from internal.mentors where user_id = v_actor),
      'gg', internal.gg_count(v_actor, v_week)
    ),
    'voice', (select value ->> 'url' from public.app_state where key = 'voice_channel'),
    'plans', jsonb_build_object(
      'mine', (select plays_at from internal.play_plans where user_id = v_actor and plays_at + interval '1 hour' > now()),
      'hours', v_plans
    ),
    'goal', (select jsonb_build_object('week', g.week, 'kind', g.kind, 'wins', g.wins, 'clan', g.clan) from internal.weekly_goals g where g.week = v_week),
    -- Le mur, ses GG et les parrains ne sont plus montrés (28 novembre 2026) : leurs listes, dont les pseudos Discord des
    -- parrains, ne sont plus données.
    'wall', '[]'::jsonb,
    'mentors', '[]'::jsonb,
    'predictions', jsonb_build_object(
      'week', v_target,
      'closes_at', internal.prediction_closes(v_target),
      'mine', (select wins from internal.predictions where week = v_target and user_id = v_actor),
      'stake', (select mise from internal.predictions where week = v_target and user_id = v_actor),
      'placed', exists (select 1 from internal.predictions where week = v_target and user_id = v_actor and mise is not null),
      'balance', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_actor), 0),
      'stake_max', internal.prediction_stake_max(),
      'count', (select count(*) from internal.predictions pr join public.profiles p on p.user_id = pr.user_id and p.status = 'validated' where pr.week = v_target),
      'pot', (select coalesce(sum(pr.mise), 0) from internal.predictions pr where pr.week = v_target and pr.mise > 0),
      'stakes', (
        select coalesce(jsonb_agg(jsonb_build_object(
            'name', case when p.status = 'validated' then p.display_name else 'Compte suspendu' end,
            'stake', pr.mise, 'mine', pr.user_id = v_actor
          ) order by p.status <> 'validated', p.display_name), '[]')
        from internal.predictions pr
        join public.profiles p on p.user_id = pr.user_id
        where pr.week = v_target and pr.mise > 0
      ),
      'closed', v_closed
    )
  );
exception when sqlstate 'GA001' then
  get stacked diagnostics v_detail = pg_exception_detail;
  return internal.error_json(sqlerrm, v_detail);
end $$;

-- Les mêmes droits qu'avant : un compte connecté appelle, chaque fonction vérifie elle-même le compte.
revoke all on function public.get_qg() from public, anon;
revoke all on function public.get_qg_tools() from public, anon;
grant execute on function public.get_qg() to authenticated;
grant execute on function public.get_qg_tools() to authenticated;
