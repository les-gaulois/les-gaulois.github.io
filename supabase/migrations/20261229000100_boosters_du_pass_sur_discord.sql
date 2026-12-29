-- Les boosters du pass annoncés sur Discord (29 décembre 2026, le pilote : « j'ai ouvert un booster sur Discord en privé, il ne
-- s'est pas affiché dans village des gaulois »).
--
-- achats_du_village() lit le journal des statères, les premiers pas et la semaine du guerrier. Un palier du pass est offert :
-- aucune ligne au journal, donc rien d'annoncé, qu'il soit pris sur le site ou par le panneau /boosters.
--
-- Comme pour les premiers pas (20261227000600), chaque prise reçoit un numéro de la suite du journal. Celles de moins de
-- 48 heures partent au passage suivant ; les plus anciennes restent sans numéro, jamais annoncées. Le dernier palier a déjà
-- son affiche (affiches_a_envoyer) : il n'est pas annoncé une seconde fois. À installer APRÈS la mise en ligne du site : le
-- robot d'avant sauterait ces lignes sans les annoncer.
--
-- Une colonne ajoutée, deux fonctions reprises de 20261227000800 avec les seuls ajouts dits. Rien n'est effacé, aucun statère
-- créé. Rejouée, elle ne change plus rien.

alter table internal.sentier_pris add column if not exists annonce bigint;
update internal.sentier_pris x set annonce = nextval('internal.stateres_mouvements_id_seq'::regclass)
where x.annonce is null and x.pris_le > now() - interval '48 hours';
alter table internal.sentier_pris alter column annonce set default nextval('internal.stateres_mouvements_id_seq'::regclass);
create unique index if not exists sentier_pris_annonce on internal.sentier_pris (annonce);

create or replace function public.achats_du_village(p_apres bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_avant timestamptz := now() - interval '2 minutes';
  v_borne bigint;
  v_jusqu_a bigint;
  v_achats jsonb;
begin
  if p_apres is not null and p_apres < 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;

  -- Le premier achat trop récent : rien ne se lit à partir de lui.
  select coalesce(min(m.id), 9223372036854775807) into v_borne
  from (
    select j.id from internal.stateres_mouvements j where j.nature in ('achat', 'pochette', 'marche_achat') and j.cree_le > v_avant
    union all
    select x.annonce from internal.premiers_pas_pris x where x.pris_le > v_avant
    union all
    select x.annonce from internal.semaine_creatures x where x.choisie_le > v_avant
    union all
    select x.annonce from internal.sentier_pris x where x.annonce is not null and x.pris_le > v_avant
  ) m;

  -- Premier passage : le dernier numéro seulement.
  if p_apres is null then
    select coalesce(max(m.id), 0) into v_jusqu_a
    from (
      select j.id from internal.stateres_mouvements j where j.nature in ('achat', 'pochette', 'marche_achat')
      union all
      select x.annonce from internal.premiers_pas_pris x
      union all
      select x.annonce from internal.semaine_creatures x
      union all
      select x.annonce from internal.sentier_pris x where x.annonce is not null
    ) m
    where m.id < v_borne;
    return jsonb_build_object('ok', true, 'jusqu_a', v_jusqu_a, 'achats', '[]'::jsonb);
  end if;

  with lus as (
    select m.id, m.user_id, m.nature, m.ref, m.cree_le
    from internal.stateres_mouvements m
    where m.id > p_apres and m.id < v_borne and m.nature in ('achat', 'pochette', 'marche_achat')
    union all
    -- Ajout de 20261227000600 : un booster des premiers pas.
    select x.annonce, x.user_id, 'premiers_pas', x.emplacement || '/' || x.objet, x.pris_le
    from internal.premiers_pas_pris x
    where x.annonce > p_apres and x.annonce < v_borne
    union all
    -- Ajout de 20261227000800 : la créature de la semaine du guerrier.
    select x.annonce, x.user_id, 'semaine', 'modele/' || x.modele, x.choisie_le
    from internal.semaine_creatures x
    where x.user_id is not null and x.annonce > p_apres and x.annonce < v_borne
    union all
    -- Ajout de 20261229000100 : un booster du pass, sauf le dernier palier, qui a déjà son affiche.
    select x.annonce, x.user_id, 'pass', x.emplacement || '/' || x.objet, x.pris_le
    from internal.sentier_pris x
    join internal.sentier_saisons s on s.saison = x.saison
    where x.palier < s.paliers and x.annonce > p_apres and x.annonce < v_borne
    order by 1
    limit 100
  ),
  objets as (
    select l.id, l.user_id, l.nature, l.cree_le,
      case when l.nature = 'marche_achat' then coalesce(o.emplacement, d.emplacement)
           when l.ref ~ '^[a-z]{1,20}/[a-z][a-z-]{0,39}$' then split_part(l.ref, '/', 1) end as emplacement,
      case when l.nature = 'marche_achat' then coalesce(o.objet, d.objet)
           when l.ref ~ '^[a-z]{1,20}/[a-z][a-z-]{0,39}$' then split_part(l.ref, '/', 2) end as objet
    from lus l
    -- Le `case` garde la conversion : un « emplacement/objet » n'est jamais lu comme un numéro.
    left join internal.marche_offres o
      on l.nature = 'marche_achat'
      and o.id = case when l.ref ~ '^offre/[0-9]{1,18}$' then substring(l.ref from 7)::bigint end
    -- Ajout de 20261119000100 : la demande servie.
    left join internal.marche_demandes d
      on l.nature = 'marche_achat'
      and d.id = case when l.ref ~ '^demande/[0-9]{1,18}$' then substring(l.ref from 9)::bigint end
  )
  select
    (select coalesce(max(l.id), p_apres) from lus l),
    coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id,
        'nature', x.nature,
        'emplacement', x.emplacement,
        'objet', x.objet,
        'compte', p.gaul_number,
        'nom', coalesce(internal.member_pseudo(p.user_id), 'Gaulois n° ' || p.gaul_number),
        'discord', nullif(btrim(pl.discord_name), ''),
        'le', x.cree_le)
      order by x.id), '[]'::jsonb)
  into v_jusqu_a, v_achats
  from objets x
  join public.profiles p on p.user_id = x.user_id
  left join public.private_links pl on pl.user_id = x.user_id
  where p.status = 'validated' and x.emplacement is not null and x.objet is not null;

  return jsonb_build_object('ok', true, 'jusqu_a', v_jusqu_a, 'achats', v_achats);
