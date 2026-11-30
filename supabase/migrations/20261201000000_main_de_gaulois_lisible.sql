-- La main de Gaulois, règles lisibles (version 4, 30 novembre 2026, maquette validée par le pilote : « Oui, construis »).
-- Moins de règles, et chacune se voit :
--   - plus de front qui change une règle à chaque manche (toutes les manches sont calmes) ;
--   - plus de mêlée : le plus gros score gagne, même de peu ;
--   - le dos au mur ne reste qu'à la doctrine du dernier carré ;
--   - la condition d'une carte vient de son emplacement, plus de son nom : l'arme si tu es devant, la tête dans une pose de
--     5 cartes, le haut si tu es derrière, les pieds après une manche gagnée, le bas dès la manche 6 ;
--   - deux genres de bonus par emplacement (arme : capitale, pari ; tête : chaîne, écho ; haut : bouclier, revanche ;
--     pieds : port, montée ; bas : ravitaillement, usine), le second pour une légendaire, de saison ou divine ;
--   - six pièges (corsaire, leurre, miroir, trahison, champ de mines, silo) ; le leurre désamorce aussi le silo.
-- Le moteur TypeScript (supabase/functions/code-discord/duel/main/) en est le jumeau, au bit près (tests/unit/main-parite.test.ts).
-- Une partie en cours passe aux nouvelles règles dès sa manche en cours. N'efface rien.

do $$
begin
  if to_regprocedure('internal.main_sorte(text, integer)') is null or to_regprocedure('internal.main_genre(text, integer, integer)') is null
    or to_regprocedure('internal.main_camp_v3(internal.main_camp, integer)') is null or to_regclass('internal.main_decks') is null then
    raise exception 'La version 3 de la main de Gaulois (20261130003000_main_de_gaulois_v3) n''est pas installée : rien n''a changé.';
  end if;
end $$;

create or replace function internal.main_version() returns integer
language sql immutable set search_path = public, pg_temp as $$
  select 4
$$;

/* ---------- La carte : son effet, sa sorte de piège, son genre de bonus ---------- */

-- L'effet d'une carte : piège (de la base au mystique, à peu près une sur trois, par le hachage de son nom suivi de « p »),
-- sinon la condition de son emplacement (rang dans CONDITIONS du moteur) : 2 devant (arme), 6 pose de 5 (tête), 1 derrière
-- (haut), 8 après une manche gagnée (pieds), 10 dès la manche 6 (bas).
create or replace function internal.main_effet(p_objet text, p_rar integer, p_slot integer) returns integer
language sql immutable strict set search_path = public, pg_temp as $$
  select case when p_rar <= 4 and internal.main_hache(p_objet || 'p') % 100 < 33 then -1 else (array[2, 6, 1, 8, 10])[p_slot + 1] end
$$;

-- La sorte d'un piège, parmi celles de sa rareté (0 corsaire, 2 leurre, 3 miroir, 4 champ de mines, 9 trahison, 10 silo),
-- par le hachage de son nom suivi de « s ».
create or replace function internal.main_sorte(p_objet text, p_rar integer) returns integer
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare
  v_pool integer[] := case p_rar
    when 0 then array[0, 2]
    when 1 then array[0, 2, 3]
    when 2 then array[0, 3, 4]
    when 3 then array[3, 9, 4, 10]
    else array[9, 10, 4] end;
begin
  return v_pool[(internal.main_hache(p_objet || 's') % cardinality(v_pool))::integer + 1];
end $$;

-- Le genre du bonus d'une carte qui n'est pas un piège : deux par emplacement (arme : 7 capitale, 10 pari ; tête : 1 chaîne,
-- 2 écho ; haut : 9 bouclier, 11 revanche ; pieds : 4 port, 3 montée ; bas : 8 ravitaillement, 6 usine). Une légendaire, de
-- saison ou divine prend le second ; une autre, une fois sur deux (hachage suivi de « g », modulo 100, de 50 à 99), l'un des
-- deux par le hachage suivi de « h », sinon 0, le bonus classique. Une chaîne sans famille devient un écho.
create or replace function internal.main_genre(p_objet text, p_rar integer, p_fam integer, p_slot integer) returns integer
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare
  v_deux integer[] := (array[array[7, 10], array[1, 2], array[9, 11], array[4, 3], array[8, 6]])[p_slot + 1:p_slot + 1];
  v_g integer := 0;
begin
  if p_rar >= 5 then
    v_g := v_deux[1][2];
  elsif internal.main_hache(p_objet || 'g') % 100 >= 50 then
    v_g := v_deux[1][(internal.main_hache(p_objet || 'h') % 2)::integer + 1];
  end if;
  if v_g = 1 and p_fam < 0 then v_g := 2; end if;
  return v_g;
end $$;

create or replace view internal.main_cartes as
select c.objet, c.rang,
  array_position(array['arme', 'tete', 'haut', 'pieds', 'bas']::text[], c.emplacement) - 1 as slot,
  array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar,
  coalesce(f.rang, -1) as fam,
  coalesce(f.pieces, 0) as pieces,
  array_fill(0, array[23]) as k,
  e.effet,
  case when e.effet = -1 then internal.main_sorte(c.objet, e.rar) else -1 end as sorte,
  case when e.effet = -1 then 0 else internal.main_genre(c.objet, e.rar, coalesce(f.rang, -1), e.slot) end as genre,
  case when e.effet = -1 then 0 else 1 + (internal.main_hache(c.objet || 'f') % 6)::integer end as front_g
from internal.duel_cartes c
left join internal.main_familles f on f.famille = c.panoplie
cross join lateral (
  select r.rar, r.slot, internal.main_effet(c.objet, r.rar, r.slot) as effet
  from (select array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar,
    array_position(array['arme', 'tete', 'haut', 'pieds', 'bas']::text[], c.emplacement) - 1 as slot) r
) e;

/* ---------- Le camp, la manche, le score, la résolution ---------- */

create or replace function internal.main_camp_v3(p_c internal.main_camp, p_num integer) returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := internal.main_camp_v2(p_c, p_num);
begin
  if v_c.sortes is null then
    select coalesce(array_agg(coalesce(c.sorte, -1) order by g.p), '{}'), coalesce(array_agg(coalesce(c.genre, 0) order by g.p), '{}'),
      coalesce(array_agg(coalesce(c.front_g, 0) order by g.p), '{}'), coalesce(array_agg(v_c.cartes[g.p * 28 + 3] order by g.p), '{}'),
      coalesce(array_agg(0 order by g.p), '{}')
    into v_c.sortes, v_c.genres, v_c.fronts_g, v_c.rars_e, v_c.posees
    from generate_series(0, coalesce(cardinality(v_c.cartes), 0) / 28 - 1) as g(p)
    left join internal.main_cartes c on c.rang = v_c.cartes[g.p * 28 + 1];
    v_c.doctrine := 0;
    v_c.chef := 0;
    v_c.chef_fait := false;
    v_c.chef_manche := false;
    v_c.armes := '{}';
    v_c.serie_p := 0;
    v_c.souffle := 0;
    v_c.automate := 0;
    v_c.otages := '{}';
    v_c.reserve := '{}';
    v_c.reserve_faite := false;
    v_c.pioche_moins := 0;
    v_c.sans_defausse := false;
  end if;
  -- La main lisible : l'effet, la sorte et le genre de chaque place se relisent toujours dans les cartes d'aujourd'hui ; une
  -- partie commencée avant passe aux nouvelles règles dès sa manche en cours.
  select coalesce(array_agg(coalesce(c.effet, v_c.effets[g.p + 1]) order by g.p), '{}'),
    coalesce(array_agg(coalesce(c.sorte, v_c.sortes[g.p + 1]) order by g.p), '{}'),
    coalesce(array_agg(coalesce(c.genre, v_c.genres[g.p + 1]) order by g.p), '{}')
  into v_c.effets, v_c.sortes, v_c.genres
  from generate_series(0, coalesce(cardinality(v_c.cartes), 0) / 28 - 1) as g(p)
  left join internal.main_cartes c on c.rang = v_c.cartes[g.p * 28 + 1];
  return v_c;
