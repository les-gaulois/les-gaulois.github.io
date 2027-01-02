-- Le classement des joueurs et les grades sur Discord (2 janvier 2027, maquette « Le Discord rangé » validée par le pilote le
-- 1er janvier), pour `classement.ts` et `grades.ts` de la fonction code-discord :
--
-- - classement_points : les points que des joueurs ont rapportés au clan aujourd'hui, cette semaine, ce mois-ci et depuis une
--   date, à l'heure de Paris, tirés des parties que les statères notent toutes les cinq minutes. Seules les empreintes demandées
--   en sortent : la fonction n'envoie que celles des membres au pseudo public.
-- - internal.classement_pose : ce que montre le message du salon, pour ne le redessiner que s'il a changé.
-- - internal.grades_lecture et internal.grades_vus : où en est la lecture du journal de Discord, et les grades déjà vus de
--   chaque joueur, pour n'annoncer qu'une montée, et une seule fois.
--
-- La fonction code-discord seule, avec la clé de service. Ne supprime rien et ne change aucun solde.

/* ---------- Le classement ---------- */

-- { ok, releve, points: { empreinte: [jour, semaine, mois, depuis p_avant] } }, en centièmes ; absent : aucun point. Une partie
-- compte au jour où elle a commencé, tous ses points à chacun de ses Gaulois. `releve` : l'heure de la dernière relecture.
create or replace function public.classement_points(p_empreintes text[], p_avant timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_jour timestamptz := date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_semaine timestamptz := date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_mois timestamptz := date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_points jsonb;
begin
  if p_empreintes is null or cardinality(p_empreintes) > 2000 or p_avant is null or p_avant > now()
    or exists (select 1 from unnest(p_empreintes) e where e is null or e !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  -- Les parties d'avant s'effacent : un fichier du site trop vieux donnerait des totaux troués.
  if p_avant < internal.stateres_limite_garde() then
    return jsonb_build_object('ok', false, 'error', 'trop_vieux');
  end if;
  select coalesce(jsonb_object_agg(t.empreinte, jsonb_build_array(t.jour, t.semaine, t.mois, t.depuis)), '{}'::jsonb) into v_points
  from (
    select pr.empreinte,
      coalesce(sum(round(v.points * 100)) filter (where v.debut >= v_jour), 0)::bigint as jour,
      coalesce(sum(round(v.points * 100)) filter (where v.debut >= v_semaine), 0)::bigint as semaine,
      coalesce(sum(round(v.points * 100)) filter (where v.debut >= v_mois), 0)::bigint as mois,
      coalesce(sum(round(v.points * 100)) filter (where v.debut >= p_avant), 0)::bigint as depuis
    from internal.stateres_victoires v
    join internal.stateres_presences pr on pr.partie = v.partie
    where v.debut >= least(p_avant, v_semaine, v_mois) and pr.empreinte = any (p_empreintes)
    group by pr.empreinte
  ) t;
  return jsonb_build_object('ok', true, 'points', v_points, 'releve', (select extract(epoch from r.le)::bigint from internal.stateres_releve r));
end $$;

create table if not exists internal.classement_pose (
  id boolean primary key default true check (id),
  etat text,
  essai_le timestamptz
);
alter table internal.classement_pose enable row level security;
revoke all on table internal.classement_pose from public, anon, authenticated;
insert into internal.classement_pose (id) values (true) on conflict (id) do nothing;

-- { ok, prendre, etat } : le message du salon est-il à redessiner ? Oui si une partie a été notée, si le jour a changé à Paris ou
-- si le site a un autre fichier. Le dire, c'est le réserver : un essai toutes les cinq minutes au plus, même s'il échoue.
create or replace function public.classement_prendre(p_fichier text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_etat text;
begin
  if p_fichier is null or p_fichier !~ '^[0-9a-f]{12}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  v_etat := p_fichier || '/' || to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD') || '/'
    || coalesce((select (extract(epoch from max(v.notee_le)) * 1000)::bigint from internal.stateres_victoires v), 0);
  update internal.classement_pose p set essai_le = now()
  where p.id and p.etat is distinct from v_etat and (p.essai_le is null or p.essai_le <= now() - interval '285 seconds')
    and exists (select 1 from internal.salons_panneaux s where s.cle = 'classement');
  return jsonb_build_object('ok', true, 'prendre', found, 'etat', v_etat);
end $$;

create or replace function public.classement_noter(p_etat text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_etat is null or p_etat !~ '^[0-9a-f]{12}/[0-9-]{10}/[0-9]{1,16}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.classement_pose p set etat = p_etat where p.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.classement_points(text[], timestamptz) from public, anon, authenticated;
revoke all on function public.classement_prendre(text) from public, anon, authenticated;
revoke all on function public.classement_noter(text) from public, anon, authenticated;
grant execute on function public.classement_points(text[], timestamptz) to service_role;
grant execute on function public.classement_prendre(text) to service_role;
grant execute on function public.classement_noter(text) to service_role;

/* ---------- Les grades ---------- */

create table if not exists internal.grades_lecture (
  id boolean primary key default true check (id),
  -- Le numéro de la dernière entrée lue dans le journal de Discord ; vide avant le premier passage.
  derniere text check (derniere is null or derniere ~ '^[0-9]{17,20}$'),
  pris_le timestamptz
);
alter table internal.grades_lecture enable row level security;
revoke all on table internal.grades_lecture from public, anon, authenticated;
insert into internal.grades_lecture (id) values (true) on conflict (id) do nothing;

-- Un grade vu chez un joueur : une seule ligne, donc une seule annonce. « attente » : à annoncer ; « annonce » : c'est fait ;
-- « connu » : déjà porté, perdu, ou trop vieux pour se fêter.
create table if not exists internal.grades_vus (
  joueur text not null check (joueur ~ '^[0-9]{17,20}$'),
  rang smallint not null check (rang between 1 and 11),
  entree text not null check (entree ~ '^[0-9]{17,20}$'),
  vu_le timestamptz not null,
  etat text not null check (etat in ('attente', 'annonce', 'connu')),
  essais smallint not null default 0,
  primary key (joueur, rang)
);
create index if not exists grades_vus_en_attente on internal.grades_vus (essais, vu_le) where etat = 'attente';
alter table internal.grades_vus enable row level security;
revoke all on table internal.grades_vus from public, anon, authenticated;

-- L'heure que Discord écrit dans ses numéros.
create or replace function internal.discord_heure(p_numero text) returns timestamptz
language sql immutable set search_path = public, pg_temp as $$
  select to_timestamp((trunc(p_numero::numeric / 4194304) + 1420070400000) / 1000.0)
$$;

-- { ok, prendre, depuis } : ce passage est-il à faire, et depuis quelle entrée du journal ? Un toutes les cinq minutes au plus,
-- et aucun tant que gal-rapport n'est pas connu. Le tout premier pose seulement le point de départ : maintenant.
create or replace function public.grades_prendre() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_depuis text;
begin
  if not exists (select 1 from internal.salons_lieux l where l.cle = 'rapport') then
    return jsonb_build_object('ok', true, 'prendre', false);
  end if;
  update internal.grades_lecture g set derniere = ((extract(epoch from now()) * 1000 - 1420070400000)::bigint * 4194304)::text, pris_le = now()
  where g.id and g.derniere is null;
  if found then return jsonb_build_object('ok', true, 'prendre', false); end if;
  update internal.grades_lecture g set pris_le = now() where g.id and g.pris_le <= now() - interval '285 seconds' returning g.derniere into v_depuis;
  return jsonb_build_object('ok', true, 'prendre', v_depuis is not null, 'depuis', v_depuis);
end $$;

-- Note ce que le journal vient de dire, puis rend les deux annonces à faire : { ok, annonces: [{ joueur, rang, essais }] }.
-- p_vus : [{ joueur, rang, entree, gagne }], `gagne` faux pour un grade perdu. Un grade déjà vu chez un joueur ne se revoit pas.
-- Seul le plus haut de ceux qu'on lui connaît s'annonce, s'il a moins d'un jour : une descente n'en est jamais un.
create or replace function public.grades_noter(p_derniere text, p_vus jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_annonces jsonb;
begin
  if p_derniere is null or p_derniere !~ '^[0-9]{17,20}$' or p_vus is null or jsonb_typeof(p_vus) <> 'array' or jsonb_array_length(p_vus) > 2000
    or exists (
      select 1 from jsonb_array_elements(p_vus) v
      where coalesce(v ->> 'joueur', '') !~ '^[0-9]{17,20}$' or coalesce(v ->> 'entree', '') !~ '^[0-9]{17,20}$'
        or coalesce(v ->> 'rang', '') !~ '^([1-9]|1[01])$' or coalesce(jsonb_typeof(v -> 'gagne'), '') <> 'boolean'
    ) then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  -- Un passage à la fois.
  perform 1 from internal.grades_lecture g where g.id for update;
  insert into internal.grades_vus (joueur, rang, entree, vu_le, etat)
  select distinct on (v.joueur, v.rang) v.joueur, v.rang, v.entree, internal.discord_heure(v.entree), case when v.gagne then 'attente' else 'connu' end
  from jsonb_to_recordset(p_vus) as v (joueur text, rang smallint, entree text, gagne boolean)
  order by v.joueur, v.rang, v.entree::numeric, v.gagne
  on conflict (joueur, rang) do nothing;
  update internal.grades_vus g set etat = 'connu'
  where g.etat = 'attente'
    and (g.vu_le <= now() - interval '1 day' or exists (select 1 from internal.grades_vus h where h.joueur = g.joueur and h.rang > g.rang));
  update internal.grades_lecture g set derniere = p_derniere where g.id and g.derniere::numeric < p_derniere::numeric;
  -- Une annonce qui échoue passe après les autres : deux qui n'aboutissent pas n'arrêtent personne.
  with choisies as (
    select g.joueur, g.rang from internal.grades_vus g where g.etat = 'attente' order by g.essais, g.vu_le, g.joueur limit 2
  ), prises as (
    update internal.grades_vus g set essais = least(g.essais + 1, 1000) from choisies c where g.joueur = c.joueur and g.rang = c.rang
    returning g.joueur, g.rang, g.essais, g.vu_le
  )
  select coalesce(jsonb_agg(jsonb_build_object('joueur', p.joueur, 'rang', p.rang, 'essais', p.essais) order by p.vu_le, p.joueur), '[]'::jsonb) into v_annonces from prises p;
  return jsonb_build_object('ok', true, 'annonces', v_annonces);
end $$;

-- « annonce » : le message est parti. « connu » : il n'y a rien à fêter, finalement (grade retiré, joueur parti).
create or replace function public.grades_regler(p_joueur text, p_rang integer, p_etat text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_etat is null or p_etat not in ('annonce', 'connu') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.grades_vus g set etat = p_etat where g.joueur = p_joueur and g.rang = p_rang and g.etat = 'attente';
  return jsonb_build_object('ok', found);
end $$;

revoke all on function internal.discord_heure(text) from public, anon, authenticated;
revoke all on function public.grades_prendre() from public, anon, authenticated;
revoke all on function public.grades_noter(text, jsonb) from public, anon, authenticated;
revoke all on function public.grades_regler(text, integer, text) from public, anon, authenticated;
grant execute on function public.grades_prendre() to service_role;
grant execute on function public.grades_noter(text, jsonb) to service_role;
grant execute on function public.grades_regler(text, integer, text) to service_role;
