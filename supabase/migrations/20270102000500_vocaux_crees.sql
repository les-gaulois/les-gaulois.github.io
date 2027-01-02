-- « Créer ton vocal » (2 janvier 2027, maquette « Le Discord rangé » validée par le pilote le 1er janvier) : un membre ouvre son
-- vocal depuis créer-ton-vocal, le règle depuis son chat, et le robot l'efface quand il est vide (code-discord/vocal.ts).
--
-- - internal.vocaux_crees : un vocal par joueur à la fois, 25 en tout. `acces` : 0 ouvert, 1 sur demande, 2 avec un code. Une
--   fois le salon effacé, la ligne reste un quart d'heure, le temps que les dernières parties arrivent, puis s'efface.
-- - internal.vocaux_presences : qui a été vu dans ces vocaux, et entre quelles heures (un relevé toutes les deux minutes au
--   plus). Sert à l'effacer, à fêter une victoire et au bilan de la soirée ; s'efface avec le vocal.
-- - internal.vocaux_reglages : le nom et les places de la dernière fois, pour rouvrir d'un clic.
-- - internal.vocaux_cherche : ceux qui cherchent une équipe, une heure au plus.
-- - Les victoires et les parties ne sont pas relues : ce sont celles que le workflow des victoires note déjà toutes les cinq
--   minutes (stateres_victoires et sentier_parties), rapprochées des présents par l'empreinte de leur compte relié.
--
-- Tout pour la fonction code-discord seule, avec la clé de service. Ne change aucun solde, ne supprime rien d'existant.

