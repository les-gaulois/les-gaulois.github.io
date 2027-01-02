-- Le panneau des tournois OPL (2 janvier 2027) : qui veut un message privé à chaque annonce, et la dernière annonce dite, pour
-- ne jamais prévenir deux fois. La fonction code-discord seule (`opl.ts`), avec la clé de service.

create table if not exists internal.opl_prevenus (
  discord_id text primary key check (discord_id ~ '^[0-9]{17,20}$'),
  depuis timestamptz not null default now()
);
create table if not exists internal.opl_annonce (
  id boolean primary key default true check (id),
  message text check (message is null or message ~ '^[0-9]{17,20}$')
);
alter table internal.opl_prevenus enable row level security;
alter table internal.opl_annonce enable row level security;
revoke all on table internal.opl_prevenus from public, anon, authenticated;
revoke all on table internal.opl_annonce from public, anon, authenticated;
insert into internal.opl_annonce (id) values (true) on conflict (id) do nothing;

create or replace function public.opl_prevenir(p_discord text, p_actif boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_discord is null or p_discord !~ '^[0-9]{17,20}$' or p_actif is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  if p_actif then
    -- Le premier à le demander repart d'aujourd'hui : rien de ce qui a été posté pendant que personne n'attendait.
    if not exists (select 1 from internal.opl_prevenus) then update internal.opl_annonce a set message = null where a.id; end if;
    insert into internal.opl_prevenus (discord_id) values (p_discord) on conflict (discord_id) do nothing;
  else
    delete from internal.opl_prevenus o where o.discord_id = p_discord;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Quelqu'un attend-il une annonce ? Sinon le robot ne lit même pas le salon.
create or replace function public.opl_attendus() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'attendus', exists (select 1 from internal.opl_prevenus));
$$;

-- Réserve l'annonce : ceux qu'il faut prévenir, ou personne si elle est déjà dite. La toute première lue n'est qu'un départ.
create or replace function public.opl_annonce_prendre(p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_avant text;
begin
  if p_message is null or p_message !~ '^[0-9]{17,20}$' then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  select a.message into v_avant from internal.opl_annonce a where a.id for update;
  if v_avant is not null and p_message::numeric <= v_avant::numeric then return jsonb_build_object('ok', true, 'joueurs', '[]'::jsonb); end if;
  update internal.opl_annonce a set message = p_message where a.id;
  if v_avant is null then return jsonb_build_object('ok', true, 'joueurs', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'joueurs', (select coalesce(jsonb_agg(o.discord_id order by o.depuis), '[]'::jsonb) from internal.opl_prevenus o));
end $$;

revoke all on function public.opl_prevenir(text, boolean) from public, anon, authenticated;
revoke all on function public.opl_attendus() from public, anon, authenticated;
revoke all on function public.opl_annonce_prendre(text) from public, anon, authenticated;
grant execute on function public.opl_prevenir(text, boolean) to service_role;
grant execute on function public.opl_attendus() to service_role;
grant execute on function public.opl_annonce_prendre(text) to service_role;
