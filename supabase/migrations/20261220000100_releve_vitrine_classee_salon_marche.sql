-- Trois idées de la boîte à idées du conseil, construites le 20 décembre 2026 sur maquette validée par le pilote
-- (« Construis-les ») :
-- - Idée n° 9, « Mes statères » : le relevé de sa bourse, à son seul titulaire (`get_releve_stateres`), par jour (heure de Paris)
--   et par sorte de mouvement, sans les essais du mode GOD ni des tests.
-- - Idée n° 11, la vitrine classée : chaque Gaulois a ses points de rareté, comptés sur tout ce qu'il possède (choix du
--   pilote) : chaque objet payant de sa garde-robe et chaque familier, une fois chacun, 1 pour un commun puis le double à
--   chaque rareté (2, 4, 8, 16 pour un légendaire ou un objet de saison, 32 pour un divin). `get_village` (recopiée de
--   20261117001500) range les Gaulois du plus haut au plus bas et donne à chacun ses points et son rang. En mode GOD, ce
--   sont ses vraies possessions, gardées dans `internal.village_god`, qui comptent.
-- - Idée n° 10, le salon du marché : « marche », réglé dans Direction > Discord, où partent les offres et demandes du marché.
-- Aucune table nouvelle ; aucune ligne n'est retirée ni changée.

/* ---------- La vitrine classée ---------- */

-- Les points d'une rareté : 1 pour un commun, puis le double à chaque rareté ; rien pour ce qui n'en a pas.
create or replace function internal.points_de_rarete(p_rarete text) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case p_rarete when 'commun' then 1 when 'peu-commun' then 2 when 'epique' then 4 when 'mystique' then 8
    when 'legendaire' then 16 when 'saison' then 16 when 'divin' then 32 else 0 end
$$;

