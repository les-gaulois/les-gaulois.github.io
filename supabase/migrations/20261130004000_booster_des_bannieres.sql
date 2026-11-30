-- Le booster des bannières de la boutique (30 novembre 2026). Le pilote, sur les 40 bannières de la boutique, qui n'avaient
-- pas de booster alors que la boutique doit partir : « Oui, une maquette », puis « Nouveau booster, doubles au marché », et
-- devant la maquette (Artifact TyNNTWS1LadWkH7oiHs7yr) : « Oui, construis-le ». Les mêmes règles que les boosters des cadres et
-- des effets (20261130000100) et leur marché (20261130000200), avec un troisième genre, 'banniere' :
-- - 400 statères, les chances du booster surprise, puis une des 40 bannières de la boutique de la rareté tirée (10 communes,
--   10 peu communes, 10 épiques, 5 mystiques, 5 légendaires : 580 statères en moyenne aux prix d'aujourd'hui, ceux d'une
--   bannière de la rareté). Jamais un des 20 trésors : ils restent au seul booster des bannières de 20261116000100, appelé
--   « Booster des trésors » à l'écran, jamais au marché (internal.cosmetique_rarete ne les connaît pas).
-- - Le premier exemplaire va à la collection (internal.gaulois_bannieres), les suivants aux doubles
--   (internal.cosmetiques_doubles), seuls vendus au marché, au plus au prix d'une bannière de leur rareté.
-- - Au journal des statères, « fanion/<id> » (nature 'pochette') : « banniere/<id> » prendrait un booster des trésors gagné à
--   la loterie et serait annoncé comme un trésor. Le robot des achats saute ces ouvertures.
--
-- La contrainte du genre des doubles est remplacée par la même avec 'banniere' (aucune ligne touchée). Huit fonctions
-- remplacées, chacune depuis sa dernière version, avec la seule branche des bannières : internal.cosmetique_rarete,
-- internal.cosmetique_possede, internal.cosmetique_donner, internal.booster_cosmetiques_tirer, public.get_boosters_cosmetiques,
-- public.ouvrir_booster_cosmetique (20261130000100), internal.marche_est_cosmetique et internal.marche_exemplaires
-- (20261130000200). Les droits ne changent pas. Rejouée, elle ne change plus rien.

/* ---------- Le genre des doubles ---------- */

alter table internal.cosmetiques_doubles drop constraint if exists cosmetiques_doubles_genre_check;
alter table internal.cosmetiques_doubles add constraint cosmetiques_doubles_genre_check check (genre in ('cadre', 'carte', 'banniere'));

/* ---------- Ce que le booster et le marché savent d'une bannière ---------- */

