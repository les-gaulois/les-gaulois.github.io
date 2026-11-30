-- « La main de Gaulois », VERSION 3 DES RÈGLES (29 novembre 2026), maquette « mille decks » validée par le pilote (« Oui,
-- construis ») : les pièges ne font plus tous que voler (13 sortes : corsaire, embargo, leurre, lance-missiles SAM, miroir,
-- champ de mines et silo à missiles armés sur la planche, piège ciblé, blocus, débarquement, trahison, MIRV, retour de
-- flamme), une carte sur deux prend un genre de bonus (13 genres), et chacun règle son deck : une doctrine, un chef (son
-- Gaulois, hors de la main, un pouvoir une fois par duel), une carte fétiche (une rareté au-dessus) et une réserve de trois
-- cartes hors du paquet (une fois par duel, une carte de la main contre une de la réserve). L'effet d'une carte se tire de
-- son seul nom, le même pour tous (choix du pilote : « même effet pour tous »).
--
-- Le moteur TypeScript (supabase/functions/code-discord/duel/main/) fait foi : tests/unit/main-parite.test.ts compare ce
-- serveur à lui au bit près, sur le banc PGlite. Cette migration remplace les fonctions du moteur qui changent, ajoute des
-- champs au type du camp, trois colonnes à la vue des cartes, le deck aux paquets enregistrés, et les fonctions pour jouer le
-- chef et la réserve. Elle n'efface aucune partie, aucun paquet ni aucun statère ; une partie en cours passe aux nouvelles
-- règles dès sa manche en cours, sans doctrine, sans chef ni réserve.

/* ---------- La version ---------- */

create or replace function internal.main_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 3 $$;

/* ---------- L'effet de chaque carte (version 3) ---------- */

-- La sorte d'un piège (carteDeLaMain de regles.ts), parmi celles de sa rareté, par le hachage de son nom suivi de « s » :
-- 0 corsaire, 1 embargo, 2 leurre, 3 miroir, 4 champ de mines, 5 piège ciblé, 6 lance-missiles SAM, 7 blocus,
-- 8 débarquement, 9 trahison, 10 silo à missiles, 11 MIRV, 12 retour de flamme.
create or replace function internal.main_sorte(p_objet text, p_rar integer) returns integer
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare
  v_pool integer[] := case p_rar
    when 0 then array[0, 1, 2]
    when 1 then array[0, 1, 2, 3, 4]
    when 2 then array[5, 6, 7, 3]
    when 3 then array[8, 9, 10, 5]
    else array[11, 12, 9, 8] end;
begin
  return v_pool[(internal.main_hache(p_objet || 's') % cardinality(v_pool))::integer + 1];
end $$;

-- Le genre du bonus d'une carte qui n'est pas un piège : une légendaire, de saison ou divine en prend un fort (1 chaîne,
-- 2 écho, 3 montée en puissance, 10 pari, 12 homme du front) par le hachage de son nom suivi de « g » ; une autre, une fois
-- sur deux (ce même hachage modulo 100, de 50 à 99), l'un des treize (1 à 13) par le hachage suivi de « h », sinon 0, le
-- bonus classique. Une chaîne sans famille devient un écho.
create or replace function internal.main_genre(p_objet text, p_rar integer, p_fam integer) returns integer
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare
  v_g integer := 0;
begin
  if p_rar >= 5 then
    v_g := (array[1, 2, 3, 10, 12])[(internal.main_hache(p_objet || 'g') % 5)::integer + 1];
  elsif internal.main_hache(p_objet || 'g') % 100 >= 50 then
    v_g := 1 + (internal.main_hache(p_objet || 'h') % 13)::integer;
  end if;
  if v_g = 1 and p_fam < 0 then v_g := 2; end if;
  return v_g;
end $$;

-- Les cartes de la main : trois colonnes en plus, la sorte du piège (-1 : aucun), le genre du bonus (0 pour un piège) et le
-- front de l'homme du front (de 1 à 6, par le hachage du nom suivi de « f » ; 0 pour un piège).
create or replace view internal.main_cartes as
select c.objet, c.rang,
  array_position(array['arme', 'tete', 'haut', 'pieds', 'bas']::text[], c.emplacement) - 1 as slot,
  array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar,
  coalesce(f.rang, -1) as fam,
  coalesce(f.pieces, 0) as pieces,
  array_fill(0, array[23]) as k,
  e.effet,
  case when e.effet = -1 then internal.main_sorte(c.objet, e.rar) else -1 end as sorte,
  case when e.effet = -1 then 0 else internal.main_genre(c.objet, e.rar, coalesce(f.rang, -1)) end as genre,
  case when e.effet = -1 then 0 else 1 + (internal.main_hache(c.objet || 'f') % 6)::integer end as front_g
from internal.duel_cartes c
left join internal.main_familles f on f.famille = c.panoplie
cross join lateral (
  select r.rar, internal.main_effet(c.objet, r.rar) as effet
  from (select array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar) r
) e;

/* ---------- Le camp ---------- */

-- Les champs de la version 3. Par place du paquet : la sorte du piège, le genre du bonus, son front, la rareté de l'effet
-- (une de plus pour la fétiche), combien de fois une carte de ce nom a été posée. Puis la doctrine (0 sans, 1 pirate,
-- 2 bâtisseur, 3 bombardier, 4 espion, 5 diplomate, 6 dernier carré), le chef (0 sans, 1 relance, 2 grand coup,
-- 3 contre-espion, 4 mue, 5 souffle du dragon, 6 régénération, 7 éruption, 8 grand gel, 9 charge, 10 meute, 11 augure,
-- 12 rayon venu d'ailleurs, 13 armure de bronze, 14 revenant), s'il a servi, s'il joue cette manche ; les pièges armés (par
-- trois : place, sorte, manche) ; les manches perdues d'affilée ; le dernier souffle (en centièmes) ; les manches qui restent
-- à l'armure de bronze ; les cartes prises au débarquement (par trois : place ici, place chez l'autre, manche) ; la réserve
-- (des noms d'objets) et si elle a servi ; les cartes de moins à la pioche suivante ; le blocus d'en face (pas de défausse).
do $$
begin
  alter type internal.main_camp add attribute sortes integer[];
  alter type internal.main_camp add attribute genres integer[];
  alter type internal.main_camp add attribute fronts_g integer[];
  alter type internal.main_camp add attribute rars_e integer[];
  alter type internal.main_camp add attribute posees integer[];
  alter type internal.main_camp add attribute doctrine integer;
  alter type internal.main_camp add attribute chef integer;
  alter type internal.main_camp add attribute chef_fait boolean;
  alter type internal.main_camp add attribute chef_manche boolean;
  alter type internal.main_camp add attribute armes integer[];
  alter type internal.main_camp add attribute serie_p integer;
  alter type internal.main_camp add attribute souffle integer;
  alter type internal.main_camp add attribute automate integer;
  alter type internal.main_camp add attribute otages integer[];
  alter type internal.main_camp add attribute reserve text[];
  alter type internal.main_camp add attribute reserve_faite boolean;
  alter type internal.main_camp add attribute pioche_moins integer;
  alter type internal.main_camp add attribute sans_defausse boolean;
exception when duplicate_column then null;
end $$;

-- Un camp aux règles de la version 3 : celui d'une partie commencée avant (sans sortes) passe d'abord par la version 2, puis
-- chaque place reçoit la sorte, le genre et le front de sa carte, sa rareté ; rien n'est posé, armé ni pris ; sans doctrine,
-- sans chef, sans réserve.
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
  return v_c;
end $$;

-- Un camp neuf : les fiches des cartes du paquet, l'effet, la sorte, le genre, le front et la rareté de chacune, 230 de
-- territoire, sans doctrine, sans chef, sans réserve (internal.main_poser_le_deck les pose).
create or replace function internal.main_nouveau_camp(p_paquet text[], p_machine integer) returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_cartes integer[];
  v_c internal.main_camp;
begin
  select coalesce(array_agg(e.v order by t.o, e.j), '{}') into v_cartes
  from unnest(p_paquet) with ordinality as t(objet, o)
  join internal.main_cartes c on c.objet = t.objet
  cross join lateral unnest(array[c.rang, c.slot, c.rar, c.fam, c.pieces] || c.k) with ordinality as e(v, j);
  if coalesce(cardinality(p_paquet), 0) = 0 or cardinality(v_cartes) <> 28 * cardinality(p_paquet) then
    raise exception 'carte inconnue dans le paquet';
  end if;
  select coalesce(array_agg(c.effet order by t.o), '{}'), coalesce(array_agg(c.sorte order by t.o), '{}'),
    coalesce(array_agg(c.genre order by t.o), '{}'), coalesce(array_agg(c.front_g order by t.o), '{}'),
    coalesce(array_agg(c.rar order by t.o), '{}'), coalesce(array_agg(0 order by t.o), '{}')
  into v_c.effets, v_c.sortes, v_c.genres, v_c.fronts_g, v_c.rars_e, v_c.posees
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
  v_c.num := 0;
  v_c.front := 0;
  v_c.issue := 0;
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
  return v_c;
end $$;

-- Le deck d'un camp : sa doctrine, son chef, sa fétiche (la première place de ce nom, si ce n'est pas un piège : une rareté
-- au-dessus, divine au plus) et sa réserve. Rien n'est vérifié ici : internal.main_deck_permis le fait pour un membre.
create or replace function internal.main_poser_le_deck(p_c internal.main_camp, p_doctrine integer, p_chef integer, p_fetiche text, p_reserve text[])
returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := p_c;
  v_rang integer;
  p integer;
begin
  v_c.doctrine := coalesce(p_doctrine, 0);
  v_c.chef := coalesce(p_chef, 0);
  v_c.reserve := coalesce(p_reserve, '{}');
  if p_fetiche is not null then
    select c.rang into v_rang from internal.main_cartes c where c.objet = p_fetiche;
    for p in 0 .. coalesce(cardinality(v_c.cartes), 0) / 28 - 1 loop
      if v_c.cartes[p * 28 + 1] = v_rang then
        if v_c.sortes[p + 1] = -1 then v_c.rars_e[p + 1] := least(7, v_c.cartes[p * 28 + 3] + 1); end if;
        exit;
      end if;
    end loop;
  end if;
  return v_c;
end $$;

-- Le côté public d'un camp : sans les fiches, l'ordre de la pioche, la main, la défausse, qui joue, l'effet des places, ni
-- ce que l'appelant ajoute selon le camp (internal.main_v3_public : le deck, les pièges armés, les cartes prises).
create or replace function internal.main_camp_public(p_c internal.main_camp) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select (to_jsonb(p_c) - 'cartes' - 'pioche' - 'main' - 'defausse' - 'machine' - 'effets' - 'sortes' - 'genres' - 'fronts_g'
      - 'rars_e' - 'posees' - 'doctrine' - 'chef' - 'chef_fait' - 'chef_manche' - 'armes' - 'serie_p' - 'souffle' - 'automate'
      - 'otages' - 'reserve' - 'reserve_faite' - 'pioche_moins' - 'sans_defausse')
    || jsonb_build_object('pioche', coalesce(cardinality(p_c.pioche), 0))
$$;

