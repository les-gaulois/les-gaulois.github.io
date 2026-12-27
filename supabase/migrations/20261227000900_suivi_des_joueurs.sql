-- Le suivi des joueurs sur Discord (demande du pilote, 27 décembre 2026, maquette validée) : dans un salon privé de l'équipe
-- gauloise, un dossier pour un joueur qui ne rapporte presque rien au clan (« orange ») ou à inviter en team (« vert »), avec ses
-- boutons. Le robot ne décide jamais rien et n'agit jamais dans OpenFront : il note ce que l'équipe gauloise a fait.
--
-- - internal.suivi_dossiers : un dossier, son message, ce qui a été décidé, par qui et quand. Suivi par identifiant OpenFront :
--   changer de pseudo n'efface rien. internal.suivi_discord : le Discord d'un joueur, relié à la main par l'équipe gauloise.
-- - Un seul dossier ouvert par joueur ; 30 jours de calme après « Rien à faire », une invitation ou un avertissement ; après une
--   exclusion, seules les parties jouées depuis comptent. Une exclusion validée ne se défait pas ici.
-- - Le salon « suivi » s'ajoute aux salons du robot : les fonctions de 20261226000600, recopiées telles quelles, « suivi » ajouté.
--
-- N'efface rien, ne touche aucun réglage. Les fonctions du suivi : à la clé de service seule.

/* ---------- Le salon ---------- */

alter table internal.discord_salons drop constraint if exists discord_salons_salon_check;
alter table internal.discord_salons add constraint discord_salons_salon_check check (salon in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi'));
alter table internal.discord_salon_checks drop constraint if exists discord_salon_checks_salon_check;
alter table internal.discord_salon_checks add constraint discord_salon_checks_salon_check check (salon in ('nouvelles', 'encadrement', 'victoires', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi'));

-- Poste l'essai d'un salon réglé et le note. Ne mentionne personne. Une erreur ici n'arrête jamais ce qui l'appelle :
-- elle est notée pour l'espace Direction, sans le jeton du lien.
create or replace function internal.discord_salon_test(p_salon text) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_url text;
  v_request bigint;
begin
  select webhook_url into v_url from internal.discord_salons where salon = p_salon;
  if not found then return null; end if;
  begin
    v_request := net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'content', case p_salon
          when 'nouvelles' then 'Essai du site du clan : la gazette, les alertes, les paliers, les messages du jour et la course du soir arriveront dans ce salon.'
          when 'victoires' then 'Essai du site du clan : chaque victoire du clan, avec l''image de la carte, arrivera dans ce salon.'
          -- Ajout de 20261113001600 : le français puis l'anglais, chacun sur sa ligne avec son drapeau (lettres régionales
          -- F R et G B, que Discord affiche en drapeaux), une ligne vide entre les deux.
          when 'alliance' then chr(127467) || chr(127479) || ' Essai du site du clan : les zones nouvelles de la carte de l''alliance, et chaque zone dont l''état change, arriveront dans ce salon.'
            || chr(10) || chr(10)
            || chr(127468) || chr(127463) || ' Site test: new zones of the alliance map, and zones whose status changes, will be posted here.'
          -- Ajout de 20261115000200.
          when 'achats' then 'Essai du site du clan : les objets reçus au village des Gaulois, en image, arriveront dans ce salon.'
          -- Ajout de 20261122000200.
          when 'duels' then 'Essai du site du clan : chaque victoire en duel de cartes entre Gaulois, en image, arrivera dans ce salon.'
          -- Ajout de 20261126000100.
          when 'casino' then 'Essai du site du clan : chaque gain de 1 000 statères ou plus au casino des Gaulois, en image, arrivera dans ce salon.'
          when 'marche' then 'Essai du site du clan : chaque nouvelle offre et demande du marché des Gaulois, en image, arrivera dans ce salon.'
          when 'defaites' then 'Essai du site du clan : chaque défaite du clan, en image animée, avec les points de chacun sur 30 jours, arrivera dans ce salon. Il doit rester privé, pour l''équipe gauloise.'
          when 'suivi' then 'Essai du site du clan : le dossier d''un joueur qui ne rapporte presque rien au clan, ou à inviter, arrivera dans ce salon. Il doit rester privé, pour l''équipe gauloise, et le robot « Le Gaulois » doit pouvoir y écrire.'
          else 'Essai du site du clan : les demandes qui attendent et le compte rendu des sauvegardes arriveront dans ce salon.'
        end,
        'allowed_mentions', jsonb_build_object('parse', jsonb_build_array())
      ),
      timeout_milliseconds := 5000
    );
    update internal.discord_salons set last_at = now(), last_request = v_request, last_error = null where salon = p_salon;
    return v_request;
  exception when others then
    update internal.discord_salons set last_at = now(), last_request = null, last_error = left(sqlerrm, 300) where salon = p_salon;
    return null;
  end;
