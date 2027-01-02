-- Le Panel Staff du Discord (2 janvier 2027, maquette « Le Discord rangé » validée par le pilote le 1er janvier) : l'équipe
-- gauloise lit, accepte et refuse les demandes d'adhésion depuis Discord (`code-discord/panel.ts`).
--
-- - internal.equipe_de_discord : le compte du site de ce Discord, s'il est validé, non suspendu, officier ou plus.
-- - panel_equipe, panel_demande : qui peut entrer, et une demande à la fois. Seulement ce que l'image montre : ni lien ni
--   empreinte OpenFront, ni mot du joueur. Le reste se lit sur le site.
-- - panel_decider : accepte ou refuse par public.review_membership elle-même, l'appelant posé pour cet appel seul, comme
--   discord_acheter_offre. Ses règles (rang, suspension, 30 actions par minute, un seul compte par joueur), ses effets et son
--   journal sont donc ceux du site, sans une ligne recopiée, et le resteront si elle change.
-- - internal.salons_panel, panel_compter, panel_refaire : ce que le panneau montre, pour ne le redessiner que si un nombre
--   change, et l'heure du dernier changement de nom de la catégorie : Discord n'en accepte que deux par dix minutes.
--
-- La fonction code-discord seule, avec la clé de service. Ne supprime rien et ne change aucun solde.

create or replace function internal.equipe_de_discord(p_discord text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select l.user_id
  from public.private_links l
  join public.profiles p on p.user_id = l.user_id
  where l.discord_id = p_discord and p.status = 'validated' and internal.rank_of(p.role) >= internal.rank_of('officer')
$$;

create or replace function public.panel_equipe(p_discord text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'equipe', internal.equipe_de_discord(p_discord) is not null)
$$;

-- { ok, demande: { id, nom, discord, present, depuis } ou null, rang, total, avant, apres }, de la plus ancienne à la plus
-- récente, comme sur le site. Sans numéro : la première. Une demande qui n'attend plus : celle qui la suit, sinon la première.
-- Refus : forbidden.
create or replace function public.panel_demande(p_discord text, p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_depuis timestamptz;
  v_r jsonb;
begin
  if internal.equipe_de_discord(p_discord) is null then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select r.created_at into v_depuis from public.membership_requests r where r.id = p_id;
  select jsonb_build_object(
      'demande', jsonb_build_object('id', f.id, 'nom', f.nom, 'discord', f.discord_id, 'present', f.in_roster, 'depuis', floor(extract(epoch from f.created_at))),
      'rang', f.rang, 'total', f.total, 'avant', f.avant, 'apres', f.apres)
    into v_r
  from (
    select r.id, r.created_at, r.in_roster, l.discord_id, coalesce(r.roster_username, l.discord_name, p.display_name) as nom,
      row_number() over w as rang, count(*) over () as total, lag(r.id) over w as avant, lead(r.id) over w as apres
    from public.membership_requests r
    join public.profiles p on p.user_id = r.user_id
    left join public.private_links l on l.user_id = r.user_id
    where r.status = 'pending'
    window w as (order by r.created_at, r.id)
  ) f
  order by coalesce((f.created_at, f.id) >= (v_depuis, p_id), false) desc, f.created_at, f.id
  limit 1;
  return jsonb_build_object('ok', true) || coalesce(v_r, jsonb_build_object('demande', null, 'total', 0));
end $$;

-- { ok, nom, raison }. Deux clics ensemble : review_membership verrouille la demande, le second la trouve fermée ; si c'est la
-- même personne qui a déjà décidé la même chose, sa réponse est la même. Refus : invalid_request, et ceux de review_membership.
create or replace function public.panel_decider(p_discord text, p_id bigint, p_accepter boolean, p_raison text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.equipe_de_discord(p_discord);
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_claims text := current_setting('request.jwt.claims', true);
  v_r jsonb;
  v_demande record;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_id is null or p_accepter is null then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  -- auth.uid() lit l'un ou l'autre de ces réglages : les deux, pour cette transaction seulement.
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  v_r := public.review_membership(p_id, p_accepter, p_raison);
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  select r.status, r.decided_by, r.reason, coalesce(r.roster_username, l.discord_name, p.display_name) as nom into v_demande
  from public.membership_requests r
  join public.profiles p on p.user_id = r.user_id
  left join public.private_links l on l.user_id = r.user_id
  where r.id = p_id;
  if (v_r ->> 'ok')::boolean is not true
    and not (v_r ->> 'error' = 'request_closed' and v_demande.decided_by is not distinct from v_uid
      and v_demande.status = case when p_accepter then 'approved' else 'refused' end::public.request_status) then
    return jsonb_build_object('ok', false, 'error', coalesce(v_r ->> 'error', 'unknown'));
  end if;
  return jsonb_build_object('ok', true, 'nom', v_demande.nom, 'raison', v_demande.reason);
end $$;

create table if not exists internal.salons_panel (
  id boolean primary key default true check (id),
  -- Ce que montre le panneau : demandes, tickets, opl. Vide : son dernier envoi a raté.
  affiche text,
  affiche_le timestamptz,
  nom_le timestamptz
);
alter table internal.salons_panel enable row level security;
revoke all on table internal.salons_panel from public, anon, authenticated;
insert into internal.salons_panel (id) values (true) on conflict (id) do nothing;

-- { ok, demandes, panneau, nom } : combien de demandes attendent, et ce que ce passage doit faire. Le dire, c'est le réserver.
-- p_nombre : le nombre que porte la catégorie en ce moment (0 sans nombre, null si le robot ne la voit pas).
create or replace function public.panel_compter(p_tickets integer, p_opl boolean, p_nombre integer default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_demandes integer;
  v_affiche text;
  v_panneau boolean;
begin
  if p_tickets is null or p_tickets < 0 or p_opl is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  select count(*) into v_demandes from public.membership_requests r where r.status = 'pending';
  v_affiche := concat_ws('/', v_demandes, p_tickets, p_opl);
  -- Après un envoi raté, cinq minutes avant de redessiner l'image.
  update internal.salons_panel s set affiche = v_affiche, affiche_le = now()
  where s.id and s.affiche is distinct from v_affiche and (s.affiche is not null or s.affiche_le is null or s.affiche_le <= now() - interval '5 minutes');
  v_panneau := found;
  update internal.salons_panel s set nom_le = now()
  where s.id and p_nombre <> v_demandes + p_tickets and (s.nom_le is null or s.nom_le <= now() - interval '6 minutes');
  return jsonb_build_object('ok', true, 'demandes', v_demandes, 'panneau', v_panneau, 'nom', found);
end $$;

-- Discord n'a pas pris le panneau : il est à refaire.
create or replace function public.panel_refaire() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.salons_panel s set affiche = null where s.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function internal.equipe_de_discord(text) from public, anon, authenticated;
revoke all on function public.panel_equipe(text) from public, anon, authenticated;
revoke all on function public.panel_demande(text, bigint) from public, anon, authenticated;
revoke all on function public.panel_decider(text, bigint, boolean, text) from public, anon, authenticated;
revoke all on function public.panel_compter(integer, boolean, integer) from public, anon, authenticated;
revoke all on function public.panel_refaire() from public, anon, authenticated;
grant execute on function public.panel_equipe(text) to service_role;
grant execute on function public.panel_demande(text, bigint) to service_role;
grant execute on function public.panel_decider(text, bigint, boolean, text) to service_role;
grant execute on function public.panel_compter(integer, boolean, integer) to service_role;
grant execute on function public.panel_refaire() to service_role;
