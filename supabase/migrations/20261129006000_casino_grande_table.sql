-- « La grande table » du casino des Gaulois : un poker « Texas hold'em » sans limite, en direct entre 2 et 6 Gaulois, que
-- tous les membres regardent depuis le hall du casino (formes des réponses : src/lib/village/contrat-grande-table.ts ; le
-- même moteur en TypeScript : src/lib/village/casino/grande-table.ts, comparé à celui-ci sur le banc PGlite).
--
-- Demande du pilote (28 novembre 2026) : « un poker online en direct qu'on peut voir entre membres, en grand écran ; une
-- fois la partie lancée faut attendre qu'elle finisse pour jouer, pendant ce temps ça nous met en file d'attente », puis,
-- sur la maquette jouable : « Oui, construis ».
--
-- Les règles :
-- - UNE SEULE TABLE, six places. Une partie lancée se joue jusqu'au bout. Pendant ce temps, on prend un rang dans la file
--   (entrer_file_grande_table). À la fin d'une partie (ou dès que la table attend et que deux Gaulois sont dans la file),
--   les six premiers de la file sont appelés : 30 secondes pour dire « Je suis là » (prendre_place_grande_table), ce qui
--   prend la cave. Les appelés prêts prennent place (au moins deux) ; les appelés qui n'ont pas répondu perdent leur rang.
-- - LA CAVE : 200 statères (la mise de départ au plus du casino), pris au journal ('grande_table_cave') et changés en
--   200 jetons. À la fin de la partie, chaque jeton qui reste redevient un statère ('grande_table_rendu'). Quitter la file
--   avant de jouer rend la cave ('grande_table_cave_rendue'). LE CASINO NE PREND RIEN : la somme des soldes et des jetons
--   en jeu ne bouge jamais ; un test le vérifie.
-- - LE JEU : blindes de 5 et 10, doublées toutes les 3 donnes ; la partie finit quand un seul Gaulois a des jetons, ou à la
--   fin de la 15e donne. Le serveur bat le paquet (internal.casino_entier, le hasard sûr du casino) et tient tout : les
--   cartes de chacun ne sont rendues qu'à lui, et à tous seulement quand elles se montrent à l'abattage.
-- - LE TEMPS : 20 secondes pour parler ; sans réponse, parole si c'est possible, sinon il se couche. Deux temps manqués de
--   suite : absent, couché d'office (blindes payées) jusqu'à « Je reviens » (revenir_grande_table). Personne n'a besoin
--   d'être là pour que le temps passe : chaque appel de la table, et pg_cron chaque minute, rattrapent tout ce qui est échu
--   (internal.gt_avancer). Entre deux donnes, une pause montre les gains (plus longue à l'abattage, le temps de retourner
--   les mains une à une).
-- - LES GARDE-FOUS contre les transferts d'un compte à l'autre (perdre exprès pour donner des statères) : cave fixe de 200,
--   au plus 5 parties par jour (heure de Paris) pour un compte, on ne choisit ni sa place ni ses adversaires (l'ordre de la
--   file), et la partie se joue entière. Le mode GOD regarde seulement ('mode_god').
-- - EN DIRECT, sans abonnement temps réel : l'écran relit get_grande_table environ chaque seconde (une seconde exception à
--   « pas de temps réel », avec les salles du duel). Cette lecture ne compte pas dans la limite d'actions du site ; les
--   gestes, si. Ceux qui ont lu la table dans les 10 dernières secondes « regardent ».
-- - L'interrupteur internal.grande_table_ouverte (vrai par défaut) : fermé, plus aucune partie ne commence et la file ne
--   prend plus personne ni aucune cave ; un appel en cours finit sans partie, ses caves prises rendues ; une partie en cours
--   se finit.
--
-- Ce qui est gardé : l'état de la table (une ligne), les parties (la donne en cours dans une valeur internal.gt_donne), les
-- places de chaque partie, la file, ceux qui regardent, le fil des faits de la partie.

/* ---------- La donne : sa forme et ses règles pures (le moteur de grande-table.ts, case par case) ---------- */

