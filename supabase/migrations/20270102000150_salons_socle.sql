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

-- Les salons que le robot emploie, chacun par son rôle et jamais par son nom, que l'équipe peut changer : /ranger les note à
-- la fin, tous ensemble, et la liste neuve remplace l'ancienne. Vide (« Tout remettre ») : le robot ne fait plus rien. Et le réveil du robot : une fois par minute, la base l'appelle (vocaux à effacer, missions des parrains, panneaux à
-- remettre à jour). L'adresse est celle que la fonction a dite elle-même, sous une forme vérifiée ; un appel de trop ne fait
-- rien (salons_tic_prendre).
create table if not exists internal.salons_lieux (
  cle text primary key check (cle ~ '^[a-z_]{2,24}$'),
  salon text not null check (salon ~ '^[0-9]{17,20}$')
);
alter table internal.salons_lieux enable row level security;
revoke all on table internal.salons_lieux from public, anon, authenticated;

create or replace function public.salons_lieux() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'lieux', coalesce((select jsonb_object_agg(l.cle, l.salon) from internal.salons_lieux l), '{}'::jsonb));
$$;

create or replace function public.salons_lieux_noter(p_lieux jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_lieux is null or jsonb_typeof(p_lieux) <> 'object' or (select count(*) from jsonb_object_keys(p_lieux)) > 40
    or exists (select 1 from jsonb_each_text(p_lieux) e where e.key !~ '^[a-z_]{2,24}$' or e.value is null or e.value !~ '^[0-9]{17,20}$') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  delete from internal.salons_lieux l where not (p_lieux ? l.cle);
  insert into internal.salons_lieux (cle, salon) select e.key, e.value from jsonb_each_text(p_lieux) e
  on conflict (cle) do update set salon = excluded.salon;
  return jsonb_build_object('ok', true);
end $$;

-- `jeton` : ce que le réveil de la base montre à la fonction. Sans lui, un appel de l'extérieur n'avance aucune minute.
create table if not exists internal.salons_reveil (
  id boolean primary key default true check (id),
  jeton text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  url text check (url is null or url ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/salons/tic$'),
  pris_le timestamptz
);
alter table internal.salons_reveil enable row level security;
revoke all on table internal.salons_reveil from public, anon, authenticated;
insert into internal.salons_reveil (id) values (true) on conflict (id) do nothing;

-- { ok, prendre } : ce passage est-il à faire ? Le dire, c'est le réserver : deux appels dans la même minute n'en font qu'un.
-- Sans le bon jeton, l'adresse se note quand même : elle vient des réglages de la fonction, pas de qui appelle.
create or replace function public.salons_tic_prendre(p_reveil text, p_jeton text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_reveil ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/salons/tic$' then
    update internal.salons_reveil r set url = p_reveil where r.id and r.url is distinct from p_reveil;
  end if;
  update internal.salons_reveil r set pris_le = now() where r.id and r.jeton = p_jeton and (r.pris_le is null or r.pris_le <= now() - interval '45 seconds');
  return jsonb_build_object('ok', true, 'prendre', found);
end $$;

create or replace function internal.salons_reveiller() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_r internal.salons_reveil;
begin
  select * into v_r from internal.salons_reveil r where r.id;
  if v_r.url is null then return; end if;
  perform net.http_post(url := v_r.url, body := '{}'::jsonb, headers := jsonb_build_object('content-type', 'application/json', 'x-reveil', v_r.jeton), timeout_milliseconds := 30000);
end $$;

revoke all on function public.salons_lieux() from public, anon, authenticated;
revoke all on function public.salons_lieux_noter(jsonb) from public, anon, authenticated;
revoke all on function public.salons_tic_prendre(text, text) from public, anon, authenticated;
revoke all on function internal.salons_reveiller() from public, anon, authenticated;
grant execute on function public.salons_lieux() to service_role;
grant execute on function public.salons_lieux_noter(jsonb) to service_role;
grant execute on function public.salons_tic_prendre(text, text) to service_role;

do $cron$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('gal-salons', '* * * * *', 'select internal.salons_reveiller()');
  end if;
end $cron$;
