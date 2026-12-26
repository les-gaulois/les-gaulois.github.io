-- La saison 2 du pass (demande du pilote, 26 décembre 2026 : « prépare la saison 2 du pass »). La saison 1 finit le lundi
-- 28 décembre 2026 ; sans la suivante, plus personne n'avancerait (docs/direction/27-le-sentier-des-gaulois.md).
--
-- 1. LA SAISON 2 : six semaines, du mardi 29 décembre 2026 au lundi 8 février 2027, 30 paliers de 30 pas, les raretés de la
--    saison 1, et son objet, la « Cape de l'aurore » (haut, rareté 'saison' : ni achat, ni marché, ni pochette, ni forge).
-- 2. LES PALIERS DE LA SAISON D'AVANT se prennent encore internal.sentier_delai() jours (7) après sa fin, même si une autre
--    a commencé : get_pass_d_avant les montre, prendre_palier_d_avant les donne. Les missions des derniers jours comptent
--    encore pendant cette semaine, pour la saison de leur jour (internal.sentier_regler, inchangée).
-- 3. LE DUEL : la carte de la cape, ajoutée à la fin du catalogue pour que les parties en cours gardent leurs cartes.
--
-- Ce qui change : public.prendre_palier garde sa signature, ses droits et ses réponses ; son corps passe dans
-- internal.sentier_prendre, qui sert aussi la saison d'avant. Rien n'est effacé, aucun statère n'est créé. Rejouée, elle ne
-- change rien de plus.

/* ---------- L'objet et la saison ---------- */

-- <objets-de-saison-2> : écrit depuis supabase/functions/code-discord/garde-robe/saison.ts ; un test compare.
insert into internal.gaulois_objets (emplacement, objet, rarete, gratuit) values
  ('haut', 'cape-aurore', 'saison', false)
on conflict (emplacement, objet) do nothing;
-- </objets-de-saison-2>

insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier, objet_emplacement, objet) values
  ('saison-2', 'Saison 2', date '2026-12-29', date '2027-02-08', 30, 30, 'haut', 'cape-aurore')
on conflict (saison) do nothing;

insert into internal.sentier_paliers (saison, palier, rarete) values
  ('saison-2', 1, 'commun'),
  ('saison-2', 2, 'commun'),
  ('saison-2', 3, 'commun'),
  ('saison-2', 4, 'peu-commun'),
  ('saison-2', 5, 'commun'),
  ('saison-2', 6, 'commun'),
  ('saison-2', 7, 'peu-commun'),
  ('saison-2', 8, 'commun'),
  ('saison-2', 9, 'peu-commun'),
  ('saison-2', 10, 'epique'),
  ('saison-2', 11, 'commun'),
  ('saison-2', 12, 'peu-commun'),
  ('saison-2', 13, 'commun'),
  ('saison-2', 14, 'peu-commun'),
  ('saison-2', 15, 'epique'),
  ('saison-2', 16, 'commun'),
  ('saison-2', 17, 'peu-commun'),
  ('saison-2', 18, 'peu-commun'),
  ('saison-2', 19, 'epique'),
  ('saison-2', 20, 'mystique'),
  ('saison-2', 21, 'commun'),
  ('saison-2', 22, 'peu-commun'),
  ('saison-2', 23, 'epique'),
  ('saison-2', 24, 'peu-commun'),
  ('saison-2', 25, 'mystique'),
  ('saison-2', 26, 'peu-commun'),
  ('saison-2', 27, 'epique'),
  ('saison-2', 28, 'mystique'),
  ('saison-2', 29, 'mystique'),
  ('saison-2', 30, 'legendaire')
on conflict (saison, palier) do nothing;

/* ---------- La saison d'avant ---------- */

-- La saison finie depuis internal.sentier_delai() jours au plus, quand une autre est en cours ; sinon null : entre deux
-- saisons, get_mon_sentier montre encore la dernière.
create or replace function internal.sentier_saison_d_avant(p_jour date) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select s.saison from internal.sentier_saisons s
  where internal.sentier_saison_du(p_jour) is not null
    and s.fin < p_jour and p_jour <= s.fin + internal.sentier_delai()
  order by s.fin desc limit 1
$$;