-- Les points de rareté d'un compte et combien de choses comptent : chaque objet payant possédé (un double ne compte qu'une
-- fois) et chaque familier. Un compte en mode GOD compte ses vraies possessions, celles de sa sauvegarde.
create or replace function internal.village_points_du_compte(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with god as (
    select v.sauvegarde from internal.village_god v where v.user_id = p_user
  ),
  objets as (
    select i.emplacement, i.objet from internal.gaulois_inventaire i where i.user_id = p_user and not exists (select 1 from god)
    union
    select e ->> 'emplacement', e ->> 'objet' from god, jsonb_array_elements(coalesce(god.sauvegarde -> 'inventaire', '[]'::jsonb)) e
  ),
  familiers as (
    select gf.familier from internal.gaulois_familiers gf where gf.user_id = p_user and not exists (select 1 from god)
    union
    select e ->> 'familier' from god, jsonb_array_elements(coalesce(god.sauvegarde -> 'familiers', '[]'::jsonb)) e
  ),
  tout as (
    select o.rarete from objets x join internal.gaulois_objets o on o.emplacement = x.emplacement and o.objet = x.objet
      where not o.gratuit and o.rarete is not null
    union all
    select f.rarete from familiers x join internal.familiers f on f.familier = x.familier
  )
  select jsonb_build_object('points', coalesce(sum(internal.points_de_rarete(rarete)), 0), 'objets', count(*)) from tout
$$;

-- get_village : celle de 20261117001500, recopiée telle quelle, plus les points, ce qui compte et le rang de chaque Gaulois,
-- rangés du plus haut au plus bas, puis comme avant (leur création).
create or replace function public.get_village() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_role public.site_role;
  v_bulles boolean;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status, p.role into v_status, v_role from public.profiles p where p.user_id = v_uid;
  if not found then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  if v_status <> 'validated' and internal.rank_of(v_role) < 2 then return internal.error_json('not_validated', ''); end if;
  perform internal.village_vie_effacer_l_ancien();
  v_bulles := coalesce((select r.bulles from internal.village_vie_reglage r where r.id), false);
  return jsonb_build_object(
    'ok', true,
    'gaulois', coalesce((
      select jsonb_agg(x.j order by x.points desc, x.created_at, x.user_id)
      from (
        select g.user_id, g.created_at, (pts ->> 'points')::int as points, jsonb_build_object(
          'nom', internal.village_nom(p.display_name, p.gaul_number),
          'tenue', case when g.user_id = v_uid then g.tenue else m.tenue end,
          'moi', g.user_id = v_uid,
          'partie_le', d.debut,
          'vocal', internal.village_vie_vocal(v.vocal, v.vocal_le),
          'replique', case when v_bulles and v.replique_le > now() - interval '12 hours'
            and (d.debut is not null or (v.replique_faits ->> 'points' is null and coalesce(v.replique_faits ->> 'lieu', '') not in ('bataille', 'taverne')))
            then v.replique end,
          -- Ajout de 20261114001000 : les plaques de la forge sur ce qu'il porte, pour lui toujours, pour les autres
          -- seulement avec un pseudo public (la règle de partie_le).
          'gravures', case when g.user_id = v_uid or (internal.member_pseudo(g.user_id) is not null and not m.essai)
            then internal.forge_plaques_portees(g.user_id, g.tenue) else '[]'::jsonb end,
          -- Ajout de 20261116000200 : le familier et la bannière qu'il montre, pour la vitrine.
          'familier', case when g.user_id = v_uid then g.familier else m.familier end,
          'banniere', case when g.user_id = v_uid then g.banniere else m.banniere end,
          -- Ajout de 20261117001500 : la finition de carte qu'il montre, pour la vitrine (rayon « Cartes »).
          'carte', g.carte,
          -- Ajout de 20261220000100 : ses points de rareté, ce qui compte et son rang (ex aequo au même rang).
          'points', (pts ->> 'points')::int,
          'objets', (pts ->> 'objets')::int,
          'rang', rank() over (order by (pts ->> 'points')::int desc)) as j
      from internal.gaulois g
      join public.profiles p on p.user_id = g.user_id
      join lateral internal.gaulois_montre(g.user_id) m on true
      cross join lateral internal.village_points_du_compte(g.user_id) pts
      left join internal.village_vie v on v.user_id = g.user_id
      left join lateral internal.village_vie_partie(g.user_id) d on true
      where p.status = 'validated') x), '[]'::jsonb),
    'releve', coalesce(
      (select max(v.vocal_le) from internal.village_vie v join public.profiles p on p.user_id = v.user_id where p.status = 'validated'),
      (select r.le from internal.stateres_releve r where r.id))
  );
end $$;
revoke all on function public.get_village() from public, anon, authenticated;
grant execute on function public.get_village() to authenticated;

/* ---------- Mes statères ---------- */

-- Le relevé de sa bourse : ses seuls mouvements, par jour (heure de Paris) et par sorte, sur les jours demandés (30 par
-- défaut, de 1 à 366), sans les essais du mode GOD ni des tests ; son solde, ce qui est entré et sorti. À son seul titulaire :
-- personne d'autre ne peut le lire, aucun nom ni solde d'un autre n'y est. Comme get_mes_stateres, à qui il ne touche pas (un
-- autre nom, pour qu'un appel sans argument ne soit jamais ambigu), il crédite d'abord les parties qui lui reviennent déjà.
create or replace function public.get_releve_stateres(p_jours integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_role public.site_role;
  v_jours integer := least(greatest(coalesce(p_jours, 30), 1), 366);
  v_lie boolean;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status, p.role into v_status, v_role from public.profiles p where p.user_id = v_uid;
  if not found then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  if v_status <> 'validated' and internal.rank_of(v_role) < 2 then return internal.error_json('not_validated', ''); end if;
  v_lie := exists (select 1 from public.private_links l where l.user_id = v_uid and l.openfront_hash is not null);
  if v_status = 'validated' and v_lie and exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
    perform internal.crediter_stateres(v_uid);
  end if;
  return (
    with lignes as (
      select (m.cree_le at time zone 'Europe/Paris')::date as jour, m.nature, count(*)::int as n, sum(m.montant)::bigint as montant
      from internal.stateres_mouvements m
      where m.user_id = v_uid and m.cree_le >= now() - make_interval(days => v_jours)
        and m.nature !~ '^(god|test)_'
      group by 1, 2
      having sum(m.montant) <> 0
    )
    select jsonb_build_object(
      'ok', true,
      'jours_lus', v_jours,
      'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = v_uid), 0),
      'gagne', coalesce((select sum(l.montant) from lignes l where l.montant > 0), 0),
      'depense', coalesce((select -sum(l.montant) from lignes l where l.montant < 0), 0),
      'jours', coalesce((
        select jsonb_agg(jsonb_build_object('jour', j.jour, 'lignes', j.lignes) order by j.jour desc)
        from (
          select l.jour, jsonb_agg(jsonb_build_object('nature', l.nature, 'n', l.n, 'montant', l.montant) order by abs(l.montant) desc, l.nature) as lignes
          from lignes l group by l.jour
        ) j), '[]'::jsonb))
  );
end $$;

/* ---------- Le salon du marché ---------- */
-- Les fonctions des salons de 20261126000100, recopiées telles quelles, « marche » ajouté aux salons permis, à l'essai et au
-- robot. Sans lien réglé pour lui, le robot du marché suit le salon des achats (src/lib/salon-lien.ts).

alter table internal.discord_salons drop constraint if exists discord_salons_salon_check;
alter table internal.discord_salons add constraint discord_salons_salon_check check (salon in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche'));
alter table internal.discord_salon_checks drop constraint if exists discord_salon_checks_salon_check;
alter table internal.discord_salon_checks add constraint discord_salon_checks_salon_check check (salon in ('nouvelles', 'encadrement', 'victoires', 'achats', 'duels', 'casino', 'marche'));

-- Poste l'essai d'un salon réglé et le note. Ne mentionne personne. Une erreur ici n'arrête jamais ce qui l'appelle :
-- elle est notée pour l'espace Direction, sans le jeton du lien.
create or replace function internal.discord_salon_test(p_salon text) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_url text;
  v_request bigint;
begin
  select webhook_url into v_url from internal.discord_salons where salon = p_salon;
  if not found then return null; end if;
  begin
    v_request := net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'content', case p_salon
          when 'nouvelles' then 'Essai du site du clan : la gazette, les alertes, les paliers, les messages du jour et la course du soir arriveront dans ce salon.'
          when 'victoires' then 'Essai du site du clan : chaque victoire du clan, avec l''image de la carte, arrivera dans ce salon.'
          -- Ajout de 20261113001600 : le français puis l'anglais, chacun sur sa ligne avec son drapeau (lettres régionales
          -- F R et G B, que Discord affiche en drapeaux), une ligne vide entre les deux.
          when 'alliance' then chr(127467) || chr(127479) || ' Essai du site du clan : les zones nouvelles de la carte de l''alliance, et chaque zone dont l''état change, arriveront dans ce salon.'
            || chr(10) || chr(10)
            || chr(127468) || chr(127463) || ' Site test: new zones of the alliance map, and zones whose status changes, will be posted here.'
          -- Ajout de 20261115000200.
          when 'achats' then 'Essai du site du clan : les objets reçus au village des Gaulois, en image, arriveront dans ce salon.'
          -- Ajout de 20261122000200.
          when 'duels' then 'Essai du site du clan : chaque victoire en duel de cartes entre Gaulois, en image, arrivera dans ce salon.'
          -- Ajout de 20261126000100.
          when 'casino' then 'Essai du site du clan : chaque gain de 1 000 statères ou plus au casino des Gaulois, en image, arrivera dans ce salon.'
          when 'marche' then 'Essai du site du clan : chaque nouvelle offre et demande du marché des Gaulois, en image, arrivera dans ce salon.'
          else 'Essai du site du clan : les demandes qui attendent et le compte rendu des sauvegardes arriveront dans ce salon.'
        end,
        'allowed_mentions', jsonb_build_object('parse', jsonb_build_array())
      ),
      timeout_milliseconds := 5000
    );
    update internal.discord_salons set last_at = now(), last_request = v_request, last_error = null where salon = p_salon;
    return v_request;
  exception when others then
    update internal.discord_salons set last_at = now(), last_request = null, last_error = left(sqlerrm, 300) where salon = p_salon;
    return null;
  end;
