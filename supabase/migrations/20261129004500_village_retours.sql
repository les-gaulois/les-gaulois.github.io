-- QUI REVIENT (28 novembre 2026). Le pilote, sur la maquette du bloc « Qui revient » de l'onglet Village de la Direction :
-- « Oui, construis-le ». En tête de l'onglet, les jours où chaque Gaulois ouvre « Mon Gaulois », combien reviennent après
-- leur arrivée, et ce qu'ils font dans le jeu (« Qui revient » de docs/DIRECTION.md, `src/lib/village/retours.ts`).
--
-- Ne fait qu'ajouter des fonctions de lecture : aucune table, aucune ligne écrite ni effacée, aucun solde touché.
-- - public.get_village_retours() : officiers et au-dessus, comme get_village_economie (la fonction le vérifie elle-même).
-- - internal.retours_gaulois() et internal.retours_venues() : ses deux listes de départ, fermées au site.
--
-- Ce qu'elle lit :
-- - internal.sentier_visites : une ligne par compte et par jour de Paris, cochée par get_mon_sentier à chaque ouverture de
--   « Mon Gaulois » (le jeu lit le pass dès que le Gaulois existe), pendant une saison du pass ; la première date du
--   17 novembre 2026. Avant, rien n'était noté : l'écran le dit (« pas noté ») et ne l'invente pas. Entre deux saisons,
--   rien ne serait noté non plus : une saison suivante s'ajoute toujours avant la fin de la précédente.
-- - internal.gaulois.created_at : le jour d'arrivée d'un Gaulois.
-- - les traces datées des actions, pour « ce qu'ils ont fait ces 7 jours » : le journal des statères (boosters payés,
--   boutique, forge, marché), les boosters de loterie ouverts par le membre, les paliers du pass pris, la dernière tenue
--   enregistrée, les duels (contre un membre ou le boss, et les salles), les coups du casino hors mode GOD, les fusions de
--   la forge et les offres du marché. Un booster offert (départ, palier, lot) s'ouvre sans trace datée : il n'est pas
--   compté. « La main de Gaulois », fermée, n'est pas lue : sa table n'existe peut-être pas encore sur le vrai projet.
--
-- Seuls comptent les comptes validés qui ont créé leur Gaulois. Des totaux seulement, sans aucun nom ni identifiant.

-- Les Gaulois des comptes validés, avec leur jour d'arrivée (heure de Paris).
create or replace function internal.retours_gaulois()
returns table (user_id uuid, arrivee date)
language sql stable security definer set search_path = public, pg_temp as $$
  select g.user_id, internal.sentier_jour(g.created_at)
  from internal.gaulois g
  join public.profiles p on p.user_id = g.user_id
  where p.status = 'validated'
$$;

-- Les jours où chacun de ces Gaulois est venu dans « Mon Gaulois ».
create or replace function internal.retours_venues()
returns table (user_id uuid, jour date)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.user_id, v.jour
  from internal.sentier_visites v
  where exists (select 1 from internal.retours_gaulois() g where g.user_id = v.user_id)
$$;

revoke all on function internal.retours_gaulois() from public, anon, authenticated;
revoke all on function internal.retours_venues() from public, anon, authenticated;

create or replace function public.get_village_retours() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_detail text;
  v_aujourdhui date := internal.sentier_jour(now());
  -- Les 7 derniers jours, aujourd'hui compris.
  v_debut date := internal.sentier_jour(now()) - 6;
  v_depuis date;
  v_gaulois integer;
  v_sept integer;
  v_fideles integer;
  v_partis integer;
  v_jours jsonb;
  v_arrivees jsonb;
  v_usages jsonb;
