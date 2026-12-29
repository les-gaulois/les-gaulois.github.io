-- La commande /bilan (29 décembre 2026, demande du pilote : « seuls les admins et fondateur ont accès à cette commande »).
-- Le robot demande ici, avant chaque réponse, si le compte Discord qui la tape est celui d'un admin ou du fondateur du site,
-- validé et pas suspendu. L'identité est celle de private_links.discord_id, posée par la connexion, jamais un texte choisi
-- par le joueur. Rien n'est écrit, rien n'est gardé. Réservée à la clé de service.

create or replace function public.discord_est_admin(p_discord text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'admin', exists (
    select 1
    from public.private_links l
    join public.profiles p on p.user_id = l.user_id
    where l.discord_id = p_discord and p.status = 'validated' and p.role in ('admin', 'founder')
  ))
$$;

revoke all on function public.discord_est_admin(text) from public, anon, authenticated;
grant execute on function public.discord_est_admin(text) to service_role;
