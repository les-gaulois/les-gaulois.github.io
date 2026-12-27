-- Les quatre premiers de la vitrine, pour le panneau des rôles sur Discord (docs/direction/20-les-roles-sur-discord.md ;
-- lecture : src/lib/premiers-vitrine.ts).
--
-- Demande du pilote, 27 décembre 2026 : le panneau montre « des Gaulois existants, le top 4 des meilleurs scores de
-- cosmétiques ». Une seule fonction, de lecture, pour la construction du site, avec la clé de service seulement. L'ordre est
-- celui de la vitrine (get_village, 20261220000100) : les points de rareté de tout ce qu'un compte possède, puis le plus
-- ancien Gaulois. Seulement des membres validés, au pseudo public ; la tenue et le familier qu'ils montrent (pendant un essai
-- en mode GOD, ceux d'avant l'essai). Jamais les points, un identifiant ni un solde.
--
-- Aucune table, aucune colonne, aucune donnée touchée. Rejouée, elle se remplace par la même.

-- { ok: true, premiers: [{ pseudo, tenue, familier }] }, quatre au plus, du plus haut au plus bas.
create or replace function public.premiers_de_la_vitrine() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'premiers', coalesce(
    jsonb_agg(jsonb_build_object('pseudo', x.pseudo, 'tenue', x.tenue, 'familier', x.familier) order by x.points desc, x.created_at, x.user_id), '[]'::jsonb))
  from (
    select g.user_id, g.created_at, internal.member_pseudo(g.user_id) as pseudo, m.tenue, m.familier, (pts ->> 'points')::int as points
    from internal.gaulois g
    join public.profiles p on p.user_id = g.user_id
    join lateral internal.gaulois_montre(g.user_id) m on true
    cross join lateral internal.village_points_du_compte(g.user_id) pts
    where p.status = 'validated' and internal.member_pseudo(g.user_id) is not null
    order by points desc, g.created_at, g.user_id
    limit 4
  ) x
$$;

revoke all on function public.premiers_de_la_vitrine() from public, anon, authenticated;
grant execute on function public.premiers_de_la_vitrine() to service_role;
