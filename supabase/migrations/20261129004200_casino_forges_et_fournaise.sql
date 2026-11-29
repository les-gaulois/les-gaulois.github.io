-- Les trois forges et la fournaise de la machine du forgeron, au casino des Gaulois (maquette « plus d'adrénaline » du
-- 28 novembre 2026, validée par le pilote ; règles du site : src/lib/village/casino/machine.ts ; doc :
-- docs/direction/43-le-casino-des-gaulois.md).
--
-- Avant de tirer, le joueur choisit sa forge. Chacune a sa table, sur 10 000 tirages, pour les cinq résultats de la ligne du
-- milieu (trois statères d'or, trois torques d'or, trois enseignes au sanglier, trois amphores, le gui au premier rouleau),
-- en fois la mise, mise comprise :
--   la douce   : 25 fois 40 sur 10 000, 10 fois 80, 5 fois 150, 2 fois 1 400, la mise rendue 3 000 ;
--   la vive    : 100 fois 20, 20 fois 80, 5 fois 150, 2 fois 1 000, la mise rendue 2 000 ;
--   l'ardente  : 250 fois 4, 50 fois 40, 10 fois 200, 3 fois 700, la mise rendue 1 250.
-- Dans les trois, la fournaise sort 100 fois sur 10 000 : trois braises (le sixième symbole) n'importe où dans les neuf cases,
-- avec une ligne qui ne paie pas. Ce qui reste ne rend rien. La ligne rend 8 350 dix-millièmes de mise dans chaque forge, la
-- fournaise 16,5 fois la mise en moyenne, soit 1 650 : chaque forge rend en moyenne exactement la mise.
--
-- La fournaise, tirée elle aussi avant que les rouleaux tournent : le nombre de braises à la fin (3 à 9 : 50, 24, 13, 6, 4,
-- 2 et 1 chances sur 100, 4 en moyenne), puis la valeur de chacune (1, 2, 3, 5, 10 ou 20 fois la mise : 30, 25, 15, 15, 10
-- et 5 chances sur 100, 4 en moyenne), puis les coups de marteau écrits pour ce nombre, au hasard parmi toutes les suites
-- possibles : chaque braise nouvelle remet les coups à trois ; trois coups sans braise, ou les neuf cases remplies, et c'est
-- fini. Les neuf cases remplies, la forge blanche, ajoutent 50 fois la mise. La fournaise rend la somme de ses braises, et la
-- forge blanche : 4 × 4 + 50 sur 100 = 16,5 fois la mise en moyenne, 9 × 20 + 50 = 230 fois au plus.
--
-- Comme le TypeScript, appel pour appel du même hasard (internal.casino_entier) : le résultat sur 10 000 dans la forge, puis
-- les neuf cases tirées au hasard parmi toutes celles qui le montrent (chaque case l'un des six symboles, sans poids, tirées
-- de nouveau tant qu'elles ne le disent pas : jamais de « presque gagné » fabriqué), puis la fournaise s'il y a lieu.
-- tests/unit/casino-machine-serveur.test.ts compare chaque étape au TypeScript sur le banc PGlite.
--
-- Mêmes règles d'argent que le tirage d'avant : le compte sous son verrou, la mise (200 au plus, en multiples de 10) et la
-- forge vérifiées avant toute mise (une forge inconnue : pari_invalide), la mise au journal des statères avant le tirage
-- (casino_mise), le gain après (casino_gain), le mode GOD sans mise ni gain, et rien qui puisse échouer après le tirage.
--
-- Ce qui s'ajoute, à côté de ce qui existe :
-- - les règles, internes : internal.casino_forge_fois, casino_forge_sur, casino_forge, casino_forge_resultat,
--   casino_forge_ligne, casino_forge_lire, casino_forge_cases, casino_forge_cases_json, casino_forge_selon,
--   casino_fournaise_sur, casino_fournaise_fins, casino_fournaise_valeurs, casino_fournaise_valeurs_sur,
--   casino_forge_blanche, casino_forge_fournaise, casino_fournaise_fois ;
-- - public.jouer_machine(p_mise, p_forge) : un tirage dans la forge choisie. public.jouer_machine(p_mise), la table d'avant,
--   reste telle quelle pour les écrans déjà ouverts ; p_forge n'a pas de valeur par défaut, pour qu'aucun appel ne soit
--   ambigu entre les deux.
-- Les contraintes de internal.casino_parties tiennent déjà : le plus gros rendu, 250 fois 200 = 50 000 à l'ardente (230 fois
-- 200 = 46 000 pour la fournaise), est permis (rendu au plus 50 000, depuis 20261128000500) ; le résultat n'a pas de
-- contrainte. Les annonces sur Discord (casino_annonces_a_envoyer) rendent le tirage tel qu'il a été gardé, forge et
-- fournaise comprises : le robot les recompte avec les règles du site. Ne remplace aucune fonction existante, n'efface rien,
-- ne touche aucune table ni aucune ligne, ne crée aucun statère. Rejouée, elle se remplace par la même.

