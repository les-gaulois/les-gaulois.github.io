-- L'appel du clan se fait en vocal (29 novembre 2026). Idée d'un membre, retenue par le pilote : « tu attends dans un
-- vocal ? choisis le voc dans lequel tu attends, et appeler le clan fait un ping en disant rejoignez @pseudo en vocal 1 ».
-- Le pilote a donné la liste des vocaux du Discord du clan avec leurs identifiants, et ajouté : « je veux plus qu'on
-- puisse coller le lien openfront ».
--  - Les vocaux où l'on peut appeler : une liste gardée par le serveur (internal.appel_vocaux), les sept vocaux donnés
--    par le pilote. « Créer ton vocal » n'en est pas : y entrer crée un vocal à part pour chacun, personne ne s'y
--    retrouverait. Un vocal ajouté ou renommé sur Discord s'ajoute ici par une autre migration.
--  - save_lobby_call ne prend plus de lien de salon, seulement un vocal de la liste (`p_vocal`) et le ping au choix.
--    L'ancienne signature (p_game, p_format, p_ping) est retirée, sinon l'API ne saurait laquelle appeler : une page
--    restée ouverte d'avant cette version reçoit un refus et doit être rechargée.
--  - Le message sur Discord : « @Rassemblement Rejoignez <@membre> en <#vocal> ! » ; le nom du vocal se clique et ouvre
--    le vocal, la mention du membre aussi, sans le notifier (allowed_mentions ne laisse passer que le rôle). Un compte
--    dont le serveur ne connaît pas l'identifiant Discord est écrit par son pseudo, sans mise en forme.
--  - get_lobby_calls donne la liste des vocaux (`vocaux`) et, pour chaque appel, son vocal (`vocal`).
-- Les appels en cours au moment de la migration (15 minutes au plus) gardent leur lien et leur message.
--
-- Aucune donnée n'est retirée : la colonne du lien reste, seulement facultative. Rejouée, la migration ne change rien.

/* ---------- Les vocaux ---------- */

-- Les vocaux du Discord du clan où un membre peut dire qu'il attend, dans l'ordre de Discord. L'identifiant d'un salon
-- n'est pas un secret : quiconque est sur le serveur le lit, et il ne donne aucun droit.
create table if not exists internal.appel_vocaux (
  salon_id text primary key check (salon_id ~ '^[0-9]{17,20}$'),
  nom text not null check (btrim(nom) <> '' and length(nom) <= 60),
  rang integer not null
);

insert into internal.appel_vocaux (salon_id, nom, rang) values
  ('1351597274366611588', 'Vocal EVENT', 1),
  ('1351596223336812604', 'Vocal 1', 2),
  ('1565845535422816436', 'Vocal 2', 3),
  ('1351597303177154570', 'Vocal 3', 4),
  ('1549467106356105346', 'Vocal Duo', 5),
  ('1561468860165783592', 'Vocal Trio', 6),
  ('1561469195357790358', 'Vocal Quatuor', 7)
on conflict (salon_id) do update set nom = excluded.nom, rang = excluded.rang;

alter table internal.appel_vocaux enable row level security;
revoke all on internal.appel_vocaux from public, anon, authenticated;

/* ---------- Les appels ---------- */