-- Les noms des cartes de chaque place d'un camp (celles prises au débarquement et entrées de la réserve comprises).
create or replace function internal.main_ids(p_c internal.main_camp) returns text[]
language sql stable set search_path = public, pg_temp as $$
  select coalesce(array_agg(c.objet order by g.p), '{}')
  from generate_series(0, coalesce(cardinality(p_c.cartes), 0) / 28 - 1) as g(p)
  join internal.main_cartes c on c.rang = p_c.cartes[g.p * 28 + 1]
$$;

/* ---------- Le paquet de départ ---------- */

-- Le paquet de départ change (paquets.ts dit comment il a été choisi) : bloc écrit par scripts/fabriquer-sql-main.ts.
-- <main-depart> : écrit par scripts/fabriquer-sql-main.ts ; ne pas modifier à la main.
create or replace function internal.main_paquet_de_depart() returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select array[
    'fronde', 'epee-courte', 'baton-marche', 'poulet', 'chapeau-paille', 'chapeau-feutre', 'casquette', 'bonnet-nuit',
    'gilet-sauvetage', 'chemise-carreaux', 'gilet-laine', 'veste-kaki', 'bottes-neige', 'poulaines', 'bottes', 'bottes-armee',
    'braies-retroussees', 'calecon-pois', 'kilt-carreaux', 'braies-vertes'
  ]::text[]
$$;
-- </main-depart>

/* ---------- La manche ---------- */

