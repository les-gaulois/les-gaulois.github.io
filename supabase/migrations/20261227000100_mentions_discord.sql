-- Les mentions sur Discord (27 décembre 2026, demande du pilote : « je veux que à chaque envoi sur Discord, pour tous les types
-- de message, [il] tague le joueur en question, qu'il ne passe pas à côté »).
--
-- CE QUE CETTE MIGRATION AJOUTE, sans toucher à aucune donnée ni à aucune fonction existante :
-- public.mentions_discord(p_sorte, p_cles) : pour chaque message que le robot va envoyer, le ou les comptes Discord dont il
-- parle. Elle ne se lance qu'avec la clé de service, celle du robot (src/lib/mentions-discord.ts). Le robot garde ces numéros
-- le temps d'envoyer le message : ils ne vont ni dans data/, ni dans les journaux de l'Action.
--
-- L'identifiant vient de public.private_links, posé par le serveur depuis auth.identities ou par une commande /code signée.
-- Un compte suspendu ou en attente n'est jamais mentionné. Un membre dont le pseudo n'est pas public n'est jamais relié à son
-- compte Discord là où le message ne le nomme pas (joueurs d'une partie, duels, main de Gaulois). Les achats, le marché, le casino,
-- la loterie et le pass écrivent déjà le nom Discord du membre : la mention n'y apprend rien de plus.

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

revoke all on function public.mentions_discord(text, text[]) from public, anon, authenticated;
grant execute on function public.mentions_discord(text, text[]) to service_role;