end $$;

create or replace function public.mentions_discord(p_sorte text, p_cles text[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_mentions jsonb;
begin
  if p_sorte is null or p_sorte not in ('joueurs', 'achats', 'offres', 'demandes', 'casino', 'duels', 'salles', 'mains', 'affiches')
     or p_cles is null or cardinality(p_cles) > 200 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;

  with cles as (
    select distinct c as cle,
      case when p_sorte in ('achats', 'offres', 'demandes', 'casino', 'duels', 'salles', 'mains') and c ~ '^[0-9]{1,18}$' then c::bigint end as num
    from unnest(p_cles) c
    where c is not null
  ),
  comptes as (
    -- Les joueurs d'une partie, d'un classement : par l'empreinte de leur identifiant OpenFront, au pseudo public seulement.
    select c.cle, l.user_id, true as nomme
    from cles c join public.private_links l on l.openfront_hash = c.cle
    where p_sorte = 'joueurs'
    union
    select c.cle, m.user_id, false
    from cles c join internal.stateres_mouvements m on m.id = c.num and m.nature in ('achat', 'pochette', 'marche_achat')
    where p_sorte = 'achats'
    union
    -- Ajout de 20261227000600 : un booster des premiers pas, au numéro que donne achats_du_village().
    select c.cle, x.user_id, false from cles c join internal.premiers_pas_pris x on x.annonce = c.num where p_sorte = 'achats'
    union
    -- Ajout de 20261227000800 : la créature de la semaine du guerrier.
    select c.cle, x.user_id, false from cles c join internal.semaine_creatures x on x.annonce = c.num and x.user_id is not null where p_sorte = 'achats'
    union
    -- Ajout de 20261229000100 : un booster du pass.
    select c.cle, x.user_id, false from cles c join internal.sentier_pris x on x.annonce = c.num where p_sorte = 'achats'
    union
    select c.cle, o.vendeur_id, false from cles c join internal.marche_offres o on o.id = c.num where p_sorte = 'offres'
    union
    select c.cle, d.acheteur_id, false from cles c join internal.marche_demandes d on d.id = c.num where p_sorte = 'demandes'
    union
    select c.cle, p.user_id, false from cles c join internal.casino_parties p on p.id = c.num where p_sorte = 'casino'
    union
    select c.cle, u.user_id, true
    from cles c join internal.duel_parties d on d.id = c.num
    cross join lateral (values (d.user_id), (case when d.contre = 'membre' then d.adversaire end)) u(user_id)
    where p_sorte = 'duels'
    union
    select c.cle, u.user_id, true
    from cles c join internal.duel_matchs m on m.id = c.num
    cross join lateral (values (m.joueur_a), (m.joueur_b)) u(user_id)
    where p_sorte = 'salles'
    union
    select c.cle, d.user_id, true from cles c join internal.main_parties d on d.id = c.num where p_sorte = 'mains'
    union
    -- Les affiches, à la référence que donne affiches_a_envoyer() : « loterie/<mardi> », « pass/<saison>/<numéro de Gaulois> ».
    select c.cle, p.user_id, false
    from cles c join internal.loterie_parts p on c.cle = 'loterie/' || p.tirage and p.rang is not null
    where p_sorte = 'affiches'
    union
    select c.cle, pr.user_id, false
    from cles c join public.profiles pr on c.cle ~ '^pass/[a-z0-9-]{1,40}/[a-z0-9]{1,32}$'
      and split_part(c.cle, '/', 3) = coalesce(pr.gaul_number::text, md5(pr.user_id::text))
    where p_sorte = 'affiches'
    union
    -- « victoire/<résumé de l'empreinte> » : la première victoire d'un nouveau, au pseudo public.
    select c.cle, l.user_id, true
    from cles c join public.private_links l on l.openfront_hash is not null and c.cle = 'victoire/' || md5(l.openfront_hash)
    where p_sorte = 'affiches'
  ),
  trouves as (
    select x.cle, l.discord_id
    from comptes x
    join public.profiles p on p.user_id = x.user_id and p.status = 'validated'
    join public.private_links l on l.user_id = x.user_id and l.discord_id ~ '^[0-9]{17,20}$'
    where not x.nomme or internal.member_pseudo(x.user_id) is not null
  )
  select coalesce(jsonb_object_agg(t.cle, t.ids), '{}'::jsonb) into v_mentions
  from (select cle, jsonb_agg(distinct discord_id) as ids from trouves group by cle) t;

  return jsonb_build_object('ok', true, 'mentions', v_mentions);
end $$;

-- Les droits ne changent pas : seule la clé de service, celle du robot, les appelle.
revoke all on function public.achats_du_village(bigint) from public, anon, authenticated;
revoke all on function public.mentions_discord(text, text[]) from public, anon, authenticated;
grant execute on function public.achats_du_village(bigint) to service_role;
grant execute on function public.mentions_discord(text, text[]) to service_role;

notify pgrst, 'reload schema';
