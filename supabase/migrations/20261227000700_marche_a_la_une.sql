-- « À la une » du marché (27 décembre 2026, demande du pilote : « mettre un bouton pour mettre en avant [un] objet contre un
-- certain montant en statères » ; maquette validée le même jour). Sous son annonce, au salon du marché, le vendeur paie pour
-- que son objet reparte en bas du salon pendant 24 heures, sous un bandeau à la couleur de sa rareté ; sur le site, il passe en
-- tête de « En vente ».
--
-- - internal.marche_unes : chaque mise à la une. « payee » : les statères sont pris, l'annonce pas encore repostée ;
--   « posee » : elle est affichée ; « finie » : le message est redevenu normal, ou l'offre s'est fermée ; « rendue » : Discord
--   n'a pas posté, les statères sont revenus au vendeur.
-- - Le prix (internal.marche_une_prix) est détruit : il ne va à personne. Il ne se rend que si l'annonce n'a pas pu partir,
--   jamais pour un objet vendu ou retiré avant la fin.
-- - Une place par vendeur, trois en tout. Une offre vendue, retirée ou finie libère la sienne.
--
-- Ne supprime rien et ne change aucun solde. Les fonctions du robot : la clé de service seule. get_marche_a_la_une : les
-- comptes validés, sans nom ni prix.

create or replace function internal.marche_une_prix() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 100 $$;
create or replace function internal.marche_une_places() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 3 $$;
create or replace function internal.marche_une_duree() returns interval
language sql immutable set search_path = public, pg_temp as $$ select interval '24 hours' $$;

create table if not exists internal.marche_unes (
  id bigint generated always as identity primary key,
  offre_id bigint not null,
  vendeur_id uuid not null references auth.users (id) on delete cascade,
  prix integer not null check (prix > 0),
  etat text not null default 'payee' check (etat in ('payee', 'posee', 'finie', 'rendue')),
  cree_le timestamptz not null default now(),
  fin timestamptz not null,
  -- Le message d'avant, à effacer une fois l'annonce repostée ; null quand c'est fait.
  ancien_salon text check (ancien_salon ~ '^[0-9]{17,20}$'),
  ancien_message text check (ancien_message ~ '^[0-9]{17,20}$'),
  dernier_essai timestamptz,
  check (fin > cree_le)
);
create index if not exists marche_unes_en_cours on internal.marche_unes (fin) where etat in ('payee', 'posee');
create index if not exists marche_unes_anciens on internal.marche_unes (id) where ancien_message is not null;
create index if not exists marche_unes_vendeur on internal.marche_unes (vendeur_id);
alter table internal.marche_unes enable row level security;
revoke all on table internal.marche_unes from public, anon, authenticated;

-- Les mises à la une qui tiennent une place : payées, pas finies, et l'offre encore au marché.
create or replace function internal.marche_unes_actives() returns setof internal.marche_unes
language sql stable security definer set search_path = public, pg_temp as $$
  select u.* from internal.marche_unes u
  where u.etat in ('payee', 'posee') and u.fin > now()
    and exists (select 1 from internal.marche_offres_visibles() o where o.id = u.offre_id)
$$;

-- Le refus d'une mise à la une, ou null si elle peut se payer. Le solde se regarde à part.
create or replace function internal.marche_une_refus(p_uid uuid, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_status public.member_status;
  v_vendeur uuid;
  v_expire timestamptz;
begin
  if p_uid is null then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  select p.status into v_status from public.profiles p where p.user_id = p_uid;
  if v_status = 'suspended' then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if v_status is distinct from 'validated' then return jsonb_build_object('ok', false, 'error', 'not_validated'); end if;
  select o.vendeur_id, m.expire_le into v_vendeur, v_expire
  from internal.marche_offres_visibles() o join internal.marche_offres m on m.id = o.id where o.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'offre_fermee'); end if;
  if v_vendeur <> p_uid then return jsonb_build_object('ok', false, 'error', 'pas_le_vendeur'); end if;
  if exists (select 1 from internal.village_god g where g.user_id = p_uid) then return jsonb_build_object('ok', false, 'error', 'mode_god'); end if;
  if exists (select 1 from internal.marche_unes_actives() u where u.offre_id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'deja_a_la_une');
  end if;
  if exists (select 1 from internal.marche_unes_actives() u where u.vendeur_id = p_uid) then
    return jsonb_build_object('ok', false, 'error', 'une_par_membre');
  end if;
  if (select count(*) from internal.marche_unes_actives()) >= internal.marche_une_places() then
    return jsonb_build_object('ok', false, 'error', 'complet',
      'libre_le', (select extract(epoch from min(u.fin))::bigint from internal.marche_unes_actives() u));
  end if;
  if v_expire < now() + internal.marche_une_duree() then return jsonb_build_object('ok', false, 'error', 'offre_bientot_finie'); end if;
  -- Sans message du robot au salon, il n'y a rien à reposter.
  if not exists (select 1 from internal.marche_messages m where m.sorte = 'offre' and m.annonce_id = p_id and m.efface_le is null) then
    return jsonb_build_object('ok', false, 'error', 'sans_annonce');
  end if;
  return null;