-- Un appel dit son vocal ; le lien de salon devient facultatif (seuls les appels d'avant cette migration en ont un). Un
-- vocal retiré de la liste emporte ses appels en cours. Un appel a toujours l'un ou l'autre.
alter table internal.lobby_calls alter column game_id drop not null;
alter table internal.lobby_calls add column if not exists vocal_id text references internal.appel_vocaux (salon_id) on delete cascade;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lobby_calls_vocal_ou_salon') then
    alter table internal.lobby_calls add constraint lobby_calls_vocal_ou_salon check (vocal_id is not null or game_id is not null);
  end if;
end $$;

-- Le message d'un appel sur Discord, d'après sa ligne : « Rejoignez <@membre> en <#vocal> ! », ou, pour un appel d'avant
-- cette migration, « **Pseudo** attend dans un salon : https://openfront.io/game/… » ; puis l'heure de fin. Le pseudo
-- passe sans mise en forme. Comme la version de 20261111000200_appels_discord_ping_au_choix.sql pour le reste : la
-- mention du rôle ne part que si on la demande, et un ping parti est noté pour l'appel, le membre et le clan. Le message
-- ne dit jamais que le rôle a été notifié : Discord en décide.
drop function if exists internal.discord_post_call(uuid, text, timestamptz, boolean);
create or replace function internal.discord_post_call(p_user uuid, p_ping boolean) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_role text;
  v_ping boolean;
  v_call internal.lobby_calls;
  v_discord text;
  v_qui text;
  v_end text;
  v_request bigint;
begin
  select role_id into v_role from internal.discord_calls where id;
  if not found then return null; end if;
  select * into v_call from internal.lobby_calls where user_id = p_user;
  if not found then return null; end if;
  v_end := extract(epoch from v_call.expires_at)::bigint::text;
  v_ping := coalesce(p_ping, false) and v_role is not null;
  select l.discord_id into v_discord from public.private_links l where l.user_id = p_user and l.discord_id ~ '^[0-9]{17,20}$';
  v_qui := coalesce('<@' || v_discord || '>', '**' || internal.discord_plain(internal.lobby_caller_name(p_user)) || '**');
  v_request := internal.discord_post(
    'call',
    case when v_ping then '<@&' || v_role || '> ' else '' end
      || case when v_call.vocal_id is not null then 'Rejoignez ' || v_qui || ' en <#' || v_call.vocal_id || '> !'
         else '**' || internal.discord_plain(internal.lobby_caller_name(p_user)) || '** attend dans un salon : https://openfront.io/game/' || v_call.game_id end
      || chr(10) || 'Appel valable jusqu''à <t:' || v_end || ':t> (<t:' || v_end || ':R>).',
    v_ping
  );
  if v_request is not null and v_ping then
    update internal.lobby_calls set discord_ping = true where user_id = p_user;
    insert into internal.discord_member_pings (user_id, pinged_at) values (p_user, now())
      on conflict (user_id) do update set pinged_at = excluded.pinged_at;
    update internal.discord_calls set last_ping_at = now() where id;
  end if;
  return v_request;
end $$;

-- Comme la version de 20261111000200_appels_discord_ping_au_choix.sql, avec le message refait d'après la ligne de l'appel.
create or replace function internal.lobby_call_ping(p_call internal.lobby_calls) returns text
language plpgsql set search_path = public, pg_temp as $$
declare
  v_state text;
  v_request bigint;
begin
  if p_call.discord_ping then return null; end if;
  v_state := internal.discord_ping_state(p_call.user_id);
  if v_state <> 'ok' then return v_state; end if;
  v_request := internal.discord_post_call(p_call.user_id, true);
  if v_request is null then return 'failed'; end if;
  perform internal.discord_unpost(p_call.discord_request);
  update internal.lobby_calls set discord_request = v_request where user_id = p_call.user_id;
  return 'sent';
end $$;

-- Un membre validé prévient les autres qu'il attend dans un vocal de la liste. Comme la version de
-- 20261111000200_appels_discord_ping_au_choix.sql pour le reste : 15 minutes, une minute au moins entre deux appels, le
-- même vocal redonné ne renvoie rien (sauf un ping demandé après coup et permis, ou son message s'il n'est jamais parti),
-- l'appel remplacé voit son message effacé. `ping` dans la réponse : null s'il n'était pas demandé, 'sent' s'il est
-- parti, 'failed' si le message n'a pas pu partir, sinon la raison du refus ('member', 'clan' ou 'none').
drop function if exists public.save_lobby_call(text, text, boolean);
create or replace function public.save_lobby_call(p_vocal text, p_ping boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_vocal text := btrim(coalesce(p_vocal, ''));
  v_previous internal.lobby_calls;
  v_replaced bigint;
  v_request bigint;
  v_ping text;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(1);
    if not exists (select 1 from internal.appel_vocaux where salon_id = v_vocal) then perform internal.fail('invalid_vocal'); end if;
    -- Deux envois simultanés du même membre comptent l'un après l'autre : sinon, chacun passerait l'attente.
    perform pg_advisory_xact_lock(hashtext('gal_lobby_call'), hashtext(v_actor::text));
    delete from internal.lobby_calls where expires_at <= now();
    select * into v_previous from internal.lobby_calls where user_id = v_actor;
    if found and v_previous.vocal_id is not distinct from v_vocal and v_previous.game_id is null and v_previous.ended_at is null then
      if coalesce(p_ping, false) then v_ping := internal.lobby_call_ping(v_previous); end if;
      if v_ping is distinct from 'sent' and v_previous.discord_request is null and exists (select 1 from internal.discord_calls) then
        v_request := internal.discord_post_call(v_actor, false);
        if v_request is not null then
          update internal.lobby_calls set discord_request = v_request where user_id = v_actor;
        end if;
      end if;
      return jsonb_build_object('ok', true, 'discord', v_request is not null or v_ping is not distinct from 'sent', 'ping', v_ping);
    end if;
    if found and v_previous.created_at > now() - interval '1 minute' then perform internal.fail('call_too_soon'); end if;
    -- L'appel remplacé, encore en cours : son message Discord est à effacer. Un appel retiré l'a déjà été.
    if found and v_previous.ended_at is null then v_replaced := v_previous.discord_request; end if;
    insert into internal.lobby_calls (user_id, game_id, vocal_id, team_format, expires_at)
    values (v_actor, null, v_vocal, null, now() + interval '15 minutes')
    on conflict (user_id) do update
      set game_id = null, vocal_id = excluded.vocal_id, team_format = null, created_at = now(), expires_at = excluded.expires_at, ended_at = null,
        discord_request = null, discord_ping = false;
    perform internal.discord_unpost(v_replaced);
    if exists (select 1 from internal.discord_calls) then
      if coalesce(p_ping, false) then v_ping := internal.discord_ping_state(v_actor); end if;
      v_request := internal.discord_post_call(v_actor, v_ping is not distinct from 'ok');
      if v_request is not null then
        update internal.lobby_calls set discord_request = v_request where user_id = v_actor;
      end if;
      if v_ping = 'ok' then v_ping := case when v_request is null then 'failed' else 'sent' end; end if;
    elsif coalesce(p_ping, false) then
      v_ping := 'none';
    end if;
    return jsonb_build_object('ok', true, 'discord', v_request is not null, 'ping', v_ping);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Comme la version de 20261111000200_appels_discord_ping_au_choix.sql. En plus : `vocaux`, la liste où choisir, dans
-- l'ordre de Discord ; et, pour chaque appel, `vocal` (son identifiant et son nom), null pour un appel d'avant.
create or replace function public.get_lobby_calls() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_detail text;
begin
  begin
    v_actor := internal.require_rank(1);
    delete from internal.lobby_calls where expires_at <= now();
    return jsonb_build_object('ok', true, 'now', now(),
      'discord', exists (select 1 from internal.discord_calls),
      'ping_possible', exists (select 1 from internal.discord_calls where role_id is not null),
      'vocaux', (select coalesce(jsonb_agg(jsonb_build_object('id', v.salon_id, 'nom', v.nom) order by v.rang), '[]') from internal.appel_vocaux v),
      'calls', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from (
        select k.id, k.game_id as game, k.team_format as format, k.created_at, k.expires_at,
          case when v.salon_id is not null then jsonb_build_object('id', v.salon_id, 'nom', v.nom) end as vocal,
          k.user_id = v_actor as mine,
          k.discord_request is not null as discord,
          k.discord_request is not null and k.discord_ping as ping,
          coalesce((
            select c.username from public.private_links l
            join public.clan_roster c on c.public_id_hash = l.openfront_hash
            where l.user_id = k.user_id and c.username is not null
            limit 1
          ), p.display_name) as name,
          case when p.show_to_members then internal.discord_avatar(p.user_id) end as avatar
        from internal.lobby_calls k
        join public.profiles p on p.user_id = k.user_id and p.status = 'validated'
        left join internal.appel_vocaux v on v.salon_id = k.vocal_id
        where k.ended_at is null and k.expires_at > now()
        order by k.created_at desc
        limit 20
      ) t
    ));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Règles d'accès ---------- */

revoke all on function internal.discord_post_call(uuid, boolean) from public, anon, authenticated;
revoke all on function internal.lobby_call_ping(internal.lobby_calls) from public, anon, authenticated;
revoke all on function public.save_lobby_call(text, boolean) from public, anon, authenticated;
revoke all on function public.get_lobby_calls() from public, anon, authenticated;
grant execute on function public.save_lobby_call(text, boolean) to authenticated;
grant execute on function public.get_lobby_calls() to authenticated;

-- L'API relit les fonctions aussitôt : la nouvelle signature de save_lobby_call répond tout de suite.
notify pgrst, 'reload schema';