do $type$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'internal' and t.typname = 'gt_donne') then
    -- Les tableaux par place vont de 1 à 6 (la place p en p + 1) ; `cartes` : les deux cartes de la place p en 2p + 1 et
    -- 2p + 2 ; une carte est un nombre de 0 à 51 (couleur * 13 + rang, le rang 0 est l'as), comme au poker du barde.
    create type internal.gt_donne as (
      numero integer,
      bouton integer,
      petite integer,
      grosse integer,
      tour text,
      tableau integer[],
      paquet integer[],
      tapis integer[],
      mise integer[],
      engage integer[],
      joue boolean[],
      couche boolean[],
      a_parle boolean[],
      cartes integer[],
      dernier text[],
      dernier_montant integer[],
      a_qui integer,
      plus_haute integer,
      relance integer,
      fini boolean,
      gains jsonb,
      montrees integer[]
    );
  end if;
end $type$;

-- Les blindes de la donne `p_numero` : 5 et 10, doublées toutes les 3 donnes.
create or replace function internal.gt_blindes(p_numero integer) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select array[(10 * 2 ^ ((greatest(1, p_numero) - 1) / 3))::integer / 2, (10 * 2 ^ ((greatest(1, p_numero) - 1) / 3))::integer]
$$;

-- La valeur d'une sorte et de ses rangs, en base 16 : plus grande, meilleure main (valeurDeCinq de grande-table.ts).
create or replace function internal.gt_code(p_sorte integer, p_rangs integer[]) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v integer := p_sorte;
begin
  for i in 1..5 loop
    v := v * 16 + coalesce(p_rangs[i], 0);
  end loop;
  return v;
end $$;

-- La valeur de cinq cartes : hauteur, paire, deux paires, brelan, quinte, couleur, full, carré, quinte flush.
create or replace function internal.gt_valeur_de_cinq(p integer[]) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_h integer[];
  v_g integer[];
  v_n integer[];
  v_couleur boolean;
  v_quinte integer := 0;
begin
  select array_agg(h order by h desc) into v_h from (select case when x % 13 = 0 then 14 else x % 13 + 1 end as h from unnest(p) x) t;
  select count(distinct x / 13) = 1 into v_couleur from unnest(p) x;
  select array_agg(h order by c desc, h desc), array_agg(c order by c desc, h desc) into v_g, v_n
  from (select h, count(*)::integer as c from unnest(v_h) h group by h) t;
  if cardinality(v_g) = 5 then
    if v_h[1] - v_h[5] = 4 then v_quinte := v_h[1];
    elsif v_h[1] = 14 and v_h[2] = 5 then v_quinte := 5;
    end if;
  end if;
  if v_quinte > 0 and v_couleur then return internal.gt_code(8, array[v_quinte]); end if;
  if v_n[1] = 4 then return internal.gt_code(7, array[v_g[1], v_g[2]]); end if;
  if v_n[1] = 3 and v_n[2] = 2 then return internal.gt_code(6, array[v_g[1], v_g[2]]); end if;
  if v_couleur then return internal.gt_code(5, v_h); end if;
  if v_quinte > 0 then return internal.gt_code(4, array[v_quinte]); end if;
  if v_n[1] = 3 then return internal.gt_code(3, v_g); end if;
  if v_n[1] = 2 and v_n[2] = 2 then return internal.gt_code(2, v_g); end if;
  if v_n[1] = 2 then return internal.gt_code(1, v_g); end if;
  return internal.gt_code(0, v_h);
end $$;

-- La meilleure main de cinq cartes parmi cinq, six ou sept : { valeur, cinq }.
create or replace function internal.gt_meilleure(p integer[]) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_n integer := cardinality(p);
  v_best integer := -1;
  v_cinq integer[];
  v_s integer[];
  v integer;
begin
  if v_n = 5 then return jsonb_build_object('valeur', internal.gt_valeur_de_cinq(p), 'cinq', to_jsonb(p)); end if;
  if v_n = 6 then
    for i in 1..6 loop
      v_s := p[1:i - 1] || p[i + 1:6];
      v := internal.gt_valeur_de_cinq(v_s);
      if v > v_best then v_best := v; v_cinq := v_s; end if;
    end loop;
  elsif v_n = 7 then
    for i in 1..6 loop
      for j in i + 1..7 loop
        v_s := array(select p[k] from generate_series(1, 7) k where k <> i and k <> j order by k);
        v := internal.gt_valeur_de_cinq(v_s);
        if v > v_best then v_best := v; v_cinq := v_s; end if;
      end loop;
    end loop;
  else
    raise exception 'gt_meilleure : de 5 à 7 cartes';
  end if;
  return jsonb_build_object('valeur', v_best, 'cinq', to_jsonb(v_cinq));
end $$;

-- Le nom d'une main, en mots (nomDeLaMain de grande-table.ts) : « Paire de rois », « Full aux dames par les 4 ».
create or replace function internal.gt_nom(p_valeur integer) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_s integer := p_valeur / 1048576;
  v_a integer := (p_valeur / 65536) % 16;
  v_b integer := (p_valeur / 4096) % 16;
  v_nom_a text;
  v_nom_b text;
  v_pl_a text;
  v_pl_b text;
  v_de_a text;
  v_au_a text;
begin
  v_nom_a := case v_a when 14 then 'as' when 13 then 'roi' when 12 then 'dame' when 11 then 'valet' else v_a::text end;
  v_nom_b := case v_b when 14 then 'as' when 13 then 'roi' when 12 then 'dame' when 11 then 'valet' else v_b::text end;
  v_pl_a := case when v_a between 11 and 13 then v_nom_a || 's' else v_nom_a end;
  v_pl_b := case when v_b between 11 and 13 then v_nom_b || 's' else v_nom_b end;
  v_de_a := case when v_a = 14 then 'd''as' else 'de ' || v_pl_a end;
  v_au_a := case v_a when 14 then 'à l''as' when 12 then 'à la dame' else 'au ' || v_nom_a end;
  return case v_s
    when 0 then 'Hauteur ' || v_nom_a
    when 1 then 'Paire ' || v_de_a
    when 2 then 'Deux paires, ' || v_pl_a || ' et ' || v_pl_b
    when 3 then 'Brelan ' || v_de_a
    when 4 then 'Quinte ' || v_au_a
    when 5 then 'Couleur ' || v_au_a
    when 6 then 'Full aux ' || v_pl_a || ' par les ' || v_pl_b
    when 7 then 'Carré ' || v_de_a
    else case when v_a = 14 then 'Quinte flush royale' else 'Quinte flush ' || v_au_a end
  end;
end $$;

-- La place suivante (en tournant, `p_depuis` compris en dernier) : 'joue' (a des cartes), 'parle' (peut encore miser),
-- 'doit' (peut miser et doit encore parler dans ce tour d'enchères).
create or replace function internal.gt_suivante(d internal.gt_donne, p_depuis integer, p_quoi text) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  q integer;
begin
  for k in 1..6 loop
    q := (p_depuis + k) % 6;
    if d.joue[q + 1] and (p_quoi = 'joue'
        or (p_quoi = 'parle' and not d.couche[q + 1] and d.tapis[q + 1] > 0)
        or (p_quoi = 'doit' and not d.couche[q + 1] and d.tapis[q + 1] > 0 and (not d.a_parle[q + 1] or d.mise[q + 1] < d.plus_haute))) then
      return q;
    end if;
  end loop;
  return null;
end $$;

-- Il reste quelqu'un qui doit parler dans ce tour d'enchères (resteAParler).
create or replace function internal.gt_reste_a_parler(d internal.gt_donne) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_n integer := 0;
  v_seul integer;
  v_doit boolean := false;
begin
  for q in 1..6 loop
    if d.joue[q] and not d.couche[q] and d.tapis[q] > 0 then
      v_n := v_n + 1;
      v_seul := q;
      if not d.a_parle[q] or d.mise[q] < d.plus_haute then v_doit := true; end if;
    end if;
  end loop;
  if v_n = 0 then return false; end if;
  if v_n = 1 then return d.mise[v_seul] < d.plus_haute; end if;
  return v_doit;
end $$;

-- Les pots : le principal, puis un pot d'à-côté à chaque tapis plus court (potsDeLaDonne) : [{ montant, places }].
create or replace function internal.gt_pots(d internal.gt_donne) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_niveaux integer[];
  v_niveau integer;
  v_avant integer := 0;
  v_montant integer;
  v_places integer[];
  v_pots jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_compte integer := 0;
  v_dernier integer;
begin
  select coalesce(array_agg(distinct e order by e), '{}') into v_niveaux
  from unnest(d.engage, d.joue, d.couche) as t(e, j, c) where j and not c and e > 0;
  foreach v_niveau in array v_niveaux loop
    v_montant := 0;
    for q in 1..6 loop
      if d.joue[q] then v_montant := v_montant + greatest(0, least(d.engage[q], v_niveau) - v_avant); end if;
    end loop;
    v_places := array(select q - 1 from generate_series(1, 6) q where d.joue[q] and not d.couche[q] and d.engage[q] >= v_niveau order by q);
    v_dernier := jsonb_array_length(v_pots) - 1;
    if v_dernier >= 0 and jsonb_array_length(v_pots -> v_dernier -> 'places') = cardinality(v_places) then
      v_pots := jsonb_set(v_pots, array[v_dernier::text, 'montant'], to_jsonb((v_pots -> v_dernier ->> 'montant')::integer + v_montant));
    elsif v_montant > 0 then
      v_pots := v_pots || jsonb_build_array(jsonb_build_object('montant', v_montant, 'places', to_jsonb(v_places)));
    end if;
    v_avant := v_niveau;
  end loop;
  -- Ce que des joueurs couchés ont misé au-delà du plus gros tapis encore en jeu va au dernier pot.
  select coalesce(sum(e), 0) into v_total from unnest(d.engage) e;
  select coalesce(sum((p ->> 'montant')::integer), 0) into v_compte from jsonb_array_elements(v_pots) p;
  v_dernier := jsonb_array_length(v_pots) - 1;
  if v_dernier >= 0 and v_total > v_compte then
    v_pots := jsonb_set(v_pots, array[v_dernier::text, 'montant'], to_jsonb((v_pots -> v_dernier ->> 'montant')::integer + v_total - v_compte));
  end if;
  return v_pots;
end $$;

-- L'abattage : chaque pot va à la meilleure main parmi ceux qui peuvent le gagner ; partagé à égalité, le jeton de trop au
-- premier à gauche du bouton. Les gains : [{ place, montant, pot, valeur, cinq }].
create or replace function internal.gt_abattage(d internal.gt_donne) returns internal.gt_donne
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_mains jsonb := '{}'::jsonb;
  v_pot jsonb;
  v_i integer := 0;
  v_meilleure integer;
  v_gagnants integer[];
  v_part integer;
  v_reste integer;
  v_m integer;
  v_g integer;
  v_gains jsonb := '[]'::jsonb;
begin
  d.tour := 'abattage';
  d.a_qui := null;
  d.montrees := '{}';
  for q in 0..5 loop
    if d.joue[q + 1] and not d.couche[q + 1] then
      v_mains := v_mains || jsonb_build_object(q::text, internal.gt_meilleure(array[d.cartes[q * 2 + 1], d.cartes[q * 2 + 2]] || d.tableau));
      d.montrees := d.montrees || q;
    end if;
  end loop;
  for v_pot in select value from jsonb_array_elements(internal.gt_pots(d)) loop
    select max((v_mains -> x ->> 'valeur')::integer) into v_meilleure from jsonb_array_elements_text(v_pot -> 'places') as t(x);
    select array_agg(x::integer order by ((x::integer - d.bouton - 1 + 60) % 6)) into v_gagnants
    from jsonb_array_elements_text(v_pot -> 'places') as t(x) where (v_mains -> x ->> 'valeur')::integer = v_meilleure;
    v_part := (v_pot ->> 'montant')::integer / cardinality(v_gagnants);
    v_reste := (v_pot ->> 'montant')::integer - v_part * cardinality(v_gagnants);
    foreach v_g in array v_gagnants loop
      v_m := v_part + case when v_reste > 0 then 1 else 0 end;
      v_reste := v_reste - 1;
      d.tapis[v_g + 1] := d.tapis[v_g + 1] + v_m;
      v_gains := v_gains || jsonb_build_array(jsonb_build_object('place', v_g, 'montant', v_m, 'pot', v_i,
        'valeur', v_mains -> (v_g::text) -> 'valeur', 'cinq', v_mains -> (v_g::text) -> 'cinq'));
    end loop;
    v_i := v_i + 1;
  end loop;
  d.gains := v_gains;
  d.fini := true;
  return d;
end $$;

-- Le tour d'enchères est fini : le tour suivant, ou l'abattage (le tableau se retourne jusqu'au bout si plus personne ne
-- parle). La carte du dessus est brûlée avant chaque tour.
create or replace function internal.gt_finir_encheres(d internal.gt_donne) returns internal.gt_donne
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_n integer;
begin
  loop
    for q in 1..6 loop d.mise[q] := 0; end loop;
    exit when d.tour = 'abattage';
    if d.tour = 'preflop' then d.tour := 'flop'; v_n := 3;
    elsif d.tour = 'flop' then d.tour := 'turn'; v_n := 1;
    elsif d.tour = 'turn' then d.tour := 'river'; v_n := 1;
    else d.tour := 'abattage'; v_n := 0;
    end if;
    exit when d.tour = 'abattage';
    if cardinality(d.paquet) > 0 then d.paquet := d.paquet[2:]; end if;
    for k in 1..v_n loop
      d.tableau := d.tableau || d.paquet[1];
      d.paquet := d.paquet[2:];
    end loop;
    d.plus_haute := 0;
    d.relance := d.grosse;
    for q in 1..6 loop
      if d.joue[q] then
        d.a_parle[q] := false;
        if not d.couche[q] then d.dernier[q] := null; end if;
      end if;
    end loop;
    if internal.gt_reste_a_parler(d) then
      d.a_qui := internal.gt_suivante(d, d.bouton, 'parle');
      return d;
    end if;
  end loop;
  return internal.gt_abattage(d);
end $$;

-- Après le geste de `p_apres` : le dernier en jeu ramasse tout sans rien montrer, ou le suivant parle, ou le tour finit.
create or replace function internal.gt_suite(d internal.gt_donne, p_apres integer) returns internal.gt_donne
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_restants integer := 0;
  v_seul integer;
  v_total integer := 0;
begin
  for q in 0..5 loop
    if d.joue[q + 1] and not d.couche[q + 1] then v_restants := v_restants + 1; v_seul := q; end if;
    v_total := v_total + d.engage[q + 1];
  end loop;
  if v_restants = 1 then
    for q in 1..6 loop d.mise[q] := 0; end loop;
    d.gains := jsonb_build_array(jsonb_build_object('place', v_seul, 'montant', v_total, 'pot', 0, 'valeur', null, 'cinq', null));
    d.tapis[v_seul + 1] := d.tapis[v_seul + 1] + v_total;
    d.fini := true;
    d.a_qui := null;
    return d;
  end if;
  if internal.gt_reste_a_parler(d) then
    d.a_qui := internal.gt_suivante(d, p_apres, 'doit');
    return d;
  end if;
  return internal.gt_finir_encheres(d);
end $$;

-- Ouvre une donne (ouvrirLaDonne) : le bouton passe au joueur suivant, les blindes sont posées (un joueur court part à
-- tapis), deux cartes pour chacun en commençant à gauche du bouton. `p_tapis` : les jetons des places 0 à 5 (0 : personne).
create or replace function internal.gt_ouvrir(p_tapis integer[], p_numero integer, p_bouton_avant integer, p_paquet integer[]) returns internal.gt_donne
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  d internal.gt_donne;
  v_bl integer[] := internal.gt_blindes(p_numero);
  v_vivants integer := 0;
  v_sb integer;
  v_bb integer;
  v_ps integer;
  v_pg integer;
  q integer;
begin
  d.numero := p_numero;
  d.petite := v_bl[1];
  d.grosse := v_bl[2];
  d.tour := 'preflop';
  d.tableau := '{}';
  d.paquet := p_paquet;
  d.tapis := array_fill(0, array[6]);
  d.mise := array_fill(0, array[6]);
  d.engage := array_fill(0, array[6]);
  d.joue := array_fill(false, array[6]);
  d.couche := array_fill(false, array[6]);
  d.a_parle := array_fill(false, array[6]);
  d.cartes := array_fill(-1, array[12]);
  d.dernier := array_fill(null::text, array[6]);
  d.dernier_montant := array_fill(0, array[6]);
  d.plus_haute := 0;
  d.relance := d.grosse;
  d.fini := false;
  d.gains := '[]'::jsonb;
  d.montrees := '{}';
  for i in 1..6 loop
    if coalesce(p_tapis[i], 0) > 0 then
      d.joue[i] := true;
      d.tapis[i] := p_tapis[i];
      v_vivants := v_vivants + 1;
    end if;
  end loop;
  if v_vivants < 2 then raise exception 'gt_ouvrir : il faut deux joueurs'; end if;
  d.bouton := internal.gt_suivante(d, p_bouton_avant, 'joue');
  -- À deux, le bouton pose la petite blinde et parle le premier avant le flop.
  v_sb := case when v_vivants = 2 then d.bouton else internal.gt_suivante(d, d.bouton, 'joue') end;
  v_bb := internal.gt_suivante(d, v_sb, 'joue');
  v_ps := least(d.petite, d.tapis[v_sb + 1]);
  d.tapis[v_sb + 1] := d.tapis[v_sb + 1] - v_ps;
  d.mise[v_sb + 1] := d.mise[v_sb + 1] + v_ps;
  d.engage[v_sb + 1] := d.engage[v_sb + 1] + v_ps;
  d.dernier[v_sb + 1] := 'petite';
  d.dernier_montant[v_sb + 1] := v_ps;
  v_pg := least(d.grosse, d.tapis[v_bb + 1]);
  d.tapis[v_bb + 1] := d.tapis[v_bb + 1] - v_pg;
  d.mise[v_bb + 1] := d.mise[v_bb + 1] + v_pg;
  d.engage[v_bb + 1] := d.engage[v_bb + 1] + v_pg;
  d.dernier[v_bb + 1] := 'grosse';
  d.dernier_montant[v_bb + 1] := v_pg;
  d.plus_haute := greatest(v_ps, v_pg, d.grosse);
  for t in 0..1 loop
    q := d.bouton;
    for k in 1..v_vivants loop
      q := internal.gt_suivante(d, q, 'joue');
      d.cartes[q * 2 + t + 1] := d.paquet[1];
      d.paquet := d.paquet[2:];
    end loop;
  end loop;
  d.a_qui := internal.gt_suivante(d, v_bb, 'parle');
  -- Personne ne peut parler (tous à tapis sur les blindes) : le tableau se retourne jusqu'au bout.
  if d.a_qui is null or not internal.gt_reste_a_parler(d) then d := internal.gt_finir_encheres(d); end if;
  return d;
end $$;

-- Les gestes permis à la place `p` (gestesPermis), ou null si ce n'est pas à elle.
create or replace function internal.gt_permis(d internal.gt_donne, p integer) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_a integer;
  v_tout integer;
  v_min integer;
begin
  if d.fini or d.a_qui is distinct from p then return null; end if;
  v_a := d.plus_haute - d.mise[p + 1];
  v_tout := d.mise[p + 1] + d.tapis[p + 1];
  v_min := d.plus_haute + d.relance;
  return jsonb_build_object(
    'coucher', v_a > 0,
    'parole', v_a <= 0,
    'suivre', case when v_a > 0 and v_a < d.tapis[p + 1] then to_jsonb(v_a) else 'null'::jsonb end,
    'relancer', case when v_tout > v_min then jsonb_build_object('min', v_min, 'max', v_tout) else 'null'::jsonb end,
    'tapis', v_tout);
end $$;

-- Joue un geste de la place `p` (jouer) ; `p_montant` : pour « relancer », la mise totale du tour visée. Rend null (rien ne
-- change) si le geste n'est pas permis.
create or replace function internal.gt_jouer(d internal.gt_donne, p integer, p_geste text, p_montant integer) returns internal.gt_donne
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_g jsonb := internal.gt_permis(d, p);
  v_i integer := p + 1;
  v_m integer;
  v_avant integer;
begin
  if v_g is null then return null; end if;
  if p_geste = 'coucher' then
    if not (v_g ->> 'coucher')::boolean then return null; end if;
    d.couche[v_i] := true;
    d.dernier[v_i] := 'coucher';
    d.dernier_montant[v_i] := 0;
  elsif p_geste = 'parole' then
    if not (v_g ->> 'parole')::boolean then return null; end if;
    d.dernier[v_i] := 'parole';
    d.dernier_montant[v_i] := 0;
  elsif p_geste = 'suivre' then
    if jsonb_typeof(v_g -> 'suivre') <> 'number' then return null; end if;
    v_m := (v_g ->> 'suivre')::integer;
    d.tapis[v_i] := d.tapis[v_i] - v_m;
    d.mise[v_i] := d.mise[v_i] + v_m;
    d.engage[v_i] := d.engage[v_i] + v_m;
    d.dernier[v_i] := 'suivre';
    d.dernier_montant[v_i] := d.mise[v_i];
  elsif p_geste = 'relancer' then
    if jsonb_typeof(v_g -> 'relancer') <> 'object' or p_montant is null
       or p_montant < (v_g -> 'relancer' ->> 'min')::integer or p_montant > (v_g -> 'relancer' ->> 'max')::integer then
      return null;
    end if;
    if p_montant = (v_g -> 'relancer' ->> 'max')::integer then return internal.gt_jouer(d, p, 'tapis', 0); end if;
    v_m := p_montant - d.mise[v_i];
    d.tapis[v_i] := d.tapis[v_i] - v_m;
    d.mise[v_i] := d.mise[v_i] + v_m;
    d.engage[v_i] := d.engage[v_i] + v_m;
    d.relance := p_montant - d.plus_haute;
    d.plus_haute := p_montant;
    for q in 1..6 loop
      if d.joue[q] and q <> v_i then d.a_parle[q] := false; end if;
    end loop;
    d.dernier[v_i] := 'relancer';
    d.dernier_montant[v_i] := p_montant;
  elsif p_geste = 'tapis' then
    v_avant := d.plus_haute;
    v_m := d.tapis[v_i];
    d.tapis[v_i] := 0;
    d.mise[v_i] := d.mise[v_i] + v_m;
    d.engage[v_i] := d.engage[v_i] + v_m;
    if d.mise[v_i] > v_avant then
      -- Une relance entière rouvre la parole à tous ; un tapis plus court seulement à ceux qui n'ont pas suivi.
      if d.mise[v_i] - v_avant >= d.relance then
        d.relance := d.mise[v_i] - v_avant;
        for q in 1..6 loop
          if d.joue[q] and q <> v_i then d.a_parle[q] := false; end if;
        end loop;
      end if;
      d.plus_haute := d.mise[v_i];
    end if;
    d.dernier[v_i] := 'tapis';
    d.dernier_montant[v_i] := d.mise[v_i];
  else
    return null;
  end if;
  d.a_parle[v_i] := true;
  return internal.gt_suite(d, p);
end $$;

-- Le geste joué quand le temps de parole est passé : parole si c'est possible, sinon se coucher.
create or replace function internal.gt_geste_par_defaut(d internal.gt_donne, p integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when coalesce((internal.gt_permis(d, p) ->> 'parole')::boolean, false) then 'parole' else 'coucher' end
$$;

/* ---------- Les règles de la partie ---------- */

create or replace function internal.gt_cave() returns integer language sql immutable set search_path = public, pg_temp as $$ select 200 $$;
create or replace function internal.gt_donnes_au_plus() returns integer language sql immutable set search_path = public, pg_temp as $$ select 15 $$;
create or replace function internal.gt_temps_de_parole() returns interval language sql immutable set search_path = public, pg_temp as $$ select interval '20 seconds' $$;
create or replace function internal.gt_temps_de_l_appel() returns interval language sql immutable set search_path = public, pg_temp as $$ select interval '30 seconds' $$;
create or replace function internal.gt_temps_de_la_fin() returns interval language sql immutable set search_path = public, pg_temp as $$ select interval '12 seconds' $$;
create or replace function internal.gt_absent_apres() returns integer language sql immutable set search_path = public, pg_temp as $$ select 2 $$;
create or replace function internal.gt_parties_par_jour() returns integer language sql immutable set search_path = public, pg_temp as $$ select 5 $$;

-- La pause qui montre les gains d'une donne finie : à l'abattage, le temps de retourner les mains une à une.
create or replace function internal.gt_pause(d internal.gt_donne) returns interval
language sql immutable set search_path = public, pg_temp as $$
  select case
    when d.gains -> 0 ->> 'valeur' is null then interval '2800 milliseconds'
    else interval '3600 milliseconds' + cardinality(d.montrees) * interval '650 milliseconds'
  end
$$;

-- Un paquet de 52 cartes battu par le hasard sûr du casino (Fisher-Yates).
create or replace function internal.gt_battre() returns integer[]
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v integer[] := array(select generate_series(0, 51));
  j integer;
  t integer;
begin
  for i in reverse 52..2 loop
    j := internal.casino_entier(i) + 1;
    t := v[i];
    v[i] := v[j];
    v[j] := t;
  end loop;
  return v;
end $$;

-- Des cartes en { r, e } pour l'écran (le rang, puis l'enseigne).
create or replace function internal.gt_cartes_json(p integer[]) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('r', x % 13, 'e', x / 13) order by o), '[]'::jsonb)
  from unnest(p) with ordinality as t(x, o) where x >= 0