end $$;

create or replace function internal.main_debut_de_manche(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp[] := array[internal.main_camp_v3(p_c0, p_num), internal.main_camp_v3(p_c1, p_num)];
  v_r record;
  -- La main lisible : plus de front qui change une règle à chaque manche ; toutes les manches sont calmes.
  v_front integer := 0;
  i integer;
begin
  o_g := p_g;
  for i in 1 .. 2 loop
    v_c[i].defausses := case when v_c[i].sans_defausse then 0 else 1 end;
    v_c[i].sans_defausse := false;
    v_c[i].num := p_num;
    v_c[i].souffle := 0;
    v_c[i].chef_manche := false;
    v_c[i].front := v_front;
  end loop;
  if p_num > 1 then
    for i in 1 .. 2 loop
      v_r := internal.main_piocher(v_c[i], greatest(0, least(3, 8 - coalesce(cardinality(v_c[i].main), 0)) - v_c[i].pioche_moins), o_g);
      v_c[i] := v_r.o_c;
      o_g := v_r.o_g;
      v_c[i].pioche_moins := 0;
      v_c[i].limite := greatest(3, 5 - v_c[i].gel_p - coalesce(cardinality(v_c[i].armes), 0) / 3);
      v_c[i].elan := v_c[i].elan_p;
      v_c[i].elan_p := 0;
      v_c[i].gel_p := 0;
      v_c[i].moins := v_c[i].moins_p;
      v_c[i].moins_p := 0;
    end loop;
  end if;
  for i in 1 .. 2 loop
    if v_front = 5 then
      v_c[i].limite := least(v_c[i].limite, 3);
    elsif v_front = 6 then
      v_c[i].limite := v_c[i].limite + 1;
    end if;
  end loop;
  o_c0 := v_c[1];
  o_c1 := v_c[2];
end $$;

create or replace function internal.main_score(p_c internal.main_camp, p_a internal.main_camp, p_places integer[]) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_n integer := coalesce(cardinality(p_places), 0);
  v_par integer[];
  v_fc integer[] := array_fill(0, array[16]);
  v_fs integer[] := array_fill(0, array[16]);
  v_pc integer[] := array_fill(0, array[16]);
  v_m integer[] := internal.main_multiplicateurs(p_c);
  v_tous integer[] := array[115, 125, 150, 175, 200, 215, 225, 250];
  v_cond integer[] := array[125, 150, 200, 250, 300, 325, 350, 400];
  v_chaine integer[] := array[10, 15, 20, 25, 30, 40, 40, 50];
  v_montee integer[] := array[10, 10, 15, 15, 20, 25, 25, 30];
  v_fois_cartes integer[] := '{}';
  v_pieges boolean[] := '{}';
  v_p integer;
  v_o integer;
  v_slot integer;
  v_fam integer;
  v_r integer;
  v_e integer;
  v_g integer;
  v_t boolean;
  v_f integer;
  v_k integer;
  v_q integer;
  v_jokers integer;
  v_nbase integer := 0;
  v_dist integer := 0;
  v_maxc integer := 0;
  v_v integer;
  v_lab integer := 0;
  v_mult integer;
  v_fois integer;
  v_cartes bigint := 100;
  v_force integer;
  v_doctrine integer := coalesce(p_c.doctrine, 0);
  v_chef integer := case when coalesce(p_c.chef_manche, false) then coalesce(p_c.chef, 0) else 0 end;
begin
  if v_n = 0 then return array[0, 0]; end if;
  v_par := internal.main_par_emplacement(p_c, p_places);
  foreach v_p in array p_places loop
    v_o := v_p * 28;
    v_fam := v_x[v_o + 4];
    if v_x[v_o + 3] = 0 then v_nbase := v_nbase + 1; end if;
    if v_fam >= 0 then
      v_fc[v_fam + 1] := v_fc[v_fam + 1] + 1;
      v_fs[v_fam + 1] := v_fs[v_fam + 1] | (1 << v_x[v_o + 2]);
      v_pc[v_fam + 1] := v_x[v_o + 5];
    end if;
  end loop;
  foreach v_v in array v_par loop
    if v_v > 0 then
      v_dist := v_dist + 1;
      if v_v > v_maxc then v_maxc := v_v; end if;
    end if;
  end loop;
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
    -- les ports d'une autre famille complètent l'alliance ; le diplomate la fait dès 2 pièces
    v_jokers := 0;
    foreach v_p in array p_places loop
      if coalesce(p_c.effets[v_p + 1], 0) >= 0 and coalesce(p_c.genres[v_p + 1], 0) = 4 and v_x[v_p * 28 + 4] <> v_f - 1 then v_jokers := v_jokers + 1; end if;
    end loop;
    if (case when v_doctrine = 5 then v_fc[v_f] >= 2 else v_fc[v_f] >= 2 and v_fc[v_f] + v_jokers >= v_pc[v_f] end) and v_m[4] >= v_mult then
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
  -- l'effet de chaque carte, dans l'ordre de la pose
  for v_k in 1 .. v_n loop
    v_p := p_places[v_k];
    v_o := v_p * 28;
    v_slot := v_x[v_o + 2];
    v_e := coalesce(p_c.effets[v_p + 1], 99);
    if v_e < 0 then
      v_fois_cartes := v_fois_cartes || 100;
      v_pieges := v_pieges || true;
      continue;
    end if;
    v_pieges := v_pieges || false;
    v_r := coalesce(p_c.rars_e[v_p + 1], v_x[v_o + 3]);
    v_g := coalesce(p_c.genres[v_p + 1], 0);
    v_f := v_tous[v_r + 1];
    if v_g = 0 then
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
      if v_t then v_f := v_cond[v_r + 1]; end if;
    elsif v_g = 1 then
      -- la chaîne : par carte de sa famille posée avant elle
      v_q := 0;
      if v_x[v_o + 4] >= 0 then
        for v_v in 1 .. v_k - 1 loop
          if v_x[p_places[v_v] * 28 + 4] = v_x[v_o + 4] then v_q := v_q + 1; end if;
        end loop;
      end if;
      v_f := v_f + v_chaine[v_r + 1] * v_q;
    elsif v_g = 2 then
      -- l'écho : le multiplicateur de la carte posée à sa gauche, si ce n'est pas un piège
      if v_k > 1 and not v_pieges[v_k - 1] then v_f := v_fois_cartes[v_k - 1]; end if;
    elsif v_g = 3 then
      v_f := v_f + v_montee[v_r + 1] * least(6, coalesce(p_c.posees[v_p + 1], 0));
    elsif v_g = 6 then
      v_f := v_f + 25 * v_nbase;
    elsif v_g = 10 then
      v_f := v_cond[v_r + 1] + 50;
    elsif v_g = 11 then
      v_f := v_f + 50 * least(3, coalesce(p_c.serie_p, 0));
    elsif v_g = 12 then
      if p_c.front = coalesce(p_c.fronts_g[v_p + 1], 0) then v_f := 2 * v_cond[v_r + 1] - 100; end if;
    end if;
    v_fois_cartes := v_fois_cartes || v_f;
  end loop;
  -- le grand coup du chef : la carte au plus gros multiplicateur compte trois fois
  if v_chef = 2 then
    v_q := 0;
    for v_k in 1 .. v_n loop
      if not v_pieges[v_k] and (v_q = 0 or v_fois_cartes[v_k] > v_fois_cartes[v_q]) then v_q := v_k; end if;
    end loop;
    if v_q > 0 then
      v_f := v_fois_cartes[v_q];
      v_fois_cartes[v_q] := (v_f * v_f / 100) * v_f / 100;
    end if;
  end if;
  foreach v_f in array v_fois_cartes loop v_cartes := v_cartes * v_f / 100; end loop;
  -- la force : la force d'avance, 10 par carte, le familier de la forêt pour un assaut groupé, 25 par ultra rare sans piège
  v_force := p_c.elan + 10 * v_n + case when v_maxc >= 2 and p_c.comp = 1 then p_c.comp_n else 0 end;
  foreach v_p in array p_places loop
    if coalesce(p_c.effets[v_p + 1], 0) >= 0 and v_x[v_p * 28 + 3] >= 5 then v_force := v_force + 25; end if;
  end loop;
  -- le multiplicateur du camp
  v_fois := case when p_c.comp = 3 and p_c.vie < p_a.vie then p_c.comp_n else 100 end;
  -- La main lisible : le dos au mur ne reste qu'à la doctrine du dernier carré.
  if v_doctrine = 6 and p_c.vie <= 100 and p_c.vie < p_a.vie then v_fois := v_fois * 150 / 100; end if;
  if coalesce(p_c.souffle, 0) <> 0 then v_fois := v_fois * p_c.souffle / 100; end if;
  if v_chef = 5 then v_fois := v_fois * 2; end if;
  if v_chef = 10 then v_fois := v_fois * (100 + 20 * v_n) / 100; end if;
  return array[((greatest(0, v_force)::bigint * v_mult * v_fois / 10000) * v_cartes / 100)::integer, v_lab] || v_fois_cartes;
end $$;

create or replace function internal.main_resoudre(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_masks integer[], p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint, out o_rapport jsonb)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp[] := array[internal.main_camp_v3(p_c0, p_num), internal.main_camp_v3(p_c1, p_num)];
  v_garde integer[];
  v_pose integer[];
  v_p0 integer[] := '{}';
  v_p1 integer[] := '{}';
  v_po integer[];
  v_pi integer[];
  v_sl0 integer[];
  v_sl1 integer[];
  v_e0 integer[];
  v_e1 integer[];
  v_eo integer[];
  v_pr0 integer[] := '{}';
  v_pr1 integer[] := '{}';
  v_pro integer[];
  v_m0 integer[];
  v_m1 integer[];
  v_s bigint[];
  v_avant bigint[];
  v_chefs boolean[];
  v_farces boolean[] := array[false, false];
  v_protege boolean[] := array[false, false];
  v_leurre boolean[] := array[false, false];
  v_sams integer[] := array[0, 0];
  v_boucliers integer[] := array[0, 0];
  v_attaques integer;
  v_sam_o integer;
  v_bouc_o integer;
  -- les pièges qui jouent : camp, place dans la pose (-1 : renvoyé ou chef), sorte, renvoi, emplacement, chef, sorte notée
  t_camp integer[] := '{}';
  t_k integer[] := '{}';
  t_sorte integer[] := '{}';
  t_renvoi boolean[] := '{}';
  t_slot integer[] := '{}';
  t_chef boolean[] := '{}';
  t_comme integer[] := '{}';
  v_pieges jsonb := '[]';
  v_plus jsonb;
  v_retour boolean[] := array[false, false];
  v_deb integer[] := '{}';
  v_slots integer[];
  v_vise integer[];
  v_vise2 integer[];
  v_planche integer[];
  v_planche0 integer[] := '{}';
  v_planche1 integer[] := '{}';
  v_silos integer[] := '{}';
  v_reste integer[];
  v_hi bigint;
  v_melee boolean;
  v_w integer;
  v_l integer;
  v_lab integer;
  v_f integer;
  v_g2 integer;
  v_hh integer;
  v_force integer;
  v_fc integer;
  v_front integer;
  v_diff bigint := 0;
  v_coup integer;
  v_degats integer := 0;
  v_armes integer;
  v_d integer[] := array[0, 0];
  v_mv jsonb := '[]';
  v_n integer;
  v_usure integer[] := array[0, 0];
  v_vie_avant integer[];
  v_new integer;
  v_alliances jsonb := '[]';
  v_otages jsonb := '[]';
  v_fini jsonb := 'null';
  v_table integer[] := array[10, 20, 30, 30, 40, 50];
  v_ald0 integer[];
  v_ald1 integer[];
  v_ald integer[];
  v_rentres0 integer[] := '{}';
  v_rentres1 integer[] := '{}';
  v_place integer;
  v_origine integer;
  v_np integer;
  v_rang integer;
  i integer;
  o integer;
  j integer;
  k integer;
  q integer;
  v_ord integer;
begin
  o_g := p_g;
  v_front := v_c[1].front;
  v_vie_avant := array[v_c[1].vie, v_c[2].vie];
  v_chefs := array[coalesce(v_c[1].chef_manche, false), coalesce(v_c[2].chef_manche, false)];
  -- les poses : les cartes du masque quittent la main, dans l'ordre de la main
  for i in 0 .. 1 loop
    v_garde := '{}';
    v_pose := '{}';
    for j in 1 .. coalesce(cardinality(v_c[i + 1].main), 0) loop
      if (p_masks[i + 1] & (1 << (j - 1))) <> 0 then v_pose := v_pose || v_c[i + 1].main[j]; else v_garde := v_garde || v_c[i + 1].main[j]; end if;
    end loop;
    v_c[i + 1].main := v_garde;
    if i = 0 then v_p0 := v_pose; else v_p1 := v_pose; end if;
  end loop;
  v_sl0 := internal.main_score(v_c[1], v_c[2], v_p0);
  v_sl1 := internal.main_score(v_c[2], v_c[1], v_p1);
  v_s := array[v_sl0[1]::bigint, v_sl1[1]::bigint];
  -- la farce des Drôles : 1 chance sur n de doubler le score
  for i in 0 .. 1 loop
    v_pose := case when i = 0 then v_p0 else v_p1 end;
    if v_c[i + 1].comp = 4 and cardinality(v_pose) > 0 then
      o_g := (o_g * 48271) % 2147483647;
      if o_g * v_c[i + 1].comp_n < 2147483647 then
        v_s[i + 1] := v_s[i + 1] * 2;
        v_farces[i + 1] := true;
      end if;
    end if;
  end loop;
  v_avant := v_s;
  v_e0 := coalesce(v_sl0[3:], '{}');
  v_e1 := coalesce(v_sl1[3:], '{}');
  v_m0 := internal.main_multiplicateurs(v_c[1]);
  v_m1 := internal.main_multiplicateurs(v_c[2]);
  -- le grand gel : les multiplicateurs d'en face ne comptent qu'à moitié cette manche
  for i in 0 .. 1 loop
    continue when not v_chefs[i + 1] or v_c[i + 1].chef <> 8;
    o := 1 - i;
    v_eo := case when o = 0 then v_e0 else v_e1 end;
    for j in 1 .. coalesce(cardinality(v_eo), 0) loop
      continue when v_eo[j] <= 100;
      v_hh := 100 + (v_eo[j] - 100) / 2;
      v_s[o + 1] := v_s[o + 1] * v_hh / v_eo[j];
      v_eo[j] := v_hh;
    end loop;
    if o = 0 then v_e0 := v_eo; else v_e1 := v_eo; end if;
    v_pieges := v_pieges || internal.main_note(i, -1, -2, 'gel', v_s, '{"chef": true}');
  end loop;
  -- les défenses de chaque camp
  for i in 0 .. 1 loop
    v_pose := case when i = 0 then v_p0 else v_p1 end;
    v_protege[i + 1] := coalesce(v_c[i + 1].automate, 0) > 0 or (v_chefs[i + 1] and v_c[i + 1].chef in (3, 13));
    foreach v_place in array v_pose loop
      if coalesce(v_c[i + 1].effets[v_place + 1], 0) < 0 then
        if v_c[i + 1].sortes[v_place + 1] = 2 then v_leurre[i + 1] := true; end if;
        if v_c[i + 1].sortes[v_place + 1] = 6 then v_sams[i + 1] := v_sams[i + 1] + 1; end if;
      elsif v_c[i + 1].genres[v_place + 1] = 9 then
        v_boucliers[i + 1] := v_boucliers[i + 1] + 1;
      end if;
    end loop;
  end loop;
  -- les pièges qui attaquent : arrêtés par le chef, le leurre, le SAM (qui renvoie), le bouclier d'en face
  for i in 0 .. 1 loop
    o := 1 - i;
    v_pi := case when i = 0 then v_p0 else v_p1 end;
    v_sam_o := v_sams[o + 1];
    v_bouc_o := v_boucliers[o + 1];
    for k in 1 .. coalesce(cardinality(v_pi), 0) loop
      v_place := v_pi[k];
      continue when coalesce(v_c[i + 1].effets[v_place + 1], 0) >= 0 or v_c[i + 1].sortes[v_place + 1] in (2, 4, 6, 10);
      v_f := v_c[i + 1].sortes[v_place + 1];
      if v_protege[o + 1] then
        v_pieges := v_pieges || internal.main_note(i, k - 1, v_f, 'chef', v_s, null);
      elsif v_leurre[o + 1] then
        v_pieges := v_pieges || internal.main_note(i, k - 1, v_f, 'leurre', v_s, null);
      elsif v_sam_o > 0 then
        v_sam_o := v_sam_o - 1;
        v_pieges := v_pieges || internal.main_note(i, k - 1, v_f, 'sam', v_s, null);
        t_camp := t_camp || o; t_k := t_k || -1; t_sorte := t_sorte || v_f; t_renvoi := t_renvoi || true;
        t_slot := t_slot || v_c[i + 1].cartes[v_place * 28 + 2]; t_chef := t_chef || false; t_comme := t_comme || -1;
      elsif v_bouc_o > 0 then
        v_bouc_o := v_bouc_o - 1;
        v_pieges := v_pieges || internal.main_note(i, k - 1, v_f, 'bouclier', v_s, null);
      else
        t_camp := t_camp || i; t_k := t_k || (k - 1); t_sorte := t_sorte || v_f; t_renvoi := t_renvoi || false;
        t_slot := t_slot || v_c[i + 1].cartes[v_place * 28 + 2]; t_chef := t_chef || false; t_comme := t_comme || -1;
      end if;
    end loop;
    -- le rayon venu d'ailleurs : deux vols, que rien n'arrête
    if v_chefs[i + 1] and v_c[i + 1].chef = 12 then
      for q in 1 .. 2 loop
        t_camp := t_camp || i; t_k := t_k || -1; t_sorte := t_sorte || 0; t_renvoi := t_renvoi || false;
        t_slot := t_slot || -1; t_chef := t_chef || true; t_comme := t_comme || -1;
      end loop;
    end if;
  end loop;
  -- un leurre qui n'a rien à arrêter vole comme un corsaire
  for i in 0 .. 1 loop
    o := 1 - i;
    v_po := case when o = 0 then v_p0 else v_p1 end;
    v_pi := case when i = 0 then v_p0 else v_p1 end;
    v_attaques := 0;
    foreach v_place in array v_po loop
      if coalesce(v_c[o + 1].effets[v_place + 1], 0) < 0 and v_c[o + 1].sortes[v_place + 1] not in (2, 4, 6, 10) then v_attaques := v_attaques + 1; end if;
    end loop;
    continue when v_attaques > 0;
    for k in 1 .. coalesce(cardinality(v_pi), 0) loop
      v_place := v_pi[k];
      continue when coalesce(v_c[i + 1].effets[v_place + 1], 0) >= 0 or v_c[i + 1].sortes[v_place + 1] <> 2;
      if v_protege[o + 1] then
        v_pieges := v_pieges || internal.main_note(i, k - 1, 2, 'chef', v_s, null);
      else
        t_camp := t_camp || i; t_k := t_k || (k - 1); t_sorte := t_sorte || 0; t_renvoi := t_renvoi || false;
        t_slot := t_slot || v_c[i + 1].cartes[v_place * 28 + 2]; t_chef := t_chef || false; t_comme := t_comme || 2;
      end if;
    end loop;
  end loop;
  -- les pièges jouent : ceux du camp 0, puis ceux du camp 1, chacun dans l'ordre
  for v_ord in 0 .. 1 loop
    for q in 1 .. coalesce(cardinality(t_camp), 0) loop
      continue when t_camp[q] <> v_ord;
      i := t_camp[q];
      o := 1 - i;
      v_eo := case when o = 0 then v_e0 else v_e1 end;
      v_pro := case when o = 0 then v_pr0 else v_pr1 end;
      v_po := case when o = 0 then v_p0 else v_p1 end;
      v_plus := jsonb_build_object('renvoi', t_renvoi[q]) || case when t_chef[q] then '{"chef": true}'::jsonb else '{}'::jsonb end;
      v_vise := internal.main_viser(v_eo, v_pro, null, -1);
      j := v_vise[1];
      v_f := v_vise[2];
      if t_sorte[q] = 7 then
        -- blocus : pas de défausse pour l'autre à la manche suivante, et vole s'il y a de quoi
        v_c[o + 1].sans_defausse := true;
        if j > 0 then
          v_pro := v_pro || j;
          v_s[o + 1] := v_s[o + 1] * 100 / v_f;
          v_s[i + 1] := v_s[i + 1] * internal.main_plus_fort(v_c[i + 1], v_f) / 100;
        end if;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 7, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_f));
      elsif t_sorte[q] = 12 then
        -- retour de flamme : si l'autre gagne la manche, tout son coup lui revient
        v_retour[o + 1] := true;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 12, 'prend', v_s, v_plus);
      elsif j = 0 then
        v_pieges := v_pieges || internal.main_note(i, t_k[q], case when t_comme[q] >= 0 then t_comme[q] else t_sorte[q] end, 'vide', v_s, v_plus);
      elsif t_sorte[q] = 0 then
        -- corsaire : vole le plus gros multiplicateur (un quart de plus pour le pirate)
        v_g2 := internal.main_plus_fort(v_c[i + 1], v_f);
        v_pro := v_pro || j;
        v_s[o + 1] := v_s[o + 1] * 100 / v_g2;
        v_s[i + 1] := v_s[i + 1] * v_g2 / 100;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], case when t_comme[q] >= 0 then t_comme[q] else 0 end, 'prend', v_s,
          v_plus || jsonb_build_object('carte', j - 1, 'fois', v_g2));
      elsif t_sorte[q] = 1 then
        -- embargo : vole, puis les autres multiplicateurs d'en face comptent à moitié
        v_pro := v_pro || j;
        v_s[o + 1] := v_s[o + 1] * 100 / v_f;
        v_s[i + 1] := v_s[i + 1] * internal.main_plus_fort(v_c[i + 1], v_f) / 100;
        loop
          v_vise2 := internal.main_viser(v_eo, v_pro, null, -1);
          exit when v_vise2[1] = 0;
          v_hh := 100 + (v_vise2[2] - 100) / 2;
          v_pro := v_pro || v_vise2[1];
          v_s[o + 1] := v_s[o + 1] * v_hh / v_vise2[2];
        end loop;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 1, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_f));
      elsif t_sorte[q] = 3 then
        -- miroir : copie deux fois, sans prendre
        v_g2 := internal.main_plus_fort(v_c[i + 1], v_f);
        v_s[i + 1] := (v_s[i + 1] * v_g2 / 100) * v_g2 / 100;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 3, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_g2));
      elsif t_sorte[q] = 5 then
        -- piège ciblé : une carte de son emplacement, une fois et demie ; sans elle, le plus gros
        v_slots := '{}';
        foreach v_place in array v_po loop v_slots := v_slots || v_c[o + 1].cartes[v_place * 28 + 2]; end loop;
        v_vise2 := internal.main_viser(v_eo, v_pro, v_slots, t_slot[q]);
        if v_vise2[1] > 0 then
          j := v_vise2[1];
          v_f := v_vise2[2];
          v_g2 := internal.main_plus_fort(v_c[i + 1], 100 + (v_f - 100) * 150 / 100);
        else
          v_g2 := internal.main_plus_fort(v_c[i + 1], v_f);
        end if;
        v_pro := v_pro || j;
        v_s[o + 1] := v_s[o + 1] * 100 / v_f;
        v_s[i + 1] := v_s[i + 1] * v_g2 / 100;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 5, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_g2));
      elsif t_sorte[q] = 8 then
        -- débarquement : vole et prend la carte ; sa force quitte le score d'en face
        v_force := internal.main_force_de_la_pose(v_c[o + 1], v_po);
        v_fc := 10 + case when v_c[o + 1].cartes[v_po[j] * 28 + 3] >= 5 then 25 else 0 end;
        v_pro := v_pro || j;
        v_s[o + 1] := v_s[o + 1] * 100 / v_f;
        v_s[i + 1] := v_s[i + 1] * internal.main_plus_fort(v_c[i + 1], v_f) / 100;
        if v_force > 0 then v_s[o + 1] := v_s[o + 1] * greatest(0, v_force - v_fc) / v_force; end if;
        v_deb := v_deb || array[i, o, j - 1];
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 8, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_f));
      elsif t_sorte[q] = 9 then
        -- trahison : le multiplicateur divise au lieu de multiplier
        v_pro := v_pro || j;
        v_s[o + 1] := (v_s[o + 1] * 100 / v_f) * 100 / v_f;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 9, 'prend', v_s, v_plus || jsonb_build_object('carte', j - 1, 'fois', v_f));
      elsif t_sorte[q] = 11 then
        -- MIRV : le plus gros, puis le deuxième à moitié
        v_g2 := internal.main_plus_fort(v_c[i + 1], v_f);
        v_pro := v_pro || j;
        v_s[o + 1] := v_s[o + 1] * 100 / v_f;
        v_s[i + 1] := v_s[i + 1] * v_g2 / 100;
        v_vise2 := internal.main_viser(v_eo, v_pro, null, -1);
        v_hh := 100;
        if v_vise2[1] > 0 then
          v_hh := internal.main_plus_fort(v_c[i + 1], 100 + (v_vise2[2] - 100) / 2);
          v_pro := v_pro || v_vise2[1];
          v_s[o + 1] := v_s[o + 1] * 100 / v_hh;
          v_s[i + 1] := v_s[i + 1] * v_hh / 100;
        end if;
        v_pieges := v_pieges || internal.main_note(i, t_k[q], 11, 'prend', v_s,
          v_plus || jsonb_build_object('carte', j - 1, 'fois', v_g2, 'carte2', v_vise2[1] - 1, 'fois2', v_hh));
      else
        raise exception 'sorte de piège inconnue %', t_sorte[q];
      end if;
      if o = 0 then v_pr0 := v_pro; else v_pr1 := v_pro; end if;
    end loop;
  end loop;
  -- les pièges armés : ceux de la manche rejoignent la planche, puis chacun regarde s'il se déclenche
  for i in 0 .. 1 loop
    v_pi := case when i = 0 then v_p0 else v_p1 end;
    v_planche := '{}';
    for k in 1 .. coalesce(cardinality(v_pi), 0) loop
      v_place := v_pi[k];
      continue when coalesce(v_c[i + 1].effets[v_place + 1], 0) >= 0 or v_c[i + 1].sortes[v_place + 1] not in (4, 10);
      v_c[i + 1].armes := v_c[i + 1].armes || array[v_place, v_c[i + 1].sortes[v_place + 1], p_num];
      v_planche := v_planche || v_place;
      v_pieges := v_pieges || internal.main_note(i, k - 1, v_c[i + 1].sortes[v_place + 1], 'arme', v_s, '{"armee": true}');
    end loop;
    if i = 0 then v_planche0 := v_planche; else v_planche1 := v_planche; end if;
  end loop;
  for i in 0 .. 1 loop
    o := 1 - i;
    v_pi := case when i = 0 then v_p0 else v_p1 end;
    v_reste := '{}';
    for q in 0 .. coalesce(cardinality(v_c[i + 1].armes), 0) / 3 - 1 loop
      v_place := v_c[i + 1].armes[q * 3 + 1];
      k := coalesce(array_position(v_pi, v_place), 0) - 1;
      if v_c[i + 1].armes[q * 3 + 2] = 10 then
        if v_sams[o + 1] > 0 or v_leurre[o + 1] then
          v_c[i + 1].defausse := v_c[i + 1].defausse || v_place;
          v_pieges := v_pieges || internal.main_note(i, k, 10, 'desamorce', v_s, '{"armee": true}');
          continue;
        end if;
        if p_num >= v_c[i + 1].armes[q * 3 + 3] + 1 then
          v_silos := v_silos || o;
          v_c[i + 1].defausse := v_c[i + 1].defausse || v_place;
          v_pieges := v_pieges || internal.main_note(i, k, 10, 'explose', v_s, '{"armee": true}');
          continue;
        end if;
      elsif v_c[i + 1].armes[q * 3 + 2] = 4 then
        v_lab := case when o = 0 then v_sl0[2] else v_sl1[2] end;
        if v_lab > 0 and not v_protege[o + 1] and not v_leurre[o + 1] then
          v_s[o + 1] := v_s[o + 1] * (case when o = 0 then v_m0 else v_m1 end)[1] / (case when o = 0 then v_m0 else v_m1 end)[v_lab + 1];
          v_c[i + 1].defausse := v_c[i + 1].defausse || v_place;
          v_pieges := v_pieges || internal.main_note(i, k, 4, 'saute', v_s, jsonb_build_object('armee', true, 'de', v_lab, 'vers', 0));
          continue;
        end if;
      end if;
      v_reste := v_reste || v_c[i + 1].armes[q * 3 + 1 : q * 3 + 3];
    end loop;
    v_c[i + 1].armes := v_reste;
  end loop;
  -- la mêlée, ou le gagnant et son coup ; les mouvements dans l'ordre du moteur, appliqués plus bas
  v_hi := greatest(v_s[1], v_s[2]);
  -- La main lisible : plus de mêlée ; le plus gros score gagne, même de peu (son coup est alors petit).
  v_melee := false;
  v_w := case when v_melee then -1 when v_s[1] > v_s[2] then 0 when v_s[2] > v_s[1] then 1 else -1 end;
  if v_w >= 0 then
    v_l := 1 - v_w;
    v_pose := case when v_w = 0 then v_p0 else v_p1 end;
    v_lab := case when v_w = 0 then v_sl0[2] else v_sl1[2] end;
    v_armes := 0;
    foreach v_place in array v_pose loop
      if v_c[v_w + 1].cartes[v_place * 28 + 2] = 0 then v_armes := v_armes + 1; end if;
    end loop;
    v_diff := v_s[v_w + 1] - v_s[v_l + 1];
    v_coup := least(70, v_table[v_lab + 1] + (25 * v_diff / v_s[v_w + 1])::integer);
    v_coup := v_coup * case when v_front = 1 then 2 else 1 end + case when v_front = 2 then 8 * v_armes else 0 end;
    v_coup := v_coup + 5 * internal.main_du_genre(v_c[v_w + 1], v_pose, 7);
    if v_c[v_w + 1].doctrine = 3 then v_coup := v_coup + 5 * v_armes; end if;
    if v_chefs[v_w + 1] and v_c[v_w + 1].chef = 7 then v_coup := v_coup * 2; end if;
    v_degats := v_coup;
    v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_l, 'n', -v_degats, 'cause', 'coup'));
    if v_front = 4 then v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', v_degats / 2, 'cause', 'pillage')); end if;
    if v_retour[v_w + 1] then v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', -v_degats, 'cause', 'retour')); end if;
    v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', 5 * internal.main_du_genre(v_c[v_w + 1], v_pose, 8), 'cause', 'ravitaillement'));
  end if;
  for i in 0 .. 1 loop
    continue when v_w <> 1 - i;
    v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -10 * internal.main_du_genre(v_c[i + 1], case when i = 0 then v_p0 else v_p1 end, 10), 'cause', 'pari'));
  end loop;
  foreach o in array v_silos loop
    v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', o, 'n', -30, 'cause', 'silo'));
  end loop;
  for i in 0 .. 1 loop
    continue when not v_chefs[i + 1];
    if v_c[i + 1].chef = 4 then v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', 30, 'cause', 'chef')); end if;
    if v_c[i + 1].chef = 6 then v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', least(30, v_c[i + 1].perte), 'cause', 'chef')); end if;
  end loop;
  if v_melee then
    for i in 0 .. 1 loop
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -(v_table[(case when i = 0 then v_sl1[2] else v_sl0[2] end) + 1] / 2), 'cause', 'melee'));
    end loop;
  end if;
  for i in 0 .. 1 loop
    if p_num >= 12 then
      v_usure[i + 1] := 8 * (p_num - 11);
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -v_usure[i + 1], 'cause', 'usure'));
    end if;
    v_c[i + 1].elan_p := case when v_w = i and v_c[i + 1].comp = 2 then v_c[i + 1].comp_n else 0 end;
  end loop;
  -- un mouvement nul ne compte pas ; une perte sous le revenant devient « revenant », sans chiffre
  select coalesce(jsonb_agg(case when (m ->> 'n')::integer < 0 and v_chefs[(m ->> 'camp')::integer + 1] and v_c[(m ->> 'camp')::integer + 1].chef = 14
      then jsonb_build_object('camp', (m ->> 'camp')::integer, 'n', 0, 'cause', 'revenant') else m end order by e.o), '[]'::jsonb)
  into v_mv
  from jsonb_array_elements(v_mv) with ordinality as e(m, o)
  where (m ->> 'n')::integer <> 0;
  for v_n in 0 .. jsonb_array_length(v_mv) - 1 loop
    i := (v_mv -> v_n ->> 'camp')::integer;
    v_d[i + 1] := v_d[i + 1] + (v_mv -> v_n ->> 'n')::integer;
  end loop;
  -- ce qui va à la défausse : la pose, sans les pièges armés ni les cartes prises ; les cartes prises d'avant rentrent chez
  -- elles, d'où qu'elles soient
  select coalesce(array_agg(x order by n), '{}') into v_ald0 from unnest(v_p0) with ordinality u(x, n) where not (x = any (v_planche0));
  select coalesce(array_agg(x order by n), '{}') into v_ald1 from unnest(v_p1) with ordinality u(x, n) where not (x = any (v_planche1));
  for i in 0 .. 1 loop
    o := 1 - i;
    v_reste := '{}';
    v_ald := case when i = 0 then v_ald0 else v_ald1 end;
    for q in 0 .. coalesce(cardinality(v_c[i + 1].otages), 0) / 3 - 1 loop
      v_place := v_c[i + 1].otages[q * 3 + 1];
      if v_c[i + 1].otages[q * 3 + 3] >= p_num then
        v_reste := v_reste || v_c[i + 1].otages[q * 3 + 1 : q * 3 + 3];
        continue;
      end if;
      v_ald := array_remove(v_ald, v_place);
      v_c[i + 1].main := array_remove(v_c[i + 1].main, v_place);
      v_c[i + 1].defausse := array_remove(v_c[i + 1].defausse, v_place);
      v_c[i + 1].pioche := array_remove(v_c[i + 1].pioche, v_place);
      if i = 0 then v_rentres0 := v_rentres0 || v_place; else v_rentres1 := v_rentres1 || v_place; end if;
      v_c[o + 1].defausse := v_c[o + 1].defausse || v_c[i + 1].otages[q * 3 + 2];
    end loop;
    v_c[i + 1].otages := v_reste;
    if i = 0 then v_ald0 := v_ald; else v_ald1 := v_ald; end if;
  end loop;
  for q in 0 .. coalesce(cardinality(v_deb), 0) / 3 - 1 loop
    i := v_deb[q * 3 + 1];
    o := v_deb[q * 3 + 2];
    v_origine := (case when o = 0 then v_p0 else v_p1 end)[v_deb[q * 3 + 3] + 1];
    -- une carte prise qui vient de rentrer chez elle ne repart pas
    continue when v_origine = any (case when o = 0 then v_rentres0 else v_rentres1 end);
    if o = 0 then v_ald0 := array_remove(v_ald0, v_origine); else v_ald1 := array_remove(v_ald1, v_origine); end if;
    if coalesce(cardinality(v_c[i + 1].main), 0) >= 6 then
      v_c[o + 1].defausse := v_c[o + 1].defausse || v_origine;
      continue;
    end if;
    v_c[i + 1] := internal.main_ajouter_place(v_c[i + 1], v_c[o + 1].cartes[v_origine * 28 + 1 : v_origine * 28 + 28], v_c[o + 1].effets[v_origine + 1],
      v_c[o + 1].sortes[v_origine + 1], v_c[o + 1].genres[v_origine + 1], v_c[o + 1].fronts_g[v_origine + 1], v_c[o + 1].rars_e[v_origine + 1]);
    v_np := cardinality(v_c[i + 1].cartes) / 28 - 1;
    v_c[i + 1].main := v_c[i + 1].main || v_np;
    v_c[i + 1].otages := v_c[i + 1].otages || array[v_np, v_origine, p_num];
    v_c[i + 1].pioche_moins := v_c[i + 1].pioche_moins + 1;
    v_otages := v_otages || jsonb_build_array(jsonb_build_object('camp', i, 'j', v_deb[q * 3 + 3]));
  end loop;
  -- le territoire, les alliances nouvelles, la défausse, l'issue, les poses de chaque carte, le chef
  for i in 0 .. 1 loop
    v_pose := case when i = 0 then v_p0 else v_p1 end;
    v_c[i + 1].vie := least(v_c[i + 1].vie_max, v_c[i + 1].vie + v_d[i + 1]);
    v_new := internal.main_alliance(v_c[i + 1], v_pose);
    if v_new >= 0 and v_new <> v_c[i + 1].pan then
      v_c[i + 1].pan := v_new;
      v_alliances := v_alliances || jsonb_build_array(jsonb_build_object('camp', i, 'fam', v_new));
    end if;
    v_c[i + 1].defausse := v_c[i + 1].defausse || case when i = 0 then v_ald0 else v_ald1 end;
    v_c[i + 1].perte := greatest(0, v_vie_avant[i + 1] - v_c[i + 1].vie);
    v_c[i + 1].issue := case when v_w = i then 1 when v_w = 1 - i then -1 else 0 end;
    foreach v_place in array v_pose loop
      v_rang := v_c[i + 1].cartes[v_place * 28 + 1];
      for j in 0 .. cardinality(v_c[i + 1].cartes) / 28 - 1 loop
        if v_c[i + 1].cartes[j * 28 + 1] = v_rang then v_c[i + 1].posees[j + 1] := v_c[i + 1].posees[j + 1] + 1; end if;
      end loop;
    end loop;
    v_c[i + 1].serie_p := case when v_w = 1 - i then v_c[i + 1].serie_p + 1 when v_w = i then 0 else v_c[i + 1].serie_p end;
    v_c[i + 1].souffle := 0;
    if v_chefs[i + 1] then
      v_c[i + 1].chef_fait := true;
      if v_c[i + 1].chef = 13 then v_c[i + 1].automate := 2; end if;
    end if;
    if v_c[i + 1].automate > 0 then v_c[i + 1].automate := v_c[i + 1].automate - 1; end if;
    v_c[i + 1].chef_manche := false;
  end loop;
  o_c0 := v_c[1];
  o_c1 := v_c[2];
  if o_c0.vie <= 0 or o_c1.vie <= 0 or p_num = 100 then
    v_fini := jsonb_build_object('gagnant', case when o_c0.vie > o_c1.vie then 0 when o_c1.vie > o_c0.vie then 1 else -1 end, 'manches', p_num);
  end if;
  o_rapport := jsonb_build_object(
    'num', p_num, 'front', v_front, 'poses', jsonb_build_array(to_jsonb(v_p0), to_jsonb(v_p1)), 'scores', to_jsonb(v_s),
    'combinaisons', jsonb_build_array(v_sl0[2], v_sl1[2]), 'gagnant', v_w, 'melee', v_melee, 'diff', v_diff, 'defense', 0,
    'perce', 0, 'degats', v_degats, 'mirv', false, 'mouvements', v_mv, 'vieAvant', to_jsonb(v_vie_avant),
    'vieApres', jsonb_build_array(o_c0.vie, o_c1.vie), 'alliances', v_alliances, 'usure', to_jsonb(v_usure),
    'farces', to_jsonb(v_farces), 'chances', jsonb_build_array('[]'::jsonb, '[]'::jsonb), 'pieges', v_pieges, 'fini', v_fini,
    'avantPieges', to_jsonb(v_avant), 'chefs', to_jsonb(v_chefs), 'otages', v_otages,
    'armes', jsonb_build_array(coalesce(cardinality(o_c0.armes), 0) / 3, coalesce(cardinality(o_c1.armes), 0) / 3));
