-- Le marché sans plafond de prix (27 décembre 2026). Le pilote : « je veux que tu m'enlèves le plafond de limite de vente d'un
-- item, je veux que le marché se régule tout seul avec la demande et achat ». Avant, une offre ou une demande allait de 1 statère
-- au prix de référence de la rareté (internal.marche_plafond). Désormais le vendeur et l'acheteur fixent leur prix.
--
-- - internal.marche_plafond ne change pas (son nom non plus : bien des lectures l'appellent) : il n'est plus que le prix de
--   référence, un repère affiché (`prix_boutique`, `prix_max` des doubles, les parts en pour cent). Une chose sans prix de
--   référence (gratuite, divine, de saison) ne passe toujours pas au marché.
-- - internal.marche_prix_max, ajoutée : 1 000 000 de statères, la borne que les tables internal.marche_offres,
--   internal.marche_demandes et internal.stateres_mouvements posent déjà à un montant ; null sans prix de référence. C'est une
--   garde technique : sans elle, un nombre plus grand ferait une erreur au lieu du refus prix_invalide.
-- - Une baisse des prix de référence (Direction, village) ne ferme plus aucune offre ni demande.
-- - Le reste ne change pas : 5 offres et 5 demandes, 14 jours, un objet acheté au marché ne se revend pas, le prix va en entier
--   de l'acheteur au vendeur, aucun statère créé, rien pendant un essai du mode GOD.
--
-- Une fonction ajoutée, huit remplacées, chacune depuis sa dernière version, où seule la borne du prix change :
-- internal.marche_fermer_au_dessus_des_prix, internal.marche_demandes_a_fermer, internal.marche_demandes_visibles,
-- mettre_en_vente, poser_demande, servir_demande (20261130000200), demander_au_marche et vendre_au_marche (20261129008000).
-- Aucune table, colonne ni donnée touchée. Rejouée, elle ne change plus rien.

-- Le plus haut prix qu'une offre ou une demande peut porter ; null : la chose ne passe pas au marché.
create or replace function internal.marche_prix_max(p_emplacement text, p_objet text) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select case when internal.marche_plafond(p_emplacement, p_objet) is not null then 1000000 end
$$;

revoke all on function internal.marche_prix_max(text, text) from public, anon, authenticated;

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
    where m.etat = 'ouverte' and m.prix > internal.marche_prix_max(m.emplacement, m.objet)
    order by 1
  loop
    perform internal.village_verrou(v_vendeur);
  end loop;
  for v_o in
    update internal.marche_offres m set etat = 'expiree', ferme_le = now()
    where m.etat = 'ouverte' and m.prix > internal.marche_prix_max(m.emplacement, m.objet)
    returning m.vendeur_id, m.emplacement, m.objet, m.origine
  loop
    perform internal.marche_rendre(v_o.vendeur_id, v_o.emplacement, v_o.objet, v_o.origine, now());
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function internal.marche_fermer_au_dessus_des_prix() from public, anon, authenticated;

create or replace function internal.marche_demandes_a_fermer() returns table (id bigint, acheteur_id uuid, prix integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.acheteur_id, d.prix
  from internal.marche_demandes d
  where d.etat = 'ouverte' and (
    d.expire_le <= now()
    or d.prix > coalesce(internal.marche_prix_max(d.emplacement, d.objet), 0)
    or internal.marche_deja_a_soi(d.acheteur_id, d.emplacement, d.objet)
  )
$$;

revoke all on function internal.marche_demandes_a_fermer() from public, anon, authenticated;

create or replace function internal.marche_demandes_visibles() returns table (id bigint, acheteur_id uuid, emplacement text, objet text, prix integer, cree_le timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, d.acheteur_id, d.emplacement, d.objet, d.prix, d.cree_le
  from internal.marche_demandes d
  join public.profiles p on p.user_id = d.acheteur_id
  where d.etat = 'ouverte' and d.expire_le > now() and p.status = 'validated'
    and not exists (select 1 from internal.village_god g where g.user_id = d.acheteur_id)
    and d.prix <= coalesce(internal.marche_prix_max(d.emplacement, d.objet), 0)
    and not internal.marche_deja_a_soi(d.acheteur_id, d.emplacement, d.objet)
$$;

revoke all on function internal.marche_demandes_visibles() from public, anon, authenticated;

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
      v_plafond := internal.marche_prix_max(p_emplacement, p_objet);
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
    v_plafond := internal.marche_prix_max(p_emplacement, p_objet);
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
    v_plafond := internal.marche_prix_max(p_emplacement, p_objet);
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
    v_plafond := internal.marche_prix_max(v_demande.emplacement, v_demande.objet);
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
  if p_prix is not null and p_prix = trunc(p_prix) and p_prix >= 1 and p_prix <= coalesce(internal.marche_prix_max(p_emplacement, p_objet), 0)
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
  if p_prix is not null and p_prix = trunc(p_prix) and p_prix >= 1 and p_prix <= coalesce(internal.marche_prix_max(p_emplacement, p_objet), 0)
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