create table if not exists internal.vocaux_crees (
  salon text primary key check (salon ~ '^[0-9]{17,20}$'),
  proprietaire text not null check (proprietaire ~ '^[0-9]{17,20}$'),
  pseudo text not null check (char_length(pseudo) between 1 and 32),
  nom text not null check (char_length(nom) between 1 and 45),
  places smallint not null default 0 check (places = 0 or places between 2 and 25),
  acces smallint not null default 0 check (acces between 0 and 2),
  code text check (code is null or char_length(code) between 1 and 12),
  -- Ceux qui peuvent entrer dans un vocal fermé.
  invites text[] not null default '{}' check (cardinality(invites) <= 50),
  -- Qui est coupé : { "<joueur>" ou "tous": [0 micro, 1 vidéo et partage d'écran, 2 soundboard] }.
  coupes jsonb not null default '{}'::jsonb check (jsonb_typeof(coupes) = 'object'),
  -- Le panneau dans le chat du vocal, et ce qu'il montre : il ne se redessine que si cela change.
  message text check (message is null or message ~ '^[0-9]{17,20}$'),
  signature text check (signature is null or char_length(signature) <= 64),
  -- Relevés de suite où personne n'y était.
  vides smallint not null default 0,
  -- La ligne sous le vocal (« Ouvert à tous ») s'efface avec le dernier présent : elle se remet au retour du premier.
  statut_mis boolean not null default false,
  appele_le timestamptz,
  cree_le timestamptz not null default now(),
  ferme_le timestamptz
);
create unique index if not exists vocaux_crees_un_par_joueur on internal.vocaux_crees (proprietaire) where ferme_le is null;

create table if not exists internal.vocaux_presences (
  salon text not null references internal.vocaux_crees (salon) on delete cascade,
  joueur text not null check (joueur ~ '^[0-9]{17,20}$'),
  premier timestamptz not null default now(),
  dernier timestamptz not null default now(),
  present boolean not null default true,
  primary key (salon, joueur)
);

create table if not exists internal.vocaux_demandes (
  salon text not null references internal.vocaux_crees (salon) on delete cascade,
  joueur text not null check (joueur ~ '^[0-9]{17,20}$'),
  refusee boolean not null default false,
  le timestamptz not null default now(),
  primary key (salon, joueur)
);

create table if not exists internal.vocaux_essais (
  id bigint generated always as identity primary key,
  salon text not null references internal.vocaux_crees (salon) on delete cascade,
  joueur text not null,
  le timestamptz not null default now()
);

-- Une victoire déjà fêtée dans ce vocal.
create table if not exists internal.vocaux_fetes (
  salon text not null references internal.vocaux_crees (salon) on delete cascade,
  partie text not null,
  primary key (salon, partie)
);

create table if not exists internal.vocaux_reglages (
  joueur text primary key check (joueur ~ '^[0-9]{17,20}$'),
  -- null : « Vocal de … », au pseudo du jour.
  nom text check (nom is null or char_length(nom) between 1 and 20),
  places smallint not null default 0,
  le timestamptz not null default now(),
  -- Son dernier appel au clan : en rouvrant un vocal, il ne repart pas de zéro.
  appele_le timestamptz
);

-- Contre le double clic : un vocal en cours d'ouverture.
create table if not exists internal.vocaux_ouvertures (
  joueur text primary key check (joueur ~ '^[0-9]{17,20}$'),
  le timestamptz not null default now()
);

create table if not exists internal.vocaux_cherche (
  joueur text primary key check (joueur ~ '^[0-9]{17,20}$'),
  nom text not null check (char_length(nom) between 1 and 32),
  depuis timestamptz not null default now()
);

create table if not exists internal.vocaux_tableau (
  id boolean primary key default true check (id),
  signature text check (signature is null or char_length(signature) <= 64)
);
insert into internal.vocaux_tableau (id) values (true) on conflict (id) do nothing;

do $tables$
declare
  t text;
begin
  foreach t in array array['vocaux_crees', 'vocaux_presences', 'vocaux_demandes', 'vocaux_essais', 'vocaux_fetes', 'vocaux_reglages', 'vocaux_ouvertures', 'vocaux_cherche', 'vocaux_tableau'] loop
    execute format('alter table internal.%I enable row level security', t);
    execute format('revoke all on table internal.%I from public, anon, authenticated', t);
  end loop;
end $tables$;

-- Un vocal tel que la fonction le lit. Le code n'en sort que pour son propriétaire (vocal_lire).
create or replace function internal.vocal_json(v internal.vocaux_crees) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'salon', v.salon, 'proprietaire', v.proprietaire, 'pseudo', v.pseudo, 'nom', v.nom, 'places', v.places, 'acces', v.acces,
    'invites', to_jsonb(v.invites), 'coupes', v.coupes, 'message', v.message, 'signature', v.signature,
    'presents', coalesce((select jsonb_agg(p.joueur order by p.premier, p.joueur) from internal.vocaux_presences p where p.salon = v.salon and p.present), '[]'::jsonb));
$$;

-- Tout ce que montrent les panneaux : les vocaux ouverts, ceux qui cherchent une équipe, et ce que le panneau montre déjà.
create or replace function public.vocaux_etat() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true,
    'vocaux', coalesce((select jsonb_agg(internal.vocal_json(v) order by v.cree_le, v.salon) from internal.vocaux_crees v where v.ferme_le is null), '[]'::jsonb),
    'cherchent', coalesce((select jsonb_agg(jsonb_build_object('joueur', c.joueur, 'nom', c.nom) order by c.depuis, c.joueur)
      from (select * from internal.vocaux_cherche x where x.depuis > now() - interval '1 hour' order by x.depuis, x.joueur limit 25) c), '[]'::jsonb),
    'signature', (select t.signature from internal.vocaux_tableau t where t.id),
    'soirees', exists (select 1 from internal.vocaux_crees v where v.ferme_le is not null));
$$;

create or replace function public.vocaux_tableau_noter(p_signature text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.vocaux_tableau t set signature = p_signature where t.id;
  return jsonb_build_object('ok', true);
end $$;

-- { ok, vocal, code } : ce vocal, avec son code.
create or replace function public.vocal_lire(p_salon text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('ok', true, 'vocal', internal.vocal_json(v), 'code', v.code) from internal.vocaux_crees v where v.salon = p_salon and v.ferme_le is null),
    jsonb_build_object('ok', false, 'error', 'parti'));
$$;

-- { ok, salon, reglages } : le vocal qu'il a déjà, et ses réglages de la dernière fois ; null s'il n'en a jamais ouvert.
create or replace function public.vocal_avant(p_joueur text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true,
    'salon', (select v.salon from internal.vocaux_crees v where v.proprietaire = p_joueur and v.ferme_le is null),
    'reglages', (select jsonb_build_object('nom', r.nom, 'places', r.places) from internal.vocaux_reglages r where r.joueur = p_joueur));
