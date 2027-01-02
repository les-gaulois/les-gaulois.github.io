-- Le socle des salons refaits du Discord (2 janvier 2027, maquette « Le Discord rangé » validée par le pilote le 1er janvier) :
--
-- - discord_gaulois_de : les Gaulois de plusieurs joueurs à la fois, pour les images du robot (`reponses.ts`, `gauloisDe`). La
--   même règle que discord_gaulois : un compte relié et pas suspendu, qui a créé son Gaulois. Rien d'autre n'en sort.
-- - internal.salons_panneaux : où est chaque panneau du robot (rôles, tickets, boosters, opl, classement, vocaux, panel), pour
--   le remettre à jour sans en poster un second.
--
-- La fonction code-discord seule, avec la clé de service. Ne supprime rien et ne change aucun solde.

create or replace function public.discord_gaulois_de(p_discord_ids text[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_gaulois jsonb;
begin
  if p_discord_ids is null or cardinality(p_discord_ids) > 100
    or exists (select 1 from unnest(p_discord_ids) d where d is null or d !~ '^[0-9]{17,20}$') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  select coalesce(jsonb_object_agg(l.discord_id, m.tenue), '{}'::jsonb) into v_gaulois
  from public.private_links l
  join public.profiles p on p.user_id = l.user_id and p.status <> 'suspended'
  cross join lateral internal.gaulois_montre(l.user_id) m
  where l.discord_id = any (p_discord_ids) and m.tenue is not null;
  return jsonb_build_object('ok', true, 'gaulois', v_gaulois);
end $$;

create table if not exists internal.salons_panneaux (
  cle text primary key check (cle in ('roles', 'tickets', 'boosters', 'opl', 'classement', 'vocaux', 'panel')),
  salon text not null check (salon ~ '^[0-9]{17,20}$'),
  message text not null check (message ~ '^[0-9]{17,20}$'),
  pose_le timestamptz not null default now()
);
alter table internal.salons_panneaux enable row level security;
revoke all on table internal.salons_panneaux from public, anon, authenticated;

create or replace function public.salons_panneau(p_cle text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select jsonb_build_object('ok', true, 'salon', s.salon, 'message', s.message) from internal.salons_panneaux s where s.cle = p_cle),
    jsonb_build_object('ok', true, 'salon', null, 'message', null));
$$;

create or replace function public.salons_panneau_noter(p_cle text, p_salon text, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_cle is null or p_cle not in ('roles', 'tickets', 'boosters', 'opl', 'classement', 'vocaux', 'panel')
    or p_salon is null or p_salon !~ '^[0-9]{17,20}$' or p_message is null or p_message !~ '^[0-9]{17,20}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  insert into internal.salons_panneaux (cle, salon, message) values (p_cle, p_salon, p_message)
  on conflict (cle) do update set salon = excluded.salon, message = excluded.message, pose_le = now();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.discord_gaulois_de(text[]) from public, anon, authenticated;
revoke all on function public.salons_panneau(text) from public, anon, authenticated;
revoke all on function public.salons_panneau_noter(text, text, text) from public, anon, authenticated;
grant execute on function public.discord_gaulois_de(text[]) to service_role;
grant execute on function public.salons_panneau(text) to service_role;
grant execute on function public.salons_panneau_noter(text, text, text) to service_role;
