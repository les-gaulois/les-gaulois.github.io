-- « La main de Gaulois », le nouveau duel de cartes de « Mon Gaulois » : le moteur du serveur, version 1 (phase 1 du
-- chantier, 28 novembre 2026). La maquette jouable v21 a été validée par le pilote le 28 novembre 2026 (« Oui, on
-- construit »). « Coup pour coup » reste en ligne à côté : cette migration ne touche à aucune de ses tables ni fonctions.
--
-- Le moteur en TypeScript (`supabase/functions/code-discord/duel/main/`) et ces fonctions rendent les mêmes duels au bit
-- près : `tests/unit/main-parite.test.ts` les compare sur le banc PGlite, duels entiers machine contre machine. Tout est en
-- entiers :
-- - une carte vaut 10 de force (plus 4 de la base à l'épique, 1 par navire de guerre…) ; les multiplicateurs sont en
--   centièmes ; un score vaut la force, fois le multiplicateur de la combinaison, fois celui du familier des légendes,
--   divisé par 10 000, arrondi vers le bas ;
-- - le hasard est le générateur de Park et Miller : graine suivante = graine fois 48 271, modulo 2 147 483 647 ; un entier
--   de 0 à k - 1 vaut (graine fois k) divisé par 2 147 483 647 ; une chance de 1 sur n réussit quand la graine fois n
--   reste sous 2 147 483 647. Jamais exp, ln, power ni nombre à virgule.
--
-- Ce qu'elle installe :
-- - internal.main_ouverte : l'interrupteur, FERMÉ au départ (le pilote l'ouvre lui-même le moment venu) ;
-- - internal.main_familles : les seize familles, leurs pièces et leur bonus (bloc écrit par scripts/fabriquer-sql-main.ts) ;
-- - internal.main_cartes : une vue sur internal.duel_cartes, le catalogue de « Coup pour coup », que sa migration tient à
--   jour après chaque objet ajouté ;
-- - le type internal.main_camp, et les fonctions internal.main_* du moteur.
--
-- Une carte en jeu est désignée par sa place dans le paquet du camp (de 0 à n - 1). Le camp garde la fiche de chacune
-- (`cartes`), 28 entiers par place, à partir de place fois 28 plus 1 : rang au catalogue, emplacement (0 arme, 1 tête,
-- 2 haut, 3 pieds, 4 bas), rareté (0 base à 7 divin), famille (-1 : aucune), pièces de sa famille, puis les 23 mots-clés
-- dans l'ordre du moteur : + 6 saigne, + 7 perce, + 8 brule, + 9 epines, + 10 rempart, + 11 regal, + 12 rage, + 13 elan,
-- + 14 assomme, + 15 ardeur, + 16 gel, + 17 vif, + 18 lourd, + 19 vampire, + 20 reveil, + 21 plein, + 22 inarretable,
-- + 23 voleElan, + 24 antiFatigue, + 25 purge, + 26 muraille, + 27 execute, + 28 infatigable.
-- Le bonus de l'alliance active (`bonus`), 12 entiers : 1 vie, 2 ravitaillement, 3 défense, 4 usure en moins, 5 usure de
-- l'autre, 6 transport, 7 fanfare, 8 rage, 9 fusée, 10 armes, 11 armée complète (centièmes), 12 alliance (centièmes).
--
-- À FINIR EN PHASE 2, dans ce même fichier tant qu'il n'est pas collé : la table des parties (camps, graine, manche, issue,
-- pose de la machine gardée face cachée), et les fonctions d'écran, réservées à internal.main_permis : la lecture de la
-- partie (sans la main ni la pose de la machine), commencer contre la machine (son paquet modeste et son familier tirés
-- par internal.main_paquet_modeste et internal.main_familier_de_la_machine), défausser, poser, abandonner. Contre un
-- joueur, la machine se défausse puis pose dès l'ouverture de la manche, avant lui.

/* ---------- L'interrupteur ---------- */

create table if not exists internal.main_ouverte (
  id boolean primary key default true check (id),
  ouvert boolean not null default false,
  maj_le timestamptz not null default now()
);
insert into internal.main_ouverte (id, ouvert) values (true, false) on conflict (id) do nothing;

-- La version du moteur installée (celle que dit la ligne de contrôle).
create or replace function internal.main_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- Le compte peut-il voir et jouer « La main de Gaulois » ? Ouvert à tous, ou seulement le titulaire tant qu'il est fermé.
create or replace function internal.main_permis(p_uid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select o.ouvert from internal.main_ouverte o where o.id), false)
    or exists (select 1 from public.private_links l join internal.stateres_don_titulaire t on t.discord_id = l.discord_id where l.user_id = p_uid)
$$;

/* ---------- Les familles et les cartes ---------- */

create table if not exists internal.main_familles (
  rang integer primary key check (rang between 0 and 15),
  famille text not null unique,
  pieces integer not null check (pieces between 2 and 5),
  bonus integer[] not null check (cardinality(bonus) = 12)
);

-- <main-familles> : écrit par scripts/fabriquer-sql-main.ts ; ne pas modifier à la main.
insert into internal.main_familles (rang, famille, pieces, bonus) values
  (0, 'forge', 3, '{0,0,0,0,0,0,0,0,0,1,0,0}'),
  (1, 'mer', 3, '{0,1,0,0,0,0,0,0,0,0,0,0}'),
  (2, 'cuisine', 3, '{0,1,0,0,0,0,0,0,0,0,0,0}'),
  (3, 'armee', 3, '{0,0,0,0,0,0,0,0,0,0,500,0}'),
  (4, 'neige', 3, '{0,0,0,1,0,0,0,0,0,0,0,0}'),
  (5, 'bronze', 3, '{0,0,2,0,0,0,0,0,0,0,0,0}'),
  (6, 'fer', 3, '{0,0,1,0,0,0,0,0,0,0,0,0}'),
  (7, 'fete', 3, '{3,0,0,0,0,0,0,0,0,0,0,0}'),
  (8, 'plumes', 3, '{0,0,0,0,0,1,0,0,0,0,0,0}'),
  (9, 'fanfare', 2, '{0,0,0,0,0,0,1,0,0,0,0,0}'),
  (10, 'sauvage', 3, '{0,0,0,0,0,0,0,1,0,0,0,0}'),
  (11, 'or', 2, '{0,0,0,0,0,0,0,0,0,0,0,200}'),
  (12, 'introuvable', 2, '{3,0,0,0,0,0,0,0,0,0,0,0}'),
  (13, 'vache', 2, '{0,1,0,0,0,0,0,0,0,0,0,0}'),
  (14, 'atomique', 2, '{0,0,0,1,2,0,0,0,0,0,0,0}'),
  (15, 'fusee', 2, '{0,0,0,0,0,0,0,0,5,0,0,0}')
on conflict (rang) do update set famille = excluded.famille, pieces = excluded.pieces, bonus = excluded.bonus;
-- </main-familles>