-- Le début d'une manche (p_num : son numéro) : le front (la graine modulo 7, sans tirage), une défausse permise (aucune
-- après un blocus), le dernier souffle et le chef remis à zéro ; puis, sauf à la première, la pioche (3, jusqu'à 8 en main,
-- moins les cartes prises au débarquement) et ce qui passe d'une manche à l'autre (une place de moins par piège armé, 3 au
-- moins) ; enfin la petite troupe (3 places au plus) ou la mobilisation (une place de plus).
create or replace function internal.main_debut_de_manche(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp[] := array[internal.main_camp_v3(p_c0, p_num), internal.main_camp_v3(p_c1, p_num)];
  v_r record;
  v_front integer := (p_g % 7)::integer;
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

-- Les cartes à piocher au début de la manche p_num (pour mélanger d'avance la défausse, comme internal.main_debut_de_manche).
create or replace function internal.main_a_piocher(p_c internal.main_camp, p_num integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case when p_num > 1 then greatest(0, least(3, 8 - coalesce(cardinality(p_c.main), 0)) - coalesce(p_c.pioche_moins, 0)) else 0 end
$$;

-- Jette les cartes du masque et en pioche autant ; les jetées vont à la défausse après la pioche. Une carte au dernier
-- souffle jetée : la pose de la manche compte fois 1,5.
create or replace function internal.main_defausser(p_c internal.main_camp, p_mask integer, p_g bigint, out o_c internal.main_camp, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_main integer[] := p_c.main;
  v_garde integer[] := '{}';
  v_jetees integer[] := '{}';
  v_souffle boolean := false;
  j integer;
  v_r record;
begin
  for j in 1 .. coalesce(cardinality(v_main), 0) loop
    if (p_mask & (1 << (j - 1))) <> 0 then
      v_jetees := v_jetees || v_main[j];
      if coalesce(p_c.effets[v_main[j] + 1], 0) >= 0 and coalesce(p_c.genres[v_main[j] + 1], 0) = 13 then v_souffle := true; end if;
    else
      v_garde := v_garde || v_main[j];
    end if;
  end loop;
  o_c := p_c;
  o_c.main := v_garde;
  v_r := internal.main_piocher(o_c, cardinality(v_jetees), p_g);
  o_c := v_r.o_c;
  o_g := v_r.o_g;
  o_c.defausse := o_c.defausse || v_jetees;
  o_c.defausses := greatest(0, o_c.defausses - 1);
  if v_souffle then o_c.souffle := 150; end if;
end $$;

-- Le chef « Relance » : toute la main jetée (sauf les cartes prises au débarquement), autant de cartes piochées, le chef
-- servi. Rend le camp, la graine et les places piochées. Une erreur si ce n'est pas possible.
create or replace function internal.main_relancer(p_c internal.main_camp, p_g bigint, out o_c internal.main_camp, out o_g bigint, out o_piochees integer[])
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_pris integer[] := '{}';
  v_jetees integer[] := '{}';
  v_garde integer[] := '{}';
  v_p integer;
  v_r record;
  j integer;
begin
  if coalesce(p_c.chef, 0) <> 1 or coalesce(p_c.chef_fait, false) then raise exception 'pas de relance'; end if;
  for j in 0 .. coalesce(cardinality(p_c.otages), 0) / 3 - 1 loop v_pris := v_pris || p_c.otages[j * 3 + 1]; end loop;
  foreach v_p in array coalesce(p_c.main, '{}'::integer[]) loop
    if v_p = any (v_pris) then v_garde := v_garde || v_p; else v_jetees := v_jetees || v_p; end if;
  end loop;
  o_c := p_c;
  o_c.main := v_garde;
  v_r := internal.main_piocher(o_c, cardinality(v_jetees), p_g);
  o_c := v_r.o_c;
  o_g := v_r.o_g;
  o_c.defausse := o_c.defausse || v_jetees;
  o_c.chef_fait := true;
  o_piochees := coalesce(o_c.main[cardinality(v_garde) + 1 :], '{}');
end $$;

-- Une place de plus au camp p_c : la carte de la fiche p_fiche (28 entiers), son effet, sa sorte, son genre, son front et sa
-- rareté ; ses poses sont celles des cartes du même nom du camp. Rend le camp ; la place nouvelle est la dernière.
create or replace function internal.main_ajouter_place(p_c internal.main_camp, p_fiche integer[], p_effet integer, p_sorte integer, p_genre integer,
  p_front integer, p_rar_e integer) returns internal.main_camp
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := p_c;
  v_posees integer := 0;
  p integer;
begin
  for p in 0 .. coalesce(cardinality(v_c.cartes), 0) / 28 - 1 loop
    if v_c.cartes[p * 28 + 1] = p_fiche[1] then
      v_posees := v_c.posees[p + 1];
      exit;
    end if;
  end loop;
  v_c.cartes := v_c.cartes || p_fiche;
  v_c.effets := v_c.effets || p_effet;
  v_c.sortes := v_c.sortes || p_sorte;
  v_c.genres := v_c.genres || p_genre;
  v_c.fronts_g := v_c.fronts_g || p_front;
  v_c.rars_e := v_c.rars_e || p_rar_e;
  v_c.posees := v_c.posees || v_posees;
  return v_c;
end $$;

-- La réserve : une fois par duel, la carte de rang p_j de la main (à partir de 0) contre la carte de rang p_k de la réserve.
-- La carte qui entre prend une place nouvelle ; celle qui sort va dans la réserve. Une carte prise au débarquement ne s'y
-- échange pas. Rend le camp ; une erreur si ce n'est pas possible.
create or replace function internal.main_echanger_reserve(p_c internal.main_camp, p_j integer, p_k integer) returns internal.main_camp
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := p_c;
  v_place integer := p_c.main[p_j + 1];
  v_x record;
  v_sort text;
  j integer;
begin
  if coalesce(p_c.reserve_faite, false) or v_place is null or p_k < 0 or p_k >= coalesce(cardinality(p_c.reserve), 0) then
    raise exception 'échange impossible';
  end if;
  for j in 0 .. coalesce(cardinality(p_c.otages), 0) / 3 - 1 loop
    if p_c.otages[j * 3 + 1] = v_place then raise exception 'échange impossible'; end if;
  end loop;
  select c.* into v_x from internal.main_cartes c where c.objet = p_c.reserve[p_k + 1];
  if not found then raise exception 'carte inconnue dans la réserve'; end if;
  select c.objet into v_sort from internal.main_cartes c where c.rang = p_c.cartes[v_place * 28 + 1];
  v_c := internal.main_ajouter_place(v_c, array[v_x.rang, v_x.slot, v_x.rar, v_x.fam, v_x.pieces] || v_x.k, v_x.effet, v_x.sorte, v_x.genre, v_x.front_g, v_x.rar);
  v_c.reserve[p_k + 1] := v_sort;
  v_c.main[p_j + 1] := cardinality(v_c.cartes) / 28 - 1;
  v_c.reserve_faite := true;
  return v_c;
end $$;

/* ---------- Le score ---------- */

-- Les multiplicateurs des combinaisons d'un camp, en centièmes (rien, assaut groupé de 2, de 3, alliance, armée complète,
-- bombe H) : une fois de plus aux assauts groupés pendant l'assaut général, l'armée complète fois 5 pour le bâtisseur, deux
-- fois de plus aux assauts groupés quand la charge du sanglier joue.
create or replace function internal.main_multiplicateurs(p_c internal.main_camp) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_m integer[] := array[100, 200, 300, 150, 400, 500];
begin
  if p_c.front = 3 then
    v_m[2] := v_m[2] + 100;
    v_m[3] := v_m[3] + 100;
  end if;
  if coalesce(p_c.doctrine, 0) = 2 then v_m[5] := 500; end if;
  if coalesce(p_c.chef_manche, false) and p_c.chef = 9 then
    v_m[2] := v_m[2] + 200;
    v_m[3] := v_m[3] + 200;
  end if;
  return v_m;
end $$;

-- Les cartes d'une pose par emplacement (un navire de guerre compte pour deux).
create or replace function internal.main_par_emplacement(p_c internal.main_camp, p_places integer[]) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_par integer[] := array[0, 0, 0, 0, 0];
  v_p integer;
  v_s integer;
begin
  foreach v_p in array coalesce(p_places, '{}'::integer[]) loop
    v_s := p_c.cartes[v_p * 28 + 2] + 1;
    v_par[v_s] := v_par[v_s] + case when coalesce(p_c.effets[v_p + 1], 0) >= 0 and coalesce(p_c.genres[v_p + 1], 0) = 5 then 2 else 1 end;
  end loop;
  return v_par;
end $$;

-- La force d'une pose : la force d'avance, 10 par carte, le familier de la forêt pour un assaut groupé, et 25 par
-- légendaire, de saison ou divine qui n'est pas un piège.
create or replace function internal.main_force_de_la_pose(p_c internal.main_camp, p_places integer[]) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_par integer[] := internal.main_par_emplacement(p_c, p_places);
  v_f integer := p_c.elan + 10 * coalesce(cardinality(p_places), 0);
  v_p integer;
begin
  if greatest(v_par[1], v_par[2], v_par[3], v_par[4], v_par[5]) >= 2 and p_c.comp = 1 then v_f := v_f + p_c.comp_n; end if;
  foreach v_p in array coalesce(p_places, '{}'::integer[]) loop
    if coalesce(p_c.effets[v_p + 1], 0) >= 0 and p_c.cartes[v_p * 28 + 3] >= 5 then v_f := v_f + 25; end if;
  end loop;
  return v_f;
end $$;

-- Le score d'une pose (les places des cartes posées), sa combinaison (0 rien, 1 assaut groupé de 2, 2 de 3, 3 alliance,
-- 4 armée complète, 5 bombe H), puis le multiplicateur de chaque carte posée, en centièmes (100 pour un piège), dans
-- l'ordre de la pose (scoreDe et effetsDeLaPose du moteur). Le multiplicateur d'une carte : son bonus classique (sa
-- condition), ou celui de son genre (chaîne, écho, montée, usine, pari, revanche, homme du front ; les autres genres
-- comptent comme le bonus de toujours), selon la rareté de son effet ; le grand coup du chef triple le plus gros. Le score :
-- la force, fois le multiplicateur de la combinaison, fois celui du camp (familier des légendes, dos au mur, dernier
-- souffle, souffle du dragon, meute du loup), divisé par 10 000 ; puis fois chaque multiplicateur des cartes, divisé par
-- 100 à chaque fois. Tout s'arrondit vers le bas. Une pose vide vaut 0.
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
  if p_c.vie <= (case when v_doctrine = 6 then 100 else 60 end) and p_c.vie < p_a.vie then v_fois := v_fois * 150 / 100; end if;
  if coalesce(p_c.souffle, 0) <> 0 then v_fois := v_fois * p_c.souffle / 100; end if;
  if v_chef = 5 then v_fois := v_fois * 2; end if;
  if v_chef = 10 then v_fois := v_fois * (100 + 20 * v_n) / 100; end if;
  return array[((greatest(0, v_force)::bigint * v_mult * v_fois / 10000) * v_cartes / 100)::integer, v_lab] || v_fois_cartes;
end $$;

/* ---------- La résolution ---------- */

-- La carte que vise un piège dans la pose d'en face (p_e : le multiplicateur de chacune, en centièmes ; p_pris : les rangs
-- déjà pris, à partir de 1) : le plus gros multiplicateur au-dessus de 1, pas encore pris, le premier à égalité ; avec
-- p_slot (0 à 4), seulement une carte de cet emplacement (p_slots : l'emplacement de chacune). Rend son rang (0 : aucune)
-- et son multiplicateur (100 sans carte).
create or replace function internal.main_viser(p_e integer[], p_pris integer[], p_slots integer[], p_slot integer) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_j integer := 0;
  v_f integer := 100;
  j integer;
begin
  for j in 1 .. coalesce(cardinality(p_e), 0) loop
    if not (j = any (coalesce(p_pris, '{}'::integer[]))) and p_e[j] > v_f and (p_slot < 0 or p_slots[j] = p_slot) then
      v_f := p_e[j];
      v_j := j;
    end if;
  end loop;
  return array[v_j, v_f];
end $$;

-- Une ligne de piège du rapport (Piege du moteur) : qui l'a posé, sa place dans la pose (-1 : renvoyé, armé d'avant ou chef),
-- la carte visée (-1 : aucune) et son multiplicateur, sa sorte (-2 : le grand gel), ce qu'il a fait, les scores juste après
-- lui, et ce qui s'ajoute (renvoi, armee, chef, carte2, fois2, de, vers).
create or replace function internal.main_note(p_camp integer, p_k integer, p_sorte integer, p_issue text, p_s bigint[], p_plus jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_array(jsonb_build_object('camp', p_camp, 'k', p_k, 'carte', -1, 'fois', 100, 'sorte', p_sorte, 'issue', p_issue,
    'apres', jsonb_build_array(p_s[1], p_s[2])) || coalesce(p_plus, '{}'::jsonb))
$$;

-- Le multiplicateur que vole le camp au pirate : un quart de plus de ce qui dépasse 1.
create or replace function internal.main_plus_fort(p_c internal.main_camp, p_f integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case when coalesce(p_c.doctrine, 0) = 1 then 100 + (p_f - 100) * 125 / 100 else p_f end
$$;

-- Combien de cartes d'une pose (pas des pièges) ont le genre p_genre.
create or replace function internal.main_du_genre(p_c internal.main_camp, p_places integer[], p_genre integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select count(*)::integer from unnest(coalesce(p_places, '{}'::integer[])) p
  where coalesce(p_c.effets[p + 1], 0) >= 0 and coalesce(p_c.genres[p + 1], 0) = p_genre
$$;

-- La manche p_num jouée (resoudre du moteur, version 3) : les deux poses (masques sur la main de chaque camp), tout le
-- calcul, et le rapport de ce qui s'est passé (mêmes clés que le Rapport du moteur). L'ordre : les scores, la farce des
-- Drôles, le grand gel, les pièges (ceux qui défendent d'abord : chef, leurre, SAM qui renvoie, bouclier ; un leurre sans
-- rien à arrêter vole ; puis ceux du camp 0, puis ceux du camp 1, renvois compris), les pièges armés (champ de mines, silo),
-- la mêlée ou le gagnant, son coup (capitale, bombardier, éruption), le pillage, le retour de flamme, le ravitaillement, le
-- pari, le silo, les chefs qui soignent, la mêlée, l'usure, les cartes prises qui rentrent et celles qui partent, le
-- territoire, les alliances, la défausse.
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
        if v_sams[o + 1] > 0 then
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
  v_melee := v_hi > 0 and abs(v_s[1] - v_s[2]) * 10 <= v_hi;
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

/* ---------- La machine : son chef, sa relance, sa réserve ---------- */

-- La combinaison de la meilleure pose de la machine (avant son chef).
create or replace function internal.main_combinaison_visee(p_c internal.main_camp, p_a internal.main_camp) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select (internal.main_score(p_c, p_a, internal.main_places_du_masque(p_c.main, internal.main_meilleure_pose(p_c, p_a, 0))))[2]
$$;

-- Si la machine joue son chef à cette manche, avant sa pose (veutSonChef du moteur) : jamais la relance ni l'augure ; le
-- grand coup, le souffle du dragon, la meute et l'éruption avec un assaut de 3 ou mieux, ou à 100 de territoire ou moins ;
-- la charge avec un assaut groupé ; le contre-espion, l'armure de bronze et le rayon à 150 ou moins ; la mue à 120 ou moins ;
-- la régénération après une perte de 30 ou plus ; le grand gel dès la manche 3 ; le revenant à 90 ou moins.
create or replace function internal.main_veut_son_chef(p_c internal.main_camp, p_a internal.main_camp) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_lab integer;
begin
  if coalesce(p_c.chef, 0) in (0, 1, 11) or coalesce(p_c.chef_fait, false) then return false; end if;
  v_lab := internal.main_combinaison_visee(p_c, p_a);
  return case p_c.chef
    when 2 then v_lab >= 2 or p_c.vie <= 100
    when 5 then v_lab >= 2 or p_c.vie <= 100
    when 10 then v_lab >= 2 or p_c.vie <= 100
    when 7 then v_lab >= 2 or p_c.vie <= 100
    when 9 then v_lab in (1, 2)
    when 3 then p_c.vie <= 150
    when 13 then p_c.vie <= 150
    when 12 then p_c.vie <= 150
    when 4 then p_c.vie <= 120
    when 6 then p_c.perte >= 30
    when 8 then p_c.num >= 3
    when 14 then p_c.vie <= 90
    else false end;
end $$;

-- Si la machine relance sa main : dès la manche 2, quand sa meilleure pose ne fait aucune combinaison.
create or replace function internal.main_veut_relancer(p_c internal.main_camp, p_a internal.main_camp) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p_c.chef, 0) = 1 and not coalesce(p_c.chef_fait, false) and coalesce(p_c.num, 0) >= 2
    and internal.main_combinaison_visee(p_c, p_a) = 0
$$;

-- L'échange de réserve de la machine (echangeDeLaMachine du moteur) : sa carte de la main la moins rare (hors piège, la
-- première à égalité) contre la plus rare de la réserve (hors piège, la première à égalité), si celle-ci est plus rare.
-- Rend les rangs (main, réserve) à partir de 0, ou null.
create or replace function internal.main_echange_de_la_machine(p_c internal.main_camp) returns integer[]
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_j integer := -1;
  v_k integer := -1;
  v_rj integer;
  v_rk integer;
  v_r integer;
  v_e integer;
  i integer;
begin
  if coalesce(p_c.reserve_faite, false) or coalesce(cardinality(p_c.reserve), 0) = 0 then return null; end if;
  for i in 1 .. coalesce(cardinality(p_c.main), 0) loop
    continue when coalesce(p_c.effets[p_c.main[i] + 1], 0) < 0;
    v_r := p_c.rars_e[p_c.main[i] + 1];
    if v_j < 0 or v_r < v_rj then v_j := i - 1; v_rj := v_r; end if;
  end loop;
  for i in 1 .. cardinality(p_c.reserve) loop
    select c.rar, c.effet into v_r, v_e from internal.main_cartes c where c.objet = p_c.reserve[i];
    continue when v_e is null or v_e < 0;
    if v_k < 0 or v_r > v_rk then v_k := i - 1; v_rk := v_r; end if;
  end loop;
  if v_j >= 0 and v_k >= 0 and v_rk > v_rj then return array[v_j, v_k]; end if;
  return null;
end $$;

-- Ce que la machine fait avant sa pose (avantLaPose du moteur) : la réserve à la première manche, la relance, la défausse,
-- le chef. Le hasard de la graine (le moteur et le duel entier). Rend le camp, la graine et le masque de sa défausse.
create or replace function internal.main_avant_la_pose(p_c internal.main_camp, p_a internal.main_camp, p_num integer, p_g bigint,
  out o_c internal.main_camp, out o_g bigint, out o_jete integer)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_e integer[] := internal.main_echange_de_la_machine(p_c);
  v_r record;
begin
  o_c := p_c;
  o_g := p_g;
  if v_e is not null and p_num = 1 then o_c := internal.main_echanger_reserve(o_c, v_e[1], v_e[2]); end if;
  if internal.main_veut_relancer(o_c, p_a) then
    v_r := internal.main_relancer(o_c, o_g);
    o_c := v_r.o_c;
    o_g := v_r.o_g;
  end if;
  o_jete := internal.main_choisir_defausse(o_c, p_a);
  if o_jete <> 0 then
    v_r := internal.main_defausser(o_c, o_jete, o_g);
    o_c := v_r.o_c;
    o_g := v_r.o_g;
  end if;
  if internal.main_veut_son_chef(o_c, p_a) then o_c.chef_manche := true; end if;
end $$;

-- La relance avec le hasard du serveur : la défausse mélangée par lui s'il le faut, puis internal.main_relancer tel quel.
create or replace function internal.main_relancer_au_hasard(p_c internal.main_camp, p_g bigint, p_manche integer, p_camp integer,
  out o_c internal.main_camp, out o_g bigint, out o_piochees integer[], out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_pris integer := 0;
  v_m record;
  v_r record;
  j integer;
begin
  for j in 0 .. coalesce(cardinality(p_c.otages), 0) / 3 - 1 loop
    if p_c.otages[j * 3 + 1] = any (p_c.main) then v_pris := v_pris + 1; end if;
  end loop;
  v_m := internal.main_remelanger(p_c, coalesce(cardinality(p_c.main), 0) - v_pris);
  v_r := internal.main_relancer(v_m.o_c, p_g);
  if v_r.o_g is distinct from p_g then raise exception 'la pioche a tiré dans la graine'; end if;
  o_c := v_r.o_c;
  o_g := v_r.o_g;
  o_piochees := v_r.o_piochees;
  o_melanges := internal.main_melange_json(p_manche, p_camp, v_m.o_pioche);
end $$;

-- Ce que la machine fait avant sa pose, avec le hasard du serveur (ses mélanges au journal). Rend aussi le masque de sa
-- défausse et les pioches mélangées.
create or replace function internal.main_avant_la_pose_au_hasard(p_c internal.main_camp, p_a internal.main_camp, p_num integer, p_g bigint, p_camp integer,
  out o_c internal.main_camp, out o_g bigint, out o_jete integer, out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_e integer[] := internal.main_echange_de_la_machine(p_c);
  v_r record;
begin
  o_c := p_c;
  o_g := p_g;
  o_melanges := '[]';
  if v_e is not null and p_num = 1 then o_c := internal.main_echanger_reserve(o_c, v_e[1], v_e[2]); end if;
  if internal.main_veut_relancer(o_c, p_a) then
    v_r := internal.main_relancer_au_hasard(o_c, o_g, p_num, p_camp);
    o_c := v_r.o_c;
    o_g := v_r.o_g;
    o_melanges := o_melanges || v_r.o_melanges;
  end if;
  o_jete := internal.main_choisir_defausse(o_c, p_a);
  if o_jete <> 0 then
    v_r := internal.main_defausser_au_hasard(o_c, o_jete, o_g, p_num, p_camp);
    o_c := v_r.o_c;
    o_g := v_r.o_g;
    o_melanges := o_melanges || v_r.o_melanges;
  end if;
  if internal.main_veut_son_chef(o_c, p_a) then o_c.chef_manche := true; end if;
end $$;

/* ---------- L'ouverture d'une manche avec le hasard du serveur ---------- */

-- Comme avant, la pioche de chacun comptée sans les cartes de moins du débarquement (internal.main_a_piocher).
create or replace function internal.main_ouvrir_au_hasard(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint, out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_m record;
  v_r record;
begin
  o_g := internal.main_graine_au_hasard();
  o_c0 := p_c0;
  o_c1 := p_c1;
  o_melanges := '[]';
  if p_num > 1 then
    v_m := internal.main_remelanger(o_c0, internal.main_a_piocher(o_c0, p_num));
    o_c0 := v_m.o_c;
    o_melanges := o_melanges || internal.main_melange_json(p_num, 0, v_m.o_pioche);
    v_m := internal.main_remelanger(o_c1, internal.main_a_piocher(o_c1, p_num));
    o_c1 := v_m.o_c;
    o_melanges := o_melanges || internal.main_melange_json(p_num, 1, v_m.o_pioche);
  end if;
  v_r := internal.main_debut_de_manche(o_c0, o_c1, p_num, o_g);
  if v_r.o_g is distinct from o_g then raise exception 'la pioche a tiré dans la graine'; end if;
  o_c0 := v_r.o_c0;
  o_c1 := v_r.o_c1;
end $$;

-- La machine joue contre toi : ouvre la manche p_num, puis ce qu'elle fait avant sa pose (réserve, relance, défausse, chef)
-- et sa pose, gardée face cachée.
create or replace function internal.main_ouvrir_contre_la_machine(p_cj internal.main_camp, p_cm internal.main_camp, p_num integer,
  out o_cj internal.main_camp, out o_cm internal.main_camp, out o_graine bigint, out o_g bigint, out o_jete integer, out o_pose integer,
  out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_o record;
  v_r record;
begin
  v_o := internal.main_ouvrir_au_hasard(p_cj, p_cm, p_num);
  o_cj := v_o.o_c0;
  o_cm := v_o.o_c1;
  o_graine := v_o.o_g;
  o_g := v_o.o_g;
  o_melanges := v_o.o_melanges;
  v_r := internal.main_avant_la_pose_au_hasard(o_cm, o_cj, p_num, o_g, 1);
  o_cm := v_r.o_c;
  o_g := v_r.o_g;
  o_jete := v_r.o_jete;
  o_melanges := o_melanges || v_r.o_melanges;
  v_r := internal.main_choisir(o_cm, o_cj, o_g);
  o_pose := v_r.o_mask;
  o_g := v_r.o_g;
end $$;

/* ---------- Un duel entier entre deux machines ---------- */

drop function if exists internal.main_duel_entier(text[], text[], integer[], integer[], bigint);
-- Un duel entier entre deux machines (duelEntier du moteur), avec le deck de chaque camp : doctrines, chefs, fétiches,
-- réserves. Rend les manches (défausses, poses, rapport), la graine où en est le hasard, et les deux camps sans leurs fiches.
create or replace function internal.main_duel_entier(p_paquet0 text[], p_paquet1 text[], p_machines integer[], p_familiers integer[], p_graine bigint,
  p_doctrines integer[] default array[0, 0], p_chefs integer[] default array[0, 0], p_fetiches text[] default array[null, null]::text[],
  p_reserve0 text[] default '{}', p_reserve1 text[] default '{}')
returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_r record;
  v_c0 internal.main_camp;
  v_c1 internal.main_camp;
  v_g bigint;
  v_num integer := 0;
  v_d0 integer;
  v_d1 integer;
  v_m0 integer;
  v_m1 integer;
  v_manches jsonb := '[]';
begin
  v_r := internal.main_nouveau_duel(p_paquet0, p_paquet1, p_machines, p_familiers, p_graine);
  v_c0 := internal.main_poser_le_deck(v_r.o_c0, p_doctrines[1], p_chefs[1], p_fetiches[1], p_reserve0);
  v_c1 := internal.main_poser_le_deck(v_r.o_c1, p_doctrines[2], p_chefs[2], p_fetiches[2], p_reserve1);
  v_g := v_r.o_g;
  loop
    v_num := v_num + 1;
    v_r := internal.main_debut_de_manche(v_c0, v_c1, v_num, v_g);
    v_c0 := v_r.o_c0;
    v_c1 := v_r.o_c1;
    v_g := v_r.o_g;
    v_r := internal.main_avant_la_pose(v_c0, v_c1, v_num, v_g);
    v_c0 := v_r.o_c;
    v_g := v_r.o_g;
    v_d0 := v_r.o_jete;
    v_r := internal.main_avant_la_pose(v_c1, v_c0, v_num, v_g);
    v_c1 := v_r.o_c;
    v_g := v_r.o_g;
    v_d1 := v_r.o_jete;
    v_r := internal.main_choisir(v_c0, v_c1, v_g);
    v_m0 := v_r.o_mask;
    v_g := v_r.o_g;
    v_r := internal.main_choisir(v_c1, v_c0, v_g);
    v_m1 := v_r.o_mask;
    v_g := v_r.o_g;
    v_r := internal.main_resoudre(v_c0, v_c1, v_num, array[v_m0, v_m1], v_g);
    v_c0 := v_r.o_c0;
    v_c1 := v_r.o_c1;
    v_g := v_r.o_g;
    v_manches := v_manches || jsonb_build_array(jsonb_build_object('defausses', jsonb_build_array(v_d0, v_d1), 'poses', jsonb_build_array(v_m0, v_m1), 'rapport', v_r.o_rapport));
    exit when v_r.o_rapport -> 'fini' <> 'null'::jsonb;
  end loop;
  return jsonb_build_object('manches', v_manches, 'graine', v_g, 'camps', jsonb_build_array(to_jsonb(v_c0) - 'cartes', to_jsonb(v_c1) - 'cartes'));
end $$;

/* ---------- Les boss du jour ---------- */

-- Le territoire en plus des boss, réglé de nouveau (scripts/essai-main-boss.ts) avec les règles de la version 3, le chef de
-- leur Gaulois unique et le nouveau paquet de départ. Bloc écrit par scripts/fabriquer-sql-main-boss.ts.
-- <main-boss> : écrit par scripts/fabriquer-sql-main-boss.ts ; ne pas modifier à la main.
insert into internal.main_boss (boss, rang, titre, theme, paquet, familier, territoire, niveau) values
  ('loup', 0, 'Le Loup gris', 'sauvage', array[
     'epee-courte', 'hache', 'coutelas', 'dague', 'gourdin', 'bois-cerf', 'chapeau-berger', 'bonnet-pompon',
     'cache-oreilles', 'veste-peau', 'manteau-fourrure', 'gilet-berger', 'gambison', 'bottes-fourrees', 'bottes-neige', 'chaussettes-trouees',
     'mocassins', 'braies-loup', 'pagne-fourrure', 'kilt-carreaux', 'braies-rapiecees']::text[],
   'loup-gris', -90, 'econome'),
  ('axolotl', 1, 'L''Axolotl du lagon', 'mer', array[
     'canne-peche', 'trident', 'fronde', 'lance', 'sceptre-bois-flotte', 'chapeau-pluie', 'chapeau-pecheur', 'bocal-poisson',
     'tricorne', 'vareuse-pecheur', 'pelerine-pluie', 'maillot-marin', 'gilet-sauvetage', 'bottes-pluie', 'bottes-pecheur', 'espadrilles',
     'bottes-lacees', 'pantalon-marin', 'braies-bleues', 'braies-retroussees', 'jupe-paille']::text[],
   'loutre-de-riviere', -15, 'econome'),
  ('automate', 2, 'L''Automate de bronze', 'bronze', array[
     'bouclier-bronze', 'epee-bronze', 'rondache-bronze', 'masse', 'casque-visiere', 'casque-crete', 'casque-cuir', 'casque-apparat',
     'cuirasse-bronze', 'plastron-cuir', 'gilet-cuir-cloute', 'cotte-mailles', 'bottes-bronze', 'bottes-eperons', 'bottes-ressorts', 'bottes-fer',
     'jambieres-bronze', 'cuissards', 'tonneau', 'braies-cuir']::text[],
   'automate-a-vapeur', 15, 'econome'),
  ('magma', 3, 'Le Gaulois de magma', 'forge', array[
     'torche', 'marteau-forgeron', 'marteau-guerre', 'epee-flamboyante', 'lanterne', 'lunettes-forgeron', 'candelabre-or', 'barrette-mineur',
     'cone', 'tablier-forgeron', 'armure-dragon', 'gilet-cuir-cloute', 'plastron-cuir', 'bottes-fer', 'bottes-ecarlates', 'bottes-soleil',
     'bottes-eperons', 'bleu-travail', 'braies-flammes', 'cuissards', 'braies-rouges']::text[],
   'salamandre-de-feu', 65, 'econome'),
  ('sanglier', 4, 'Le Sanglier têtu', 'cuisine', array[
     'saucisson', 'jambon', 'poele', 'rouleau-patisserie', 'louche', 'baton-marche', 'marmite', 'calot-boulanger',
     'passoire', 'barrette-mineur', 'tablier-boulanger', 'gilet-berger', 'pull-tricote', 'gilet-laine', 'bottes-cavalier', 'sabots-bois',
     'chaussons-laine', 'bottes', 'braies-cuir', 'jupe-laine', 'braies-bleues', 'pantalon-toile']::text[],
   'sanglier-des-chenaies', 70, 'econome'),
  ('squelette', 5, 'Le Squelette bonhomme', 'fete', array[
     'sucre-orge', 'balai', 'epee-bois', 'lanterne', 'citrouille', 'chapeau-fete', 'couronne-papier', 'dragon-fete',
     'armure-os', 'tunique-fete', 'deguisement-ours', 'costume-poulet', 'chaussettes-trouees', 'sabots-bois', 'souliers-boucle', 'pantoufles-lapin',
     'braies-fete', 'calecon-pois', 'braies-rapiecees', 'pantalon-bouffant']::text[],
   'feu-follet', -45, 'econome'),
  ('lezard', 6, 'Le Lézard des marais', 'mer', array[
     'fronde', 'lance', 'javelot', 'canne-peche', 'epee-courte', 'bandeau', 'chapeau-pluie', 'chapeau-pecheur',
     'casque-cuir', 'cuirasse-ecailles', 'vareuse-pecheur', 'pelerine-pluie', 'gilet-sauvetage', 'bottes-ecailles', 'bottes-pluie', 'bottes-pecheur',
     'sandales', 'jambieres-ecailles', 'pantalon-marin', 'braies-vertes', 'pagne-lin']::text[],
   'tortue-des-mares', -25, 'econome'),
  ('givre', 7, 'Le Gaulois de givre', 'neige', array[
     'epee-longue', 'hache-double', 'lance', 'fleau-armes', 'harpe-or', 'cache-oreilles', 'toque-fourrure', 'chapka',
     'couronne-givre', 'manteau-fourrure', 'manteau-hermine', 'gambison', 'plastron-cuir', 'bottes-fourrees', 'bottes-neige', 'patins-glace',
     'raquettes-neige', 'pagne-fourrure', 'cuissards', 'kilt-carreaux', 'braies-lacees']::text[],
   'hermine-blanche', 110, 'econome'),
  ('corbeau', 8, 'Le Corbeau moqueur', 'plumes', array[
     'plume-or', 'arc', 'arbalete', 'fronde', 'casque-plumet', 'toque-paon', 'nid-oiseau', 'capuche',
     'manteau-plumes', 'cape-capuche', 'cape-voyage', 'chemise', 'bottes-plumes', 'guetres', 'bottes-lacees', 'mocassins',
     'jupe-plumes', 'braies-courtes', 'braies-grises', 'braies']::text[],
   'corbeau-freux', -75, 'econome'),
  ('ovni', 9, 'Le Visiteur des étoiles', 'fusee', array[
     'lance-patates', 'telecommande-de-tir', 'parapluie', 'rateau', 'soucoupe-curieuse', 'ogive', 'abat-jour', 'entonnoir',
     'nuage-orage', 'tunique-etoilee', 'cape-etoilee', 'blouse-peintre', 'chemise-jabot', 'bottes-ressorts', 'espadrilles', 'guetres',
     'chaussures-marche', 'calecon-pois', 'pantalon-bouffant', 'braies-bicolores', 'braies-losanges']::text[],
   'hibou-de-cristal', 70, 'econome'),
  ('dragon', 10, 'Le Dragon rouge', 'or', array[
     'epee-or', 'torche', 'epee-flamboyante', 'hache-double', 'casque-or', 'heaume', 'casque', 'dragon-fete',
     'armure-dragon', 'cotte-mailles', 'plastron-fer', 'tunique-brodee', 'bottes-ecarlates', 'bottes-eperons', 'bottes-ecailles', 'bottes-cavalier',
     'braies-flammes', 'braies-rouges', 'cuissards', 'jambieres-fer']::text[],
   'phenix', 105, 'econome')
on conflict (boss) do update set rang = excluded.rang, titre = excluded.titre, theme = excluded.theme, paquet = excluded.paquet,
  familier = excluded.familier, territoire = excluded.territoire, niveau = excluded.niveau;
-- </main-boss>

/* ---------- Le deck des membres ---------- */

-- Le deck de chaque paquet d'un compte (0 : le paquet de départ ; 1 à 3 : un paquet enregistré) : sa doctrine, son chef, sa
-- fétiche et sa réserve. Réglé à part du paquet (public.regler_deck_main_gaulois) ; relu et vérifié à chaque partie.
create table if not exists internal.main_decks (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  numero integer not null check (numero between 0 and 3),
  doctrine integer not null default 0 check (doctrine between 0 and 6),
  chef integer not null default 0 check (chef between 0 and 14),
  fetiche text,
  reserve text[] not null default '{}' check (cardinality(reserve) <= 3),
  maj_le timestamptz not null default now(),
  primary key (user_id, numero)
);
alter table internal.main_decks enable row level security;
revoke all on table internal.main_decks from public, anon, authenticated;

-- Le deck joué dans une partie (doctrine, chef, fétiche, réserve, tel que vérifié au début) et la carte de la main d'en face
-- que voit l'espion à cette manche (sa place dans le paquet de la machine, -1 : aucune).
alter table internal.main_parties add column if not exists deck jsonb;
alter table internal.main_parties add column if not exists vue integer not null default -1;

-- Le Gaulois unique (modèle) qui porte chaque chef, du chef 4 au chef 14 (MODELES_DES_CHEFS de regles.ts) ; les chefs 1 à 3
-- sont à tout Gaulois.
create or replace function internal.main_modeles_des_chefs() returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select array['lezard', 'dragon', 'axolotl', 'magma', 'givre', 'sanglier', 'loup', 'corbeau', 'ovni', 'automate', 'squelette']::text[]
$$;

-- Les chefs qu'un compte peut prendre : les trois de tout Gaulois, puis celui de chaque Gaulois unique qu'il a.
create or replace function internal.main_chefs_permis(p_uid uuid) returns integer[]
language sql stable security definer set search_path = public, pg_temp as $$
  select array[1, 2, 3] || coalesce((
    select array_agg(m.o + 3 order by m.o) from unnest(internal.main_modeles_des_chefs()) with ordinality as m(modele, o)
    where exists (select 1 from internal.gaulois_modeles g where g.user_id = p_uid and g.modele = m.modele)), '{}')
$$;

-- Le chef d'un boss du jour : celui de son Gaulois unique (le boss porte le nom de son modèle), sinon aucun ; le corbeau n'en
-- a pas (son augure, qui montre la main d'en face, ne sert qu'à un joueur).
create or replace function internal.main_chef_du_boss(p_boss text) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case when p_boss = 'corbeau' then 0 else coalesce(array_position(internal.main_modeles_des_chefs(), p_boss) + 3, 0) end
$$;

-- Pourquoi le deck d'un paquet est refusé (refusDuDeck de regles.ts, mêmes mots), null s'il est bon : la doctrine et le chef
-- connus ; la fétiche, une carte du paquet qui n'est pas un piège ; la réserve, trois cartes au plus, chacune hors du paquet et
-- une seule fois, et trois légendaires, de saison ou divines au plus, réserve comprise.
create or replace function internal.main_refus_du_deck(p_paquet text[], p_doctrine integer, p_chef integer, p_fetiche text, p_reserve text[]) returns text
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_effet integer;
  v_rares integer;
  v_x text;
  v_vues text[] := '{}';
  v_rar integer;
begin
  if p_doctrine is null or p_doctrine not between 0 and 6 then return 'Doctrine inconnue.'; end if;
  if p_chef is null or p_chef not between 0 and 14 then return 'Chef inconnu.'; end if;
  if p_fetiche is not null then
    select c.effet into v_effet from internal.main_cartes c where c.objet = p_fetiche;
    if v_effet is null or not (p_fetiche = any (coalesce(p_paquet, '{}'::text[]))) then return 'La fétiche est une carte du paquet.'; end if;
    if v_effet < 0 then return 'Un piège ne peut pas être fétiche.'; end if;
  end if;
  if coalesce(cardinality(p_reserve), 0) > 3 then return '3 cartes au plus dans la réserve.'; end if;
  select count(*) into v_rares from unnest(coalesce(p_paquet, '{}'::text[])) x join internal.main_cartes c on c.objet = x where c.rar >= 5;
  foreach v_x in array coalesce(p_reserve, '{}'::text[]) loop
    select c.rar into v_rar from internal.main_cartes c where c.objet = v_x;
    if v_rar is null then return 'Carte inconnue : ' || coalesce(v_x, ''); end if;
    if v_x = any (coalesce(p_paquet, '{}'::text[])) or v_x = any (v_vues) then return 'Une carte de la réserve est hors du paquet, une seule fois.'; end if;
    v_vues := v_vues || v_x;
    if v_rar >= 5 then v_rares := v_rares + 1; end if;
  end loop;
  if v_rares > 3 then return '3 cartes légendaires, de saison ou divines au plus, réserve comprise.'; end if;
  return null;
end $$;

-- Pourquoi ce compte ne peut pas jouer ce deck avec ce paquet, ou null : 'deck_refuse' (les règles du deck),
-- 'chef_non_possede' (le chef d'un Gaulois unique qu'il n'a pas) ou 'reserve_non_possedee' (une carte de la réserve qui
-- n'est pas de base et qu'il n'a pas dans sa garde-robe).
create or replace function internal.main_refus_du_deck_de(p_uid uuid, p_paquet text[], p_doctrine integer, p_chef integer, p_fetiche text, p_reserve text[])
returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if internal.main_refus_du_deck(p_paquet, p_doctrine, p_chef, p_fetiche, p_reserve) is not null then return 'deck_refuse'; end if;
  if p_chef > 0 and not (p_chef = any (internal.main_chefs_permis(p_uid))) then return 'chef_non_possede'; end if;
  if exists (
    select 1 from unnest(coalesce(p_reserve, '{}'::text[])) as x(objet) join internal.duel_cartes c on c.objet = x.objet
    where c.rarete <> 'base' and not exists (
      select 1 from internal.gaulois_inventaire i where i.user_id = p_uid and i.emplacement = c.emplacement and i.objet = c.objet and i.quantite >= 1)
  ) then
    return 'reserve_non_possedee';
  end if;
  return null;
end $$;

-- Le deck que joue un compte avec le paquet p_numero (ses cartes p_paquet) : celui qu'il a réglé, ce qui ne se joue plus
-- retiré (un chef qu'il n'a plus, une fétiche sortie du paquet, une carte de réserve entrée dans le paquet ou plus à lui),
-- sinon aucun. Rend { doctrine, chef, fetiche, reserve }.
create or replace function internal.main_deck_pour(p_uid uuid, p_numero integer, p_paquet text[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_d internal.main_decks%rowtype;
  v_chef integer := 0;
  v_fetiche text;
  v_reserve text[] := '{}';
  v_x text;
begin
  select * into v_d from internal.main_decks d where d.user_id = p_uid and d.numero = p_numero;
  if not found then return jsonb_build_object('doctrine', 0, 'chef', 0, 'fetiche', null, 'reserve', '[]'::jsonb); end if;
  if v_d.chef = 0 or v_d.chef = any (internal.main_chefs_permis(p_uid)) then v_chef := v_d.chef; end if;
  if internal.main_refus_du_deck(p_paquet, 0, 0, v_d.fetiche, '{}') is null then v_fetiche := v_d.fetiche; end if;
  foreach v_x in array v_d.reserve loop
    if internal.main_refus_du_deck_de(p_uid, p_paquet, 0, 0, null, v_reserve || v_x) is null then v_reserve := v_reserve || v_x; end if;
  end loop;
  return jsonb_build_object('doctrine', v_d.doctrine, 'chef', v_chef, 'fetiche', v_fetiche, 'reserve', to_jsonb(v_reserve));
end $$;

-- Les decks réglés d'un compte, pour l'écran (DeckDeLaMain du contrat), avec la raison qui empêche de jouer chacun tel quel.
create or replace function internal.main_decks_json(p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero', d.numero, 'doctrine', d.doctrine, 'chef', d.chef, 'fetiche', d.fetiche,
      'reserve', to_jsonb(d.reserve), 'maj_le', d.maj_le) order by d.numero), '[]'::jsonb)
  from internal.main_decks d where d.user_id = p_uid
$$;

-- Le camp d'un joueur avec son deck posé.
create or replace function internal.main_camp_avec_le_deck(p_c internal.main_camp, p_deck jsonb) returns internal.main_camp
language sql stable set search_path = public, pg_temp as $$
  select internal.main_poser_le_deck(p_c, coalesce((p_deck ->> 'doctrine')::integer, 0), coalesce((p_deck ->> 'chef')::integer, 0),
    p_deck ->> 'fetiche', coalesce(array(select jsonb_array_elements_text(coalesce(p_deck -> 'reserve', '[]'::jsonb))), '{}'))
$$;

/* ---------- Ce que l'écran voit de la version 3 ---------- */

-- Le deck et l'état de la version 3 d'un camp, pour l'écran, avec les noms du moteur (Camp de moteur.ts) : la doctrine, le
-- chef (s'il a servi, s'il joue cette manche), les pièges armés, les poses de chaque carte par son nom, les manches perdues
-- d'affilée, le dernier souffle, l'armure de bronze, les cartes prises, la réserve servie. Pour l'autre camp (p_cache), son
-- chef de la manche et ses pièges armés restent cachés (seulement leur nombre).
create or replace function internal.main_v3_json(p_c internal.main_camp, p_cache boolean) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'doctrine', coalesce(p_c.doctrine, 0), 'chef', coalesce(p_c.chef, 0), 'chefFait', coalesce(p_c.chef_fait, false),
    'chefCetteManche', case when p_cache then false else coalesce(p_c.chef_manche, false) end,
    'armes', coalesce((select jsonb_agg(case when p_cache then jsonb_build_object('place', -1, 'sorte', -1, 'depuis', 0)
        else jsonb_build_object('place', p_c.armes[g * 3 + 1], 'sorte', p_c.armes[g * 3 + 2], 'depuis', p_c.armes[g * 3 + 3]) end order by g)
      from generate_series(0, coalesce(cardinality(p_c.armes), 0) / 3 - 1) g), '[]'::jsonb),
    'poseesId', case when p_cache then '{}'::jsonb else coalesce((select jsonb_object_agg(x.objet, x.n) from (
        select distinct c.objet, p_c.posees[g + 1] as n
        from generate_series(0, coalesce(cardinality(p_c.cartes), 0) / 28 - 1) g
        join internal.main_cartes c on c.rang = p_c.cartes[g * 28 + 1]
        where coalesce(p_c.posees[g + 1], 0) > 0) x), '{}'::jsonb) end,
    'serieP', coalesce(p_c.serie_p, 0), 'souffle', case when p_cache then 0 else coalesce(p_c.souffle, 0) end, 'automate', coalesce(p_c.automate, 0),
    'otages', coalesce((select jsonb_agg(jsonb_build_object('place', p_c.otages[g * 3 + 1], 'origine', p_c.otages[g * 3 + 2], 'depuis', p_c.otages[g * 3 + 3]) order by g)
      from generate_series(0, coalesce(cardinality(p_c.otages), 0) / 3 - 1) g), '[]'::jsonb),
    'reserveFaite', coalesce(p_c.reserve_faite, false), 'piocheMoins', coalesce(p_c.pioche_moins, 0), 'sansDefausse', coalesce(p_c.sans_defausse, false))
$$;

-- Les cartes de la main d'en face que voit le joueur : toute sa main (sans sa pose) sous l'augure du corbeau, sinon la carte
-- de l'espion (p_vue) si elle y est encore.
create or replace function internal.main_vues(p_cj internal.main_camp, p_cm internal.main_camp, p_pose integer, p_vue integer) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select case
    when coalesce(p_cj.chef_manche, false) and p_cj.chef = 11 then coalesce((
      select jsonb_agg(c.objet order by m.o) from unnest(coalesce(p_cm.main, '{}'::integer[])) with ordinality m(p, o)
      join internal.main_cartes c on c.rang = p_cm.cartes[m.p * 28 + 1]
      where (coalesce(p_pose, 0) & (1 << (m.o::integer - 1))) = 0), '[]'::jsonb)
    when coalesce(p_cj.doctrine, 0) = 4 and p_vue >= 0 and exists (
      select 1 from unnest(coalesce(p_cm.main, '{}'::integer[])) with ordinality m(p, o) where m.p = p_vue and (coalesce(p_pose, 0) & (1 << (m.o::integer - 1))) = 0)
      then (select jsonb_build_array(c.objet) from internal.main_cartes c where c.rang = p_cm.cartes[p_vue * 28 + 1])
    else '[]'::jsonb end
$$;

-- La carte que l'espion voit à l'ouverture d'une manche : une carte de la main de la machine hors de sa pose, tirée par le
-- serveur (-1 sans espion ou sans carte).
create or replace function internal.main_vue_au_hasard(p_cj internal.main_camp, p_cm internal.main_camp, p_pose integer) returns integer
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_libres integer[];
begin
  if coalesce(p_cj.doctrine, 0) <> 4 then return -1; end if;
  select coalesce(array_agg(m.p order by m.o), '{}') into v_libres from unnest(coalesce(p_cm.main, '{}'::integer[])) with ordinality m(p, o)
  where (coalesce(p_pose, 0) & (1 << (m.o::integer - 1))) = 0;
  if cardinality(v_libres) = 0 then return -1; end if;
  return v_libres[1 + least(cardinality(v_libres) - 1, floor(internal.village_hasard() * cardinality(v_libres))::integer)];
end $$;

-- Une partie, pour l'écran (PartieDeLaMain du contrat) : comme avant, les cartes de chaque place lues dans les camps (celles
-- prises au débarquement et entrées de la réserve comprises), et la version 3 : ton deck, ta réserve, ta fétiche, l'état de
-- chaque camp (internal.main_v3_json), les cartes d'en face que tu vois.
create or replace function internal.main_partie_json(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'partie', d.id,
    'contre', d.contre,
    'niveau', d.niveau,
    'numero', d.numero,
    'compte', d.compte,
    'manche', d.manche,
    'fini', d.fini,
    'verdict', d.verdict,
    'abandon', d.abandon,
    'commence_le', d.commence_le,
    'joue_le', d.joue_le,
    'fini_le', d.fini_le,
    'moi', internal.main_camp_public(d.camp_joueur) || jsonb_build_object(
      'paquet', to_jsonb(internal.main_ids(d.camp_joueur)),
      'familier', d.familier,
      'main', to_jsonb(coalesce((d.camp_joueur).main, '{}')),
      'defausse', to_jsonb(coalesce((d.camp_joueur).defausse, '{}')),
      'jetees', internal.main_nombre(d.jete_joueur),
      'v3', internal.main_v3_json(d.camp_joueur, false),
      'reserve', to_jsonb(coalesce((d.camp_joueur).reserve, '{}')),
      'fetiche', d.deck ->> 'fetiche'),
    'machine', internal.main_camp_public(d.camp_machine) || jsonb_build_object(
      'familier', to_jsonb(d.familier_machine),
      'main', coalesce(cardinality((d.camp_machine).main), 0),
      'defausse', coalesce(cardinality((d.camp_machine).defausse), 0),
      'jetees', case when d.fini then 0 else internal.main_nombre(d.jete_machine) end,
      'posees', case when d.fini then 0 else internal.main_nombre(d.pose_machine) end,
      'v3', internal.main_v3_json(d.camp_machine, not d.fini),
      'vues', case when d.fini then '[]'::jsonb else internal.main_vues(d.camp_joueur, d.camp_machine, d.pose_machine, d.vue) end),
    'manches', coalesce((
      select jsonb_agg(jsonb_build_object(
          'jetees', jsonb_build_array(internal.main_nombre((m -> 'defausses' ->> 0)::integer), internal.main_nombre((m -> 'defausses' ->> 1)::integer)),
          'cartes', jsonb_build_array(
            (select coalesce(jsonb_agg(ij.ids[x.p::integer + 1] order by x.o), '[]'::jsonb)
             from jsonb_array_elements_text(m -> 'rapport' -> 'poses' -> 0) with ordinality as x(p, o)),
            (select coalesce(jsonb_agg(im.ids[x.p::integer + 1] order by x.o), '[]'::jsonb)
             from jsonb_array_elements_text(m -> 'rapport' -> 'poses' -> 1) with ordinality as x(p, o))),
          'rapport', m -> 'rapport') order by e.i)
      from jsonb_array_elements(d.manches) with ordinality as e(m, i)), '[]'::jsonb))
  from internal.main_parties d
  cross join lateral (select internal.main_ids(d.camp_joueur) as ids) ij
  cross join lateral (select internal.main_ids(d.camp_machine) as ids) im
  where d.id = p_id
$$;

/* ---------- Pour les membres ---------- */

-- Tout l'écran de « La main de Gaulois » (EtatDeLaMain du contrat) : comme avant, plus les decks réglés et les chefs permis.
create or replace function public.get_main_gaulois() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    return jsonb_build_object(
      'ok', true,
      'ouvert', coalesce((select o.ouvert from internal.main_ouverte o where o.id), false),
      'version', internal.main_version(),
      'collection', coalesce((
        select jsonb_agg(c.objet order by c.rang) from internal.duel_cartes c
        where c.rarete = 'base' or exists (
          select 1 from internal.gaulois_inventaire i where i.user_id = v_uid and i.emplacement = c.emplacement and i.objet = c.objet and i.quantite >= 1)
      ), '[]'::jsonb),
      'familiers', coalesce((
        select jsonb_agg(f.familier order by f.familier) from internal.gaulois_familiers f
        where f.user_id = v_uid and internal.main_familier(f.familier) is not null
      ), '[]'::jsonb),
      'depart', jsonb_build_object('cartes', to_jsonb(internal.main_paquet_de_depart()), 'familier', internal.main_familier_du_depart(v_uid)),
      'paquets', internal.main_paquets_json(v_uid),
      'decks', internal.main_decks_json(v_uid),
      'chefs', to_jsonb(internal.main_chefs_permis(v_uid)),
      'partie', (select internal.main_partie_json(d.id) from internal.main_parties d where d.user_id = v_uid and not d.fini),
      'derniere', (select internal.main_partie_json(d.id) from internal.main_parties d where d.user_id = v_uid and d.fini order by d.fini_le desc, d.id desc limit 1),
      'bilan', (
        select jsonb_build_object(
          'victoires', count(*) filter (where d.verdict = 1),
          'defaites', count(*) filter (where d.verdict = -1),
          'egalites', count(*) filter (where d.verdict = 0),
          'abandons', count(*) filter (where d.abandon))
        from internal.main_parties d where d.user_id = v_uid and d.fini)
    );
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Règle le deck du paquet p_numero (0 : le paquet de départ ; 1 à 3 : un paquet enregistré) : sa doctrine, son chef, sa
-- fétiche (null : aucune) et sa réserve (jusqu'à 3 noms d'objets), un deck que le compte peut jouer avec ce paquet.
create or replace function public.regler_deck_main_gaulois(p_numero integer, p_doctrine integer, p_chef integer, p_fetiche text, p_reserve text[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_paquet text[];
  v_reserve text[] := coalesce(p_reserve, '{}');
  v_refus text;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    if p_numero is null or p_numero not between 0 and 3 or char_length(coalesce(p_fetiche, '')) > 64 or cardinality(v_reserve) > 3
      or exists (select 1 from unnest(v_reserve) x where x is null or char_length(x) > 64) then
      perform internal.fail('invalid_request');
    end if;
    if p_numero = 0 then
      v_paquet := internal.main_paquet_de_depart();
    else
      select p.cartes into v_paquet from internal.main_paquets p where p.user_id = v_uid and p.numero = p_numero;
      if not found then perform internal.fail('paquet_inconnu'); end if;
    end if;
    v_refus := internal.main_refus_du_deck(v_paquet, p_doctrine, p_chef, p_fetiche, v_reserve);
    if v_refus is not null then perform internal.fail('deck_refuse', jsonb_build_object('raison', v_refus)); end if;
    v_refus := internal.main_refus_du_deck_de(v_uid, v_paquet, p_doctrine, p_chef, p_fetiche, v_reserve);
    if v_refus is not null then perform internal.fail(v_refus); end if;
    insert into internal.main_decks as d (user_id, numero, doctrine, chef, fetiche, reserve)
    values (v_uid, p_numero, p_doctrine, p_chef, p_fetiche, v_reserve)
    on conflict (user_id, numero) do update set doctrine = excluded.doctrine, chef = excluded.chef, fetiche = excluded.fetiche,
      reserve = excluded.reserve, maj_le = now();
    return jsonb_build_object('ok', true, 'decks', internal.main_decks_json(v_uid));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Une partie contre la machine (comme avant), avec ton deck : celui du paquet joué, vérifié (internal.main_deck_pour).
create or replace function public.commencer_main_gaulois(p_niveau text, p_numero integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_machine integer := internal.main_machine_du_niveau(p_niveau);
  v_paquet text[];
  v_familier text;
  v_refus text;
  v_pm text[];
  v_fm integer[];
  v_n record;
  v_deck jsonb;
  v_c0 internal.main_camp;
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
    if v_machine is null or p_numero is null or p_numero not between 0 and 3 then perform internal.fail('invalid_request'); end if;
    if p_numero = 0 then
      v_paquet := internal.main_paquet_de_depart();
      v_familier := internal.main_familier_du_depart(v_uid);
    else
      select p.cartes, p.familier into v_paquet, v_familier from internal.main_paquets p where p.user_id = v_uid and p.numero = p_numero;
      if not found then perform internal.fail('paquet_inconnu'); end if;
      v_refus := internal.main_refus_du_paquet_de(v_uid, v_paquet, v_familier);
      if v_refus is not null then perform internal.fail(v_refus); end if;
    end if;
    v_deck := internal.main_deck_pour(v_uid, p_numero, v_paquet);
    v_pm := internal.main_paquet_modeste_au_hasard();
    v_fm := array[least(4, floor(internal.village_hasard() * 5)::integer), least(1, floor(internal.village_hasard() * 2)::integer)];
    v_n := internal.main_nouveau_duel_au_hasard(v_paquet, v_pm, array[-1, v_machine], coalesce(internal.main_familier(v_familier), array[-1, 0]) || v_fm);
    v_c0 := internal.main_camp_avec_le_deck(v_n.o_c0, v_deck);
    v_o := internal.main_ouvrir_contre_la_machine(v_c0, v_n.o_c1, 1);
    insert into internal.main_parties (user_id, niveau, numero, paquet, familier, paquet_machine, familier_machine, compte, jour,
      camp_joueur, camp_machine, graine_depart, graine, jete_machine, pose_machine, melanges, graines, deck, vue)
    values (v_uid, p_niveau, p_numero, v_paquet, v_familier, v_pm, v_fm,
      coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) and not internal.duel_en_essai(v_uid),
      internal.duel_jour(now()), v_o.o_cj, v_o.o_cm, v_o.o_graine, v_o.o_g, v_o.o_jete, v_o.o_pose, v_n.o_melanges || v_o.o_melanges,
      array[v_o.o_graine], v_deck, internal.main_vue_au_hasard(v_o.o_cj, v_o.o_cm, v_o.o_pose))
    returning id into v_id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_id));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Le boss du jour (comme avant), avec ton deck, et le boss joue le chef de son Gaulois unique.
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
  v_deck jsonb;
  v_c0 internal.main_camp;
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
    v_deck := internal.main_deck_pour(v_uid, p_numero, v_paquet);
    v_fm := internal.main_familier(v_boss.familier);
    v_n := internal.main_nouveau_duel_au_hasard(v_paquet, v_boss.paquet, array[-1, internal.main_machine_du_niveau(v_boss.niveau)],
      coalesce(internal.main_familier(v_familier), array[-1, 0]) || v_fm);
    v_c0 := internal.main_camp_avec_le_deck(v_n.o_c0, v_deck);
    -- le territoire en plus du boss, avant la première manche, comme le familier de la ferme ; et le chef de son Gaulois
    v_c1 := internal.main_poser_le_deck(v_n.o_c1, 0, internal.main_chef_du_boss(v_boss.boss), null, '{}');
    v_c1.vie := v_c1.vie + v_boss.territoire;
    v_c1.vie_max := v_c1.vie_max + v_boss.territoire;
    v_o := internal.main_ouvrir_contre_la_machine(v_c0, v_c1, 1);
    insert into internal.main_parties (user_id, niveau, numero, paquet, familier, paquet_machine, familier_machine, compte, jour,
      camp_joueur, camp_machine, graine_depart, graine, jete_machine, pose_machine, melanges, graines, boss, deck, vue)
    values (v_uid, v_boss.niveau, p_numero, v_paquet, v_familier, v_boss.paquet, v_fm,
      coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) and not internal.duel_en_essai(v_uid),
      internal.duel_jour(now()), v_o.o_cj, v_o.o_cm, v_o.o_graine, v_o.o_g, v_o.o_jete, v_o.o_pose, v_n.o_melanges || v_o.o_melanges,
      array[v_o.o_graine], v_boss.boss, v_deck, internal.main_vue_au_hasard(v_o.o_cj, v_o.o_cm, v_o.o_pose))
    returning id into v_id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_id), 'boss', v_boss.boss);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta pose de la manche (comme avant) ; à l'ouverture de la manche suivante, l'espion voit une carte de la machine.
create or replace function public.poser_main_gaulois(p_partie bigint, p_manche integer, p_places integer[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_d internal.main_parties%rowtype;
  v_mask integer;
  v_refus text;
  v_r record;
  v_o record;
  v_manches jsonb;
  v_gagnant integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    v_d := internal.main_partie_a_jouer(v_uid, p_partie, p_manche);
    v_mask := internal.main_masque((v_d.camp_joueur).main, p_places);
    if v_mask is null then perform internal.fail('cartes_invalides'); end if;
    v_refus := internal.main_refus_de_la_pose(v_d.camp_joueur, v_mask);
    if v_refus is not null then perform internal.fail('pose_refusee', jsonb_build_object('raison', v_refus)); end if;
    v_r := internal.main_resoudre(v_d.camp_joueur, v_d.camp_machine, v_d.manche, array[v_mask, v_d.pose_machine], v_d.graine);
    v_manches := v_d.manches || jsonb_build_array(jsonb_build_object(
      'defausses', jsonb_build_array(v_d.jete_joueur, v_d.jete_machine), 'poses', jsonb_build_array(v_mask, v_d.pose_machine), 'rapport', v_r.o_rapport));
    if v_r.o_rapport -> 'fini' <> 'null'::jsonb then
      update internal.main_parties d
      set camp_joueur = v_r.o_c0, camp_machine = v_r.o_c1, graine = v_r.o_g, manches = v_manches, joue_le = now(), vue = -1
      where d.id = v_d.id;
      v_gagnant := (v_r.o_rapport -> 'fini' ->> 'gagnant')::integer;
      perform internal.main_finir(v_d.id, case v_gagnant when 0 then 1 when 1 then -1 else 0 end, false);
    else
      v_o := internal.main_ouvrir_contre_la_machine(v_r.o_c0, v_r.o_c1, v_d.manche + 1);
      update internal.main_parties d
      set camp_joueur = v_o.o_cj, camp_machine = v_o.o_cm, graine = v_o.o_g, manches = v_manches, manche = v_d.manche + 1,
        jete_joueur = 0, jete_machine = v_o.o_jete, pose_machine = v_o.o_pose, melanges = d.melanges || v_o.o_melanges,
        graines = d.graines || v_o.o_graine, joue_le = now(), vue = internal.main_vue_au_hasard(v_o.o_cj, v_o.o_cm, v_o.o_pose)
      where d.id = v_d.id;
    end if;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_d.id));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ton chef, à la manche p_manche, avant ta pose : la relance jette toute ta main et en pioche autant (tout de suite) ; un
-- autre chef se prépare pour la pose de cette manche, ou se retire (un second appel), sauf l'augure, qui a déjà montré la
-- main d'en face. Une fois par duel.
create or replace function public.jouer_chef_main_gaulois(p_partie bigint, p_manche integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_d internal.main_parties%rowtype;
  v_c internal.main_camp;
  v_r record;
  v_piochees integer[];
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    v_d := internal.main_partie_a_jouer(v_uid, p_partie, p_manche);
    v_c := internal.main_camp_v3(v_d.camp_joueur, v_d.manche);
    -- l'augure du corbeau montre la main d'en face : une fois préparé, il ne se retire plus
    if v_c.chef = 0 or v_c.chef_fait or (v_c.chef = 11 and v_c.chef_manche) then perform internal.fail('chef_refuse'); end if;
    if v_c.chef = 1 then
      v_r := internal.main_relancer_au_hasard(v_c, v_d.graine, v_d.manche, 0);
      v_piochees := v_r.o_piochees;
      update internal.main_parties d
      set camp_joueur = v_r.o_c, graine = v_r.o_g, melanges = d.melanges || v_r.o_melanges, joue_le = now()
      where d.id = v_d.id;
    else
      v_c.chef_manche := not v_c.chef_manche;
      update internal.main_parties d set camp_joueur = v_c, joue_le = now() where d.id = v_d.id;
    end if;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_d.id)) || case when v_piochees is null then '{}'::jsonb
      else jsonb_build_object('piochees', to_jsonb(v_piochees)) end;
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta réserve, une fois par duel, à la manche p_manche : la carte de ta main à la place p_place du paquet contre la carte de
-- rang p_k (0 à 2) de ta réserve. Rend aussi la place de la carte entrée.
create or replace function public.echanger_reserve_main_gaulois(p_partie bigint, p_manche integer, p_place integer, p_k integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_d internal.main_parties%rowtype;
  v_c internal.main_camp;
  v_j integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.village_verrou(v_uid);
    perform internal.main_abandonner_les_vieilles(v_uid);
    v_d := internal.main_partie_a_jouer(v_uid, p_partie, p_manche);
    v_c := internal.main_camp_v3(v_d.camp_joueur, v_d.manche);
    v_j := array_position(v_c.main, p_place);
    if p_place is null or v_j is null or p_k is null then perform internal.fail('cartes_invalides'); end if;
    if v_c.reserve_faite or p_k not between 0 and coalesce(cardinality(v_c.reserve), 0) - 1
      or exists (select 1 from generate_series(0, coalesce(cardinality(v_c.otages), 0) / 3 - 1) g where v_c.otages[g * 3 + 1] = p_place) then
      perform internal.fail('reserve_refusee');
    end if;
    v_c := internal.main_echanger_reserve(v_c, v_j - 1, p_k);
    update internal.main_parties d set camp_joueur = v_c, joue_le = now() where d.id = v_d.id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_d.id), 'nouvelle', cardinality(v_c.cartes) / 28 - 1);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les cartes des poses, lues dans les camps ---------- */