$$;

/* ---------- Ce qui est gardé ---------- */

create table if not exists internal.grande_table_ouverte (
  id boolean primary key default true check (id),
  ouverte boolean not null default true
);
insert into internal.grande_table_ouverte (id, ouverte) values (true, true) on conflict (id) do nothing;

create table if not exists internal.grande_table (
  id boolean primary key default true check (id),
  phase text not null default 'repos' check (phase in ('repos', 'appel', 'jeu', 'fin')),
  partie bigint,
  jusqu_a timestamptz,
  n_fait bigint not null default 0
);
insert into internal.grande_table (id) values (true) on conflict (id) do nothing;

create table if not exists internal.grande_table_parties (
  id bigint generated by default as identity primary key,
  debut timestamptz not null default now(),
  fin timestamptz,
  numero integer not null default 0,
  bouton_depart integer not null default -1,
  donne internal.gt_donne,
  depuis timestamptz,
  pause_jusqua timestamptz
);

create table if not exists internal.grande_table_places (
  partie bigint not null references internal.grande_table_parties (id) on delete cascade,
  place integer not null check (place between 0 and 5),
  user_id uuid references public.profiles (user_id) on delete set null,
  nom text not null,
  tenue jsonb,
  tapis integer not null check (tapis >= 0),
  elimine boolean not null default false,
  sorti integer not null default 0,
  absent boolean not null default false,
  manques integer not null default 0,
  rendu integer,
  primary key (partie, place)
);
create unique index if not exists grande_table_places_un_compte on internal.grande_table_places (partie, user_id) where user_id is not null;
create index if not exists grande_table_places_compte on internal.grande_table_places (user_id);

