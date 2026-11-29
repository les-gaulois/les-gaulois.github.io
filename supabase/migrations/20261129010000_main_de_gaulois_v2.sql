-- « La main de Gaulois », version 2 des règles (29 novembre 2026) : la maquette des combos validée par le pilote (« Oui,
-- construis »), après « du piment », « chaque carte unique comme les jokers de Balatro », « des pièges rigolos pour l'équipe
-- adverse » et « celui qui a le meilleur deck est le gagnant ».
--
-- Le moteur en TypeScript (`supabase/functions/code-discord/duel/main/`, VERSION_DE_LA_MAIN = 2) et ces fonctions rendent
-- les mêmes duels au bit près : `tests/unit/main-parite.test.ts` les compare sur le banc PGlite. Tout reste en entiers.
--
-- Les règles qui changent :
-- - chaque carte multiplie le score de sa pose : la moitié de son palier toujours, tout son palier quand sa condition tient
--   (paliers en centièmes, de la base au divin : 125, 150, 200, 250, 300, 325, 350, 400 ; la moitié : 115, 125, 150, 175,
--   200, 215, 225, 250) ; les légendaires, de saison et divines ont 25 de force en plus ; l'effet d'une carte (sa condition,
--   ou piège) se tire de son nom par le hachage FNV-1a (internal.main_hache, internal.main_effet) ;
-- - une carte sur trois à peu près, de la base au mystique, est un piège : il vole le plus gros multiplicateur de la pose
--   d'en face (divise son score, multiplie le sien) ;
-- - un front par manche, lu dans la graine de la manche (la graine modulo 7, sans tirage) : calme, guerre totale (coup
--   double), bombardement (8 de plus par arme du gagnant), assaut général (les assauts groupés comptent une fois de plus),
--   pillage (le gagnant reprend la moitié du coup), petite troupe (3 places au plus), mobilisation (une place de plus) ;
-- - le coup : la force de la combinaison du gagnant (10, 20, 30, 30, 40, 50) plus 25 fois l'écart divisé par son score, 70
--   au plus ; une manche où l'écart fait un dixième du plus gros score ou moins est une mêlée : chacun perd la moitié de la
--   force de la combinaison d'en face ;
-- - dos au mur : 60 de territoire ou moins et derrière, le score compte fois 1,5 ;
-- - 230 de territoire au départ ;
-- - plus de mots-clés (ils valent 0), plus de rôles des emplacements (défense, ravitaillement, transport, commandement),
--   plus de bonus de famille (l'alliance reste une combinaison) ni de rareté (force et chance de doubler).
--
-- Ce qu'elle installe : internal.main_version (2), internal.main_hache, internal.main_effet, la vue internal.main_cartes
-- (mots-clés à 0, l'effet en dernière colonne), quatre champs du type internal.main_camp (effets, num, front, issue),
-- internal.main_camp_v2 (une partie commencée avant cette migration passe aux nouvelles règles), et les fonctions du moteur
-- qui changent : main_nouveau_camp, main_debut_de_manche, main_forces, main_score, main_meilleure_pose, main_resoudre,
-- main_camp_public. Le reste (pioche, défausse, choix de la machine, salles, boss, jetons) ne change pas.

/* ---------- La version ---------- */

create or replace function internal.main_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 2 $$;

/* ---------- L'effet de chaque carte ---------- */

-- Le hachage FNV-1a d'un nom, sur 32 bits sans signe (hache de regles.ts) : pour chaque caractère, ou exclusif puis fois
-- 16 777 619, modulo 2 puissance 32. Les produits restent sous 2 puissance 56.
create or replace function internal.main_hache(p_s text) returns bigint
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare
  v_h bigint := 2166136261;
  i integer;
begin
  for i in 1 .. length(p_s) loop
    v_h := ((v_h # ascii(substr(p_s, i, 1))) * 16777619) % 4294967296;
  end loop;
  return v_h;
end $$;

-- L'effet d'une carte (effetDeLaCarte de regles.ts) : -1 pour un piège (de la base au mystique, quand le hachage de son nom
-- suivi de « p », modulo 100, reste sous 33), sinon le rang de sa condition : le hachage de son nom modulo 14 (0 assaut
-- groupé, 1 derrière, 2 devant, 3 une autre carte du même emplacement, 4 seule de son emplacement, 5 pose de 3 cartes ou
-- moins, 6 de 5 ou plus, 7 de 4, 8 après une manche gagnée, 9 perdue, 10 dès la manche 6, 11 manches 1 à 3, 12 impaires,
-- 13 paires).
create or replace function internal.main_effet(p_objet text, p_rar integer) returns integer
language sql immutable strict set search_path = public, pg_temp as $$
  select case when p_rar <= 4 and internal.main_hache(p_objet || 'p') % 100 < 33 then -1 else (internal.main_hache(p_objet) % 14)::integer end
$$;

-- Les cartes de la main : les mots-clés valent 0 depuis la version 2 ; l'effet de la carte s'ajoute en dernière colonne.
create or replace view internal.main_cartes as
select c.objet, c.rang,
  array_position(array['arme', 'tete', 'haut', 'pieds', 'bas']::text[], c.emplacement) - 1 as slot,
  array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar,
  coalesce(f.rang, -1) as fam,
  coalesce(f.pieces, 0) as pieces,
  array_fill(0, array[23]) as k,
  internal.main_effet(c.objet,
    array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1) as effet
from internal.duel_cartes c
left join internal.main_familles f on f.famille = c.panoplie;

/* ---------- Les familles et le paquet de départ ---------- */

-- Les familles gardent leurs pièces (l'alliance et la bombe H) ; leur bonus vaut 0 depuis la version 2. Le paquet de
-- départ change (paquets.ts dit comment il a été choisi). Blocs écrits par scripts/fabriquer-sql-main.ts.
-- <main-familles> : écrit par scripts/fabriquer-sql-main.ts ; ne pas modifier à la main.
insert into internal.main_familles (rang, famille, pieces, bonus) values
  (0, 'forge', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (1, 'mer', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (2, 'cuisine', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (3, 'armee', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (4, 'neige', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (5, 'bronze', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (6, 'fer', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (7, 'fete', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (8, 'plumes', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (9, 'fanfare', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (10, 'sauvage', 3, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (11, 'or', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (12, 'introuvable', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (13, 'vache', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (14, 'atomique', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}'),
  (15, 'fusee', 2, '{0,0,0,0,0,0,0,0,0,0,0,0}')
on conflict (rang) do update set famille = excluded.famille, pieces = excluded.pieces, bonus = excluded.bonus;
-- </main-familles>

-- <main-depart> : écrit par scripts/fabriquer-sql-main.ts ; ne pas modifier à la main.
create or replace function internal.main_paquet_de_depart() returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select array[
    'epee-courte', 'bouclier-bois', 'bouclier-rond-peint', 'parapluie', 'bonnet', 'casque-nasal', 'bonnet', 'chapeau-paille',
    'gilet-sauvetage', 'tunique', 'cape-capuche', 'gambison', 'bottes-neige', 'bottes-pluie', 'bottes-fourrees', 'bottes',
    'braies-courtes', 'kilt-carreaux', 'braies-lacees', 'braies-rayees'
  ]::text[]
$$;
-- </main-depart>

/* ---------- Le camp ---------- */

-- Quatre champs en plus : l'effet de chaque place du paquet (dans l'ordre des places), la manche en cours, son front, et
-- l'issue de la manche d'avant (1 gagnée, -1 perdue, 0 aucune, égalité ou mêlée). Un camp gardé avant cette migration les
-- a à null : internal.main_camp_v2 les pose.
do $$
begin
  alter type internal.main_camp add attribute effets integer[];
  alter type internal.main_camp add attribute num integer;
  alter type internal.main_camp add attribute front integer;
  alter type internal.main_camp add attribute issue integer;
exception when duplicate_column then null;
end $$;

-- Un camp aux règles de la version 2 : celui d'une partie commencée avant (sans effets) perd les mots-clés de ses cartes,
-- le bonus de son alliance et ce qu'ils avaient laissé (fusée, embargo, blocus, encerclement), et chaque place reçoit
-- l'effet de sa carte. La manche, le front et l'issue manquants valent p_num, calme et aucune.
create or replace function internal.main_camp_v2(p_c internal.main_camp, p_num integer) returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := p_c;
  v_cartes integer[];
  v_effets integer[];
begin
  if v_c.effets is null then
    select coalesce(array_agg(case when (e.j - 1) % 28 >= 5 then 0 else e.v end order by e.j), '{}') into v_cartes
    from unnest(coalesce(p_c.cartes, '{}'::integer[])) with ordinality as e(v, j);
    select coalesce(array_agg(coalesce(c.effet, 0) order by g.p), '{}') into v_effets
    from generate_series(0, coalesce(cardinality(p_c.cartes), 0) / 28 - 1) as g(p)
    left join internal.main_cartes c on c.rang = p_c.cartes[g.p * 28 + 1];
    v_c.cartes := v_cartes;
    v_c.effets := v_effets;
    v_c.bonus := array_fill(0, array[12]);
    v_c.coup_bonus := 0;
    v_c.fusee_faite := true;
    v_c.moins := 0;
    v_c.moins_p := 0;
    v_c.gel_p := 0;
    v_c.saign := 0;
  end if;
  v_c.num := coalesce(v_c.num, p_num);
  v_c.front := coalesce(v_c.front, 0);
  v_c.issue := coalesce(v_c.issue, 0);
  return v_c;
end $$;

-- Un camp neuf : les fiches des cartes du paquet (mots-clés à 0), l'effet de chacune, 230 de territoire.
create or replace function internal.main_nouveau_camp(p_paquet text[], p_machine integer) returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_cartes integer[];
  v_effets integer[];
  v_c internal.main_camp;
begin
  select coalesce(array_agg(e.v order by t.o, e.j), '{}') into v_cartes
  from unnest(p_paquet) with ordinality as t(objet, o)
  join internal.main_cartes c on c.objet = t.objet
  cross join lateral unnest(array[c.rang, c.slot, c.rar, c.fam, c.pieces] || c.k) with ordinality as e(v, j);
  if coalesce(cardinality(p_paquet), 0) = 0 or cardinality(v_cartes) <> 28 * cardinality(p_paquet) then
    raise exception 'carte inconnue dans le paquet';
  end if;
  select coalesce(array_agg(c.effet order by t.o), '{}') into v_effets
  from unnest(p_paquet) with ordinality as t(objet, o)
  join internal.main_cartes c on c.objet = t.objet;
  v_c.cartes := v_cartes;
  v_c.pioche := '{}';
  v_c.main := '{}';
  v_c.defausse := '{}';
  v_c.vie := 230;
  v_c.vie_max := 230;
  v_c.elan := 0;
  v_c.elan_p := 0;
  v_c.gel_p := 0;
  v_c.saign := 0;
  v_c.bas_uses := 0;
  v_c.pan := -1;
  v_c.bonus := array_fill(0, array[12]);
  v_c.coup_bonus := 0;
  v_c.fusee_faite := false;
  v_c.limite := 5;
  v_c.machine := p_machine;
  v_c.moins := 0;
  v_c.moins_p := 0;
  v_c.perte := 0;
  v_c.defausses := 0;
  v_c.comp := -1;
  v_c.comp_n := 0;
  v_c.effets := v_effets;
  v_c.num := 0;
  v_c.front := 0;
  v_c.issue := 0;
  return v_c;
end $$;

-- Le côté public d'un camp : sans les fiches, l'ordre de la pioche, la main, la défausse, qui joue, ni l'effet des places.
create or replace function internal.main_camp_public(p_c internal.main_camp) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select (to_jsonb(p_c) - 'cartes' - 'pioche' - 'main' - 'defausse' - 'machine' - 'effets')
    || jsonb_build_object('pioche', coalesce(cardinality(p_c.pioche), 0))
$$;

/* ---------- La manche ---------- */

-- Le début d'une manche (p_num : son numéro) : le front (la graine modulo 7, sans tirage), une défausse permise, puis, sauf
-- à la première, la pioche (3, jusqu'à 8 en main) et ce qui passe d'une manche à l'autre ; enfin la petite troupe (3 places
-- au plus) ou la mobilisation (une place de plus).
create or replace function internal.main_debut_de_manche(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_r record;
  v_front integer := (p_g % 7)::integer;
begin
  o_c0 := internal.main_camp_v2(p_c0, p_num);
  o_c1 := internal.main_camp_v2(p_c1, p_num);
  o_g := p_g;
  o_c0.defausses := 1;
  o_c1.defausses := 1;
  o_c0.num := p_num;
  o_c1.num := p_num;
  o_c0.front := v_front;
  o_c1.front := v_front;
  if p_num > 1 then
    v_r := internal.main_piocher(o_c0, least(3, 8 - coalesce(cardinality(o_c0.main), 0)), o_g);
    o_c0 := v_r.o_c;
    o_g := v_r.o_g;
    o_c0.limite := greatest(3, 5 - o_c0.gel_p);
    o_c0.elan := o_c0.elan_p;
    o_c0.elan_p := 0;
    o_c0.gel_p := 0;
    o_c0.moins := o_c0.moins_p;
    o_c0.moins_p := 0;
    v_r := internal.main_piocher(o_c1, least(3, 8 - coalesce(cardinality(o_c1.main), 0)), o_g);
    o_c1 := v_r.o_c;
    o_g := v_r.o_g;
    o_c1.limite := greatest(3, 5 - o_c1.gel_p);
    o_c1.elan := o_c1.elan_p;
    o_c1.elan_p := 0;
    o_c1.gel_p := 0;
    o_c1.moins := o_c1.moins_p;
    o_c1.moins_p := 0;
  end if;
  if v_front = 5 then
    o_c0.limite := least(o_c0.limite, 3);
    o_c1.limite := least(o_c1.limite, 3);
  elsif v_front = 6 then
    o_c0.limite := o_c0.limite + 1;
    o_c1.limite := o_c1.limite + 1;
  end if;
end $$;

/* ---------- Le score ---------- */

-- La force de chaque carte de la main (10 pour toutes depuis la version 2), puis, en dernier, la force d'avance du camp.
create or replace function internal.main_forces(p_c internal.main_camp, p_a internal.main_camp) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_fill(10, array[coalesce(cardinality(p_c.main), 0)]), '{}'::integer[]) || p_c.elan
$$;

-- Le score d'une pose (les places des cartes posées), sa combinaison (0 rien, 1 assaut groupé de 2, 2 de 3, 3 alliance,
-- 4 armée complète, 5 bombe H), puis le multiplicateur de chaque carte posée, en centièmes (100 pour un piège), dans
-- l'ordre de la pose. Le score : la force (10 par carte, la force d'avance, le familier de la forêt pour un assaut groupé,
-- 25 par légendaire, de saison ou divine), fois le multiplicateur de la combinaison, fois celui du camp (familier des
-- légendes derrière, puis fois 1,5 dos au mur), divisé par 10 000 ; puis fois chaque multiplicateur des cartes, divisé par
-- 100 à chaque fois. Tout s'arrondit vers le bas. Une pose vide vaut 0.
create or replace function internal.main_score(p_c internal.main_camp, p_a internal.main_camp, p_places integer[]) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_n integer := coalesce(cardinality(p_places), 0);
  v_par integer[] := array[0, 0, 0, 0, 0];
  v_fc integer[] := array_fill(0, array[16]);
  v_fs integer[] := array_fill(0, array[16]);
  v_pc integer[] := array_fill(0, array[16]);
  v_m integer[] := array[100, 200, 300, 150, 400, 500];
  v_tous integer[] := array[115, 125, 150, 175, 200, 215, 225, 250];
  v_cond integer[] := array[125, 150, 200, 250, 300, 325, 350, 400];
  v_fois_cartes integer[] := '{}';
  v_p integer;
  v_o integer;
  v_slot integer;
  v_fam integer;
  v_rar integer;
  v_e integer;
  v_t boolean;
  v_f integer;
  v_dist integer := 0;
  v_maxc integer := 0;
  v_v integer;
  v_lab integer := 0;
  v_mult integer;
  v_sum integer;
  v_fois integer;
  v_cartes integer := 100;
begin
  if v_n = 0 then return array[0, 0]; end if;
  foreach v_p in array p_places loop
    v_o := v_p * 28;
    v_slot := v_x[v_o + 2];
    v_fam := v_x[v_o + 4];
    v_par[v_slot + 1] := v_par[v_slot + 1] + 1;
    if v_fam >= 0 then
      v_fc[v_fam + 1] := v_fc[v_fam + 1] + 1;
      v_fs[v_fam + 1] := v_fs[v_fam + 1] | (1 << v_slot);
      v_pc[v_fam + 1] := v_x[v_o + 5];
    end if;
  end loop;
  foreach v_v in array v_par loop
    if v_v > 0 then
      v_dist := v_dist + 1;
      if v_v > v_maxc then v_maxc := v_v; end if;
    end if;
  end loop;
  -- l'assaut général : les assauts groupés comptent une fois de plus
  if p_c.front = 3 then
    v_m[2] := 300;
    v_m[3] := 400;
  end if;
  v_mult := v_m[1];
  if v_maxc >= 3 and v_m[3] >= v_mult then
    v_lab := 2;
    v_mult := v_m[3];
  elsif v_maxc = 2 and v_m[2] >= v_mult then
    v_lab := 1;
    v_mult := v_m[2];
  end if;
  for v_f in 1 .. 16 loop
    continue when v_fc[v_f] = 0;
    if v_fc[v_f] >= 2 and v_fc[v_f] >= v_pc[v_f] and v_m[4] >= v_mult then
      v_lab := 3;
      v_mult := v_m[4];
    end if;
    if v_fs[v_f] = 31 and v_m[6] >= v_mult then
      v_lab := 5;
      v_mult := v_m[6];
    end if;
  end loop;
  if v_dist = 5 and v_m[5] > v_mult then
    v_lab := 4;
    v_mult := v_m[5];
  end if;
  v_sum := p_c.elan + 10 * v_n + case when v_maxc >= 2 and p_c.comp = 1 then p_c.comp_n else 0 end;
  -- l'effet de chaque carte, dans l'ordre de la pose
  foreach v_p in array p_places loop
    v_o := v_p * 28;
    v_slot := v_x[v_o + 2];
    v_rar := v_x[v_o + 3];
    v_e := coalesce(p_c.effets[v_p + 1], 99);
    if v_e < 0 then
      v_fois_cartes := v_fois_cartes || 100;
      continue;
    end if;
    v_t := case v_e
      when 0 then v_lab in (1, 2)
      when 1 then p_c.vie < p_a.vie
      when 2 then p_c.vie > p_a.vie
      when 3 then v_par[v_slot + 1] >= 2
      when 4 then v_par[v_slot + 1] = 1
      when 5 then v_n <= 3
      when 6 then v_n >= 5
      when 7 then v_n = 4
      when 8 then coalesce(p_c.issue, 0) > 0
      when 9 then coalesce(p_c.issue, 0) < 0
      when 10 then coalesce(p_c.num, 0) >= 6
      when 11 then coalesce(p_c.num, 0) <= 3
      when 12 then coalesce(p_c.num, 0) % 2 = 1
      when 13 then coalesce(p_c.num, 0) % 2 = 0
      else false end;
    v_f := case when v_t then v_cond[v_rar + 1] else v_tous[v_rar + 1] end;
    v_fois_cartes := v_fois_cartes || v_f;
    v_cartes := v_cartes * v_f / 100;
    v_sum := v_sum + (array[0, 0, 0, 0, 0, 25, 25, 25])[v_rar + 1];
  end loop;
  v_fois := case when p_c.comp = 3 and p_c.vie < p_a.vie then p_c.comp_n else 100 end;
  if p_c.vie <= 60 and p_c.vie < p_a.vie then v_fois := v_fois * 150 / 100; end if;
  return array[((greatest(0, v_sum)::bigint * v_mult * v_fois / 10000) * v_cartes / 100)::integer, v_lab] || v_fois_cartes;
end $$;

/* ---------- La machine ---------- */

-- La meilleure pose (son masque sur la main), hors des cartes de p_interdit : la plus grosse valeur (le score, plus 60
-- centièmes du score par piège posé), puis le moins de places, puis le plus petit masque. Rend 0 si aucune n'est permise.
create or replace function internal.main_meilleure_pose(p_c internal.main_camp, p_a internal.main_camp, p_interdit integer) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_places integer[];
  v_cnt integer;
  v_vif integer;
  v_pieges integer;
  v_sc bigint;
  v_v bigint;
  v_best bigint := -1;
  v_best_mask integer := 0;
  v_best_cnt integer := 99;
  v_m integer;
  i integer;
begin
  if v_n = 0 then return 0; end if;
  if v_n > 10 then raise exception 'main trop grande'; end if;
  for v_m in 1 .. (1 << v_n) - 1 loop
    continue when (v_m & p_interdit) <> 0;
    v_places := '{}';
    v_cnt := 0;
    v_vif := 0;
    v_pieges := 0;
    for i in 1 .. v_n loop
      continue when (v_m & (1 << (i - 1))) = 0;
      v_places := v_places || v_main[i];
      v_cnt := v_cnt + 1 + v_x[v_main[i] * 28 + 18];
      if v_x[v_main[i] * 28 + 17] > 0 then v_vif := 1; end if;
      if coalesce(p_c.effets[v_main[i] + 1], 0) < 0 then v_pieges := v_pieges + 1; end if;
    end loop;
    continue when v_cnt > p_c.limite + v_vif;
    v_sc := (internal.main_score(p_c, p_a, v_places))[1];
    v_v := v_sc + v_sc * v_pieges * 60 / 100;
    if v_v > v_best or (v_v = v_best and v_cnt < v_best_cnt) then
      v_best := v_v;
      v_best_mask := v_m;
      v_best_cnt := v_cnt;
    end if;
  end loop;
  return v_best_mask;
end $$;

/* ---------- La résolution ---------- */

-- La manche p_num jouée : les deux poses (masques sur la main de chaque camp), tout le calcul, et le rapport de ce qui
-- s'est passé (mêmes clés que le Rapport du moteur). L'ordre : les scores, la farce des Drôles, les pièges (ceux du camp 0,
-- puis ceux du camp 1 : chacun vole, dans la pose d'en face, le plus gros multiplicateur pas encore volé, le premier à
-- égalité), la mêlée ou le gagnant, son coup (et le pillage), la mêlée, l'usure, la force d'avance du familier du ciel, le
-- territoire, les alliances, la défausse.
create or replace function internal.main_resoudre(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_masks integer[], p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint, out o_rapport jsonb)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp[] := array[internal.main_camp_v2(p_c0, p_num), internal.main_camp_v2(p_c1, p_num)];
  v_k internal.main_camp;
  v_garde integer[];
  v_pose integer[];
  v_pose0 integer[] := '{}';
  v_pose1 integer[] := '{}';
  v_sl0 integer[];
  v_sl1 integer[];
  v_fo integer[];
  v_s bigint[];
  v_farces boolean[] := array[false, false];
  v_pris integer[];
  v_pieges jsonb := '[]';
  v_hi bigint;
  v_melee boolean;
  v_w integer;
  v_l integer;
  v_lab integer;
  v_bf integer;
  v_best integer;
  v_front integer;
  v_diff bigint := 0;
  v_coup integer;
  v_degats integer := 0;
  v_d integer[] := array[0, 0];
  v_mv jsonb := '[]';
  v_n integer;
  v_usure integer[] := array[0, 0];
  v_vie_avant integer[] := array[p_c0.vie, p_c1.vie];
  v_new integer;
  v_alliances jsonb := '[]';
  v_fini jsonb := 'null';
  v_table integer[] := array[10, 20, 30, 30, 40, 50];
  i integer;
  j integer;
  k integer;
begin
  o_g := p_g;
  v_front := v_c[1].front;
  -- les poses : les cartes du masque quittent la main, dans l'ordre de la main
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_garde := '{}';
    v_pose := '{}';
    for j in 1 .. coalesce(cardinality(v_k.main), 0) loop
      if (p_masks[i + 1] & (1 << (j - 1))) <> 0 then v_pose := v_pose || v_k.main[j]; else v_garde := v_garde || v_k.main[j]; end if;
    end loop;
    v_k.main := v_garde;
    v_c[i + 1] := v_k;
    if i = 0 then v_pose0 := v_pose; else v_pose1 := v_pose; end if;
  end loop;
  v_sl0 := internal.main_score(v_c[1], v_c[2], v_pose0);
  v_sl1 := internal.main_score(v_c[2], v_c[1], v_pose1);
  v_s := array[v_sl0[1]::bigint, v_sl1[1]::bigint];
  -- la farce des Drôles : 1 chance sur n de doubler le score
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    if v_k.comp = 4 and cardinality(v_pose) > 0 then
      o_g := (o_g * 48271) % 2147483647;
      if o_g * v_k.comp_n < 2147483647 then
        v_s[i + 1] := v_s[i + 1] * 2;
        v_farces[i + 1] := true;
      end if;
    end if;
  end loop;
  -- les pièges
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    v_fo := case when i = 0 then v_sl1[3:] else v_sl0[3:] end;
    v_pris := '{}';
    for k in 1 .. coalesce(cardinality(v_pose), 0) loop
      continue when coalesce(v_k.effets[v_pose[k] + 1], 0) >= 0;
      v_best := -1;
      v_bf := 100;
      for j in 1 .. coalesce(cardinality(v_fo), 0) loop
        if not (j = any (v_pris)) and v_fo[j] > v_bf then
          v_bf := v_fo[j];
          v_best := j;
        end if;
      end loop;
      continue when v_best < 0;
      v_pris := v_pris || v_best;
      v_s[2 - i] := v_s[2 - i] * 100 / v_bf;
      v_s[i + 1] := v_s[i + 1] * v_bf / 100;
      v_pieges := v_pieges || jsonb_build_array(jsonb_build_object('camp', i, 'k', k - 1, 'carte', v_best - 1, 'fois', v_bf));
    end loop;
  end loop;
  -- la mêlée, ou le gagnant et son coup
  v_hi := greatest(v_s[1], v_s[2]);
  v_melee := v_hi > 0 and abs(v_s[1] - v_s[2]) * 10 <= v_hi;
  v_w := case when v_melee then -1 when v_s[1] > v_s[2] then 0 when v_s[2] > v_s[1] then 1 else -1 end;
  if v_w >= 0 then
    v_l := 1 - v_w;
    v_diff := v_s[v_w + 1] - v_s[v_l + 1];
    v_lab := case when v_w = 0 then v_sl0[2] else v_sl1[2] end;
    v_coup := least(70, v_table[v_lab + 1] + (25 * v_diff / v_s[v_w + 1])::integer);
    v_degats := v_coup * case when v_front = 1 then 2 else 1 end;
    if v_front = 2 then
      v_pose := case when v_w = 0 then v_pose0 else v_pose1 end;
      v_k := v_c[v_w + 1];
      for k in 1 .. coalesce(cardinality(v_pose), 0) loop
        if v_k.cartes[v_pose[k] * 28 + 2] = 0 then v_degats := v_degats + 8; end if;
      end loop;
    end if;
    if v_degats <> 0 then
      v_d[v_l + 1] := v_d[v_l + 1] - v_degats;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_l, 'n', -v_degats, 'cause', 'coup'));
    end if;
    if v_front = 4 then
      v_n := v_degats / 2;
      if v_n <> 0 then
        v_d[v_w + 1] := v_d[v_w + 1] + v_n;
        v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', v_n, 'cause', 'pillage'));
      end if;
    end if;
  end if;
  if v_melee then
    for i in 0 .. 1 loop
      v_n := v_table[(case when i = 0 then v_sl1[2] else v_sl0[2] end) + 1] / 2;
      v_d[i + 1] := v_d[i + 1] - v_n;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -v_n, 'cause', 'melee'));
    end loop;
  end if;
  -- l'usure, et la force d'avance du familier du ciel après une manche gagnée
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    if p_num >= 12 then
      v_usure[i + 1] := 8 * (p_num - 11);
      v_d[i + 1] := v_d[i + 1] - v_usure[i + 1];
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -v_usure[i + 1], 'cause', 'usure'));
    end if;
    v_k.elan_p := case when v_w = i and v_k.comp = 2 then v_k.comp_n else 0 end;
    v_c[i + 1] := v_k;
  end loop;
  -- le territoire, les alliances nouvelles, la défausse, l'issue
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    v_k.vie := least(v_k.vie_max, v_k.vie + v_d[i + 1]);
    v_new := internal.main_alliance(v_k, v_pose);
    if v_new >= 0 and v_new <> v_k.pan then
      v_k.pan := v_new;
      v_alliances := v_alliances || jsonb_build_array(jsonb_build_object('camp', i, 'fam', v_new));
    end if;
    v_k.defausse := v_k.defausse || v_pose;
    v_k.perte := greatest(0, v_vie_avant[i + 1] - v_k.vie);
    v_k.issue := case when v_w = i then 1 when v_w = 1 - i then -1 else 0 end;
    v_c[i + 1] := v_k;
  end loop;
  o_c0 := v_c[1];
  o_c1 := v_c[2];
  if o_c0.vie <= 0 or o_c1.vie <= 0 or p_num = 100 then
    v_fini := jsonb_build_object('gagnant', case when o_c0.vie > o_c1.vie then 0 when o_c1.vie > o_c0.vie then 1 else -1 end, 'manches', p_num);
  end if;
  o_rapport := jsonb_build_object(
    'num', p_num, 'front', v_front, 'poses', jsonb_build_array(to_jsonb(v_pose0), to_jsonb(v_pose1)), 'scores', to_jsonb(v_s),
    'combinaisons', jsonb_build_array(v_sl0[2], v_sl1[2]), 'gagnant', v_w, 'melee', v_melee, 'diff', v_diff, 'defense', 0,
    'perce', 0, 'degats', v_degats, 'mirv', false, 'mouvements', v_mv, 'vieAvant', to_jsonb(v_vie_avant),
    'vieApres', jsonb_build_array(o_c0.vie, o_c1.vie), 'alliances', v_alliances, 'usure', to_jsonb(v_usure),
    'farces', to_jsonb(v_farces), 'chances', jsonb_build_array('[]'::jsonb, '[]'::jsonb), 'pieges', v_pieges, 'fini', v_fini);
end $$;

/* ---------- La bourse égale des salles misées ---------- */

-- Les points d'une carte selon sa rareté (base, commune, peu commune, épique, mystique, légendaire, de saison, divine),
-- POINTS_DE_BOURSE de contrat-main-salles.ts : une légendaire, de saison ou divine coûte bien plus depuis la version 2.
-- La bourse reste à 28 points, ce que vaut le nouveau paquet de départ (4 de base, 4 communes, 12 peu communes).
create or replace function internal.main_bourse_points() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[0, 1, 2, 4, 6, 12, 13, 14] $$;

/* ---------- Les boss du jour ---------- */

-- Le territoire en plus des boss, réglé de nouveau (scripts/essai-main-boss.ts) avec les nouvelles règles et le nouveau
-- paquet de départ, pour qu'un joueur de bon sens avec ce paquet gagne toujours à peu près la même part de duels contre eux :
-- certains partent avec moins de territoire qu'un membre (un chiffre négatif). Bloc écrit par scripts/fabriquer-sql-main-boss.ts.
alter table internal.main_boss drop constraint if exists main_boss_territoire_check;
alter table internal.main_boss add constraint main_boss_territoire_check check (territoire between -200 and 500);
-- <main-boss> : écrit par scripts/fabriquer-sql-main-boss.ts ; ne pas modifier à la main.
insert into internal.main_boss (boss, rang, titre, theme, paquet, familier, territoire, niveau) values
  ('loup', 0, 'Le Loup gris', 'sauvage', array[
     'epee-courte', 'hache', 'coutelas', 'dague', 'gourdin', 'bois-cerf', 'chapeau-berger', 'bonnet-pompon',
     'cache-oreilles', 'veste-peau', 'manteau-fourrure', 'gilet-berger', 'gambison', 'bottes-fourrees', 'bottes-neige', 'chaussettes-trouees',
     'mocassins', 'braies-loup', 'pagne-fourrure', 'kilt-carreaux', 'braies-rapiecees']::text[],
   'loup-gris', -65, 'econome'),
  ('axolotl', 1, 'L''Axolotl du lagon', 'mer', array[
     'canne-peche', 'trident', 'fronde', 'lance', 'sceptre-bois-flotte', 'chapeau-pluie', 'chapeau-pecheur', 'bocal-poisson',
     'tricorne', 'vareuse-pecheur', 'pelerine-pluie', 'maillot-marin', 'gilet-sauvetage', 'bottes-pluie', 'bottes-pecheur', 'espadrilles',
     'bottes-lacees', 'pantalon-marin', 'braies-bleues', 'braies-retroussees', 'jupe-paille']::text[],
   'loutre-de-riviere', 5, 'econome'),
  ('automate', 2, 'L''Automate de bronze', 'bronze', array[
     'bouclier-bronze', 'epee-bronze', 'rondache-bronze', 'masse', 'casque-visiere', 'casque-crete', 'casque-cuir', 'casque-apparat',
     'cuirasse-bronze', 'plastron-cuir', 'gilet-cuir-cloute', 'cotte-mailles', 'bottes-bronze', 'bottes-eperons', 'bottes-ressorts', 'bottes-fer',
     'jambieres-bronze', 'cuissards', 'tonneau', 'braies-cuir']::text[],
   'automate-a-vapeur', 30, 'econome'),
  ('magma', 3, 'Le Gaulois de magma', 'forge', array[
     'torche', 'marteau-forgeron', 'marteau-guerre', 'epee-flamboyante', 'lanterne', 'lunettes-forgeron', 'candelabre-or', 'barrette-mineur',
     'cone', 'tablier-forgeron', 'armure-dragon', 'gilet-cuir-cloute', 'plastron-cuir', 'bottes-fer', 'bottes-ecarlates', 'bottes-soleil',
     'bottes-eperons', 'bleu-travail', 'braies-flammes', 'cuissards', 'braies-rouges']::text[],
   'salamandre-de-feu', 85, 'econome'),
  ('sanglier', 4, 'Le Sanglier têtu', 'cuisine', array[
     'saucisson', 'jambon', 'poele', 'rouleau-patisserie', 'louche', 'baton-marche', 'marmite', 'calot-boulanger',
     'passoire', 'barrette-mineur', 'tablier-boulanger', 'gilet-berger', 'pull-tricote', 'gilet-laine', 'bottes-cavalier', 'sabots-bois',
     'chaussons-laine', 'bottes', 'braies-cuir', 'jupe-laine', 'braies-bleues', 'pantalon-toile']::text[],
   'sanglier-des-chenaies', 125, 'econome'),
  ('squelette', 5, 'Le Squelette bonhomme', 'fete', array[
     'sucre-orge', 'balai', 'epee-bois', 'lanterne', 'citrouille', 'chapeau-fete', 'couronne-papier', 'dragon-fete',
     'armure-os', 'tunique-fete', 'deguisement-ours', 'costume-poulet', 'chaussettes-trouees', 'sabots-bois', 'souliers-boucle', 'pantoufles-lapin',
     'braies-fete', 'calecon-pois', 'braies-rapiecees', 'pantalon-bouffant']::text[],
   'feu-follet', -45, 'econome'),
  ('lezard', 6, 'Le Lézard des marais', 'mer', array[
     'fronde', 'lance', 'javelot', 'canne-peche', 'epee-courte', 'bandeau', 'chapeau-pluie', 'chapeau-pecheur',
     'casque-cuir', 'cuirasse-ecailles', 'vareuse-pecheur', 'pelerine-pluie', 'gilet-sauvetage', 'bottes-ecailles', 'bottes-pluie', 'bottes-pecheur',
     'sandales', 'jambieres-ecailles', 'pantalon-marin', 'braies-vertes', 'pagne-lin']::text[],
   'tortue-des-mares', 0, 'econome'),
  ('givre', 7, 'Le Gaulois de givre', 'neige', array[
     'epee-longue', 'hache-double', 'lance', 'fleau-armes', 'harpe-or', 'cache-oreilles', 'toque-fourrure', 'chapka',
     'couronne-givre', 'manteau-fourrure', 'manteau-hermine', 'gambison', 'plastron-cuir', 'bottes-fourrees', 'bottes-neige', 'patins-glace',
     'raquettes-neige', 'pagne-fourrure', 'cuissards', 'kilt-carreaux', 'braies-lacees']::text[],
   'hermine-blanche', 90, 'econome'),
  ('corbeau', 8, 'Le Corbeau moqueur', 'plumes', array[
     'plume-or', 'arc', 'arbalete', 'fronde', 'casque-plumet', 'toque-paon', 'nid-oiseau', 'capuche',
     'manteau-plumes', 'cape-capuche', 'cape-voyage', 'chemise', 'bottes-plumes', 'guetres', 'bottes-lacees', 'mocassins',
     'jupe-plumes', 'braies-courtes', 'braies-grises', 'braies']::text[],
   'corbeau-freux', -25, 'econome'),
  ('ovni', 9, 'Le Visiteur des étoiles', 'fusee', array[
     'lance-patates', 'telecommande-de-tir', 'parapluie', 'rateau', 'soucoupe-curieuse', 'ogive', 'abat-jour', 'entonnoir',
     'nuage-orage', 'tunique-etoilee', 'cape-etoilee', 'blouse-peintre', 'chemise-jabot', 'bottes-ressorts', 'espadrilles', 'guetres',
     'chaussures-marche', 'calecon-pois', 'pantalon-bouffant', 'braies-bicolores', 'braies-losanges']::text[],
   'hibou-de-cristal', 65, 'econome'),
  ('dragon', 10, 'Le Dragon rouge', 'or', array[
     'epee-or', 'torche', 'epee-flamboyante', 'hache-double', 'casque-or', 'heaume', 'casque', 'dragon-fete',
     'armure-dragon', 'cotte-mailles', 'plastron-fer', 'tunique-brodee', 'bottes-ecarlates', 'bottes-eperons', 'bottes-ecailles', 'bottes-cavalier',
     'braies-flammes', 'braies-rouges', 'cuissards', 'jambieres-fer']::text[],
   'phenix', 55, 'econome')
on conflict (boss) do update set rang = excluded.rang, titre = excluded.titre, theme = excluded.theme, paquet = excluded.paquet,
  familier = excluded.familier, territoire = excluded.territoire, niveau = excluded.niveau;
-- </main-boss>

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.main_hache(text)', 'internal.main_effet(text, integer)', 'internal.main_camp_v2(internal.main_camp, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : règles version ' || internal.main_version() || ', '
  || (select count(*) from internal.main_cartes c where c.effet = -1) || ' pièges sur ' || (select count(*) from internal.main_cartes) || ' cartes, '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
