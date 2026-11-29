-- Les boosters des cadres et des effets (29 novembre 2026). Le pilote : « je veux que tu me fasses un booster cadre et un
-- booster cartes (effets plutôt), car je vais retirer la boutique pour laisser place uniquement au marché et booster »,
-- puis, à la question des doubles : « Oui, doubles au marché », et devant la maquette (Artifact MeRS4zzJVVo6CZhZ9p8sgB) :
-- « Oui, construis-les ». Formes des réponses : src/lib/village/boosters-cosmetiques.ts (`lireBoostersCosmetiques`,
-- `lireOuvertureCosmetique`).
--
-- 1. Les doubles : internal.cosmetiques_doubles garde, par compte, les exemplaires en plus d'un cadre (genre 'cadre') ou
--    d'une finition de carte, un « effet » à l'écran (genre 'carte', le mot du journal des statères : « carte/<finition> »
--    depuis 20261117001200). Le premier exemplaire reste dans la collection du rayon (internal.gaulois_cadres,
--    internal.gaulois_cartes) : il se montre sur la carte et ne se vend pas. Les suivants sont des doubles : seuls eux iront
--    au marché (migration 20261130000200).
-- 2. Cinq fonctions internes, que le marché reprend : la rareté d'un cadre ou d'un effet, s'il est dans la collection d'un
--    compte, ses doubles, donner un exemplaire (le premier à la collection, les autres aux doubles), retirer un double.
-- 3. Les deux boosters : 400 statères, les chances du booster surprise (50, 30, 13, 5 et 2 pour cent, de commun à
--    légendaire), puis un cadre ou un effet de cette rareté, tous à chances égales. Un exemplaire déjà à soi peut sortir :
--    c'est un double. Valeur moyenne aux prix d'aujourd'hui (internal.banniere_prix, le prix d'une bannière de la rareté :
--    200, 500, 1 000, 2 000 et 5 000) : 580 statères pour 400, un pari juste. Le serveur tire avant l'animation ; le
--    paiement passe au journal comme les autres boosters (nature 'pochette', « cadre/<id> » ou « carte/<id> »), d'où le pass et
--    « Qui revient », sans rien changer ailleurs (le robot des achats n'annonce pas une ouverture de booster de ces deux genres). Comme aux rayons Cartes et Cadres :
--    compte validé avec son Gaulois, rien pendant un essai du mode GOD. Ni bon de loterie, ni palier, ni revente au jeu.
--
-- 4. La sauvegarde (export_site, version 14) garde aussi les doubles.
--
-- Une table ajoutée, dix fonctions ajoutées (huit internes, deux publiques), export_site remplacée, aucune donnée touchée.
-- Rejouée, elle ne change plus rien.

/* ---------- 1. Les doubles ---------- */

create table if not exists internal.cosmetiques_doubles (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  genre text not null check (genre in ('cadre', 'carte')),
  chose text not null check (chose ~ '^[a-z]+(-[a-z]+)*$' and length(chose) <= 40),
  quantite integer not null check (quantite between 1 and 100000),
  acquis_le timestamptz not null default now(),
  primary key (user_id, genre, chose)
);

alter table internal.cosmetiques_doubles enable row level security;
revoke all on table internal.cosmetiques_doubles from public, anon, authenticated;

/* ---------- 2. Ce que le marché reprend ---------- */

-- La rareté d'un cadre ('cadre') ou d'un effet ('carte') du catalogue ; null s'il n'existe pas.
create or replace function internal.cosmetique_rarete(p_genre text, p_chose text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_genre
    when 'cadre' then (select c.rarete from internal.cadres c where c.cadre = p_chose)
    when 'carte' then (select c.rarete from internal.cartes c where c.finition = p_chose)
  end
$$;

-- Le cadre ou l'effet est-il dans la collection du compte (le premier exemplaire, celui qui se montre) ?
create or replace function internal.cosmetique_possede(p_user uuid, p_genre text, p_chose text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_genre
    when 'cadre' then exists (select 1 from internal.gaulois_cadres g where g.user_id = p_user and g.cadre = p_chose)
    when 'carte' then exists (select 1 from internal.gaulois_cartes g where g.user_id = p_user and g.finition = p_chose)
    else false
  end
$$;

-- Les doubles du compte pour ce cadre ou cet effet : les exemplaires en plus du premier.
create or replace function internal.cosmetique_doubles(p_user uuid, p_genre text, p_chose text) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select d.quantite from internal.cosmetiques_doubles d where d.user_id = p_user and d.genre = p_genre and d.chose = p_chose), 0)
$$;

-- Donne un exemplaire au compte : le premier va à la collection, les suivants aux doubles. Vrai pour un double.
create or replace function internal.cosmetique_donner(p_user uuid, p_genre text, p_chose text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if internal.cosmetique_rarete(p_genre, p_chose) is null then perform internal.fail('chose_inconnue'); end if;
  if p_genre = 'cadre' then
    insert into internal.gaulois_cadres (user_id, cadre) values (p_user, p_chose) on conflict (user_id, cadre) do nothing;
  else
    insert into internal.gaulois_cartes (user_id, finition) values (p_user, p_chose) on conflict (user_id, finition) do nothing;
  end if;
  if found then return false; end if;
  insert into internal.cosmetiques_doubles as d (user_id, genre, chose, quantite) values (p_user, p_genre, p_chose, 1)
  on conflict (user_id, genre, chose) do update set quantite = d.quantite + 1, acquis_le = now();
  return true;
end $$;

-- Retire un double du compte (mis en vente, servi à une demande) ; 'pas_de_double' s'il n'en a pas. Le premier
-- exemplaire, celui de la collection, ne part jamais par ici.
create or replace function internal.cosmetique_retirer_double(p_user uuid, p_genre text, p_chose text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update internal.cosmetiques_doubles d set quantite = d.quantite - 1
  where d.user_id = p_user and d.genre = p_genre and d.chose = p_chose and d.quantite > 1;
  if found then return; end if;
  delete from internal.cosmetiques_doubles d where d.user_id = p_user and d.genre = p_genre and d.chose = p_chose;
  if not found then perform internal.fail('pas_de_double'); end if;
end $$;

revoke all on function internal.cosmetique_rarete(text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_possede(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_doubles(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_donner(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.cosmetique_retirer_double(uuid, text, text) from public, anon, authenticated;

/* ---------- 3. Les deux boosters ---------- */

-- Le prix d'un booster des cadres ou des effets.
create or replace function internal.booster_cosmetiques_prix() returns integer
language sql immutable set search_path = public, pg_temp as $$
  select 400
$$;

-- Les chances de chaque rareté, en pour cent : celles du booster surprise. BOOSTER_COSMETIQUES de
-- src/lib/village/boosters-cosmetiques.ts (un test compare).
create or replace function internal.booster_cosmetiques_chances() returns table (rarete text, rang integer, chance numeric)
language sql immutable set search_path = public, pg_temp as $$
  select v.rarete, v.rang, v.chance
  from (values ('commun', 1, 50::numeric), ('peu-commun', 2, 30::numeric), ('epique', 3, 13::numeric), ('mystique', 4, 5::numeric), ('legendaire', 5, 2::numeric)) as v (rarete, rang, chance)
$$;

-- Le tirage : une rareté aux chances du booster, puis un cadre ou un effet de cette rareté, tous à chances égales.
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
  end if;
  if v_chose is null then perform internal.fail('chose_inconnue'); end if;
  return v_chose;
end $$;

revoke all on function internal.booster_cosmetiques_prix() from public, anon, authenticated;
revoke all on function internal.booster_cosmetiques_chances() from public, anon, authenticated;
revoke all on function internal.booster_cosmetiques_tirer(text) from public, anon, authenticated;

-- Les deux boosters pour le compte connecté : prix, chances, prix d'aujourd'hui de chaque rareté (le plus haut permis au
-- marché), et pour les cadres et les effets, ceux de la collection et les doubles. Jamais ceux d'un autre.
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
      'doubles', coalesce((select jsonb_object_agg(d.chose, d.quantite) from internal.cosmetiques_doubles d where d.user_id = v_uid and d.genre = 'carte'), '{}'::jsonb))
  );
end $$;

revoke all on function public.get_boosters_cosmetiques() from public, anon, authenticated;
grant execute on function public.get_boosters_cosmetiques() to authenticated;

-- Ouvre un booster des cadres (p_genre 'cadre') ou des effets ('carte') au prix vu par la page. Rend le solde, ce qui est
-- sorti, si c'est un double, et le nombre de doubles du compte pour lui.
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
    if p_genre is null or p_genre not in ('cadre', 'carte') then perform internal.fail('genre_inconnu'); end if;
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then
      perform internal.fail('mode_god');
    end if;
    if p_prix_vu is distinct from v_prix then perform internal.fail('prix_change'); end if;
    perform internal.crediter_stateres(v_uid);
    v_chose := internal.booster_cosmetiques_tirer(p_genre);
    perform internal.village_debiter(v_uid, 'pochette', v_prix, p_genre || '/' || v_chose);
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

revoke all on function public.ouvrir_booster_cosmetique(text, integer) from public, anon, authenticated;
grant execute on function public.ouvrir_booster_cosmetique(text, integer) to authenticated;

/* ---------- 4. La sauvegarde ---------- */

-- Celle de 20261122001000 (version 13), avec les doubles des cadres et des effets (version 14) : la sauvegarde chiffrée les
-- garde comme les cadres et les finitions de chaque compte.
create or replace function public.export_site() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'version', 14,
    'exported_at', now(),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.profiles t),
    'private_links', (select coalesce(jsonb_agg(to_jsonb(t) - 'openfront_hash'), '[]') from public.private_links t),
    'membership_requests', (select coalesce(jsonb_agg(to_jsonb(t) - 'openfront_hash' - 'claimed_text' - 'note'), '[]') from public.membership_requests t),
    'admin_log', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.admin_log t),
    'site_announcements', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.site_announcements t),
    'site_events', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.site_events t),
    'event_attendance', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.event_attendance t),
    'polls', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.polls t),
    'poll_totals', (select coalesce(jsonb_agg(jsonb_build_object('poll_id', v.poll_id, 'choice', v.choice, 'votes', v.votes)), '[]') from (
      select poll_id, choice, count(*) as votes from internal.poll_votes group by poll_id, choice
    ) v),
    'ideas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.ideas t),
    'idea_support_totals', (select coalesce(jsonb_agg(jsonb_build_object('idea_id', s.idea_id, 'supports', s.supports)), '[]') from (
      select idea_id, count(*) as supports from internal.idea_supports group by idea_id
    ) s),
    'welcome', (select to_jsonb(t) from public.app_state t where t.key = 'welcome'),
    'weekly_picks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.weekly_picks t),
    'alliances', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.alliances t),
    'alliance_clans', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.alliance_clans t),
    'alliance_zones', (select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('mask', translate(encode(t.mask, 'base64'), E'\n', ''))), '[]') from internal.alliance_zones t),
    'alliance_allies', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.alliance_allies t),
    'alliance_troops', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.alliance_troops t),
    -- Ajouts de la version 5 : le village des Gaulois.
    'gaulois', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.user_id), '[]') from internal.gaulois t),
    'gaulois_inventaire', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.emplacement, t.objet), '[]') from internal.gaulois_inventaire t),
    'stateres_mouvements', (select coalesce(jsonb_agg(to_jsonb(t) - 'partie' - 'debut' - 'points' - 'gaulois' order by t.id), '[]') from internal.stateres_mouvements t where t.nature <> 'victoire'),
    'stateres_victoires_totaux', (select coalesce(jsonb_agg(jsonb_build_object('user_id', v.user_id, 'stateres', v.stateres) order by v.user_id), '[]') from (
      select user_id, sum(montant) as stateres from internal.stateres_mouvements where nature = 'victoire' group by user_id
    ) v),
    'stateres_soldes', (select coalesce(jsonb_agg(jsonb_build_object('user_id', t.user_id, 'solde', t.solde) order by t.user_id), '[]') from internal.stateres_soldes t),
    'village_prix', (select coalesce(jsonb_agg(to_jsonb(t) order by t.rarete), '[]') from internal.village_prix t),
    'village_pochette', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.village_pochette t),
    'marche_offres', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from internal.marche_offres t),
    -- Ajouts de la version 6 : le réglage et la dépense des bulles du village.
    'village_vie_reglage', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.village_vie_reglage t),
    'village_vie_depense', (select coalesce(jsonb_agg(to_jsonb(t) order by t.mois), '[]') from internal.village_vie_depense t),
    -- Ajouts de la version 7 : les familiers de chaque compte et le réglage de leur pochette.
    'gaulois_familiers', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.familier), '[]') from internal.gaulois_familiers t),
    'familiers_pochette', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.familiers_pochette t),
    -- Ajout de la version 8 : les bannières de chaque compte.
    'gaulois_bannieres', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.banniere), '[]') from internal.gaulois_bannieres t),
    -- Ajouts de la version 9 : les Gaulois uniques de chaque compte et le réglage de leur pochette.
    'gaulois_modeles', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.modele), '[]') from internal.gaulois_modeles t),
    'modeles_pochette', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from internal.modeles_pochette t),
    -- Ajout de la version 10 : les finitions de carte de chaque compte.
    'gaulois_cartes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.finition), '[]') from internal.gaulois_cartes t),
    -- Ajout de la version 11 : les cadres de carte de chaque compte.
    'gaulois_cadres', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.cadre), '[]') from internal.gaulois_cadres t),
    -- Ajout de la version 12 : les demandes d'achat du marché.
    'marche_demandes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from internal.marche_demandes t),
    -- Ajouts de la version 13 : le journal de la cagnotte des salles du duel, et les mises des matchs en cours (prises au
    -- journal des statères, rendues ou gagnées à la fin du match).
    'duel_cagnotte_mouvements', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from internal.duel_cagnotte_mouvements t),
    'duel_matchs_en_cours', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'mise', t.mise, 'joueur_a', t.joueur_a, 'joueur_b', t.joueur_b, 'commence_le', t.commence_le) order by t.id), '[]')
      from internal.duel_matchs t where not t.fini and not t.essai),
    -- Ajout de la version 14 : les doubles des cadres et des effets de chaque compte (20261130000100).
    'cosmetiques_doubles', (select coalesce(jsonb_agg(to_jsonb(t) order by t.user_id, t.genre, t.chose), '[]') from internal.cosmetiques_doubles t)
  )
$$;

-- La sauvegarde reste réservée à la clé de service, comme avant.
revoke all on function public.export_site() from public, anon, authenticated;
grant execute on function public.export_site() to service_role;