create or replace function internal.cosmetique_rarete(p_genre text, p_chose text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_genre
    when 'cadre' then (select c.rarete from internal.cadres c where c.cadre = p_chose)
    when 'carte' then (select c.rarete from internal.cartes c where c.finition = p_chose)
    when 'banniere' then (select b.rarete from internal.bannieres b where b.banniere = p_chose and not b.pochette)
  end
$$;

create or replace function internal.cosmetique_possede(p_user uuid, p_genre text, p_chose text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_genre
    when 'cadre' then exists (select 1 from internal.gaulois_cadres g where g.user_id = p_user and g.cadre = p_chose)
    when 'carte' then exists (select 1 from internal.gaulois_cartes g where g.user_id = p_user and g.finition = p_chose)
    when 'banniere' then exists (select 1 from internal.gaulois_bannieres g where g.user_id = p_user and g.banniere = p_chose)
    else false
  end
$$;

create or replace function internal.cosmetique_donner(p_user uuid, p_genre text, p_chose text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if internal.cosmetique_rarete(p_genre, p_chose) is null then perform internal.fail('chose_inconnue'); end if;
  if p_genre = 'cadre' then
    insert into internal.gaulois_cadres (user_id, cadre) values (p_user, p_chose) on conflict (user_id, cadre) do nothing;
  elsif p_genre = 'carte' then
    insert into internal.gaulois_cartes (user_id, finition) values (p_user, p_chose) on conflict (user_id, finition) do nothing;
  else
    insert into internal.gaulois_bannieres (user_id, banniere) values (p_user, p_chose) on conflict (user_id, banniere) do nothing;
  end if;
  if found then return false; end if;
  insert into internal.cosmetiques_doubles as d (user_id, genre, chose, quantite) values (p_user, p_genre, p_chose, 1)
  on conflict (user_id, genre, chose) do update set quantite = d.quantite + 1, acquis_le = now();
  return true;
end $$;

create or replace function internal.marche_est_cosmetique(p_emplacement text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_emplacement in ('cadre', 'carte', 'banniere'), false)
$$;

create or replace function internal.marche_exemplaires(p_emplacement text, p_objet text) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then
      (select count(*) from (
          select g.user_id from internal.gaulois_cadres g where p_emplacement = 'cadre' and g.cadre = p_objet
          union all
          select g.user_id from internal.gaulois_cartes g where p_emplacement = 'carte' and g.finition = p_objet
          union all
          select g.user_id from internal.gaulois_bannieres g where p_emplacement = 'banniere' and g.banniere = p_objet
        ) x
        join public.profiles p on p.user_id = x.user_id and p.status = 'validated'
        where not exists (select 1 from internal.village_god gd where gd.user_id = x.user_id))
      + coalesce((select sum(d.quantite) from internal.cosmetiques_doubles d
                  join public.profiles p on p.user_id = d.user_id and p.status = 'validated'
                  where d.genre = p_emplacement and d.chose = p_objet
                    and not exists (select 1 from internal.village_god gd where gd.user_id = d.user_id)), 0)
    else coalesce((select sum(i.quantite) from internal.gaulois_inventaire i
                   join public.profiles p on p.user_id = i.user_id and p.status = 'validated'
                   where i.emplacement = p_emplacement and i.objet = p_objet
                     and not exists (select 1 from internal.village_god g where g.user_id = i.user_id)), 0)
  end
$$;

/* ---------- Le booster ---------- */

create or replace function internal.booster_cosmetiques_tirer(p_genre text) returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_x numeric := random()::numeric * 100;
  v_rarete text;
  v_chose text;
begin
  select c.rarete into v_rarete
  from (select ch.rarete, ch.rang, sum(ch.chance) over (order by ch.rang) as cumul from internal.booster_cosmetiques_chances() ch) c
  where c.cumul > v_x
  order by c.rang
  limit 1;
  if v_rarete is null then v_rarete := 'legendaire'; end if;
  if p_genre = 'cadre' then
    select c.cadre into v_chose from internal.cadres c where c.rarete = v_rarete order by random() limit 1;
  elsif p_genre = 'carte' then
    select c.finition into v_chose from internal.cartes c where c.rarete = v_rarete order by random() limit 1;
  elsif p_genre = 'banniere' then
    select b.banniere into v_chose from internal.bannieres b where b.rarete = v_rarete and not b.pochette order by random() limit 1;
  end if;
  if v_chose is null then perform internal.fail('chose_inconnue'); end if;
  return v_chose;
end $$;

create or replace function public.get_boosters_cosmetiques() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_gaulois boolean;
  v_detail text;
begin
  begin
    if v_uid is null then perform internal.fail('not_signed_in'); end if;
    select p.status into v_status from public.profiles p where p.user_id = v_uid;
    if not found then perform internal.fail('not_signed_in'); end if;
    if v_status = 'suspended' then perform internal.fail('suspended'); end if;
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  v_gaulois := exists (select 1 from internal.gaulois g where g.user_id = v_uid);
  if v_status = 'validated' and v_gaulois then
    perform internal.crediter_stateres(v_uid);
  end if;
  return jsonb_build_object(
    'ok', true,
    'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0),
    'peut_acheter', v_status = 'validated' and v_gaulois,
    'god', exists (select 1 from internal.village_god d where d.user_id = v_uid),
    'prix', internal.booster_cosmetiques_prix(),
    'chances', (select jsonb_object_agg(ch.rarete, ch.chance) from internal.booster_cosmetiques_chances() ch),
    'valeurs', (select jsonb_object_agg(p.rarete, internal.banniere_prix(p.rarete)) from internal.village_prix p),
    'cadre', jsonb_build_object(
      'possedes', coalesce((select jsonb_agg(g.cadre order by g.cadre) from internal.gaulois_cadres g where g.user_id = v_uid), '[]'::jsonb),
      'doubles', coalesce((select jsonb_object_agg(d.chose, d.quantite) from internal.cosmetiques_doubles d where d.user_id = v_uid and d.genre = 'cadre'), '{}'::jsonb)),
    'carte', jsonb_build_object(
      'possedes', coalesce((select jsonb_agg(g.finition order by g.finition) from internal.gaulois_cartes g where g.user_id = v_uid), '[]'::jsonb),
      'doubles', coalesce((select jsonb_object_agg(d.chose, d.quantite) from internal.cosmetiques_doubles d where d.user_id = v_uid and d.genre = 'carte'), '{}'::jsonb)),
    -- Ajout de 20261130004000 : les bannières de la boutique (jamais les trésors du booster des trésors).
    'banniere', jsonb_build_object(
      'possedes', coalesce((select jsonb_agg(g.banniere order by g.banniere) from internal.gaulois_bannieres g join internal.bannieres b on b.banniere = g.banniere and not b.pochette where g.user_id = v_uid), '[]'::jsonb),
      'doubles', coalesce((select jsonb_object_agg(d.chose, d.quantite) from internal.cosmetiques_doubles d where d.user_id = v_uid and d.genre = 'banniere'), '{}'::jsonb))
  );
end $$;

create or replace function public.ouvrir_booster_cosmetique(p_genre text, p_prix_vu integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_prix integer := internal.booster_cosmetiques_prix();
  v_chose text;
  v_double boolean;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    if p_genre is null or p_genre not in ('cadre', 'carte', 'banniere') then perform internal.fail('genre_inconnu'); end if;
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then
      perform internal.fail('mode_god');
    end if;
    if p_prix_vu is distinct from v_prix then perform internal.fail('prix_change'); end if;
    perform internal.crediter_stateres(v_uid);
    v_chose := internal.booster_cosmetiques_tirer(p_genre);
    -- Une bannière de ce booster s'écrit « fanion/<id> » au journal : « banniere/<id> » prendrait un booster des trésors
    -- gagné à la loterie (internal.loterie_pochette_de) et le dirait sorti du booster des trésors.
    perform internal.village_debiter(v_uid, 'pochette', v_prix, case when p_genre = 'banniere' then 'fanion' else p_genre end || '/' || v_chose);
    v_double := internal.cosmetique_donner(v_uid, p_genre, v_chose);
    return jsonb_build_object(
      'ok', true,
      'solde', (select s.solde from internal.stateres_soldes s where s.user_id = v_uid),
      'genre', p_genre,
      'chose', v_chose,
      'rarete', internal.cosmetique_rarete(p_genre, v_chose),
      'double', v_double,
      'doubles', internal.cosmetique_doubles(v_uid, p_genre, v_chose)
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function internal.cosmetique_rarete(text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_possede(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_donner(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.marche_est_cosmetique(text) from public, anon, authenticated;
revoke all on function internal.marche_exemplaires(text, text) from public, anon, authenticated;
revoke all on function internal.booster_cosmetiques_tirer(text) from public, anon, authenticated;
revoke all on function public.get_boosters_cosmetiques() from public, anon, authenticated;
grant execute on function public.get_boosters_cosmetiques() to authenticated;
revoke all on function public.ouvrir_booster_cosmetique(text, integer) from public, anon, authenticated;
grant execute on function public.ouvrir_booster_cosmetique(text, integer) to authenticated;
