-- « La main de Gaulois », phase 5 (28 novembre 2026) : le boss du jour, les gains et l'annonce de la plus belle combinaison.
-- Elle se colle en dernier, après 20261128002000_main_de_gaulois (le moteur et les parties contre la machine) et
-- 20261129001000_main_de_gaulois_salles (le hasard du serveur et les salles en direct), dont elle reprend les fonctions.
-- Formes des réponses : src/lib/village/contrat-main-boss.ts.
--
-- 1. LE BOSS DU JOUR : les onze Gaulois uniques, chacun avec un paquet à thème, son familier et du territoire en plus,
--    joués par la machine (l'économe, la gloutonne pour le sanglier). Le même pour tous chaque jour, dans l'ordre des boss
--    de « Coup pour coup » (les deux duels ont le même boss le même jour). Les fiches font foi en TypeScript
--    (supabase/functions/code-discord/duel/main/boss.ts, bloc écrit par scripts/fabriquer-sql-main-boss.ts) ; le
--    territoire en plus a été réglé par l'essai (scripts/essai-main-boss.ts) : un joueur de bon sens avec le paquet de
--    départ gagne contre le boss autour de 46, 42, 36, 32 ou 30 fois sur 100 selon la rareté du Gaulois unique, comme dans
--    « Coup pour coup ». Une partie contre le boss est une partie contre la machine (internal.main_parties, `boss` dit
--    lequel) : elle se joue par defausser_main_gaulois, poser_main_gaulois et abandonner_main_gaulois, avec le hasard du
--    serveur de la phase 4.
--
-- 2. LES GAINS (internal.main_finir, remplacé ; il était vide de gains exprès) : jamais de statère. Une victoire dans une
--    partie comptée (`compte` : le jeu ouvert, pas d'essai du mode GOD) donne 5 pas du pass, comme « Coup pour coup »
--    depuis le 27 novembre 2026, à deux conditions :
--    - c'est la première partie commencée ce jour-là (heure de Paris) contre ce même adversaire : une machine (le hasard,
--      la gloutonne, l'économe) ou le boss du jour ; rejouer le même adversaire le même jour se fait pour le plaisir ;
--    - il reste une des 4 victoires du jour qui donnent des pas (internal.duel_victoires_avec_pas) : les sources « duel/1 »
--      à « duel/4 » de internal.sentier_gains sont PARTAGÉES avec « Coup pour coup », 20 pas par jour au plus pour les deux
--      duels ensemble, pour que le pass garde son rythme de six semaines.
--    Les pas reçus se gardent dans la partie (`pas`).
--
-- 3. L'ANNONCE : une victoire comptée sur le boss du jour, celle qui donne des pas (une par membre et par jour au plus),
--    part sur Discord en image : la plus belle combinaison de la partie (la pose au plus gros score), ses cartes, son nom,
--    son score (scripts/envoyer-main.ts, toutes les 5 minutes avec les victoires en duel, dans le salon des duels réglé dans
--    la Direction). Rien n'entre dans la file tant que internal.main_ouverte est fermé. La file se lit avec la clé de service
--    seulement (main_annonces_a_envoyer, noter_annonces_main) : le pseudo public du clan, jamais un solde.
--
-- 4. CE QUI NE CHANGE PAS : le tableau des duellistes (internal.duel_tableau_resultats) ne compte pas encore les parties de
--    la main : l'essai contre le hasard refait avec elles (scripts/essai-tableau-main.ts) classe premier l'un des plus forts
--    moins souvent que celui de « Coup pour coup » ; le pilote décidera. Ni le moteur, ni get_main_gaulois, ni les salles.
--    Aucune donnée existante n'est touchée. Rejouée, elle se remplace par la même.

/* ---------- 1. Les boss du jour ---------- */

create table if not exists internal.main_boss (
  boss text primary key check (boss ~ '^[a-z][a-z0-9-]{0,39}$'),
  -- Sa place dans le cycle : le boss du 23 novembre 2026 est le 0, puis un de plus chaque jour.
  rang integer not null unique check (rang >= 0),
  titre text not null,
  -- La famille du thème de son paquet.
  theme text not null,
  paquet text[] not null check (cardinality(paquet) between 20 and 30),
  familier text not null references internal.familiers (familier),
  -- Le territoire qu'il a en plus au départ, et autant de maximum.
  territoire integer not null check (territoire between 0 and 500),
  niveau text not null check (niveau in ('hasard', 'glouton', 'econome'))
);

-- <main-boss> : écrit par scripts/fabriquer-sql-main-boss.ts ; ne pas modifier à la main.
insert into internal.main_boss (boss, rang, titre, theme, paquet, familier, territoire, niveau) values
  ('loup', 0, 'Le Loup gris', 'sauvage', array[
     'epee-courte', 'hache', 'coutelas', 'dague', 'gourdin', 'bois-cerf', 'chapeau-berger', 'bonnet-pompon',
     'cache-oreilles', 'veste-peau', 'manteau-fourrure', 'gilet-berger', 'gambison', 'bottes-fourrees', 'bottes-neige', 'chaussettes-trouees',
     'mocassins', 'braies-loup', 'pagne-fourrure', 'kilt-carreaux', 'braies-rapiecees']::text[],
   'loup-gris', 10, 'econome'),
  ('axolotl', 1, 'L''Axolotl du lagon', 'mer', array[
     'canne-peche', 'trident', 'fronde', 'lance', 'sceptre-bois-flotte', 'chapeau-pluie', 'chapeau-pecheur', 'bocal-poisson',
     'tricorne', 'vareuse-pecheur', 'pelerine-pluie', 'maillot-marin', 'gilet-sauvetage', 'bottes-pluie', 'bottes-pecheur', 'espadrilles',
     'bottes-lacees', 'pantalon-marin', 'braies-bleues', 'braies-retroussees', 'jupe-paille']::text[],
   'loutre-de-riviere', 0, 'econome'),
  ('automate', 2, 'L''Automate de bronze', 'bronze', array[
     'bouclier-bronze', 'epee-bronze', 'rondache-bronze', 'masse', 'casque-visiere', 'casque-crete', 'casque-cuir', 'casque-apparat',
     'cuirasse-bronze', 'plastron-cuir', 'gilet-cuir-cloute', 'cotte-mailles', 'bottes-bronze', 'bottes-eperons', 'bottes-ressorts', 'bottes-fer',
     'jambieres-bronze', 'cuissards', 'tonneau', 'braies-cuir']::text[],
   'automate-a-vapeur', 30, 'econome'),
  ('magma', 3, 'Le Gaulois de magma', 'forge', array[
     'torche', 'marteau-forgeron', 'marteau-guerre', 'epee-flamboyante', 'lanterne', 'lunettes-forgeron', 'candelabre-or', 'barrette-mineur',
     'cone', 'tablier-forgeron', 'armure-dragon', 'gilet-cuir-cloute', 'plastron-cuir', 'bottes-fer', 'bottes-ecarlates', 'bottes-soleil',
     'bottes-eperons', 'bleu-travail', 'braies-flammes', 'cuissards', 'braies-rouges']::text[],
   'salamandre-de-feu', 20, 'econome'),
  ('sanglier', 4, 'Le Sanglier têtu', 'cuisine', array[
     'saucisson', 'jambon', 'poele', 'rouleau-patisserie', 'louche', 'baton-marche', 'marmite', 'calot-boulanger',
     'passoire', 'barrette-mineur', 'tablier-boulanger', 'gilet-berger', 'pull-tricote', 'gilet-laine', 'bottes-cavalier', 'sabots-bois',
     'chaussons-laine', 'bottes', 'braies-cuir', 'jupe-laine', 'braies-bleues', 'pantalon-toile']::text[],
   'sanglier-des-chenaies', 15, 'glouton'),
  ('squelette', 5, 'Le Squelette bonhomme', 'fete', array[
     'sucre-orge', 'balai', 'epee-bois', 'lanterne', 'citrouille', 'chapeau-fete', 'couronne-papier', 'dragon-fete',
     'armure-os', 'tunique-fete', 'deguisement-ours', 'costume-poulet', 'chaussettes-trouees', 'sabots-bois', 'souliers-boucle', 'pantoufles-lapin',
     'braies-fete', 'calecon-pois', 'braies-rapiecees', 'pantalon-bouffant']::text[],
   'feu-follet', 0, 'econome'),
  ('lezard', 6, 'Le Lézard des marais', 'mer', array[
     'fronde', 'lance', 'javelot', 'canne-peche', 'epee-courte', 'bandeau', 'chapeau-pluie', 'chapeau-pecheur',
     'casque-cuir', 'cuirasse-ecailles', 'vareuse-pecheur', 'pelerine-pluie', 'gilet-sauvetage', 'bottes-ecailles', 'bottes-pluie', 'bottes-pecheur',
     'sandales', 'jambieres-ecailles', 'pantalon-marin', 'braies-vertes', 'pagne-lin']::text[],
   'tortue-des-mares', 15, 'econome'),
  ('givre', 7, 'Le Gaulois de givre', 'neige', array[
     'epee-longue', 'hache-double', 'lance', 'fleau-armes', 'harpe-or', 'cache-oreilles', 'toque-fourrure', 'chapka',
     'couronne-givre', 'manteau-fourrure', 'manteau-hermine', 'gambison', 'plastron-cuir', 'bottes-fourrees', 'bottes-neige', 'patins-glace',
     'raquettes-neige', 'pagne-fourrure', 'cuissards', 'kilt-carreaux', 'braies-lacees']::text[],
   'hermine-blanche', 65, 'econome'),
  ('corbeau', 8, 'Le Corbeau moqueur', 'plumes', array[
     'plume-or', 'arc', 'arbalete', 'fronde', 'casque-plumet', 'toque-paon', 'nid-oiseau', 'capuche',
     'manteau-plumes', 'cape-capuche', 'cape-voyage', 'chemise', 'bottes-plumes', 'guetres', 'bottes-lacees', 'mocassins',
     'jupe-plumes', 'braies-courtes', 'braies-grises', 'braies']::text[],
   'corbeau-freux', 35, 'econome'),
  ('ovni', 9, 'Le Visiteur des étoiles', 'fusee', array[
     'lance-patates', 'telecommande-de-tir', 'parapluie', 'rateau', 'soucoupe-curieuse', 'ogive', 'abat-jour', 'entonnoir',
     'nuage-orage', 'tunique-etoilee', 'cape-etoilee', 'blouse-peintre', 'chemise-jabot', 'bottes-ressorts', 'espadrilles', 'guetres',
     'chaussures-marche', 'calecon-pois', 'pantalon-bouffant', 'braies-bicolores', 'braies-losanges']::text[],
   'hibou-de-cristal', 75, 'econome'),
  ('dragon', 10, 'Le Dragon rouge', 'or', array[
     'epee-or', 'torche', 'epee-flamboyante', 'hache-double', 'casque-or', 'heaume', 'casque', 'dragon-fete',
     'armure-dragon', 'cotte-mailles', 'plastron-fer', 'tunique-brodee', 'bottes-ecarlates', 'bottes-eperons', 'bottes-ecailles', 'bottes-cavalier',
     'braies-flammes', 'braies-rouges', 'cuissards', 'jambieres-fer']::text[],
   'phenix', 40, 'econome')
on conflict (boss) do update set rang = excluded.rang, titre = excluded.titre, theme = excluded.theme, paquet = excluded.paquet,
  familier = excluded.familier, territoire = excluded.territoire, niveau = excluded.niveau;
-- </main-boss>

-- La version de la phase 5 installée (celle que dit la ligne de contrôle).
create or replace function internal.main_boss_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- Le boss d'un jour : celui du rang (jour moins le 23 novembre 2026) modulo leur nombre ; null sans boss.
create or replace function internal.main_boss_du(p_jour date) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select b.boss from internal.main_boss b
  where b.rang = (select ((p_jour - date '2026-11-23') % nullif(count(*), 0) + count(*)) % nullif(count(*), 0) from internal.main_boss)
$$;

-- Le boss d'une partie, et les pas qu'elle a donnés.
alter table internal.main_parties add column if not exists boss text references internal.main_boss (boss);
alter table internal.main_parties add column if not exists pas integer check (pas is null or pas > 0);

/* ---------- 2. Les gains ---------- */

-- La file des victoires sur le boss à annoncer sur Discord.
create table if not exists internal.main_annonces (
  partie bigint primary key references internal.main_parties (id) on delete cascade,
  cree_le timestamptz not null default now(),
  annoncee_le timestamptz
);
create index if not exists main_annonces_a_envoyer on internal.main_annonces (cree_le) where annoncee_le is null;
alter table internal.main_annonces enable row level security;
revoke all on table internal.main_boss, internal.main_annonces from public, anon, authenticated;

-- Les pas du pass d'une victoire, partagés avec « Coup pour coup » : le premier rang libre de « duel/1 » à « duel/4 ».
create or replace function internal.main_rang_libre(p_uid uuid, p_jour date) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select min(k) from generate_series(1, internal.duel_victoires_avec_pas()) k
  where not exists (select 1 from internal.sentier_gains g where g.user_id = p_uid and g.jour = p_jour and g.source = 'duel/' || k)
$$;

-- La partie est-elle la première commencée ce jour-là contre ce même adversaire (une machine, ou le boss) ?
create or replace function internal.main_premiere_du_jour(p_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (
    select 1 from internal.main_parties d join internal.main_parties x on x.id = p_id
    where d.user_id = x.user_id and d.jour = x.jour and d.id < x.id and d.niveau = x.niveau and d.boss is not distinct from x.boss)
$$;

-- Finit une partie : son issue (de ton côté), ses pas du pass et l'annonce. Remplace celle de 20261128002000 (vide de gains
-- exprès) : 5 pas pour une victoire comptée, la première du jour contre ce même adversaire, s'il reste une des 4 victoires
-- du jour qui en donnent (partagées avec « Coup pour coup ») ; l'annonce d'une victoire comptée sur le boss du jour, le jeu
-- ouvert. Jamais de statère.
create or replace function internal.main_finir(p_id bigint, p_verdict integer, p_abandon boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_d internal.main_parties%rowtype;
  v_saison text;
  v_rang integer;
  v_pas integer;
begin
  select * into v_d from internal.main_parties d where d.id = p_id for update;
  if not found or v_d.fini then return; end if;
  if v_d.compte and p_verdict = 1 and internal.main_premiere_du_jour(p_id) then
    v_saison := internal.sentier_saison_du(v_d.jour);
    v_rang := internal.main_rang_libre(v_d.user_id, v_d.jour);
    if v_saison is not null and v_rang is not null then
      insert into internal.sentier_gains (user_id, saison, jour, source, pas)
      values (v_d.user_id, v_saison, v_d.jour, 'duel/' || v_rang, 5)
      on conflict (user_id, jour, source) do nothing
      returning pas into v_pas;
    end if;
    if v_d.boss is not null and coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then
      insert into internal.main_annonces (partie) values (p_id) on conflict (partie) do nothing;
    end if;
  end if;
  update internal.main_parties d
  set fini = true, verdict = p_verdict, abandon = p_abandon, jete_joueur = 0, jete_machine = 0, pose_machine = 0, fini_le = now(), pas = v_pas
  where d.id = p_id;
end $$;

/* ---------- 3. Pour les membres ---------- */

-- Le boss du jour et ce qu'il reste à gagner aujourd'hui (GainsDeLaMain du contrat).
create or replace function public.get_boss_main_gaulois() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_jour date := internal.duel_jour(now());
  v_boss internal.main_boss%rowtype;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    select * into v_boss from internal.main_boss b where b.boss = internal.main_boss_du(v_jour);
    return jsonb_build_object(
      'ok', true,
      'jour', v_jour,
      'boss', case when v_boss.boss is not null then jsonb_build_object(
        'boss', v_boss.boss, 'titre', v_boss.titre, 'theme', v_boss.theme, 'paquet', to_jsonb(v_boss.paquet),
        'familier', v_boss.familier, 'territoire', v_boss.territoire, 'niveau', v_boss.niveau) end,
      -- La première partie du jour contre lui : celle qui compte.
      'contre_le_boss', (
        select jsonb_build_object('partie', d.id, 'compte', d.compte, 'fini', d.fini, 'verdict', d.verdict, 'pas', d.pas)
        from internal.main_parties d where d.user_id = v_uid and d.jour = v_jour and d.boss = v_boss.boss order by d.id limit 1),
      -- Les machines déjà affrontées aujourd'hui (la première partie contre chacune compte).
      'machines', coalesce((
        select jsonb_agg(jsonb_build_object('niveau', x.niveau, 'partie', x.id, 'compte', x.compte, 'fini', x.fini, 'verdict', x.verdict, 'pas', x.pas) order by x.niveau)
        from (select distinct on (d.niveau) d.* from internal.main_parties d
              where d.user_id = v_uid and d.jour = v_jour and d.boss is null order by d.niveau, d.id) x), '[]'::jsonb),
      -- Les victoires du jour qui donnent des pas, prises par les deux duels ensemble, et combien il y en a.
      'victoires_avec_pas', jsonb_build_object(
        'prises', (select count(*) from internal.sentier_gains g where g.user_id = v_uid and g.jour = v_jour and g.source like 'duel/%'),
        'au_plus', internal.duel_victoires_avec_pas(), 'pas', 5),
      'en_cours', (select jsonb_build_object('partie', d.id, 'boss', d.boss) from internal.main_parties d where d.user_id = v_uid and not d.fini),
      'derniere', (select jsonb_build_object('partie', d.id, 'boss', d.boss, 'pas', d.pas, 'compte', d.compte, 'verdict', d.verdict)
        from internal.main_parties d where d.user_id = v_uid and d.fini order by d.fini_le desc, d.id desc limit 1)
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Commence une partie contre le boss du jour, avec le paquet `p_numero` (0 : le paquet de départ ; 1 à 3 : un paquet
-- enregistré). Comme commencer_main_gaulois de 20261129001000, avec le hasard du serveur : le paquet du boss et son
-- familier, son territoire en plus, sa machine ; la première manche s'ouvre, le boss jette et pose face cachée.
create or replace function public.commencer_boss_main_gaulois(p_numero integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_boss internal.main_boss%rowtype;
  v_paquet text[];
  v_familier text;
  v_refus text;
  v_fm integer[];
  v_n record;
  v_c1 internal.main_camp;
  v_o record;
  v_id bigint;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    if exists (select 1 from internal.main_parties d where d.user_id = v_uid and not d.fini) then perform internal.fail('partie_en_cours'); end if;
    if p_numero is null or p_numero not between 0 and 3 then perform internal.fail('invalid_request'); end if;
    select * into v_boss from internal.main_boss b where b.boss = internal.main_boss_du(internal.duel_jour(now()));
    if v_boss.boss is null then perform internal.fail('pas_de_boss'); end if;
    if p_numero = 0 then
      v_paquet := internal.main_paquet_de_depart();
      v_familier := internal.main_familier_du_depart(v_uid);
    else
      select p.cartes, p.familier into v_paquet, v_familier from internal.main_paquets p where p.user_id = v_uid and p.numero = p_numero;
      if not found then perform internal.fail('paquet_inconnu'); end if;
      v_refus := internal.main_refus_du_paquet_de(v_uid, v_paquet, v_familier);
      if v_refus is not null then perform internal.fail(v_refus); end if;
    end if;
    v_fm := internal.main_familier(v_boss.familier);
    v_n := internal.main_nouveau_duel_au_hasard(v_paquet, v_boss.paquet, array[-1, internal.main_machine_du_niveau(v_boss.niveau)],
      coalesce(internal.main_familier(v_familier), array[-1, 0]) || v_fm);
    -- le territoire en plus du boss, avant la première manche, comme le familier de la ferme
    v_c1 := v_n.o_c1;
    v_c1.vie := v_c1.vie + v_boss.territoire;
    v_c1.vie_max := v_c1.vie_max + v_boss.territoire;
    v_o := internal.main_ouvrir_contre_la_machine(v_n.o_c0, v_c1, 1);
    insert into internal.main_parties (user_id, niveau, numero, paquet, familier, paquet_machine, familier_machine, compte, jour,
      camp_joueur, camp_machine, graine_depart, graine, jete_machine, pose_machine, melanges, graines, boss)
    values (v_uid, v_boss.niveau, p_numero, v_paquet, v_familier, v_boss.paquet, v_fm,
      coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) and not internal.duel_en_essai(v_uid),
      internal.duel_jour(now()), v_o.o_cj, v_o.o_cm, v_o.o_graine, v_o.o_g, v_o.o_jete, v_o.o_pose, v_n.o_melanges || v_o.o_melanges,
      array[v_o.o_graine], v_boss.boss)
    returning id into v_id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_id), 'boss', v_boss.boss);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- 4. La file des annonces, pour le robot (clé de service) ---------- */

-- La plus belle combinaison d'une partie, de ton côté : la pose au plus gros score (doublé ou non), puis la plus belle
-- combinaison, puis la plus tôt ; ses objets dans l'ordre de la pose.
create or replace function internal.main_plus_belle(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
      'manche', (e.m -> 'rapport' ->> 'num')::integer,
      'score', (e.m -> 'rapport' -> 'scores' ->> 0)::integer,
      'combinaison', (e.m -> 'rapport' -> 'combinaisons' ->> 0)::integer,
      'cartes', (select coalesce(jsonb_agg(d.paquet[x.p::integer + 1] order by x.o), '[]'::jsonb)
                 from jsonb_array_elements_text(e.m -> 'rapport' -> 'poses' -> 0) with ordinality as x(p, o)))
  from internal.main_parties d
  cross join lateral jsonb_array_elements(d.manches) with ordinality as e(m, i)
  where d.id = p_id
  order by (e.m -> 'rapport' -> 'scores' ->> 0)::integer desc, (e.m -> 'rapport' -> 'combinaisons' ->> 0)::integer desc, e.i
  limit 1
$$;

-- Les victoires sur le boss à annoncer, les plus anciennes d'abord, 20 au plus : le vainqueur (pseudo public, tenue,
-- bannière, familier montrés), le boss, les manches, et la plus belle combinaison. Jamais un solde. Rien tant que le jeu
-- est fermé : ce qui attend repartira à sa réouverture (le robot laisse ce qui a plus de 48 heures).
create or replace function public.main_annonces_a_envoyer() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'annonces', coalesce((
    select jsonb_agg(jsonb_build_object(
        'partie', a.partie, 'le', d.fini_le, 'boss', d.boss, 'titre', b.titre, 'manches', jsonb_array_length(d.manches),
        'belle', internal.main_plus_belle(d.id),
        'vainqueur', internal.duel_gaulois_json(d.user_id) || jsonb_build_object('pseudo', internal.member_pseudo(d.user_id)))
      order by a.cree_le, a.partie)
    from (select * from internal.main_annonces a where a.annoncee_le is null order by a.cree_le, a.partie limit 20) a
    join internal.main_parties d on d.id = a.partie
    join internal.main_ouverte o on o.id and o.ouvert
    left join internal.main_boss b on b.boss = d.boss), '[]'::jsonb))
