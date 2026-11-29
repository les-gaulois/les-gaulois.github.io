-- Le marché à part de la boutique (29 novembre 2026). Le pilote : « travailler sur une interface pour séparer le marché de
-- la boutique, je veux des interfaces graphiques de l'évolution des prix des différents échanges », « développe davantage le
-- système économie échange », puis, devant la maquette allégée : « Construis-le ». Formes des réponses :
-- src/lib/village/cours-du-marche.ts (`lireCoursDuMarche`, `lireFicheDuCours`, `lireMesEchanges`) et contrat.ts.
--
-- 1. Le cours, en lecture, pour un membre validé, sans aucun nom de membre et au jour près (jamais l'heure d'une vente) :
--    - get_cours_du_marche : les ventes des 30 derniers jours, par objet, par rareté (en part du prix de la boutique) et par
--      jour, et pour chaque objet échangé ou en vente : son prix à la boutique, son dernier prix, ses médianes des 7 jours et des 7 d'avant, le
--      moins cher de ses offres, le plus cher de ses demandes, ses exemplaires dans le clan, s'il est en rayon à la boutique.
--    - get_cours_d_un_objet : les jours où l'objet était en rayon (les bandes de sa courbe), son carnet groupé par prix,
--      l'offre la moins chère et la demande la plus chère d'un autre membre (leur numéro, pour acheter_offre et
--      servir_demande, déjà en place), et ce que l'appelant en possède.
--    - get_mes_echanges : à son seul titulaire, son solde, ses offres et demandes ouvertes, ce qu'il a acheté et vendu.
--    Les ventes se lisent dans les tables du marché, comme le tableau de la Direction (20261119000200) : une offre ou une
--    demande close s'y efface au bout de 30 jours, d'où les 30 jours du cours. Le prix de la boutique d'une vente est celui
--    d'aujourd'hui (internal.marche_plafond).
--
-- 2. Les ordres qui se croisent seuls : deux fonctions nouvelles, qui reprennent celles d'avant sans les remplacer.
--    - demander_au_marche : si un autre membre vend déjà l'objet à ce prix ou moins, l'achat se fait aussitôt au prix de son
--      offre (la moins chère, puis la plus ancienne), par acheter_offre ; sinon la demande est posée, par poser_demande.
--    - vendre_au_marche : si un autre membre cherche déjà l'objet à ce prix ou plus, la vente se fait aussitôt au prix de sa
--      demande (la plus chère, puis la plus ancienne), par servir_demande ; sinon l'objet est mis en vente, par
--      mettre_en_vente.
--    Elles comptent l'appel et vérifient le compte, puis prennent le verrou du marché avant de chercher : rien ne se croise
--    pendant la recherche ; demander_au_marche crédite d'abord les points rapportés au clan. Un croisement refusé
--    (offre prise entre-temps, solde trop court, exemplaire porté…) laisse place à la pose de l'ordre, qui dit son propre
--    refus s'il y en a un. Un compte en essai du mode GOD ne croise rien : poser_demande le refuse déjà. Toutes les règles
--    restent celles d'avant : le plafond au prix de la boutique, un objet acheté au marché ne se revend pas, 5 offres et 5
--    demandes, 14 jours. Le jeu ne crée ni ne retire aucun statère : le prix va de l'acheteur au vendeur.
--
-- Huit fonctions ajoutées (trois internes, cinq publiques), rien de remplacé, aucune table ni donnée touchée. Rejouée, elle
-- se remplace par la même.

/* ---------- Ce que le cours lit ---------- */

