-- Le marché des cadres et des effets (29 novembre 2026). Le pilote, sur les boosters des cadres et des effets : « Oui, doubles
-- au marché », puis, devant la maquette (Artifact MeRS4zzJVVo6CZhZ9p8sgB) : « Oui, construis-les ». Les boosters sont dans
-- la migration 20261130000100 ; ici, le marché entre membres s'ouvre à leurs doubles. Formes des réponses :
-- src/lib/village/ecran-marche.ts (`lireMarche`, `choseDuMarche`) et src/lib/village/cours-du-marche.ts.
--
-- Au marché, un cadre est l'emplacement 'cadre' (son identifiant de internal.cadres), un effet, une finition de la carte du
-- membre, l'emplacement 'carte' (de internal.cartes) : ('cadre', 'soleil'), ('carte', 'supernova'). 'carte/<id>' est déjà le
-- mot du journal des statères pour les finitions (20261117001200).
--
-- Les règles, celles des objets de la garde-robe sauf ce qui suit :
-- - Seuls les doubles se vendent (internal.cosmetiques_doubles, 20261130000100) : une mise en vente ou une demande servie
--   retire un double (internal.cosmetique_retirer_double, refus `pas_de_double`) ; le premier exemplaire, celui de la
--   collection, celui qui se montre sur la carte, ne part jamais. Sans le cadre ou l'effet dans sa collection : `pas_possede`.
-- - Un membre n'achète ni ne demande un cadre ou un effet déjà dans sa collection (`deja_possede`). Ce qu'il reçoit passe par
--   internal.cosmetique_donner : le premier exemplaire va à sa collection. Une offre retirée, finie ou fermée par une baisse
--   des prix rend l'exemplaire à son vendeur par internal.cosmetique_donner aussi : il redevient un double.
-- - Le plafond : le prix d'aujourd'hui du rayon Cadres ou Cartes, celui d'une bannière de la rareté (internal.banniere_prix :
--   200, 500, 1 000, 2 000 et 5 000 aujourd'hui), jamais plus (internal.marche_plafond, remplacée).
-- - Le reste ne change pas : 5 offres et 5 demandes, 14 jours, 20 demandes par jour, rien pendant un essai du mode GOD, le
--   prix va de l'acheteur au vendeur, aucun statère créé. Jamais de revente au jeu : revendre_objet ne lit que l'inventaire
--   des objets, où un cadre ou un effet n'entre jamais.
--
-- Les clés étrangères (emplacement, objet) de internal.marche_offres et internal.marche_demandes vers internal.gaulois_objets
-- refusaient 'cadre' et 'carte' : elles sont retirées, et un déclencheur fait le même contrôle (internal.marche_chose_connue :
-- un objet de internal.gaulois_objets, ou un cadre ou un effet de son catalogue) ; un autre garde le catalogue de la
-- garde-robe comme elles (internal.marche_objet_garde : on n'efface pas un objet que le marché nomme). Aucune table, colonne
-- ni donnée touchée.
--
-- Les lectures montrent aussi les cadres et les effets : get_marche (et toute réponse de internal.marche_json) dit en plus
-- les doubles de l'appelant (`doubles` : { emplacement, objet, nombre, prix_max }), comme get_mes_echanges ;
-- get_cours_d_un_objet dit ce que l'appelant en possède (`possede` : la collection et les doubles) et ses doubles
-- (`vendables`) ; get_cours_du_marche, ses ventes, ses exemplaires dans le clan, et le rayon toujours ouvert
-- (internal.marche_en_rayon) ; le tableau de la Direction (get_village_marche), leurs raretés. Le robot des annonces
-- (annonces_du_marche, achats_du_village, non remplacées) reçoit leurs lignes comme les autres : src/lib/marche-discord.ts
-- les saute, src/lib/achats-discord.ts annonce un effet acheté au marché et saute un cadre.
--
-- Huit fonctions ajoutées (toutes internes, dont celles des deux contrôles), trois déclencheurs, quinze fonctions remplacées, chacune
-- depuis sa dernière version, ligne pour ligne sauf les ajouts dits : internal.marche_plafond, internal.marche_rendre,
-- internal.marche_fermer_au_dessus_des_prix, internal.marche_demandes_a_fermer, internal.marche_json,
-- internal.marche_ventes_30, internal.marche_demandes_visibles, mettre_en_vente, acheter_offre, poser_demande,
-- servir_demande, get_cours_du_marche, get_cours_d_un_objet, get_mes_echanges et get_village_marche. Deux contraintes
-- retirées. Rejouée, elle ne change plus rien.

/* ---------- Ce que le marché sait d'une chose : objet, cadre ou effet ---------- */

-- Un cadre ('cadre') ou un effet ('carte') : ce qui, au marché, n'est pas un objet de la garde-robe.
create or replace function internal.marche_est_cosmetique(p_emplacement text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_emplacement in ('cadre', 'carte'), false)
$$;

-- La rareté d'une chose du marché : celle de l'objet au catalogue, ou celle du cadre ou de l'effet ; null : inconnue.
create or replace function internal.marche_rarete(p_emplacement text, p_objet text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then internal.cosmetique_rarete(p_emplacement, p_objet)
    else (select o.rarete from internal.gaulois_objets o where o.emplacement = p_emplacement and o.objet = p_objet) end
$$;

-- La chose est-elle déjà au compte : l'objet dans son inventaire, le cadre ou l'effet dans sa collection, ou en vente par lui
-- (les refus `deja_possede` d'un achat et d'une demande, et les demandes qui se ferment seules).
create or replace function internal.marche_deja_a_soi(p_user uuid, p_emplacement text, p_objet text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then internal.cosmetique_possede(p_user, p_emplacement, p_objet)
      else exists (select 1 from internal.gaulois_inventaire i where i.user_id = p_user and i.emplacement = p_emplacement and i.objet = p_objet) end
    or exists (select 1 from internal.marche_offres m where m.vendeur_id = p_user and m.etat = 'ouverte' and m.emplacement = p_emplacement and m.objet = p_objet)
$$;

-- En rayon à la boutique à l'instant `p_quand` : un objet selon la boutique tournante (internal.boutique_en_rayon) ; un
-- cadre ou un effet, toujours, ses rayons Cadres et Cartes ne tournent pas. Si ces rayons ferment un jour, c'est ici.
create or replace function internal.marche_en_rayon(p_emplacement text, p_objet text, p_quand timestamptz) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then internal.cosmetique_rarete(p_emplacement, p_objet) is not null
    else internal.boutique_en_rayon(p_emplacement, p_objet, p_quand) end
$$;

-- Les exemplaires d'une chose dans le clan, hors de ceux en vente : ceux des comptes validés hors essai du mode GOD ; pour un
-- cadre ou un effet, la collection et les doubles.
create or replace function internal.marche_exemplaires(p_emplacement text, p_objet text) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then
      (select count(*) from (
          select g.user_id from internal.gaulois_cadres g where p_emplacement = 'cadre' and g.cadre = p_objet
          union all
          select g.user_id from internal.gaulois_cartes g where p_emplacement = 'carte' and g.finition = p_objet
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

-- Les doubles de l'appelant, ceux qui peuvent partir au marché : { emplacement, objet, nombre, prix_max }.
create or replace function internal.marche_doubles_json(p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'emplacement', d.genre, 'objet', d.chose, 'nombre', d.quantite,
      'prix_max', internal.marche_plafond(d.genre, d.chose))
    order by d.genre, d.chose), '[]'::jsonb)
  from internal.cosmetiques_doubles d
  where d.user_id = p_uid
$$;

revoke all on function internal.marche_est_cosmetique(text) from public, anon, authenticated;
revoke all on function internal.marche_rarete(text, text) from public, anon, authenticated;
revoke all on function internal.marche_deja_a_soi(uuid, text, text) from public, anon, authenticated;
revoke all on function internal.marche_en_rayon(text, text, timestamptz) from public, anon, authenticated;
revoke all on function internal.marche_exemplaires(text, text) from public, anon, authenticated;
revoke all on function internal.marche_doubles_json(uuid) from public, anon, authenticated;

/* ---------- Les clés étrangères, remplacées par un contrôle ---------- */

-- Une offre ou une demande ne porte que sur une chose connue : un objet du catalogue de la garde-robe (ce que la clé
-- étrangère vérifiait), ou un cadre ou un effet de son catalogue. Sinon, la même erreur qu'une clé étrangère.
create or replace function internal.marche_chose_connue() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if internal.marche_est_cosmetique(new.emplacement) then
    if internal.cosmetique_rarete(new.emplacement, new.objet) is not null then return new; end if;
  elsif exists (select 1 from internal.gaulois_objets o where o.emplacement = new.emplacement and o.objet = new.objet) then
    return new;
  end if;
  raise exception 'chose inconnue du marché : %/%', new.emplacement, new.objet using errcode = '23503';
end $$;

revoke all on function internal.marche_chose_connue() from public, anon, authenticated;

create or replace trigger marche_offres_chose_connue before insert or update of emplacement, objet on internal.marche_offres
  for each row execute function internal.marche_chose_connue();
create or replace trigger marche_demandes_chose_connue before insert or update of emplacement, objet on internal.marche_demandes
  for each row execute function internal.marche_chose_connue();

-- Les deux clés étrangères vers internal.gaulois_objets, par leur nom donné par Postgres ou un autre : seule une contrainte
-- part, les lignes restent.
do $$
declare
  v_c record;
begin
  for v_c in
    select c.conrelid::regclass as t, c.conname
    from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'internal.gaulois_objets'::regclass
      and c.conrelid in ('internal.marche_offres'::regclass, 'internal.marche_demandes'::regclass)
  loop
    execute format('alter table %s drop constraint %I', v_c.t, v_c.conname);
  end loop;
end $$;

-- Ce que les clés étrangères empêchaient aussi : effacer du catalogue de la garde-robe, ou renommer, un objet qu'une offre
-- ou une demande nomme, ouverte ou close. La même erreur qu'une clé étrangère.
create or replace function internal.marche_objet_garde() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.emplacement = old.emplacement and new.objet = old.objet then return new; end if;
  if exists (select 1 from internal.marche_offres m where m.emplacement = old.emplacement and m.objet = old.objet)
    or exists (select 1 from internal.marche_demandes d where d.emplacement = old.emplacement and d.objet = old.objet) then
    raise exception 'objet nommé par le marché : %/%', old.emplacement, old.objet using errcode = '23503';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

revoke all on function internal.marche_objet_garde() from public, anon, authenticated;

create or replace trigger gaulois_objets_garde_du_marche before delete or update of emplacement, objet on internal.gaulois_objets
  for each row execute function internal.marche_objet_garde();

/* ---------- Les outils du marché, remplacés ---------- */

-- Celle de 20261119000100, avec les cadres et les effets : le prix d'une bannière de leur rareté (internal.banniere_prix),
-- celui de leurs rayons. `null` : la chose n'a pas de prix (gratuite, divine ou inconnue), elle ne passe pas au marché.
create or replace function internal.marche_plafond(p_emplacement text, p_objet text) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_est_cosmetique(p_emplacement) then internal.banniere_prix(internal.cosmetique_rarete(p_emplacement, p_objet))
    else (
      select p.prix
      from internal.gaulois_objets o
      join internal.village_prix p on p.rarete = o.rarete
      where o.emplacement = p_emplacement and o.objet = p_objet and not o.gratuit) end
$$;

revoke all on function internal.marche_plafond(text, text) from public, anon, authenticated;

-- Celle de 20261113002000, avec un ajout : un cadre ou un effet revient comme un exemplaire donné (le premier à la
-- collection, les suivants aux doubles). Un cadre ou un effet sorti du catalogue ne revient pas : la fin des offres, appelée
-- partout, ne doit jamais échouer pour lui.
create or replace function internal.marche_rendre(p_vendeur uuid, p_emplacement text, p_objet text, p_origine text, p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if internal.marche_est_cosmetique(p_emplacement) then
    if internal.cosmetique_rarete(p_emplacement, p_objet) is not null then
      perform internal.cosmetique_donner(p_vendeur, p_emplacement, p_objet);
    end if;
    return;
  end if;
  insert into internal.gaulois_inventaire as i (user_id, emplacement, objet, quantite, origine, acquis_le, du_marche)
  values (p_vendeur, p_emplacement, p_objet, 1, p_origine, p_quand, 0)
  on conflict (user_id, emplacement, objet) do update
    set quantite = i.quantite + 1, origine = excluded.origine, acquis_le = greatest(i.acquis_le, excluded.acquis_le);
end $$;

revoke all on function internal.marche_rendre(uuid, text, text, text, timestamptz) from public, anon, authenticated;

-- Celle de 20261113002000, avec les cadres et les effets : une offre plus chère que le plafond de sa chose
-- (internal.marche_plafond, le prix de l'objet à la boutique, comme avant, ou celui du rayon du cadre ou de l'effet) se ferme.
-- Une chose sans plafond ne se ferme pas ici, comme avant.
create or replace function internal.marche_fermer_au_dessus_des_prix() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_vendeur uuid;
  v_o record;
  v_n integer := 0;
begin
  perform internal.marche_verrou();
  for v_vendeur in
    select distinct m.vendeur_id
    from internal.marche_offres m
    where m.etat = 'ouverte' and m.prix > internal.marche_plafond(m.emplacement, m.objet)
    order by 1
  loop
    perform internal.village_verrou(v_vendeur);
  end loop;
  for v_o in
    update internal.marche_offres m set etat = 'expiree', ferme_le = now()
    where m.etat = 'ouverte' and m.prix > internal.marche_plafond(m.emplacement, m.objet)
    returning m.vendeur_id, m.emplacement, m.objet, m.origine
  loop
    perform internal.marche_rendre(v_o.vendeur_id, v_o.emplacement, v_o.objet, v_o.origine, now());
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function internal.marche_fermer_au_dessus_des_prix() from public, anon, authenticated;

-- Celle de 20261119000100, avec les cadres et les effets : une demande se ferme aussi quand l'acheteur a reçu le cadre ou
-- l'effet par un autre chemin (un booster), dans sa collection (internal.marche_deja_a_soi).
create or replace function internal.marche_demandes_a_fermer() returns table (id bigint, acheteur_id uuid, prix integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.acheteur_id, d.prix
  from internal.marche_demandes d
  where d.etat = 'ouverte' and (
    d.expire_le <= now()
    or d.prix > coalesce(internal.marche_plafond(d.emplacement, d.objet), 0)
    or internal.marche_deja_a_soi(d.acheteur_id, d.emplacement, d.objet)
  )
$$;

revoke all on function internal.marche_demandes_a_fermer() from public, anon, authenticated;

-- Celle de 20261119000100, avec un ajout : `doubles`, les doubles de cadres et d'effets de l'appelant, qui peuvent partir au
-- marché, et leur plafond (internal.marche_doubles_json). Jamais le solde ni les doubles d'un autre.
create or replace function internal.marche_json(p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = p_uid), 0),
    'offres', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', m.id, 'emplacement', m.emplacement, 'objet', m.objet, 'prix', m.prix,
          -- Le nom du vendeur, pour tout vendeur : celui du QG (décision du pilote du 14 novembre 2026).
          'vendeur', internal.village_nom(p.display_name, p.gaul_number),
          'a_moi', m.vendeur_id = p_uid, 'expire_le', m.expire_le)
        order by m.cree_le desc, m.id desc)
      from internal.marche_offres m
      join public.profiles p on p.user_id = m.vendeur_id
      where m.etat = 'ouverte' and m.expire_le > now() and (p.status = 'validated' or m.vendeur_id = p_uid)), '[]'::jsonb),
    'offres_max', internal.marche_offres_max(),
    -- Ajouts de 20261119000100 : les demandes d'achat.
    'demandes', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', d.id, 'emplacement', d.emplacement, 'objet', d.objet, 'prix', d.prix,
          'acheteur', internal.village_nom(p.display_name, p.gaul_number),
          'a_moi', d.acheteur_id = p_uid, 'expire_le', d.expire_le)
        order by d.prix desc, d.cree_le, d.id)
      from internal.marche_demandes d
      join public.profiles p on p.user_id = d.acheteur_id
      where d.etat = 'ouverte' and d.expire_le > now()
        and (d.acheteur_id = p_uid
          or (p.status = 'validated' and not exists (select 1 from internal.village_god g where g.user_id = d.acheteur_id)))), '[]'::jsonb),
    'demandes_max', internal.marche_demandes_max(),
    'mis_de_cote', coalesce((select sum(d.prix) from internal.marche_demandes d where d.acheteur_id = p_uid and d.etat = 'ouverte'), 0),
    -- Ajout de 20261130000200 : les doubles de cadres et d'effets.
    'doubles', internal.marche_doubles_json(p_uid)
  )
