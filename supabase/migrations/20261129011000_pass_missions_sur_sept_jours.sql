-- LE PASS PLUS JUSTE (29 novembre 2026, demande du pilote : « Oui, les deux »).
--
-- Mesure du 29 novembre 2026 sur le vrai projet : du 17 au 27 novembre, 122 des 307 missions faites n'ont jamais été
-- comptées, faute d'ouvrir Mon Gaulois le jour même ou le lendemain ; et le défi du clan, fixé sur la moyenne des sept jours
-- d'avant, n'a été rempli que 3 jours sur 13 (le 17 novembre, il demandait 91 points quand le clan en faisait 24).
--
-- 1. Les missions et le défi du clan se valident pendant une semaine : à chaque lecture du pass, aujourd'hui et les
--    internal.sentier_jours_regles() jours d'avant (7) sont réglés, au lieu d'aujourd'hui et hier. Les parties sans point
--    (internal.sentier_parties) et le vocal (internal.sentier_vocal) sont gardés 8 jours : la semaine est couverte.
-- 2. La cible du défi d'un jour pas encore ouvert : la médiane des sept jours d'avant (le jour du milieu), arrondie, 10 au
--    moins ; aucun défi si ces jours n'ont rien rapporté. Une grosse journée ne la tire plus vers le haut. Les jours déjà
--    ouverts gardent la cible qu'ils ont montrée.
-- 3. Une fois, à l'installation : pour chaque compte validé avec un Gaulois, chaque jour de la saison en cours jusqu'à
--    aujourd'hui est réglé. Ne sont rendues que les missions et les défis que les faits encore gardés prouvent : au-delà de
--    8 jours, une partie sans point et le vocal ne se voient plus. Des pas seulement : aucun statère, aucun objet.
--    Rejouée, elle ne rend rien de plus (une ligne par compte, par jour et par source).
--
-- Rien n'est effacé ; aucune table ni colonne ne change.

-- Les jours d'avant aujourd'hui qui se règlent encore à la lecture du pass.
create or replace function internal.sentier_jours_regles() returns integer
language sql immutable set search_path = public, pg_temp as $$
  select 7
$$;

-- Règle un jour pour un compte : ses missions faites et le défi du clan rempli, s'il a joué une partie du clan ce jour-là.
-- Chaque gain n'entre qu'une fois (une ligne par compte, par jour et par source). Un jour hors saison ne donne rien.
create or replace function internal.sentier_regler_jour(p_user uuid, p_jour date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_saison text := internal.sentier_saison_du(p_jour);
  v_defi integer;
begin
  if v_saison is null then return; end if;
  insert into internal.sentier_gains (user_id, saison, jour, source, pas)
  select p_user, v_saison, p_jour, 'mission/' || m.code, internal.sentier_pas_mission()
  from internal.sentier_missions_de(p_user, p_jour) m
  where m.fait >= m.cible
  on conflict (user_id, jour, source) do nothing;
  select j.defi into v_defi from internal.sentier_jours j where j.jour = p_jour;
  if v_defi is not null and internal.sentier_points_du_clan(p_jour) >= v_defi
     and (select f.parties from internal.sentier_faits(p_user, p_jour) f) >= 1 then
    insert into internal.sentier_gains (user_id, saison, jour, source, pas)
    values (p_user, v_saison, p_jour, 'defi', internal.sentier_pas_defi())
    on conflict (user_id, jour, source) do nothing;
  end if;
end $$;

-- Donne à un compte les pas qui lui reviennent pour aujourd'hui et les internal.sentier_jours_regles() jours d'avant.
create or replace function internal.sentier_regler(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_aujourdhui date := internal.sentier_jour(now());
  v_jour date;
begin
  for v_jour in
    select d::date from generate_series(v_aujourdhui - internal.sentier_jours_regles(), v_aujourdhui, interval '1 day') d
  loop
    perform internal.sentier_regler_jour(p_user, v_jour);
  end loop;
end $$;

-- Ouvre un jour, une seule fois : ses trois missions, la cible du défi du clan et l'objet de l'étal. Deux appels au même
-- instant passent l'un après l'autre. Reprise de 20261116001100, seule la cible du défi change : la médiane des sept jours
-- d'avant au lieu de leur moyenne.
create or replace function internal.sentier_ouvrir_jour(p_jour date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_facile text;
  v_autres text[];
  v_total numeric;
  v_mediane numeric;
  v_emplacement text;
  v_objet text;
begin
  if exists (select 1 from internal.sentier_jours j where j.jour = p_jour) then return; end if;
  perform pg_advisory_xact_lock(hashtext('gal_sentier'), hashtext(p_jour::text));
  if exists (select 1 from internal.sentier_jours j where j.jour = p_jour) then return; end if;
  select m.code into v_facile from internal.sentier_missions() m where m.facile order by internal.village_hasard() limit 1;
  select array_agg(a.code) into v_autres
  from (select m.code from internal.sentier_missions() m where m.code <> v_facile order by internal.village_hasard() limit 2) a;
  -- La médiane des sept jours d'avant ; rien si ces jours n'ont rien rapporté.
  select sum(x.points), percentile_cont(0.5) within group (order by x.points) into v_total, v_mediane
  from (select internal.sentier_points_du_clan(d::date) as points
        from generate_series(p_jour - 7, p_jour - 1, interval '1 day') d) x;
  -- L'étal : un objet payant qui a un prix, tous à chances égales.
  select o.emplacement, o.objet into v_emplacement, v_objet
  from internal.gaulois_objets o
  join internal.village_prix p on p.rarete = o.rarete
  where not o.gratuit
  order by internal.village_hasard()
  limit 1;
  insert into internal.sentier_jours (jour, missions, defi, etal_emplacement, etal_objet)
  values (p_jour, array[v_facile] || v_autres, case when v_total > 0 then greatest(10, round(v_mediane))::integer end, v_emplacement, v_objet)
  on conflict (jour) do nothing;
end $$;

revoke all on function internal.sentier_jours_regles() from public, anon, authenticated;
revoke all on function internal.sentier_regler_jour(uuid, date) from public, anon, authenticated;
revoke all on function internal.sentier_regler(uuid) from public, anon, authenticated;
revoke all on function internal.sentier_ouvrir_jour(date) from public, anon, authenticated;

-- Le rattrapage, une fois : chaque jour de la saison en cours, jusqu'à aujourd'hui, pour chaque compte validé avec un Gaulois.
do $$
declare
  v_aujourdhui date := internal.sentier_jour(now());
  v_saison internal.sentier_saisons%rowtype;
  v_user uuid;
  v_jour date;
begin
  select s.* into v_saison from internal.sentier_saisons s where s.saison = internal.sentier_saison_du(v_aujourdhui);
  if v_saison.saison is null then return; end if;
  for v_user in
    select g.user_id from internal.gaulois g join public.profiles p on p.user_id = g.user_id where p.status = 'validated'
  loop
    for v_jour in select d::date from generate_series(v_saison.debut, v_aujourdhui, interval '1 day') d loop
      perform internal.sentier_regler_jour(v_user, v_jour);
    end loop;
  end loop;
end $$;
