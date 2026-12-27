-- « Les premiers pas du Gaulois » pour tous (27 décembre 2026, le pilote : « je veux que tout le monde a accès, même les anciens
-- joueurs »).
--
-- Trois fonctions de 20261227000200 remplacées par les mêmes, sans la condition « nouveau » : la route se montre et s'ouvre à tout
-- membre de la liste officielle au compte validé, avec son Gaulois. Le reste ne change pas : une fois par compte et par joueur
-- OpenFront, aucun statère créé, rien pendant le mode GOD. « nouveau » (moins de 20 parties) ne sert plus qu'à la mission du pass
-- et à l'affiche de la première victoire. L'étape « à plusieurs » d'un ancien demande une partie encore connue du serveur.
-- Aucune table touchée, aucune donnée effacée. Rejouée, elle se remplace par la même.

-- Dans la réponse, « route » est null : pas encore lu dans la liste, compte pas encore validé, sans Gaulois, ou cinq étapes ouvertes.
create or replace function public.get_premiers_pas() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_empreinte text;
  v_f record;
begin
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status, l.openfront_hash into v_status, v_empreinte
  from public.profiles p left join public.private_links l on l.user_id = p.user_id where p.user_id = v_uid;
  if not found then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  select * into v_f from internal.premiers_pas_faits(v_empreinte);
  if v_status <> 'validated' or not found
     or not exists (select 1 from internal.gaulois g where g.user_id = v_uid)
     or not exists (
       select 1 from internal.premiers_pas_etapes() e
       where not exists (select 1 from internal.premiers_pas_donnes d where d.empreinte = v_empreinte and d.etape = e.etape)
         and not exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape)) then
    return jsonb_build_object('ok', true, 'route', null);
  end if;
  return jsonb_build_object('ok', true, 'route', jsonb_build_object(
    'parties', v_f.parties,
    'etapes', (
      select jsonb_agg(jsonb_build_object(
          'etape', e.etape, 'code', e.code, 'rarete', e.rarete,
          'atteinte', internal.premiers_pas_atteinte(e.code, v_f.parties, v_f.victoires, v_f.ensemble),
          -- Par ce compte, ou par un compte d'avant du même joueur (sans objet à montrer) : les deux refus de l'ouverture.
          'ouverte', exists (select 1 from internal.premiers_pas_donnes d where d.empreinte = v_empreinte and d.etape = e.etape)
            or exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape),
          'pris', (select jsonb_build_object('emplacement', x.emplacement, 'objet', x.objet)
                   from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = e.etape))
        order by e.etape)
      from internal.premiers_pas_etapes() e)));
end $$;