-- Prend l'objet d'un palier atteint, de la saison montrée ou, si p_avant, de celle d'avant. Le corps de prendre_palier de la
-- 20261121000300, tel quel, avec ce choix de la saison ; mêmes réponses, mêmes refus.
create or replace function internal.sentier_prendre(p_palier integer, p_avant boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_saison internal.sentier_saisons%rowtype;
  v_rarete text;
  v_emplacement text;
  v_objet text;
  v_quantite integer;
  v_insigne jsonb := null;
  v_essai boolean := false;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.village_acheteur();
    perform internal.village_verrou(v_uid);
    -- Pendant un essai du mode GOD, l'inventaire revient à sa copie à la fin : l'objet d'un palier partirait avec l'essai,
    -- et le palier resterait pris.
    if to_regclass('internal.village_god') is not null then
      execute 'select exists (select 1 from internal.village_god d where d.user_id = $1)' into v_essai using v_uid;
      if v_essai then perform internal.fail('mode_god'); end if;
    end if;
    select s.* into v_saison from internal.sentier_saisons s where s.saison = case when p_avant then internal.sentier_saison_d_avant(internal.sentier_jour(now()))
      else internal.sentier_saison_montree(internal.sentier_jour(now())) end;
    if v_saison.saison is null then perform internal.fail('saison_fermee'); end if;
    select p.rarete into v_rarete from internal.sentier_paliers p
    where p.saison = v_saison.saison and p.palier = p_palier and p.palier <= v_saison.paliers;
    if v_rarete is null then perform internal.fail('unknown_palier'); end if;
    perform internal.sentier_regler(v_uid);
    if internal.sentier_pas(v_uid, v_saison.saison) < p_palier * v_saison.pas_par_palier then perform internal.fail('palier_pas_atteint'); end if;
    if exists (select 1 from internal.sentier_pris x where x.user_id = v_uid and x.saison = v_saison.saison and x.palier = p_palier) then
      perform internal.fail('deja_pris');
    end if;
    if p_palier = v_saison.paliers and v_saison.objet is not null then
      -- Le dernier palier : l'objet de la saison, qu'on n'obtient que là.
      select o.emplacement, o.objet, o.rarete into v_emplacement, v_objet, v_rarete
      from internal.gaulois_objets o where o.emplacement = v_saison.objet_emplacement and o.objet = v_saison.objet;
    else
      -- Un objet que le compte n'a pas d'abord ; à égalité, le hasard.
      select o.emplacement, o.objet into v_emplacement, v_objet
      from internal.gaulois_objets o
      where o.rarete = v_rarete and not o.gratuit
      order by exists (select 1 from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = o.emplacement and i.objet = o.objet),
               internal.village_hasard()
      limit 1;
    end if;
    if v_objet is null then perform internal.fail('invalid_request'); end if;
    insert into internal.gaulois_inventaire as i (user_id, emplacement, objet, quantite, origine)
    values (v_uid, v_emplacement, v_objet, 1, 'pochette')
    on conflict (user_id, emplacement, objet) do update
      set quantite = i.quantite + 1, origine = excluded.origine, acquis_le = now()
    returning i.quantite into v_quantite;
    insert into internal.sentier_pris (user_id, saison, palier, emplacement, objet)
    values (v_uid, v_saison.saison, p_palier, v_emplacement, v_objet);
    if p_palier = v_saison.paliers then
      insert into internal.pass_insignes (user_id, saison) values (v_uid, v_saison.saison) on conflict (user_id, saison) do nothing;
      v_insigne := jsonb_build_object('saison', v_saison.saison, 'nom', v_saison.nom);
    end if;
    return jsonb_build_object(
      'ok', true,
      'palier', p_palier,
      'objet', jsonb_build_object('emplacement', v_emplacement, 'objet', v_objet, 'rarete', v_rarete, 'double', v_quantite > 1),
      'insigne', v_insigne
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

create or replace function public.prendre_palier(p_palier integer) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select internal.sentier_prendre(p_palier, false)
$$;

-- La même, pour la saison d'avant. Refus de plus : saison_fermee, quand il n'y en a pas ou que ses 7 jours sont passés.
create or replace function public.prendre_palier_d_avant(p_palier integer) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select internal.sentier_prendre(p_palier, true)
$$;

-- Ce que le compte connecté peut encore prendre de la saison d'avant : { ok: true, saison: null } sinon
-- { ok: true, saison: { id, nom, prendre_jusqu_au, a_prendre: [{ palier, rarete }] } }. Jamais les paliers d'un autre.
create or replace function public.get_pass_d_avant() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status public.member_status;
  v_saison internal.sentier_saisons%rowtype;
  v_atteint integer;
  v_liste jsonb;
begin
  if v_uid is null then return internal.error_json('not_signed_in', ''); end if;
  select p.status into v_status from public.profiles p where p.user_id = v_uid;
  if v_status is null then return internal.error_json('not_signed_in', ''); end if;
  if v_status = 'suspended' then return internal.error_json('suspended', ''); end if;
  select s.* into v_saison from internal.sentier_saisons s where s.saison = internal.sentier_saison_d_avant(internal.sentier_jour(now()));
  if v_saison.saison is null or v_status <> 'validated' or not exists (select 1 from internal.gaulois g where g.user_id = v_uid) then
    return jsonb_build_object('ok', true, 'saison', null);
  end if;
  perform internal.sentier_regler(v_uid);
  v_atteint := least(v_saison.paliers, internal.sentier_pas(v_uid, v_saison.saison) / v_saison.pas_par_palier);
  select jsonb_agg(jsonb_build_object('palier', p.palier,
      'rarete', case when p.palier = v_saison.paliers and v_saison.objet is not null then 'saison' else p.rarete end) order by p.palier)
    into v_liste
  from internal.sentier_paliers p
  where p.saison = v_saison.saison and p.palier <= v_atteint
    and not exists (select 1 from internal.sentier_pris x where x.user_id = v_uid and x.saison = p.saison and x.palier = p.palier);
  if v_liste is null then return jsonb_build_object('ok', true, 'saison', null); end if;
  return jsonb_build_object('ok', true, 'saison', jsonb_build_object('id', v_saison.saison, 'nom', v_saison.nom,
    'prendre_jusqu_au', v_saison.fin + internal.sentier_delai(), 'a_prendre', v_liste));
end $$;

revoke all on function internal.sentier_saison_d_avant(date) from public, anon, authenticated;
revoke all on function internal.sentier_prendre(integer, boolean) from public, anon, authenticated;
revoke all on function public.prendre_palier(integer) from public, anon, authenticated;
revoke all on function public.prendre_palier_d_avant(integer) from public, anon, authenticated;
revoke all on function public.get_pass_d_avant() from public, anon, authenticated;
grant execute on function public.prendre_palier(integer) to authenticated;
grant execute on function public.prendre_palier_d_avant(integer) to authenticated;
grant execute on function public.get_pass_d_avant() to authenticated;

/* ---------- La carte du duel ---------- */

-- <duel-cartes> : écrit par scripts/fabriquer-sql-duel.ts ; ne pas modifier à la main.
insert into internal.duel_cartes (objet, rang, emplacement, rarete, panoplie, effet_unique, mots) values
  ('gourdin', 1, 'arme', 'base', null, null, '{}'::jsonb),
  ('baguette', 2, 'arme', 'commun', 'cuisine', null, '{"regal":1}'::jsonb),
  ('poele', 3, 'arme', 'commun', 'cuisine', null, '{"assomme":1}'::jsonb),
  ('baton-marche', 4, 'arme', 'commun', null, null, '{"assomme":1}'::jsonb),
  ('fronde', 5, 'arme', 'commun', null, null, '{"perce":1}'::jsonb),
  ('dague', 6, 'arme', 'commun', null, null, '{"saigne":1}'::jsonb),
  ('coutelas', 7, 'arme', 'commun', null, null, '{"saigne":1}'::jsonb),
  ('lance', 8, 'arme', 'commun', null, null, '{"perce":1}'::jsonb),
  ('javelot', 9, 'arme', 'commun', null, null, '{"perce":1}'::jsonb),
  ('fourche-guerre', 10, 'arme', 'commun', null, null, '{"perce":1}'::jsonb),
  ('rouleau-patisserie', 11, 'arme', 'commun', 'cuisine', null, '{"assomme":1}'::jsonb),
  ('balai', 12, 'arme', 'commun', null, null, '{"assomme":1}'::jsonb),
  ('louche', 13, 'arme', 'commun', 'cuisine', null, '{"assomme":1}'::jsonb),
  ('saucisson', 14, 'arme', 'commun', 'cuisine', null, '{"regal":1}'::jsonb),
  ('epee-bois', 15, 'arme', 'commun', null, null, '{"saigne":1}'::jsonb),
  ('tue-mouche', 16, 'arme', 'commun', null, null, '{"rage":1}'::jsonb),
  ('hache', 17, 'arme', 'peu-commun', null, null, '{"saigne":1}'::jsonb),
  ('bouclier-bois', 18, 'arme', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('poulet', 19, 'arme', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('talkie', 20, 'arme', 'peu-commun', 'armee', null, '{"elan":1}'::jsonb),
  ('epee-courte', 21, 'arme', 'peu-commun', null, null, '{"saigne":1}'::jsonb),
  ('epee-longue', 22, 'arme', 'peu-commun', null, null, '{"saigne":1}'::jsonb),
  ('sabre-courbe', 23, 'arme', 'peu-commun', null, null, '{"saigne":1}'::jsonb),
  ('faux-guerre', 24, 'arme', 'peu-commun', null, null, '{"saigne":1}'::jsonb),
  ('cor-guerre', 25, 'arme', 'peu-commun', 'fanfare', null, '{"elan":1}'::jsonb),
  ('bouclier-rond-peint', 26, 'arme', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('bouclier-long', 27, 'arme', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('rateau', 28, 'arme', 'peu-commun', null, null, '{"perce":1}'::jsonb),
  ('pelle-tranchee', 29, 'arme', 'peu-commun', 'armee', null, '{"assomme":1}'::jsonb),
  ('torche', 30, 'arme', 'peu-commun', 'forge', null, '{"brule":1}'::jsonb),
  ('gamelle', 31, 'arme', 'peu-commun', 'cuisine', null, '{"regal":1}'::jsonb),
  ('jumelles', 32, 'arme', 'peu-commun', 'armee', null, '{"elan":1}'::jsonb),
  ('parapluie', 33, 'arme', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('epee', 34, 'arme', 'epique', 'fer', null, '{"saigne":2}'::jsonb),
  ('arc', 35, 'arme', 'epique', null, null, '{"perce":2}'::jsonb),
  ('drapeau', 36, 'arme', 'epique', 'fanfare', null, '{"elan":2}'::jsonb),
  ('hallebarde', 37, 'arme', 'epique', null, null, '{"perce":2}'::jsonb),
  ('fleau-armes', 38, 'arme', 'epique', null, null, '{"assomme":2}'::jsonb),
  ('marteau-guerre', 39, 'arme', 'epique', 'forge', null, '{"assomme":2}'::jsonb),
  ('hache-double', 40, 'arme', 'epique', null, null, '{"saigne":2}'::jsonb),
  ('arbalete', 41, 'arme', 'epique', null, null, '{"perce":2}'::jsonb),
  ('bouclier-umbo', 42, 'arme', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('marteau-forgeron', 43, 'arme', 'epique', 'forge', null, '{"brule":1}'::jsonb),
  ('canne-peche', 44, 'arme', 'epique', 'mer', null, '{"perce":2}'::jsonb),
  ('clairon', 45, 'arme', 'epique', 'fanfare', null, '{"elan":2}'::jsonb),
  ('tambour', 46, 'arme', 'epique', 'fanfare', null, '{"assomme":2}'::jsonb),
  ('jambon', 47, 'arme', 'epique', 'cuisine', null, '{"assomme":2}'::jsonb),
  ('lanterne', 48, 'arme', 'epique', null, null, '{"brule":1}'::jsonb),
  ('fourchette-geante', 49, 'arme', 'epique', 'cuisine', null, '{"perce":2}'::jsonb),
  ('masse', 50, 'arme', 'mystique', null, null, '{"assomme":2,"perce":1}'::jsonb),
  ('lance-patates', 51, 'arme', 'mystique', null, null, '{"assomme":1,"perce":2}'::jsonb),
  ('bouclier-bronze', 52, 'arme', 'mystique', 'bronze', null, '{"perce":1,"rempart":2}'::jsonb),
  ('masse-ailettes', 53, 'arme', 'mystique', null, null, '{"assomme":2,"perce":1}'::jsonb),
  ('trident', 54, 'arme', 'mystique', 'mer', null, '{"assomme":1,"perce":2}'::jsonb),
  ('epee-bronze', 55, 'arme', 'mystique', 'bronze', null, '{"saigne":2,"perce":1}'::jsonb),
  ('epee-flamboyante', 56, 'arme', 'mystique', null, null, '{"saigne":1,"brule":1}'::jsonb),
  ('rondache-bronze', 57, 'arme', 'mystique', 'bronze', null, '{"perce":1,"rempart":2}'::jsonb),
  ('oie', 58, 'arme', 'mystique', null, null, '{"perce":1,"regal":2}'::jsonb),
  ('sucre-orge', 59, 'arme', 'mystique', 'fete', null, '{"assomme":2,"perce":1}'::jsonb),
  ('cornemuse', 60, 'arme', 'mystique', 'fanfare', null, '{"perce":1,"elan":2}'::jsonb),
  ('chat', 61, 'arme', 'mystique', null, null, '{"perce":1,"regal":2}'::jsonb),
  ('epee-or', 62, 'arme', 'legendaire', 'or', 'Lame du chef', '{"saigne":2,"perce":3}'::jsonb),
  ('carnyx', 63, 'arme', 'legendaire', 'fanfare', 'Appel du carnyx', '{"elan":2,"reveil":1}'::jsonb),
  ('lance-ceremonie', 64, 'arme', 'legendaire', null, 'Estoc d''apparat', '{"inarretable":1}'::jsonb),
  ('etendard', 65, 'arme', 'legendaire', 'fanfare', 'Ralliement', '{"elan":2,"plein":1}'::jsonb),
  ('bouclier-or-cisele', 66, 'arme', 'legendaire', 'or', 'Mur d''or', '{"epines":2,"muraille":1}'::jsonb),
  ('harpe-or', 67, 'arme', 'legendaire', 'fanfare', 'Berceuse', '{"regal":2,"gel":1}'::jsonb),
  ('pelle-tarte-or', 68, 'arme', 'legendaire', 'or', 'Part du chef', '{"vampire":1}'::jsonb),
  ('sceptre-bois-flotte', 69, 'arme', 'legendaire', null, 'Marée', '{"assomme":3}'::jsonb),
  ('plume-or', 70, 'arme', 'legendaire', 'plumes', 'Trait de plume', '{"infatigable":1}'::jsonb),
  ('panneau-d-erreur', 71, 'arme', 'divin', 'introuvable', 'Plantage', '{"assomme":2,"inarretable":1}'::jsonb),
  ('pancarte-par-ici', 72, 'arme', 'divin', 'vache', 'Par ici', '{"perce":4,"gel":1}'::jsonb),
  ('gros-bouton-rouge', 73, 'arme', 'divin', 'atomique', 'Ne pas appuyer', '{"brule":3,"lourd":1}'::jsonb),
  ('telecommande-de-tir', 74, 'arme', 'divin', 'fusee', 'Mise à feu', '{"vif":1,"execute":4}'::jsonb),
  ('bonnet', 75, 'tete', 'base', null, null, '{}'::jsonb),
  ('bandeau', 76, 'tete', 'commun', null, null, '{"vif":1}'::jsonb),
  ('chapeau-paille', 77, 'tete', 'commun', null, null, '{"rage":1}'::jsonb),
  ('beret', 78, 'tete', 'commun', null, null, '{"vif":1}'::jsonb),
  ('chapeau-feutre', 79, 'tete', 'commun', null, null, '{"rage":1}'::jsonb),
  ('bonnet-nuit', 80, 'tete', 'commun', null, null, '{"regal":1}'::jsonb),
  ('bob', 81, 'tete', 'commun', null, null, '{"vif":1}'::jsonb),
  ('casquette', 82, 'tete', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('foulard-noue', 83, 'tete', 'commun', null, null, '{"vif":1}'::jsonb),
  ('cache-oreilles', 84, 'tete', 'commun', 'neige', null, '{"gel":1}'::jsonb),
  ('bonnet-pompon', 85, 'tete', 'commun', 'neige', null, '{"rage":1}'::jsonb),
  ('chapeau-pluie', 86, 'tete', 'commun', 'mer', null, '{"vif":1}'::jsonb),
  ('seau-bois', 87, 'tete', 'commun', null, null, '{"assomme":1}'::jsonb),
  ('entonnoir', 88, 'tete', 'commun', null, null, '{"perce":1}'::jsonb),
  ('couvercle', 89, 'tete', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('chou', 90, 'tete', 'commun', null, null, '{"regal":1}'::jsonb),
  ('couronne-papier', 91, 'tete', 'commun', 'fete', null, '{"ardeur":1}'::jsonb),
  ('chapeau-fete', 92, 'tete', 'commun', 'fete', null, '{"ardeur":1}'::jsonb),
  ('capuche', 93, 'tete', 'peu-commun', null, null, '{"vif":1}'::jsonb),
  ('casque-cuir', 94, 'tete', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('marmite', 95, 'tete', 'peu-commun', 'cuisine', null, '{"assomme":1}'::jsonb),
  ('chapeau-berger', 96, 'tete', 'peu-commun', null, null, '{"rage":1}'::jsonb),
  ('toque-fourrure', 97, 'tete', 'peu-commun', 'neige', null, '{"gel":1}'::jsonb),
  ('canotier', 98, 'tete', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('chapeau-melon', 99, 'tete', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('chapeau-pecheur', 100, 'tete', 'peu-commun', 'mer', null, '{"vif":1}'::jsonb),
  ('calot-boulanger', 101, 'tete', 'peu-commun', 'cuisine', null, '{"regal":1}'::jsonb),
  ('lunettes-forgeron', 102, 'tete', 'peu-commun', 'forge', null, '{"brule":1}'::jsonb),
  ('casque-nasal', 103, 'tete', 'peu-commun', 'armee', null, '{"rempart":1}'::jsonb),
  ('passoire', 104, 'tete', 'peu-commun', 'cuisine', null, '{"rempart":1}'::jsonb),
  ('perruque-frisee', 105, 'tete', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('abat-jour', 106, 'tete', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('pot-fleurs', 107, 'tete', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('pasteque', 108, 'tete', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('casque', 109, 'tete', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('toque', 110, 'tete', 'epique', 'cuisine', null, '{"regal":2}'::jsonb),
  ('casque-armee', 111, 'tete', 'epique', 'armee', null, '{"rempart":2}'::jsonb),
  ('slip', 112, 'tete', 'epique', null, null, '{"ardeur":2}'::jsonb),
  ('haut-de-forme', 113, 'tete', 'epique', null, null, '{"ardeur":2}'::jsonb),
  ('couronne-fleurs', 114, 'tete', 'epique', null, null, '{"epines":2}'::jsonb),
  ('chapka', 115, 'tete', 'epique', 'neige', null, '{"gel":2}'::jsonb),
  ('chapeau-apiculteur', 116, 'tete', 'epique', null, null, '{"epines":2}'::jsonb),
  ('barrette-mineur', 117, 'tete', 'epique', null, null, '{"rage":2}'::jsonb),
  ('heaume', 118, 'tete', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('casque-plumet', 119, 'tete', 'epique', 'plumes', null, '{"rempart":2}'::jsonb),
  ('casque-visiere', 120, 'tete', 'epique', null, null, '{"rempart":2}'::jsonb),
  ('masque-bois', 121, 'tete', 'epique', null, null, '{"rage":2}'::jsonb),
  ('citrouille', 122, 'tete', 'epique', 'fete', null, '{"brule":1}'::jsonb),
  ('bois-cerf', 123, 'tete', 'epique', 'sauvage', null, '{"epines":2}'::jsonb),
  ('casque-crete', 124, 'tete', 'mystique', null, null, '{"epines":2,"rempart":1}'::jsonb),
  ('cone', 125, 'tete', 'mystique', null, null, '{"assomme":2,"rage":1}'::jsonb),
  ('tricorne', 126, 'tete', 'mystique', 'mer', null, '{"saigne":2,"rage":1}'::jsonb),
  ('couronne-givre', 127, 'tete', 'mystique', 'neige', null, '{"rage":1,"gel":2}'::jsonb),
  ('toque-paon', 128, 'tete', 'mystique', 'plumes', null, '{"rempart":1,"rage":2}'::jsonb),
  ('nuage-orage', 129, 'tete', 'mystique', null, null, '{"rage":1,"gel":2}'::jsonb),
  ('bocal-poisson', 130, 'tete', 'mystique', 'mer', null, '{"rempart":2,"rage":1}'::jsonb),
  ('nid-oiseau', 131, 'tete', 'mystique', null, null, '{"assomme":2,"epines":1}'::jsonb),
  ('dragon-fete', 132, 'tete', 'mystique', 'fete', null, '{"brule":1,"ardeur":1}'::jsonb),
  ('casque-criniere', 133, 'tete', 'mystique', 'sauvage', null, '{"epines":2,"rempart":1}'::jsonb),
  ('casque-or', 134, 'tete', 'legendaire', 'or', 'Éclat d''or', '{"assomme":1,"rempart":2}'::jsonb),
  ('couronne', 135, 'tete', 'legendaire', null, 'Autorité', '{"ardeur":1,"voleElan":1}'::jsonb),
  ('couronne-moissons', 136, 'tete', 'legendaire', null, 'Moisson', '{"regal":3}'::jsonb),
  ('chapeau-panache', 137, 'tete', 'legendaire', 'plumes', 'Panache', '{"vif":1,"elan":2}'::jsonb),
  ('casque-apparat', 138, 'tete', 'legendaire', null, 'Parade', '{"muraille":1}'::jsonb),
  ('candelabre-or', 139, 'tete', 'legendaire', 'or', 'Sept flammes', '{"brule":3}'::jsonb),
  ('heaume-couronne', 140, 'tete', 'legendaire', null, 'Roi de fer', '{"rempart":2,"lourd":1}'::jsonb),
  ('couronne-solstice', 141, 'tete', 'saison', null, 'Solstice', '{"brule":1,"gel":1}'::jsonb),
  ('tete-introuvable', 142, 'tete', 'divin', 'introuvable', 'Erreur 404', '{"assomme":2,"gel":2}'::jsonb),
  ('soucoupe-curieuse', 143, 'tete', 'divin', 'vache', 'Enlèvement', '{"assomme":2,"voleElan":1}'::jsonb),
  ('champignon-atomique', 144, 'tete', 'divin', 'atomique', 'Retombées', '{"assomme":2,"brule":4}'::jsonb),
  ('ogive', 145, 'tete', 'divin', 'fusee', 'Pointe', '{"inarretable":1}'::jsonb),
  ('tunique', 146, 'haut', 'base', null, null, '{}'::jsonb),
  ('chemise', 147, 'haut', 'base', null, null, '{}'::jsonb),
  ('tunique-rouge', 148, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('tunique-verte', 149, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('tunique-rayee', 150, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('chemise-carreaux', 151, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('gilet-laine', 152, 'haut', 'commun', null, null, '{"regal":1}'::jsonb),
  ('tablier-boulanger', 153, 'haut', 'commun', 'cuisine', null, '{"regal":1}'::jsonb),
  ('pull-tricote', 154, 'haut', 'commun', null, null, '{"regal":1}'::jsonb),
  ('vareuse-pecheur', 155, 'haut', 'commun', 'mer', null, '{"vif":1}'::jsonb),
  ('plastron-cuir', 156, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('gambison', 157, 'haut', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('cape-voyage', 158, 'haut', 'commun', null, null, '{"vif":1}'::jsonb),
  ('pelerine-pluie', 159, 'haut', 'commun', 'mer', null, '{"vif":1}'::jsonb),
  ('veste-peau', 160, 'haut', 'peu-commun', 'sauvage', null, '{"rage":1}'::jsonb),
  ('maillot-marin', 161, 'haut', 'peu-commun', 'mer', null, '{"vif":1}'::jsonb),
  ('gilet-berger', 162, 'haut', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('tablier-forgeron', 163, 'haut', 'peu-commun', 'forge', null, '{"brule":1}'::jsonb),
  ('blouse-peintre', 164, 'haut', 'peu-commun', null, null, '{"rempart":1}'::jsonb),
  ('poncho', 165, 'haut', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('manteau-fourrure', 166, 'haut', 'peu-commun', 'neige', null, '{"gel":1}'::jsonb),
  ('veste-kaki', 167, 'haut', 'peu-commun', 'armee', null, '{"rage":1}'::jsonb),
  ('gilet-sauvetage', 168, 'haut', 'peu-commun', 'mer', null, '{"rempart":1}'::jsonb),
  ('cape-capuche', 169, 'haut', 'peu-commun', null, null, '{"vif":1}'::jsonb),
  ('cotte-mailles', 170, 'haut', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('maillot-clan', 171, 'haut', 'epique', 'fanfare', null, '{"elan":2}'::jsonb),
  ('tunique-brodee', 172, 'haut', 'epique', null, null, '{"ardeur":2}'::jsonb),
  ('chemise-jabot', 173, 'haut', 'epique', null, null, '{"ardeur":2}'::jsonb),
  ('gilet-cuir-cloute', 174, 'haut', 'epique', null, null, '{"epines":2}'::jsonb),
  ('tunique-fete', 175, 'haut', 'epique', 'fete', null, '{"ardeur":2}'::jsonb),
  ('brigandine', 176, 'haut', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('cuirasse-ecailles', 177, 'haut', 'epique', null, null, '{"epines":2}'::jsonb),
  ('plastron-fer', 178, 'haut', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('costume-poulet', 179, 'haut', 'epique', 'fete', null, '{"regal":2}'::jsonb),
  ('deguisement-ours', 180, 'haut', 'epique', 'fete', null, '{"rage":2}'::jsonb),
  ('cape-chef', 181, 'haut', 'mystique', null, null, '{"vif":1,"elan":2}'::jsonb),
  ('tunique-teinturier', 182, 'haut', 'mystique', null, null, '{"rempart":1,"ardeur":2}'::jsonb),
  ('tunique-etoilee', 183, 'haut', 'mystique', null, null, '{"rempart":1,"ardeur":2}'::jsonb),
  ('cuirasse-bronze', 184, 'haut', 'mystique', 'bronze', null, '{"epines":1,"rempart":2}'::jsonb),
  ('manteau-plumes', 185, 'haut', 'mystique', 'plumes', null, '{"rempart":1,"vif":1}'::jsonb),
  ('cape-etoilee', 186, 'haut', 'mystique', null, null, '{"vif":1,"ardeur":2}'::jsonb),
  ('armure-os', 187, 'haut', 'mystique', null, null, '{"epines":2,"rempart":1}'::jsonb),
  ('torque-or', 188, 'haut', 'legendaire', 'or', 'Torque du chef', '{"plein":1}'::jsonb),
  ('chemise-fil-or', 189, 'haut', 'legendaire', 'or', 'Fil d''or', '{"vif":1,"regal":2}'::jsonb),
  ('gilet-brocart', 190, 'haut', 'legendaire', null, 'Brocart', '{"ardeur":2,"elan":2}'::jsonb),
  ('armure-doree', 191, 'haut', 'legendaire', 'or', 'Ciselures', '{"epines":3}'::jsonb),
  ('manteau-hermine', 192, 'haut', 'legendaire', null, 'Hermine', '{"regal":2,"gel":1,"purge":1}'::jsonb),
  ('armure-dragon', 193, 'haut', 'legendaire', null, 'Souffle du dragon', '{"brule":2,"epines":2}'::jsonb),
  ('torse-en-chargement', 194, 'haut', 'divin', 'introuvable', 'Chargement', '{"elan":4}'::jsonb),
  ('costume-de-vache', 195, 'haut', 'divin', 'vache', 'Cuir épais', '{"epines":1,"regal":2}'::jsonb),
  ('combinaison-jaune', 196, 'haut', 'divin', 'atomique', 'Étanche', '{"epines":2,"antiFatigue":1,"purge":1}'::jsonb),
  ('fuselage', 197, 'haut', 'divin', 'fusee', 'Blindage', '{"epines":3,"muraille":1}'::jsonb),
  ('bottes', 198, 'pieds', 'base', null, null, '{}'::jsonb),
  ('sandales', 199, 'pieds', 'commun', null, null, '{"vif":1}'::jsonb),
  ('sabots-bois', 200, 'pieds', 'commun', null, null, '{"rempart":1}'::jsonb),
  ('chaussons-laine', 201, 'pieds', 'commun', null, null, '{"regal":1}'::jsonb),
  ('mocassins', 202, 'pieds', 'commun', null, null, '{"vif":1}'::jsonb),
  ('bottes-pluie', 203, 'pieds', 'commun', 'mer', null, '{"vif":1}'::jsonb),
  ('bottes-lacees', 204, 'pieds', 'commun', null, null, '{"vif":1}'::jsonb),
  ('espadrilles', 205, 'pieds', 'commun', null, null, '{"vif":1}'::jsonb),
  ('chaussettes-trouees', 206, 'pieds', 'commun', null, null, '{"rage":1}'::jsonb),
  ('souliers-boucle', 207, 'pieds', 'commun', null, null, '{"ardeur":1}'::jsonb),
  ('bottes-fourrees', 208, 'pieds', 'peu-commun', 'neige', null, '{"gel":1}'::jsonb),
  ('guetres', 209, 'pieds', 'peu-commun', null, null, '{"vif":1}'::jsonb),
  ('bottes-cavalier', 210, 'pieds', 'peu-commun', null, null, '{"vif":1}'::jsonb),
  ('chaussures-marche', 211, 'pieds', 'peu-commun', null, null, '{"vif":1}'::jsonb),
  ('bottes-pecheur', 212, 'pieds', 'peu-commun', 'mer', null, '{"vif":1}'::jsonb),
  ('bottes-neige', 213, 'pieds', 'peu-commun', 'neige', null, '{"gel":1}'::jsonb),
  ('poulaines', 214, 'pieds', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('bottes-armee', 215, 'pieds', 'peu-commun', 'armee', null, '{"vif":1}'::jsonb),
  ('bottes-fer', 216, 'pieds', 'epique', 'forge', null, '{"rempart":2}'::jsonb),
  ('bottes-eperons', 217, 'pieds', 'epique', null, null, '{"epines":2}'::jsonb),
  ('patins-glace', 218, 'pieds', 'epique', 'neige', null, '{"gel":2}'::jsonb),
  ('raquettes-neige', 219, 'pieds', 'epique', 'neige', null, '{"gel":2}'::jsonb),
  ('bottes-bronze', 220, 'pieds', 'epique', 'bronze', null, '{"rempart":2}'::jsonb),
  ('bottes-ecailles', 221, 'pieds', 'epique', null, null, '{"epines":2}'::jsonb),
  ('bottes-ecarlates', 222, 'pieds', 'mystique', null, null, '{"brule":1,"vif":1}'::jsonb),
  ('pantoufles-lapin', 223, 'pieds', 'mystique', null, null, '{"vif":1,"regal":2}'::jsonb),
  ('bottes-plumes', 224, 'pieds', 'mystique', 'plumes', null, '{"vif":1,"ardeur":1}'::jsonb),
  ('bottes-ressorts', 225, 'pieds', 'mystique', null, null, '{"vif":1,"ardeur":1}'::jsonb),
  ('bottes-or', 226, 'pieds', 'legendaire', 'or', 'Foulée d''or', '{"vif":1,"ardeur":1}'::jsonb),
  ('bottes-couronnees', 227, 'pieds', 'legendaire', null, 'Marche du roi', '{"regal":1,"antiFatigue":1}'::jsonb),
  ('bottes-soleil', 228, 'pieds', 'legendaire', null, 'Zénith', '{"brule":2,"vif":1}'::jsonb),
  ('bottes-sans-texture', 229, 'pieds', 'divin', 'introuvable', 'Passe-muraille', '{"vif":1,"regal":2,"ardeur":2}'::jsonb),
  ('sabots-de-vache', 230, 'pieds', 'divin', 'vache', 'Ruade', '{"brule":4}'::jsonb),
  ('bottes-de-decontamination', 231, 'pieds', 'divin', 'atomique', 'Douche', '{"regal":2,"plein":1,"purge":1}'::jsonb),
  ('tuyeres', 232, 'pieds', 'divin', 'fusee', 'Poussée', '{"vif":1,"ardeur":1}'::jsonb),
  ('braies', 233, 'bas', 'base', null, null, '{}'::jsonb),
  ('braies-carreaux', 234, 'bas', 'base', null, null, '{}'::jsonb),
  ('braies-bleues', 235, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('braies-vertes', 236, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('braies-grises', 237, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('braies-rouges', 238, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('braies-courtes', 239, 'bas', 'commun', null, null, '{"vif":1}'::jsonb),
  ('braies-rapiecees', 240, 'bas', 'commun', null, null, '{"rage":1}'::jsonb),
  ('braies-retroussees', 241, 'bas', 'commun', null, null, '{"vif":1}'::jsonb),
  ('jupe-laine', 242, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('pantalon-toile', 243, 'bas', 'commun', null, null, '{"regal":1}'::jsonb),
  ('pagne-fourrure', 244, 'bas', 'commun', 'neige', null, '{"gel":1}'::jsonb),
  ('pagne-lin', 245, 'bas', 'commun', null, null, '{"rage":1}'::jsonb),
  ('braies-rayees', 246, 'bas', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('braies-losanges', 247, 'bas', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('kilt-carreaux', 248, 'bas', 'peu-commun', null, null, '{"rage":1}'::jsonb),
  ('pantalon-marin', 249, 'bas', 'peu-commun', 'mer', null, '{"vif":1}'::jsonb),
  ('calecon-pois', 250, 'bas', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('bleu-travail', 251, 'bas', 'peu-commun', 'forge', null, '{"rage":1}'::jsonb),
  ('braies-lacees', 252, 'bas', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('braies-bicolores', 253, 'bas', 'peu-commun', null, null, '{"ardeur":1}'::jsonb),
  ('jupe-paille', 254, 'bas', 'peu-commun', null, null, '{"regal":1}'::jsonb),
  ('braies-cuir', 255, 'bas', 'epique', null, null, '{"regal":2}'::jsonb),
  ('cuissards', 256, 'bas', 'epique', null, null, '{"rempart":2}'::jsonb),
  ('jambieres-fer', 257, 'bas', 'epique', 'fer', null, '{"rempart":2}'::jsonb),
  ('braies-fete', 258, 'bas', 'epique', 'fete', null, '{"ardeur":2}'::jsonb),
  ('braies-loup', 259, 'bas', 'epique', 'sauvage', null, '{"rage":2}'::jsonb),
  ('pantalon-bouffant', 260, 'bas', 'epique', null, null, '{"ardeur":2}'::jsonb),
  ('braies-fleurs', 261, 'bas', 'epique', null, null, '{"regal":2}'::jsonb),
  ('jambieres-bronze', 262, 'bas', 'mystique', 'bronze', null, '{"rempart":2,"regal":1}'::jsonb),
  ('jambieres-ecailles', 263, 'bas', 'mystique', null, null, '{"epines":2,"rempart":1}'::jsonb),
  ('braies-flammes', 264, 'bas', 'mystique', null, null, '{"brule":1,"regal":1}'::jsonb),
  ('jupe-plumes', 265, 'bas', 'mystique', 'plumes', null, '{"vif":1,"regal":1}'::jsonb),
  ('tonneau', 266, 'bas', 'mystique', null, null, '{"rempart":2,"regal":1}'::jsonb),
  ('braies-or', 267, 'bas', 'legendaire', 'or', 'Second souffle', '{"vif":1,"ardeur":1}'::jsonb),
  ('jupe-guerre-or', 268, 'bas', 'legendaire', 'or', 'Pas de guerre', '{"elan":3}'::jsonb),
  ('braies-royales', 269, 'bas', 'legendaire', null, 'Repos royal', '{"reveil":1}'::jsonb),
  ('braies-sans-texture', 270, 'bas', 'divin', 'introuvable', 'Sans texture', '{"regal":4,"purge":1}'::jsonb),
  ('braies-de-vache', 271, 'bas', 'divin', 'vache', 'Lait frais', '{"regal":5}'::jsonb),
  ('braies-etanches', 272, 'bas', 'divin', 'atomique', 'Sas', '{"vif":1,"regal":4,"antiFatigue":1}'::jsonb),
  ('ailerons', 273, 'bas', 'divin', 'fusee', 'Stabilité', '{"regal":3,"reveil":1}'::jsonb),
  ('cape-aurore', 274, 'haut', 'saison', null, 'Aurore', '{"regal":2,"reveil":1}'::jsonb)
on conflict (objet) do update set rang = excluded.rang, emplacement = excluded.emplacement, rarete = excluded.rarete, panoplie = excluded.panoplie, effet_unique = excluded.effet_unique, mots = excluded.mots;
-- </duel-cartes>