-- Les cartes du duel : celles de « Coup pour coup », les chiffres des onze mots-clés ordinaires ramenés à 1 au plus.
create or replace view internal.main_cartes as
select c.objet, c.rang,
  array_position(array['arme', 'tete', 'haut', 'pieds', 'bas']::text[], c.emplacement) - 1 as slot,
  array_position(array['base', 'commun', 'peu-commun', 'epique', 'mystique', 'legendaire', 'saison', 'divin']::text[], c.rarete) - 1 as rar,
  coalesce(f.rang, -1) as fam,
  coalesce(f.pieces, 0) as pieces,
  array(
    select case when m.o <= 11 then least(1, coalesce((c.mots ->> m.mot)::integer, 0)) else coalesce((c.mots ->> m.mot)::integer, 0) end
    from unnest(array['saigne', 'perce', 'brule', 'epines', 'rempart', 'regal', 'rage', 'elan', 'assomme', 'ardeur', 'gel', 'vif',
      'lourd', 'vampire', 'reveil', 'plein', 'inarretable', 'voleElan', 'antiFatigue', 'purge', 'muraille', 'execute',
      'infatigable']::text[]) with ordinality as m(mot, o)
    order by m.o
  ) as k
from internal.duel_cartes c
left join internal.main_familles f on f.famille = c.panoplie;

/* ---------- Le camp ---------- */

do $$
begin
  create type internal.main_camp as (
    cartes integer[],
    pioche integer[],
    main integer[],
    defausse integer[],
    vie integer,
    vie_max integer,
    elan integer,
    elan_p integer,
    gel_p integer,
    saign integer,
    bas_uses integer,
    pan integer,
    bonus integer[],
    coup_bonus integer,
    fusee_faite boolean,
    limite integer,
    machine integer,
    moins integer,
    moins_p integer,
    perte integer,
    defausses integer,
    comp integer,
    comp_n integer
  );
exception when duplicate_object then null;
end $$;

/* ---------- Le hasard ---------- */