-- Les cartes posées se lisent par les places des camps, celles prises au débarquement et entrées de la réserve comprises :
-- les trois fonctions qui les lisaient dans le paquet du début, reprises telles quelles sinon.
create or replace function internal.main_match_vu(p_id bigint, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'match', m.id,
    'mise', m.mise,
    'essai', m.essai,
    'compte', m.compte,
    -- Ton camp dans le moteur (0 : tu attendais ; 1 : tu as rejoint) : celui des rapports des manches.
    'cote', case when x.moi_a then 0 else 1 end,
    'adversaire', case when m.essai then null when x.moi_a then internal.duel_gaulois_json(m.joueur_b) else internal.duel_gaulois_json(m.joueur_a) end,
    'manche', m.manche,
    'ouverte_le', m.ouverte_le,
    'limite', m.limite,
    'fini', m.fini,
    'verdict', case when m.verdict is null then null when x.moi_a then m.verdict else -m.verdict end,
    'fin', m.fin,
    'gain', case when not m.fini or m.essai or m.mise = 0 then null
      when m.verdict = 0 then m.mise
      when (m.verdict = 1) = x.moi_a then coalesce(m.gain, 0)
      else 0 end,
    'cagnotte', m.cagnotte,
    -- Le jeton que ce match t'a donné (null : aucun) ; `verse` : ses statères sont dans ton solde.
    'jeton', (select jsonb_build_object('stateres', internal.main_jeton_stateres(), 'verse', j.verse_le is not null)
      from internal.main_jetons j where j.user_id = p_uid and j.ref = 'main/salle/' || m.id),
    'commence_le', m.commence_le,
    'fini_le', m.fini_le,
    'moi', internal.main_camp_public(x.mon_camp) || jsonb_build_object(
      'numero', case when x.moi_a then m.numero_a else m.numero_b end,
      'paquet', to_jsonb(internal.main_ids(x.mon_camp)),
      'familier', case when x.moi_a then m.familier_a else m.familier_b end,
      'main', to_jsonb(coalesce((x.mon_camp).main, '{}')),
      'defausse', to_jsonb(coalesce((x.mon_camp).defausse, '{}')),
      'jetees', internal.main_nombre(x.mon_jete),
      'pose', case when x.ma_pose is null then null else to_jsonb(internal.main_places_du_masque((x.mon_camp).main, x.ma_pose)) end),
    'autre', internal.main_camp_public(x.son_camp) || jsonb_build_object(
      'familier', case when x.moi_a then m.familier_b else m.familier_a end,
      'main', coalesce(cardinality((x.son_camp).main), 0),
      'defausse', coalesce(cardinality((x.son_camp).defausse), 0),
      'jetees', case when m.fini then 0 else internal.main_nombre(x.son_jete) end,
      'posees', case when m.fini or x.sa_pose is null then 0 else internal.main_nombre(x.sa_pose) end),
    'manches', coalesce((
      select jsonb_agg(jsonb_build_object(
          'jetees', jsonb_build_array(internal.main_nombre((e.v -> 'defausses' ->> 0)::integer), internal.main_nombre((e.v -> 'defausses' ->> 1)::integer)),
          'cartes', jsonb_build_array(
            (select coalesce(jsonb_agg(ia.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 0) with ordinality as p(p, o)),
            (select coalesce(jsonb_agg(ib.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 1) with ordinality as p(p, o))),
          'rapport', e.v -> 'rapport') order by e.i)
      from jsonb_array_elements(m.manches) with ordinality as e(v, i)), '[]'::jsonb))
  from internal.main_matchs m
  cross join lateral (select m.joueur_a is not distinct from p_uid as moi_a) y
  cross join lateral (select y.moi_a,
      case when y.moi_a then m.camp_a else m.camp_b end as mon_camp, case when y.moi_a then m.camp_b else m.camp_a end as son_camp,
      case when y.moi_a then m.jete_a else m.jete_b end as mon_jete, case when y.moi_a then m.jete_b else m.jete_a end as son_jete,
      case when y.moi_a then m.pose_a else m.pose_b end as ma_pose, case when y.moi_a then m.pose_b else m.pose_a end as sa_pose) x
  cross join lateral (select internal.main_ids(m.camp_a) as ids) ia
  cross join lateral (select internal.main_ids(m.camp_b) as ids) ib
  where m.id = p_id and (m.joueur_a = p_uid or m.joueur_b = p_uid)
$$;

create or replace function internal.main_match_de_cote(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'match', m.id,
    'mise', m.mise,
    'essai', m.essai,
    'manche', m.manche,
    'ouverte_le', m.ouverte_le,
    'limite', m.limite,
    'fini', m.fini,
    'vainqueur', case m.verdict when 1 then 0 when -1 then 1 end,
    'camps', jsonb_build_array(
      internal.main_direct_camp(m.joueur_a, m.camp_a, m.familier_a, m.jete_a, m.pose_a, m.fini),
      internal.main_direct_camp(case when m.essai then null else m.joueur_b end, m.camp_b, m.familier_b, m.jete_b, m.pose_b, m.fini)),
    -- La dernière manche jouée, révélée ; le territoire d'après, celui des camps maintenant.
    'derniere', (
      select jsonb_build_object(
          'num', (e.v -> 'rapport' ->> 'num')::integer,
          'cartes', jsonb_build_array(
            (select coalesce(jsonb_agg(ia.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 0) with ordinality as p(p, o)),
            (select coalesce(jsonb_agg(ib.ids[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 1) with ordinality as p(p, o))),
          'scores', e.v -> 'rapport' -> 'scores',
          'combinaisons', e.v -> 'rapport' -> 'combinaisons',
          'gagnant', (e.v -> 'rapport' ->> 'gagnant')::integer,
          'degats', (e.v -> 'rapport' ->> 'degats')::integer,
          'vieAvant', e.v -> 'rapport' -> 'vieAvant',
          'vieApres', jsonb_build_array((m.camp_a).vie, (m.camp_b).vie))
      from jsonb_array_elements(m.manches) with ordinality as e(v, i)
      order by e.i desc
      limit 1))
  from internal.main_matchs m
  cross join lateral (select internal.main_ids(m.camp_a) as ids) ia
  cross join lateral (select internal.main_ids(m.camp_b) as ids) ib
  where m.id = p_id
$$;

create or replace function internal.main_plus_belle(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
      'manche', (e.m -> 'rapport' ->> 'num')::integer,
      'score', (e.m -> 'rapport' -> 'scores' ->> 0)::integer,
      'combinaison', (e.m -> 'rapport' -> 'combinaisons' ->> 0)::integer,
      'cartes', (select coalesce(jsonb_agg(ij.ids[x.p::integer + 1] order by x.o), '[]'::jsonb)
                 from jsonb_array_elements_text(e.m -> 'rapport' -> 'poses' -> 0) with ordinality as x(p, o)))
  from internal.main_parties d
  cross join lateral (select internal.main_ids(d.camp_joueur) as ids) ij
  cross join lateral jsonb_array_elements(d.manches) with ordinality as e(m, i)
  where d.id = p_id
  order by (e.m -> 'rapport' -> 'scores' ->> 0)::integer desc, (e.m -> 'rapport' -> 'combinaisons' ->> 0)::integer desc, e.i
  limit 1
$$;

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.main_sorte(text, integer)', 'internal.main_genre(text, integer, integer)', 'internal.main_camp_v3(internal.main_camp, integer)',
    'internal.main_poser_le_deck(internal.main_camp, integer, integer, text, text[])', 'internal.main_ids(internal.main_camp)',
    'internal.main_a_piocher(internal.main_camp, integer)', 'internal.main_relancer(internal.main_camp, bigint)',
    'internal.main_ajouter_place(internal.main_camp, integer[], integer, integer, integer, integer, integer)',
    'internal.main_echanger_reserve(internal.main_camp, integer, integer)', 'internal.main_multiplicateurs(internal.main_camp)',
    'internal.main_par_emplacement(internal.main_camp, integer[])', 'internal.main_force_de_la_pose(internal.main_camp, integer[])',
    'internal.main_viser(integer[], integer[], integer[], integer)', 'internal.main_note(integer, integer, integer, text, bigint[], jsonb)',
    'internal.main_plus_fort(internal.main_camp, integer)', 'internal.main_du_genre(internal.main_camp, integer[], integer)',
    'internal.main_combinaison_visee(internal.main_camp, internal.main_camp)', 'internal.main_veut_son_chef(internal.main_camp, internal.main_camp)',
    'internal.main_veut_relancer(internal.main_camp, internal.main_camp)', 'internal.main_echange_de_la_machine(internal.main_camp)',
    'internal.main_avant_la_pose(internal.main_camp, internal.main_camp, integer, bigint)',
    'internal.main_relancer_au_hasard(internal.main_camp, bigint, integer, integer)',
    'internal.main_avant_la_pose_au_hasard(internal.main_camp, internal.main_camp, integer, bigint, integer)',
    'internal.main_duel_entier(text[], text[], integer[], integer[], bigint, integer[], integer[], text[], text[], text[])',
    'internal.main_modeles_des_chefs()', 'internal.main_chefs_permis(uuid)', 'internal.main_chef_du_boss(text)',
    'internal.main_refus_du_deck(text[], integer, integer, text, text[])', 'internal.main_refus_du_deck_de(uuid, text[], integer, integer, text, text[])',
    'internal.main_deck_pour(uuid, integer, text[])', 'internal.main_decks_json(uuid)', 'internal.main_camp_avec_le_deck(internal.main_camp, jsonb)',
    'internal.main_v3_json(internal.main_camp, boolean)', 'internal.main_vues(internal.main_camp, internal.main_camp, integer, integer)',
    'internal.main_vue_au_hasard(internal.main_camp, internal.main_camp, integer)',
    'public.regler_deck_main_gaulois(integer, integer, integer, text, text[])', 'public.jouer_chef_main_gaulois(bigint, integer)',
    'public.echanger_reserve_main_gaulois(bigint, integer, integer, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

-- Les fonctions de l'écran, pour les membres connectés seulement (chacune revérifie le compte et l'interrupteur).
grant execute on function public.regler_deck_main_gaulois(integer, integer, integer, text, text[]) to authenticated;
grant execute on function public.jouer_chef_main_gaulois(bigint, integer) to authenticated;
grant execute on function public.echanger_reserve_main_gaulois(bigint, integer, integer, integer) to authenticated;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : règles version ' || internal.main_version() || ', '
  || (select count(*) from internal.main_cartes c where c.effet = -1) || ' pièges de '
  || (select count(distinct c.sorte) from internal.main_cartes c where c.effet = -1) || ' sortes, '
  || (select count(*) from internal.main_cartes c where c.genre > 0) || ' bonus nouveaux sur ' || (select count(*) from internal.main_cartes) || ' cartes, '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
