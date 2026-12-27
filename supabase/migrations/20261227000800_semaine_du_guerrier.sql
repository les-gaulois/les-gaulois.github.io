-- « La semaine du guerrier » (27 décembre 2026, maquette validée par le pilote : « Oui, construis-la »).
-- Règles et histoire : docs/direction/28-4-la-semaine-du-guerrier.md.
--
-- - Un jour gagnant : un jour (Paris) avec au moins une victoire sous le tag. Sept dans une série, deux jokers : un jour sans
--   partie en use un, le troisième fait repartir la série à zéro. Jouer sans gagner n'avance pas et ne coûte rien.
-- - Un booster surprise aux cases 3 et 5, une créature commune au choix parmi cinq à la case 7 : une par saison du pass et par
--   joueur OpenFront. Dix jours gagnants dans la saison la donnent aussi. Ensuite, la case 7 donne un booster.
-- - Le renard et le requin ne sortent que d'ici : le booster des Gaulois uniques garde ses onze corps et ses chances.
-- - Tout part du 29 décembre 2026, premier jour de la saison 2 : aucun jour d'avant ne compte.
--
-- L'état n'est pas gardé, il se recalcule des jours notés : une partie lue en retard répare la série. Un jour n'est « manqué »
-- que trois heures après minuit, le temps que le robot relise les dernières parties.
--
-- Trois tables et une colonne ajoutées, deux lignes ajoutées à internal.modeles, trois fonctions remplacées par les mêmes sauf
-- l'ajout dit (internal.modeles_a_recevoir, public.achats_du_village, public.mentions_discord), une tâche chaque heure. Rien
-- n'est effacé, aucun statère créé. Rejouée, elle ne change rien.

/* ---------- Les deux corps qui ne sortent que d'ici ---------- */

alter table internal.modeles add column if not exists en_booster boolean not null default true;
insert into internal.modeles (modele, rarete, en_booster) values ('renard', 'commun', false), ('requin', 'commun', false)
on conflict (modele) do update set rarete = excluded.rarete, en_booster = excluded.en_booster;

-- Ce que le booster des Gaulois uniques peut encore donner à un compte : jamais un corps hors du booster.
create or replace function internal.modeles_a_recevoir(p_user uuid) returns table (modele text, rarete text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.modele, m.rarete
  from internal.modeles m
  where m.en_booster
    and not exists (select 1 from internal.gaulois_modeles g where g.user_id = p_user and g.modele = m.modele)
$$;
revoke all on function internal.modeles_a_recevoir(uuid) from public, anon, authenticated;

/* ---------- Les tables ---------- */

-- Les jours joués avec le clan, et s'ils sont gagnants. Notés à part : les parties sans point s'effacent après 8 jours.
create table if not exists internal.semaine_jours (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  jour date not null,
  gagne boolean not null,
  primary key (user_id, jour)
);

-- Les boosters ouverts. `serie` : le premier jour de la série ; `jour` : celui qui l'a donné ; `cas` : 3, 5 ou 7, ou 10 pour les dix
-- jours de la saison (`serie` et `jour` sont alors le premier jour de la saison).
create table if not exists internal.semaine_boosters (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  serie date not null,
  jour date not null,
  cas integer not null check (cas in (3, 5, 7, 10)),
  pris_le timestamptz not null default now(),
  primary key (user_id, serie, cas)
);

-- La créature d'une saison, par joueur OpenFront : elle reste si le compte est effacé, un compte refait ne la redonne pas.
-- `annonce` : son numéro pour le robot, dans la suite du journal, comme internal.premiers_pas_pris.
create table if not exists internal.semaine_creatures (
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),
  saison text not null references internal.sentier_saisons (saison),
  modele text not null references internal.modeles (modele),
  user_id uuid references public.profiles (user_id) on delete set null,
  choisie_le timestamptz not null default now(),
  annonce bigint not null default nextval('internal.stateres_mouvements_id_seq'::regclass),
  primary key (empreinte, saison)
);
create unique index if not exists semaine_creatures_annonce on internal.semaine_creatures (annonce);
create index if not exists semaine_creatures_user on internal.semaine_creatures (user_id);

