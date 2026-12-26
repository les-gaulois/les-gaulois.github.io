-- Tous les boosters sur Discord (26 décembre 2026, demande du pilote : « je veux qu'on puisse ouvrir tout types de booster y
-- compris ceux du pass » ; maquette validée le même jour : « Oui, construis-le »). Suite de 20261226000200_boosters_sur_discord.
-- Détail : docs/direction/28-2-les-boosters-sur-discord.md. Le robot : supabase/functions/code-discord/boosters.ts.
--
-- CE QUE CETTE MIGRATION AJOUTE, sans toucher à aucune donnée :
-- 1. public.discord_mes_boosters(discord) : tout ce que le membre lié à ce Discord peut ouvrir (paliers du pass, boosters de
--    loterie de la semaine, boosters offerts), les prix et son solde, pour lui seul.
-- 2. public.discord_ouvrir_booster(discord, sorte, prix, clé) : ouvre un booster offert ou du pass (prix null), ou en achète un.
--    L'ouverture passe par la fonction du site elle-même, l'appelant posé pour cet appel seul : chances, prix, plafonds et
--    refus ne sont recopiés nulle part. Un booster offert ne coûte jamais rien : si rien n'est offert, tout est annulé.
-- 3. internal.discord_ouvertures : la réponse de chaque ouverture, gardée un jour sous la clé de son bouton. Deux clics sur le
--    même bouton n'ouvrent et ne paient qu'une fois.
-- 4. public.rappels_a_envoyer, reprise de 20261226000200 : le message du lundi compte aussi les boosters offerts (`offerts`).
-- La clé de service seule les lance. Aucun statère n'est créé autrement que par les fonctions du site. Rejouée, elle se
-- remplace par la même.

create table if not exists internal.discord_ouvertures (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  sorte text not null check (char_length(sorte) between 1 and 20),
  cle text not null check (cle ~ '^[0-9]{17,20}$'),
  reponse jsonb not null,
  le timestamptz not null default now(),
  primary key (user_id, sorte, cle)
);
alter table internal.discord_ouvertures enable row level security;
revoke all on table internal.discord_ouvertures from public, anon, authenticated;

-- Les boosters offerts d'un compte. Pendant un essai du mode GOD, ils ne s'ouvrent pas : aucun.
create or replace function internal.boosters_offerts(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(b.pochette, b.nombre), '{}'::jsonb)
  from internal.loterie_bons b
  where b.user_id = p_user and b.nombre > 0 and not exists (select 1 from internal.village_god d where d.user_id = p_user)
$$;

-- Le prix de chaque booster, celui du site. Les sortes portent les noms de l'étal (src/lib/village/etal.ts).
create or replace function internal.boosters_prix() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'surprise', (select p.prix from internal.village_pochette p where p.id),
    'stateres', internal.stateres_pochette_prix(),
    'fanions', internal.booster_cosmetiques_prix(),
    'cadres', internal.booster_cosmetiques_prix(),
    'effets', internal.booster_cosmetiques_prix(),
    'familiers', (select p.prix from internal.familiers_pochette p where p.id),
    'bannieres', internal.bannieres_pochette_prix(),
    'modeles', (select p.prix from internal.modeles_pochette p where p.id))
$$;