-- Les ventes des 30 derniers jours : l'heure (pour les fenêtres de 7 jours, jamais rendue), le jour à Paris, l'objet, sa
-- rareté, le prix payé, et sa part du prix de la boutique d'aujourd'hui, en centièmes arrondis.
create or replace function internal.marche_ventes_30() returns table (le timestamptz, jour date, emplacement text, objet text, rarete text, prix integer, part integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.le, (x.le at time zone 'Europe/Paris')::date, x.emplacement, x.objet, o.rarete, x.prix,
    round(x.prix * 100.0 / nullif(internal.marche_plafond(x.emplacement, x.objet), 0))::integer
  from (
    select m.ferme_le as le, m.emplacement, m.objet, m.prix from internal.marche_offres m where m.etat = 'vendue' and m.ferme_le >= now() - interval '30 days'
    union all
    select d.ferme_le, d.emplacement, d.objet, d.prix from internal.marche_demandes d where d.etat = 'servie' and d.ferme_le >= now() - interval '30 days'
  ) x
  join internal.gaulois_objets o on o.emplacement = x.emplacement and o.objet = x.objet
$$;

-- Les offres que le marché montre : ouvertes, pas finies, d'un vendeur validé (comme internal.marche_json).
create or replace function internal.marche_offres_visibles() returns table (id bigint, vendeur_id uuid, emplacement text, objet text, prix integer, cree_le timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.vendeur_id, m.emplacement, m.objet, m.prix, m.cree_le
  from internal.marche_offres m
  join public.profiles p on p.user_id = m.vendeur_id
  where m.etat = 'ouverte' and m.expire_le > now() and p.status = 'validated'
$$;

-- Les demandes qu'un vendeur peut servir : ouvertes, pas finies, d'un acheteur validé hors du mode GOD, au plus au prix de la
-- boutique, dont l'acheteur n'a pas déjà l'objet ni ne le vend lui-même (les refus de servir_demande).
create or replace function internal.marche_demandes_visibles() returns table (id bigint, acheteur_id uuid, emplacement text, objet text, prix integer, cree_le timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.acheteur_id, d.emplacement, d.objet, d.prix, d.cree_le
  from internal.marche_demandes d
  join public.profiles p on p.user_id = d.acheteur_id
  where d.etat = 'ouverte' and d.expire_le > now() and p.status = 'validated'
    and not exists (select 1 from internal.village_god g where g.user_id = d.acheteur_id)
    and d.prix <= coalesce(internal.marche_plafond(d.emplacement, d.objet), 0)
    and not exists (select 1 from internal.gaulois_inventaire i where i.user_id = d.acheteur_id and i.emplacement = d.emplacement and i.objet = d.objet)
    and not exists (select 1 from internal.marche_offres m where m.vendeur_id = d.acheteur_id and m.etat = 'ouverte' and m.emplacement = d.emplacement and m.objet = d.objet)
$$;

revoke all on function internal.marche_ventes_30() from public, anon, authenticated;
revoke all on function internal.marche_offres_visibles() from public, anon, authenticated;
revoke all on function internal.marche_demandes_visibles() from public, anon, authenticated;

/* ---------- 1. Le cours ---------- */

-- `CoursDuMarche` : { ok, lu_le, depuis, aujourdhui, semaine, par_jour, par_rarete, objets }. `depuis` : le jour de la
-- première vente gardée, au plus 29 jours avant aujourd'hui (aujourd'hui sans vente). Refus : ceux de get_marche.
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
          -- Les exemplaires du clan : ceux des inventaires des comptes validés (hors essai du mode GOD) et ceux en vente.
          'exemplaires', coalesce((select sum(i.quantite) from internal.gaulois_inventaire i
                                   join public.profiles p on p.user_id = i.user_id and p.status = 'validated'
                                   where i.emplacement = c.emplacement and i.objet = c.objet
                                     and not exists (select 1 from internal.village_god g where g.user_id = i.user_id)), 0)
                         + (select count(*) from internal.marche_offres_visibles() m where m.emplacement = c.emplacement and m.objet = c.objet),
          'en_rayon', internal.boutique_en_rayon(c.emplacement, c.objet, now()),
          'revient_le', case when t.tour is null or internal.boutique_en_rayon(c.emplacement, c.objet, now()) then null else (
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

-- `FicheDuCours` d'un objet payant : { ok, emplacement, objet, prix_boutique, jours_en_rayon, offres, demandes, offre,
-- demande, possede, vendables }. `jours_en_rayon` : les jours des 30 derniers où l'objet était en rayon à midi, heure de
-- Paris (tous avant la rotation). `offres` et `demandes` : le carnet, { prix, nombre }, la moins chère ou la plus chère
-- d'abord. `offre` et `demande` : { id, prix } de l'offre la moins chère et de la demande la plus chère d'un autre membre,
-- ou null. `vendables` : les exemplaires que les règles d'une mise en vente laissent partir. Refus : unknown_objet, et ceux
-- de get_marche.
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
  return jsonb_build_object(
    'ok', true,
    'emplacement', p_emplacement,
    'objet', p_objet,
    'prix_boutique', internal.marche_plafond(p_emplacement, p_objet),
    'jours_en_rayon', (
      select coalesce(jsonb_agg(j.jour::date order by j.jour), '[]'::jsonb)
      from generate_series((v_aujourdhui - 29)::timestamp, v_aujourdhui::timestamp, interval '1 day') j(jour)
      where ((j.jour::date + time '12:00') at time zone 'Europe/Paris') < internal.boutique_tournante_en_place()
        or internal.boutique_en_rayon(p_emplacement, p_objet, (j.jour::date + time '12:00') at time zone 'Europe/Paris')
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

-- `MesEchanges`, à son seul titulaire : { ok, solde, mis_de_cote, offres, demandes, historique }. `offres` et `demandes` :
-- les siennes, ouvertes, { id, emplacement, objet, prix, expire_le }. `historique` : ses achats et ventes gardés (30 jours),
-- { jour, emplacement, objet, prix, sens }, les plus récents d'abord, vingt au plus. Refus : ceux de get_marche.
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
    )
  );
end $$;

revoke all on function public.get_mes_echanges() from public, anon, authenticated;
grant execute on function public.get_mes_echanges() to authenticated;

/* ---------- 2. Les ordres qui se croisent seuls ---------- */

-- Demander un objet : acheté aussitôt à l'offre la moins chère d'un autre membre si elle est à ce prix ou moins (réponse
-- d'acheter_offre, avec `croise` : { sens: 'achat', emplacement, objet, prix }), sinon demande posée (réponse et refus de
-- poser_demande).
create or replace function public.demander_au_marche(p_emplacement text, p_objet text, p_prix numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
  v_offre bigint;
  v_prix integer;
  v_reponse jsonb;
begin
  -- La limite des appels et le compte d'abord, comme toute fonction du marché : un compte qui n'entre pas au marché ne prend
  -- pas son verrou.
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.marche_membre();
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  -- Le verrou du marché avant de chercher : aucune offre ne change pendant la recherche et l'achat.
  perform internal.marche_verrou();
  perform internal.marche_expirer();
  -- Les points rapportés au clan pas encore crédités le sont avant de chercher, comme poser_demande le fait avant de
  -- débiter : sinon un solde encore à créditer ferait refuser l'achat, puis poser la demande face à l'offre.
  if exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
    perform internal.crediter_stateres(v_uid);
  end if;
  if p_prix is not null and p_prix = trunc(p_prix) and p_prix >= 1 and p_prix <= coalesce(internal.marche_plafond(p_emplacement, p_objet), 0)
    and not exists (select 1 from internal.village_god g where g.user_id = v_uid) then
    select m.id, m.prix into v_offre, v_prix
    from internal.marche_offres_visibles() m
    where m.emplacement = p_emplacement and m.objet = p_objet and m.prix <= p_prix and m.vendeur_id <> v_uid
    order by m.prix, m.cree_le, m.id limit 1;
    if v_offre is not null then
      v_reponse := public.acheter_offre(v_offre);
      if coalesce((v_reponse ->> 'ok')::boolean, false) then
        return v_reponse || jsonb_build_object('croise', jsonb_build_object('sens', 'achat', 'emplacement', p_emplacement, 'objet', p_objet, 'prix', v_prix));
      end if;
    end if;
  end if;
  return public.poser_demande(p_emplacement, p_objet, p_prix);
end $$;

revoke all on function public.demander_au_marche(text, text, numeric) from public, anon, authenticated;
grant execute on function public.demander_au_marche(text, text, numeric) to authenticated;

-- Vendre un objet : vendu aussitôt à la demande la plus chère d'un autre membre si elle est à ce prix ou plus (réponse de
-- servir_demande, avec `croise` : { sens: 'vente', emplacement, objet, prix }), sinon mis en vente (réponse et refus de
-- mettre_en_vente).
create or replace function public.vendre_au_marche(p_emplacement text, p_objet text, p_prix numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
  v_demande bigint;
  v_prix integer;
  v_reponse jsonb;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.marche_membre();
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
  perform internal.marche_verrou();
  perform internal.marche_expirer();
  if p_prix is not null and p_prix = trunc(p_prix) and p_prix >= 1 and p_prix <= coalesce(internal.marche_plafond(p_emplacement, p_objet), 0)
    and not exists (select 1 from internal.village_god g where g.user_id = v_uid) then
    select d.id, d.prix into v_demande, v_prix
    from internal.marche_demandes_visibles() d
    where d.emplacement = p_emplacement and d.objet = p_objet and d.prix >= p_prix and d.acheteur_id <> v_uid
    order by d.prix desc, d.cree_le, d.id limit 1;
    if v_demande is not null then
      v_reponse := public.servir_demande(v_demande);
      if coalesce((v_reponse ->> 'ok')::boolean, false) then
        return v_reponse || jsonb_build_object('croise', jsonb_build_object('sens', 'vente', 'emplacement', p_emplacement, 'objet', p_objet, 'prix', v_prix));
      end if;
    end if;
  end if;
  return public.mettre_en_vente(p_emplacement, p_objet, p_prix);
end $$;

revoke all on function public.vendre_au_marche(text, text, numeric) from public, anon, authenticated;
grant execute on function public.vendre_au_marche(text, text, numeric) to authenticated;