begin
  perform internal.require_rank(2);

  select coalesce(min(v.jour), v_aujourdhui) into v_depuis from internal.sentier_visites v;

  select count(*)::integer into v_gaulois from internal.retours_gaulois();

  -- Venus ces 7 jours ; fidèles : venus au moins 6 de ces 7 jours.
  select count(*)::integer, (count(*) filter (where t.jours >= 6))::integer
  into v_sept, v_fideles
  from (
    select v.user_id, count(distinct v.jour) as jours
    from internal.retours_venues() v
    where v.jour between v_debut and v_aujourdhui
    group by v.user_id
  ) t;

  -- Partis : arrivés il y a 7 jours ou plus, et pas venus ces 7 jours.
  select count(*)::integer into v_partis
  from internal.retours_gaulois() g
  where g.arrivee <= v_aujourdhui - 7
    and not exists (select 1 from internal.retours_venues() v where v.user_id = g.user_id and v.jour between v_debut and v_aujourdhui);

  -- Les Gaulois venus chaque jour, sur les 30 derniers jours notés, du plus ancien à aujourd'hui (journée en cours).
  select coalesce(jsonb_agg(jsonb_build_object('jour', d.jour, 'venus', coalesce(n.venus, 0)) order by d.jour), '[]'::jsonb)
  into v_jours
  from (select generate_series(greatest(v_depuis, v_aujourdhui - 29), v_aujourdhui, interval '1 day')::date as jour) d
  left join (select v.jour, count(distinct v.user_id)::integer as venus from internal.retours_venues() v group by v.jour) n on n.jour = d.jour;

  -- Les arrivées, par semaine : avant le premier jour noté, puis chaque semaine (du lundi, ou du premier jour noté).
  -- Le lendemain : venu le jour d'après, compté une fois ce jour fini. 7 et 30 jours après : venu au moins une fois 7
  -- (ou 30) jours ou plus après l'arrivée, compté dès que ce jour est arrivé. Une part sans aucun Gaulois à compter est
  -- « trop tôt » ; le lendemain des arrivées d'avant le premier jour noté, « pas noté ».
  with arrives as (
    select g.user_id, g.arrivee,
      case when g.arrivee < v_depuis then 'avant' else greatest(date_trunc('week', g.arrivee)::date, v_depuis)::text end as semaine
    from internal.retours_gaulois() g
  ),
  parts as (
    select a.semaine,
      count(*)::integer as arrives,
      (count(*) filter (where a.arrivee + 1 < v_aujourdhui))::integer as lendemain_sur,
      (count(*) filter (where a.arrivee + 1 < v_aujourdhui
        and exists (select 1 from internal.retours_venues() v where v.user_id = a.user_id and v.jour = a.arrivee + 1)))::integer as lendemain,
      (count(*) filter (where a.arrivee + 7 <= v_aujourdhui))::integer as sept_sur,
      (count(*) filter (where a.arrivee + 7 <= v_aujourdhui
        and exists (select 1 from internal.retours_venues() v where v.user_id = a.user_id and v.jour >= a.arrivee + 7)))::integer as sept,
      (count(*) filter (where a.arrivee + 30 <= v_aujourdhui))::integer as trente_sur,
      (count(*) filter (where a.arrivee + 30 <= v_aujourdhui
        and exists (select 1 from internal.retours_venues() v where v.user_id = a.user_id and v.jour >= a.arrivee + 30)))::integer as trente
    from arrives a
    group by a.semaine
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'semaine', p.semaine,
      'arrives', p.arrives,
      'lendemain', case when p.semaine = 'avant' then to_jsonb('pas_note'::text)
                        when p.lendemain_sur = 0 then to_jsonb('trop_tot'::text)
                        else jsonb_build_object('revenus', p.lendemain, 'sur', p.lendemain_sur) end,
      'septJours', case when p.sept_sur = 0 then to_jsonb('trop_tot'::text) else jsonb_build_object('revenus', p.sept, 'sur', p.sept_sur) end,
      'trenteJours', case when p.trente_sur = 0 then to_jsonb('trop_tot'::text) else jsonb_build_object('revenus', p.trente, 'sur', p.trente_sur) end
    ) order by p.semaine <> 'avant', p.semaine), '[]'::jsonb)
  into v_arrivees
  from parts p;

  -- Ce qu'ils ont fait ces 7 jours : parmi les Gaulois venus, combien ont fait chaque chose au moins une fois.
  with semaine as (
    select distinct v.user_id from internal.retours_venues() v where v.jour between v_debut and v_aujourdhui
  ),
  faits as (
    select 'boosters'::text as partie, m.user_id from internal.stateres_mouvements m
      where m.nature in ('pochette', 'pochette_stateres') and m.montant < 0 and internal.sentier_jour(m.cree_le) between v_debut and v_aujourdhui
    union all
    select 'loterie', b.user_id from internal.loterie_boosters b
      where b.par_le_membre and internal.sentier_jour(b.ouvert_le) between v_debut and v_aujourdhui
    union all
    select 'pass', s.user_id from internal.sentier_pris s
      where internal.sentier_jour(s.pris_le) between v_debut and v_aujourdhui
    union all
    select 'vestiaire', g.user_id from internal.gaulois g
      where internal.sentier_jour(g.updated_at) between v_debut and v_aujourdhui
    union all
    select 'duel', d.user_id from internal.duel_parties d
      where d.jour between v_debut and v_aujourdhui
    union all
    select 'duel', x.joueur from internal.duel_matchs d
      cross join lateral (values (d.joueur_a), (d.joueur_b)) as x (joueur)
      where x.joueur is not null and d.jour between v_debut and v_aujourdhui
    union all
    select 'casino', c.user_id from internal.casino_parties c
      where not c.god and internal.sentier_jour(c.cree_le) between v_debut and v_aujourdhui
    union all
    select 'boutique', m.user_id from internal.stateres_mouvements m
      where m.nature = 'achat' and internal.sentier_jour(m.cree_le) between v_debut and v_aujourdhui
    union all
    select 'forge', m.user_id from internal.stateres_mouvements m
      where m.nature = 'gravure' and internal.sentier_jour(m.cree_le) between v_debut and v_aujourdhui
    union all
    select 'forge', f.user_id from internal.forge_fusions f
      where internal.sentier_jour(f.cree_le) between v_debut and v_aujourdhui
    union all
    select 'marche', m.user_id from internal.stateres_mouvements m
      where m.nature in ('marche_achat', 'marche_demande') and internal.sentier_jour(m.cree_le) between v_debut and v_aujourdhui
    union all
    select 'marche', o.vendeur_id from internal.marche_offres o
      where internal.sentier_jour(o.cree_le) between v_debut and v_aujourdhui
  )
  select jsonb_agg(jsonb_build_object('partie', p.partie, 'gaulois', (
      select count(distinct f.user_id)::integer from faits f join semaine s on s.user_id = f.user_id where f.partie = p.partie
    )) order by p.ordre)
  into v_usages
  from (values (1, 'boosters'), (2, 'loterie'), (3, 'pass'), (4, 'vestiaire'), (5, 'duel'), (6, 'casino'), (7, 'boutique'), (8, 'forge'), (9, 'marche'))
    as p (ordre, partie);

  return jsonb_build_object(
    'ok', true,
    'lu_le', now(),
    'depuis', v_depuis,
    'aujourdhui', v_aujourdhui,
    'gaulois', v_gaulois,
    'septJours', v_sept,
    'fideles', v_fideles,
    'partis', v_partis,
    'jours', v_jours,
    'arrivees', v_arrivees,
    'usages', v_usages
  );
exception when sqlstate 'GA001' then
  get stacked diagnostics v_detail = pg_exception_detail;
  return internal.error_json(sqlerrm, v_detail);
end $$;

-- Officiers et au-dessus pour la lecture : la fonction le vérifie elle-même.
revoke all on function public.get_village_retours() from public, anon, authenticated;
grant execute on function public.get_village_retours() to authenticated;