$$;

-- Réserve l'ouverture. Refus : deja (avec son salon), en_cours, complet.
create or replace function public.vocal_reserver(p_joueur text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_salon text;
begin
  if p_joueur is null or p_joueur !~ '^[0-9]{17,20}$' then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  select v.salon into v_salon from internal.vocaux_crees v where v.proprietaire = p_joueur and v.ferme_le is null;
  if v_salon is not null then return jsonb_build_object('ok', false, 'error', 'deja', 'salon', v_salon); end if;
  delete from internal.vocaux_ouvertures o where o.le < now() - interval '1 minute';
  if (select count(*) from internal.vocaux_crees v where v.ferme_le is null) + (select count(*) from internal.vocaux_ouvertures) >= 25 then
    return jsonb_build_object('ok', false, 'error', 'complet');
  end if;
  insert into internal.vocaux_ouvertures (joueur) values (p_joueur) on conflict (joueur) do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'en_cours'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Note le salon que Discord vient d'ouvrir, ou rend la réservation s'il n'a pas pu (p_salon null).
create or replace function public.vocal_ouvrir(p_joueur text, p_pseudo text, p_salon text, p_nom text, p_places integer, p_choisi text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
begin
  delete from internal.vocaux_ouvertures o where o.joueur = p_joueur;
  if p_salon is null then return jsonb_build_object('ok', true); end if;
  insert into internal.vocaux_crees (salon, proprietaire, pseudo, nom, places) values (p_salon, p_joueur, left(p_pseudo, 32), left(p_nom, 45), coalesce(p_places, 0))
  on conflict do nothing returning * into v;
  if v.salon is null then return jsonb_build_object('ok', false, 'error', 'deja'); end if;
  insert into internal.vocaux_reglages (joueur, nom, places) values (p_joueur, p_choisi, coalesce(p_places, 0))
  on conflict (joueur) do update set nom = excluded.nom, places = excluded.places, le = now();
  delete from internal.vocaux_reglages r where r.le < now() - interval '1 year';
  delete from internal.vocaux_cherche c where c.joueur = p_joueur;
  return jsonb_build_object('ok', true, 'vocal', internal.vocal_json(v));
end $$;

-- Change ce que p_champs nomme, rien d'autre : nom (et `choisi`, le nom à retenir), places, acces, code, coupes, message,
-- signature, statut_mis, et inviter ou retirer, des listes de joueurs. Rend le vocal. Refus : parti, invalid_request.
create or replace function public.vocal_regler(p_salon text, p_champs jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
  v_inviter text[];
  v_retirer text[];
begin
  if p_champs is null or jsonb_typeof(p_champs) <> 'object' then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  select * into v from internal.vocaux_crees x where x.salon = p_salon and x.ferme_le is null for update;
  if v.salon is null then return jsonb_build_object('ok', false, 'error', 'parti'); end if;
  select coalesce(array_agg(e), '{}') into v_inviter from jsonb_array_elements_text(coalesce(p_champs -> 'inviter', '[]'::jsonb)) e where e ~ '^[0-9]{17,20}$';
  select coalesce(array_agg(e), '{}') into v_retirer from jsonb_array_elements_text(coalesce(p_champs -> 'retirer', '[]'::jsonb)) e;
  update internal.vocaux_crees x set
    nom = coalesce(left(p_champs ->> 'nom', 45), x.nom),
    places = coalesce((p_champs ->> 'places')::smallint, x.places),
    acces = coalesce((p_champs ->> 'acces')::smallint, x.acces),
    code = case when p_champs ? 'code' then p_champs ->> 'code' else x.code end,
    coupes = coalesce(p_champs -> 'coupes', x.coupes) - v_retirer,
    message = coalesce(p_champs ->> 'message', x.message),
    signature = case when p_champs ? 'signature' then p_champs ->> 'signature' else x.signature end,
    statut_mis = coalesce((p_champs ->> 'statut_mis')::boolean, x.statut_mis),
    invites = (select coalesce(array_agg(i.joueur), '{}') from (
      select distinct j.joueur from unnest(x.invites || v_inviter) j (joueur) where j.joueur <> all (v_retirer) limit 50) i)
  where x.salon = p_salon returning * into v;
  if p_champs ? 'choisi' then
    insert into internal.vocaux_reglages (joueur, nom, places) values (v.proprietaire, p_champs ->> 'choisi', v.places)
    on conflict (joueur) do update set nom = excluded.nom, places = excluded.places, le = now();
  end if;
  if cardinality(v_inviter) > 0 then
    delete from internal.vocaux_demandes d where d.salon = p_salon and d.joueur = any (v_inviter);
    delete from internal.vocaux_cherche c where c.joueur = any (v_inviter);
  end if;
  return jsonb_build_object('ok', true, 'vocal', internal.vocal_json(v));
end $$;

-- Une demande à la fois par joueur et par vocal ; refusée, elle se refait dix minutes après. Refus : parti, deja, refusee.
create or replace function public.vocal_demander(p_salon text, p_joueur text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
  v_avant internal.vocaux_demandes;
begin
  select * into v from internal.vocaux_crees x where x.salon = p_salon and x.ferme_le is null;
  if v.salon is null then return jsonb_build_object('ok', false, 'error', 'parti'); end if;
  if v.acces = 0 or p_joueur = v.proprietaire or p_joueur = any (v.invites) then return jsonb_build_object('ok', true, 'entre', true, 'vocal', internal.vocal_json(v)); end if;
  select * into v_avant from internal.vocaux_demandes d where d.salon = p_salon and d.joueur = p_joueur for update;
  if v_avant.refusee and v_avant.le > now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'error', 'refusee', 'vocal', internal.vocal_json(v)); end if;
  if not v_avant.refusee and v_avant.le > now() - interval '5 minutes' then return jsonb_build_object('ok', false, 'error', 'deja', 'vocal', internal.vocal_json(v)); end if;
  insert into internal.vocaux_demandes (salon, joueur) values (p_salon, p_joueur) on conflict (salon, joueur) do update set refusee = false, le = now();
  return jsonb_build_object('ok', true, 'entre', false, 'vocal', internal.vocal_json(v));
end $$;

create or replace function public.vocal_refuser(p_salon text, p_joueur text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.vocaux_demandes d set refusee = true, le = now() where d.salon = p_salon and d.joueur = p_joueur;
  return jsonb_build_object('ok', found);
end $$;

-- { ok, bon } : sans accent ni majuscule, cinq essais par dix minutes. Refus : parti, trop.
create or replace function public.vocal_code(p_salon text, p_joueur text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
  v_bon boolean;
begin
  select * into v from internal.vocaux_crees x where x.salon = p_salon and x.ferme_le is null for update;
  if v.salon is null then return jsonb_build_object('ok', false, 'error', 'parti'); end if;
  if (select count(*) from internal.vocaux_essais e where e.salon = p_salon and e.joueur = p_joueur and e.le > now() - interval '10 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'trop', 'vocal', internal.vocal_json(v));
  end if;
  v_bon := v.acces = 2 and coalesce(internal.vocal_plat(p_code) = internal.vocal_plat(v.code), false);
  if not v_bon then insert into internal.vocaux_essais (salon, joueur) values (p_salon, p_joueur); end if;
  return jsonb_build_object('ok', true, 'bon', v_bon, 'vocal', internal.vocal_json(v));
end $$;

-- Un code comme on le dit à voix haute : sans accent, sans majuscule, sans espace autour.
create or replace function internal.vocal_plat(p_code text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(regexp_replace(lower(normalize(trim(p_code), nfd)), '[\u0300-\u036f]', '', 'g'), '');
$$;

-- L'appel au clan : le même frein que celui du site (internal.discord_ping_state), un par membre toutes les dix minutes, un
-- pour tout le clan toutes les deux. Refus : parti, ferme, attends.
create or replace function public.vocal_appeler(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
  v_user uuid;
begin
  -- Le réglage d'abord, comme l'appel du site : deux appels ensemble passent l'un après l'autre.
  perform 1 from internal.discord_calls c where c.id for update;
  select * into v from internal.vocaux_crees x where x.salon = p_salon and x.ferme_le is null for update;
  if v.salon is null then return jsonb_build_object('ok', false, 'error', 'parti'); end if;
  if v.acces <> 0 then return jsonb_build_object('ok', false, 'error', 'ferme'); end if;
  select l.user_id into v_user from public.private_links l where l.discord_id = v.proprietaire;
  if v.appele_le > now() - interval '10 minutes'
    or exists (select 1 from internal.vocaux_reglages r where r.joueur = v.proprietaire and r.appele_le > now() - interval '10 minutes')
    or exists (select 1 from internal.discord_member_pings m where m.user_id = v_user and m.pinged_at > now() - interval '10 minutes')
    or exists (select 1 from internal.discord_calls c where c.id and c.last_ping_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', false, 'error', 'attends');
  end if;
  update internal.vocaux_crees x set appele_le = now() where x.salon = p_salon;
  update internal.vocaux_reglages r set appele_le = now() where r.joueur = v.proprietaire;
  update internal.discord_calls c set last_ping_at = now() where c.id;
  if v_user is not null then
    insert into internal.discord_member_pings (user_id, pinged_at) values (v_user, now()) on conflict (user_id) do update set pinged_at = now();
  end if;
  return jsonb_build_object('ok', true, 'vocal', internal.vocal_json(v));
end $$;

create or replace function public.vocaux_chercher(p_joueur text, p_nom text, p_cherche boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from internal.vocaux_cherche c where c.joueur = p_joueur or c.depuis < now() - interval '1 hour';
  if p_cherche then insert into internal.vocaux_cherche (joueur, nom) values (p_joueur, left(p_nom, 32)); end if;
  return public.vocaux_etat();
end $$;

-- Un relevé des vocaux. p_presents : { salon: [joueurs] } ; p_salons : tous les salons du serveur, pour oublier un vocal effacé
-- à la main. Rend `effacer` (vides à deux relevés de suite, ouverts depuis trois minutes) et `dire` (le premier vient d'arriver).
create or replace function public.vocaux_presents(p_presents jsonb, p_salons text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_effacer jsonb;
  v_dire jsonb;
begin
  if p_presents is null or jsonb_typeof(p_presents) <> 'object' or p_salons is null or cardinality(p_salons) = 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.vocaux_crees v set ferme_le = now() where v.ferme_le is null and v.cree_le < now() - interval '1 minute' and v.salon <> all (p_salons);
  update internal.vocaux_presences p set present = false
  where p.present and not exists (select 1 from jsonb_array_elements_text(coalesce(p_presents -> p.salon, '[]'::jsonb)) j where j = p.joueur);
  insert into internal.vocaux_presences (salon, joueur)
  select v.salon, j.joueur from internal.vocaux_crees v cross join lateral jsonb_array_elements_text(coalesce(p_presents -> v.salon, '[]'::jsonb)) j (joueur)
  where v.ferme_le is null and j.joueur ~ '^[0-9]{17,20}$'
  on conflict (salon, joueur) do update set present = true, dernier = now();
  update internal.vocaux_crees v set
    vides = case when q.la then 0 else least(v.vides + 1, 100) end,
    statut_mis = v.statut_mis and q.la
  from (select x.salon, exists (select 1 from internal.vocaux_presences p where p.salon = x.salon and p.present) as la from internal.vocaux_crees x where x.ferme_le is null) q
  where v.salon = q.salon;
  select coalesce(jsonb_agg(v.salon), '[]'::jsonb) into v_effacer from internal.vocaux_crees v where v.ferme_le is null and v.vides >= 2 and v.cree_le < now() - interval '3 minutes';
  select coalesce(jsonb_agg(v.salon), '[]'::jsonb) into v_dire from internal.vocaux_crees v where v.ferme_le is null and v.vides = 0 and not v.statut_mis;
  return jsonb_build_object('ok', true, 'effacer', v_effacer, 'dire', v_dire);
end $$;

-- Le salon n'existe plus. La ligne reste jusqu'au bilan de la soirée.
create or replace function public.vocal_fermer(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.vocaux_crees v set ferme_le = now() where v.salon = p_salon and v.ferme_le is null;
  return jsonb_build_object('ok', true);
end $$;

-- Les parties du clan où deux présents au moins de ce vocal ont joué ensemble, pendant qu'ils y étaient.
create or replace function internal.vocal_parties(p_salon text) returns table (partie text, gagnee boolean, notee_le timestamptz, joueurs text[])
language sql stable set search_path = public, pg_temp as $$
  with eux as (
    select p.joueur, p.premier, p.dernier, l.openfront_hash as empreinte
    from internal.vocaux_presences p join public.private_links l on l.discord_id = p.joueur
    where p.salon = p_salon and l.openfront_hash is not null
  ), toutes as (
    select v.partie, true as gagnee, v.debut, v.notee_le, pr.empreinte from internal.stateres_victoires v join internal.stateres_presences pr on pr.partie = v.partie where pr.empreinte in (select e.empreinte from eux e)
    union all
    select s.partie, false, s.debut, s.notee_le, pr.empreinte from internal.sentier_parties s join internal.sentier_presences pr on pr.partie = s.partie where pr.empreinte in (select e.empreinte from eux e)
  )
  select t.partie, bool_or(t.gagnee), min(t.notee_le), array_agg(distinct e.joueur)
  from toutes t join eux e on e.empreinte = t.empreinte and t.debut <= e.dernier and t.notee_le >= e.premier
  group by t.partie having count(distinct e.joueur) >= 2;
$$;

-- { ok, fete } : une victoire à fêter dans un vocal, notée depuis moins de trente minutes, une fois chacune. null : aucune.
create or replace function public.vocaux_feter() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  f record;
begin
  select v.salon, v.proprietaire, p.partie, p.joueurs into f
  from internal.vocaux_crees v cross join lateral internal.vocal_parties(v.salon) p
  where v.ferme_le is null and p.gagnee and p.notee_le > now() - interval '30 minutes'
    and not exists (select 1 from internal.vocaux_fetes x where x.salon = v.salon and x.partie = p.partie)
  order by p.notee_le limit 1;
  if f.salon is null then return jsonb_build_object('ok', true, 'fete', null); end if;
  insert into internal.vocaux_fetes (salon, partie) values (f.salon, f.partie) on conflict do nothing;
  return jsonb_build_object('ok', true, 'fete', case when found then jsonb_build_object('salon', f.salon, 'proprietaire', f.proprietaire, 'joueurs', to_jsonb(f.joueurs)) end);
end $$;

-- { ok, soiree } : un vocal effacé depuis un quart d'heure, le temps que sa dernière partie soit notée. Le rendre, c'est oublier
-- le vocal et ses présents. null : aucun, ou une soirée où personne n'a joué ensemble (oubliée sans rien dire).
create or replace function public.vocaux_soiree() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v internal.vocaux_crees;
  v_soiree jsonb;
begin
  select * into v from internal.vocaux_crees x where x.ferme_le < now() - interval '15 minutes' order by x.ferme_le limit 1 for update skip locked;
  if v.salon is null then return jsonb_build_object('ok', true, 'soiree', null); end if;
  select jsonb_build_object('nom', v.nom, 'proprietaire', v.proprietaire, 'parties', count(*), 'victoires', count(*) filter (where p.gagnee),
    'joueurs', (select jsonb_agg(j.joueur order by j.n desc, j.joueur) from (
      select u.joueur, count(*) as n from internal.vocal_parties(v.salon) q cross join lateral unnest(q.joueurs) u (joueur) group by u.joueur) j))
  into v_soiree from internal.vocal_parties(v.salon) p having count(*) > 0;
  delete from internal.vocaux_crees x where x.salon = v.salon;
  return jsonb_build_object('ok', true, 'soiree', v_soiree);
end $$;

do $droits$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('vocaux_etat', 'vocaux_tableau_noter', 'vocal_lire', 'vocal_avant', 'vocal_reserver', 'vocal_ouvrir', 'vocal_regler', 'vocal_demander',
      'vocal_refuser', 'vocal_code', 'vocal_appeler', 'vocaux_chercher', 'vocaux_presents', 'vocal_fermer', 'vocaux_feter', 'vocaux_soiree'))
      or (n.nspname = 'internal' and p.proname in ('vocal_json', 'vocal_plat', 'vocal_parties')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like 'internal.%' then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $droits$;