alter table internal.semaine_jours enable row level security;
alter table internal.semaine_boosters enable row level security;
alter table internal.semaine_creatures enable row level security;
revoke all on table internal.semaine_jours from public, anon, authenticated;
revoke all on table internal.semaine_boosters from public, anon, authenticated;
revoke all on table internal.semaine_creatures from public, anon, authenticated;

/* ---------- Les réglages : les changer demande une nouvelle migration ---------- */

create or replace function internal.semaine_depart() returns date
language sql immutable set search_path = public, pg_temp as $$ select date '2026-12-29' $$;

create or replace function internal.semaine_choix() returns text[]
language sql immutable set search_path = public, pg_temp as $$ select array['renard', 'requin', 'loup', 'lezard', 'sanglier'] $$;

revoke all on function internal.semaine_depart() from public, anon, authenticated;
revoke all on function internal.semaine_choix() from public, anon, authenticated;

/* ---------- Les jours ---------- */

-- Note les jours d'un compte, ou de tous (null), d'après les parties encore connues. Un jour gagnant le reste. Rien d'avant le
-- jour où le compte a été créé : un compte refait repart de zéro.
create or replace function internal.semaine_noter(p_user uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into internal.semaine_jours as s (user_id, jour, gagne)
  select f.user_id, f.jour, bool_or(f.gagne)
  from (
    select l.user_id, internal.sentier_jour(v.debut) as jour, true as gagne
    from public.private_links l
    join internal.stateres_presences pr on pr.empreinte = l.openfront_hash
    join internal.stateres_victoires v on v.partie = pr.partie
    where p_user is null or l.user_id = p_user
    union all
    select l.user_id, internal.sentier_jour(t.debut), false
    from public.private_links l
    join internal.sentier_presences pr on pr.empreinte = l.openfront_hash
    join internal.sentier_parties t on t.partie = pr.partie
    where p_user is null or l.user_id = p_user
  ) f
  join public.profiles p on p.user_id = f.user_id
  where f.jour >= greatest(internal.semaine_depart(), internal.sentier_jour(p.created_at))
  group by f.user_id, f.jour
  order by f.user_id, f.jour
  on conflict (user_id, jour) do update set gagne = true where excluded.gagne and not s.gagne
$$;
revoke all on function internal.semaine_noter(uuid) from public, anon, authenticated;

/* ---------- La série ---------- */

-- Suit les jours d'un compte jusqu'à p_jour. Les jours avant p_clos sont finis : sans partie, ils sont manqués.
-- Un jour sans partie pas encore fini, quand il ne reste aucun joker, laisse la série en suspens : une victoire d'après minuit
-- attend de savoir si elle la prolonge ou en commence une autre. Sinon le même gain se prendrait avant et après.
-- { fait, jokers, serie, total, hier, porteuse, dus: [{ serie, jour, cas, saison }] }.
-- - serie : le premier jour de la série montrée, null si elle n'a pas commencé ; total : les jours gagnants de la saison de p_jour.
-- - hier : « joker » ou « reparti » si hier, une fois fini, en a usé un ou a fait repartir la série, sinon null.
-- - dus : tout ce que ses jours lui donnent, déjà pris ou non. Une saison sur un gain : c'est la créature de cette saison, une
--   seule fois ; sans saison : un booster.
-- - porteuse : la série qui a donné la créature de la saison de p_jour ; « saison » si ce sont les dix jours ; null si personne.
create or replace function internal.semaine_suivre(p_user uuid, p_jour date, p_clos date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_fait integer := 0;
  v_jokers integer := 2;
  v_serie date;
  v_total integer := 0;
  v_hier text;
  v_saison text;
  v_porteuse text;
  v_debut date;
  v_suspens boolean := false;
  v_dus jsonb := '[]'::jsonb;
  r record;
begin
  for r in
    select d::date as jour, s.gagne, internal.sentier_saison_du(d::date) as saison
    from generate_series(internal.semaine_depart(), p_jour, interval '1 day') d
    left join internal.semaine_jours s on s.user_id = p_user and s.jour = d::date
    order by d
  loop
    if r.saison is distinct from v_saison then
      v_saison := r.saison;
      v_total := 0;
      v_porteuse := null;
      select x.debut into v_debut from internal.sentier_saisons x where x.saison = v_saison;
    end if;
    if r.gagne and v_saison is not null then v_total := v_total + 1; end if;
    if r.gagne and not v_suspens then
      if v_fait = 7 then v_fait := 0; v_jokers := 2; end if;
      if v_fait = 0 then v_serie := r.jour; end if;
      v_fait := v_fait + 1;
      if v_fait in (3, 5) then
        v_dus := v_dus || jsonb_build_object('serie', v_serie, 'jour', r.jour, 'cas', v_fait, 'saison', null);
      elsif v_fait = 7 then
        if v_saison is not null and v_porteuse is null then
          v_porteuse := v_serie::text;
          v_dus := v_dus || jsonb_build_object('serie', v_serie, 'jour', r.jour, 'cas', 7, 'saison', v_saison);
        else
          v_dus := v_dus || jsonb_build_object('serie', v_serie, 'jour', r.jour, 'cas', 7, 'saison', null);
        end if;
      end if;
    elsif r.gagne is null and v_fait between 1 and 6 and r.jour < p_jour then
      if r.jour >= p_clos then
        v_suspens := v_jokers = 0;
      elsif v_jokers > 0 then
        v_jokers := v_jokers - 1;
        if r.jour = p_jour - 1 then v_hier := 'joker'; end if;
      else
        v_fait := 0;
        v_jokers := 2;
        v_serie := null;
        if r.jour = p_jour - 1 then v_hier := 'reparti'; end if;
      end if;
    end if;
    -- Après la série : à égalité, c'est elle qui donne la créature.
    if r.gagne and v_total >= 10 and v_porteuse is null then
      v_porteuse := 'saison';
      v_dus := v_dus || jsonb_build_object('serie', v_debut, 'jour', v_debut, 'cas', 10, 'saison', v_saison);
    end if;
  end loop;
  return jsonb_build_object('fait', v_fait, 'jokers', v_jokers, 'serie', v_serie, 'total', v_total, 'hier', v_hier, 'porteuse', v_porteuse, 'dus', v_dus);
end $$;
revoke all on function internal.semaine_suivre(uuid, date, date) from public, anon, authenticated;

-- Maintenant : un jour est fini trois heures après minuit.
create or replace function internal.semaine_etat(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select internal.semaine_suivre(p_user, internal.sentier_jour(now()), internal.sentier_jour(now() - interval '3 hours'))
$$;
revoke all on function internal.semaine_etat(uuid) from public, anon, authenticated;

-- Ce qui attend un compte, du plus ancien au plus récent : une créature à choisir, ou un booster. Un gain ne se perd pas quand la
-- série repart ou que la saison finit. Une victoire lue en retard peut avancer le début d'une série : un booster ouvert dont les
-- jours recouvrent ceux de ce gain est le même, il ne se redonne pas. Qui a déjà les cinq créatures reçoit un booster à la place.
create or replace function internal.semaine_attend(p_user uuid, p_dus jsonb) returns table (serie date, jour date, cas integer, saison text, quoi text)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.serie, d.jour, d.cas, d.saison,
    case when d.saison is not null
      and exists (select 1 from unnest(internal.semaine_choix()) c
                  where not exists (select 1 from internal.gaulois_modeles g where g.user_id = p_user and g.modele = c))
      then 'creature' else 'booster' end
  from jsonb_to_recordset(p_dus) as d (serie date, jour date, cas integer, saison text)
  where not exists (select 1 from internal.semaine_boosters b where b.user_id = p_user and b.cas = d.cas and b.serie <= d.jour and b.jour >= d.serie)
    and (d.saison is null or not exists (
      select 1 from internal.semaine_creatures c join public.private_links l on l.openfront_hash = c.empreinte
      where l.user_id = p_user and c.saison = d.saison))
  order by d.serie, d.cas
$$;
revoke all on function internal.semaine_attend(uuid, jsonb) from public, anon, authenticated;

/* ---------- Pour les membres ---------- */

-- La semaine du compte connecté : { ok: true, semaine: null | { fait, jokers, total, serie, hier, aujourdhui, sept, creature,
-- a_choisir, possedes, boosters: [{ serie, cas }] } }. null : pas encore commencée, hors saison, compte pas validé, sans Gaulois
-- ou sans profil OpenFront.
-- - aujourdhui : « gagne », « joue » ou null ; sept : ce que donne la case 7 de la série montrée, « creature » ou « booster ».
-- - creature : celle de la saison, ou null ; possedes : celles des cinq qu'il a déjà ; boosters : ceux qui attendent d'être ouverts.
create or replace function public.get_semaine() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_empreinte text;
  v_jour date := internal.sentier_jour(now());
  v_saison text := internal.sentier_saison_du(internal.sentier_jour(now()));
  v_e jsonb;
begin
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status, l.openfront_hash into v_status, v_empreinte
  from public.profiles p left join public.private_links l on l.user_id = p.user_id where p.user_id = v_uid;
  if not found then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  if v_status <> 'validated' or v_empreinte is null or v_saison is null or v_jour < internal.semaine_depart()
     or not exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
    return jsonb_build_object('ok', true, 'semaine', null);
  end if;
  perform internal.semaine_noter(v_uid);
  v_e := internal.semaine_etat(v_uid);
  return jsonb_build_object('ok', true, 'semaine', (v_e - 'dus' - 'porteuse') || jsonb_build_object(
    'aujourdhui', (select case when s.gagne then 'gagne' else 'joue' end from internal.semaine_jours s where s.user_id = v_uid and s.jour = v_jour),
    'sept', case
      when exists (select 1 from internal.semaine_boosters b where b.user_id = v_uid and b.serie = (v_e ->> 'serie')::date and b.cas = 7) then 'booster'
      when v_e ->> 'porteuse' = v_e ->> 'serie'
        and exists (select 1 from internal.semaine_creatures c where c.empreinte = v_empreinte and c.saison = v_saison) then 'creature'
      -- Les cinq sont déjà à lui : un booster à la place.
      when not exists (select 1 from unnest(internal.semaine_choix()) c
                       where not exists (select 1 from internal.gaulois_modeles g where g.user_id = v_uid and g.modele = c)) then 'booster'
      when v_e ->> 'porteuse' is null or v_e ->> 'porteuse' = v_e ->> 'serie' then 'creature' else 'booster' end,
    'creature', (select c.modele from internal.semaine_creatures c where c.empreinte = v_empreinte and c.saison = v_saison),
    'a_choisir', exists (select 1 from internal.semaine_attend(v_uid, v_e -> 'dus') a where a.quoi = 'creature'),
    'possedes', coalesce((select jsonb_agg(g.modele order by g.modele) from internal.gaulois_modeles g
                          where g.user_id = v_uid and g.modele = any (internal.semaine_choix())), '[]'::jsonb),
    'boosters', coalesce((select jsonb_agg(jsonb_build_object('serie', a.serie, 'cas', a.cas) order by a.serie, a.cas)
                          from internal.semaine_attend(v_uid, v_e -> 'dus') a where a.quoi = 'booster'), '[]'::jsonb)));
end $$;

-- Ouvre un booster de la semaine : un bon de booster surprise, ouvert aussitôt par public.ouvrir_pochette, avec son tirage, ses
-- chances et ses règles. { ok: true, serie, cas, objet: { emplacement, objet, rarete, double } }. Refus : ceux de
-- internal.village_acheteur, mode_god, palier_pas_atteint, deja_pris, rate_limited. Un refus ne change rien.
create or replace function public.ouvrir_semaine(p_serie date, p_cas integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_jour date;
  v_r jsonb;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    if exists (select 1 from internal.semaine_boosters b where b.user_id = v_uid and b.serie = p_serie and b.cas = p_cas) then
      perform internal.fail('deja_pris');
    end if;
    perform internal.semaine_noter(v_uid);
    select a.jour into v_jour from internal.semaine_attend(v_uid, internal.semaine_etat(v_uid) -> 'dus') a
    where a.serie = p_serie and a.cas = p_cas and a.quoi = 'booster';
    if v_jour is null then perform internal.fail('palier_pas_atteint'); end if;
    insert into internal.semaine_boosters (user_id, serie, jour, cas) values (v_uid, p_serie, v_jour, p_cas);
    insert into internal.loterie_bons as b (user_id, pochette, nombre) values (v_uid, 'surprise', 1)
    on conflict (user_id, pochette) do update set nombre = b.nombre + 1;
    v_r := public.ouvrir_pochette((select p.prix from internal.village_pochette p where p.id));
    -- Refusé : tout s'annule, le booster attend toujours.
    if (v_r ->> 'ok')::boolean is not true then perform internal.fail(coalesce(v_r ->> 'error', 'invalid_request')); end if;
    return jsonb_build_object('ok', true, 'serie', p_serie, 'cas', p_cas, 'objet', v_r -> 'objet');
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Choisit la créature qui attend, celle de la plus ancienne saison d'abord : { ok: true, modele }. Refus : ceux de
-- internal.village_acheteur, mode_god, unknown_modele, deja_possede, palier_pas_atteint, deja_pris, rate_limited.
create or replace function public.choisir_creature(p_modele text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_saison text;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    if exists (select 1 from internal.village_god d where d.user_id = v_uid) then perform internal.fail('mode_god'); end if;
    if p_modele is null or not p_modele = any (internal.semaine_choix()) then perform internal.fail('unknown_modele'); end if;
    if exists (select 1 from internal.gaulois_modeles g where g.user_id = v_uid and g.modele = p_modele) then perform internal.fail('deja_possede'); end if;
    perform internal.semaine_noter(v_uid);
    select a.saison into v_saison from internal.semaine_attend(v_uid, internal.semaine_etat(v_uid) -> 'dus') a
    where a.quoi = 'creature' order by a.serie limit 1;
    if v_saison is null then perform internal.fail('palier_pas_atteint'); end if;
    insert into internal.semaine_creatures (empreinte, saison, modele, user_id)
    select l.openfront_hash, v_saison, p_modele, v_uid from public.private_links l where l.user_id = v_uid
    on conflict (empreinte, saison) do nothing;
    if not found then perform internal.fail('deja_pris'); end if;
    insert into internal.gaulois_modeles (user_id, modele) values (v_uid, p_modele);
    return jsonb_build_object('ok', true, 'modele', p_modele);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.get_semaine() from public, anon, authenticated;
revoke all on function public.ouvrir_semaine(date, integer) from public, anon, authenticated;
revoke all on function public.choisir_creature(text) from public, anon, authenticated;
grant execute on function public.get_semaine() to authenticated;
grant execute on function public.ouvrir_semaine(date, integer) to authenticated;
grant execute on function public.choisir_creature(text) to authenticated;

/* ---------- L'annonce sur Discord ---------- */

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

/* ---------- La tâche de chaque heure ---------- */

-- Note les jours de tous : sans elle, qui ne vient pas sur le site pendant 8 jours perdrait ses jours joués sans gagner.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('gal-semaine', '19 * * * *', 'select internal.semaine_noter(null)');
  end if;
end $$;
