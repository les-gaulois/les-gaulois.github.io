-- Acheter au marché depuis Discord (26 décembre 2026, demande du pilote : « uniquement 1 image par item, avec la possibilité
-- de l'acheter directement via un bouton sous l'image, et que l'image disparaisse s'il a été acheté » ; maquette validée le
-- même jour). Le robot « Le Gaulois » poste chaque offre et chaque demande dans son message ; cette migration garde le numéro
-- de ce message pour l'effacer, et laisse acheter un membre reconnu à son identifiant Discord, signé par Discord.
--
-- - internal.marche_messages : le message de chaque offre ou demande annoncée. Aucun nom, aucun prix.
-- - discord_offre, discord_acheter_offre : la confirmation, puis l'achat, par public.acheter_offre elle-même, avec toutes ses
--   règles : aucune n'est recopiée ici.
-- - Dès qu'une offre se ferme (vendue, retirée, finie), un déclencheur réveille la fonction code-discord par pg_net, qui
--   efface le message. Une panne n'arrête jamais une vente : le passage du robot, toutes les 5 minutes, rattrape.
--
-- Ne supprime rien et ne change aucun solde. Toutes les fonctions publiques d'ici : la clé de service seule.

create table if not exists internal.marche_messages (
  sorte text not null check (sorte in ('offre', 'demande')),
  annonce_id bigint not null,
  salon text not null check (salon ~ '^[0-9]{17,20}$'),
  message text not null check (message ~ '^[0-9]{17,20}$'),
  poste_le timestamptz not null default now(),
  efface_le timestamptz,
  dernier_essai timestamptz,
  primary key (sorte, annonce_id)
);
create index if not exists marche_messages_affiches on internal.marche_messages (poste_le) where efface_le is null;
alter table internal.marche_messages enable row level security;
revoke all on table internal.marche_messages from public, anon, authenticated;