/* ---------- Les tables des forges ---------- */

-- Ce que rend chaque résultat de la ligne (0 à 4), mise comprise, en fois la mise ; null pour une forge inconnue.
create or replace function internal.casino_forge_fois(p_forge text) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select case p_forge
    when 'douce' then array[25, 10, 5, 2, 1]
    when 'vive' then array[100, 20, 5, 2, 1]
    when 'ardente' then array[250, 50, 10, 3, 1]
  end
$$;

-- Leurs chances sur 10 000 ; null pour une forge inconnue.
create or replace function internal.casino_forge_sur(p_forge text) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select case p_forge
    when 'douce' then array[40, 80, 150, 1400, 3000]
    when 'vive' then array[20, 80, 150, 1000, 2000]
    when 'ardente' then array[4, 40, 200, 700, 1250]
  end
$$;

-- La fournaise : 100 fois sur 10 000, dans les trois forges.
create or replace function internal.casino_fournaise_sur() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 100 $$;

-- Le nombre de braises à la fin de la fournaise, de 3 à 9 : leurs chances sur 100.
create or replace function internal.casino_fournaise_fins() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[50, 24, 13, 6, 4, 2, 1] $$;

-- Ce que vaut une braise, en fois la mise, et ses chances sur 100.
create or replace function internal.casino_fournaise_valeurs() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[1, 2, 3, 5, 10, 20] $$;
create or replace function internal.casino_fournaise_valeurs_sur() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[30, 25, 15, 15, 10, 5] $$;

-- La forge blanche : les neuf cases remplies ajoutent 50 fois la mise.
create or replace function internal.casino_forge_blanche() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 50 $$;

-- La forge choisie : douce, vive ou ardente ; une autre est refusée (pari_invalide).
create or replace function internal.casino_forge(p_forge text) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
begin
  if internal.casino_forge_fois(p_forge) is null then perform internal.fail('pari_invalide'); end if;
  return p_forge;
end $$;

/* ---------- Le résultat et les cases ---------- */

-- Le résultat pour un nombre tiré de 0 à 9 999 dans une forge : la ligne, du plus rare au plus courant (0 à 4), puis la
-- fournaise (5), puis rien (-1).
create or replace function internal.casino_forge_resultat(p_r integer, p_forge text) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_sur integer[] := internal.casino_forge_sur(p_forge);
  v_reste integer := p_r;
  v_i integer;
begin
  for v_i in 1..5 loop
    if v_reste < v_sur[v_i] then return v_i - 1; end if;
    v_reste := v_reste - v_sur[v_i];
  end loop;
  return case when v_reste < internal.casino_fournaise_sur() then 5 else -1 end;
end $$;

-- Les neuf cases s'écrivent rouleau par rouleau, de haut en bas : la case k (1 à 9) est le rouleau (k - 1) / 3, la rangée
-- (k - 1) % 3 ; la ligne du milieu, les cases 2, 5 et 8. Ce que dit cette ligne : trois fois le même symbole de 0 à 3, le gui
-- au premier rouleau sans trois gui (4), ou rien (-1).
create or replace function internal.casino_forge_ligne(p_c integer[]) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_c[2] = p_c[5] and p_c[5] = p_c[8] and p_c[2] < 4 then p_c[2]
    when p_c[2] = 4 and not (p_c[5] = 4 and p_c[8] = 4) then 4
    else -1
  end
$$;

-- Ce que disent les neuf cases (symboles 0 à 5, 5 la braise) : trois braises n'importe où, la fournaise (5) ; une au plus,
-- la ligne du milieu ; null pour ce qu'un tirage ne montre jamais (deux braises, qui feraient un « presque la fournaise »,
-- quatre ou plus, ou trois avec une ligne qui paie).
create or replace function internal.casino_forge_lire(p_c integer[]) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_braises integer := (select count(*) from unnest(p_c) s where s = 5)::integer;
  v_ligne integer := internal.casino_forge_ligne(p_c);
begin
  if v_braises = 2 or v_braises > 3 then return null; end if;
  if v_braises = 3 then return case when v_ligne = -1 then 5 else null end; end if;
  return v_ligne;
end $$;

-- Les neuf cases d'un résultat, prises au hasard parmi toutes celles qui le montrent : la ligne du milieu (fixée pour un
-- trio, le gui au premier rouleau pour le gui, sinon tirée), puis, rouleau par rouleau, la case du haut et celle du bas ;
-- on recommence tant que les cases ne disent pas ce résultat. Un appel au hasard après l'autre, dans l'ordre du TypeScript.
create or replace function internal.casino_forge_cases(p_resultat integer) returns integer[]
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_m integer[];
  v_c integer[];
  v_k integer;
