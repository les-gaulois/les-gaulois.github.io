-- La nouvelle Direction (29 décembre 2026, maquette validée par le pilote).
--
-- 1. « Réunis-les » : un même message part sur Discord, sur l'accueil du site, ou aux deux. Les annonces de l'accueil gagnent
--    une image de l'inventaire, un lien avec le message Discord parti avec elles, et un retrait qui les garde pour mémoire.
-- 2. « J'aimerais que le bot reconnaisse tous les salons […] et arrêter de devoir le mettre manuellement » : la fonction
--    code-discord relit les salons du serveur (nom exact, émojis compris) et ouvre elle-même le webhook du salon choisi.
--    Personne ne colle plus de lien. Les vocaux des appels suivent aussi ce relevé.
-- 3. Un message déjà envoyé se corrige : pg_net ne sait pas envoyer de PATCH, la fonction code-discord le fait.
-- 4. Un message peut porter un bouton vers un vocal.
--
-- La fonction code-discord ne reçoit que ce qu'elle doit faire (direction_prendre) et rend le résultat (direction_noter), par la
-- clé de service. La page ne voit jamais un lien de webhook. Le serveur vérifie chaque droit : l'accueil dès officier, Discord
-- dès admin. Rien n'est supprimé ; rejouée, la migration ne change rien.

/* ---------- Les tables ---------- */

alter table public.site_announcements add column if not exists image text
  check (image ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif|webp)$');
alter table public.site_announcements add column if not exists message_id bigint references internal.discord_messages (id) on delete set null;
alter table public.site_announcements add column if not exists retiree_le timestamptz;

-- Un salon choisi dans la liste du robot : `canal:<numéro>`, en plus des anciens réglages.
alter table internal.discord_messages drop constraint if exists discord_messages_salon_check;
alter table internal.discord_messages add constraint discord_messages_salon_check check (salon ~ '^(robot:[a-z]{1,20}|appels|message:[0-9]{1,18}|canal:[0-9]{17,20})$');
alter table internal.discord_messages drop constraint if exists discord_messages_salon_name_check;
alter table internal.discord_messages add constraint discord_messages_salon_name_check check (char_length(salon_name) <= 100);
-- `attend` : le message part dès que le robot a ouvert le salon. `correction` : la nouvelle version, tant que Discord ne l'a pas prise.
alter table internal.discord_messages add column if not exists attend boolean not null default false;
alter table internal.discord_messages add column if not exists correction jsonb;
alter table internal.discord_messages add column if not exists correction_le timestamptz;
alter table internal.discord_messages add column if not exists correction_prise timestamptz;
alter table internal.discord_messages add column if not exists correction_status integer;
alter table internal.discord_messages add column if not exists correction_erreur text;

-- Le dernier relevé des salons du serveur, une seule ligne : les salons écrits, les vocaux et les rôles qu'on peut mentionner.
create table if not exists internal.discord_serveur (
  id boolean primary key default true check (id),
  serveur text check (serveur ~ '^[0-9]{17,20}$'),
  canaux jsonb not null default '[]',
  vocaux jsonb not null default '[]',
  roles jsonb not null default '[]',
  releve_le timestamptz,
  pris_le timestamptz,
  demande_le timestamptz
);
insert into internal.discord_serveur (id) values (true) on conflict (id) do nothing;

-- Le webhook du robot dans chaque salon où il a déjà posté. Il ne sort que vers la fonction code-discord.
create table if not exists internal.discord_liens (
  canal_id text primary key check (canal_id ~ '^[0-9]{17,20}$'),
  webhook_url text not null check (webhook_url ~ '^https://discord\.com/api/webhooks/[0-9]{17,20}/[A-Za-z0-9_-]{20,100}$'),
  cree_le timestamptz not null default now()
);

-- Dans quel salon mène le webhook de chaque réglage, d'après Discord. `statut` 404 : le salon ou son webhook a disparu.
create table if not exists internal.discord_usages (
  cle text primary key check (cle ~ '^[a-z]{1,20}$'),
  webhook_id text not null,
  canal_id text,
  statut integer not null,
  lu_le timestamptz not null default now()
);

-- Un réglage qui attend que le robot ouvre le salon. `erreur` : ce qui l'en a empêché.
create table if not exists internal.discord_branchements (
  cle text primary key check (cle ~ '^[a-z]{1,20}$'),
  canal_id text not null,
  role_id text,
  acteur uuid references public.profiles (user_id) on delete cascade,
  demande_le timestamptz not null default now(),
  erreur text
);

alter table internal.discord_serveur enable row level security;
alter table internal.discord_liens enable row level security;
alter table internal.discord_usages enable row level security;
alter table internal.discord_branchements enable row level security;
revoke all on internal.discord_serveur, internal.discord_liens, internal.discord_usages, internal.discord_branchements from public, anon, authenticated;

/* ---------- Les outils ---------- */

-- Réveille la fonction code-discord, à l'adresse que « Qui est en vocal » a déjà apprise. Faux : pas d'adresse, ou pas d'envoi.
create or replace function internal.direction_reveiller() returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare
  v_url text;