create table if not exists internal.grande_table_file (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  depuis timestamptz not null default clock_timestamp(),
  pret boolean not null default false
);

create table if not exists internal.grande_table_regards (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  vu_le timestamptz not null default now()
);

create table if not exists internal.grande_table_fil (
  n bigint primary key,
  partie bigint,
  fait jsonb not null,
  le timestamptz not null default now()
);

-- RLS sur chaque table, comme toutes celles du casino : sans règle, personne ne les lit hors des fonctions de la table.
do $rls$
declare
  v_t text;
begin
  foreach v_t in array array['grande_table_ouverte', 'grande_table', 'grande_table_parties', 'grande_table_places', 'grande_table_file',
    'grande_table_regards', 'grande_table_fil'] loop
    execute format('alter table internal.%I enable row level security', v_t);
  end loop;
end $rls$;

/* ---------- La vie de la table ---------- */

create or replace function internal.gt_ouverte() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select o.ouverte from internal.grande_table_ouverte o where o.id), false)
$$;

-- Un fait de la partie, pour le fil (l'écran l'écrit en mots) : son numéro dans la suite de la table.
create or replace function internal.gt_fait(p_partie bigint, p_fait jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n bigint;
begin
  update internal.grande_table t set n_fait = t.n_fait + 1 where t.id returning t.n_fait into v_n;
  insert into internal.grande_table_fil (n, partie, fait) values (v_n, p_partie, p_fait || jsonb_build_object('n', v_n));
end $$;

-- Le nom d'une place de la partie.
create or replace function internal.gt_nom_de(p_partie bigint, p_place integer) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select pl.nom from internal.grande_table_places pl where pl.partie = p_partie and pl.place = p_place
$$;

-- Les faits d'une donne qui vient de bouger : les cartes du tableau sorties, puis, si elle vient de finir, les gains.
create or replace function internal.gt_noter_la_suite(p_partie bigint, p_avant internal.gt_donne, p_apres internal.gt_donne) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_a integer := coalesce(cardinality(p_avant.tableau), 0);
  v_n integer := cardinality(p_apres.tableau);
  v_g record;
begin
  if v_a < 3 and v_n >= 3 then perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'tableau', 'tour', 'flop', 'cartes', internal.gt_cartes_json(p_apres.tableau[1:3]))); end if;
  if v_a < 4 and v_n >= 4 then perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'tableau', 'tour', 'turn', 'cartes', internal.gt_cartes_json(p_apres.tableau[4:4]))); end if;
  if v_a < 5 and v_n >= 5 then perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'tableau', 'tour', 'river', 'cartes', internal.gt_cartes_json(p_apres.tableau[5:5]))); end if;
  if p_apres.fini and not coalesce(p_avant.fini, false) then
    for v_g in
      select (g ->> 'place')::integer as place, sum((g ->> 'montant')::integer)::integer as montant, min((g ->> 'valeur')::integer) as valeur
      from jsonb_array_elements(p_apres.gains) g group by 1 order by min((g ->> 'pot')::integer), 1
    loop
      perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'gain', 'pseudo', internal.gt_nom_de(p_partie, v_g.place), 'montant', v_g.montant,
        'main', case when v_g.valeur is null then null else internal.gt_nom(v_g.valeur) end));
    end loop;
  end if;