-- Mélange (Fisher et Yates, de la fin vers le début) : rend le tableau mélangé et la graine où en est le hasard.
create or replace function internal.main_melanger(p_a integer[], p_g bigint, out o_a integer[], out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  i integer;
  j integer;
  t integer;
begin
  o_a := coalesce(p_a, '{}'::integer[]);
  o_g := p_g;
  for i in reverse coalesce(cardinality(o_a), 0) - 1 .. 1 loop
    o_g := (o_g * 48271) % 2147483647;
    j := (o_g * (i + 1)) / 2147483647;
    t := o_a[i + 1];
    o_a[i + 1] := o_a[j + 1];
    o_a[j + 1] := t;
  end loop;
end $$;

/* ---------- Le camp en jeu ---------- */

-- Pioche n cartes (par la fin de la pioche) ; une pioche vide reprend la défausse mélangée.
create or replace function internal.main_piocher(p_c internal.main_camp, p_n integer, p_g bigint, out o_c internal.main_camp, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  i integer;
  v_pioche integer[] := p_c.pioche;
  v_main integer[] := p_c.main;
  v_def integer[] := p_c.defausse;
  v_n integer;
  v_r record;
begin
  o_g := p_g;
  for i in 1 .. coalesce(p_n, 0) loop
    if coalesce(cardinality(v_pioche), 0) = 0 then
      exit when coalesce(cardinality(v_def), 0) = 0;
      v_r := internal.main_melanger(v_def, o_g);
      v_pioche := v_r.o_a;
      o_g := v_r.o_g;
      v_def := '{}';
    end if;
    v_n := cardinality(v_pioche);
    v_main := v_main || v_pioche[v_n];
    v_pioche := v_pioche[1 : v_n - 1];
  end loop;
  o_c := p_c;
  o_c.pioche := v_pioche;
  o_c.main := v_main;
  o_c.defausse := v_def;
end $$;

-- Un camp neuf, sans mélange : les fiches de son paquet, 200 de territoire. Une carte inconnue lève une erreur.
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
  v_c.cartes := v_cartes;
  v_c.pioche := '{}';
  v_c.main := '{}';
  v_c.defausse := '{}';
  v_c.vie := 200;
  v_c.vie_max := 200;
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
  return v_c;
end $$;

-- Le familier d'un camp : sa famille (0 Ferme, 1 Forêt, 2 Ciel et eaux, 3 Légendes, 4 Drôles) et sa rareté (0 commun à
-- 4 légendaire). Ferme : territoire au départ ; Forêt : force d'un assaut groupé ; Ciel et eaux : force après une manche
-- gagnée ; Légendes : multiplicateur en centièmes quand on est derrière ; Drôles : 1 chance sur n de doubler le score.
create or replace function internal.main_poser_familier(p_c internal.main_camp, p_fam integer, p_rang integer) returns internal.main_camp
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp := p_c;
  v_n integer;
begin
  if p_fam not between 0 and 4 or p_rang not between 0 and 4 then raise exception 'familier inconnu'; end if;
  v_n := (array[[15, 17, 20, 23, 26], [2, 2, 3, 3, 4], [2, 3, 3, 4, 5], [105, 106, 107, 108, 110], [50, 40, 30, 25, 20]])[p_fam + 1][p_rang + 1];
  v_c.comp := p_fam;
  v_c.comp_n := v_n;
  if p_fam = 0 then
    v_c.vie := v_c.vie + v_n;
    v_c.vie_max := v_c.vie_max + v_n;
  end if;
  return v_c;
end $$;

-- Un duel neuf : le paquet du camp 0 mélangé, puis celui du camp 1, 8 cartes en main chacun, puis les familiers
-- (p_familiers : famille et rareté du camp 0, puis du camp 1 ; une famille à -1 : aucun familier).
create or replace function internal.main_nouveau_duel(p_paquet0 text[], p_paquet1 text[], p_machines integer[], p_familiers integer[], p_graine bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_r record;
begin
  if p_graine is null or p_graine < 1 or p_graine >= 2147483647 then raise exception 'graine invalide'; end if;
  o_c0 := internal.main_nouveau_camp(p_paquet0, p_machines[1]);
  o_c1 := internal.main_nouveau_camp(p_paquet1, p_machines[2]);
  v_r := internal.main_melanger(array(select g from generate_series(0, cardinality(p_paquet0) - 1) g order by g), p_graine);
  o_c0.pioche := v_r.o_a;
  v_r := internal.main_melanger(array(select g from generate_series(0, cardinality(p_paquet1) - 1) g order by g), v_r.o_g);
  o_c1.pioche := v_r.o_a;
  o_g := v_r.o_g;
  v_r := internal.main_piocher(o_c0, 8, o_g);
  o_c0 := v_r.o_c;
  o_g := v_r.o_g;
  v_r := internal.main_piocher(o_c1, 8, o_g);
  o_c1 := v_r.o_c;
  o_g := v_r.o_g;
  if coalesce(p_familiers[1], -1) >= 0 then o_c0 := internal.main_poser_familier(o_c0, p_familiers[1], p_familiers[2]); end if;
  if coalesce(p_familiers[3], -1) >= 0 then o_c1 := internal.main_poser_familier(o_c1, p_familiers[3], p_familiers[4]); end if;
end $$;

-- Le début d'une manche (p_num : son numéro) : une défausse permise, puis, sauf à la première, la pioche (3, jusqu'à 8 en
-- main) et ce qui passe d'une manche à l'autre (blocus, force d'avance, embargo).
create or replace function internal.main_debut_de_manche(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_r record;
begin
  o_c0 := p_c0;
  o_c1 := p_c1;
  o_g := p_g;
  o_c0.defausses := 1;
  o_c1.defausses := 1;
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
end $$;

-- Jette les cartes du masque (sur la main) et en pioche autant ; les jetées vont à la défausse après la pioche.
create or replace function internal.main_defausser(p_c internal.main_camp, p_mask integer, p_g bigint, out o_c internal.main_camp, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_main integer[] := p_c.main;
  v_garde integer[] := '{}';
  v_jetees integer[] := '{}';
  j integer;
  v_r record;
begin
  for j in 1 .. coalesce(cardinality(v_main), 0) loop
    if (p_mask & (1 << (j - 1))) <> 0 then v_jetees := v_jetees || v_main[j]; else v_garde := v_garde || v_main[j]; end if;
  end loop;
  o_c := p_c;
  o_c.main := v_garde;
  v_r := internal.main_piocher(o_c, cardinality(v_jetees), p_g);
  o_c := v_r.o_c;
  o_g := v_r.o_g;
  o_c.defausse := o_c.defausse || v_jetees;
  o_c.defausses := greatest(0, o_c.defausses - 1);
end $$;

-- Pourquoi le joueur ne peut pas poser ces cartes (null : il peut). Un navire de guerre prend 2 places, un renfort en ouvre
-- une de plus.
create or replace function internal.main_refus_de_la_pose(p_c internal.main_camp, p_mask integer) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_places integer := 0;
  v_vif integer := 0;
  v_o integer;
  i integer;
begin
  if p_mask is null or p_mask <= 0 or p_mask >= (1 << v_n) then return 'Choisis au moins une carte de ta main.'; end if;
  for i in 1 .. v_n loop
    continue when (p_mask & (1 << (i - 1))) = 0;
    v_o := v_main[i] * 28;
    v_places := v_places + 1 + v_x[v_o + 18];
    if v_x[v_o + 17] > 0 then v_vif := 1; end if;
  end loop;
  if v_places > p_c.limite + v_vif then return (p_c.limite + v_vif) || ' places au plus cette manche.'; end if;
  return null;
end $$;

-- Pourquoi le joueur ne peut pas jeter ces cartes (null : il peut) : une défausse par manche, de 1 à 3 cartes.
create or replace function internal.main_refus_de_la_defausse(p_c internal.main_camp, p_mask integer) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_n integer := 0;
  v_m integer := p_mask;
begin
  if p_c.defausses <= 0 then return 'Plus de défausse cette manche.'; end if;
  if p_mask is null or p_mask <= 0 or p_mask >= (1 << coalesce(cardinality(p_c.main), 0)) then return 'Choisis au moins une carte de ta main.'; end if;
  while v_m <> 0 loop
    v_m := v_m & (v_m - 1);
    v_n := v_n + 1;
  end loop;
  if v_n > 3 then return '3 cartes au plus.'; end if;
  return null;
end $$;

/* ---------- Le score ---------- */

-- La somme d'un mot-clé (p_off : sa place dans la fiche) sur les cartes posées.
create or replace function internal.main_somme(p_cartes integer[], p_places integer[], p_off integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(sum(p_cartes[p * 28 + p_off]), 0)::integer from unnest(p_places) as p
$$;

-- La force de chaque carte de la main (dans l'ordre de la main), puis, en dernier, ce qui s'ajoute à toute pose du camp :
-- la force d'avance, la fusée, moins l'embargo, et la rage de son alliance quand il est derrière.
create or replace function internal.main_forces(p_c internal.main_camp, p_a internal.main_camp) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_b integer[] := p_c.bonus;
  v_main integer[] := p_c.main;
  v_derr boolean := p_c.vie < p_a.vie;
  v_atom boolean := p_a.vie <= 15;
  v_r integer[] := '{}';
  v_o integer;
  i integer;
begin
  for i in 1 .. coalesce(cardinality(v_main), 0) loop
    v_o := v_main[i] * 28;
    v_r := v_r || (10 + v_x[v_o + 18] + case when v_derr then v_x[v_o + 12] else 0 end + case when v_atom then v_x[v_o + 27] else 0 end
      + case when v_x[v_o + 2] = 0 then v_b[10] else 0 end + (array[4, 4, 4, 4, 0, 0, 0, 0])[v_x[v_o + 3] + 1]);
  end loop;
  return v_r || (p_c.elan + p_c.coup_bonus - p_c.moins + case when v_derr then v_b[8] else 0 end);
end $$;

-- Le score d'une pose (les places des cartes posées) et sa combinaison : 0 rien, 1 assaut groupé de 2, 2 de 3, 3 alliance,
-- 4 armée complète, 5 bombe H. Une pose vide vaut 0.
create or replace function internal.main_score(p_c internal.main_camp, p_a internal.main_camp, p_places integer[]) returns integer[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_b integer[] := p_c.bonus;
  v_derr boolean := p_c.vie < p_a.vie;
  v_atom boolean := p_a.vie <= 15;
  v_sum integer;
  v_w integer := 0;
  v_npl integer := 0;
  v_par integer[] := array[0, 0, 0, 0, 0];
  v_fc integer[] := array_fill(0, array[16]);
  v_pf integer[] := array_fill(0, array[16]);
  v_fs integer[] := array_fill(0, array[16]);
  v_pc integer[] := array_fill(0, array[16]);
  v_p integer;
  v_o integer;
  v_slot integer;
  v_fam integer;
  v_dist integer := 0;
  v_maxc integer := 0;
  v_v integer;
  v_m integer[] := array[100, 200, 300, 150, 400, 500];
  v_lab integer := 0;
  v_mult integer;
  v_f integer;
  v_fois integer;
begin
  if coalesce(cardinality(p_places), 0) = 0 then return array[0, 0]; end if;
  v_sum := p_c.elan + p_c.coup_bonus - p_c.moins + case when v_derr then v_b[8] else 0 end;
  foreach v_p in array p_places loop
    v_o := v_p * 28;
    v_slot := v_x[v_o + 2];
    v_fam := v_x[v_o + 4];
    v_sum := v_sum + 10 + v_x[v_o + 18] + case when v_derr then v_x[v_o + 12] else 0 end + case when v_atom then v_x[v_o + 27] else 0 end
      + case when v_slot = 0 then v_b[10] else 0 end + (array[4, 4, 4, 4, 0, 0, 0, 0])[v_x[v_o + 3] + 1];
    v_par[v_slot + 1] := v_par[v_slot + 1] + 1;
    if v_fam >= 0 then
      v_fc[v_fam + 1] := v_fc[v_fam + 1] + 1;
      v_fs[v_fam + 1] := v_fs[v_fam + 1] | (1 << v_slot);
      v_pc[v_fam + 1] := v_x[v_o + 5];
    end if;
    if v_x[v_o + 15] > 0 then
      v_w := v_w + 1;
      if v_fam >= 0 then v_pf[v_fam + 1] := v_pf[v_fam + 1] + 1; end if;
    end if;
    if v_x[v_o + 21] > 0 then v_npl := v_npl + 1; end if;
  end loop;
  v_sum := v_sum + v_npl;
  foreach v_v in array v_par loop
    if v_v > 0 then
      v_dist := v_dist + 1;
      if v_v > v_maxc then v_maxc := v_v; end if;
    end if;
  end loop;
  if v_maxc >= 2 and p_c.comp = 1 then v_sum := v_sum + p_c.comp_n; end if;
  if v_b[12] > 0 then v_m[4] := v_b[12]; end if;
  if v_b[11] > 0 then v_m[5] := v_b[11]; end if;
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
    if v_fc[v_f] >= 2 and v_fc[v_f] + v_w - v_pf[v_f] >= v_pc[v_f] and v_m[4] >= v_mult then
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
  v_fois := case when p_c.comp = 3 and p_c.vie < p_a.vie then p_c.comp_n else 100 end;
  return array[(greatest(0, v_sum)::bigint * v_mult * v_fois / 10000)::integer, v_lab];
end $$;

-- La famille de l'alliance que fait une pose (celle qui deviendrait active), ou -1.
create or replace function internal.main_alliance(p_c internal.main_camp, p_places integer[]) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_fc integer[] := array_fill(0, array[16]);
  v_pf integer[] := array_fill(0, array[16]);
  v_w integer := 0;
  v_new integer := -1;
  v_p integer;
  v_o integer;
  v_f integer;
begin
  foreach v_p in array coalesce(p_places, '{}'::integer[]) loop
    v_o := v_p * 28;
    v_f := v_x[v_o + 4];
    if v_f >= 0 then v_fc[v_f + 1] := v_fc[v_f + 1] + 1; end if;
    if v_x[v_o + 15] > 0 then
      v_w := v_w + 1;
      if v_f >= 0 then v_pf[v_f + 1] := v_pf[v_f + 1] + 1; end if;
    end if;
  end loop;
  foreach v_p in array coalesce(p_places, '{}'::integer[]) loop
    v_o := v_p * 28;
    v_f := v_x[v_o + 4];
    continue when v_f < 0 or v_fc[v_f + 1] < 2 or v_fc[v_f + 1] + v_w - v_pf[v_f + 1] < v_x[v_o + 5];
    if v_new < 0 or v_fc[v_f + 1] > v_fc[v_new + 1] or (v_fc[v_f + 1] = v_fc[v_new + 1] and v_f = p_c.pan) then v_new := v_f; end if;
  end loop;
  return v_new;
end $$;

/* ---------- La machine ---------- */

-- La meilleure pose (son masque sur la main), hors des cartes de p_interdit : le plus gros score, puis le moins de places.
-- Chaque pose se calcule depuis celle qui a une carte de moins (sa plus petite retirée). Rend 0 si aucune n'est permise.
create or replace function internal.main_meilleure_pose(p_c internal.main_camp, p_a internal.main_camp, p_interdit integer) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_b integer[] := p_c.bonus;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_forces integer[];
  v_bonus integer;
  v_xf integer;
  v_fa integer;
  v_m integer[] := array[100, 200, 300, 150, 400, 500];
  h_slot integer[] := '{}';
  h_fam integer[] := '{}';
  h_lourd integer[] := '{}';
  h_vif integer[] := '{}';
  h_pl integer[] := '{}';
  h_port integer[] := '{}';
  v_fc integer[] := array_fill(0, array[16]);
  v_pf integer[] := array_fill(0, array[16]);
  v_pc integer[] := array_fill(0, array[16]);
  v_w integer := 0;
  v_cand integer[] := '{}';
  v_cpieces integer[] := '{}';
  v_nc integer;
  v_full integer;
  v_t integer;
  a_cnt integer[];
  a_sum integer[];
  a_sh integer[];
  a_vif integer[];
  a_pl integer[];
  a_lb integer[];
  a_fc integer[];
  a_ft integer[];
  a_fs integer[];
  i integer;
  j integer;
  v_mask integer;
  v_p integer;
  v_o integer;
  v_q integer;
  v_s integer;
  v_v integer;
  v_dist integer;
  v_maxc integer;
  v_mult integer;
  v_sc integer;
  v_est boolean;
  v_best integer := -1;
  v_best_mask integer := 0;
  v_best_cnt integer := 99;
begin
  if v_n = 0 then return 0; end if;
  if v_n > 10 then raise exception 'main trop grande'; end if;
  v_forces := internal.main_forces(p_c, p_a);
  v_bonus := v_forces[v_n + 1];
  v_xf := case when p_c.comp = 3 and p_c.vie < p_a.vie then p_c.comp_n else 100 end;
  v_fa := case when p_c.comp = 1 then p_c.comp_n else 0 end;
  if v_b[12] > 0 then v_m[4] := v_b[12]; end if;
  if v_b[11] > 0 then v_m[5] := v_b[11]; end if;
  for i in 1 .. v_n loop
    v_o := v_main[i] * 28;
    h_slot := h_slot || v_x[v_o + 2];
    h_fam := h_fam || v_x[v_o + 4];
    h_lourd := h_lourd || v_x[v_o + 18];
    h_vif := h_vif || case when v_x[v_o + 17] > 0 then 1 else 0 end;
    h_pl := h_pl || case when v_x[v_o + 21] > 0 then 1 else 0 end;
    h_port := h_port || case when v_x[v_o + 15] > 0 then 1 else 0 end;
    if (p_interdit & (1 << (i - 1))) = 0 then
      if h_fam[i] >= 0 then
        v_fc[h_fam[i] + 1] := v_fc[h_fam[i] + 1] + 1;
        v_pc[h_fam[i] + 1] := v_x[v_o + 5];
      end if;
      if h_port[i] = 1 then
        v_w := v_w + 1;
        if h_fam[i] >= 0 then v_pf[h_fam[i] + 1] := v_pf[h_fam[i] + 1] + 1; end if;
      end if;
    end if;
  end loop;
  for j in 1 .. 16 loop
    if v_fc[j] >= 2 and v_fc[j] + v_w - v_pf[j] >= v_pc[j] then
      v_cand := v_cand || (j - 1);
      v_cpieces := v_cpieces || v_pc[j];
    end if;
  end loop;
  v_nc := cardinality(v_cand);
  v_full := (1 << v_n) - 1;
  v_t := v_full + 1;
  a_cnt := array_fill(0, array[v_t]);
  a_sum := array_fill(0, array[v_t]);
  a_sh := array_fill(0, array[v_t]);
  a_vif := array_fill(0, array[v_t]);
  a_pl := array_fill(0, array[v_t]);
  a_lb := array_fill(0, array[v_t]);
  a_fc := array_fill(0, array[greatest(1, v_t * v_nc)]);
  a_ft := array_fill(0, array[greatest(1, v_t * v_nc)]);
  a_fs := array_fill(0, array[greatest(1, v_t * v_nc)]);
  for v_mask in 1 .. v_full loop
    -- la plus petite carte du masque (i, à partir de 1) et le masque sans elle (v_p)
    if (v_mask & 1) = 1 then i := 1; else i := a_lb[(v_mask >> 1) + 1] + 1; end if;
    a_lb[v_mask + 1] := i;
    v_p := v_mask - (1 << (i - 1));
    a_cnt[v_mask + 1] := a_cnt[v_p + 1] + 1 + h_lourd[i];
    a_sum[v_mask + 1] := a_sum[v_p + 1] + v_forces[i];
    a_sh[v_mask + 1] := a_sh[v_p + 1] + (1 << (3 * h_slot[i]));
    a_vif[v_mask + 1] := a_vif[v_p + 1] | h_vif[i];
    a_pl[v_mask + 1] := a_pl[v_p + 1] + h_pl[i];
    for j in 1 .. v_nc loop
      v_q := (j - 1) * v_t;
      v_est := h_fam[i] = v_cand[j];
      a_fc[v_q + v_mask + 1] := a_fc[v_q + v_p + 1] + case when v_est then 1 else 0 end;
      a_ft[v_q + v_mask + 1] := a_ft[v_q + v_p + 1] + case when v_est or h_port[i] = 1 then 1 else 0 end;
      a_fs[v_q + v_mask + 1] := a_fs[v_q + v_p + 1] | case when v_est then 1 << h_slot[i] else 0 end;
    end loop;
    continue when (v_mask & p_interdit) <> 0;
    continue when a_cnt[v_mask + 1] > p_c.limite + a_vif[v_mask + 1];
    v_dist := 0;
    v_maxc := 0;
    for v_s in 0 .. 4 loop
      v_v := (a_sh[v_mask + 1] >> (3 * v_s)) & 7;
      if v_v > 0 then
        v_dist := v_dist + 1;
        if v_v > v_maxc then v_maxc := v_v; end if;
      end if;
    end loop;
    v_mult := v_m[1];
    if v_maxc >= 3 then
      if v_m[3] > v_mult then v_mult := v_m[3]; end if;
    elsif v_maxc = 2 and v_m[2] > v_mult then
      v_mult := v_m[2];
    end if;
    for j in 1 .. v_nc loop
      v_q := (j - 1) * v_t;
      if a_fc[v_q + v_mask + 1] >= 2 and a_ft[v_q + v_mask + 1] >= v_cpieces[j] and v_m[4] > v_mult then v_mult := v_m[4]; end if;
      if a_fs[v_q + v_mask + 1] = 31 and v_m[6] > v_mult then v_mult := v_m[6]; end if;
    end loop;
    if v_dist = 5 and v_m[5] > v_mult then v_mult := v_m[5]; end if;
    v_sc := (greatest(0, a_sum[v_mask + 1] + v_bonus + case when v_maxc >= 2 then v_fa else 0 end + a_pl[v_mask + 1])::bigint
      * v_mult * v_xf / 10000)::integer;
    if v_sc > v_best or (v_sc = v_best and a_cnt[v_mask + 1] < v_best_cnt) then
      v_best := v_sc;
      v_best_mask := v_mask;
      v_best_cnt := a_cnt[v_mask + 1];
    end if;
  end loop;
  return v_best_mask;
end $$;

-- L'armée que l'économe garde en réserve : 4 emplacements d'une même famille (la première de la main qui y arrive), sinon
-- 4 emplacements, chacun sa carte la plus forte ; 0 : aucune.
create or replace function internal.main_reserve(p_c internal.main_camp, p_a internal.main_camp) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_ft integer[] := internal.main_forces(p_c, p_a);
  v_fams integer[] := '{}';
  v_f integer;
  v_idx integer[];
  v_s integer;
  v_k integer;
  v_m integer;
  i integer;
begin
  for i in 1 .. v_n loop
    v_f := v_x[v_main[i] * 28 + 4];
    if v_f >= 0 and not (v_f = any (v_fams)) then v_fams := v_fams || v_f; end if;
  end loop;
  -- -99 : toutes les cartes, en dernier
  foreach v_f in array v_fams || -99 loop
    v_idx := array[0, 0, 0, 0, 0];
    for i in 1 .. v_n loop
      continue when v_f <> -99 and v_x[v_main[i] * 28 + 4] <> v_f;
      v_s := v_x[v_main[i] * 28 + 2] + 1;
      if v_idx[v_s] = 0 or v_ft[i] > v_ft[v_idx[v_s]] then v_idx[v_s] := i; end if;
    end loop;
    v_k := 0;
    v_m := 0;
    foreach i in array v_idx loop
      if i > 0 then
        v_k := v_k + 1;
        v_m := v_m | (1 << (i - 1));
      end if;
    end loop;
    if v_k = 4 then return v_m; end if;
  end loop;
  return 0;
end $$;

-- La pose de la machine (son masque sur la main) : 0 la gloutonne, 1 l'économe, 2 le hasard.
create or replace function internal.main_choisir(p_c internal.main_camp, p_a internal.main_camp, p_g bigint, out o_mask integer, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_idx integer[];
  v_k integer;
  v_cout integer;
  v_vif integer;
  v_o integer;
  v_res integer;
  v_m integer;
  v_r record;
  i integer;
begin
  o_g := p_g;
  o_mask := 0;
  if v_n = 0 then return; end if;
  if p_c.machine = 2 then
    v_r := internal.main_melanger(array(select g from generate_series(0, v_n - 1) g order by g), o_g);
    v_idx := v_r.o_a;
    o_g := (v_r.o_g * 48271) % 2147483647;
    v_k := 1 + ((o_g * least(v_n, p_c.limite)) / 2147483647)::integer;
    loop
      v_cout := 0;
      v_vif := 0;
      for i in 1 .. v_k loop
        v_o := v_main[v_idx[i] + 1] * 28;
        v_cout := v_cout + 1 + v_x[v_o + 18];
        if v_x[v_o + 17] > 0 then v_vif := 1; end if;
      end loop;
      exit when v_cout <= p_c.limite + v_vif or v_k = 1;
      v_k := v_k - 1;
    end loop;
    for i in 1 .. v_k loop o_mask := o_mask | (1 << v_idx[i]); end loop;
    return;
  end if;
  if p_c.machine = 1 and p_c.vie > 40 then
    v_res := internal.main_reserve(p_c, p_a);
    if v_res <> 0 and v_res <> (1 << v_n) - 1 then
      v_m := internal.main_meilleure_pose(p_c, p_a, v_res);
      if v_m <> 0 then
        o_mask := v_m;
        return;
      end if;
    end if;
  end if;
  o_mask := internal.main_meilleure_pose(p_c, p_a, 0);
end $$;

-- La défausse de la machine (son masque, 0 : rien) : elle garde sa meilleure pose ; si ce n'est ni une armée complète ni
-- une bombe H, elle jette (3 au plus) les cartes hors de cette pose dont l'emplacement y est déjà et qui n'ont pas une autre
-- carte de leur famille en main.
create or replace function internal.main_choisir_defausse(p_c internal.main_camp, p_a internal.main_camp) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_x integer[] := p_c.cartes;
  v_main integer[] := p_c.main;
  v_n integer := coalesce(cardinality(p_c.main), 0);
  v_best integer;
  v_pose integer[] := '{}';
  v_dans integer := 0;
  v_fc integer[] := array_fill(0, array[16]);
  v_m integer := 0;
  v_k integer := 0;
  v_o integer;
  v_f integer;
  i integer;
begin
  if p_c.defausses <= 0 or v_n = 0 or p_c.machine = 2 then return 0; end if;
  v_best := internal.main_meilleure_pose(p_c, p_a, 0);
  for i in 1 .. v_n loop
    v_o := v_main[i] * 28;
    if (v_best & (1 << (i - 1))) <> 0 then
      v_pose := v_pose || v_main[i];
      v_dans := v_dans | (1 << v_x[v_o + 2]);
    end if;
    if v_x[v_o + 4] >= 0 then v_fc[v_x[v_o + 4] + 1] := v_fc[v_x[v_o + 4] + 1] + 1; end if;
  end loop;
  if (internal.main_score(p_c, p_a, v_pose))[2] >= 4 then return 0; end if;
  for i in 1 .. v_n loop
    continue when v_k >= 3 or (v_best & (1 << (i - 1))) <> 0;
    v_o := v_main[i] * 28;
    v_f := v_x[v_o + 4];
    if (v_dans & (1 << v_x[v_o + 2])) <> 0 and not (v_f >= 0 and v_fc[v_f + 1] >= 2) then
      v_m := v_m | (1 << (i - 1));
      v_k := v_k + 1;
    end if;
  end loop;
  return v_m;
end $$;

/* ---------- La manche ---------- */

-- La manche p_num jouée : les deux poses (masques sur la main de chaque camp), tout le calcul, et le rapport de ce qui
-- s'est passé (mêmes clés que le Rapport du moteur).
create or replace function internal.main_resoudre(p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_masks integer[], p_g bigint,
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_g bigint, out o_rapport jsonb)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_c internal.main_camp[] := array[p_c0, p_c1];
  v_k internal.main_camp;
  v_a internal.main_camp;
  v_x integer[];
  v_xl integer[];
  v_b integer[];
  v_main integer[];
  v_garde integer[];
  v_pose integer[];
  v_pose0 integer[] := '{}';
  v_pose1 integer[] := '{}';
  v_pw integer[];
  v_pl integer[];
  v_sl0 integer[];
  v_sl1 integer[];
  v_s integer[];
  v_farces boolean[] := array[false, false];
  v_ch0 integer[] := '{}';
  v_ch1 integer[] := '{}';
  v_w integer;
  v_l integer;
  v_d integer[] := array[0, 0];
  v_mv jsonb := '[]';
  v_nsaign integer[] := array[0, 0];
  v_fanf integer[] := array[0, 0];
  v_bas integer[] := array[0, 0];
  v_pieds integer[] := array[0, 0];
  v_tetes integer[] := array[0, 0];
  v_usure integer[] := array[0, 0];
  v_vie_avant integer[] := array[p_c0.vie, p_c1.vie];
  v_diff integer := 0;
  v_def integer;
  v_defense integer := 0;
  v_perce integer := 0;
  v_degats integer := 0;
  v_mirv boolean := false;
  v_alliances jsonb := '[]';
  v_fini jsonb := 'null';
  v_n integer;
  v_u integer;
  v_new integer;
  v_bn integer[];
  v_v0 boolean;
  v_v1 boolean;
  v_o integer;
  v_p integer;
  i integer;
  j integer;
  t integer;
begin
  o_g := p_g;
  -- les poses, retirées des mains
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_main := v_k.main;
    v_pose := '{}';
    v_garde := '{}';
    for j in 1 .. coalesce(cardinality(v_main), 0) loop
      if (p_masks[i + 1] & (1 << (j - 1))) <> 0 then v_pose := v_pose || v_main[j]; else v_garde := v_garde || v_main[j]; end if;
    end loop;
    v_k.main := v_garde;
    v_c[i + 1] := v_k;
    if i = 0 then v_pose0 := v_pose; else v_pose1 := v_pose; end if;
  end loop;
  v_sl0 := internal.main_score(v_c[1], v_c[2], v_pose0);
  v_sl1 := internal.main_score(v_c[2], v_c[1], v_pose1);
  for i in 1 .. 2 loop
    v_k := v_c[i];
    v_k.coup_bonus := 0;
    v_c[i] := v_k;
  end loop;
  v_s := array[v_sl0[1], v_sl1[1]];
  -- la farce des Drôles, puis la chance des cartes rares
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
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_x := v_k.cartes;
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    for j in 1 .. cardinality(v_pose) loop
      v_n := (array[0, 0, 0, 0, 10, 6, 6, 5])[v_x[v_pose[j] * 28 + 3] + 1];
      if v_n > 0 then
        o_g := (o_g * 48271) % 2147483647;
        if o_g * v_n < 2147483647 then
          v_s[i + 1] := v_s[i + 1] * 2;
          if i = 0 then v_ch0 := v_ch0 || (j - 1); else v_ch1 := v_ch1 || (j - 1); end if;
        end if;
      end if;
    end loop;
  end loop;
  v_w := case when v_s[1] > v_s[2] then 0 when v_s[2] > v_s[1] then 1 else -1 end;
  -- le coup
  if v_w >= 0 then
    v_l := 1 - v_w;
    v_pw := case when v_w = 0 then v_pose0 else v_pose1 end;
    v_pl := case when v_l = 0 then v_pose0 else v_pose1 end;
    v_k := v_c[v_w + 1];
    v_a := v_c[v_l + 1];
    v_x := v_k.cartes;
    v_xl := v_a.cartes;
    v_diff := v_s[v_w + 1] - v_s[v_l + 1];
    if internal.main_somme(v_x, v_pw, 22) > 0 then
      v_degats := least(50, v_diff);
      v_mirv := true;
    else
      v_def := 0;
      foreach v_p in array v_pl loop
        v_o := v_p * 28;
        if v_xl[v_o + 2] = 2 then v_def := v_def + (10 + v_xl[v_o + 18]) / 2; end if;
        v_def := v_def + v_xl[v_o + 10] + 4 * v_xl[v_o + 26];
      end loop;
      v_b := v_a.bonus;
      v_def := v_def + v_b[3];
      v_perce := internal.main_somme(v_x, v_pw, 7);
      v_defense := greatest(0, v_def - v_perce);
      v_degats := least(50, greatest(0, v_diff - v_defense));
    end if;
    if v_degats <> 0 then
      v_d[v_l + 1] := v_d[v_l + 1] - v_degats;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_l, 'n', -v_degats, 'cause', 'coup'));
    end if;
    v_nsaign[v_l + 1] := internal.main_somme(v_x, v_pw, 6);
    if internal.main_somme(v_x, v_pw, 19) > 0 and least(2, v_degats) <> 0 then
      v_d[v_w + 1] := v_d[v_w + 1] + least(2, v_degats);
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', least(2, v_degats), 'cause', 'vampire'));
    end if;
    v_n := internal.main_somme(v_xl, v_pl, 9);
    if v_n <> 0 then
      v_d[v_w + 1] := v_d[v_w + 1] - v_n;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', -v_n, 'cause', 'epines'));
    end if;
    v_n := 10 * internal.main_somme(v_xl, v_pl, 28);
    if v_n <> 0 then
      v_d[v_w + 1] := v_d[v_w + 1] - v_n;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', v_w, 'n', -v_n, 'cause', 'infatigable'));
    end if;
    v_b := v_k.bonus;
    v_fanf[v_w + 1] := v_b[7];
  end if;
  -- retombées, villes, reconstruction, embargo, et ce que posent les emplacements
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_x := v_k.cartes;
    v_b := v_k.bonus;
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    v_n := internal.main_somme(v_x, v_pose, 8);
    if v_n <> 0 then
      v_d[2 - i] := v_d[2 - i] - v_n;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', 1 - i, 'n', -v_n, 'cause', 'brule'));
    end if;
    v_n := internal.main_somme(v_x, v_pose, 11);
    if v_n <> 0 then
      v_d[i + 1] := v_d[i + 1] + v_n;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', v_n, 'cause', 'regal'));
    end if;
    v_n := internal.main_somme(v_x, v_pose, 20);
    if v_n > 0 then
      v_n := least(v_k.perte, 3, v_n * (v_k.perte / 2));
      if v_n <> 0 then
        v_d[i + 1] := v_d[i + 1] + v_n;
        v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', v_n, 'cause', 'reveil'));
      end if;
    end if;
    foreach v_p in array v_pose loop
      v_o := v_p * 28;
      if v_x[v_o + 2] = 4 then
        v_bas[i + 1] := v_bas[i + 1] + greatest(0, 2 - v_k.bas_uses) + v_b[2];
        v_k.bas_uses := v_k.bas_uses + 1;
      elsif v_x[v_o + 2] = 3 then
        v_pieds[i + 1] := v_pieds[i + 1] + 1 + v_b[6];
      elsif v_x[v_o + 2] = 1 then
        v_tetes[i + 1] := v_tetes[i + 1] + 1;
      end if;
    end loop;
    v_c[i + 1] := v_k;
    v_a := v_c[2 - i];
    v_a.moins_p := v_a.moins_p + internal.main_somme(v_x, v_pose, 14);
    v_c[2 - i] := v_a;
  end loop;
  -- le commandement : il coûte 1 à qui le pose et coupe le ravitaillement d'en face, sinon son transport
  for i in 0 .. 1 loop
    if v_tetes[i + 1] <> 0 then
      v_d[i + 1] := v_d[i + 1] - v_tetes[i + 1];
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -v_tetes[i + 1], 'cause', 'tete'));
    end if;
    for t in 1 .. v_tetes[i + 1] loop
      if v_bas[2 - i] > 0 then v_bas[2 - i] := v_bas[2 - i] - 1;
      elsif v_pieds[2 - i] > 0 then v_pieds[2 - i] := v_pieds[2 - i] - 1;
      end if;
    end loop;
  end loop;
  -- ravitaillement, encerclement, usure, force d'avance, blocus
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_a := v_c[2 - i];
    v_x := v_k.cartes;
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    if v_bas[i + 1] <> 0 then
      v_d[i + 1] := v_d[i + 1] + v_bas[i + 1];
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', v_bas[i + 1], 'cause', 'bas'));
    end if;
    if internal.main_somme(v_x, v_pose, 25) > 0 then v_k.saign := 0; end if;
    if v_k.saign > 0 then
      v_d[i + 1] := v_d[i + 1] - 1;
      v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -1, 'cause', 'saigne'));
      v_k.saign := v_k.saign - 1;
    end if;
    v_k.saign := v_k.saign + v_nsaign[i + 1];
    if p_num >= 12 then
      v_b := v_k.bonus;
      v_bn := v_a.bonus;
      v_u := greatest(0, 8 * (p_num - 11) - v_b[4]) + v_bn[5];
      if internal.main_somme(v_x, v_pose, 24) > 0 then v_u := (v_u * 3) / 4; end if;
      if v_u <> 0 then
        v_d[i + 1] := v_d[i + 1] - v_u;
        v_mv := v_mv || jsonb_build_array(jsonb_build_object('camp', i, 'n', -v_u, 'cause', 'usure'));
      end if;
      v_usure[i + 1] := v_u;
    end if;
    v_k.elan_p := least(1, internal.main_somme(v_x, v_pose, 13)) + v_pieds[i + 1] + v_fanf[i + 1]
      + case when v_w = i and v_k.comp = 2 then v_k.comp_n else 0 end;
    v_c[i + 1] := v_k;
    v_a := v_c[2 - i];
    v_a.gel_p := internal.main_somme(v_x, v_pose, 16);
    v_c[2 - i] := v_a;
  end loop;
  -- la trahison : qui la pose seul prend la force d'avance de l'autre
  v_k := v_c[1];
  v_a := v_c[2];
  v_v0 := internal.main_somme(v_k.cartes, v_pose0, 23) > 0;
  v_v1 := internal.main_somme(v_a.cartes, v_pose1, 23) > 0;
  if v_v0 <> v_v1 then
    if v_v0 then
      v_k.elan_p := v_k.elan_p + v_a.elan_p;
      v_a.elan_p := 0;
    else
      v_a.elan_p := v_a.elan_p + v_k.elan_p;
      v_k.elan_p := 0;
    end if;
    v_c[1] := v_k;
    v_c[2] := v_a;
  end if;
  -- le territoire, les alliances nouvelles, la défausse
  for i in 0 .. 1 loop
    v_k := v_c[i + 1];
    v_pose := case when i = 0 then v_pose0 else v_pose1 end;
    v_k.vie := least(v_k.vie_max, v_k.vie + v_d[i + 1]);
    v_new := internal.main_alliance(v_k, v_pose);
    if v_new >= 0 and v_new <> v_k.pan then
      v_k.pan := v_new;
      select f.bonus into v_bn from internal.main_familles f where f.rang = v_new;
      if v_bn is null then raise exception 'famille inconnue %', v_new; end if;
      v_k.bonus := v_bn;
      v_k.vie := v_k.vie + v_bn[1];
      v_k.vie_max := v_k.vie_max + v_bn[1];
      if v_bn[9] > 0 and not v_k.fusee_faite then
        v_k.coup_bonus := v_bn[9];
        v_k.fusee_faite := true;
      end if;
      v_alliances := v_alliances || jsonb_build_array(jsonb_build_object('camp', i, 'fam', v_new));
    end if;
    v_k.defausse := v_k.defausse || v_pose;
    v_k.perte := greatest(0, v_vie_avant[i + 1] - v_k.vie);
    v_c[i + 1] := v_k;
  end loop;
  o_c0 := v_c[1];
  o_c1 := v_c[2];
  if o_c0.vie <= 0 or o_c1.vie <= 0 or p_num = 100 then
    v_fini := jsonb_build_object('gagnant', case when o_c0.vie > o_c1.vie then 0 when o_c1.vie > o_c0.vie then 1 else -1 end, 'manches', p_num);
  end if;
  o_rapport := jsonb_build_object(
    'num', p_num, 'poses', jsonb_build_array(to_jsonb(v_pose0), to_jsonb(v_pose1)), 'scores', to_jsonb(v_s),
    'combinaisons', jsonb_build_array(v_sl0[2], v_sl1[2]), 'gagnant', v_w, 'diff', v_diff, 'defense', v_defense, 'perce', v_perce,
    'degats', v_degats, 'mirv', v_mirv, 'mouvements', v_mv, 'vieAvant', to_jsonb(v_vie_avant),
    'vieApres', jsonb_build_array(o_c0.vie, o_c1.vie), 'alliances', v_alliances, 'usure', to_jsonb(v_usure),
    'farces', to_jsonb(v_farces), 'chances', jsonb_build_array(to_jsonb(v_ch0), to_jsonb(v_ch1)), 'fini', v_fini);
end $$;

/* ---------- Les paquets de la machine ---------- */

-- Le paquet modeste de la machine : par emplacement, les cartes de base trois fois puis les communes et peu communes
-- (dans l'ordre du catalogue), mélangées, et les 4 dernières.
create or replace function internal.main_paquet_modeste(p_g bigint, out o_paquet text[], out o_g bigint)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_pool text[];
  v_idx integer[];
  v_n integer;
  v_r record;
  s integer;
  k integer;
begin
  o_g := p_g;
  o_paquet := '{}';
  for s in 0 .. 4 loop
    v_pool := array(select c.objet from internal.main_cartes c cross join generate_series(1, 3) as x where c.rar = 0 and c.slot = s order by c.rang, x)
      || array(select c.objet from internal.main_cartes c where c.rar between 1 and 2 and c.slot = s order by c.rang);
    v_n := cardinality(v_pool);
    if v_n < 4 then raise exception 'réserve trop courte'; end if;
    v_r := internal.main_melanger(array(select g from generate_series(1, v_n) g order by g), o_g);
    v_idx := v_r.o_a;
    o_g := v_r.o_g;
    for k in 0 .. 3 loop o_paquet := o_paquet || v_pool[v_idx[v_n - k]]; end loop;
  end loop;
end $$;

-- Le familier de la machine : une famille au hasard, commun ou peu commun.
create or replace function internal.main_familier_de_la_machine(p_g bigint, out o_fam integer, out o_rang integer, out o_g bigint)
language plpgsql immutable set search_path = public, pg_temp as $$
begin
  o_g := (p_g * 48271) % 2147483647;
  o_fam := ((o_g * 5) / 2147483647)::integer;
  o_g := (o_g * 48271) % 2147483647;
  o_rang := ((o_g * 2) / 2147483647)::integer;
end $$;

-- La famille et la rareté d'un familier de la garde-robe, pour le duel ; null : familier inconnu.
create or replace function internal.main_familier(p_familier text) returns integer[]
language sql stable set search_path = public, pg_temp as $$
  select array[array_position(array['Ferme', 'Forêt', 'Ciel et eaux', 'Légendes', 'Drôles']::text[], d.compagnon) - 1,
    array_position(array['commun', 'peu-commun', 'epique', 'mystique', 'legendaire']::text[], f.rarete) - 1]
  from internal.familiers f join internal.duel_familiers d on d.familier = f.familier
  where f.familier = p_familier
$$;

-- Pourquoi un paquet est refusé (null : il est bon) : de 20 à 30 cartes ; une carte de base jusqu'à 3 fois, les autres une
-- fois ; 3 légendaires, de saison ou divines au plus. Les mêmes mots que le moteur, dans le même ordre.
create or replace function internal.main_refus_du_paquet(p_ids text[]) returns text
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_n integer := coalesce(cardinality(p_ids), 0);
  v_id text;
  v_rar integer;
  v_vus text[] := '{}';
  v_k integer;
  v_rares integer := 0;
begin
  if v_n < 20 then return 'Il faut au moins 20 cartes.'; end if;
  if v_n > 30 then return '30 cartes au plus.'; end if;
  foreach v_id in array p_ids loop
    select c.rar into v_rar from internal.main_cartes c where c.objet = v_id;
    if not found then return 'Carte inconnue : ' || coalesce(v_id, ''); end if;
    v_vus := v_vus || v_id;
    select count(*) into v_k from unnest(v_vus) as x where x = v_id;
    if v_rar = 0 and v_k > 3 then return 'Une carte de base va 3 fois au plus.'; end if;
    if v_rar > 0 and v_k > 1 then return 'Une carte va une seule fois.'; end if;
    if v_rar >= 5 then v_rares := v_rares + 1; end if;
  end loop;
  if v_rares > 3 then return '3 cartes légendaires, de saison ou divines au plus.'; end if;
  return null;
end $$;

/* ---------- Un duel entier, pour les essais ---------- */

-- Un duel entier entre deux machines, comme `duelEntier` du moteur : à chaque manche, la défausse du camp 0 puis du
-- camp 1, la pose du camp 0 puis du camp 1, puis la manche. Rend chaque manche, la graine finale et les deux camps.
create or replace function internal.main_duel_entier(p_paquet0 text[], p_paquet1 text[], p_machines integer[], p_familiers integer[], p_graine bigint)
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
  v_c0 := v_r.o_c0;
  v_c1 := v_r.o_c1;
  v_g := v_r.o_g;
  loop
    v_num := v_num + 1;
    v_r := internal.main_debut_de_manche(v_c0, v_c1, v_num, v_g);
    v_c0 := v_r.o_c0;
    v_c1 := v_r.o_c1;
    v_g := v_r.o_g;
    v_d0 := internal.main_choisir_defausse(v_c0, v_c1);
    if v_d0 <> 0 then
      v_r := internal.main_defausser(v_c0, v_d0, v_g);
      v_c0 := v_r.o_c;
      v_g := v_r.o_g;
    end if;
    v_d1 := internal.main_choisir_defausse(v_c1, v_c0);
    if v_d1 <> 0 then
      v_r := internal.main_defausser(v_c1, v_d1, v_g);
      v_c1 := v_r.o_c;
      v_g := v_r.o_g;
    end if;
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

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  revoke all on table internal.main_ouverte, internal.main_familles, internal.main_cartes from public, anon, authenticated;
  foreach v_f in array array[
    'internal.main_version()', 'internal.main_permis(uuid)', 'internal.main_melanger(integer[], bigint)',
    'internal.main_piocher(internal.main_camp, integer, bigint)', 'internal.main_nouveau_camp(text[], integer)',
    'internal.main_poser_familier(internal.main_camp, integer, integer)',
    'internal.main_nouveau_duel(text[], text[], integer[], integer[], bigint)',
    'internal.main_debut_de_manche(internal.main_camp, internal.main_camp, integer, bigint)',
    'internal.main_defausser(internal.main_camp, integer, bigint)',
    'internal.main_refus_de_la_pose(internal.main_camp, integer)', 'internal.main_refus_de_la_defausse(internal.main_camp, integer)',
    'internal.main_somme(integer[], integer[], integer)',
    'internal.main_forces(internal.main_camp, internal.main_camp)', 'internal.main_score(internal.main_camp, internal.main_camp, integer[])',
    'internal.main_alliance(internal.main_camp, integer[])', 'internal.main_meilleure_pose(internal.main_camp, internal.main_camp, integer)',
    'internal.main_reserve(internal.main_camp, internal.main_camp)', 'internal.main_choisir(internal.main_camp, internal.main_camp, bigint)',
    'internal.main_choisir_defausse(internal.main_camp, internal.main_camp)',
    'internal.main_resoudre(internal.main_camp, internal.main_camp, integer, integer[], bigint)',
    'internal.main_paquet_modeste(bigint)', 'internal.main_familier_de_la_machine(bigint)', 'internal.main_familier(text)',
    'internal.main_refus_du_paquet(text[])',
    'internal.main_duel_entier(text[], text[], integer[], integer[], bigint)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois : installée, version ' || internal.main_version() || ', '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
