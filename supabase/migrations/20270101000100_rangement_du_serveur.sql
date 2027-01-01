-- /ranger (1er janvier 2027, maquette « Le Discord rangé » validée par le pilote) : le robot range les salons du Discord du clan,
-- et un bouton remet tout comme avant. Le serveur garde ici comment c'était, le temps qu'on puisse y revenir.
--
-- - internal.rangements : au plus un rangement ouvert à la fois. « avant » porte, par salon touché, son nom, sa catégorie, sa
--   position et ses réglages (ceux d'un membre y portent son numéro Discord) ; il est vidé dès que tout est remis.
-- - ranger_etat, ranger_commencer, ranger_noter, ranger_reprendre, ranger_finir : la fonction code-discord seule. Chacune qui
--   ouvre quelque chose revérifie que le compte Discord est celui d'un admin ou du fondateur du site (`discord_est_admin`).
-- - Un rangement relancé garde le tout premier « avant » de chaque salon : « Tout remettre » rend le serveur d'origine.
-- - Deux clics ensemble n'en font qu'un : en_cours_depuis, oublié au bout de cinq minutes si la fonction s'est arrêtée.
--
-- Ne supprime rien d'existant.

create table if not exists internal.rangements (
  id bigint generated always as identity primary key,
  fait_par uuid references public.profiles (user_id) on delete set null,
  commence_le timestamptz not null default now(),
  en_cours_depuis timestamptz,
  avant jsonb not null,
  crees jsonb not null default '{}',
  remis_le timestamptz
);
create unique index if not exists rangements_un_seul_ouvert on internal.rangements ((remis_le is null)) where remis_le is null;
alter table internal.rangements enable row level security;
revoke all on table internal.rangements from public, anon, authenticated;

-- Le compte du site de cet admin, ou null.
create or replace function internal.admin_de_discord(p_discord text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select l.user_id
  from public.private_links l
  join public.profiles p on p.user_id = l.user_id
  where l.discord_id = p_discord and p.status = 'validated' and p.role in ('admin', 'founder')
$$;

-- { ok: true, admin, a_remettre, en_cours }
create or replace function public.ranger_etat(p_discord text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'admin', internal.admin_de_discord(p_discord) is not null,
    'a_remettre', exists (select 1 from internal.rangements r where r.remis_le is null),
    'en_cours', exists (select 1 from internal.rangements r where r.remis_le is null and r.en_cours_depuis > now() - interval '5 minutes'))
$$;

-- Garde comment c'était, avant le premier changement. Refus : forbidden, invalid_request, en_cours.
create or replace function public.ranger_commencer(p_discord text, p_avant jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := internal.admin_de_discord(p_discord);
  v_ouvert internal.rangements%rowtype;
begin
  if v_admin is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_avant is null or jsonb_typeof(p_avant -> 'salons') is distinct from 'object' or jsonb_typeof(p_avant -> 'positions') is distinct from 'object' or octet_length(p_avant::text) > 500000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  perform pg_advisory_xact_lock(hashtext('internal.rangements'));
  select * into v_ouvert from internal.rangements r where r.remis_le is null;
  if v_ouvert.en_cours_depuis > now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'error', 'en_cours');
  end if;
  if v_ouvert.id is null then
    insert into internal.rangements (fait_par, en_cours_depuis, avant)
    values (v_admin, now(), jsonb_build_object('salons', p_avant -> 'salons', 'positions', p_avant -> 'positions'));
  else
    -- Ce qui était déjà gardé l'emporte : c'est le serveur d'origine.
    update internal.rangements r
    set en_cours_depuis = now(),
      avant = jsonb_build_object(
        'salons', (p_avant -> 'salons') || coalesce(r.avant -> 'salons', '{}'),
        'positions', (p_avant -> 'positions') || coalesce(r.avant -> 'positions', '{}'))
    where r.id = v_ouvert.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Retient les catégories que le robot vient de créer, pour les retirer si tout est remis.
create or replace function public.ranger_noter(p_crees jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_crees is null or jsonb_typeof(p_crees) <> 'object' or octet_length(p_crees::text) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.rangements r set crees = r.crees || p_crees where r.remis_le is null;
  return jsonb_build_object('ok', found);
end $$;

-- « Tout remettre » : rend ce qui était gardé, et réserve le rangement. Refus : forbidden, rien, en_cours.
create or replace function public.ranger_reprendre(p_discord text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ouvert internal.rangements%rowtype;
begin
  if internal.admin_de_discord(p_discord) is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtext('internal.rangements'));
  select * into v_ouvert from internal.rangements r where r.remis_le is null;
  if v_ouvert.id is null then
    return jsonb_build_object('ok', false, 'error', 'rien');
  end if;
  if v_ouvert.en_cours_depuis > now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'error', 'en_cours');
  end if;
  update internal.rangements r set en_cours_depuis = now() where r.id = v_ouvert.id;
  return jsonb_build_object('ok', true, 'avant', v_ouvert.avant, 'crees', v_ouvert.crees);
end $$;

-- La fin d'un rangement ou d'une remise, notée au journal de l'équipe. Une remise incomplète (p_remis faux) garde tout : elle se relance.
create or replace function public.ranger_finir(p_discord text, p_remis boolean, p_salons integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin uuid := internal.admin_de_discord(p_discord);
begin
  update internal.rangements r
  set en_cours_depuis = null,
    remis_le = case when p_remis then now() end,
    avant = case when p_remis then '{}'::jsonb else r.avant end
  where r.remis_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'rien');
  end if;
  if coalesce(p_salons, 0) > 0 then
    perform internal.log_admin(v_admin, case when p_remis then 'discord_rangement_remis' else 'discord_rangement_fait' end, null, jsonb_build_object('salons', p_salons));
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function internal.admin_de_discord(text) from public, anon, authenticated;
revoke all on function public.ranger_etat(text) from public, anon, authenticated;
revoke all on function public.ranger_commencer(text, jsonb) from public, anon, authenticated;
revoke all on function public.ranger_noter(jsonb) from public, anon, authenticated;
revoke all on function public.ranger_reprendre(text) from public, anon, authenticated;
revoke all on function public.ranger_finir(text, boolean, integer) from public, anon, authenticated;
grant execute on function public.ranger_etat(text) to service_role;
grant execute on function public.ranger_commencer(text, jsonb) to service_role;
grant execute on function public.ranger_noter(jsonb) to service_role;
grant execute on function public.ranger_reprendre(text) to service_role;
grant execute on function public.ranger_finir(text, boolean, integer) to service_role;
