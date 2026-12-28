-- Qui est en vocal sur le Discord du clan (28 décembre 2026, demande du pilote : voir sur le site « si il y a des membres de
-- connecté dans les salon vocaux », avec tous les pseudos, visiteurs compris ; maquette validée le même jour).
--
-- - internal.vocaux : une seule ligne, le dernier relevé, remplacé par le suivant. Aucun historique, aucun identifiant de
--   membre Discord : le pseudo affiché sur Discord et, pour un compte validé, son Gaulois, comme /gaulois le montre déjà.
-- - get_vocaux : ce que lit le site, sans compte. Un relevé de plus de 2 minutes réveille la fonction code-discord par pg_net ;
--   au-delà de 10 minutes, il ne se montre plus et ses pseudos sont effacés à la lecture.
-- - vocaux_prendre, vocaux_noter : la fonction code-discord seule. Un relevé au plus toutes les 2 minutes, 720 par jour : au-delà
--   de 1 000 présentations en 24 heures, Discord réinitialise le jeton du robot. Ne pas descendre sous 2 minutes.
--
-- Ne supprime rien d'existant et ne change aucun solde.

create table if not exists internal.vocaux (
  id boolean primary key default true check (id),
  url text check (url ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/vocaux/tic$'),
  salons jsonb,
  en_ligne integer,
  releve_le timestamptz,
  -- Le dernier relevé commencé (la limite de Discord se compte là), et le dernier réveil demandé par une visite.
  pris_le timestamptz,
  demande_le timestamptz
);
insert into internal.vocaux (id) values (true) on conflict (id) do nothing;
alter table internal.vocaux enable row level security;
revoke all on table internal.vocaux from public, anon, authenticated;

-- { ok: true, prendre } : un relevé est-il à faire maintenant ? Le dire, c'est le réserver : deux appels ensemble n'en font qu'un.
create or replace function public.vocaux_prendre(p_reveil text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_pris boolean;
begin
  if p_reveil ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/vocaux/tic$' then
    update internal.vocaux v set url = p_reveil where v.id and v.url is distinct from p_reveil;
  end if;
  update internal.vocaux v set pris_le = now() where v.id and (v.pris_le is null or v.pris_le <= now() - interval '2 minutes');
  v_pris := found;
  return jsonb_build_object('ok', true, 'prendre', v_pris);
end $$;

-- Garde le relevé : pour chaque membre, son pseudo et, si son compte est validé, son Gaulois et son familier. Son identifiant
-- Discord ne sert qu'à le retrouver. Refus : invalid_request.
create or replace function public.vocaux_noter(p_salons jsonb, p_en_ligne integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_salons jsonb;
begin
  if p_salons is null or jsonb_typeof(p_salons) <> 'array' or jsonb_array_length(p_salons) > 100 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.salon ->> 'id',
    'nom', left(s.salon ->> 'nom', 100),
    'places', coalesce((s.salon ->> 'places')::integer, 0),
    'afk', coalesce((s.salon ->> 'afk')::boolean, false),
    'membres', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'nom', left(m.membre ->> 'nom', 32),
        'direct', coalesce((m.membre ->> 'direct')::boolean, false),
        'tenue', g.tenue,
        'familier', g.familier) order by m.rang), '[]'::jsonb)
      from jsonb_array_elements(s.salon -> 'membres') with ordinality m(membre, rang)
      left join lateral (
        select x.tenue, x.familier
        from public.private_links l
        join public.profiles p on p.user_id = l.user_id and p.status = 'validated'
        cross join lateral internal.gaulois_montre(l.user_id) x
        where l.discord_id = m.membre ->> 'discord'
        limit 1
      ) g on true
    )) order by s.rang), '[]'::jsonb)
  into v_salons
  from jsonb_array_elements(p_salons) with ordinality s(salon, rang);
  update internal.vocaux v set salons = v_salons, en_ligne = p_en_ligne, releve_le = now() where v.id;
  return jsonb_build_object('ok', true);
end $$;

-- { ok: true, releve_le, il_y_a (secondes), en_ligne, salons, bientot }. `salons` null : pas de relevé de moins de 10 minutes.
-- `bientot` : un relevé plus frais vient d'être demandé, la page peut relire dans quelques secondes.
create or replace function public.get_vocaux() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux;
  v_demande boolean := false;
begin
  select * into v from internal.vocaux x where x.id;
  if v.url is not null and (v.pris_le is null or v.pris_le <= now() - interval '2 minutes') then
    update internal.vocaux x set demande_le = now(),
      salons = case when x.releve_le > now() - interval '10 minutes' then x.salons end
    where x.id and (x.demande_le is null or x.demande_le <= now() - interval '20 seconds');
    v_demande := found;
    if v_demande then
      begin
        perform net.http_post(url := v.url, body := '{}'::jsonb, timeout_milliseconds := 20000);
      exception when others then
        v_demande := false;
      end;
    end if;
  end if;
  if v.releve_le is null or v.releve_le <= now() - interval '10 minutes' then
    v.salons := null;
  end if;
  return jsonb_build_object(
    'ok', true,
    'releve_le', case when v.salons is not null then v.releve_le end,
    'il_y_a', case when v.salons is not null then floor(extract(epoch from now() - v.releve_le))::integer end,
    'en_ligne', case when v.salons is not null then v.en_ligne end,
    'salons', v.salons,
    'bientot', v_demande or coalesce(v.demande_le > now() - interval '20 seconds', false));
end $$;

revoke all on function public.vocaux_prendre(text) from public, anon, authenticated;
revoke all on function public.vocaux_noter(jsonb, integer) from public, anon, authenticated;
revoke all on function public.get_vocaux() from public, anon, authenticated;
grant execute on function public.vocaux_prendre(text) to service_role;
grant execute on function public.vocaux_noter(jsonb, integer) to service_role;
grant execute on function public.get_vocaux() to anon, authenticated;