$$;

revoke all on function internal.marche_json(uuid) from public, anon, authenticated;

-- Celle de 20261129008000, avec les cadres et les effets : leur rareté par internal.marche_rarete. Une vente d'une chose
-- inconnue reste à part, comme avec la jointure d'avant.
create or replace function internal.marche_ventes_30() returns table (le timestamptz, jour date, emplacement text, objet text, rarete text, prix integer, part integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.le, (x.le at time zone 'Europe/Paris')::date, x.emplacement, x.objet, r.rarete, x.prix,
    round(x.prix * 100.0 / nullif(internal.marche_plafond(x.emplacement, x.objet), 0))::integer
  from (
    select m.ferme_le as le, m.emplacement, m.objet, m.prix from internal.marche_offres m where m.etat = 'vendue' and m.ferme_le >= now() - interval '30 days'
    union all
    select d.ferme_le, d.emplacement, d.objet, d.prix from internal.marche_demandes d where d.etat = 'servie' and d.ferme_le >= now() - interval '30 days'
  ) x
  cross join lateral (select internal.marche_rarete(x.emplacement, x.objet) as rarete) r
  where r.rarete is not null
$$;

revoke all on function internal.marche_ventes_30() from public, anon, authenticated;

-- Celle de 20261129008000, avec les cadres et les effets : l'acheteur qui a déjà la chose, dans son inventaire ou sa
-- collection, ou qui la vend lui-même, ne se sert pas (internal.marche_deja_a_soi).
create or replace function internal.marche_demandes_visibles() returns table (id bigint, acheteur_id uuid, emplacement text, objet text, prix integer, cree_le timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.acheteur_id, d.emplacement, d.objet, d.prix, d.cree_le
  from internal.marche_demandes d
  join public.profiles p on p.user_id = d.acheteur_id
  where d.etat = 'ouverte' and d.expire_le > now() and p.status = 'validated'
    and not exists (select 1 from internal.village_god g where g.user_id = d.acheteur_id)
    and d.prix <= coalesce(internal.marche_plafond(d.emplacement, d.objet), 0)
    and not internal.marche_deja_a_soi(d.acheteur_id, d.emplacement, d.objet)
$$;

revoke all on function internal.marche_demandes_visibles() from public, anon, authenticated;

/* ---------- Les gestes, remplacés ---------- */

-- Celle de 20261114001000, avec les cadres et les effets (premier bloc) : seul un double part, l'exemplaire de la collection
-- reste. Refus pour eux, dans cet ordre : not_validated ; pas_possede (hors du catalogue, ou pas dans sa collection) ;
-- prix_invalide (pas un entier de 1 au prix de son rayon) ; trop_d_offres ; pas_de_double ; mode_god (déclencheur
-- internal.village_god_pas_de_vente, comme pour un objet). Les objets : comme avant, ligne pour ligne.
create or replace function public.mettre_en_vente(p_emplacement text, p_objet text, p_prix numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_rarete text;
  v_gratuit boolean;
  v_plafond integer;
  v_ligne internal.gaulois_inventaire;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  -- La fin des offres, hors du bloc protégé : elle reste constatée même si la vente est refusée.
  perform internal.marche_expirer();
  begin
    v_uid := internal.marche_membre();
    perform internal.village_verrou(v_uid);
    -- Ajout de 20261130000200 : un cadre ou un effet, par ses doubles.
    if internal.marche_est_cosmetique(p_emplacement) then
      if internal.cosmetique_rarete(p_emplacement, p_objet) is null or not internal.cosmetique_possede(v_uid, p_emplacement, p_objet) then
        perform internal.fail('pas_possede');
      end if;
      v_plafond := internal.marche_plafond(p_emplacement, p_objet);
      if p_prix is null or p_prix <> trunc(p_prix) or p_prix < 1 or v_plafond is null or p_prix > v_plafond then
        perform internal.fail('prix_invalide');
      end if;
      if (select count(*) from internal.marche_offres m where m.vendeur_id = v_uid and m.etat = 'ouverte') >= internal.marche_offres_max() then
        perform internal.fail('trop_d_offres');
      end if;
      perform internal.cosmetique_retirer_double(v_uid, p_emplacement, p_objet);
      -- Un double vient d'un booster : l'origine d'une offre ne se lit plus pour lui (il revient par cosmetique_donner).
      insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le)
      values (v_uid, p_emplacement, p_objet, p_prix::integer, 'pochette', now() + internal.marche_duree());
      return internal.marche_json(v_uid);
    end if;
    select o.rarete, o.gratuit into v_rarete, v_gratuit
    from internal.gaulois_objets o where o.emplacement = p_emplacement and o.objet = p_objet;
    if not found or v_gratuit or v_rarete is null then perform internal.fail('pas_possede'); end if;
    select * into v_ligne from internal.gaulois_inventaire i
    where i.user_id = v_uid and i.emplacement = p_emplacement and i.objet = p_objet
    for update;
    if not found then perform internal.fail('pas_possede'); end if;
    select p.prix into v_plafond from internal.village_prix p where p.rarete = v_rarete;
    if p_prix is null or p_prix <> trunc(p_prix) or p_prix < 1 or v_plafond is null or p_prix > v_plafond then
      perform internal.fail('prix_invalide');
    end if;
    if (select count(*) from internal.marche_offres m where m.vendeur_id = v_uid and m.etat = 'ouverte') >= internal.marche_offres_max() then
      perform internal.fail('trop_d_offres');
    end if;
    if v_ligne.quantite = 1 and exists (select 1 from internal.gaulois g where g.user_id = v_uid and g.tenue ->> p_emplacement = p_objet) then
      perform internal.fail('objet_porte');
    end if;
    if v_ligne.quantite - v_ligne.du_marche < 1 then perform internal.fail('achete_au_marche'); end if;
    -- Ajout de 20261114001000 : le dernier exemplaire d'un objet gravé à la forge reste à son propriétaire.
    if v_ligne.quantite = 1 and exists (select 1 from internal.gaulois_gravures gr where gr.user_id = v_uid and gr.emplacement = p_emplacement and gr.objet = p_objet) then
      perform internal.fail('objet_grave');
    end if;
    -- Un exemplaire qui ne vient pas du marché quitte l'inventaire ; s'il ne reste que celui du marché, la ligne le dit.
    if v_ligne.quantite = 1 then
      delete from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = p_emplacement and i.objet = p_objet;
    else
      update internal.gaulois_inventaire i
      set quantite = i.quantite - 1, origine = case when i.quantite - 1 = i.du_marche then 'marche' else i.origine end
      where i.user_id = v_uid and i.emplacement = p_emplacement and i.objet = p_objet;
    end if;
    insert into internal.marche_offres (vendeur_id, emplacement, objet, prix, origine, expire_le)
    values (v_uid, p_emplacement, p_objet, p_prix::integer,
      case when v_ligne.origine = 'pochette' then 'pochette' else 'achat' end, now() + internal.marche_duree());
    return internal.marche_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.mettre_en_vente(text, text, numeric) from public, anon, authenticated;
grant execute on function public.mettre_en_vente(text, text, numeric) to authenticated;

-- Celle de 20261113002000, avec les cadres et les effets : `deja_possede` quand la chose est dans la collection de l'acheteur
-- (internal.marche_deja_a_soi), et le cadre ou l'effet acheté entre dans sa collection (internal.cosmetique_donner).
create or replace function public.acheter_offre(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_vendeur uuid;
  v_offre internal.marche_offres;
  v_ref text;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  -- Le verrou du marché d'abord, puis ceux des deux comptes dans l'ordre des user_id.
  perform internal.marche_verrou();
  perform internal.marche_expirer();
  begin
    v_uid := internal.marche_membre();
    select m.vendeur_id into v_vendeur from internal.marche_offres m where m.id = p_id;
    if not found then perform internal.fail('offre_fermee'); end if;
    perform internal.village_verrou(least(v_uid, v_vendeur));
    if v_vendeur <> v_uid then perform internal.village_verrou(greatest(v_uid, v_vendeur)); end if;
    select * into v_offre from internal.marche_offres m where m.id = p_id for update;
    if not found or v_offre.etat <> 'ouverte'
      or not exists (select 1 from public.profiles p where p.user_id = v_offre.vendeur_id and p.status = 'validated') then
      perform internal.fail('offre_fermee');
    end if;
    if v_offre.vendeur_id = v_uid then perform internal.fail('offre_a_soi'); end if;
    if internal.marche_deja_a_soi(v_uid, v_offre.emplacement, v_offre.objet) then
      perform internal.fail('deja_possede');
    end if;
    -- Les deux lignes du journal, dans l'ordre des user_id. Un solde trop court fait refuser le débit par la table des
    -- soldes : tout ce bloc est alors annulé, crédit du vendeur compris.
    v_ref := 'offre/' || v_offre.id;
    if v_uid < v_offre.vendeur_id then
      perform internal.village_debiter(v_uid, 'marche_achat', v_offre.prix, v_ref);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_offre.vendeur_id, 'marche_vente', v_offre.prix, v_ref);
    else
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_offre.vendeur_id, 'marche_vente', v_offre.prix, v_ref);
      perform internal.village_debiter(v_uid, 'marche_achat', v_offre.prix, v_ref);
    end if;
    update internal.marche_offres m set etat = 'vendue', acheteur_id = v_uid, ferme_le = now() where m.id = v_offre.id;
    -- Ajout de 20261130000200 : un cadre ou un effet entre dans la collection ; déjà là entre-temps, tout s'annule.
    if internal.marche_est_cosmetique(v_offre.emplacement) then
      if internal.cosmetique_donner(v_uid, v_offre.emplacement, v_offre.objet) then perform internal.fail('deja_possede'); end if;
      return internal.marche_json(v_uid);
    end if;
    insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche)
    values (v_uid, v_offre.emplacement, v_offre.objet, 1, 'marche', 1)
    on conflict (user_id, emplacement, objet) do nothing;
    -- Arrivé entre-temps par un autre chemin : tout s'annule avec le refus.
    if not found then perform internal.fail('deja_possede'); end if;
    return internal.marche_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.acheter_offre(bigint) from public, anon, authenticated;