end $$;

-- Pour les admins et le fondateur : pour chaque salon, réglé ou non, la date du réglage et son auteur, le dernier essai
-- avec la réponse de Discord tant que pg_net la garde, et le dernier contrôle du robot. Jamais le lien : il permet
-- d'écrire dans le salon. Le détail d'une erreur ne contient jamais son jeton. `now` : l'heure du serveur.
create or replace function public.get_discord_salons() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_salon text;
  v_hook internal.discord_salons;
  v_check internal.discord_salon_checks;
  v_answered boolean;
  v_status integer;
  v_timed_out boolean;
  v_error text;
  v_rows jsonb := '[]';
  v_detail text;
begin
  begin
    perform internal.require_rank(3);
    foreach v_salon in array array['nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi'] loop
      v_answered := false;
      v_status := null;
      v_timed_out := null;
      v_error := null;
      select * into v_hook from internal.discord_salons where salon = v_salon;
      if not found then v_hook := null; end if;
      select * into v_check from internal.discord_salon_checks where salon = v_salon;
      if not found then v_check := null; end if;
      if v_hook.last_request is not null then
        begin
          select r.status_code, r.timed_out, r.error_msg into v_status, v_timed_out, v_error from net._http_response r where r.id = v_hook.last_request;
          v_answered := found;
        exception when others then
          v_answered := false;
        end;
      end if;
      if v_hook.salon is not null then
        v_error := left(replace(coalesce(v_hook.last_error, v_error), split_part(v_hook.webhook_url, '/', 7), '…'), 200);
      end if;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object(
        'salon', v_salon,
        'set', v_hook.salon is not null,
        'updated_at', v_hook.updated_at,
        'updated_by', (select p.display_name from public.profiles p where p.user_id = v_hook.updated_by),
        'last', case when v_hook.last_at is null then null else jsonb_build_object(
          'kind', 'test',
          'at', v_hook.last_at,
          'failed', v_hook.last_error is not null,
          'answered', v_answered,
          'status', v_status,
          'timed_out', coalesce(v_timed_out, false),
          'error', v_error
        ) end,
        'check', case when v_check.salon is null then null else jsonb_build_object(
          'at', v_check.checked_at,
          'source', v_check.source,
          'status', v_check.status,
          'name', v_check.webhook_name
        ) end
      ));
    end loop;
    return jsonb_build_object('ok', true, 'now', now(), 'salons', v_rows);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Règle un salon du robot : le lien de son webhook. Un essai part aussitôt, sans mentionner personne. Le contrôle du