end $$;

-- Pour les admins et le fondateur : pour chaque salon, réglé ou non, la date du réglage et son auteur, le dernier essai
-- avec la réponse de Discord tant que pg_net la garde, et le dernier contrôle du robot. Jamais le lien : il permet
-- d'écrire dans le salon. Le détail d'une erreur ne contient jamais son jeton. `now` : l'heure du serveur.
create or replace function public.get_discord_salons() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_salon text;
  v_hook internal.discord_salons;
  v_check internal.discord_salon_checks;
  v_answered boolean;
  v_status integer;
  v_timed_out boolean;
  v_error text;
  v_rows jsonb := '[]';
  v_detail text;
begin
  begin
    perform internal.require_rank(3);
    foreach v_salon in array array['nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche'] loop
      v_answered := false;
      v_status := null;
      v_timed_out := null;
      v_error := null;
      select * into v_hook from internal.discord_salons where salon = v_salon;
      if not found then v_hook := null; end if;
      select * into v_check from internal.discord_salon_checks where salon = v_salon;
      if not found then v_check := null; end if;
      if v_hook.last_request is not null then
        begin
          select r.status_code, r.timed_out, r.error_msg into v_status, v_timed_out, v_error from net._http_response r where r.id = v_hook.last_request;
          v_answered := found;
        exception when others then
          v_answered := false;
        end;
      end if;
      if v_hook.salon is not null then
        v_error := left(replace(coalesce(v_hook.last_error, v_error), split_part(v_hook.webhook_url, '/', 7), '…'), 200);
      end if;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object(
        'salon', v_salon,
        'set', v_hook.salon is not null,
        'updated_at', v_hook.updated_at,
        'updated_by', (select p.display_name from public.profiles p where p.user_id = v_hook.updated_by),
        'last', case when v_hook.last_at is null then null else jsonb_build_object(
          'kind', 'test',
          'at', v_hook.last_at,
          'failed', v_hook.last_error is not null,
          'answered', v_answered,
          'status', v_status,
          'timed_out', coalesce(v_timed_out, false),
          'error', v_error
        ) end,
        'check', case when v_check.salon is null then null else jsonb_build_object(
          'at', v_check.checked_at,
          'source', v_check.source,
          'status', v_check.status,
          'name', v_check.webhook_name
        ) end
      ));
    end loop;
    return jsonb_build_object('ok', true, 'now', now(), 'salons', v_rows);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Règle un salon du robot : le lien de son webhook. Un essai part aussitôt, sans mentionner personne. Le contrôle du