$$;

-- Note les victoires annoncées (ou laissées).
create or replace function public.noter_annonces_main(p_parties bigint[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n integer;
begin
  if p_parties is null or cardinality(p_parties) > 100 then return internal.error_json('invalid_request', ''); end if;
  update internal.main_annonces a set annoncee_le = now() where a.partie = any (p_parties) and a.annoncee_le is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'notees', v_n);
end $$;

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  revoke all on table internal.main_boss, internal.main_annonces from public, anon, authenticated;
  foreach v_f in array array[
    'internal.main_boss_version()', 'internal.main_boss_du(date)', 'internal.main_rang_libre(uuid, date)',
    'internal.main_premiere_du_jour(bigint)', 'internal.main_finir(bigint, integer, boolean)', 'internal.main_plus_belle(bigint)',
    'public.get_boss_main_gaulois()', 'public.commencer_boss_main_gaulois(integer)',
    'public.main_annonces_a_envoyer()', 'public.noter_annonces_main(bigint[])'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

grant execute on function public.get_boss_main_gaulois() to authenticated;
grant execute on function public.commencer_boss_main_gaulois(integer) to authenticated;
grant execute on function public.main_annonces_a_envoyer() to service_role;
grant execute on function public.noter_annonces_main(bigint[]) to service_role;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois, boss du jour : installés, version ' || internal.main_boss_version() || ', '
  || (select count(*) from internal.main_boss) || ' boss, '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