end $$;

-- Applique le geste `p_geste` de la place `p_place`, joué au moment `p_quand` ; rend false s'il n'est pas permis.
create or replace function internal.gt_appliquer(p_partie bigint, p_place integer, p_geste text, p_montant integer, p_quand timestamptz) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_avant internal.gt_donne;
  v_apres internal.gt_donne;
  v_geste text := p_geste;
  v_montant integer := 0;
begin
  -- `(p.donne).*` : lue d'un bloc (`select p.donne into`), la donne irait toute entière dans son premier champ.
  select (p.donne).* into v_avant from internal.grande_table_parties p where p.id = p_partie for update;
  v_apres := internal.gt_jouer(v_avant, p_place, p_geste, p_montant);
  if v_apres is null then return false; end if;
  -- Le fait du geste, d'après l'état d'avant (après, un tour fini a déjà effacé les derniers gestes).
  if p_geste = 'suivre' then v_montant := v_avant.plus_haute;
  elsif p_geste = 'tapis' or (p_geste = 'relancer' and p_montant >= v_avant.mise[p_place + 1] + v_avant.tapis[p_place + 1]) then
    v_geste := 'tapis';
    v_montant := v_avant.mise[p_place + 1] + v_avant.tapis[p_place + 1];
  elsif p_geste = 'relancer' then v_montant := p_montant;
  end if;
  update internal.grande_table_parties p
  set donne = v_apres, depuis = p_quand, pause_jusqua = case when v_apres.fini then p_quand + internal.gt_pause(v_apres) end
  where p.id = p_partie;
  perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'geste', 'pseudo', internal.gt_nom_de(p_partie, p_place), 'geste', v_geste, 'montant', v_montant));
  perform internal.gt_noter_la_suite(p_partie, v_avant, v_apres);
  return true;
end $$;

-- Ouvre la donne suivante de la partie, au moment `p_quand`.
create or replace function internal.gt_ouvrir_donne(p_partie bigint, p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_p internal.grande_table_parties;
  v_tapis integer[];
  v_d internal.gt_donne;
  v_vide internal.gt_donne;
begin
  select * into v_p from internal.grande_table_parties p where p.id = p_partie for update;
  v_tapis := array(
    select coalesce((select pl.tapis from internal.grande_table_places pl where pl.partie = p_partie and pl.place = q and not pl.elimine), 0)
    from generate_series(0, 5) q order by q);
  v_d := internal.gt_ouvrir(v_tapis, v_p.numero + 1, coalesce((v_p.donne).bouton, v_p.bouton_depart), internal.gt_battre());
  update internal.grande_table_parties p
  set numero = v_d.numero, donne = v_d, depuis = p_quand, pause_jusqua = case when v_d.fini then p_quand + internal.gt_pause(v_d) end
  where p.id = p_partie;
  perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'donne', 'donne', v_d.numero, 'petite', v_d.petite, 'grosse', v_d.grosse));
  for q in 0..5 loop
    if v_d.dernier[q + 1] in ('petite', 'grosse') then
      perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'geste', 'pseudo', internal.gt_nom_de(p_partie, q), 'geste', v_d.dernier[q + 1], 'montant', v_d.dernier_montant[q + 1]));
    end if;
  end loop;
  v_vide.tableau := '{}';
  v_vide.fini := false;
  perform internal.gt_noter_la_suite(p_partie, v_vide, v_d);
end $$;

-- La fin d'une partie, au moment `p_quand` : chaque jeton qui reste redevient un statère.
create or replace function internal.gt_fin_de_partie(p_partie bigint, p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_pl record;
  v_premier text;
begin
  update internal.grande_table_parties p set fin = p_quand where p.id = p_partie;
  for v_pl in select * from internal.grande_table_places pl where pl.partie = p_partie loop
    if v_pl.user_id is not null and v_pl.tapis > 0 then
      insert into internal.stateres_mouvements (user_id, nature, montant, ref)
      values (v_pl.user_id, 'grande_table_rendu', v_pl.tapis, 'grande-table/' || p_partie::text);
    end if;
  end loop;
  update internal.grande_table_places pl set rendu = pl.tapis where pl.partie = p_partie;
  select pl.nom into v_premier from internal.grande_table_places pl where pl.partie = p_partie order by pl.tapis desc, pl.sorti desc, pl.place limit 1;
  perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'partie', 'pseudo', v_premier, 'partie', p_partie));
  update internal.grande_table t set phase = 'fin', jusqu_a = p_quand + internal.gt_temps_de_la_fin() where t.id;
end $$;