end $$;

/* ---------- Les boss du jour, réglés sur les règles lisibles (scripts/essai-main-boss.ts, REGLER=1) ---------- */

-- <main-boss> : écrit par scripts/fabriquer-sql-main-boss.ts ; ne pas modifier à la main.
insert into internal.main_boss (boss, rang, titre, theme, paquet, familier, territoire, niveau) values
  ('loup', 0, 'Le Loup gris', 'sauvage', array[
     'epee-courte', 'hache', 'coutelas', 'dague', 'gourdin', 'bois-cerf', 'chapeau-berger', 'bonnet-pompon',
     'cache-oreilles', 'veste-peau', 'manteau-fourrure', 'gilet-berger', 'gambison', 'bottes-fourrees', 'bottes-neige', 'chaussettes-trouees',
     'mocassins', 'braies-loup', 'pagne-fourrure', 'kilt-carreaux', 'braies-rapiecees']::text[],
   'loup-gris', -10, 'econome'),
  ('axolotl', 1, 'L''Axolotl du lagon', 'mer', array[
     'canne-peche', 'trident', 'fronde', 'lance', 'sceptre-bois-flotte', 'chapeau-pluie', 'chapeau-pecheur', 'bocal-poisson',
     'tricorne', 'vareuse-pecheur', 'pelerine-pluie', 'maillot-marin', 'gilet-sauvetage', 'bottes-pluie', 'bottes-pecheur', 'espadrilles',
     'bottes-lacees', 'pantalon-marin', 'braies-bleues', 'braies-retroussees', 'jupe-paille']::text[],
   'loutre-de-riviere', 75, 'econome'),
  ('automate', 2, 'L''Automate de bronze', 'bronze', array[
     'bouclier-bronze', 'epee-bronze', 'rondache-bronze', 'masse', 'casque-visiere', 'casque-crete', 'casque-cuir', 'casque-apparat',
     'cuirasse-bronze', 'plastron-cuir', 'gilet-cuir-cloute', 'cotte-mailles', 'bottes-bronze', 'bottes-eperons', 'bottes-ressorts', 'bottes-fer',
     'jambieres-bronze', 'cuissards', 'tonneau', 'braies-cuir']::text[],
   'automate-a-vapeur', 5, 'econome'),
  ('magma', 3, 'Le Gaulois de magma', 'forge', array[
     'torche', 'marteau-forgeron', 'marteau-guerre', 'epee-flamboyante', 'lanterne', 'lunettes-forgeron', 'candelabre-or', 'barrette-mineur',
     'cone', 'tablier-forgeron', 'armure-dragon', 'gilet-cuir-cloute', 'plastron-cuir', 'bottes-fer', 'bottes-ecarlates', 'bottes-soleil',
     'bottes-eperons', 'bleu-travail', 'braies-flammes', 'cuissards', 'braies-rouges']::text[],
   'salamandre-de-feu', 135, 'econome'),
  ('sanglier', 4, 'Le Sanglier têtu', 'cuisine', array[
     'saucisson', 'jambon', 'poele', 'rouleau-patisserie', 'louche', 'baton-marche', 'marmite', 'calot-boulanger',
     'passoire', 'barrette-mineur', 'tablier-boulanger', 'gilet-berger', 'pull-tricote', 'gilet-laine', 'bottes-cavalier', 'sabots-bois',
     'chaussons-laine', 'bottes', 'braies-cuir', 'jupe-laine', 'braies-bleues', 'pantalon-toile']::text[],
   'sanglier-des-chenaies', 135, 'econome'),
  ('squelette', 5, 'Le Squelette bonhomme', 'fete', array[
     'sucre-orge', 'balai', 'epee-bois', 'lanterne', 'citrouille', 'chapeau-fete', 'couronne-papier', 'dragon-fete',
     'armure-os', 'tunique-fete', 'deguisement-ours', 'costume-poulet', 'chaussettes-trouees', 'sabots-bois', 'souliers-boucle', 'pantoufles-lapin',
     'braies-fete', 'calecon-pois', 'braies-rapiecees', 'pantalon-bouffant']::text[],
   'feu-follet', 35, 'econome'),
  ('lezard', 6, 'Le Lézard des marais', 'mer', array[
     'fronde', 'lance', 'javelot', 'canne-peche', 'epee-courte', 'bandeau', 'chapeau-pluie', 'chapeau-pecheur',
     'casque-cuir', 'cuirasse-ecailles', 'vareuse-pecheur', 'pelerine-pluie', 'gilet-sauvetage', 'bottes-ecailles', 'bottes-pluie', 'bottes-pecheur',
     'sandales', 'jambieres-ecailles', 'pantalon-marin', 'braies-vertes', 'pagne-lin']::text[],
   'tortue-des-mares', 30, 'econome'),
  ('givre', 7, 'Le Gaulois de givre', 'neige', array[
     'epee-longue', 'hache-double', 'lance', 'fleau-armes', 'harpe-or', 'cache-oreilles', 'toque-fourrure', 'chapka',
     'couronne-givre', 'manteau-fourrure', 'manteau-hermine', 'gambison', 'plastron-cuir', 'bottes-fourrees', 'bottes-neige', 'patins-glace',
     'raquettes-neige', 'pagne-fourrure', 'cuissards', 'kilt-carreaux', 'braies-lacees']::text[],
   'hermine-blanche', 80, 'econome'),
  ('corbeau', 8, 'Le Corbeau moqueur', 'plumes', array[
     'plume-or', 'arc', 'arbalete', 'fronde', 'casque-plumet', 'toque-paon', 'nid-oiseau', 'capuche',
     'manteau-plumes', 'cape-capuche', 'cape-voyage', 'chemise', 'bottes-plumes', 'guetres', 'bottes-lacees', 'mocassins',
     'jupe-plumes', 'braies-courtes', 'braies-grises', 'braies']::text[],
   'corbeau-freux', 0, 'econome'),
  ('ovni', 9, 'Le Visiteur des étoiles', 'fusee', array[
     'lance-patates', 'telecommande-de-tir', 'parapluie', 'rateau', 'soucoupe-curieuse', 'ogive', 'abat-jour', 'entonnoir',
     'nuage-orage', 'tunique-etoilee', 'cape-etoilee', 'blouse-peintre', 'chemise-jabot', 'bottes-ressorts', 'espadrilles', 'guetres',
     'chaussures-marche', 'calecon-pois', 'pantalon-bouffant', 'braies-bicolores', 'braies-losanges']::text[],
   'hibou-de-cristal', 50, 'econome'),
  ('dragon', 10, 'Le Dragon rouge', 'or', array[
     'epee-or', 'torche', 'epee-flamboyante', 'hache-double', 'casque-or', 'heaume', 'casque', 'dragon-fete',
     'armure-dragon', 'cotte-mailles', 'plastron-fer', 'tunique-brodee', 'bottes-ecarlates', 'bottes-eperons', 'bottes-ecailles', 'bottes-cavalier',
     'braies-flammes', 'braies-rouges', 'cuissards', 'jambieres-fer']::text[],
   'phenix', 135, 'econome')
on conflict (boss) do update set rang = excluded.rang, titre = excluded.titre, theme = excluded.theme, paquet = excluded.paquet,
  familier = excluded.familier, territoire = excluded.territoire, niveau = excluded.niveau;
-- </main-boss>

/* ---------- Les droits ---------- */

revoke all on function internal.main_effet(text, integer, integer) from public, anon, authenticated;
revoke all on function internal.main_genre(text, integer, integer, integer) from public, anon, authenticated;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : règles lisibles, version ' || internal.main_version() || ', '
  || (select count(*) from internal.main_cartes c where c.effet = -1) || ' pièges de '
  || (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) || ' sortes, '
  || (select count(*) from internal.main_cartes c where c.genre > 0) || ' bonus sur ' || (select count(*) from internal.main_cartes) || ' cartes, '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