begin
  loop
    if p_resultat between 0 and 3 then
      v_m := array[p_resultat, p_resultat, p_resultat];
    else
      v_m := '{}';
      if p_resultat = 4 then v_m := array[4]; else v_m := v_m || internal.casino_entier(6); end if;
      v_m := v_m || internal.casino_entier(6);
      v_m := v_m || internal.casino_entier(6);
    end if;
    v_c := '{}';
    for v_k in 1..3 loop
      v_c := v_c || internal.casino_entier(6);
      v_c := v_c || v_m[v_k];
      v_c := v_c || internal.casino_entier(6);
    end loop;
    exit when internal.casino_forge_lire(v_c) is not distinct from p_resultat;
  end loop;
  return v_c;
end $$;

-- Les neuf cases comme l'écran les lit : trois rouleaux de trois cases, de haut en bas.
create or replace function internal.casino_forge_cases_json(p_c integer[]) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_array(
    jsonb_build_array(p_c[1], p_c[2], p_c[3]),
    jsonb_build_array(p_c[4], p_c[5], p_c[6]),
    jsonb_build_array(p_c[7], p_c[8], p_c[9]))
$$;

/* ---------- La fournaise ---------- */

-- Un tirage selon une table de chances (sa somme, le total) : la place tirée, de 1 au nombre de places.
create or replace function internal.casino_forge_selon(p_sur integer[]) returns integer
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_r integer := internal.casino_entier((select sum(s) from unnest(p_sur) s)::integer);
  v_i integer;
begin
  for v_i in 1..cardinality(p_sur) loop
    if v_r < p_sur[v_i] then return v_i; end if;
    v_r := v_r - p_sur[v_i];
  end loop;
  return cardinality(p_sur);
end $$;

-- La fournaise après trois braises dans les cases p_c : { braises: [{ case, fois }], coups: [[cases]], blanche }. Les cases
-- se comptent de 0 à 8 (rouleau × 3 + rangée) ; les braises dans l'ordre où elles se posent, les trois du tirage d'abord.
-- Dans l'ordre du TypeScript (tirerLaFournaise) : le nombre de braises à la fin, la valeur de chacune, puis, s'il en tombe
-- de nouvelles, en combien de coups (chaque suite possible, faite de ces coups et de 0 à 2 coups vides avant chacun, a la
-- même chance), où se coupent les parts, et pour chaque coup ses coups vides puis ses cases, prises parmi les libres. Enfin
-- les trois coups sans braise qui éteignent le feu, sauf si les neuf cases sont remplies.
create or replace function internal.casino_forge_fournaise(p_c integer[]) returns jsonb
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_depart integer[] := '{}';
  v_libres integer[] := '{}';
  v_fin integer;
  v_valeurs integer[] := '{}';
  v_nouvelles integer;
  v_ordre integer[];
  v_coups jsonb := '[]';
  v_poids integer[] := '{}';
  v_parmi integer;
  v_trois integer;
  v_m integer;
  v_possibles integer[] := '{}';
  v_coupes integer[] := '{}';
  v_bornes integer[];
  v_ici integer[];
  v_i integer;
  v_k integer;
  v_p integer;