grant execute on function public.acheter_offre(bigint) to authenticated;

-- Celle de 20261119000100, avec les cadres et les effets : un cadre ou un effet du catalogue se demande (`unknown_objet`
-- sinon), à son plafond, et `deja_possede` quand il est dans la collection du membre (internal.marche_deja_a_soi).
create or replace function public.poser_demande(p_emplacement text, p_objet text, p_prix numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_plafond integer;
  v_id bigint;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  -- La fin des offres et des demandes, hors du bloc protégé : elle reste constatée même si la demande est refusée.
  perform internal.marche_expirer();
  begin
    v_uid := internal.marche_membre();
    if exists (select 1 from internal.village_god g where g.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    perform internal.village_verrou(v_uid);
    if (case when internal.marche_est_cosmetique(p_emplacement) then internal.cosmetique_rarete(p_emplacement, p_objet) is null
        else not exists (select 1 from internal.gaulois_objets o where o.emplacement = p_emplacement and o.objet = p_objet and not o.gratuit) end) then
      perform internal.fail('unknown_objet');
    end if;
    v_plafond := internal.marche_plafond(p_emplacement, p_objet);
    if p_prix is null or p_prix <> trunc(p_prix) or p_prix < 1 or v_plafond is null or p_prix > v_plafond then
      perform internal.fail('prix_invalide');
    end if;
    if internal.marche_deja_a_soi(v_uid, p_emplacement, p_objet) then
      perform internal.fail('deja_possede');
    end if;
    if exists (select 1 from internal.marche_demandes d where d.acheteur_id = v_uid and d.etat = 'ouverte' and d.emplacement = p_emplacement and d.objet = p_objet) then
      perform internal.fail('deja_demande');
    end if;
    if (select count(*) from internal.marche_demandes d where d.acheteur_id = v_uid and d.etat = 'ouverte') >= internal.marche_demandes_max() then
      perform internal.fail('trop_de_demandes');
    end if;
    if (select count(*) from internal.marche_demandes d where d.acheteur_id = v_uid and d.cree_le > now() - interval '1 day') >= internal.marche_demandes_par_jour() then
      perform internal.fail('demandes_du_jour');
    end if;
    insert into internal.marche_demandes (acheteur_id, emplacement, objet, prix, expire_le)
    values (v_uid, p_emplacement, p_objet, p_prix::integer, now() + internal.marche_duree())
    returning id into v_id;
    -- Les points rapportés au clan pas encore crédités le sont d'abord, comme avant un achat.
    if exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
      perform internal.crediter_stateres(v_uid);
    end if;
    -- Un solde trop court fait refuser le débit par la table des soldes : la demande s'annule avec lui.
    perform internal.village_debiter(v_uid, 'marche_demande', p_prix::integer, 'demande/' || v_id);
    return internal.marche_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.poser_demande(text, text, numeric) from public, anon, authenticated;
grant execute on function public.poser_demande(text, text, numeric) to authenticated;

-- Celle de 20261119000100, avec les cadres et les effets : le vendeur sert avec un double (`pas_possede` sans la chose dans
-- sa collection, `pas_de_double` sans double), et l'acheteur la reçoit dans sa collection (internal.cosmetique_donner).
create or replace function public.servir_demande(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_acheteur uuid;
  v_demande internal.marche_demandes;
  v_ligne internal.gaulois_inventaire;
  v_plafond integer;
  v_ref text;
  v_detail text;
  v_cosmetique boolean;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  -- Le verrou du marché d'abord, puis ceux des deux comptes dans l'ordre des user_id.
  perform internal.marche_verrou();
  perform internal.marche_expirer();
  begin
    v_uid := internal.marche_membre();
    if exists (select 1 from internal.village_god g where g.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    select d.acheteur_id into v_acheteur from internal.marche_demandes d where d.id = p_id;
    if not found then perform internal.fail('demande_fermee'); end if;
    perform internal.village_verrou(least(v_uid, v_acheteur));
    if v_acheteur <> v_uid then perform internal.village_verrou(greatest(v_uid, v_acheteur)); end if;
    select * into v_demande from internal.marche_demandes d where d.id = p_id for update;
    if not found or v_demande.etat <> 'ouverte'
      or not exists (select 1 from public.profiles p where p.user_id = v_demande.acheteur_id and p.status = 'validated')
      or exists (select 1 from internal.village_god g where g.user_id = v_demande.acheteur_id) then
      perform internal.fail('demande_fermee');
    end if;
    if v_demande.acheteur_id = v_uid then perform internal.fail('demande_a_soi'); end if;
    v_plafond := internal.marche_plafond(v_demande.emplacement, v_demande.objet);
    if v_plafond is null or v_demande.prix > v_plafond
      or internal.marche_deja_a_soi(v_demande.acheteur_id, v_demande.emplacement, v_demande.objet) then
      perform internal.fail('demande_fermee');
    end if;
    v_cosmetique := internal.marche_est_cosmetique(v_demande.emplacement);
    if v_cosmetique then
      -- Ajout de 20261130000200 : un double du vendeur part, jamais l'exemplaire de sa collection.
      if not internal.cosmetique_possede(v_uid, v_demande.emplacement, v_demande.objet) then perform internal.fail('pas_possede'); end if;
      perform internal.cosmetique_retirer_double(v_uid, v_demande.emplacement, v_demande.objet);
    else
      -- L'exemplaire du vendeur, aux règles de mettre_en_vente (version de 20261114001000).
      select * into v_ligne from internal.gaulois_inventaire i
      where i.user_id = v_uid and i.emplacement = v_demande.emplacement and i.objet = v_demande.objet
      for update;
      if not found then perform internal.fail('pas_possede'); end if;
      if v_ligne.quantite = 1 and exists (select 1 from internal.gaulois g where g.user_id = v_uid and g.tenue ->> v_demande.emplacement = v_demande.objet) then
        perform internal.fail('objet_porte');
      end if;
      if v_ligne.quantite - v_ligne.du_marche < 1 then perform internal.fail('achete_au_marche'); end if;
      if v_ligne.quantite = 1 and exists (select 1 from internal.gaulois_gravures gr where gr.user_id = v_uid and gr.emplacement = v_demande.emplacement and gr.objet = v_demande.objet) then
        perform internal.fail('objet_grave');
      end if;
      -- Un exemplaire qui ne vient pas du marché quitte l'inventaire ; s'il ne reste que celui du marché, la ligne le dit.
      if v_ligne.quantite = 1 then
        delete from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = v_demande.emplacement and i.objet = v_demande.objet;
      else
        update internal.gaulois_inventaire i
        set quantite = i.quantite - 1, origine = case when i.quantite - 1 = i.du_marche then 'marche' else i.origine end
        where i.user_id = v_uid and i.emplacement = v_demande.emplacement and i.objet = v_demande.objet;
      end if;
    end if;
    -- Les lignes du journal, dans l'ordre des user_id. L'acheteur reçoit ses statères mis de côté juste avant de payer :
    -- son solde ne peut pas manquer.
    v_ref := 'demande/' || v_demande.id;
    if v_demande.acheteur_id < v_uid then
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_demande.acheteur_id, 'marche_demande_rendue', v_demande.prix, v_ref);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_demande.acheteur_id, 'marche_achat', -v_demande.prix, v_ref);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_uid, 'marche_vente', v_demande.prix, v_ref);
    else
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_uid, 'marche_vente', v_demande.prix, v_ref);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_demande.acheteur_id, 'marche_demande_rendue', v_demande.prix, v_ref);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_demande.acheteur_id, 'marche_achat', -v_demande.prix, v_ref);
    end if;
    update internal.marche_demandes d set etat = 'servie', vendeur_id = v_uid, ferme_le = now() where d.id = v_demande.id;
    if v_cosmetique then
      -- Arrivé entre-temps dans sa collection : tout s'annule avec le refus.
      if internal.cosmetique_donner(v_demande.acheteur_id, v_demande.emplacement, v_demande.objet) then perform internal.fail('demande_fermee'); end if;
    else
      insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche)
      values (v_demande.acheteur_id, v_demande.emplacement, v_demande.objet, 1, 'marche', 1)
      on conflict (user_id, emplacement, objet) do nothing;
      -- Arrivé entre-temps par un autre chemin : tout s'annule avec le refus.
      if not found then perform internal.fail('demande_fermee'); end if;
    end if;
    return internal.marche_json(v_uid) || jsonb_build_object('vendu', jsonb_build_object('emplacement', v_demande.emplacement, 'objet', v_demande.objet, 'prix', v_demande.prix));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.servir_demande(bigint) from public, anon, authenticated;
