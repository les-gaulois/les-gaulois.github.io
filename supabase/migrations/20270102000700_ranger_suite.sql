-- /ranger, la suite (2 janvier 2027) : les demandes d'adhésion et le compte rendu des sauvegardes arrivent dans « panel »
-- (maquette « Le Discord rangé », table « Les webhooks du staff »). Le robot déplace leur webhook : il lui faut son numéro et le
-- salon où il écrit. Rien d'autre n'en sort, surtout pas son lien. `partage` : un autre message du robot passe par le même
-- webhook, et le suivrait ; il ne bouge donc pas.
--
-- La fonction code-discord seule, avec la clé de service. Ne change rien.

create or replace function public.ranger_demandes() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select jsonb_build_object('ok', true, 'partage', x.partage, 'webhook', case when not x.partage then u.webhook_id end, 'canal', u.canal_id)
    from internal.discord_usages u
    cross join lateral (select exists (select 1 from internal.discord_usages a where a.webhook_id = u.webhook_id and a.cle <> u.cle) as partage) x
    where u.cle = 'encadrement' and u.webhook_id is not null and u.statut = 200
  ), jsonb_build_object('ok', true, 'partage', false, 'webhook', null, 'canal', null));
$$;

revoke all on function public.ranger_demandes() from public, anon, authenticated;
grant execute on function public.ranger_demandes() to service_role;