-- La donne finie : les jetons reviennent aux places, ceux qui n'en ont plus sortent ; la donne suivante, ou la fin.
create or replace function internal.gt_fin_de_donne(p_partie bigint, p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_p internal.grande_table_parties;
  v_pl record;
  v_vivants integer;
begin
  select * into v_p from internal.grande_table_parties p where p.id = p_partie for update;
  -- Ceux qui n'ont plus de jetons sortent, le plus petit tapis d'avant la donne d'abord (il finit derrière les autres).
  for v_pl in
    select * from internal.grande_table_places pl
    where pl.partie = p_partie and not pl.elimine and (v_p.donne).joue[pl.place + 1] and (v_p.donne).tapis[pl.place + 1] = 0
    order by pl.tapis, pl.place
  loop
    update internal.grande_table_places pl
    set elimine = true, sorti = (select coalesce(max(x.sorti), 0) + 1 from internal.grande_table_places x where x.partie = p_partie)
    where pl.partie = p_partie and pl.place = v_pl.place;
    perform internal.gt_fait(p_partie, jsonb_build_object('quoi', 'elimine', 'pseudo', v_pl.nom));
  end loop;
  for q in 0..5 loop
    if (v_p.donne).joue[q + 1] then
      update internal.grande_table_places pl set tapis = (v_p.donne).tapis[q + 1] where pl.partie = p_partie and pl.place = q;
    end if;
  end loop;
  select count(*) into v_vivants from internal.grande_table_places pl where pl.partie = p_partie and not pl.elimine;
  if v_vivants <= 1 or v_p.numero >= internal.gt_donnes_au_plus() then
    perform internal.gt_fin_de_partie(p_partie, p_quand);
  else
    perform internal.gt_ouvrir_donne(p_partie, p_quand);
  end if;
end $$;

-- L'appel de la file, au moment `p_quand`.
create or replace function internal.gt_appeler(p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if internal.gt_ouverte() and (select count(*) from internal.grande_table_file) >= 2 then
    update internal.grande_table t set phase = 'appel', jusqu_a = p_quand + internal.gt_temps_de_l_appel() where t.id;
  else
    update internal.grande_table t set phase = 'repos', jusqu_a = null where t.id;
  end if;
end $$;

-- La fin de l'appel, au moment `p_quand` : les appelés prêts prennent place (au moins deux), les autres perdent leur rang.
create or replace function internal.gt_lancer(p_quand timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_appeles uuid[];
  v_prets uuid[];
  v_partie bigint;
  v_j jsonb;
  v_i integer := 0;
  v_u uuid;
  v_n bigint;
begin
  -- Fermée pendant l'appel : aucune partie ne commence, les caves prises sont rendues, la table attend.
  if not internal.gt_ouverte() then
    insert into internal.stateres_mouvements (user_id, nature, montant, ref)
    select f.user_id, 'grande_table_cave_rendue', internal.gt_cave(), 'grande-table/fermee' from internal.grande_table_file f where f.pret;
    update internal.grande_table_file f set pret = false where f.pret;
    update internal.grande_table t set phase = 'repos', jusqu_a = null where t.id;
    return;
  end if;
  select array_agg(f.user_id order by f.depuis, f.user_id) into v_appeles
  from (select * from internal.grande_table_file f order by f.depuis, f.user_id limit 6) f;
  select coalesce(array_agg(f.user_id order by f.depuis, f.user_id), '{}') into v_prets
  from internal.grande_table_file f where f.user_id = any (v_appeles) and f.pret;
  if cardinality(v_prets) >= 2 then
    insert into internal.grande_table_parties (debut, bouton_depart) values (p_quand, internal.casino_entier(cardinality(v_prets)) - 1) returning id into v_partie;
    foreach v_u in array v_prets loop
      v_j := internal.duel_gaulois_json(v_u);
      insert into internal.grande_table_places (partie, place, user_id, nom, tenue, tapis)
      values (v_partie, v_i, v_u, coalesce(v_j ->> 'nom', 'Gaulois'), v_j -> 'tenue', internal.gt_cave());
      v_i := v_i + 1;
    end loop;
    delete from internal.grande_table_file f where f.user_id = any (v_appeles);
    update internal.grande_table t set phase = 'jeu', partie = v_partie, jusqu_a = null where t.id;
    perform internal.gt_fait(v_partie, jsonb_build_object('quoi', 'partie', 'pseudo', null, 'partie', v_partie));
    perform internal.gt_ouvrir_donne(v_partie, p_quand);
    -- Le fil ne garde que les derniers faits.
    select t.n_fait into v_n from internal.grande_table t where t.id;
    delete from internal.grande_table_fil x where x.n < v_n - 2000;
  else
    -- Trop peu de prêts : ceux qui ont répondu gardent leur rang (et leur cave prise), les autres le perdent.
    delete from internal.grande_table_file f where f.user_id = any (v_appeles) and not f.pret;
    perform internal.gt_appeler(p_quand);
  end if;
end $$;

-- Quelque chose est échu (ou prêt à partir) : sans rien d'échu, la lecture de la table ne verrouille rien, et ceux qui
-- regardent ne s'attendent pas l'un l'autre.
create or replace function internal.gt_a_faire() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case t.phase
    when 'repos' then internal.gt_ouverte() and (select count(*) from internal.grande_table_file) >= 2
    when 'appel' then now() >= t.jusqu_a
      or ((select count(*) from (select 1 from internal.grande_table_file f order by f.depuis, f.user_id limit 6) a) >= 2
          and not exists (select 1 from (select f.pret from internal.grande_table_file f order by f.depuis, f.user_id limit 6) a where not a.pret))
    when 'fin' then now() >= t.jusqu_a
    else exists (
      select 1 from internal.grande_table_parties p
      where p.id = t.partie and (
        ((p.donne).fini and now() >= p.pause_jusqua)
        or (not (p.donne).fini and (now() >= p.depuis + internal.gt_temps_de_parole()
          or exists (select 1 from internal.grande_table_places pl
                     where pl.partie = p.id and pl.place = (p.donne).a_qui and (pl.absent or pl.user_id is null))))))
  end
  from internal.grande_table t where t.id
$$;

-- Fait passer le temps de la table jusqu'à maintenant : tout ce qui est échu (appel, temps de parole, pause des gains, fin
-- de partie) se joue, dans l'ordre, au moment où il est échu. Verrouille la table le temps de l'appel, s'il y a à faire.
create or replace function internal.gt_avancer() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_t internal.grande_table;
  v_p internal.grande_table_parties;
  v_pl internal.grande_table_places;
  v_appeles integer;
  v_prets integer;
  v_q integer;
  v_echeance timestamptz;
begin
  if not coalesce(internal.gt_a_faire(), false) then return; end if;
  perform 1 from internal.grande_table t where t.id for update;
  for v_tour in 1..400 loop
    select * into v_t from internal.grande_table t where t.id;
    if v_t.phase = 'repos' then
      if internal.gt_ouverte() and (select count(*) from internal.grande_table_file) >= 2 then
        perform internal.gt_appeler(now());
        continue;
      end if;
      exit;
    elsif v_t.phase = 'appel' then
      select count(*), count(*) filter (where f.pret) into v_appeles, v_prets
      from (select * from internal.grande_table_file f order by f.depuis, f.user_id limit 6) f;
      if now() >= v_t.jusqu_a then
        perform internal.gt_lancer(v_t.jusqu_a);
        continue;
      end if;
      if v_appeles >= 2 and v_prets = v_appeles then
        perform internal.gt_lancer(now());
        continue;
      end if;
      exit;
    elsif v_t.phase = 'fin' then
      if now() >= v_t.jusqu_a then
        perform internal.gt_appeler(v_t.jusqu_a);
        continue;
      end if;
      exit;
    else
      select * into v_p from internal.grande_table_parties p where p.id = v_t.partie for update;
      if (v_p.donne).fini then
        if now() >= v_p.pause_jusqua then
          perform internal.gt_fin_de_donne(v_p.id, v_p.pause_jusqua);
          continue;
        end if;
        exit;
      end if;
      v_q := (v_p.donne).a_qui;
      select * into v_pl from internal.grande_table_places pl where pl.partie = v_p.id and pl.place = v_q;
      -- Absent (ou compte effacé) : couché d'office, ou parole, aussitôt.
      if v_pl.absent or v_pl.user_id is null then
        if not internal.gt_appliquer(v_p.id, v_q, internal.gt_geste_par_defaut(v_p.donne, v_q), 0, v_p.depuis) then exit; end if;
        continue;
      end if;
      v_echeance := v_p.depuis + internal.gt_temps_de_parole();
      if now() >= v_echeance then
        update internal.grande_table_places pl
        set manques = pl.manques + 1, absent = pl.manques + 1 >= internal.gt_absent_apres()
        where pl.partie = v_p.id and pl.place = v_q;
        if not internal.gt_appliquer(v_p.id, v_q, internal.gt_geste_par_defaut(v_p.donne, v_q), 0, v_echeance) then exit; end if;
        continue;
      end if;
      exit;
    end if;
  end loop;
end $$;

-- Chaque minute (pg_cron) : le temps passe même quand plus personne ne regarde.
create or replace function internal.gt_reveil() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform internal.gt_avancer();
end $$;

-- Les parties commencées aujourd'hui (heure de Paris) par un compte.
create or replace function internal.gt_parties_du_jour(p_user uuid) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer
  from internal.grande_table_places pl join internal.grande_table_parties p on p.id = pl.partie
  where pl.user_id = p_user and (p.debut at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date
$$;

-- Le compte est assis à une partie en cours (avec des jetons).
create or replace function internal.gt_assis(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from internal.grande_table t join internal.grande_table_places pl on pl.partie = t.partie
    where t.id and t.phase = 'jeu' and pl.user_id = p_user and not pl.elimine)
$$;

/* ---------- Ce que voit l'écran ---------- */

-- L'état entier de la table pour le compte `p_user` (EtatDeLaTable de contrat-grande-table.ts).
create or replace function internal.gt_etat_json(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_t internal.grande_table;
  v_p internal.grande_table_parties;
  v_d internal.gt_donne;
  v_jeu boolean;
  v_place integer;
  v_places jsonb := '[]'::jsonb;
  v_pots jsonb := '[]'::jsonb;
  v_mises integer;
  v_gains jsonb;
  v_resultats jsonb;
  v_file jsonb;
  v_rang integer;
  v_gestes jsonb;
  v_montre boolean;
begin
  select * into v_t from internal.grande_table t where t.id;
  if v_t.partie is not null then select * into v_p from internal.grande_table_parties p where p.id = v_t.partie; end if;
  v_d := v_p.donne;
  -- (une donne a des champs vides, la fin de son tour par exemple : `v_d is not null` serait faux)
  v_jeu := v_t.phase = 'jeu' and v_p.id is not null;
  v_montre := v_jeu and coalesce(v_d.fini, false) and v_d.gains -> 0 ->> 'valeur' is not null;
  if v_t.phase in ('jeu', 'fin') then
    select pl.place into v_place from internal.grande_table_places pl where pl.partie = v_p.id and pl.user_id = p_user;
    select coalesce(jsonb_agg(jsonb_build_object(
      'place', pl.place,
      'pseudo', pl.nom,
      'tenue', pl.tenue,
      'moi', pl.user_id is not distinct from p_user,
      'tapis', case when v_jeu and v_d.joue[pl.place + 1] then v_d.tapis[pl.place + 1] else pl.tapis end,
      'mise', case when v_jeu then v_d.mise[pl.place + 1] else 0 end,
      'couche', v_jeu and v_d.couche[pl.place + 1],
      'elimine', pl.elimine,
      'absent', pl.absent,
      'cartes', case when v_jeu and v_d.joue[pl.place + 1] and (pl.user_id = p_user or (v_montre and pl.place = any (v_d.montrees)))
        then internal.gt_cartes_json(array[v_d.cartes[pl.place * 2 + 1], v_d.cartes[pl.place * 2 + 2]]) end,
      'aDesCartes', v_jeu and v_d.joue[pl.place + 1],
      'dernier', case when v_jeu and v_d.dernier[pl.place + 1] is not null
        then jsonb_build_object('geste', v_d.dernier[pl.place + 1], 'montant', v_d.dernier_montant[pl.place + 1]) end
    ) order by pl.place), '[]'::jsonb) into v_places
    from internal.grande_table_places pl where pl.partie = v_p.id;
  end if;
  if v_jeu and not v_d.fini then
    -- Les pots du milieu : sans les mises du tour, encore devant les sièges.
    v_pots := internal.gt_pots(v_d);
    select coalesce(sum(m), 0) into v_mises from unnest(v_d.mise) m;
    if jsonb_array_length(v_pots) > 0 then
      v_pots := jsonb_set(v_pots, array[(jsonb_array_length(v_pots) - 1)::text, 'montant'],
        to_jsonb((v_pots -> -1 ->> 'montant')::integer - v_mises));
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('montant', (p ->> 'montant')::integer)), '[]'::jsonb) into v_pots
    from jsonb_array_elements(v_pots) p where (p ->> 'montant')::integer > 0;
    if v_place is not null and v_d.a_qui = v_place
       and not exists (select 1 from internal.grande_table_places pl where pl.partie = v_p.id and pl.place = v_place and pl.absent) then
      v_gestes := internal.gt_permis(v_d, v_place);
    end if;
  end if;
  if v_jeu and v_d.fini then
    select jsonb_agg(jsonb_build_object('place', g.place, 'montant', g.montant, 'pot', g.pot,
      'main', case when g.valeur is null then null else internal.gt_nom(g.valeur) end,
      'cinq', case when jsonb_typeof(g.cinq) = 'array' then internal.gt_cartes_json(array(select jsonb_array_elements_text(g.cinq)::integer)) end) order by g.pot, g.place)
    into v_gains
    from (
      select (x ->> 'place')::integer as place, sum((x ->> 'montant')::integer)::integer as montant, min((x ->> 'pot')::integer) as pot,
        min((x ->> 'valeur')::integer) as valeur, (array_agg(x -> 'cinq' order by (x ->> 'pot')::integer))[1] as cinq
      from jsonb_array_elements(v_d.gains) x group by 1
    ) g;
  end if;
  if v_t.phase = 'fin' then
    select jsonb_agg(jsonb_build_object('pseudo', r.nom, 'tenue', r.tenue, 'moi', r.user_id is not distinct from p_user,
      'jetons', r.tapis, 'net', r.tapis - internal.gt_cave(), 'rang', r.rang) order by r.rang)
    into v_resultats
    from (select pl.*, row_number() over (order by pl.tapis desc, pl.sorti desc, pl.place)::integer as rang
          from internal.grande_table_places pl where pl.partie = v_p.id) r;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('rang', f.rang, 'pseudo', coalesce(g.j ->> 'nom', 'Gaulois'),
      'tenue', g.j -> 'tenue', 'moi', f.user_id = p_user, 'pret', f.pret) order by f.rang), '[]'::jsonb),
    max(f.rang) filter (where f.user_id = p_user)
  into v_file, v_rang
  from (select x.*, row_number() over (order by x.depuis, x.user_id)::integer as rang from internal.grande_table_file x) f
  cross join lateral (select internal.duel_gaulois_json(f.user_id) as j) g;
  return jsonb_build_object(
    'ok', true,
    'maintenant', now(),
    'phase', v_t.phase,
    'partie', case when v_t.phase = 'repos' then null else v_t.partie end,
    'donne', coalesce(v_p.numero, 0),
    'donnes_au_plus', internal.gt_donnes_au_plus(),
    'cave', internal.gt_cave(),
    'blindes', case when v_jeu then jsonb_build_array(v_d.petite, v_d.grosse) else jsonb_build_array(5, 10) end,
    'tour', case when v_jeu then v_d.tour end,
    'tableau', case when v_jeu then internal.gt_cartes_json(v_d.tableau) else '[]'::jsonb end,
    'pots', v_pots,
    'bouton', case when v_jeu then v_d.bouton end,
    'a_qui', case when v_jeu and not v_d.fini then v_d.a_qui end,
    'jusqu_a', case
      when v_jeu and not v_d.fini then v_p.depuis + internal.gt_temps_de_parole()
      when v_t.phase in ('appel', 'fin') then v_t.jusqu_a
    end,
    'places', v_places,
    'gains', v_gains,
    'fil', coalesce((select jsonb_agg(x.fait order by x.n) from (
      select f.fait, f.n from internal.grande_table_fil f where f.partie = v_t.partie order by f.n desc limit 40) x), '[]'::jsonb),
    'file', v_file,
    'regardent', (select count(*) from internal.grande_table_regards r where r.vu_le > now() - interval '10 seconds'),
    'resultats', v_resultats,
    'moi', jsonb_build_object(
      'place', v_place,
      'rang', v_rang,
      'gestes', v_gestes,
      'god', internal.casino_en_essai(p_user),
      'solde', coalesce((select s.solde from internal.stateres_soldes s where s.user_id = p_user), 0))
  );