grant execute on function public.servir_demande(bigint) to authenticated;

/* ---------- Les lectures, remplacées ---------- */

-- Celle de 20261129008000, avec les cadres et les effets : leurs exemplaires dans le clan, collection et doubles
-- (internal.marche_exemplaires), et leur rayon, toujours ouvert (internal.marche_en_rayon).
create or replace function public.get_cours_du_marche() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_depuis date;
  v_semaine integer := internal.boutique_semaine(now());
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.marche_membre();
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  perform internal.marche_expirer();
  select greatest(coalesce(min(v.jour), v_aujourdhui), v_aujourdhui - 29) into v_depuis from internal.marche_ventes_30() v;
  return jsonb_build_object(
    'ok', true,
    'lu_le', now(),
    'depuis', v_depuis,
    'aujourdhui', v_aujourdhui,
    'semaine', (
      select jsonb_build_object(
        'ventes', count(*) filter (where v.le >= now() - interval '7 days'),
        'stateres', coalesce(sum(v.prix) filter (where v.le >= now() - interval '7 days'), 0),
        'ventes_avant', count(*) filter (where v.le < now() - interval '7 days' and v.le >= now() - interval '14 days'),
        'stateres_avant', coalesce(sum(v.prix) filter (where v.le < now() - interval '7 days' and v.le >= now() - interval '14 days'), 0))
      from internal.marche_ventes_30() v
    ),
    'par_jour', (
      select coalesce(jsonb_agg(jsonb_build_object('jour', j.jour::date, 'ventes', coalesce(s.ventes, 0), 'stateres', coalesce(s.stateres, 0)) order by j.jour), '[]'::jsonb)
      from generate_series(v_depuis::timestamp, v_aujourdhui::timestamp, interval '1 day') j(jour)
      left join (select v.jour, count(*) as ventes, sum(v.prix) as stateres from internal.marche_ventes_30() v group by v.jour) s on s.jour = j.jour::date
    ),
    'par_rarete', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'rarete', p.rarete,
          'part_7', (select round(percentile_cont(0.5) within group (order by v.part))::integer from internal.marche_ventes_30() v where v.rarete = p.rarete and v.le >= now() - interval '7 days'),
          'part_avant', (select round(percentile_cont(0.5) within group (order by v.part))::integer from internal.marche_ventes_30() v where v.rarete = p.rarete and v.le < now() - interval '7 days' and v.le >= now() - interval '14 days'),
          'jours', (
            select coalesce(jsonb_agg(jsonb_build_object('jour', g.jour, 'part', g.part, 'ventes', g.ventes) order by g.jour), '[]'::jsonb)
            from (
              select v.jour, round(percentile_cont(0.5) within group (order by v.part))::integer as part, count(*) as ventes
              from internal.marche_ventes_30() v where v.rarete = p.rarete group by v.jour
            ) g
          ))
        order by p.prix), '[]'::jsonb)
      from internal.village_prix p
    ),
    'objets', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'emplacement', c.emplacement, 'objet', c.objet,
          'prix_boutique', internal.marche_plafond(c.emplacement, c.objet),
          'ventes', (
            select coalesce(jsonb_agg(jsonb_build_object('jour', v.jour, 'prix', v.prix) order by v.le), '[]'::jsonb)
            from internal.marche_ventes_30() v where v.emplacement = c.emplacement and v.objet = c.objet
          ),
          'prix_7', (select round(percentile_cont(0.5) within group (order by v.prix))::integer from internal.marche_ventes_30() v
                     where v.emplacement = c.emplacement and v.objet = c.objet and v.le >= now() - interval '7 days'),
          'prix_avant', (select round(percentile_cont(0.5) within group (order by v.prix))::integer from internal.marche_ventes_30() v
                         where v.emplacement = c.emplacement and v.objet = c.objet and v.le < now() - interval '7 days' and v.le >= now() - interval '14 days'),
          'meilleure_offre', (select min(m.prix) from internal.marche_offres_visibles() m where m.emplacement = c.emplacement and m.objet = c.objet),
          'offres', (select count(*) from internal.marche_offres_visibles() m where m.emplacement = c.emplacement and m.objet = c.objet),
          'meilleure_demande', (select max(d.prix) from internal.marche_demandes_visibles() d where d.emplacement = c.emplacement and d.objet = c.objet),
          'demandes', (select count(*) from internal.marche_demandes_visibles() d where d.emplacement = c.emplacement and d.objet = c.objet),
          -- Les exemplaires du clan : ceux des comptes validés (hors essai du mode GOD) et ceux en vente.
          'exemplaires', internal.marche_exemplaires(c.emplacement, c.objet)
                         + (select count(*) from internal.marche_offres_visibles() m where m.emplacement = c.emplacement and m.objet = c.objet),
          'en_rayon', internal.marche_en_rayon(c.emplacement, c.objet, now()),
          'revient_le', case when t.tour is null or internal.marche_en_rayon(c.emplacement, c.objet, now()) then null else (
            select internal.boutique_semaine_debut(v_semaine + k)
            from generate_series(1, internal.boutique_tours()) k
            where internal.boutique_tour_de_la_semaine(v_semaine + k) = t.tour
            order by k limit 1) end)
        order by c.emplacement, c.objet), '[]'::jsonb)
      from (
        select v.emplacement, v.objet from internal.marche_ventes_30() v
        union
        select m.emplacement, m.objet from internal.marche_offres_visibles() m
        union
        select d.emplacement, d.objet from internal.marche_demandes_visibles() d
      ) c
      left join internal.boutique_tours_des_objets() t on t.emplacement = c.emplacement and t.objet = c.objet
    )
  );