-- robot noté pour l'ancien lien est effacé : le passage suivant contrôle le nouveau.
create or replace function public.save_discord_salon(p_salon text, p_webhook text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_url text := internal.discord_webhook_of(p_webhook);
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche') then perform internal.fail('invalid_salon'); end if;
    if v_url is null then perform internal.fail('invalid_webhook'); end if;
    insert into internal.discord_salons (salon, webhook_url, updated_by, updated_at)
    values (p_salon, v_url, v_actor, now())
    on conflict (salon) do update
      set webhook_url = excluded.webhook_url, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
        last_at = null, last_request = null, last_error = null;
    delete from internal.discord_salon_checks where salon = p_salon;
    perform internal.log_admin(v_actor, 'discord_salon_saved', null, jsonb_build_object('salon', p_salon));
    perform internal.discord_salon_test(p_salon);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Renvoie l'essai d'un salon réglé, quinze secondes au moins après le précédent.
create or replace function public.test_discord_salon(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hook internal.discord_salons;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    perform internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche') then perform internal.fail('invalid_salon'); end if;
    select * into v_hook from internal.discord_salons where salon = p_salon for update;
    if not found then perform internal.fail('discord_not_set'); end if;
    if v_hook.last_at > now() - interval '15 seconds' then perform internal.fail('test_too_soon'); end if;
    perform internal.discord_salon_test(p_salon);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Débranche un salon du robot : le réglage est effacé, lien compris. Le robot reprend alors le secret GitHub, s'il en
-- reste un ; pour les achats, le salon des nouvelles. Les messages déjà postés restent dans le salon.
create or replace function public.clear_discord_salon(p_salon text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_found boolean;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(3);
    if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'alliance', 'achats', 'duels', 'casino', 'marche') then perform internal.fail('invalid_salon'); end if;
    delete from internal.discord_salons where salon = p_salon;
    v_found := found;
    delete from internal.discord_salon_checks where salon = p_salon;
    if v_found then perform internal.log_admin(v_actor, 'discord_salon_cleared', null, jsonb_build_object('salon', p_salon)); end if;
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Les liens réglés ici. Null : rien de réglé, le robot garde le secret GitHub (pour les achats : le salon des nouvelles).
-- Le robot reconnaît à la présence de la clé « achats » que la migration des achats est installée, à celle de « duels »
-- celle du salon des duels (20261122000200), à celle de « casino » celle du salon du casino (20261126000100).
create or replace function public.robot_discord_salons() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'nouvelles', (select webhook_url from internal.discord_salons where salon = 'nouvelles'),
    'encadrement', (select webhook_url from internal.discord_salons where salon = 'encadrement'),
    'victoires', (select webhook_url from internal.discord_salons where salon = 'victoires'),
    'achats', (select webhook_url from internal.discord_salons where salon = 'achats'),
    'duels', (select webhook_url from internal.discord_salons where salon = 'duels'),
    -- Ajout de 20261126000100.
    'casino', (select webhook_url from internal.discord_salons where salon = 'casino'),
    'marche', (select webhook_url from internal.discord_salons where salon = 'marche')
  )
$$;

-- Le contrôle du passage : d'où venait le lien et ce que Discord a répondu à sa simple lecture (rien n'est posté). Le nom
-- du webhook est réduit à une ligne de 80 signes au plus.
create or replace function public.note_discord_salon(p_salon text, p_source text, p_status integer, p_name text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_salon is null or p_salon not in ('nouvelles', 'encadrement', 'victoires', 'achats', 'duels', 'casino', 'marche') or p_source is null or p_source not in ('direction', 'secret', 'none') then
    return jsonb_build_object('ok', false, 'error', 'invalid_salon');
  end if;
  insert into internal.discord_salon_checks (salon, checked_at, source, status, webhook_name)
  values (
    p_salon,
    now(),
    p_source,
    case when p_status between 0 and 599 then p_status end,
    left(nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g')), ''), 80)
  )
  on conflict (salon) do update
    set checked_at = excluded.checked_at, source = excluded.source, status = excluded.status, webhook_name = excluded.webhook_name;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- Les droits ---------- */

revoke all on function internal.points_de_rarete(text) from public, anon, authenticated;
revoke all on function internal.village_points_du_compte(uuid) from public, anon, authenticated;
revoke all on function public.get_releve_stateres(integer) from public, anon, authenticated;
grant execute on function public.get_releve_stateres(integer) to authenticated;
revoke all on function internal.discord_salon_test(text) from public, anon, authenticated;
revoke all on function public.get_discord_salons() from public, anon, authenticated;
revoke all on function public.save_discord_salon(text, text) from public, anon, authenticated;
revoke all on function public.test_discord_salon(text) from public, anon, authenticated;
revoke all on function public.clear_discord_salon(text) from public, anon, authenticated;
grant execute on function public.get_discord_salons() to authenticated;
grant execute on function public.save_discord_salon(text, text) to authenticated;
grant execute on function public.test_discord_salon(text) to authenticated;
grant execute on function public.clear_discord_salon(text) to authenticated;
revoke all on function public.robot_discord_salons() from public, anon, authenticated;
revoke all on function public.note_discord_salon(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.robot_discord_salons() to service_role;
grant execute on function public.note_discord_salon(text, text, integer, text) to service_role;