begin
  select replace(v.url, '/vocaux/tic', '/direction/tic') into v_url from internal.vocaux v where v.id;
  if v_url is null then return false; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 20000);
  return true;
exception when others then
  return false;
end $$;

-- Un salon écrit du dernier relevé où le robot peut poster, ou null.
create or replace function internal.discord_canal(p_canal text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select c.canal from internal.discord_serveur s cross join lateral jsonb_array_elements(s.canaux) c (canal)
  where s.id and c.canal ->> 'id' = p_canal
    and (coalesce((c.canal ->> 'ouvre')::boolean, false) or exists (select 1 from internal.discord_liens l where l.canal_id = p_canal))
  limit 1
$$;

create or replace function internal.discord_message_hook(p_salon text) returns text
language sql stable set search_path = public, pg_temp as $$
  select case
    when p_salon ~ '^robot:[a-z]{1,20}$' then (select s.webhook_url from internal.discord_salons s where s.salon = substr(p_salon, 7))
    when p_salon = 'appels' then (select c.webhook_url from internal.discord_calls c where c.id)
    when p_salon ~ '^message:[0-9]{1,18}$' then (select m.webhook_url from internal.discord_message_salons m where m.id = substr(p_salon, 9)::bigint)
    when p_salon ~ '^canal:[0-9]{17,20}$' then (select l.webhook_url from internal.discord_liens l where l.canal_id = substr(p_salon, 7))
  end
$$;

-- Le message vérifié, plus son bouton vers un vocal. `vocal` : 'auto' (le plus rempli où il reste une place, sinon le premier)
-- ou le numéro d'un vocal du relevé. Le vocal est choisi maintenant : le bouton ne change plus ensuite.
create or replace function internal.direction_message_clean(p_message jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_out jsonb := internal.discord_message_clean(p_message - 'vocal');
  v_choix text;
  v_vocal jsonb;
begin
  if coalesce(jsonb_typeof(p_message -> 'vocal'), 'null') not in ('string', 'null') then perform internal.fail('invalid_message'); end if;
  v_choix := nullif(p_message ->> 'vocal', '');
  if v_choix is null then return v_out; end if;
  select x.vocal into v_vocal
  from internal.discord_serveur s
  cross join lateral jsonb_array_elements(s.vocaux) with ordinality x (vocal, rang)
  left join lateral (
    select jsonb_array_length(r.salon -> 'membres') as gens
    from internal.vocaux v cross join lateral jsonb_array_elements(v.salons) r (salon)
    where v.id and v.releve_le > now() - interval '10 minutes' and jsonb_typeof(v.salons) = 'array' and r.salon ->> 'id' = x.vocal ->> 'id'
    limit 1
  ) g on true
  where s.id and (x.vocal ->> 'id' = v_choix
    or (v_choix = 'auto' and (coalesce((x.vocal ->> 'places')::integer, 0) = 0 or coalesce(g.gens, 0) < (x.vocal ->> 'places')::integer)))
  order by coalesce(g.gens, 0) desc, x.rang
  limit 1;
  if v_vocal is null then perform internal.fail('invalid_vocal'); end if;
  return v_out || jsonb_build_object('vocal', jsonb_build_object('choix', v_choix, 'id', v_vocal ->> 'id', 'nom', v_vocal ->> 'nom'));
end $$;

-- Ce qui part chez Discord, avec le bouton. Un bouton-lien ne demande rien à notre serveur : Discord ouvre le vocal.
create or replace function internal.direction_message_payload(p_clean jsonb) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select internal.discord_message_payload(p_clean) || case when p_clean ? 'vocal' then jsonb_build_object('components',
    coalesce(internal.discord_message_payload(p_clean) -> 'components', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('type', 1, 'components', jsonb_build_array(jsonb_build_object(
      'type', 2, 'style', 5, 'label', 'Rejoindre ' || left(p_clean #>> '{vocal,nom}', 60),
      'url', 'https://discord.com/channels/' || (select s.serveur from internal.discord_serveur s where s.id) || '/' || (p_clean #>> '{vocal,id}')
    ))))) else '{}'::jsonb end
$$;

-- Poste un message déjà rangé, par le webhook de son salon.
create or replace function internal.direction_message_partir(p_id bigint) returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  v_row internal.discord_messages;
  v_url text;
  v_request bigint;
  v_error text;
begin
  select * into v_row from internal.discord_messages where id = p_id for update;
  v_url := internal.discord_message_hook(v_row.salon);
  if v_url is null then return; end if;
  begin
    v_request := net.http_post(
      url := v_url || case when v_row.message ? 'gallery' or v_row.message ? 'vocal' then '?wait=true&with_components=true' else '?wait=true' end,
      body := internal.direction_message_payload(v_row.message),
      timeout_milliseconds := 8000
    );
  exception when others then
    v_error := left(replace(sqlerrm, split_part(v_url, '/', 7), '…'), 300);
  end;
  update internal.discord_messages set attend = false, webhook_id = split_part(v_url, '/', 6), request_id = v_request, send_error = v_error where id = p_id;
end $$;

-- Range un message pour un salon et l'envoie, tout de suite si le robot a déjà ouvert le salon, sinon dès qu'il l'a fait.
create or replace function internal.direction_message_envoyer(p_actor uuid, p_canal text, p_message jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_canal jsonb := internal.discord_canal(p_canal);
  v_clean jsonb;
  v_ouvert boolean;
  v_id bigint;
begin
  if v_canal is null then perform internal.fail('invalid_salon'); end if;
  v_clean := internal.direction_message_clean(p_message);
  perform pg_advisory_xact_lock(hashtext('gal_discord_message'), hashtext(p_actor::text));
  if exists (select 1 from internal.discord_messages where sent_by = p_actor and sent_at > now() - interval '5 seconds') then
    perform internal.fail('message_too_soon');
  end if;
  v_ouvert := exists (select 1 from internal.discord_liens where canal_id = p_canal);
  insert into internal.discord_messages (salon, salon_name, sent_by, message, attend)
  values ('canal:' || p_canal, left(v_canal ->> 'nom', 100), p_actor, v_clean, not v_ouvert) returning id into v_id;
  if v_ouvert then
    perform internal.direction_message_partir(v_id);
  elsif not internal.direction_reveiller() then
    perform internal.fail('robot_absent');
  end if;
  perform internal.log_admin(p_actor, 'discord_message_sent', null, jsonb_build_object('salon', 'canal', 'name', v_canal ->> 'nom'));
  return v_id;
end $$;

-- Écrit une annonce de l'accueil : { titre, texte, lien, image }. Les règles d'avant, plus l'image, prise dans l'inventaire.
create or replace function internal.direction_annonce(p_actor uuid, p_id bigint, p_annonce jsonb, p_message bigint) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_titre text := btrim(coalesce(p_annonce ->> 'titre', ''));
  v_texte text := btrim(coalesce(p_annonce ->> 'texte', ''));
  v_lien text := internal.check_news_url(p_annonce ->> 'lien');
  v_image text := nullif(p_annonce ->> 'image', '');
  v_id bigint := p_id;
begin
  if char_length(v_titre) not between 1 and 120 then perform internal.fail('invalid_title'); end if;
  if char_length(v_texte) not between 1 and 2000 then perform internal.fail('invalid_body'); end if;
  if v_image is not null and not exists (select 1 from internal.discord_images i where i.path = v_image) then perform internal.fail('saved_image_not_found'); end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('gal_direction_annonce'), hashtext(p_actor::text));
    if exists (select 1 from public.site_announcements where author_id = p_actor and title = v_titre and created_at > now() - interval '10 seconds') then
      perform internal.fail('message_too_soon');
    end if;
    insert into public.site_announcements (title, body, url, image, author_id, message_id) values (v_titre, v_texte, v_lien, v_image, p_actor, p_message) returning id into v_id;
  else
    update public.site_announcements
      set title = v_titre, body = v_texte, url = v_lien, image = v_image, message_id = coalesce(p_message, message_id), retiree_le = null, updated_at = now()
      where id = v_id;
  end if;
  perform internal.log_admin(p_actor, 'announcement_saved', null, jsonb_build_object('id', v_id, 'title', v_titre));
  return v_id;
end $$;

create or replace function internal.direction_annonce_retirer(p_actor uuid, p_row public.site_announcements) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  if p_row.id is null or p_row.retiree_le is not null then return; end if;
  update public.site_announcements set retiree_le = now() where id = p_row.id;
  perform internal.log_admin(p_actor, 'announcement_deleted', null, jsonb_build_object('id', p_row.id, 'title', p_row.title));
end $$;

-- Un message est-il dans son salon : accepté par Discord et pas retiré ?
create or replace function internal.discord_message_pose(p internal.discord_messages) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p.discord_id is not null and not coalesce(p.remove_status between 200 and 299, false)
$$;

/* ---------- Les messages, depuis la Direction ---------- */

-- { ok, id } : `cle` du message. p_message null : pas sur Discord. p_annonce null : pas sur l'accueil.
create or replace function public.publier_message(p_canal text, p_message jsonb, p_annonce jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_message bigint;
  v_annonce bigint;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    if p_message is null and p_annonce is null then perform internal.fail('message_empty'); end if;
    v_actor := internal.require_rank(case when p_message is null then 2 else 3 end);
    if p_message is not null then v_message := internal.direction_message_envoyer(v_actor, p_canal, p_message); end if;
    if p_annonce is not null then v_annonce := internal.direction_annonce(v_actor, null, p_annonce, v_message); end if;
    return jsonb_build_object('ok', true, 'cle', case when v_message is null then 'a' || v_annonce else 'd' || v_message end);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Le message voulu, là où on le veut. `p_cle` : « d12 » (parti sur Discord) ou « a5 » (l'accueil seul). Ce qu'on ne demande plus
-- se retire ; ce qu'on ajoute part. Un officier ne touche qu'à ses annonces, et jamais à ce qui est sur Discord.
create or replace function public.corriger_message(p_cle text, p_canal text, p_message jsonb, p_annonce jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_d internal.discord_messages;
  v_a public.site_announcements;
  v_pose boolean := false;
  v_clean jsonb;
  v_rep jsonb;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(2);
    if p_cle is null or p_cle !~ '^[da][0-9]{1,18}$' then perform internal.fail('message_not_found'); end if;
    if p_message is null and p_annonce is null then perform internal.fail('message_empty'); end if;
    if left(p_cle, 1) = 'd' then
      perform internal.discord_message_note(substr(p_cle, 2)::bigint);
      select * into v_d from internal.discord_messages where id = substr(p_cle, 2)::bigint for update;
      if not found then perform internal.fail('message_not_found'); end if;
      select * into v_a from public.site_announcements where message_id = v_d.id order by id desc limit 1 for update;
      v_pose := internal.discord_message_pose(v_d);
    else
      select * into v_a from public.site_announcements where id = substr(p_cle, 2)::bigint for update;
      if not found then perform internal.fail('message_not_found'); end if;
    end if;
    -- Le robot ouvre encore le salon : on annule, sinon il partirait après coup. En route vers Discord : on attend sa réponse.
    if v_d.attend then
      v_actor := internal.require_rank(3);
      update internal.discord_messages set attend = false, send_error = 'annule' where id = v_d.id;
    elsif v_d.request_id is not null and v_d.status is null and not coalesce(v_d.timed_out, false) and v_d.sent_at > now() - interval '1 minute' then
      perform internal.fail('message_busy');
    end if;
    if v_pose or p_message is not null then v_actor := internal.require_rank(3); end if;
    perform internal.require_news_author(coalesce(v_a.author_id, v_d.sent_by), v_actor);

    if p_message is not null and v_pose then
      if internal.discord_message_hook(v_d.salon) is null then perform internal.fail('discord_not_set'); end if;
      if split_part(internal.discord_message_hook(v_d.salon), '/', 6) is distinct from v_d.webhook_id then perform internal.fail('message_other_webhook'); end if;
      if v_d.correction is not null and v_d.correction_le > now() - interval '15 seconds' then perform internal.fail('message_busy'); end if;
      v_clean := internal.direction_message_clean(p_message);
      -- Discord ne laisse pas un message changer de sorte : des images en grand le restent, une carte aussi.
      if (v_clean ? 'gallery') is distinct from (v_d.message ? 'gallery') then perform internal.fail('message_autre_forme'); end if;
      update internal.discord_messages
        set correction = v_clean, correction_le = now(), correction_prise = null, correction_status = null, correction_erreur = null
        where id = v_d.id;
      if not internal.direction_reveiller() then perform internal.fail('robot_absent'); end if;
      perform internal.log_admin(v_actor, 'discord_message_edited', null, jsonb_build_object('name', coalesce(v_d.salon_name, v_d.salon)));
    elsif p_message is not null then
      v_d.id := internal.direction_message_envoyer(v_actor, p_canal, p_message);
    elsif v_pose then
      v_rep := public.remove_discord_message(v_d.id);
      if not coalesce((v_rep ->> 'ok')::boolean, false) then perform internal.fail(coalesce(v_rep ->> 'error', 'remove_failed')); end if;
    end if;

    if p_annonce is not null then
      v_a.id := internal.direction_annonce(v_actor, v_a.id, p_annonce, v_d.id);
    else
      perform internal.direction_annonce_retirer(v_actor, v_a);
      if v_a.id is not null and v_d.id is not null then update public.site_announcements set message_id = v_d.id where id = v_a.id; end if;
    end if;
    return jsonb_build_object('ok', true, 'cle', case when v_d.id is null then 'a' || v_a.id else 'd' || v_d.id end);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Retire un message de partout. Il reste dans la liste, pour mémoire.
create or replace function public.retirer_message(p_cle text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_d internal.discord_messages;
  v_a public.site_announcements;
  v_rep jsonb;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(2);
    if p_cle is null or p_cle !~ '^[da][0-9]{1,18}$' then perform internal.fail('message_not_found'); end if;
    if left(p_cle, 1) = 'd' then
      perform internal.discord_message_note(substr(p_cle, 2)::bigint);
      select * into v_d from internal.discord_messages where id = substr(p_cle, 2)::bigint for update;
      if not found then perform internal.fail('message_not_found'); end if;
      select * into v_a from public.site_announcements where message_id = v_d.id order by id desc limit 1 for update;
    else
      select * into v_a from public.site_announcements where id = substr(p_cle, 2)::bigint for update;
      if not found then perform internal.fail('message_not_found'); end if;
    end if;
    -- Le robot ouvre encore le salon : on annule, sinon il partirait après coup. En route vers Discord : on attend sa réponse.
    if v_d.attend then
      v_actor := internal.require_rank(3);
      update internal.discord_messages set attend = false, send_error = 'annule' where id = v_d.id;
    elsif v_d.request_id is not null and v_d.status is null and not coalesce(v_d.timed_out, false) and v_d.sent_at > now() - interval '1 minute' then
      perform internal.fail('message_busy');
    end if;
    if v_d.id is not null and internal.discord_message_pose(v_d) then
      v_actor := internal.require_rank(3);
      v_rep := public.remove_discord_message(v_d.id);
      if not coalesce((v_rep ->> 'ok')::boolean, false) then perform internal.fail(coalesce(v_rep ->> 'error', 'remove_failed')); end if;
    end if;
    perform internal.require_news_author(coalesce(v_a.author_id, v_d.sent_by), v_actor);
    perform internal.direction_annonce_retirer(v_actor, v_a);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Les 200 derniers messages, sur Discord ou sur l'accueil. Un officier voit ce qui touche à l'accueil et ce qu'il a écrit.
create or replace function public.get_direction_messages() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_rang integer;
  v_id bigint;
  v_detail text;
begin
  begin
    v_actor := internal.require_rank(2);
    v_rang := internal.current_rank();
    for v_id in
      select d.id from internal.discord_messages d
      where (d.request_id is not null and d.status is null and d.sent_at > now() - interval '7 hours')
         or (d.remove_request is not null and d.remove_status is null and d.removed_at > now() - interval '7 hours')
      order by d.id desc limit 50
    loop
      perform internal.discord_message_note(v_id);
    end loop;
    return jsonb_build_object('ok', true, 'now', now(), 'messages', (
      select coalesce(jsonb_agg(t.ligne order by t.le desc), '[]') from (
        select x.le, jsonb_build_object(
          'cle', x.cle, 'le', x.le,
          'par', (select p.display_name from public.profiles p where p.user_id = x.auteur),
          'tenue', (select g.tenue from internal.gaulois_montre(x.auteur) g),
          'a_moi', x.auteur is not distinct from v_actor,
          'discord', x.discord, 'annonce', x.annonce
        ) as ligne
        from (
          select 'd' || d.id as cle, d.sent_at as le, d.sent_by as auteur,
            jsonb_build_object(
              'salon', d.salon, 'nom', d.salon_name, 'message', coalesce(d.correction, d.message),
              'attend', d.attend, 'envoye', d.request_id is not null, 'erreur_envoi', d.send_error,
              'status', d.status, 'timed_out', d.timed_out, 'erreur', d.discord_error,
              'pose', internal.discord_message_pose(d),
              'retirable', internal.discord_message_pose(d) and split_part(coalesce(internal.discord_message_hook(d.salon), ''), '/', 6) = d.webhook_id,
              'retire_le', d.removed_at, 'retire_status', d.remove_status,
              'corrige', d.correction is not null, 'corrige_le', d.correction_le, 'corrige_status', d.correction_status, 'corrige_erreur', d.correction_erreur
            ) as discord,
            (select jsonb_build_object('id', a.id, 'titre', a.title, 'texte', a.body, 'lien', a.url, 'image', a.image, 'visible', a.retiree_le is null)
              from public.site_announcements a where a.message_id = d.id order by a.id desc limit 1) as annonce
          from internal.discord_messages d
          union all
          select 'a' || a.id, a.created_at, a.author_id, null,
            jsonb_build_object('id', a.id, 'titre', a.title, 'texte', a.body, 'lien', a.url, 'image', a.image, 'visible', a.retiree_le is null)
          from public.site_announcements a where a.message_id is null
        ) x
        where v_rang >= 3 or x.annonce is not null or x.auteur = v_actor
        order by x.le desc limit 200
      ) t
    ));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les salons, depuis la Direction ---------- */

-- Ce que le robot voit de Discord : salons écrits, vocaux, rôles ; et où mène chaque réglage. Un relevé de plus de deux minutes
-- en demande un autre ; `bientot` : relire dans quelques secondes.
create or replace function public.get_direction_salons() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.discord_serveur;
  v_bientot boolean := false;
  v_detail text;
begin
  begin
    perform internal.require_rank(3);
    select * into v from internal.discord_serveur s where s.id;
    if v.releve_le is null or v.releve_le <= now() - interval '2 minutes' then
      update internal.discord_serveur s set demande_le = now() where s.id and (s.demande_le is null or s.demande_le <= now() - interval '20 seconds');
      v_bientot := case when found then internal.direction_reveiller() else true end;
    end if;
    return jsonb_build_object('ok', true, 'now', now(), 'releve_le', v.releve_le, 'bientot', v_bientot,
      'canaux', (select coalesce(jsonb_agg(c.canal || jsonb_build_object('ouvre', internal.discord_canal(c.canal ->> 'id') is not null) order by c.rang), '[]')
        from jsonb_array_elements(v.canaux) with ordinality c (canal, rang)),
      'vocaux', v.vocaux, 'roles', v.roles,
      'usages', (select coalesce(jsonb_object_agg(u.cle, jsonb_build_object('canal', u.canal_id, 'statut', u.statut)), '{}')
        from internal.discord_usages u
        left join internal.discord_salons s on s.salon = u.cle
        left join internal.discord_calls c on c.id and u.cle = 'appels'
        where u.webhook_id = split_part(coalesce(s.webhook_url, c.webhook_url), '/', 6)),
      'branchements', (select coalesce(jsonb_object_agg(b.cle, jsonb_build_object('canal', b.canal_id, 'erreur', b.erreur,
          'attend', b.erreur is null and b.demande_le > now() - interval '10 minutes')), '{}') from internal.discord_branchements b)
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Pose le webhook d'un salon sur un réglage et envoie l'essai.
create or replace function internal.discord_brancher(p_cle text, p_canal text, p_role text, p_actor uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  v_url text;
begin
  select l.webhook_url into v_url from internal.discord_liens l where l.canal_id = p_canal;
  if p_cle = 'appels' then
    insert into internal.discord_calls (id, webhook_url, role_id, updated_by, updated_at) values (true, v_url, p_role, p_actor, now())
    on conflict (id) do update set webhook_url = excluded.webhook_url, role_id = excluded.role_id, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
      last_kind = null, last_at = null, last_request = null, last_error = null;
    perform internal.log_admin(p_actor, 'discord_calls_saved', null, jsonb_build_object('mention', p_role is not null));
    perform internal.discord_post_test();
  else
    insert into internal.discord_salons (salon, webhook_url, updated_by, updated_at) values (p_cle, v_url, p_actor, now())
    on conflict (salon) do update set webhook_url = excluded.webhook_url, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
      last_at = null, last_request = null, last_error = null;
    delete from internal.discord_salon_checks where salon = p_cle;
    perform internal.log_admin(p_actor, 'discord_salon_saved', null, jsonb_build_object('salon', p_cle));
    perform internal.discord_salon_test(p_cle);
  end if;
  insert into internal.discord_usages (cle, webhook_id, canal_id, statut, lu_le) values (p_cle, split_part(v_url, '/', 6), p_canal, 200, now())
  on conflict (cle) do update set webhook_id = excluded.webhook_id, canal_id = excluded.canal_id, statut = 200, lu_le = now();
  delete from internal.discord_branchements where cle = p_cle;
end $$;

-- Choisit le salon d'un réglage du robot (ou des appels, avec le rôle à mentionner). `attend` : le robot ouvre d'abord le salon.
create or replace function public.choisir_salon(p_cle text, p_canal text, p_role text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_role text := nullif(btrim(coalesce(p_role, '')), '');
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(3);
    if p_cle is null or p_cle not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi', 'appels') then perform internal.fail('invalid_salon'); end if;
    if internal.discord_canal(p_canal) is null then perform internal.fail('invalid_salon'); end if;
    if v_role is not null and (p_cle <> 'appels' or internal.discord_role_of(v_role) is null) then perform internal.fail('invalid_role'); end if;
    if exists (select 1 from internal.discord_liens where canal_id = p_canal) then
      perform internal.discord_brancher(p_cle, p_canal, v_role, v_actor);
      return jsonb_build_object('ok', true, 'attend', false);
    end if;
    insert into internal.discord_branchements (cle, canal_id, role_id, acteur, demande_le, erreur) values (p_cle, p_canal, v_role, v_actor, now(), null)
    on conflict (cle) do update set canal_id = excluded.canal_id, role_id = excluded.role_id, acteur = excluded.acteur, demande_le = now(), erreur = null;
    if not internal.direction_reveiller() then perform internal.fail('robot_absent'); end if;
    return jsonb_build_object('ok', true, 'attend', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- La fonction code-discord ---------- */

-- Ce qu'il y a à faire : relire les salons (une fois par minute au plus), dire où mènent les webhooks déjà réglés, ouvrir des
-- salons, corriger des messages. Une demande de plus de dix minutes ne part plus : elle surprendrait.
create or replace function public.direction_prendre() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_relever boolean;
  v_corriger jsonb;
begin
  update internal.discord_serveur s set pris_le = now() where s.id and (s.pris_le is null or s.pris_le <= now() - interval '1 minute');
  v_relever := found;
  with prises as (
    update internal.discord_messages d set correction_prise = now()
    where d.correction is not null and d.correction_status is null and d.correction_le > now() - interval '10 minutes'
      and (d.correction_prise is null or d.correction_prise <= now() - interval '1 minute')
    returning d.id, d.salon, d.discord_id, d.correction
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'url', internal.discord_message_hook(p.salon) || '/messages/' || p.discord_id,
    'corps', internal.direction_message_payload(p.correction) - 'username' - 'avatar_url' - 'thread_name')), '[]') into v_corriger
  from prises p where internal.discord_message_hook(p.salon) is not null;
  return jsonb_build_object('ok', true, 'relever', v_relever,
    'liens', case when v_relever then (select coalesce(jsonb_agg(jsonb_build_object('cle', x.cle, 'url', x.url)), '[]') from (
      select s.salon as cle, s.webhook_url as url from internal.discord_salons s
      union all select 'appels', c.webhook_url from internal.discord_calls c where c.id) x) else '[]'::jsonb end,
    'ouvrir', (select coalesce(jsonb_agg(distinct x.canal), '[]') from (
      select b.canal_id as canal from internal.discord_branchements b where b.erreur is null and b.demande_le > now() - interval '10 minutes'
      union all select substr(d.salon, 7) from internal.discord_messages d where d.attend and d.sent_at > now() - interval '10 minutes') x
      where not exists (select 1 from internal.discord_liens l where l.canal_id = x.canal)),
    'corriger', v_corriger);
end $$;

-- Le résultat. p_serveur : { id, canaux, vocaux, roles } ou null. p_liens : [{ cle, webhook, canal, statut }].
-- p_ouverts : [{ canal, url }] ou [{ canal, erreur }]. p_corriges : [{ id, status, erreur }].
create or replace function public.direction_noter(p_serveur jsonb, p_liens jsonb, p_ouverts jsonb, p_corriges jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  x jsonb;
  v_b internal.discord_branchements;
  v_id bigint;
begin
  if jsonb_typeof(p_liens) is distinct from 'array' or jsonb_typeof(p_ouverts) is distinct from 'array' or jsonb_typeof(p_corriges) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  if jsonb_typeof(p_serveur) = 'object' then
    update internal.discord_serveur s set serveur = p_serveur ->> 'id', canaux = p_serveur -> 'canaux', vocaux = p_serveur -> 'vocaux', roles = p_serveur -> 'roles', releve_le = now() where s.id;
    -- Les vocaux des appels suivent Discord. « Créer ton vocal » n'en est pas : y entrer en ouvre un autre.
    if jsonb_array_length(p_serveur -> 'vocaux') > 0 then
      insert into internal.appel_vocaux (salon_id, nom, rang)
      select v.vocal ->> 'id', left(v.vocal ->> 'nom', 60), v.rang from jsonb_array_elements(p_serveur -> 'vocaux') with ordinality v (vocal, rang)
      where btrim(coalesce(v.vocal ->> 'nom', '')) <> '' and v.vocal ->> 'nom' !~* 'cr[ée]er'
      on conflict (salon_id) do update set nom = excluded.nom, rang = excluded.rang;
      delete from internal.appel_vocaux a where not exists (select 1 from jsonb_array_elements(p_serveur -> 'vocaux') v (vocal) where v.vocal ->> 'id' = a.salon_id)
        -- Un appel en cours garde son vocal : il partira au relevé suivant.
        and not exists (select 1 from internal.lobby_calls k where k.vocal_id = a.salon_id and k.expires_at > now());
    end if;
  end if;
  for x in select value from jsonb_array_elements(p_liens) loop
    insert into internal.discord_usages (cle, webhook_id, canal_id, statut, lu_le) values (x ->> 'cle', x ->> 'webhook', x ->> 'canal', (x ->> 'statut')::integer, now())
    on conflict (cle) do update set webhook_id = excluded.webhook_id, canal_id = coalesce(excluded.canal_id, internal.discord_usages.canal_id), statut = excluded.statut, lu_le = now();
  end loop;
  for x in select value from jsonb_array_elements(p_ouverts) loop
    if x ->> 'url' is not null then
      insert into internal.discord_liens (canal_id, webhook_url) values (x ->> 'canal', x ->> 'url')
      on conflict (canal_id) do update set webhook_url = excluded.webhook_url, cree_le = now();
      for v_b in select * from internal.discord_branchements b where b.canal_id = x ->> 'canal' and b.erreur is null loop
        perform internal.discord_brancher(v_b.cle, v_b.canal_id, v_b.role_id, v_b.acteur);
      end loop;
      for v_id in select d.id from internal.discord_messages d where d.attend and d.salon = 'canal:' || (x ->> 'canal') and d.sent_at > now() - interval '10 minutes' order by d.id loop
        perform internal.direction_message_partir(v_id);
      end loop;
    else
      update internal.discord_branchements b set erreur = left(coalesce(x ->> 'erreur', 'refus'), 60) where b.canal_id = x ->> 'canal' and b.erreur is null;
      update internal.discord_messages d set attend = false, send_error = left(coalesce(x ->> 'erreur', 'refus'), 60) where d.attend and d.salon = 'canal:' || (x ->> 'canal');
    end if;
  end loop;
  for x in select value from jsonb_array_elements(p_corriges) loop
    if (x ->> 'status')::integer between 200 and 299 then
      update internal.discord_messages d set message = d.correction, correction = null, correction_status = (x ->> 'status')::integer where d.id = (x ->> 'id')::bigint and d.correction is not null;
    else
      -- Refusé : le message d'avant reste celui du salon.
      update internal.discord_messages d set correction = null, correction_status = coalesce((x ->> 'status')::integer, 0), correction_erreur = left(x ->> 'erreur', 300) where d.id = (x ->> 'id')::bigint;
    end if;
  end loop;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- Ce qui change ailleurs ---------- */

-- L'accueil : l'image, tant qu'elle est dans l'inventaire, et sans les annonces retirées. Le reste comme avant.
create or replace function public.get_site_news() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with upcoming as (
    select e.*,
      row_number() over (partition by coalesce(e.series_id::text, e.id::text) order by e.starts_at) as rank_in_series,
      count(*) over (partition by coalesce(e.series_id::text, e.id::text)) as series_left,
      max(e.starts_at) over (partition by coalesce(e.series_id::text, e.id::text)) as series_until
    from public.site_events e
    where e.starts_at >= now()
  )
  select jsonb_build_object(
    'ok', true,
    'announcements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from (
      select a.id, a.title, a.body, a.url, a.created_at, (select i.path from internal.discord_images i where i.path = a.image) as image
      from public.site_announcements a where a.retiree_le is null order by created_at desc limit 10
    ) t),
    'events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.starts_at), '[]') from (
      select u.id, u.title, u.description, u.url, u.starts_at,
        internal.going_count(u.id) as going,
        case when u.series_id is null then null else jsonb_build_object('left', u.series_left, 'until', u.series_until) end as series
      from upcoming u where u.rank_in_series = 1 order by u.starts_at limit 10
    ) t),
    'polls', '[]'::jsonb,
    'weekly_pick', internal.shown_weekly_pick()
  )
$$;

-- Le tableau de la Direction : sans les annonces retirées.
create or replace function public.get_direction_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_detail text;
begin
  v_actor := internal.require_rank(2);
  return jsonb_build_object(
    'ok', true,
    'pending_requests', (select count(*) from public.membership_requests where status = 'pending'),
    'pending_donations', (select count(*) from public.donations where status = 'pending'),
    'members', (select count(*) from public.profiles where status = 'validated'),
    'officers', (select count(*) from public.profiles where status = 'validated' and role <> 'member'),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'roster', (select value from public.app_state where key = 'roster'),
    'announcements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from (
      select a.id, a.title, a.body, a.url, a.created_at,
        (select display_name from public.profiles where user_id = a.author_id) as author,
        a.author_id = v_actor or internal.current_rank() >= 3 as editable
      from public.site_announcements a where a.retiree_le is null order by a.created_at desc limit 50
    ) t),
    'events', (select coalesce(jsonb_agg(to_jsonb(t) order by t.starts_at), '[]') from (
      select e.id, e.title, e.description, e.url, e.starts_at,
        (select display_name from public.profiles where user_id = e.author_id) as author,
        e.author_id = v_actor or internal.current_rank() >= 3 as editable
      from public.site_events e where e.starts_at >= now() order by e.starts_at limit 50
    ) t)
  );
exception when sqlstate 'GA001' then
  get stacked diagnostics v_detail = pg_exception_detail;
  return internal.error_json(sqlerrm, v_detail);
end $$;

-- L'inventaire se lit dès officier : il choisit l'image de son annonce. Ajouter, renommer et retirer restent aux admins.
create or replace function public.get_discord_images() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_detail text;
begin
  begin
    perform internal.require_rank(2);
    return jsonb_build_object('ok', true, 'images', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id,
        'name', i.name,
        'path', i.path,
        'size', case when o.metadata ->> 'size' ~ '^[0-9]{1,12}$' then (o.metadata ->> 'size')::bigint end,
        'missing', o.name is null,
        'saved_at', i.saved_at,
        'saved_by', (select p.display_name from public.profiles p where p.user_id = i.saved_by)
      ) order by lower(i.name), i.id), '[]')
      from internal.discord_images i
      left join storage.objects o on o.bucket_id = 'discord-images' and o.name = i.path
    ));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les droits ---------- */

revoke all on function internal.direction_reveiller() from public, anon, authenticated;
revoke all on function internal.discord_canal(text) from public, anon, authenticated;
revoke all on function internal.discord_message_hook(text) from public, anon, authenticated;
revoke all on function internal.direction_message_clean(jsonb) from public, anon, authenticated;
revoke all on function internal.direction_message_payload(jsonb) from public, anon, authenticated;
revoke all on function internal.direction_message_partir(bigint) from public, anon, authenticated;
revoke all on function internal.direction_message_envoyer(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function internal.direction_annonce(uuid, bigint, jsonb, bigint) from public, anon, authenticated;
revoke all on function internal.direction_annonce_retirer(uuid, public.site_announcements) from public, anon, authenticated;
revoke all on function internal.discord_message_pose(internal.discord_messages) from public, anon, authenticated;
revoke all on function internal.discord_brancher(text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.publier_message(text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.corriger_message(text, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.retirer_message(text) from public, anon, authenticated;
revoke all on function public.get_direction_messages() from public, anon, authenticated;
revoke all on function public.get_direction_salons() from public, anon, authenticated;
revoke all on function public.choisir_salon(text, text, text) from public, anon, authenticated;
revoke all on function public.direction_prendre() from public, anon, authenticated;
revoke all on function public.direction_noter(jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.publier_message(text, jsonb, jsonb) to authenticated;
grant execute on function public.corriger_message(text, text, jsonb, jsonb) to authenticated;
grant execute on function public.retirer_message(text) to authenticated;
grant execute on function public.get_direction_messages() to authenticated;
grant execute on function public.get_direction_salons() to authenticated;
grant execute on function public.choisir_salon(text, text, text) to authenticated;
grant execute on function public.direction_prendre() to service_role;
grant execute on function public.direction_noter(jsonb, jsonb, jsonb, jsonb) to service_role;