-- robot noté pour l'ancien lien est effacé : le passage suivant contrôle le nouveau.
create or replace function public.save_discord_salon(p_salon text, p_webhook text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_url text := internal.discord_webhook_of(p_webhook);
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi') then perform internal.fail('invalid_salon'); end if;
    if v_url is null then perform internal.fail('invalid_webhook'); end if;
    insert into internal.discord_salons (salon, webhook_url, updated_by, updated_at)
    values (p_salon, v_url, v_actor, now())
    on conflict (salon) do update
      set webhook_url = excluded.webhook_url, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
        last_at = null, last_request = null, last_error = null;
    delete from internal.discord_salon_checks where salon = p_salon;
    perform internal.log_admin(v_actor, 'discord_salon_saved', null, jsonb_build_object('salon', p_salon));
    perform internal.discord_salon_test(p_salon);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Renvoie l'essai d'un salon réglé, quinze secondes au moins après le précédent.
create or replace function public.test_discord_salon(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hook internal.discord_salons;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    perform internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi') then perform internal.fail('invalid_salon'); end if;
    select * into v_hook from internal.discord_salons where salon = p_salon for update;
    if not found then perform internal.fail('discord_not_set'); end if;
    if v_hook.last_at > now() - interval '15 seconds' then perform internal.fail('test_too_soon'); end if;
    perform internal.discord_salon_test(p_salon);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Débranche un salon du robot : le réglage est effacé, lien compris. Le robot reprend alors le secret GitHub, s'il en
-- reste un ; pour les achats, le salon des nouvelles. Les messages déjà postés restent dans le salon.
create or replace function public.clear_discord_salon(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_found boolean;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi') then perform internal.fail('invalid_salon'); end if;
    delete from internal.discord_salons where salon = p_salon;
    v_found := found;
    delete from internal.discord_salon_checks where salon = p_salon;
    if v_found then perform internal.log_admin(v_actor, 'discord_salon_cleared', null, jsonb_build_object('salon', p_salon)); end if;
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Les liens réglés ici. Null : rien de réglé, le robot garde le secret GitHub (pour les achats : le salon des nouvelles).
-- Le robot reconnaît à la présence de la clé « achats » que la migration des achats est installée, à celle de « duels »
-- celle du salon des duels (20261122000200), à celle de « casino » celle du salon du casino (20261126000100).
create or replace function public.robot_discord_salons() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'nouvelles', (select webhook_url from internal.discord_salons where salon = 'nouvelles'),
    'encadrement', (select webhook_url from internal.discord_salons where salon = 'encadrement'),
    'victoires', (select webhook_url from internal.discord_salons where salon = 'victoires'),
    'achats', (select webhook_url from internal.discord_salons where salon = 'achats'),
    'duels', (select webhook_url from internal.discord_salons where salon = 'duels'),
    -- Ajout de 20261126000100.
    'casino', (select webhook_url from internal.discord_salons where salon = 'casino'),
    'marche', (select webhook_url from internal.discord_salons where salon = 'marche'),
    'defaites', (select webhook_url from internal.discord_salons where salon = 'defaites'),
    'suivi', (select webhook_url from internal.discord_salons where salon = 'suivi')
  )
$$;

-- Le contrôle du passage : d'où venait le lien et ce que Discord a répondu à sa simple lecture (rien n'est posté). Le nom
-- du webhook est réduit à une ligne de 80 signes au plus.
create or replace function public.note_discord_salon(p_salon text, p_source text, p_status integer, p_name text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'achats', 'duels', 'casino', 'marche', 'defaites', 'suivi') or p_source is null or p_source not in ('direction', 'secret', 'none') then
    return jsonb_build_object('ok', false, 'error', 'invalid_salon');
  end if;
  insert into internal.discord_salon_checks (salon, checked_at, source, status, webhook_name)
  values (
    p_salon,
    now(),
    p_source,
    case when p_status between 0 and 599 then p_status end,
    left(nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), ''), 80)
  )
  on conflict (salon) do update
    set checked_at = excluded.checked_at, source = excluded.source, status = excluded.status, webhook_name = excluded.webhook_name;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- Les droits ---------- */

