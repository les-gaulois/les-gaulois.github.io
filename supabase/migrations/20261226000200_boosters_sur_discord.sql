-- Les boosters de loterie sur Discord (26 décembre 2026, demande du pilote, maquette validée : « Oui, construis-les »).
-- Détail : docs/direction/28-2-les-boosters-sur-discord.md. Le robot : supabase/functions/code-discord/boosters.ts.
--
-- CE QUE CETTE MIGRATION AJOUTE, sans toucher à aucune donnée ni à aucune fonction existante :
-- 1. internal.rappels_discord : les membres qui ont demandé le message privé du lundi (« Me prévenir en privé »), et le
--    dernier tirage traité pour chacun. La ligne part avec « Ne plus me prévenir », et avec le compte.
-- 2. internal.rappels_reglages : l'adresse où réveiller le robot, notée par le robot lui-même au premier « Me prévenir ».
-- 3. public.discord_boosters(discord, ouvrir) : les boosters de la semaine du membre lié à ce Discord ; avec `ouvrir`, ouvre
--    d'abord le plus ancien. Mêmes règles, mêmes chances et même verrou que public.ouvrir_booster_loterie.
-- 4. public.discord_rappel(discord, actif, réveil) : demande ou arrête le message privé.
-- 5. public.rappels_a_envoyer(nombre) : le lundi de 19 h à minuit, heure de Paris, les prochains membres à prévenir. Un membre
--    rendu ici est noté aussitôt : il n'est jamais prévenu deux fois pour le même tirage. Qui n'a ni booster ni palier du
--    pass à ouvrir est noté sans être rendu : rien ne part.
-- 6. public.rappel_rendu(discord, résultat) : après un envoi raté. « ferme » (messages privés fermés) arrête le rappel ;
--    « echec » (rien n'est parti) permet deux autres essais le même soir.
-- 7. Une tâche pg_cron, « gal-rappels », le lundi soir : elle ne réveille le robot que s'il reste quelqu'un à prévenir.
-- Les quatre fonctions publiques ne se lancent qu'avec la clé de service, celle du robot, qui tient le numéro Discord d'un
-- clic signé par Discord. Aucun statère n'est créé ni pris. Rejouée, la migration se remplace par la même.

/* ---------- Les tables ---------- */

create table if not exists internal.rappels_discord (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  depuis timestamptz not null default now(),
  -- Le tirage dont le message est parti, ou n'avait rien à dire ; null : aucun encore.
  tirage date,
  -- Les envois ratés, et le tirage dont ils sont.
  echecs integer not null default 0 check (echecs >= 0),
  echecs_tirage date
);
create table if not exists internal.rappels_reglages (
  id boolean primary key default true check (id),
  reveil_url text check (reveil_url ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/rappels/tic$')
);
alter table internal.rappels_discord enable row level security;
alter table internal.rappels_reglages enable row level security;
revoke all on table internal.rappels_discord from public, anon, authenticated;
revoke all on table internal.rappels_reglages from public, anon, authenticated;

/* ---------- Les calculs ---------- */

-- Le compte lié à ce Discord, s'il peut ouvrir des boosters ; sinon l'un des refus de internal.village_acheteur, ou no_account.
create or replace function internal.discord_joueur(p_discord_id text) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_status public.member_status;
begin
  if p_discord_id is null or p_discord_id !~ '^[0-9]{17,20}$' then perform internal.fail('invalid_request'); end if;
  select l.user_id, p.status into v_uid, v_status
  from public.private_links l join public.profiles p on p.user_id = l.user_id
  where l.discord_id = p_discord_id;
  if v_uid is null then perform internal.fail('no_account'); end if;
  if v_status = 'suspended' then perform internal.fail('suspended'); end if;
  if v_status <> 'validated' then perform internal.fail('not_validated'); end if;
  if not exists (select 1 from internal.gaulois g where g.user_id = v_uid) then perform internal.fail('no_gaulois'); end if;
  return v_uid;
end $$;

-- Les paliers du pass atteints et pas encore pris, de la saison montrée et de celle d'avant tant qu'elle se prend encore.
create or replace function internal.paliers_a_prendre(p_user uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_jour date := internal.sentier_jour(now());
begin
  -- Pendant un essai du mode GOD, aucun palier ne se prend.
  if exists (select 1 from internal.village_god d where d.user_id = p_user) then return 0; end if;
  perform internal.sentier_regler(p_user);
  return (
    select count(*)::integer
    from internal.sentier_saisons s
    join internal.sentier_paliers p on p.saison = s.saison
    where s.saison in (internal.sentier_saison_montree(v_jour), internal.sentier_saison_d_avant(v_jour))
      and p.palier <= least(s.paliers, internal.sentier_pas(p_user, s.saison) / s.pas_par_palier)
      and not exists (select 1 from internal.sentier_pris x where x.user_id = p_user and x.saison = s.saison and x.palier = p.palier)
  );
end $$;

-- Le message part le lundi, de 19 h à minuit, heure de Paris.
create or replace function internal.rappels_ouverts(p_at timestamptz default now()) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select extract(isodow from l.ici) = 1 and l.ici::time >= time '19:00'
  from (select p_at at time zone 'Europe/Paris' as ici) l
$$;

revoke all on function internal.discord_joueur(text) from public, anon, authenticated;
revoke all on function internal.paliers_a_prendre(uuid) from public, anon, authenticated;
revoke all on function internal.rappels_ouverts(timestamptz) from public, anon, authenticated;

/* ---------- Le panneau ---------- */

-- { ok: true, tirage, ouvert: true | false, boosters: [{ jour, ouvert, billets, ticket_or }], or_billets, rappel }.
-- `ouvert` : un booster vient d'être ouvert. Refus : ceux de internal.discord_joueur.
create or replace function public.discord_boosters(p_discord_id text, p_ouvrir boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_tirage date;
  v_jour date;
  v_ouvert boolean := false;
  v_detail text;
begin
  begin
    v_uid := internal.discord_joueur(p_discord_id);
    -- Les mêmes verrous, dans le même ordre, que ouvrir_booster_loterie : rien ne s'ouvre pendant le tirage.
    perform pg_advisory_xact_lock_shared(hashtext('gal_loterie'), 0);
    perform internal.village_verrou(v_uid);
    v_tirage := internal.loterie_tirage_a_venir();
    perform internal.crediter_stateres(v_uid);
    perform internal.loterie_noter_boosters(v_uid, v_tirage - 7, least(v_tirage - 1, internal.sentier_jour(now())));
    if p_ouvrir then
      select b.jour into v_jour from internal.loterie_boosters b
      where b.user_id = v_uid and b.tirage = v_tirage and b.ouvert_le is null
      order by b.jour limit 1;
      if v_jour is not null then v_ouvert := internal.loterie_ouvrir(v_uid, v_jour, true); end if;
    end if;
    return jsonb_build_object(
      'ok', true,
      'tirage', v_tirage,
      'ouvert', v_ouvert,
      'boosters', internal.loterie_boosters_json(v_uid, v_tirage),
      'or_billets', internal.loterie_or_billets(),
      'rappel', exists (select 1 from internal.rappels_discord r where r.user_id = v_uid)
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- { ok: true, actif, deja } : `deja`, rien n'a changé. Arrêter marche toujours, même pour un compte qui n'est plus validé.
create or replace function public.discord_rappel(p_discord_id text, p_actif boolean, p_reveil text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_n integer;
  v_detail text;
begin
  if p_discord_id is null or p_discord_id !~ '^[0-9]{17,20}$' or p_actif is null then return internal.error_json('invalid_request', ''); end if;
  if not p_actif then
    delete from internal.rappels_discord r using public.private_links l where l.user_id = r.user_id and l.discord_id = p_discord_id;
    get diagnostics v_n = row_count;
    return jsonb_build_object('ok', true, 'actif', false, 'deja', v_n = 0);
  end if;
  begin
    v_uid := internal.discord_joueur(p_discord_id);
    if p_reveil ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/rappels/tic$' then
      insert into internal.rappels_reglages (id, reveil_url) values (true, p_reveil)
      on conflict (id) do update set reveil_url = excluded.reveil_url where internal.rappels_reglages.reveil_url is distinct from excluded.reveil_url;
    end if;
    -- Qui s'inscrit un lundi soir est déjà devant ses boosters : son premier message part la semaine d'après. Qui arrête
    -- puis reprend ne reçoit donc jamais deux messages pour le même tirage.
    insert into internal.rappels_discord (user_id, tirage)
    values (v_uid, case when internal.rappels_ouverts() then internal.loterie_tirage_a_venir() end)
    on conflict (user_id) do nothing;
    get diagnostics v_n = row_count;
    return jsonb_build_object('ok', true, 'actif', true, 'deja', v_n = 0);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Le message du lundi ---------- */

-- { ok: true, tirage, rappels: [{ discord, boosters, paliers, tenue }], reste }. `reste` : il en reste à regarder.
create or replace function public.rappels_a_envoyer(p_nombre integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tirage date := internal.loterie_tirage_a_venir();
  v_rappels jsonb := '[]'::jsonb;
  v_boosters integer;
  v_paliers integer;
  r record;
begin
  if p_nombre is null or p_nombre < 1 or p_nombre > 20 then return internal.error_json('invalid_request', ''); end if;
  if not internal.rappels_ouverts() then return jsonb_build_object('ok', true, 'tirage', v_tirage, 'rappels', v_rappels, 'reste', false); end if;
  for r in
    select x.user_id, x.tirage, l.discord_id
    from internal.rappels_discord x
    join public.private_links l on l.user_id = x.user_id and l.discord_id is not null
    join public.profiles p on p.user_id = x.user_id and p.status = 'validated'
    join internal.gaulois g on g.user_id = x.user_id
    where x.tirage is distinct from v_tirage
    -- Dans l'ordre des comptes, comme la tâche qui note les boosters de tous : les deux ne se bloquent pas.
    order by x.user_id
    limit 20
    for update of x skip locked
  loop
    exit when jsonb_array_length(v_rappels) >= p_nombre;
    update internal.rappels_discord x set tirage = v_tirage where x.user_id = r.user_id;
    begin
      perform internal.crediter_stateres(r.user_id);
      perform internal.loterie_noter_boosters(r.user_id, v_tirage - 7, least(v_tirage - 1, internal.sentier_jour(now())));
      select count(*)::integer into v_boosters from internal.loterie_boosters b where b.user_id = r.user_id and b.tirage = v_tirage and b.ouvert_le is null;
      v_paliers := internal.paliers_a_prendre(r.user_id);
    exception
    when deadlock_detected or lock_not_available or serialization_failure then
      -- Un croisement passager : ce compte sera repris à la minute suivante.
      update internal.rappels_discord x set tirage = r.tirage where x.user_id = r.user_id;
      continue;
    when others then
      -- Un compte illisible ne retient pas les autres : rien ne lui part cette semaine.
      raise warning 'rappel du lundi : un compte illisible (%)', sqlstate;
      continue;
    end;
    if v_boosters + v_paliers > 0 then
      v_rappels := v_rappels || jsonb_build_object('discord', r.discord_id, 'boosters', v_boosters, 'paliers', v_paliers, 'tenue', (select m.tenue from internal.gaulois_montre(r.user_id) m));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'tirage', v_tirage, 'rappels', v_rappels, 'reste', internal.rappels_restants());
end $$;

-- Après un envoi raté. Trois essais en tout pour un même tirage ; un autre tirage repart de zéro.
create or replace function public.rappel_rendu(p_discord_id text, p_resultat text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tirage date := internal.loterie_tirage_a_venir();
begin
  if p_discord_id is null or p_discord_id !~ '^[0-9]{17,20}$' or p_resultat is null or p_resultat not in ('ferme', 'echec') then
    return internal.error_json('invalid_request', '');
  end if;
  if p_resultat = 'ferme' then
    delete from internal.rappels_discord r using public.private_links l where l.user_id = r.user_id and l.discord_id = p_discord_id;
  else
    update internal.rappels_discord r set
      echecs = case when r.echecs_tirage = v_tirage then r.echecs + 1 else 1 end,
      echecs_tirage = v_tirage,
      tirage = case when r.echecs_tirage = v_tirage and r.echecs >= 2 then r.tirage end
    from public.private_links l
    where l.user_id = r.user_id and l.discord_id = p_discord_id and r.tirage = v_tirage;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Reste-t-il quelqu'un à prévenir ce soir ?
create or replace function internal.rappels_restants() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select internal.rappels_ouverts() and exists (
    select 1 from internal.rappels_discord x
    join public.private_links l on l.user_id = x.user_id and l.discord_id is not null
    join public.profiles p on p.user_id = x.user_id and p.status = 'validated'
    join internal.gaulois g on g.user_id = x.user_id
    where x.tirage is distinct from internal.loterie_tirage_a_venir())
$$;

create or replace function internal.rappels_reveil() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
begin
  if not internal.rappels_restants() then return; end if;
  select g.reveil_url into v_url from internal.rappels_reglages g where g.id;
  if v_url is null then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 30000);
end $$;

revoke all on function internal.rappels_restants() from public, anon, authenticated;
revoke all on function internal.rappels_reveil() from public, anon, authenticated;
revoke all on function public.discord_boosters(text, boolean) from public, anon, authenticated;
revoke all on function public.discord_rappel(text, boolean, text) from public, anon, authenticated;
revoke all on function public.rappels_a_envoyer(integer) from public, anon, authenticated;
revoke all on function public.rappel_rendu(text, text) from public, anon, authenticated;
grant execute on function public.discord_boosters(text, boolean) to service_role;
grant execute on function public.discord_rappel(text, boolean, text) to service_role;
grant execute on function public.rappels_a_envoyer(integer) to service_role;
grant execute on function public.rappel_rendu(text, text) to service_role;

-- Le lundi, chaque minute de 17 h à 22 h 59 UTC : 19 h à minuit à Paris, l'été comme l'hiver ; internal.rappels_ouverts tranche.
do $cron$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('gal-rappels', '* 17-22 * * 1', 'select internal.rappels_reveil()');
  end if;
end $cron$;

notify pgrst, 'reload schema';