end $$;

revoke all on function public.get_cours_du_marche() from public, anon, authenticated;
grant execute on function public.get_cours_du_marche() to authenticated;

-- Celle de 20261129008000, avec les cadres et les effets : leur rayon, toujours ouvert (internal.marche_en_rayon), et ce
-- que l'appelant en possède : `possede`, l'exemplaire de sa collection et ses doubles ; `vendables`, ses doubles.
create or replace function public.get_cours_d_un_objet(p_emplacement text, p_objet text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_ligne internal.gaulois_inventaire;
  v_possede integer := 0;
  v_vendables integer := 0;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.marche_membre();
    if internal.marche_plafond(p_emplacement, p_objet) is null then perform internal.fail('unknown_objet'); end if;
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  perform internal.marche_expirer();
  if internal.marche_est_cosmetique(p_emplacement) then
    -- Ajout de 20261130000200 : seuls les doubles partent.
    v_vendables := internal.cosmetique_doubles(v_uid, p_emplacement, p_objet);
    v_possede := case when internal.cosmetique_possede(v_uid, p_emplacement, p_objet) then 1 else 0 end + v_vendables;
  else
    select * into v_ligne from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = p_emplacement and i.objet = p_objet;
    if found then
      v_possede := v_ligne.quantite;
      -- Les règles de mettre_en_vente : un exemplaire venu du marché ne part pas ; un exemplaire porté ou gravé reste.
      v_vendables := greatest(0, v_ligne.quantite - v_ligne.du_marche);
      if exists (select 1 from internal.gaulois g where g.user_id = v_uid and g.tenue ->> p_emplacement = p_objet)
        or exists (select 1 from internal.gaulois_gravures gr where gr.user_id = v_uid and gr.emplacement = p_emplacement and gr.objet = p_objet) then
        v_vendables := least(v_vendables, v_ligne.quantite - 1);
      end if;
    end if;
  end if;
  return jsonb_build_object(
    'ok', true,
    'emplacement', p_emplacement,
    'objet', p_objet,
    'prix_boutique', internal.marche_plafond(p_emplacement, p_objet),
    'jours_en_rayon', (
      select coalesce(jsonb_agg(j.jour::date order by j.jour), '[]'::jsonb)
      from generate_series((v_aujourdhui - 29)::timestamp, v_aujourdhui::timestamp, interval '1 day') j(jour)
      where ((j.jour::date + time '12:00') at time zone 'Europe/Paris') < internal.boutique_tournante_en_place()
        or internal.marche_en_rayon(p_emplacement, p_objet, (j.jour::date + time '12:00') at time zone 'Europe/Paris')
    ),
    'offres', (
      select coalesce(jsonb_agg(jsonb_build_object('prix', g.prix, 'nombre', g.nombre) order by g.prix), '[]'::jsonb)
      from (select m.prix, count(*) as nombre from internal.marche_offres_visibles() m where m.emplacement = p_emplacement and m.objet = p_objet group by m.prix) g
    ),
    'demandes', (
      select coalesce(jsonb_agg(jsonb_build_object('prix', g.prix, 'nombre', g.nombre) order by g.prix desc), '[]'::jsonb)
      from (select d.prix, count(*) as nombre from internal.marche_demandes_visibles() d where d.emplacement = p_emplacement and d.objet = p_objet group by d.prix) g
    ),
    'offre', (
      select jsonb_build_object('id', m.id, 'prix', m.prix)
      from internal.marche_offres_visibles() m
      where m.emplacement = p_emplacement and m.objet = p_objet and m.vendeur_id <> v_uid
      order by m.prix, m.cree_le, m.id limit 1
    ),
    'demande', (
      select jsonb_build_object('id', d.id, 'prix', d.prix)
      from internal.marche_demandes_visibles() d
      where d.emplacement = p_emplacement and d.objet = p_objet and d.acheteur_id <> v_uid
      order by d.prix desc, d.cree_le, d.id limit 1
    ),
    'possede', v_possede,
    'vendables', v_vendables
  );
end $$;

revoke all on function public.get_cours_d_un_objet(text, text) from public, anon, authenticated;
grant execute on function public.get_cours_d_un_objet(text, text) to authenticated;

-- Celle de 20261129008000, avec un ajout : `doubles`, les doubles de cadres et d'effets de son seul titulaire
-- (internal.marche_doubles_json).
create or replace function public.get_mes_echanges() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.marche_membre();
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  perform internal.marche_expirer();
  if exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
    perform internal.crediter_stateres(v_uid);
  end if;
  return jsonb_build_object(
    'ok', true,
    'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0),
    'mis_de_cote', coalesce((select sum(d.prix) from internal.marche_demandes d where d.acheteur_id = v_uid and d.etat = 'ouverte'), 0),
    'offres', (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'emplacement', m.emplacement, 'objet', m.objet, 'prix', m.prix, 'expire_le', m.expire_le) order by m.cree_le desc, m.id desc), '[]'::jsonb)
      from internal.marche_offres m where m.vendeur_id = v_uid and m.etat = 'ouverte'
    ),
    'demandes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'emplacement', d.emplacement, 'objet', d.objet, 'prix', d.prix, 'expire_le', d.expire_le) order by d.cree_le desc, d.id desc), '[]'::jsonb)
      from internal.marche_demandes d where d.acheteur_id = v_uid and d.etat = 'ouverte'
    ),
    'historique', (
      select coalesce(jsonb_agg(jsonb_build_object('jour', (h.le at time zone 'Europe/Paris')::date, 'emplacement', h.emplacement, 'objet', h.objet, 'prix', h.prix, 'sens', h.sens) order by h.le desc), '[]'::jsonb)
      from (
        select x.le, x.emplacement, x.objet, x.prix, x.sens
        from (
          select m.ferme_le as le, m.emplacement, m.objet, m.prix, 'vente' as sens from internal.marche_offres m where m.etat = 'vendue' and m.vendeur_id = v_uid
          union all
          select m.ferme_le, m.emplacement, m.objet, m.prix, 'achat' from internal.marche_offres m where m.etat = 'vendue' and m.acheteur_id = v_uid
          union all
          select d.ferme_le, d.emplacement, d.objet, d.prix, 'achat' from internal.marche_demandes d where d.etat = 'servie' and d.acheteur_id = v_uid
          union all
          select d.ferme_le, d.emplacement, d.objet, d.prix, 'vente' from internal.marche_demandes d where d.etat = 'servie' and d.vendeur_id = v_uid
        ) x
        order by x.le desc
        limit 20
      ) h
    ),
    -- Ajout de 20261130000200 : les doubles de cadres et d'effets.
    'doubles', internal.marche_doubles_json(v_uid)
  );