create or replace function public.ouvrir_premier_pas(p_etape integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_empreinte text;
  v_f record;
  v_code text;
  v_rarete text;
  v_emplacement text;
  v_objet text;
  v_quantite integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    select e.code, e.rarete into v_code, v_rarete from internal.premiers_pas_etapes() e where e.etape = p_etape;
    if v_code is null then perform internal.fail('unknown_palier'); end if;
    select l.openfront_hash into v_empreinte from public.private_links l where l.user_id = v_uid;
    select * into v_f from internal.premiers_pas_faits(v_empreinte);
    if not found or not internal.premiers_pas_atteinte(v_code, v_f.parties, v_f.victoires, v_f.ensemble) then
      perform internal.fail('palier_pas_atteint');
    end if;
    insert into internal.premiers_pas_donnes (empreinte, etape) values (v_empreinte, p_etape) on conflict do nothing;
    if not found or exists (select 1 from internal.premiers_pas_pris x where x.user_id = v_uid and x.etape = p_etape) then
      perform internal.fail('deja_pris');
    end if;
    -- Un objet que le compte n'a pas d'abord ; à égalité, le hasard. Comme internal.sentier_prendre.
    select o.emplacement, o.objet into v_emplacement, v_objet
    from internal.gaulois_objets o
    where o.rarete = v_rarete and not o.gratuit
    order by exists (select 1 from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = o.emplacement and i.objet = o.objet),
             internal.village_hasard()
    limit 1;
    if v_objet is null then perform internal.fail('invalid_request'); end if;
    insert into internal.gaulois_inventaire as i (user_id, emplacement, objet, quantite, origine)
    values (v_uid, v_emplacement, v_objet, 1, 'pochette')
    on conflict (user_id, emplacement, objet) do update
      set quantite = i.quantite + 1, origine = excluded.origine, acquis_le = now()
    returning i.quantite into v_quantite;
    insert into internal.premiers_pas_pris (user_id, etape, empreinte, emplacement, objet)
    values (v_uid, p_etape, v_empreinte, v_emplacement, v_objet);
    return jsonb_build_object('ok', true, 'etape', p_etape,
      'objet', jsonb_build_object('emplacement', v_emplacement, 'objet', v_objet, 'rarete', v_rarete, 'double', v_quantite > 1));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- « ensemble » se note désormais pour tous, avant que les parties sans point ne s'effacent.
create or replace function public.noter_premiers_pas(p_entries jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_entries is not null then
    if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 5000
       or exists (
         select 1 from jsonb_array_elements(p_entries) e
         where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'hash', '') !~ '^[0-9a-f]{64}$'
           or coalesce(e ->> 'parties', '') !~ '^[0-9]{1,7}$'
           or coalesce(e ->> 'victoires', '') !~ '^[0-9]{1,7}$'
           or case when coalesce(e ->> 'parties', '') ~ '^[0-9]{1,7}$' and coalesce(e ->> 'victoires', '') ~ '^[0-9]{1,7}$'
                then (e ->> 'victoires')::integer > (e ->> 'parties')::integer else true end) then
      return internal.error_json('invalid_request', '');
    end if;
    insert into internal.premiers_pas_joueurs as j (empreinte, parties, victoires, nouveau, limite_le)
    select e ->> 'hash', max((e ->> 'parties')::integer), max((e ->> 'victoires')::integer), max((e ->> 'parties')::integer) < internal.premiers_pas_limite(),
      case when max((e ->> 'parties')::integer) >= internal.premiers_pas_limite() then '-infinity'::timestamptz end
    from jsonb_array_elements(p_entries) e
    group by e ->> 'hash'
    on conflict (empreinte) do update
      set parties = excluded.parties, victoires = excluded.victoires, nouveau = j.nouveau or excluded.nouveau, vu_le = now(),
          -- Un ancien repassé sous la limite (liste corrigée) redevient un nouveau.
          limite_le = case when excluded.nouveau then null when j.nouveau then coalesce(j.limite_le, now()) else j.limite_le end;
    -- Avant que les parties sans point ne s'effacent (8 jours) : qui a joué à plusieurs.
    update internal.premiers_pas_joueurs j set ensemble = true
    where not j.ensemble and (
      exists (select 1 from internal.stateres_presences pr join internal.stateres_victoires v on v.partie = pr.partie
              where pr.empreinte = j.empreinte and v.gaulois >= 2)
      or exists (select 1 from internal.sentier_presences pr join internal.sentier_presences a on a.partie = pr.partie and a.empreinte <> pr.empreinte
                 where pr.empreinte = j.empreinte));
  end if;
  return jsonb_build_object('ok', true,
    'joueurs', (select count(*) from internal.premiers_pas_joueurs),
    'nouveaux', (select count(*) from internal.premiers_pas_joueurs j where j.nouveau));
end $$;

revoke all on function public.get_premiers_pas() from public, anon, authenticated;
revoke all on function public.ouvrir_premier_pas(integer) from public, anon, authenticated;
revoke all on function public.noter_premiers_pas(jsonb) from public, anon, authenticated;
grant execute on function public.get_premiers_pas() to authenticated;
grant execute on function public.ouvrir_premier_pas(integer) to authenticated;
grant execute on function public.noter_premiers_pas(jsonb) to service_role;
