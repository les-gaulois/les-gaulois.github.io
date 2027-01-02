-- Un vocal vide s'efface plus vite (remarque du pilote, 2 janvier 2027 : « quand je le quitte, le salon ne se supprime pas » ;
-- il partait au second relevé vide, trois à six minutes après).
--
-- - vocaux_prendre : toujours un relevé toutes les 2 minutes au plus, 720 par jour, mais compté en minutes de l'horloge. Le
--   réveil passe une fois par minute, à une ou deux secondes près : compté à la seconde, un relevé sur deux était refusé d'un
--   cheveu et attendait la minute d'après.
-- - vocaux_presents : un seul relevé vide suffit, si quelqu'un est déjà entré ou si le vocal a deux minutes. Le robot demande
--   en plus à Discord, juste avant d'effacer, si le propriétaire n'y est pas revenu (`soignerLesVocaux`).
--
-- Deux fonctions remplacées, mêmes droits. Aucune table ne change, aucune donnée ne s'efface.

create or replace function public.vocaux_prendre(p_reveil text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_pris boolean;
begin
  if p_reveil ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/code-discord/vocaux/tic$' then
    update internal.vocaux v set url = p_reveil where v.id and v.url is distinct from p_reveil;
  end if;
  update internal.vocaux v set pris_le = now() where v.id and (v.pris_le is null or date_trunc('minute', v.pris_le) <= date_trunc('minute', now()) - interval '2 minutes');
  v_pris := found;
  return jsonb_build_object('ok', true, 'prendre', v_pris);
end $$;

-- Un relevé des vocaux. p_presents : { salon: [joueurs] } ; p_salons : tous les salons du serveur, pour oublier un vocal effacé
-- à la main. Rend `effacer` (plus personne, alors que quelqu'un y était entré ou qu'il a deux minutes) et `dire` (le premier
-- vient d'arriver).
create or replace function public.vocaux_presents(p_presents jsonb, p_salons text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_effacer jsonb;
  v_dire jsonb;
begin
  if p_presents is null or jsonb_typeof(p_presents) <> 'object' or p_salons is null or cardinality(p_salons) = 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  update internal.vocaux_crees v set ferme_le = now() where v.ferme_le is null and v.cree_le < now() - interval '1 minute' and v.salon <> all (p_salons);
  update internal.vocaux_presences p set present = false
  where p.present and not exists (select 1 from jsonb_array_elements_text(coalesce(p_presents -> p.salon, '[]'::jsonb)) j where j = p.joueur);
  insert into internal.vocaux_presences (salon, joueur)
  select v.salon, j.joueur from internal.vocaux_crees v cross join lateral jsonb_array_elements_text(coalesce(p_presents -> v.salon, '[]'::jsonb)) j (joueur)
  where v.ferme_le is null and j.joueur ~ '^[0-9]{17,20}$'
  on conflict (salon, joueur) do update set present = true, dernier = now();
  with releves as (
    update internal.vocaux_crees v set
      vides = case when q.la then 0 else least(v.vides + 1, 100) end,
      statut_mis = v.statut_mis and q.la
    from (
      -- `venu` : quelqu'un y a été vu, ou le robot y a emmené son propriétaire (la ligne sous le vocal s'écrit à ce moment).
      select x.salon, bool_or(coalesce(p.present, false)) as la, bool_or(x.statut_mis or p.salon is not null) as venu
      from internal.vocaux_crees x left join internal.vocaux_presences p on p.salon = x.salon
      where x.ferme_le is null group by x.salon
    ) q
    where v.salon = q.salon
    returning v.salon, v.vides, v.statut_mis, v.cree_le, q.venu
  )
  select
    coalesce(jsonb_agg(r.salon) filter (where r.vides >= 1 and (r.venu or r.cree_le < now() - interval '2 minutes')), '[]'::jsonb),
    coalesce(jsonb_agg(r.salon) filter (where r.vides = 0 and not r.statut_mis), '[]'::jsonb)
  into v_effacer, v_dire from releves r;
  return jsonb_build_object('ok', true, 'effacer', v_effacer, 'dire', v_dire);
end $$;

revoke all on function public.vocaux_prendre(text) from public, anon, authenticated;
revoke all on function public.vocaux_presents(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.vocaux_prendre(text) to service_role;
grant execute on function public.vocaux_presents(jsonb, text[]) to service_role;