end $$;

/* ---------- Les appels du site ---------- */

-- Tout l'écran de la table ; compte ce compte parmi ceux qui regardent. Lu chaque seconde : hors de la limite d'actions.
-- Refus : ceux du compte (not_signed_in, suspended, not_validated, no_gaulois).
create or replace function public.get_grande_table() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  begin
    v_uid := internal.village_acheteur();
    perform internal.gt_avancer();
    -- Une écriture toutes les quatre secondes au plus par spectateur : assez pour compter ceux des dix dernières.
    insert into internal.grande_table_regards as r (user_id, vu_le) values (v_uid, now())
    on conflict (user_id) do update set vu_le = excluded.vu_le where r.vu_le < now() - interval '4 seconds';
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Prend un rang dans la file. Refus, dans l'ordre : rate_limited, ceux du compte, casino_ferme, table_fermee, mode_god,
-- deja_assis, limite_du_jour.
create or replace function public.entrer_file_grande_table() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_commencer();
    if not internal.gt_ouverte() then perform internal.fail('table_fermee'); end if;
    if internal.casino_en_essai(v_uid) then perform internal.fail('mode_god'); end if;
    perform internal.gt_avancer();
    if internal.gt_assis(v_uid) then perform internal.fail('deja_assis'); end if;
    if internal.gt_parties_du_jour(v_uid) >= internal.gt_parties_par_jour() then perform internal.fail('limite_du_jour'); end if;
    insert into internal.grande_table_file (user_id) values (v_uid) on conflict (user_id) do nothing;
    perform internal.gt_avancer();
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Quitte la file ; une cave déjà prise (« Je suis là ») est rendue. Refus : rate_limited, ceux du compte.
create or replace function public.quitter_file_grande_table() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_pret boolean;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_joueur();
    -- Quitter rend la cave même si la table avait un souci en passant le temps.
    begin
      perform internal.gt_avancer();
    exception when others then
      null;
    end;
    delete from internal.grande_table_file f where f.user_id = v_uid returning f.pret into v_pret;
    if coalesce(v_pret, false) then
      insert into internal.stateres_mouvements (user_id, nature, montant, ref)
      values (v_uid, 'grande_table_cave_rendue', internal.gt_cave(), 'grande-table/file');
    end if;
    perform internal.gt_avancer();
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Appelé : « Je suis là ». La cave est prise. Refus : rate_limited, ceux du compte, casino_ferme, table_fermee, mode_god, pas_appele,
-- limite_du_jour, solde_insuffisant.
create or replace function public.prendre_place_grande_table() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_commencer();
    if not internal.gt_ouverte() then perform internal.fail('table_fermee'); end if;
    if internal.casino_en_essai(v_uid) then perform internal.fail('mode_god'); end if;
    perform internal.gt_avancer();
    if (select t.phase from internal.grande_table t where t.id) <> 'appel'
       or not exists (select 1 from (select f.user_id from internal.grande_table_file f order by f.depuis, f.user_id limit 6) a where a.user_id = v_uid) then
      perform internal.fail('pas_appele');
    end if;
    if not (select f.pret from internal.grande_table_file f where f.user_id = v_uid) then
      if internal.gt_parties_du_jour(v_uid) >= internal.gt_parties_par_jour() then perform internal.fail('limite_du_jour'); end if;
      perform internal.village_debiter(v_uid, 'grande_table_cave', internal.gt_cave(), 'grande-table/appel');
      update internal.grande_table_file f set pret = true where f.user_id = v_uid;
    end if;
    perform internal.gt_avancer();
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Un geste de la donne `p_donne` de la partie `p_partie` : coucher, parole, suivre, relancer (`p_montant` : la mise totale
-- du tour visée), tapis. Refus : rate_limited, ceux du compte, coup_refuse (ce n'est pas à lui, la donne a changé, le geste
-- n'est pas permis).
create or replace function public.jouer_grande_table(p_partie bigint, p_donne integer, p_geste text, p_montant integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_t internal.grande_table;
  v_p internal.grande_table_parties;
  v_place integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_joueur();
    perform internal.gt_avancer();
    select * into v_t from internal.grande_table t where t.id;
    if v_t.phase <> 'jeu' or v_t.partie is distinct from p_partie then perform internal.fail('coup_refuse'); end if;
    select * into v_p from internal.grande_table_parties p where p.id = p_partie for update;
    select pl.place into v_place from internal.grande_table_places pl where pl.partie = p_partie and pl.user_id = v_uid and not pl.elimine;
    if v_place is null or v_p.numero is distinct from p_donne or (v_p.donne).fini or (v_p.donne).a_qui is distinct from v_place then
      perform internal.fail('coup_refuse');
    end if;
    update internal.grande_table_places pl set manques = 0, absent = false where pl.partie = p_partie and pl.place = v_place;
    if not internal.gt_appliquer(p_partie, v_place, p_geste, p_montant, now()) then perform internal.fail('coup_refuse'); end if;
    perform internal.gt_avancer();
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Absent : « Je reviens ». Refus : rate_limited, ceux du compte.
create or replace function public.revenir_grande_table() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_joueur();
    perform internal.gt_avancer();
    update internal.grande_table_places pl set absent = false, manques = 0
    where pl.partie = (select t.partie from internal.grande_table t where t.id) and pl.user_id = v_uid;
    return internal.gt_etat_json(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Le mode GOD : les jetons rendus restent de vrais statères ---------- */

-- Une fois la partie commencée, ce qu'elle rend est vrai même si le titulaire allume un essai entre-temps : sinon, les
-- statères des autres joueurs disparaîtraient. La cave, elle, ne se prend jamais pendant un essai.
create or replace function internal.village_god_mouvement() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.nature ~ '^(god|test)_' then return new; end if;
  if not exists (select 1 from internal.village_god d where d.user_id = new.user_id) then return new; end if;
  if new.nature in ('victoire', 'pronostic_gain', 'pronostic_rendu', 'marche_vente', 'loterie_lot', 'don', 'marche_demande_rendue', 'coffre_rendu',
    'prix_baisse_rendu', 'duel_gain', 'duel_rendu', 'duel_saison', 'points_doubles', 'grande_table_rendu', 'grande_table_cave_rendue') then
    return new;
  end if;
  if new.nature in ('marche_achat', 'pronostic_mise', 'marche_demande', 'duel_mise', 'grande_table_cave') then perform internal.fail('mode_god'); end if;
  new.nature := left('test_' || new.nature, 32);
  return new;
end $$;
revoke all on function internal.village_god_mouvement() from public, anon, authenticated;

/* ---------- Les droits ---------- */

revoke all on table internal.grande_table_ouverte, internal.grande_table, internal.grande_table_parties, internal.grande_table_places,
  internal.grande_table_file, internal.grande_table_regards, internal.grande_table_fil from public, anon, authenticated;

revoke all on function internal.gt_blindes(integer) from public, anon, authenticated;
revoke all on function internal.gt_code(integer, integer[]) from public, anon, authenticated;
revoke all on function internal.gt_valeur_de_cinq(integer[]) from public, anon, authenticated;
revoke all on function internal.gt_meilleure(integer[]) from public, anon, authenticated;
revoke all on function internal.gt_nom(integer) from public, anon, authenticated;
revoke all on function internal.gt_suivante(internal.gt_donne, integer, text) from public, anon, authenticated;
revoke all on function internal.gt_reste_a_parler(internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_pots(internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_abattage(internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_finir_encheres(internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_suite(internal.gt_donne, integer) from public, anon, authenticated;
revoke all on function internal.gt_ouvrir(integer[], integer, integer, integer[]) from public, anon, authenticated;
revoke all on function internal.gt_permis(internal.gt_donne, integer) from public, anon, authenticated;
revoke all on function internal.gt_jouer(internal.gt_donne, integer, text, integer) from public, anon, authenticated;
revoke all on function internal.gt_geste_par_defaut(internal.gt_donne, integer) from public, anon, authenticated;
revoke all on function internal.gt_cave() from public, anon, authenticated;
revoke all on function internal.gt_donnes_au_plus() from public, anon, authenticated;
revoke all on function internal.gt_temps_de_parole() from public, anon, authenticated;
revoke all on function internal.gt_temps_de_l_appel() from public, anon, authenticated;
revoke all on function internal.gt_temps_de_la_fin() from public, anon, authenticated;
revoke all on function internal.gt_absent_apres() from public, anon, authenticated;
revoke all on function internal.gt_parties_par_jour() from public, anon, authenticated;
revoke all on function internal.gt_pause(internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_battre() from public, anon, authenticated;
revoke all on function internal.gt_cartes_json(integer[]) from public, anon, authenticated;
revoke all on function internal.gt_ouverte() from public, anon, authenticated;
revoke all on function internal.gt_fait(bigint, jsonb) from public, anon, authenticated;
revoke all on function internal.gt_nom_de(bigint, integer) from public, anon, authenticated;
revoke all on function internal.gt_noter_la_suite(bigint, internal.gt_donne, internal.gt_donne) from public, anon, authenticated;
revoke all on function internal.gt_appliquer(bigint, integer, text, integer, timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_ouvrir_donne(bigint, timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_fin_de_partie(bigint, timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_fin_de_donne(bigint, timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_appeler(timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_lancer(timestamptz) from public, anon, authenticated;
revoke all on function internal.gt_a_faire() from public, anon, authenticated;
revoke all on function internal.gt_avancer() from public, anon, authenticated;
revoke all on function internal.gt_reveil() from public, anon, authenticated;
revoke all on function internal.gt_parties_du_jour(uuid) from public, anon, authenticated;
revoke all on function internal.gt_assis(uuid) from public, anon, authenticated;
revoke all on function internal.gt_etat_json(uuid) from public, anon, authenticated;

revoke all on function public.get_grande_table() from public, anon, authenticated;
revoke all on function public.entrer_file_grande_table() from public, anon, authenticated;
revoke all on function public.quitter_file_grande_table() from public, anon, authenticated;
revoke all on function public.prendre_place_grande_table() from public, anon, authenticated;
revoke all on function public.jouer_grande_table(bigint, integer, text, integer) from public, anon, authenticated;
revoke all on function public.revenir_grande_table() from public, anon, authenticated;
grant execute on function public.get_grande_table() to authenticated;
grant execute on function public.entrer_file_grande_table() to authenticated;
grant execute on function public.quitter_file_grande_table() to authenticated;
grant execute on function public.prendre_place_grande_table() to authenticated;
grant execute on function public.jouer_grande_table(bigint, integer, text, integer) to authenticated;
grant execute on function public.revenir_grande_table() to authenticated;

-- Chaque minute : le temps de la table passe même quand plus personne ne la lit. La tâche porte un nom : la planifier de
-- nouveau la remplace. Sans pg_cron, rien n'est planifié (chaque appel de la table fait le même travail).
do $cron$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('gal-grande-table', '* * * * *', 'select internal.gt_reveil()');
  end if;
end $cron$;