-- Ce que voit le membre. À appeler sous internal.village_verrou : le pass se règle dans cet ordre partout, comme sur le site.
create or replace function internal.discord_boosters_etat(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tirage date := internal.loterie_tirage_a_venir();
begin
  return jsonb_build_object(
    'pass', internal.paliers_a_prendre(p_user),
    'loterie', (select count(*)::integer from internal.loterie_boosters b where b.user_id = p_user and b.tirage = v_tirage and b.ouvert_le is null),
    'offerts', internal.boosters_offerts(p_user),
    'prix', internal.boosters_prix(),
    'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = p_user), 0),
    'essai', exists (select 1 from internal.village_god d where d.user_id = p_user));
end $$;

-- { ok: true, pass, loterie, offerts: { <sorte>: nombre }, prix: { <sorte>: prix }, solde, essai }. Refus : ceux de
-- internal.discord_joueur.
create or replace function public.discord_mes_boosters(p_discord_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_tirage date;
  v_detail text;
begin
  begin
    v_uid := internal.discord_joueur(p_discord_id);
    -- Les mêmes verrous, dans le même ordre, que public.discord_boosters.
    perform pg_advisory_xact_lock_shared(hashtext('gal_loterie'), 0);
    perform internal.village_verrou(v_uid);
    v_tirage := internal.loterie_tirage_a_venir();
    perform internal.crediter_stateres(v_uid);
    perform internal.loterie_noter_boosters(v_uid, v_tirage - 7, least(v_tirage - 1, internal.sentier_jour(now())));
    return jsonb_build_object('ok', true) || internal.discord_boosters_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- { ok: true, sorte, offert, gain, reste, solde }. `gain` : { genre, chose, rarete, double } pour un objet (genre : un
-- emplacement, « familier », « modele », « banniere », « carte » ou « cadre »), { stateres } pour des statères, avec `rendu`
-- quand un booster rend une part de son prix ; `palier` et `insigne` pour le pass. `reste` : les boosters de cette sorte
-- encore offerts. `p_prix` null : seulement un booster offert ou du pass ; sinon le prix vu, à payer.
-- Refus : ceux de internal.discord_joueur et des fonctions du site, sorte_inconnue, aucun_booster, mode_god.
create or replace function public.discord_ouvrir_booster(p_discord_id text, p_sorte text, p_prix integer, p_cle text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_prix integer;
  v_r jsonb;
  v_gain jsonb;
  v_offert boolean;
  v_palier integer;
  v_avant boolean;
  v_jour date := internal.sentier_jour(now());
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_claims text := current_setting('request.jwt.claims', true);
  v_detail text;
begin
  if p_cle is null or p_cle !~ '^[0-9]{17,20}$' then return internal.error_json('invalid_request', ''); end if;
  begin
    v_uid := internal.discord_joueur(p_discord_id);
    -- Un verrou à part, que le site ne prend jamais : deux clics du même membre se suivent, sans croiser les verrous du jeu.
    perform pg_advisory_xact_lock(hashtext('gal_discord_ouvrir'), hashtext(v_uid::text));
    select o.reponse into v_r from internal.discord_ouvertures o where o.user_id = v_uid and o.sorte = p_sorte and o.cle = p_cle;
    if v_r is not null then return v_r; end if;
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    if p_sorte = 'pass' then
      if p_prix is not null then perform internal.fail('invalid_request'); end if;
    elsif p_sorte is null or not internal.boosters_prix() ? p_sorte then
      perform internal.fail('sorte_inconnue');
    elsif p_prix is null and not internal.boosters_offerts(v_uid) ? p_sorte then
      perform internal.fail('aucun_booster');
    end if;
    v_prix := coalesce(p_prix, (internal.boosters_prix() ->> p_sorte)::integer);

    -- auth.uid() lit l'un ou l'autre de ces réglages : les deux, pour cette transaction seulement.
    perform set_config('request.jwt.claim.sub', v_uid::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
    if p_sorte = 'pass' then
      -- La saison d'avant d'abord : elle ne se prend plus que quelques jours. Puis le plus petit palier. Les pas gagnés sont
      -- déjà notés par la liste ; les régler ici, avant le verrou du jeu, croiserait une prise de palier faite sur le site.
      select p.palier, s.saison is not distinct from internal.sentier_saison_d_avant(v_jour) into v_palier, v_avant
      from internal.sentier_saisons s
      join internal.sentier_paliers p on p.saison = s.saison
      where s.saison in (internal.sentier_saison_montree(v_jour), internal.sentier_saison_d_avant(v_jour))
        and p.palier <= least(s.paliers, internal.sentier_pas(v_uid, s.saison) / s.pas_par_palier)
        and not exists (select 1 from internal.sentier_pris x where x.user_id = v_uid and x.saison = s.saison and x.palier = p.palier)
      order by 2 desc, 1 limit 1;
      if v_palier is null then perform internal.fail('aucun_booster'); end if;
      v_r := case when v_avant then public.prendre_palier_d_avant(v_palier) else public.prendre_palier(v_palier) end;
    else
      v_r := case p_sorte
        when 'surprise' then public.ouvrir_pochette(v_prix)
        when 'stateres' then public.ouvrir_pochette_stateres(v_prix)
        when 'familiers' then public.ouvrir_pochette_familiers(v_prix)
        when 'bannieres' then public.ouvrir_pochette_bannieres(v_prix)
        when 'modeles' then public.ouvrir_pochette_modeles(v_prix)
        when 'fanions' then public.ouvrir_booster_cosmetique('banniere', v_prix)
        when 'cadres' then public.ouvrir_booster_cosmetique('cadre', v_prix)
        when 'effets' then public.ouvrir_booster_cosmetique('carte', v_prix) end;
    end if;
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    if (v_r ->> 'ok')::boolean is not true then return jsonb_build_object('ok', false, 'error', coalesce(v_r ->> 'error', 'unknown')); end if;

    -- Offert : le bon a été retiré dans cette même transaction (internal.village_debiter). Ouvert entre-temps sur le site, le
    -- booster aurait été payé : le refus annule tout.
    v_offert := p_sorte = 'pass' or exists (
      select 1 from internal.stateres_mouvements m where m.user_id = v_uid and m.nature = 'loterie_pochette' and m.cree_le = now());
    if p_prix is null and not v_offert then perform internal.fail('aucun_booster'); end if;

    v_gain := case
      when v_r ? 'objet' then jsonb_build_object('genre', v_r #>> '{objet,emplacement}', 'chose', v_r #>> '{objet,objet}', 'rarete', v_r #>> '{objet,rarete}', 'double', (v_r #>> '{objet,double}')::boolean)
      when v_r ? 'lot' then jsonb_build_object('stateres', (v_r #>> '{lot,gain}')::integer, 'rendu', false)
      when v_r ? 'chose' then jsonb_build_object('genre', v_r ->> 'genre', 'chose', v_r ->> 'chose', 'rarete', v_r ->> 'rarete', 'double', (v_r ->> 'double')::boolean)
      when jsonb_typeof(v_r -> 'remboursement') = 'object' then jsonb_build_object('stateres', (v_r #>> '{remboursement,rendu}')::integer, 'rendu', true)
      when v_r ? 'familier' then jsonb_build_object('genre', 'familier', 'chose', v_r #>> '{familier,familier}', 'rarete', v_r #>> '{familier,rarete}', 'double', false)
      when v_r ? 'banniere' then jsonb_build_object('genre', 'banniere', 'chose', v_r #>> '{banniere,banniere}', 'rarete', v_r #>> '{banniere,rarete}', 'double', false)
      when v_r ? 'modele' then jsonb_build_object('genre', 'modele', 'chose', v_r #>> '{modele,modele}', 'rarete', v_r #>> '{modele,rarete}', 'double', false)
    end;
    v_r := jsonb_build_object(
      'ok', true, 'sorte', p_sorte, 'offert', v_offert, 'gain', v_gain,
      'palier', v_palier, 'insigne', coalesce(jsonb_typeof(v_r -> 'insigne') = 'object', false),
      'reste', case when p_sorte = 'pass' then internal.paliers_a_prendre(v_uid) else coalesce((internal.boosters_offerts(v_uid) ->> p_sorte)::integer, 0) end,
      'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0));
    delete from internal.discord_ouvertures o where o.user_id = v_uid and o.le < now() - interval '1 day';
    insert into internal.discord_ouvertures (user_id, sorte, cle, reponse) values (v_uid, p_sorte, p_cle, v_r);
    return v_r;
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Le message du lundi ---------- */

-- Celle de 20261226000200, avec les boosters offerts en plus : ils se comptent, et suffisent à faire partir le message.
-- { ok: true, tirage, rappels: [{ discord, boosters, paliers, offerts, tenue }], reste }. `reste` : il en reste à regarder.
create or replace function public.rappels_a_envoyer(p_nombre integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tirage date := internal.loterie_tirage_a_venir();
  v_rappels jsonb := '[]'::jsonb;
  v_boosters integer;
  v_paliers integer;
  v_offerts integer;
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
      select coalesce(sum(o.value::integer), 0)::integer into v_offerts from jsonb_each_text(internal.boosters_offerts(r.user_id)) o;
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
    if v_boosters + v_paliers + v_offerts > 0 then
      v_rappels := v_rappels || jsonb_build_object('discord', r.discord_id, 'boosters', v_boosters, 'paliers', v_paliers, 'offerts', v_offerts, 'tenue', (select m.tenue from internal.gaulois_montre(r.user_id) m));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'tirage', v_tirage, 'rappels', v_rappels, 'reste', internal.rappels_restants());
end $$;

/* ---------- Droits ---------- */

revoke all on function internal.boosters_offerts(uuid) from public, anon, authenticated;
revoke all on function internal.boosters_prix() from public, anon, authenticated;
revoke all on function internal.discord_boosters_etat(uuid) from public, anon, authenticated;
revoke all on function public.discord_mes_boosters(text) from public, anon, authenticated;
revoke all on function public.discord_ouvrir_booster(text, text, integer, text) from public, anon, authenticated;
revoke all on function public.rappels_a_envoyer(integer) from public, anon, authenticated;
grant execute on function public.discord_mes_boosters(text) to service_role;
grant execute on function public.discord_ouvrir_booster(text, text, integer, text) to service_role;
grant execute on function public.rappels_a_envoyer(integer) to service_role;

notify pgrst, 'reload schema';