revoke all on function internal.discord_salon_test(text) from public, anon, authenticated;
revoke all on function public.get_discord_salons() from public, anon, authenticated;
revoke all on function public.save_discord_salon(text, text) from public, anon, authenticated;
revoke all on function public.test_discord_salon(text) from public, anon, authenticated;
revoke all on function public.clear_discord_salon(text) from public, anon, authenticated;
grant execute on function public.get_discord_salons() to authenticated;
grant execute on function public.save_discord_salon(text, text) to authenticated;
grant execute on function public.test_discord_salon(text) to authenticated;
grant execute on function public.clear_discord_salon(text) to authenticated;
revoke all on function public.robot_discord_salons() from public, anon, authenticated;
revoke all on function public.note_discord_salon(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.robot_discord_salons() to service_role;
grant execute on function public.note_discord_salon(text, text, integer, text) to service_role;

/* ---------- Les dossiers ---------- */

create table if not exists internal.suivi_dossiers (
  id bigint generated always as identity primary key,
  joueur text not null check (joueur ~ '^[A-Za-z0-9_-]{4,32}$'),
  nom text not null check (char_length(nom) between 1 and 80),
  sorte text not null check (sorte in ('orange', 'vert')),
  -- « attente » : pas encore posté. « exclure » : l'équipe doit dire si c'est fait sur OpenFront. « remplace » : laissé ouvert
  -- plus de 30 jours, un dossier plus récent a pris sa place.
  etat text not null default 'attente' check (etat in ('attente', 'ouvert', 'exclure', 'invite', 'averti', 'exclu', 'rien', 'remplace')),
  -- Le total des 30 jours, en centièmes de point, et le nombre de parties : pour le message privé.
  points integer not null,
  parties integer not null check (parties > 0),
  alt text not null check (char_length(alt) <= 1024),
  salon text check (salon ~ '^[0-9]{17,20}$'),
  message text check (message ~ '^[0-9]{17,20}$'),
  ouvert_le timestamptz not null default now(),
  decide_le timestamptz,
  decide_par text check (decide_par ~ '^[0-9]{17,20}$'),
  raison text check (char_length(raison) <= 300),
  mot text check (char_length(mot) <= 500),
  mp text check (mp in ('envoye', 'refuse')),
  bilan_parties integer,
  bilan_points integer,
  bilan_le timestamptz
);
create index if not exists suivi_dossiers_joueur on internal.suivi_dossiers (joueur, id);
create unique index if not exists suivi_un_dossier_ouvert on internal.suivi_dossiers (joueur) where etat in ('attente', 'ouvert', 'exclure');
alter table internal.suivi_dossiers enable row level security;
revoke all on table internal.suivi_dossiers from public, anon, authenticated;

create table if not exists internal.suivi_discord (
  joueur text primary key,
  discord_id text not null check (discord_id ~ '^[0-9]{17,20}$'),
  relie_par text not null check (relie_par ~ '^[0-9]{17,20}$'),
  relie_le timestamptz not null default now()
);
alter table internal.suivi_discord enable row level security;
revoke all on table internal.suivi_discord from public, anon, authenticated;

-- Le Discord d'un joueur : relié à la main par l'équipe gauloise, sinon celui de son compte du site. Null : inconnu.
create or replace function internal.suivi_discord_de(p_joueur text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select d.discord_id from internal.suivi_discord d where d.joueur = p_joueur),
    (select l.discord_id from public.private_links l where l.openfront_hash = internal.hash_public_id(p_joueur) and l.discord_id is not null limit 1))
$$;