-- L'adresse de la fonction code-discord à réveiller, donnée par elle-même et vérifiée, comme celle des concours.
create table if not exists internal.marche_reveil_adresse (
  id boolean primary key default true check (id),
  url text not null check (url ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/marche/tic$')
);
alter table internal.marche_reveil_adresse enable row level security;
revoke all on table internal.marche_reveil_adresse from public, anon, authenticated;

-- L'offre ou la demande est-elle encore au marché, telle que le marché la montre ?
create or replace function internal.marche_annonce_ouverte(p_sorte text, p_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_sorte
    when 'offre' then exists (select 1 from internal.marche_offres_visibles() o where o.id = p_id)
    when 'demande' then exists (select 1 from internal.marche_demandes_visibles() d where d.id = p_id)
    else false end
$$;

-- Les messages encore affichés dont l'offre ou la demande n'est plus au marché, une minute au moins après le dernier essai :
-- des réveils rapprochés ne redemandent pas la même chose. Une panne de Discord ne fait rien oublier : une annonce vit 14
-- jours, son message est réessayé jusqu'au trentième.
create or replace function internal.marche_messages_finis() returns setof internal.marche_messages
language sql stable security definer set search_path = public, pg_temp as $$
  select m.* from internal.marche_messages m
  where m.efface_le is null and m.poste_le > now() - interval '30 days'
    and (m.dernier_essai is null or m.dernier_essai < now() - interval '1 minute')
    and not internal.marche_annonce_ouverte(m.sorte, m.annonce_id)
$$;

-- Une offre ou une demande vient de se fermer : si elle a son message, la fonction code-discord est réveillée. L'argument du
-- déclencheur : « offre » ou « demande ».
create or replace function internal.marche_reveiller() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
begin
  begin
    if exists (select 1 from internal.marche_messages m where m.sorte = tg_argv[0] and m.annonce_id = old.id and m.efface_le is null) then
      select a.url into v_url from internal.marche_reveil_adresse a where a.id;
      if v_url is not null then
        perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 10000);
      end if;
    end if;
  exception when others then
    null;
  end;
  return null;
end $$;

-- Seulement à la fermeture : une offre retirée est supprimée ouverte, les autres changent d'état. Le ménage des offres closes,
-- fait à chaque lecture du marché, ne réveille rien.
drop trigger if exists marche_offres_fermee on internal.marche_offres;
create trigger marche_offres_fermee after update of etat on internal.marche_offres
for each row when (old.etat = 'ouverte' and new.etat <> 'ouverte') execute function internal.marche_reveiller('offre');
drop trigger if exists marche_offres_retiree on internal.marche_offres;
create trigger marche_offres_retiree after delete on internal.marche_offres
for each row when (old.etat = 'ouverte') execute function internal.marche_reveiller('offre');
drop trigger if exists marche_demandes_fermee on internal.marche_demandes;
create trigger marche_demandes_fermee after update of etat on internal.marche_demandes
for each row when (old.etat = 'ouverte' and new.etat <> 'ouverte') execute function internal.marche_reveiller('demande');
drop trigger if exists marche_demandes_retiree on internal.marche_demandes;
create trigger marche_demandes_retiree after delete on internal.marche_demandes
for each row when (old.etat = 'ouverte') execute function internal.marche_reveiller('demande');

/* ---------- Le message d'une annonce ---------- */

-- { ok: true, ouverte, poste } : l'annonce est-elle au marché, et a-t-elle déjà son message ? Sert aussi à la fonction
-- code-discord à reconnaître la clé de service de qui l'appelle : elle seule a le droit de lire ceci.
create or replace function public.marche_message_voir(p_sorte text, p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'ouverte', internal.marche_annonce_ouverte(p_sorte, p_id),
    'poste', exists (select 1 from internal.marche_messages m where m.sorte = p_sorte and m.annonce_id = p_id))
$$;

-- Note le message posté. { ok: true, ouverte } : fermée entre-temps, le robot l'efface aussitôt.
create or replace function public.marche_message_noter(p_sorte text, p_id bigint, p_salon text, p_message text, p_reveil text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_sorte is null or p_sorte not in ('offre', 'demande') or p_id is null
    or p_salon is null or p_salon !~ '^[0-9]{17,20}$' or p_message is null or p_message !~ '^[0-9]{17,20}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  insert into internal.marche_messages (sorte, annonce_id, salon, message) values (p_sorte, p_id, p_salon, p_message)
  on conflict (sorte, annonce_id) do nothing;
  if p_reveil ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/marche/tic$' then
    insert into internal.marche_reveil_adresse (id, url) values (true, p_reveil)
    on conflict (id) do update set url = excluded.url;
  end if;
  return jsonb_build_object('ok', true, 'ouverte', internal.marche_annonce_ouverte(p_sorte, p_id));
end $$;

-- Les messages à effacer, vingt au plus, l'heure de l'essai notée pour chacun. Oublie les messages effacés depuis plus de 30 jours,
-- comme le marché oublie ses offres closes.
create or replace function public.marche_messages_a_effacer() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_messages jsonb;
begin
  delete from internal.marche_messages m where m.efface_le < now() - interval '30 days';
  with finis as (
    select f.sorte, f.annonce_id from internal.marche_messages_finis() f order by f.dernier_essai nulls first, f.poste_le limit 20
  ), pris as (
    update internal.marche_messages m set dernier_essai = now()
    from finis f where m.sorte = f.sorte and m.annonce_id = f.annonce_id
      and (m.dernier_essai is null or m.dernier_essai < now() - interval '1 minute')
    returning m.sorte, m.annonce_id, m.salon, m.message
  )
  select coalesce(jsonb_agg(jsonb_build_object('sorte', p.sorte, 'id', p.annonce_id, 'salon', p.salon, 'message', p.message)), '[]'::jsonb)
  into v_messages from pris p;
  return jsonb_build_object('ok', true, 'messages', v_messages);
end $$;

create or replace function public.marche_message_efface(p_sorte text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.marche_messages m set efface_le = now() where m.sorte = p_sorte and m.annonce_id = p_id and m.efface_le is null;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- L'achat ---------- */

-- Le compte de ce Discord, ou null. L'identifiant vient d'un clic signé par Discord et vérifié par code-discord.
create or replace function internal.compte_du_discord(p_discord_id text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select l.user_id from public.private_links l where p_discord_id ~ '^[0-9]{17,20}$' and l.discord_id = p_discord_id
$$;

-- Ce que l'achat coûterait, avant de le confirmer : { ok: true, emplacement, objet, prix }. Refus : sans_compte,
-- suspended, not_validated, offre_fermee, offre_a_soi, deja_possede, solde_insuffisant (avec `manque`, dit au seul acheteur).
-- Les points rapportés au clan pas encore crédités le sont d'abord, comme sur le site.
create or replace function public.discord_offre(p_discord_id text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord_id);
  v_status public.member_status;
  v_offre record;
  v_solde bigint;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  select p.status into v_status from public.profiles p where p.user_id = v_uid;
  if v_status = 'suspended' then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if v_status is distinct from 'validated' then return jsonb_build_object('ok', false, 'error', 'not_validated'); end if;
  select * into v_offre from internal.marche_offres_visibles() o where o.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'offre_fermee'); end if;
  if v_offre.vendeur_id = v_uid then return jsonb_build_object('ok', false, 'error', 'offre_a_soi'); end if;
  if internal.marche_deja_a_soi(v_uid, v_offre.emplacement, v_offre.objet) then
    return jsonb_build_object('ok', false, 'error', 'deja_possede');
  end if;
  perform internal.crediter_stateres(v_uid);
  select s.solde into v_solde from internal.stateres_soldes s where s.user_id = v_uid;
  if coalesce(v_solde, 0) < v_offre.prix then
    return jsonb_build_object('ok', false, 'error', 'solde_insuffisant', 'manque', v_offre.prix - coalesce(v_solde, 0));
  end if;
  return jsonb_build_object('ok', true, 'emplacement', v_offre.emplacement, 'objet', v_offre.objet, 'prix', v_offre.prix);
end $$;

-- Achète l'offre au nom du compte de ce Discord : public.acheter_offre, l'appelant posé pour cet appel seul. { ok: true,
-- emplacement, objet, prix } ; déjà achetée par lui (un second clic), la même réponse sans rien payer. Refus : sans_compte
-- et ceux d'acheter_offre.
create or replace function public.discord_acheter_offre(p_discord_id text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := internal.compte_du_discord(p_discord_id);
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_claims text := current_setting('request.jwt.claims', true);
  v_r jsonb;
  v_offre internal.marche_offres;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'sans_compte'); end if;
  select * into v_offre from internal.marche_offres m where m.id = p_id;
  if not (v_offre.etat is not distinct from 'vendue' and v_offre.acheteur_id is not distinct from v_uid) then
    -- auth.uid() lit l'un ou l'autre de ces réglages : les deux, pour cette transaction seulement.
    perform set_config('request.jwt.claim.sub', v_uid::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
    v_r := public.acheter_offre(p_id);
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    select * into v_offre from internal.marche_offres m where m.id = p_id;
    -- Deux clics en même temps : le second a attendu, et trouve l'offre déjà vendue à lui-même. C'est un achat réussi.
    if (v_r ->> 'ok')::boolean is not true and not (v_offre.etat is not distinct from 'vendue' and v_offre.acheteur_id is not distinct from v_uid) then
      return jsonb_build_object('ok', false, 'error', coalesce(v_r ->> 'error', 'unknown'));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'emplacement', v_offre.emplacement, 'objet', v_offre.objet, 'prix', v_offre.prix);
end $$;

/* ---------- Droits ---------- */

revoke all on function internal.marche_annonce_ouverte(text, bigint) from public, anon, authenticated;
revoke all on function internal.marche_messages_finis() from public, anon, authenticated;
revoke all on function internal.marche_reveiller() from public, anon, authenticated;
revoke all on function internal.compte_du_discord(text) from public, anon, authenticated;
revoke all on function public.marche_message_voir(text, bigint) from public, anon, authenticated;
revoke all on function public.marche_message_noter(text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.marche_messages_a_effacer() from public, anon, authenticated;
revoke all on function public.marche_message_efface(text, bigint) from public, anon, authenticated;
revoke all on function public.discord_offre(text, bigint) from public, anon, authenticated;
revoke all on function public.discord_acheter_offre(text, bigint) from public, anon, authenticated;
grant execute on function public.marche_message_voir(text, bigint) to service_role;
grant execute on function public.marche_message_noter(text, bigint, text, text, text) to service_role;
grant execute on function public.marche_messages_a_effacer() to service_role;
grant execute on function public.marche_message_efface(text, bigint) to service_role;
grant execute on function public.discord_offre(text, bigint) to service_role;
grant execute on function public.discord_acheter_offre(text, bigint) to service_role;