end $$;

-- Ce que la mise à la une coûterait, avant de la confirmer : { ok: true, emplacement, objet, prix }. Rien n'est payé.
create or replace function public.discord_une(p_discord_id text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord_id);
  v_refus jsonb := internal.marche_une_refus(v_uid, p_id);
  v_prix integer := internal.marche_une_prix();
  v_solde bigint;
begin
  if v_refus is not null then return v_refus; end if;
  perform internal.crediter_stateres(v_uid);
  select s.solde into v_solde from internal.stateres_soldes s where s.user_id = v_uid;
  if coalesce(v_solde, 0) < v_prix then
    return jsonb_build_object('ok', false, 'error', 'solde_insuffisant', 'manque', v_prix - coalesce(v_solde, 0));
  end if;
  return (select jsonb_build_object('ok', true, 'emplacement', o.emplacement, 'objet', o.objet, 'prix', v_prix)
    from internal.marche_offres_visibles() o where o.id = p_id);
end $$;

-- Prend les statères et la place. { ok: true, une, emplacement, objet, rarete, prix (de l'objet), salon, message, fin } : le robot
-- reposte l'annonce, puis discord_une_posee ; sinon discord_une_rendre. Un second clic du vendeur ne paie rien : `deja` est vrai, et `etat` dit si
-- l'annonce est « posee », ou « payee » : la réponse s'est perdue, et le robot reprend l'envoi. p_prix : le prix montré ; changé entre-temps, la réponse est « prix_change » et rien n'est pris.
create or replace function public.discord_payer_une(p_discord_id text, p_id bigint, p_prix integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord_id);
  v_prix integer := internal.marche_une_prix();
  v_refus jsonb;
  v_offre record;
  v_msg internal.marche_messages;
  v_une internal.marche_unes;
  v_solde bigint;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  -- Dans l'ordre de l'achat : le verrou du marché, puis celui du compte.
  perform internal.marche_verrou();
  perform internal.village_verrou(v_uid);
  select o.emplacement, o.objet, o.prix into v_offre from internal.marche_offres_visibles() o where o.id = p_id;
  select * into v_msg from internal.marche_messages m where m.sorte = 'offre' and m.annonce_id = p_id;
  select * into v_une from internal.marche_unes_actives() u where u.offre_id = p_id and u.vendeur_id = v_uid order by u.id desc limit 1;
  if found then
    return jsonb_build_object('ok', true, 'deja', true, 'etat', v_une.etat, 'une', v_une.id, 'emplacement', v_offre.emplacement, 'objet', v_offre.objet,
      'rarete', internal.marche_rarete(v_offre.emplacement, v_offre.objet), 'prix', v_offre.prix,
      'salon', v_msg.salon, 'message', v_msg.message, 'fin', extract(epoch from v_une.fin)::bigint);
  end if;
  v_refus := internal.marche_une_refus(v_uid, p_id);
  if v_refus is not null then return v_refus; end if;
  if p_prix is distinct from v_prix then return jsonb_build_object('ok', false, 'error', 'prix_change'); end if;
  perform internal.crediter_stateres(v_uid);
  select s.solde into v_solde from internal.stateres_soldes s where s.user_id = v_uid;
  if coalesce(v_solde, 0) < v_prix then
    return jsonb_build_object('ok', false, 'error', 'solde_insuffisant', 'manque', v_prix - coalesce(v_solde, 0));
  end if;
  -- Une mise à la une passée de la même offre, pas encore remise à la normale : son message part avec celui-ci.
  update internal.marche_unes u set etat = 'finie' where u.offre_id = p_id and u.etat = 'posee';
  insert into internal.marche_unes (offre_id, vendeur_id, prix, fin) values (p_id, v_uid, v_prix, now() + internal.marche_une_duree())
  returning * into v_une;
  perform internal.village_debiter(v_uid, 'marche_une', v_prix, 'une/' || v_une.id);
  return jsonb_build_object('ok', true, 'une', v_une.id, 'emplacement', v_offre.emplacement, 'objet', v_offre.objet,
    'rarete', internal.marche_rarete(v_offre.emplacement, v_offre.objet), 'prix', v_offre.prix,
    'salon', v_msg.salon, 'message', v_msg.message, 'fin', extract(epoch from v_une.fin)::bigint);
end $$;

-- L'annonce est repostée : son nouveau message prend la place de l'ancien, qui reste à effacer. Refus « rendue » si les
-- statères sont déjà revenus au vendeur : le robot retire alors ce qu'il vient de poster. `ouverte` : l'offre l'est encore ;
-- `message` : celui que le serveur garde, un autre si deux envois se sont croisés.
create or replace function public.discord_une_posee(p_une bigint, p_salon text, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_une internal.marche_unes;
begin
  if p_salon is null or p_salon !~ '^[0-9]{17,20}$' or p_message is null or p_message !~ '^[0-9]{17,20}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  perform internal.marche_verrou();
  select * into v_une from internal.marche_unes u where u.id = p_une for update;
  if not found or v_une.etat = 'rendue' then return jsonb_build_object('ok', false, 'error', 'rendue'); end if;
  if v_une.etat = 'payee' then
    update internal.marche_unes u set etat = 'posee', ancien_salon = m.salon, ancien_message = m.message
    from internal.marche_messages m where u.id = p_une and m.sorte = 'offre' and m.annonce_id = u.offre_id;
    -- Vendue pendant l'envoi, l'ancien message est peut-être déjà noté effacé : le nouveau est à effacer à son tour.
    insert into internal.marche_messages (sorte, annonce_id, salon, message) values ('offre', v_une.offre_id, p_salon, p_message)
    on conflict (sorte, annonce_id) do update set salon = excluded.salon, message = excluded.message, efface_le = null, dernier_essai = null, poste_le = now();
    update internal.marche_unes u set etat = 'posee' where u.id = p_une;
  end if;
  return jsonb_build_object('ok', true, 'ouverte', internal.marche_annonce_ouverte('offre', v_une.offre_id),
    'message', (select m.message from internal.marche_messages m where m.sorte = 'offre' and m.annonce_id = v_une.offre_id));
end $$;

-- Discord n'a pas posté : les statères reviennent au vendeur, une seule fois.
create or replace function internal.marche_une_rendre(p_une bigint) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_une internal.marche_unes;
begin
  update internal.marche_unes u set etat = 'rendue' where u.id = p_une and u.etat = 'payee' returning * into v_une;
  if not found then return false; end if;
  insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_une.vendeur_id, 'marche_une_rendue', v_une.prix, 'une/' || v_une.id);
  return true;
end $$;

-- { ok: true, etat } : « rendue », les statères sont revenus ; « posee », l'annonce était déjà notée, et rien ne se rend.
create or replace function public.discord_une_rendre(p_une bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
begin
  perform internal.marche_verrou();
  select u.vendeur_id into v_uid from internal.marche_unes u where u.id = p_une;
  if v_uid is not null then perform internal.village_verrou(v_uid); end if;
  perform internal.marche_une_rendre(p_une);
  return jsonb_build_object('ok', true, 'etat', (select u.etat from internal.marche_unes u where u.id = p_une));
end $$;

-- Le ménage, à chaque passage du robot. Rend une mise payée depuis plus de cinq minutes et jamais postée, note finies celles
-- dont l'offre est fermée, et donne au robot :
-- - `finies` : les annonces à remettre à la normale { une, offre, salon, message, prix, mention } ;
-- - `anciens` : les messages d'avant encore à effacer { une, salon, message } ;
-- - `rendues` : les offres remboursées à l'instant { offre, salon, message } : un envoi sans réponse a pu laisser un message de trop.
create or replace function public.marche_unes_a_ranger() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_une record;
  v_finies jsonb;
  v_anciens jsonb;
  v_rendues jsonb := '[]'::jsonb;
begin
  perform internal.marche_verrou();
  for v_une in select u.id, u.vendeur_id, m.salon, m.message, u.offre_id
    from internal.marche_unes u left join internal.marche_messages m on m.sorte = 'offre' and m.annonce_id = u.offre_id
    where u.etat = 'payee' and u.cree_le < now() - interval '5 minutes' order by u.vendeur_id, u.id loop
    perform internal.village_verrou(v_une.vendeur_id);
    if internal.marche_une_rendre(v_une.id) and v_une.message is not null then
      v_rendues := v_rendues || jsonb_build_object('offre', v_une.offre_id, 'salon', v_une.salon, 'message', v_une.message);
    end if;
  end loop;
  -- L'offre fermée, son message s'efface avec les autres (marche_messages_a_effacer).
  update internal.marche_unes u set etat = 'finie' where u.etat = 'posee' and (not internal.marche_annonce_ouverte('offre', u.offre_id)
    or (u.fin <= now() and not exists (select 1 from internal.marche_messages m where m.sorte = 'offre' and m.annonce_id = u.offre_id and m.efface_le is null)));
  -- Un message que Discord refuse d'effacer ou de changer pendant 30 jours ne se retente plus.
  update internal.marche_unes u set ancien_salon = null, ancien_message = null where u.ancien_message is not null and u.cree_le < now() - interval '30 days';
  delete from internal.marche_unes u where u.etat in ('finie', 'rendue') and u.ancien_message is null and u.fin < now() - interval '30 days';

  with pris as (
    update internal.marche_unes u set dernier_essai = now()
    where ((u.etat = 'posee' and u.fin <= now()) or (u.ancien_message is not null and u.cree_le < now() - interval '1 minute'))
      and (u.dernier_essai is null or u.dernier_essai < now() - interval '1 minute')
    returning u.*
  )
  select
    coalesce(jsonb_agg(jsonb_build_object('une', p.id, 'offre', p.offre_id, 'salon', m.salon, 'message', m.message, 'prix', o.prix,
      'mention', (select l.discord_id from public.private_links l where l.user_id = p.vendeur_id)))
      filter (where p.etat = 'posee' and p.fin <= now() and m.message is not null and m.efface_le is null and o.id is not null), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('une', p.id, 'salon', p.ancien_salon, 'message', p.ancien_message))
      filter (where p.ancien_message is not null), '[]'::jsonb)
  into v_finies, v_anciens
  from pris p
  left join internal.marche_messages m on m.sorte = 'offre' and m.annonce_id = p.offre_id
  left join internal.marche_offres o on o.id = p.offre_id;
  return jsonb_build_object('ok', true, 'finies', v_finies, 'anciens', v_anciens, 'rendues', v_rendues);
end $$;

-- Le robot a fini : « finie », l'annonce est redevenue normale (ou n'est plus dans le salon) ; « ancien », le message d'avant
-- est effacé.
create or replace function public.marche_une_rangee(p_une bigint, p_quoi text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_quoi = 'finie' then
    update internal.marche_unes u set etat = 'finie' where u.id = p_une and u.etat = 'posee' and u.fin <= now();
  elsif p_quoi = 'ancien' then
    update internal.marche_unes u set ancien_salon = null, ancien_message = null where u.id = p_une;
  else
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Celle de 20261226000300, pour un message précis : effacé pendant que l'annonce repartait, l'ancien ne fait plus passer le
-- nouveau pour effacé.
create or replace function public.marche_message_efface(p_sorte text, p_id bigint, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.marche_messages m set efface_le = now()
  where m.sorte = p_sorte and m.annonce_id = p_id and m.message = p_message and m.efface_le is null;
  return jsonb_build_object('ok', true);
end $$;

-- Celle de 20261129006000, avec « marche_une_rendue » : une mise payée avant l'essai du mode GOD se rend pour de vrai ; et
-- « marche_une » : pendant l'essai, rien ne se met à la une.
create or replace function internal.village_god_mouvement() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.nature ~ '^(god|test)_' then return new; end if;
  if not exists (select 1 from internal.village_god d where d.user_id = new.user_id) then return new; end if;
  if new.nature in ('victoire', 'pronostic_gain', 'pronostic_rendu', 'marche_vente', 'loterie_lot', 'don', 'marche_demande_rendue', 'coffre_rendu',
    'prix_baisse_rendu', 'duel_gain', 'duel_rendu', 'duel_saison', 'points_doubles', 'grande_table_rendu', 'grande_table_cave_rendue', 'marche_une_rendue') then
    return new;
  end if;
  if new.nature in ('marche_achat', 'pronostic_mise', 'marche_demande', 'duel_mise', 'grande_table_cave', 'marche_une') then perform internal.fail('mode_god'); end if;
  new.nature := left('test_' || new.nature, 32);
  return new;
end $$;

-- Celle de 20261226000300, avec `une` : la rareté et la fin d'une annonce à la une, pour que son image refaite garde son bandeau.
create or replace function public.marche_message_voir(p_sorte text, p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'ouverte', internal.marche_annonce_ouverte(p_sorte, p_id),
    'poste', exists (select 1 from internal.marche_messages m where m.sorte = p_sorte and m.annonce_id = p_id),
    'une', (
      select jsonb_build_object('rarete', internal.marche_rarete(o.emplacement, o.objet), 'fin', extract(epoch from u.fin)::bigint)
      from internal.marche_unes_actives() u join internal.marche_offres o on o.id = u.offre_id
      where p_sorte = 'offre' and u.offre_id = p_id and u.etat = 'posee'
      order by u.id desc limit 1))
$$;

-- Pour l'écran du marché : ce qui est à la une, sans nom ni prix. { ok: true, objets: [{ emplacement, objet, fin }] }.
create or replace function public.get_marche_a_la_une() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    perform internal.marche_membre();
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  return jsonb_build_object('ok', true, 'objets', (
    select coalesce(jsonb_agg(jsonb_build_object('emplacement', o.emplacement, 'objet', o.objet, 'fin', u.fin) order by u.cree_le desc), '[]'::jsonb)
    from internal.marche_unes_actives() u join internal.marche_offres o on o.id = u.offre_id where u.etat = 'posee'));
end $$;

/* ---------- Droits ---------- */

revoke all on function internal.marche_une_prix() from public, anon, authenticated;
revoke all on function internal.marche_une_places() from public, anon, authenticated;
revoke all on function internal.marche_une_duree() from public, anon, authenticated;
revoke all on function internal.marche_unes_actives() from public, anon, authenticated;
revoke all on function internal.marche_une_refus(uuid, bigint) from public, anon, authenticated;
revoke all on function internal.marche_une_rendre(bigint) from public, anon, authenticated;
revoke all on function public.discord_une(text, bigint) from public, anon, authenticated;
revoke all on function public.discord_payer_une(text, bigint, integer) from public, anon, authenticated;
revoke all on function public.discord_une_posee(bigint, text, text) from public, anon, authenticated;
revoke all on function public.discord_une_rendre(bigint) from public, anon, authenticated;
revoke all on function public.marche_unes_a_ranger() from public, anon, authenticated;
revoke all on function public.marche_une_rangee(bigint, text) from public, anon, authenticated;
revoke all on function internal.village_god_mouvement() from public, anon, authenticated;
revoke all on function public.marche_message_efface(text, bigint, text) from public, anon, authenticated;
revoke all on function public.marche_message_voir(text, bigint) from public, anon, authenticated;
revoke all on function public.get_marche_a_la_une() from public, anon, authenticated;
grant execute on function public.discord_une(text, bigint) to service_role;
grant execute on function public.discord_payer_une(text, bigint, integer) to service_role;
grant execute on function public.discord_une_posee(bigint, text, text) to service_role;
grant execute on function public.discord_une_rendre(bigint) to service_role;
grant execute on function public.marche_unes_a_ranger() to service_role;
grant execute on function public.marche_une_rangee(bigint, text) to service_role;
grant execute on function public.marche_message_efface(text, bigint, text) to service_role;
grant execute on function public.marche_message_voir(text, bigint) to service_role;
grant execute on function public.get_marche_a_la_une() to authenticated;
