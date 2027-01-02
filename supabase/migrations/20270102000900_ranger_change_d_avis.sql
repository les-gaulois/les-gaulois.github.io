-- /ranger peut revenir sur un salon déjà rangé (demandes du pilote, 2 janvier 2027 : boosters, modérateur et dév sortent des
-- archives, le panel a son propre salon et commandes-staff reprend son nom).
--
-- - ranger_etat : rend en plus, aux seuls admins et au fondateur, comment étaient les salons avant le premier rangement (noms et
--   réglages, comme `ranger_reprendre` le fait déjà). Le plan y lit le premier nom d'un salon et ses accès d'alors.
-- - ranger_noter : d'où vient un webhook, et les droits qu'avait le rôle du robot, gardent leur première valeur. Un second
--   déménagement ne doit pas faire oublier le salon d'origine à « Tout remettre ».
--
-- Deux fonctions remplacées, mêmes droits. Aucune table ne change, aucune donnée ne s'efface.

create or replace function public.ranger_etat(p_discord text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'admin', a.oui,
    'a_remettre', exists (select 1 from internal.rangements r where r.remis_le is null),
    'en_cours', exists (select 1 from internal.rangements r where r.remis_le is null and r.en_cours_depuis > now() - interval '5 minutes'),
    'avant', case when a.oui then (select r.avant from internal.rangements r where r.remis_le is null) end)
  from (select internal.admin_de_discord(p_discord) is not null as oui) a
$$;

create or replace function public.ranger_noter(p_crees jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_crees is null or jsonb_typeof(p_crees) <> 'object' or octet_length(p_crees::text) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.rangements r
  set crees = r.crees || p_crees || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(r.crees) e where e.key like 'webhook:%' or e.key like 'droits:%'), '{}'::jsonb)
  where r.remis_le is null;
  return jsonb_build_object('ok', found);
end $$;

revoke all on function public.ranger_etat(text) from public, anon, authenticated;
revoke all on function public.ranger_noter(jsonb) from public, anon, authenticated;
grant execute on function public.ranger_etat(text) to service_role;
grant execute on function public.ranger_noter(jsonb) to service_role;
