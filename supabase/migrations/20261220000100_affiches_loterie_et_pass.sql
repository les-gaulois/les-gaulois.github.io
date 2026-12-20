-- Les affiches des Gaulois sur Discord (20 décembre 2026, demande du pilote : mettre les Gaulois en valeur sur Discord,
-- maquettes validées, « Oui, construis ») : le podium de la loterie du mardi et le membre arrivé au bout du pass.
--
-- CE QUE CETTE MIGRATION AJOUTE, sans toucher à aucune donnée ni à aucune fonction existante :
-- 1. internal.affiches_notees : ce que le robot a déjà annoncé (une référence par ligne, rien d'autre).
-- 2. public.affiches_a_envoyer() : les tirages de la loterie et les derniers paliers du pass des 48 dernières heures qui ne
--    sont pas encore notés. Pour chacun : le nom public du membre (son pseudo du clan, sinon « Gaulois n° … »), son nom sur
--    Discord, la tenue et la bannière qu'il montre, son lot ou son objet. Jamais un solde. La référence d'un bout de pass
--    porte le numéro de Gaulois du membre : elle ne sert qu'à la note, et ne part ni sur Discord ni dans data/.
-- 3. public.noter_affiches(text[]) : note ce qui est parti.
-- Les deux fonctions ne se lancent qu'avec la clé de service, celle du robot (scripts/envoyer-affiches.ts).
--
-- Aucun statère n'est créé ni pris. Rejouée, la migration se remplace par la même.

create table if not exists internal.affiches_notees (
  -- « loterie/2026-12-22 », « pass/saison-1/42 ».
  ref text primary key check (ref ~ '^(loterie|pass)/[a-z0-9/-]{1,60}$'),
  notee_le timestamptz not null default now()
);
alter table internal.affiches_notees enable row level security;
revoke all on table internal.affiches_notees from public, anon, authenticated;

create or replace function public.affiches_a_envoyer() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'loteries', coalesce((
      select jsonb_agg(jsonb_build_object(
          'ref', 'loterie/' || t.tirage,
          'tirage', t.tirage,
          'tire_le', t.tire_le,
          'gagnants', (
            select jsonb_agg(jsonb_build_object(
                'rang', p.rang,
                'gain', l.gain,
                'boosters', l.p_surprise + l.p_familiers + l.p_bannieres + l.p_modeles + l.p_stateres,
                'nom', coalesce(internal.member_pseudo(p.user_id), 'Gaulois n° ' || pr.gaul_number),
                'discord', nullif(btrim(pl.discord_name), ''),
                'tenue', m.tenue,
                'banniere', m.banniere)
              order by p.rang)
            from internal.loterie_parts p
            join internal.loterie_lots() l on l.rang = p.rang
            join public.profiles pr on pr.user_id = p.user_id and pr.status = 'validated'
            left join public.private_links pl on pl.user_id = p.user_id
            left join internal.gaulois_montre(p.user_id) m on true
            where p.tirage = t.tirage and p.rang is not null))
        order by t.tirage)
      from internal.loterie_tirages t
      where t.tire_le > now() - interval '48 hours'
        and exists (select 1 from internal.loterie_parts p where p.tirage = t.tirage and p.rang is not null)
        and not exists (select 1 from internal.affiches_notees n where n.ref = 'loterie/' || t.tirage)), '[]'::jsonb),
    'pass', coalesce((
      select jsonb_agg(jsonb_build_object(
          'ref', 'pass/' || x.saison || '/' || coalesce(pr.gaul_number::text, md5(x.user_id::text)),
          'le', x.pris_le,
          'saison', s.nom,
          'paliers', s.paliers,
          'emplacement', x.emplacement,
          'objet', x.objet,
          'nom', coalesce(internal.member_pseudo(x.user_id), 'Gaulois n° ' || pr.gaul_number),
          'discord', nullif(btrim(pl.discord_name), ''),
          'tenue', m.tenue,
          'banniere', m.banniere)
        order by x.pris_le)
      from internal.sentier_pris x
      join internal.sentier_saisons s on s.saison = x.saison and s.paliers = x.palier
      join public.profiles pr on pr.user_id = x.user_id and pr.status = 'validated'
      left join public.private_links pl on pl.user_id = x.user_id
      left join internal.gaulois_montre(x.user_id) m on true
      where x.pris_le > now() - interval '48 hours'
        -- Un compte en essai (mode GOD) n'annonce rien.
        and not exists (select 1 from internal.village_god d where d.user_id = x.user_id)
        and not exists (
          select 1 from internal.affiches_notees n
          where n.ref = 'pass/' || x.saison || '/' || coalesce(pr.gaul_number::text, md5(x.user_id::text)))), '[]'::jsonb))
$$;

-- Note ce qui est parti (ou laissé), et oublie les notes de plus de trente jours : la lecture ne remonte qu'à 48 heures.
create or replace function public.noter_affiches(p_refs text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n integer;
begin
  if p_refs is null or cardinality(p_refs) > 100 then return internal.error_json('invalid_request', ''); end if;
  insert into internal.affiches_notees (ref)
  select distinct r from unnest(p_refs) r where r ~ '^(loterie|pass)/[a-z0-9/-]{1,60}$'
  on conflict (ref) do nothing;
  get diagnostics v_n = row_count;
  delete from internal.affiches_notees n where n.notee_le < now() - interval '30 days';
  return jsonb_build_object('ok', true, 'notees', v_n);
end $$;

revoke all on function public.affiches_a_envoyer() from public, anon, authenticated;
revoke all on function public.noter_affiches(text[]) from public, anon, authenticated;
grant execute on function public.affiches_a_envoyer() to service_role;
grant execute on function public.noter_affiches(text[]) to service_role;

/* ---------- La ligne de contrôle ---------- */

select 'affiches de la loterie et du pass : installées, '
  || (select count(*) from internal.loterie_tirages t where t.tire_le > now() - interval '48 hours') || ' tirage(s) et '
  || (select count(*) from internal.sentier_pris x join internal.sentier_saisons s on s.saison = x.saison and s.paliers = x.palier
      where x.pris_le > now() - interval '48 hours') || ' bout(s) de pass des 48 dernières heures' as controle;