-- Un dossier peut-il s'ouvrir pour ce joueur ?
create or replace function internal.suivi_libre(p_joueur text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (
    select 1 from internal.suivi_dossiers d
    where d.joueur = p_joueur
      and ((d.etat in ('ouvert', 'exclure') and d.ouvert_le > now() - interval '30 days')
        or (d.etat in ('invite', 'averti', 'rien') and d.decide_le > now() - interval '30 days')))
$$;

-- Ce que montre un dossier. `avertis` et `exclus` : les autres dossiers du même joueur, du plus ancien au plus récent.
create or replace function internal.suivi_json(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true, 'id', d.id, 'joueur', d.joueur, 'nom', d.nom, 'sorte', d.sorte, 'etat', d.etat, 'points', d.points, 'parties', d.parties,
    'alt', d.alt, 'salon', d.salon, 'message', d.message, 'par', d.decide_par, 'le', d.decide_le, 'raison', d.raison, 'mot', d.mot, 'mp', d.mp,
    'discord', internal.suivi_discord_de(d.joueur),
    'avertis', (select coalesce(jsonb_agg(jsonb_build_object('par', a.decide_par, 'le', a.decide_le) order by a.decide_le), '[]'::jsonb)
      from internal.suivi_dossiers a where a.joueur = d.joueur and a.id <> d.id and a.etat = 'averti'),
    'exclus', (select coalesce(jsonb_agg(jsonb_build_object('par', e.decide_par, 'le', e.decide_le) order by e.decide_le), '[]'::jsonb)
      from internal.suivi_dossiers e where e.joueur = d.joueur and e.id <> d.id and e.etat = 'exclu'),
    'bilan', case when d.bilan_le is null then null else jsonb_build_object('parties', d.bilan_parties, 'points', d.bilan_points) end)
  from internal.suivi_dossiers d where d.id = p_id
$$;

-- Parmi ces joueurs, ceux dont un dossier peut s'ouvrir. `apres` : la dernière exclusion, avant laquelle rien ne compte.
create or replace function public.suivi_a_regarder(p_joueurs text[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'joueurs', coalesce(jsonb_agg(jsonb_build_object('joueur', j.joueur, 'apres',
    (select max(e.decide_le) from internal.suivi_dossiers e where e.joueur = j.joueur and e.etat = 'exclu'))), '[]'::jsonb))
  from (select distinct x as joueur from unnest(p_joueurs) x) j
  where internal.suivi_libre(j.joueur)
$$;

-- Prépare un dossier. `deja` : ce joueur en a un, ou est au calme. Un dossier jamais posté est repris au passage suivant.
create or replace function public.suivi_ouvrir(p_joueur text, p_nom text, p_sorte text, p_points integer, p_parties integer, p_alt text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id bigint;
begin
  if p_joueur is null or p_joueur !~ '^[A-Za-z0-9_-]{4,32}$' or coalesce(btrim(p_nom), '') = '' or p_sorte is null or p_sorte not in ('orange', 'vert')
    or p_points is null or p_parties is null or p_parties < 1 or p_alt is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('suivi:' || p_joueur, 0));
  if not internal.suivi_libre(p_joueur) then return jsonb_build_object('ok', true, 'deja', true); end if;
  update internal.suivi_dossiers set etat = 'remplace' where joueur = p_joueur and etat in ('ouvert', 'exclure');
  update internal.suivi_dossiers set nom = left(btrim(p_nom), 80), sorte = p_sorte, points = p_points, parties = p_parties, alt = left(p_alt, 1024), ouvert_le = now()
  where joueur = p_joueur and etat = 'attente' returning id into v_id;
  if v_id is null then
    insert into internal.suivi_dossiers (joueur, nom, sorte, points, parties, alt)
    values (p_joueur, left(btrim(p_nom), 80), p_sorte, p_points, p_parties, left(p_alt, 1024)) returning id into v_id;
  end if;
  return internal.suivi_json(v_id);
end $$;

-- Le message est dans le salon.
create or replace function public.suivi_poste(p_id bigint, p_salon text, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.suivi_dossiers set etat = 'ouvert', salon = p_salon, message = p_message, ouvert_le = now()
  where id = p_id and etat = 'attente' and p_salon ~ '^[0-9]{17,20}$' and p_message ~ '^[0-9]{17,20}$';
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.suivi_voir(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(internal.suivi_json(p_id), jsonb_build_object('ok', false, 'error', 'inconnu'))
$$;

-- Le refus d'un geste, ou null. `p_role` : Discord a signé que ce membre porte le rôle de l'équipe gauloise ; sinon, son compte
-- du site doit être celui d'un officier au moins. Personne ne touche à son propre dossier.
create or replace function internal.suivi_refus(p_joueur text, p_par text, p_role boolean) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_par is null or p_par !~ '^[0-9]{17,20}$' then 'reserve'
    when p_role is not true and not exists (
      select 1 from public.private_links l join public.profiles p on p.user_id = l.user_id
      where l.discord_id = p_par and p.status = 'validated' and internal.rank_of(p.role) >= internal.rank_of('officer')) then 'reserve'
    when internal.suivi_discord_de(p_joueur) = p_par
      or exists (select 1 from public.private_links l where l.discord_id = p_par and l.openfront_hash = internal.hash_public_id(p_joueur)) then 'soi_meme'
  end
$$;

-- Un geste de l'équipe gauloise : « voir » ne vérifie que les droits ; « exclure » pose la question, « confirmer » y répond.
create or replace function public.suivi_agir(p_id bigint, p_action text, p_par text, p_role boolean, p_raison text default null, p_mot text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_d internal.suivi_dossiers;
  v_refus text;
  v_etat text;
begin
  select * into v_d from internal.suivi_dossiers where id = p_id for update;
  if not found or v_d.etat = 'attente' then return jsonb_build_object('ok', false, 'error', 'inconnu'); end if;
  v_refus := internal.suivi_refus(v_d.joueur, p_par, p_role);
  if v_refus is not null then return jsonb_build_object('ok', false, 'error', v_refus); end if;
  v_etat := case
    when p_action = 'voir' and v_d.etat in ('ouvert', 'exclure') then v_d.etat
    when p_action = 'inviter' and v_d.etat = 'ouvert' and v_d.sorte = 'vert' then 'invite'
    when p_action = 'avertir' and v_d.etat = 'ouvert' and v_d.sorte = 'orange' then 'averti'
    when p_action = 'exclure' and v_d.etat = 'ouvert' and v_d.sorte = 'orange' then 'exclure'
    when p_action = 'confirmer' and v_d.etat = 'exclure' then 'exclu'
    when p_action = 'annuler' and v_d.etat = 'exclure' then 'ouvert'
    when p_action = 'rien' and v_d.etat = 'ouvert' then 'rien'
  end;
  if v_etat is null then return jsonb_build_object('ok', false, 'error', 'deja_fait'); end if;
  if v_etat in ('invite', 'averti', 'exclu', 'rien') then
    update internal.suivi_dossiers set etat = v_etat, decide_le = now(), decide_par = p_par,
      raison = nullif(left(btrim(coalesce(p_raison, '')), 300), ''), mot = nullif(left(btrim(coalesce(p_mot, '')), 500), '')
    where id = p_id;
  elsif v_etat <> v_d.etat then
    update internal.suivi_dossiers set etat = v_etat where id = p_id;
  end if;
  return internal.suivi_json(p_id);
end $$;

-- L'équipe gauloise dit qui est ce joueur sur Discord. Se relier soi-même à un dossier n'est pas permis : ce serait juger le sien.
create or replace function public.suivi_relier(p_id bigint, p_discord text, p_par text, p_role boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_d internal.suivi_dossiers;
  v_refus text;
begin
  select * into v_d from internal.suivi_dossiers where id = p_id for update;
  if not found or v_d.etat = 'attente' then return jsonb_build_object('ok', false, 'error', 'inconnu'); end if;
  v_refus := internal.suivi_refus(v_d.joueur, p_par, p_role);
  if v_refus is not null then return jsonb_build_object('ok', false, 'error', v_refus); end if;
  if v_d.etat not in ('ouvert', 'exclure') then return jsonb_build_object('ok', false, 'error', 'deja_fait'); end if;
  if p_discord is null or p_discord !~ '^[0-9]{17,20}$' then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  if p_discord = p_par then return jsonb_build_object('ok', false, 'error', 'soi_meme'); end if;
  insert into internal.suivi_discord (joueur, discord_id, relie_par) values (v_d.joueur, p_discord, p_par)
  on conflict (joueur) do update set discord_id = excluded.discord_id, relie_par = excluded.relie_par, relie_le = now();
  return internal.suivi_json(p_id);
end $$;

-- Le message privé est-il parti ?
create or replace function public.suivi_mp(p_id bigint, p_envoye boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.suivi_dossiers set mp = case when p_envoye then 'envoye' else 'refuse' end where id = p_id and etat in ('invite', 'averti');
  return coalesce(internal.suivi_json(p_id), jsonb_build_object('ok', false, 'error', 'inconnu'));
end $$;

-- Les invitations et avertissements de 30 jours, sans bilan encore. Au-delà de 45 jours, le bilan ne se fait plus.
create or replace function public.suivi_bilans_a_faire() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'dossiers', coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'joueur', b.joueur, 'depuis', b.decide_le)), '[]'::jsonb))
  from (select d.id, d.joueur, d.decide_le from internal.suivi_dossiers d
    where d.etat in ('invite', 'averti') and d.bilan_le is null and d.message is not null
      and d.decide_le between now() - interval '45 days' and now() - interval '30 days'
    order by d.decide_le limit 5) b
$$;

create or replace function public.suivi_bilan(p_id bigint, p_parties integer, p_points integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_parties is null or p_parties < 0 or p_points is null then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  update internal.suivi_dossiers set bilan_parties = p_parties, bilan_points = p_points, bilan_le = now() where id = p_id and etat in ('invite', 'averti');
  return coalesce(internal.suivi_json(p_id), jsonb_build_object('ok', false, 'error', 'inconnu'));
end $$;

/* ---------- Droits du suivi ---------- */

revoke all on function internal.suivi_discord_de(text) from public, anon, authenticated;
revoke all on function internal.suivi_libre(text) from public, anon, authenticated;
revoke all on function internal.suivi_json(bigint) from public, anon, authenticated;
revoke all on function internal.suivi_refus(text, text, boolean) from public, anon, authenticated;
revoke all on function public.suivi_a_regarder(text[]) from public, anon, authenticated;
revoke all on function public.suivi_ouvrir(text, text, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.suivi_poste(bigint, text, text) from public, anon, authenticated;
revoke all on function public.suivi_voir(bigint) from public, anon, authenticated;
revoke all on function public.suivi_agir(bigint, text, text, boolean, text, text) from public, anon, authenticated;
revoke all on function public.suivi_relier(bigint, text, text, boolean) from public, anon, authenticated;
revoke all on function public.suivi_mp(bigint, boolean) from public, anon, authenticated;
revoke all on function public.suivi_bilans_a_faire() from public, anon, authenticated;
revoke all on function public.suivi_bilan(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.suivi_a_regarder(text[]) to service_role;
grant execute on function public.suivi_ouvrir(text, text, text, integer, integer, text) to service_role;
grant execute on function public.suivi_poste(bigint, text, text) to service_role;
grant execute on function public.suivi_voir(bigint) to service_role;
grant execute on function public.suivi_agir(bigint, text, text, boolean, text, text) to service_role;
grant execute on function public.suivi_relier(bigint, text, text, boolean) to service_role;
grant execute on function public.suivi_mp(bigint, boolean) to service_role;
grant execute on function public.suivi_bilans_a_faire() to service_role;
grant execute on function public.suivi_bilan(bigint, integer, integer) to service_role;
