-- La boutique retirée (30 novembre 2026). Le pilote : « je vais retirer la boutique pour laisser place uniquement au marché et
-- booster ; ceci va accroître l'utilisation du marché », puis, devant la maquette faite des vrais écrans (Artifact
-- XaTqAwBkkUejLX3naE97aA) : « Oui, construis-la ».
--
-- Les cinq fonctions d'achat de la boutique refusent désormais tout achat (« boutique_fermee »), sans rien lire ni écrire :
-- acheter_objet (les objets de la garde-robe), acheter_banniere (les 40 bannières), acheter_carte (les effets), acheter_cadre
-- (les cadres) et acheter_modele (les Gaulois uniques). Tout s'obtient aux boosters, à la forge, au pass, à la loterie et au
-- marché.
--
-- Rien n'est supprimé :
-- - les prix (internal.village_prix, internal.banniere_prix, internal.modeles_prix) restent : ils font le plafond du marché
--   (appelé « plafond » à l'écran), le prix le plus haut d'une demande, la valeur des boosters et la revente au jeu ;
-- - les achats passés restent au journal des statères, avec leurs droits de revente ;
-- - l'étal du jour du pass (acheter_a_l_etal) reste ouvert, comme sur la maquette validée ;
-- - la boutique tournante (get_boutique_tournante, internal.marche_en_rayon) n'est plus montrée, mais reste lisible.
--
-- Pour la rouvrir (seulement sur la demande du pilote) : une nouvelle migration qui reprend chaque fonction depuis sa dernière
-- version : acheter_objet de 20261119000100, acheter_banniere de 20261116000100, acheter_carte de 20261117001200,
-- acheter_cadre de 20261117001600, acheter_modele de 20261115001000.
--
-- Mêmes noms, mêmes arguments, même réponse en jsonb : `create or replace` garde les droits (un compte connecté seulement ;
-- un visiteur reçoit toujours « permission denied »). Rejouée, elle ne change plus rien.

create or replace function public.acheter_objet(p_emplacement text, p_objet text, p_prix_vu integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'error', 'boutique_fermee')
$$;

create or replace function public.acheter_banniere(p_banniere text, p_prix_vu integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'error', 'boutique_fermee')
$$;

create or replace function public.acheter_carte(p_finition text, p_prix_vu integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'error', 'boutique_fermee')
$$;

create or replace function public.acheter_cadre(p_cadre text, p_prix_vu integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'error', 'boutique_fermee')
$$;

create or replace function public.acheter_modele(p_modele text, p_prix_vu integer) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'error', 'boutique_fermee')
$$;

revoke all on function public.acheter_objet(text, text, integer) from public, anon, authenticated;
grant execute on function public.acheter_objet(text, text, integer) to authenticated;
revoke all on function public.acheter_banniere(text, integer) from public, anon, authenticated;
grant execute on function public.acheter_banniere(text, integer) to authenticated;
revoke all on function public.acheter_carte(text, integer) from public, anon, authenticated;
grant execute on function public.acheter_carte(text, integer) to authenticated;
revoke all on function public.acheter_cadre(text, integer) from public, anon, authenticated;
grant execute on function public.acheter_cadre(text, integer) to authenticated;
revoke all on function public.acheter_modele(text, integer) from public, anon, authenticated;
grant execute on function public.acheter_modele(text, integer) to authenticated;