end $$;

revoke all on function public.get_mes_echanges() from public, anon, authenticated;
grant execute on function public.get_mes_echanges() to authenticated;

-- Celle de 20261119000200, avec les cadres et les effets : leurs raretés (internal.marche_rarete) dans les offres et demandes
-- ouvertes par rareté et dans les prix des 30 jours, et leur rayon, toujours ouvert, dans les dernières ventes
-- (internal.marche_en_rayon). Le reste, ligne pour ligne.
create or replace function public.get_village_marche() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_maintenant timestamptz := now();
  v_7 timestamptz := now() - interval '7 days';
  v_30 timestamptz := now() - interval '30 days';
  v_semaine integer;
  v_aujourdhui date := (now() at time zone 'Europe/Paris')::date;
  v_periodes jsonb;
begin
  perform internal.require_rank(2);
  v_semaine := internal.boutique_semaine(v_maintenant);

  -- Les trois périodes, du journal : une ligne par période, les mêmes comptes pour chacune.
  select jsonb_object_agg(t.nom, t.valeurs)
  into v_periodes
  from (
    select p.nom, jsonb_build_object(
      'achats_boutique', count(*) filter (where m.nature = 'achat'),
      'stateres_boutique', coalesce(-sum(m.montant) filter (where m.nature = 'achat'), 0),
      'pochettes', count(*) filter (where m.nature in ('pochette', 'pochette_stateres') and m.montant < 0),
      'ventes_offres', count(*) filter (where m.nature = 'marche_vente' and m.ref like 'offre/%'),
      'ventes_demandes', count(*) filter (where m.nature = 'marche_vente' and m.ref like 'demande/%'),
      'stateres_echanges', coalesce(sum(m.montant) filter (where m.nature = 'marche_vente'), 0),
      'vendeurs', count(distinct m.user_id) filter (where m.nature = 'marche_vente'),
      'acheteurs', count(distinct m.user_id) filter (where m.nature = 'marche_achat'),
      'demandes_posees', count(*) filter (where m.nature = 'marche_demande'),
      'demandes_rendues', count(*) filter (where m.nature = 'marche_demande_rendue') - count(*) filter (where m.nature = 'marche_vente' and m.ref like 'demande/%'),
      'reventes', count(*) filter (where m.nature = 'revente'),
      'stateres_revendus', coalesce(sum(m.montant) filter (where m.nature = 'revente'), 0),
      'distribues', coalesce(sum(m.montant) filter (where m.nature = 'victoire'), 0)
    ) as valeurs
    from (values ('sept_jours', v_7), ('trente_jours', v_30), ('total', '-infinity'::timestamptz)) as p (nom, depuis)
    left join internal.stateres_mouvements m on m.cree_le >= p.depuis
    group by p.nom
  ) t;

  return jsonb_build_object(
    'ok', true,
    'lu_le', v_maintenant,

    -- La semaine de la boutique en cours : combien d'objets payants sont en rayon, combien attendent leur tour, et depuis
    -- quand la rotation est en place.
    'rotation', jsonb_build_object(
      'semaine', v_semaine,
      'depuis', internal.boutique_tournante_en_place(),
      'change_le', internal.boutique_semaine_debut(v_semaine + 1),
      'en_rayon', (select count(*) from internal.boutique_tours_des_objets() t where t.tour = internal.boutique_tour_de_la_semaine(v_semaine)),
      'hors_rayon', (select count(*) from internal.boutique_tours_des_objets() t where t.tour <> internal.boutique_tour_de_la_semaine(v_semaine))
    ),

    -- Ce qui est ouvert maintenant : toutes les offres et toutes les demandes dont l'heure n'est pas passée. Les statères
    -- mis de côté, eux, comptent toute demande pas encore fermée : leur argent reste bloqué jusqu'à la fermeture.
    'ouvert', (
      select jsonb_build_object(
        'offres', (select count(*) from internal.marche_offres m where m.etat = 'ouverte' and m.expire_le > v_maintenant),
        'vendeurs', (select count(distinct m.vendeur_id) from internal.marche_offres m where m.etat = 'ouverte' and m.expire_le > v_maintenant),
        'valeur', (select coalesce(sum(m.prix), 0) from internal.marche_offres m where m.etat = 'ouverte' and m.expire_le > v_maintenant),
        'valeur_boutique', (select coalesce(sum(internal.marche_plafond(m.emplacement, m.objet)), 0) from internal.marche_offres m where m.etat = 'ouverte' and m.expire_le > v_maintenant),
        'demandes', (select count(*) from internal.marche_demandes d where d.etat = 'ouverte' and d.expire_le > v_maintenant),
        'demandeurs', (select count(distinct d.acheteur_id) from internal.marche_demandes d where d.etat = 'ouverte' and d.expire_le > v_maintenant),
        'mis_de_cote', (select coalesce(sum(d.prix), 0) from internal.marche_demandes d where d.etat = 'ouverte'),
        'par_rarete', (
          select coalesce(jsonb_object_agg(p.rarete, jsonb_build_object(
              'offres', (select count(*) from internal.marche_offres m
                         where m.etat = 'ouverte' and m.expire_le > v_maintenant and internal.marche_rarete(m.emplacement, m.objet) = p.rarete),
              'demandes', (select count(*) from internal.marche_demandes d
                           where d.etat = 'ouverte' and d.expire_le > v_maintenant and internal.marche_rarete(d.emplacement, d.objet) = p.rarete))), '{}'::jsonb)
          from internal.village_prix p
        )
      )
    ),

    'periodes', v_periodes,

    -- Chaque jour des 30 derniers, à la date de Paris, aujourd'hui compris, jours sans rien compris.
    'par_jour', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'jour', to_char(j.jour, 'YYYY-MM-DD'),
          'achats', coalesce(c.achats, 0),
          'pochettes', coalesce(c.pochettes, 0),
          'ventes', coalesce(c.ventes, 0),
          'demandes', coalesce(c.demandes, 0),
          'reventes', coalesce(c.reventes, 0),
          'distribues', coalesce(c.distribues, 0))
        order by j.jour), '[]'::jsonb)
      from generate_series(v_aujourdhui - 29, v_aujourdhui, interval '1 day') as j (jour)
      left join (
        select (m.cree_le at time zone 'Europe/Paris')::date as jour,
          count(*) filter (where m.nature = 'achat') as achats,
          count(*) filter (where m.nature in ('pochette', 'pochette_stateres') and m.montant < 0) as pochettes,
          count(*) filter (where m.nature = 'marche_vente') as ventes,
          count(*) filter (where m.nature = 'marche_demande') as demandes,
          count(*) filter (where m.nature = 'revente') as reventes,
          sum(m.montant) filter (where m.nature = 'victoire') as distribues
        from internal.stateres_mouvements m
        where m.cree_le >= v_30 - interval '1 day'
        group by 1
      ) c on c.jour = j.jour::date
    ),

    -- Les huit dernières semaines de la boutique, celle en cours comprise : avant et depuis la boutique tournante.
    'par_semaine', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'semaine', s.semaine,
          'debut', internal.boutique_semaine_debut(s.semaine),
          'achats', coalesce(c.achats, 0),
          'pochettes', coalesce(c.pochettes, 0),
          'ventes', coalesce(c.ventes, 0),
          'demandes', coalesce(c.demandes, 0))
        order by s.semaine), '[]'::jsonb)
      from generate_series(v_semaine - 7, v_semaine) as s (semaine)
      left join (
        select internal.boutique_semaine(m.cree_le) as semaine,
          count(*) filter (where m.nature = 'achat') as achats,
          count(*) filter (where m.nature in ('pochette', 'pochette_stateres') and m.montant < 0) as pochettes,
          count(*) filter (where m.nature = 'marche_vente') as ventes,
          count(*) filter (where m.nature = 'marche_demande') as demandes
        from internal.stateres_mouvements m
        where m.cree_le >= internal.boutique_semaine_debut(v_semaine - 7)
        group by 1
      ) c on c.semaine = s.semaine
    ),

    -- Les ventes des 30 derniers jours, par rareté : combien, et le prix payé en part du prix de la boutique d'aujourd'hui.
    'prix_30', (
      select coalesce(jsonb_agg(jsonb_build_object('rarete', v.rarete, 'ventes', v.ventes, 'part_moyenne', v.part) order by v.rang), '[]'::jsonb)
      from (
        select r.rarete, min(p.prix) as rang, count(*) as ventes,
          round(avg(x.prix * 100.0 / nullif(internal.marche_plafond(x.emplacement, x.objet), 0)))::integer as part
        from (
          select m.emplacement, m.objet, m.prix from internal.marche_offres m where m.etat = 'vendue' and m.ferme_le >= v_30
          union all
          select d.emplacement, d.objet, d.prix from internal.marche_demandes d where d.etat = 'servie' and d.ferme_le >= v_30
        ) x
        cross join lateral (select internal.marche_rarete(x.emplacement, x.objet) as rarete) r
        join internal.village_prix p on p.rarete = r.rarete
        group by r.rarete
      ) v
    ),

    -- Le temps, en secondes, entre la mise en vente et la vente, ou la demande et son service (médiane des 30 derniers jours).
    'delais_30', jsonb_build_object(
      'offres', (select round(extract(epoch from percentile_cont(0.5) within group (order by m.ferme_le - m.cree_le)))::bigint
                 from internal.marche_offres m where m.etat = 'vendue' and m.ferme_le >= v_30),
      'demandes', (select round(extract(epoch from percentile_cont(0.5) within group (order by d.ferme_le - d.cree_le)))::bigint
                   from internal.marche_demandes d where d.etat = 'servie' and d.ferme_le >= v_30)
    ),

    -- Les objets les plus demandés et les plus en vente maintenant, huit chacun.
    'plus_demandes', (
      select coalesce(jsonb_agg(jsonb_build_object('emplacement', g.emplacement, 'objet', g.objet, 'nombre', g.nombre, 'prix', g.prix) order by g.nombre desc, g.prix desc, g.emplacement, g.objet), '[]'::jsonb)
      from (
        select d.emplacement, d.objet, count(*) as nombre, max(d.prix) as prix
        from internal.marche_demandes d where d.etat = 'ouverte' and d.expire_le > v_maintenant
        group by 1, 2 order by 3 desc, 4 desc, 1, 2 limit 8
      ) g
    ),
    'plus_offerts', (
      select coalesce(jsonb_agg(jsonb_build_object('emplacement', g.emplacement, 'objet', g.objet, 'nombre', g.nombre, 'prix', g.prix) order by g.nombre desc, g.prix, g.emplacement, g.objet), '[]'::jsonb)
      from (
        select m.emplacement, m.objet, count(*) as nombre, min(m.prix) as prix
        from internal.marche_offres m where m.etat = 'ouverte' and m.expire_le > v_maintenant
        group by 1, 2 order by 3 desc, 4, 1, 2 limit 8
      ) g
    ),

    -- Les quinze dernières ventes gardées, sans nom : l'objet, le prix, celui de la boutique, la voie, et s'il était hors du
    -- rayon à l'heure de la vente (null avant la rotation).
    'dernieres_ventes', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'le', v.le, 'emplacement', v.emplacement, 'objet', v.objet, 'prix', v.prix,
          'prix_boutique', internal.marche_plafond(v.emplacement, v.objet),
          'voie', v.voie,
          'hors_rayon', case when v.le < internal.boutique_tournante_en_place() then null else not internal.marche_en_rayon(v.emplacement, v.objet, v.le) end)
        order by v.le desc), '[]'::jsonb)
      from (
        select x.le, x.emplacement, x.objet, x.prix, x.voie
        from (
          select m.ferme_le as le, m.emplacement, m.objet, m.prix, 'offre' as voie from internal.marche_offres m where m.etat = 'vendue'
          union all
          select d.ferme_le, d.emplacement, d.objet, d.prix, 'demande' from internal.marche_demandes d where d.etat = 'servie'
        ) x
        order by x.le desc
        limit 15
      ) v
    )
  );
end $$;

revoke all on function public.get_village_marche() from public, anon, authenticated;
grant execute on function public.get_village_marche() to authenticated;