begin
  for v_k in 0..8 loop
    if p_c[v_k + 1] = 5 then v_depart := v_depart || v_k; else v_libres := v_libres || v_k; end if;
  end loop;
  v_fin := 2 + internal.casino_forge_selon(internal.casino_fournaise_fins());
  for v_i in 1..v_fin loop
    v_valeurs := v_valeurs || (internal.casino_fournaise_valeurs())[internal.casino_forge_selon(internal.casino_fournaise_valeurs_sur())];
  end loop;
  v_nouvelles := v_fin - cardinality(v_depart);
  v_ordre := v_depart;
  if v_nouvelles > 0 then
    -- m coups qui posent des braises (1 à v_nouvelles) : (v_nouvelles - 1 parmi m - 1) façons de couper, 3 puissance m
    -- façons de placer les coups vides.
    v_parmi := 1;
    v_trois := 3;
    for v_i in 0..v_nouvelles - 1 loop
      v_poids := v_poids || (v_parmi * v_trois);
      v_parmi := v_parmi * (v_nouvelles - 1 - v_i) / (v_i + 1);
      v_trois := v_trois * 3;
    end loop;
    v_m := internal.casino_forge_selon(v_poids);
    for v_i in 1..v_nouvelles - 1 loop
      v_possibles := v_possibles || v_i;
    end loop;
    for v_i in 1..v_m - 1 loop
      v_k := internal.casino_entier(cardinality(v_possibles)) + 1;
      v_coupes := v_coupes || v_possibles[v_k];
      v_possibles := v_possibles[1:v_k - 1] || v_possibles[v_k + 1:];
    end loop;
    v_coupes := coalesce((select array_agg(x order by x) from unnest(v_coupes) x), '{}');
    v_bornes := array[0] || v_coupes || v_nouvelles;
    for v_p in 1..v_m loop
      for v_i in 1..internal.casino_entier(3) loop
        v_coups := v_coups || jsonb_build_array('[]'::jsonb);
      end loop;
      v_ici := '{}';
      for v_i in 1..(v_bornes[v_p + 1] - v_bornes[v_p]) loop
        v_k := internal.casino_entier(cardinality(v_libres)) + 1;
        v_ici := v_ici || v_libres[v_k];
        v_libres := v_libres[1:v_k - 1] || v_libres[v_k + 1:];
      end loop;
      v_ici := (select array_agg(x order by x) from unnest(v_ici) x);
      v_coups := v_coups || jsonb_build_array(to_jsonb(v_ici));
      v_ordre := v_ordre || v_ici;
    end loop;
  end if;
  if v_fin < 9 then
    for v_i in 1..3 loop
      v_coups := v_coups || jsonb_build_array('[]'::jsonb);
    end loop;
  end if;
  return jsonb_build_object(
    'braises', (select jsonb_agg(jsonb_build_object('case', v_ordre[i], 'fois', v_valeurs[i]) order by i) from generate_subscripts(v_ordre, 1) i),
    'coups', v_coups,
    'blanche', v_fin = 9);
end $$;

-- Ce que rend une fournaise, en fois la mise : la somme de ses braises, et la forge blanche.
create or replace function internal.casino_fournaise_fois(p_f jsonb) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select coalesce((select sum((b ->> 'fois')::integer) from jsonb_array_elements(p_f -> 'braises') b), 0)::integer
    + case when (p_f ->> 'blanche')::boolean then internal.casino_forge_blanche() else 0 end
$$;

/* ---------- Le tirage ---------- */

-- Un tirage dans la forge p_forge : { ok, partie, jeu, mise, rendu, god, solde_apres, mise_du_jour, reste_du_jour, resultat,
-- forge, cases, fournaise }. La fournaise : null, sauf pour le résultat 5.
create or replace function public.jouer_machine(p_mise integer, p_forge text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_god boolean;
  v_mise integer;
  v_forge text;
  v_partie bigint;
  v_res integer;
  v_cases integer[];
  v_fournaise jsonb;
  v_fois integer;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.casino_commencer();
    v_mise := internal.casino_mise(p_mise);
    v_forge := internal.casino_forge(p_forge);
    v_god := internal.casino_en_essai(v_uid);
    v_partie := internal.casino_nouvelle_partie(v_uid, 'machine', v_god, v_mise, jsonb_build_object('mise', v_mise, 'forge', v_forge));
    v_res := internal.casino_forge_resultat(internal.casino_entier(10000), v_forge);
    v_cases := internal.casino_forge_cases(v_res);
    if v_res = 5 then
      v_fournaise := internal.casino_forge_fournaise(v_cases);
      v_fois := internal.casino_fournaise_fois(v_fournaise);
    else
      v_fournaise := null;
      v_fois := case when v_res < 0 then 0 else (internal.casino_forge_fois(v_forge))[v_res + 1] end;
    end if;
    return internal.casino_finir(v_uid, v_partie, v_mise * v_fois,
      jsonb_build_object('jeu', 'machine', 'resultat', v_res, 'forge', v_forge, 'cases', internal.casino_forge_cases_json(v_cases), 'fournaise', v_fournaise));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les droits ---------- */

-- Les règles restent fermées aux visiteurs et aux membres ; le tirage s'ouvre aux seuls comptes connectés, comme celui
-- d'avant.
do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.casino_forge_fois(text)', 'internal.casino_forge_sur(text)', 'internal.casino_fournaise_sur()',
    'internal.casino_fournaise_fins()', 'internal.casino_fournaise_valeurs()', 'internal.casino_fournaise_valeurs_sur()',
    'internal.casino_forge_blanche()', 'internal.casino_forge(text)', 'internal.casino_forge_resultat(integer, text)',
    'internal.casino_forge_ligne(integer[])', 'internal.casino_forge_lire(integer[])', 'internal.casino_forge_cases(integer)',
    'internal.casino_forge_cases_json(integer[])', 'internal.casino_forge_selon(integer[])',
    'internal.casino_forge_fournaise(integer[])', 'internal.casino_fournaise_fois(jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
  revoke all on function public.jouer_machine(integer, text) from public, anon, authenticated;
  grant execute on function public.jouer_machine(integer, text) to authenticated;
end $$;
