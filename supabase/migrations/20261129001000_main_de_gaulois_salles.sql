-- « La main de Gaulois », phase 4 (28 novembre 2026) : un hasard qu'on ne peut pas retrouver, les salles en direct entre
-- deux membres, et les jetons gagnés au duel. Elle se colle après 20261128002000_main_de_gaulois (le moteur et les parties contre la machine), avant la
-- migration de la phase 5. Formes des réponses des salles : src/lib/village/contrat-main-salles.ts.
--
-- 1. LE HASARD (relecture du 28 novembre 2026). Jusqu'ici tout le hasard d'une partie sortait d'une seule graine de Park et
--    Miller de 31 bits, et la première main (8 cartes dans l'ordre de la pioche) suffisait à la retrouver en quelques
--    secondes : on connaissait alors la main et la pose cachée de l'autre. Désormais :
--    - les pioches se mélangent au début, et à chaque défausse remélangée, avec internal.village_hasard() (48 bits tirés de
--      gen_random_uuid à chaque carte), hors de toute graine ;
--    - chaque manche s'ouvre sur une graine neuve, tirée de la même façon, qui ne sert qu'aux tirages de cette manche (la
--      machine du hasard, la farce des Drôles, les chances des cartes rares) : avant de poser, on n'en voit au plus que le
--      nombre de cartes posées par la machine du hasard ;
--    - le paquet de la machine et son familier se tirent aussi avec internal.village_hasard().
--    Le moteur du serveur (internal.main_*) ne change pas d'une ligne : quand la pioche ne suffit pas, le serveur met la
--    défausse, mélangée par lui, sous la pioche avant d'appeler internal.main_piocher, qui n'a alors plus rien à mélanger (la
--    pioche se tire par la fin : ses cartes d'abord, puis la défausse mélangée, exactement comme le moteur). Chaque partie
--    garde, jamais montrés, ses pioches mélangées (`melanges`) et les graines de ses manches (`graines`) :
--    tests/unit/main-serveur.test.ts et main-salles.test.ts rejouent les parties avec le moteur TypeScript nourri de ces
--    pioches (options `pioches`, `melangeur` de nouveauDuel et graine de debutDeManche), au bit près.
--    Les fonctions des parties contre la machine sont remplacées pour s'en servir (commencer_main_gaulois,
--    defausser_main_gaulois, poser_main_gaulois), sans changer la forme de leurs réponses (contrat-main.ts).
--
-- 2. LES SALLES EN DIRECT, comme celles de « Coup pour coup » (migration 20261122001000) :
--    - sept salles : sans mise, puis 25, 50, 100, 250, 500 et 1 000 statères. On y entre avec un paquet (le paquet de
--      départ ou un paquet enregistré), fixé en entrant, et on attend : le premier Gaulois qui attend dans la même salle, et
--      qui peut jouer, est pris ; on ne choisit pas son adversaire. Une salle ne montre que sa mise et s'il y a quelqu'un
--      qui attend ; jamais un solde, jamais un nom avant le match. Qui attend donne des nouvelles (l'écran interroge le
--      serveur chaque seconde, sans abonnement temps réel) : sans nouvelles depuis 10 secondes, il quitte la salle.
--    - LA BOURSE ÉGALE (décision du pilote du 27 novembre 2026), en salle misée seulement : un paquet de 28 points au plus,
--      ce que vaut le paquet de départ (une carte de base 0, commune 1, peu commune 2, épique 3, mystique 4, légendaire, de
--      saison ou divine 5), et aucun familier. L'essai du 28 novembre 2026 (scripts/essai-main-de-gaulois-salles.ts, deux
--      machines économes) : le paquet le plus rare tenu dans la bourse gagne 54 fois sur 100 contre le paquet de départ (56 à
--      30 points) ; un familier légendaire en ferait gagner 65, un familier commun 52 à 55 contre aucun. Dans la salle sans mise, la
--      collection compte pleinement : le paquet et son familier.
--    - UNE MANCHE : chacun peut jeter (une fois, de 1 à 3 cartes) puis pose de 1 à 5 cartes face cachée, en même temps ; de
--      l'autre, on ne voit que combien il a jeté et posé. Quand les deux ont posé, le serveur résout la manche avec
--      internal.main_resoudre, tel quel (le camp 0 est celui qui attendait). 30 secondes par manche, comptées après les
--      8 secondes de la révélation (4 à l'entrée) : qui n'a pas posé à temps perd le match ; si aucun des deux n'a posé,
--      égalité. Qui quitte le match le perd. Chaque appel des salles, et pg_cron chaque minute, finissent les manches échues.
--    - L'ARGENT, sans créer de statère : au début du match, le serveur prend les deux mises (nature 'duel_mise', comme
--      « Coup pour coup ») ; le gagnant reçoit les deux moins 10 % qui vont à la cagnotte de la saison des duels
--      (internal.duel_cagnotte_mouvements, 'part_du_pot') ; égalité, chacun reprend sa mise ('duel_rendu'). Au plus 10 matchs
--      misés par jour (heure de Paris), contre tous, dans les salles de la main ; la salle sans mise n'a pas de limite.
--    - LE MODE GOD : un compte en essai ne joue pas de salle misée ('mode_god'), la salle sans mise reste permise et rien n'y
--      compte. Une fois le match commencé, ce qu'il rend reste vrai.
--    - TANT QUE LA MAIN EST FERMÉE (internal.main_ouverte), seul le titulaire du don voit les salles : au bout de 5 secondes
--      d'attente, la machine économe prend la place d'en face, avec son paquet de défense (ou le même paquet que lui), et
--      joue entre 1 et 8 secondes après l'ouverture de chaque manche, sans voir ce qu'il jette ni ce qu'il pose. C'est un
--      essai : rien n'est misé, rien n'est compté. Fermée pendant un match d'entre membres, le match finit en égalité.
--
-- 3. LES JETONS (choix du pilote du 27 novembre 2026, phrase de CLAUDE.md validée le 28 novembre 2026, « Oui, écris-la ») :
--    une nouvelle création de statères. Un jeton, ce sont 100 statères versés au solde (nature 'main_jeton'), montrés comme
--    un jeton du casino : par victoire sur un autre membre, 6 par jour au plus (heure de Paris), un par adversaire et par
--    jour, seulement un jour joué avec le clan (les mêmes jours que les boosters de la loterie,
--    internal.loterie_jours_joues), jamais en mode GOD, jamais tant que la main est fermée. Dans les salles, seule une
--    victoire au combat compte (pas un départ ni le temps) ; la phase 5 peut appeler internal.main_donner_jeton pour les
--    défis. Un jeton gagné avant que la partie du clan du jour soit comptée attend : la tâche de chaque minute le verse dès
--    qu'elle l'est, jusqu'à deux jours après ; un jour sans partie avec le clan ne verse rien.
--
-- Rien d'autre ne change : ni le moteur (internal.main_* de 20261128002000), ni internal.main_finir, ni la forme des
-- réponses de get_main_gaulois. Aucune donnée existante n'est touchée ; les parties en cours continuent avec le nouveau
-- hasard. Rejouée, elle se remplace par la même.

/* ---------- 1. Le hasard du serveur ---------- */

-- La version de ce qui est installé ici (celle que dit la ligne de contrôle).
create or replace function internal.main_salles_version() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 1 $$;

-- Une graine neuve pour les tirages d'une manche : de 1 à 2 147 483 646, tirée par internal.village_hasard().
create or replace function internal.main_graine_au_hasard() returns bigint
language sql volatile set search_path = public, pg_temp as $$
  select 1 + least(2147483645, floor(internal.village_hasard() * 2147483646)::bigint)
$$;

-- Mélange (Fisher et Yates, de la fin vers le début) tiré par internal.village_hasard(), hors de toute graine.
create or replace function internal.main_melanger_au_hasard(p_a integer[]) returns integer[]
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_a integer[] := coalesce(p_a, '{}'::integer[]);
  i integer;
  j integer;
  t integer;
begin
  for i in reverse coalesce(cardinality(v_a), 0) - 1 .. 1 loop
    j := least(i, floor(internal.village_hasard() * (i + 1))::integer);
    t := v_a[i + 1];
    v_a[i + 1] := v_a[j + 1];
    v_a[j + 1] := t;
  end loop;
  return v_a;
end $$;

-- Avant de piocher p_n cartes : si la pioche n'y suffit pas et que la défausse a des cartes, le moteur la remélangerait avec
-- la graine ; le serveur la mélange lui-même et la met sous la pioche. Rend le camp et la défausse mélangée (null : rien).
create or replace function internal.main_remelanger(p_c internal.main_camp, p_n integer, out o_c internal.main_camp, out o_pioche integer[])
language plpgsql volatile set search_path = public, pg_temp as $$
begin
  o_c := p_c;
  o_pioche := null;
  if coalesce(p_n, 0) > coalesce(cardinality(p_c.pioche), 0) and coalesce(cardinality(p_c.defausse), 0) > 0 then
    o_pioche := internal.main_melanger_au_hasard(p_c.defausse);
    o_c.pioche := o_pioche || coalesce(p_c.pioche, '{}'::integer[]);
    o_c.defausse := '{}';
  end if;
end $$;

-- Une entrée du journal du hasard d'une partie : la manche (0 : le début), le camp et la pioche mélangée. Vide sans mélange.
create or replace function internal.main_melange_json(p_manche integer, p_camp integer, p_pioche integer[]) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select case when p_pioche is null then '[]'::jsonb
    else jsonb_build_array(jsonb_build_object('manche', p_manche, 'camp', p_camp, 'pioche', to_jsonb(p_pioche))) end
$$;

-- Un duel neuf, mélangé par le serveur : les deux paquets mélangés hors de toute graine, 8 cartes en main chacun, puis les
-- familiers (comme internal.main_nouveau_duel). Rend aussi les deux pioches de départ, pour le journal du hasard.
create or replace function internal.main_nouveau_duel_au_hasard(p_paquet0 text[], p_paquet1 text[], p_machines integer[], p_familiers integer[],
  out o_c0 internal.main_camp, out o_c1 internal.main_camp, out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_r record;
begin
  o_c0 := internal.main_nouveau_camp(p_paquet0, p_machines[1]);
  o_c1 := internal.main_nouveau_camp(p_paquet1, p_machines[2]);
  o_c0.pioche := internal.main_melanger_au_hasard(array(select g from generate_series(0, cardinality(p_paquet0) - 1) g order by g));
  o_c1.pioche := internal.main_melanger_au_hasard(array(select g from generate_series(0, cardinality(p_paquet1) - 1) g order by g));
  o_melanges := internal.main_melange_json(0, 0, o_c0.pioche) || internal.main_melange_json(0, 1, o_c1.pioche);
  -- Un paquet a 20 cartes au moins : les 8 premières ne remélangent rien, et la graine n'y sert pas.
  v_r := internal.main_piocher(o_c0, 8, 1);
  o_c0 := v_r.o_c;
  v_r := internal.main_piocher(o_c1, 8, 1);
  o_c1 := v_r.o_c;
  if coalesce(p_familiers[1], -1) >= 0 then o_c0 := internal.main_poser_familier(o_c0, p_familiers[1], p_familiers[2]); end if;
  if coalesce(p_familiers[3], -1) >= 0 then o_c1 := internal.main_poser_familier(o_c1, p_familiers[3], p_familiers[4]); end if;
end $$;

-- Ouvre la manche p_num des deux camps avec le hasard du serveur : une graine neuve pour ses tirages ; puis, sauf à la
-- première, la pioche de chacun (sa défausse mélangée par le serveur s'il le faut) et ce qui passe d'une manche à l'autre,
-- par internal.main_debut_de_manche tel quel. Rend les deux camps, la graine et les pioches mélangées.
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
    v_m := internal.main_remelanger(o_c0, least(3, 8 - coalesce(cardinality(o_c0.main), 0)));
    o_c0 := v_m.o_c;
    o_melanges := o_melanges || internal.main_melange_json(p_num, 0, v_m.o_pioche);
    v_m := internal.main_remelanger(o_c1, least(3, 8 - coalesce(cardinality(o_c1.main), 0)));
    o_c1 := v_m.o_c;
    o_melanges := o_melanges || internal.main_melange_json(p_num, 1, v_m.o_pioche);
  end if;
  v_r := internal.main_debut_de_manche(o_c0, o_c1, p_num, o_g);
  if v_r.o_g is distinct from o_g then raise exception 'la pioche a tiré dans la graine'; end if;
  o_c0 := v_r.o_c0;
  o_c1 := v_r.o_c1;
end $$;

-- Une défausse (le masque p_mask sur la main) avec le hasard du serveur : la défausse du camp mélangée par lui s'il le faut,
-- puis internal.main_defausser tel quel. Rend le camp, la graine (inchangée) et la pioche mélangée.
create or replace function internal.main_defausser_au_hasard(p_c internal.main_camp, p_mask integer, p_g bigint, p_manche integer, p_camp integer,
  out o_c internal.main_camp, out o_g bigint, out o_melanges jsonb)
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_m record;
  v_r record;
begin
  v_m := internal.main_remelanger(p_c, internal.main_nombre(p_mask));
  v_r := internal.main_defausser(v_m.o_c, p_mask, p_g);
  if v_r.o_g is distinct from p_g then raise exception 'la pioche a tiré dans la graine'; end if;
  o_c := v_r.o_c;
  o_g := v_r.o_g;
  o_melanges := internal.main_melange_json(p_manche, p_camp, v_m.o_pioche);
end $$;

-- Le paquet modeste de la machine, tiré par le serveur : par emplacement, les cartes de base trois fois puis les communes
-- et peu communes (dans l'ordre du catalogue), mélangées hors de toute graine, et les 4 dernières (comme
-- internal.main_paquet_modeste).
create or replace function internal.main_paquet_modeste_au_hasard() returns text[]
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_pool text[];
  v_idx integer[];
  v_n integer;
  v_paquet text[] := '{}';
  s integer;
  k integer;
begin
  for s in 0 .. 4 loop
    v_pool := array(select c.objet from internal.main_cartes c cross join generate_series(1, 3) as x where c.rar = 0 and c.slot = s order by c.rang, x)
      || array(select c.objet from internal.main_cartes c where c.rar between 1 and 2 and c.slot = s order by c.rang);
    v_n := cardinality(v_pool);
    if v_n < 4 then raise exception 'réserve trop courte'; end if;
    v_idx := internal.main_melanger_au_hasard(array(select g from generate_series(1, v_n) g order by g));
    for k in 0 .. 3 loop v_paquet := v_paquet || v_pool[v_idx[v_n - k]]; end loop;
  end loop;
  return v_paquet;
end $$;

-- La machine joue contre toi : ouvre la manche p_num (internal.main_ouvrir_au_hasard), puis la défausse de la machine et sa
-- pose, gardée face cachée. Rend les deux camps, la graine tirée pour la manche et celle où en est son hasard, les masques
-- de la machine (jetées, posées) et les pioches mélangées.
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
  o_jete := internal.main_choisir_defausse(o_cm, o_cj);
  if o_jete <> 0 then
    v_r := internal.main_defausser_au_hasard(o_cm, o_jete, o_g, p_num, 1);
    o_cm := v_r.o_c;
    o_g := v_r.o_g;
    o_melanges := o_melanges || v_r.o_melanges;
  end if;
  v_r := internal.main_choisir(o_cm, o_cj, o_g);
  o_pose := v_r.o_mask;
  o_g := v_r.o_g;
end $$;

-- Le journal du hasard de chaque partie contre la machine : ses pioches mélangées et la graine de chaque manche. Jamais
-- montrés ; une partie commencée avant cette migration a un journal vide.
alter table internal.main_parties add column if not exists melanges jsonb not null default '[]';
alter table internal.main_parties add column if not exists graines bigint[] not null default '{}';

/* ---------- Les parties contre la machine, avec ce hasard ---------- */

-- Commence une partie contre la machine `p_niveau` ('hasard', 'glouton' ou 'econome'), avec le paquet `p_numero` (0 : le
-- paquet de départ ; 1 à 3 : un paquet enregistré). Remplace celle de 20261128002000, ligne pour ligne sauf le hasard : le
-- serveur tire le paquet modeste de la machine et son familier, mélange les deux pioches hors de toute graine, distribue,
-- et ouvre la première manche sur une graine neuve : la machine jette, puis pose face cachée. La limite connue de la graine
-- unique est levée.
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
    v_pm := internal.main_paquet_modeste_au_hasard();
    v_fm := array[least(4, floor(internal.village_hasard() * 5)::integer), least(1, floor(internal.village_hasard() * 2)::integer)];
    v_n := internal.main_nouveau_duel_au_hasard(v_paquet, v_pm, array[-1, v_machine], coalesce(internal.main_familier(v_familier), array[-1, 0]) || v_fm);
    v_o := internal.main_ouvrir_contre_la_machine(v_n.o_c0, v_n.o_c1, 1);
    insert into internal.main_parties (user_id, niveau, numero, paquet, familier, paquet_machine, familier_machine, compte, jour,
      camp_joueur, camp_machine, graine_depart, graine, jete_machine, pose_machine, melanges, graines)
    values (v_uid, p_niveau, p_numero, v_paquet, v_familier, v_pm, v_fm,
      coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) and not internal.duel_en_essai(v_uid),
      internal.duel_jour(now()), v_o.o_cj, v_o.o_cm, v_o.o_graine, v_o.o_g, v_o.o_jete, v_o.o_pose, v_n.o_melanges || v_o.o_melanges, array[v_o.o_graine])
    returning id into v_id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_id));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta défausse de la manche `p_manche` : les cartes de ta main aux places `p_places` du paquet (1 à 3, une fois par manche),
-- jetées, et autant de piochées. Remplace celle de 20261128002000, ligne pour ligne sauf le hasard : si ta pioche n'y suffit
-- pas, le serveur mélange ta défausse.
create or replace function public.defausser_main_gaulois(p_partie bigint, p_manche integer, p_places integer[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_d internal.main_parties%rowtype;
  v_mask integer;
  v_refus text;
  v_r record;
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
    v_refus := internal.main_refus_de_la_defausse(v_d.camp_joueur, v_mask);
    if v_refus is not null then perform internal.fail('defausse_refusee', jsonb_build_object('raison', v_refus)); end if;
    v_r := internal.main_defausser_au_hasard(v_d.camp_joueur, v_mask, v_d.graine, v_d.manche, 0);
    update internal.main_parties d
    set camp_joueur = v_r.o_c, graine = v_r.o_g, jete_joueur = v_mask, melanges = d.melanges || v_r.o_melanges, joue_le = now()
    where d.id = v_d.id;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_d.id));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta pose de la manche `p_manche` : les cartes de ta main aux places `p_places` du paquet. La manche se résout contre la
-- pose de la machine, gardée face cachée depuis l'ouverture ; puis la manche suivante s'ouvre sur une graine neuve, ou la
-- partie finit. Remplace celle de 20261128002000, ligne pour ligne sauf le hasard de la manche suivante.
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
      set camp_joueur = v_r.o_c0, camp_machine = v_r.o_c1, graine = v_r.o_g, manches = v_manches, joue_le = now()
      where d.id = v_d.id;
      v_gagnant := (v_r.o_rapport -> 'fini' ->> 'gagnant')::integer;
      perform internal.main_finir(v_d.id, case v_gagnant when 0 then 1 when 1 then -1 else 0 end, false);
    else
      v_o := internal.main_ouvrir_contre_la_machine(v_r.o_c0, v_r.o_c1, v_d.manche + 1);
      update internal.main_parties d
      set camp_joueur = v_o.o_cj, camp_machine = v_o.o_cm, graine = v_o.o_g, manches = v_manches, manche = v_d.manche + 1,
        jete_joueur = 0, jete_machine = v_o.o_jete, pose_machine = v_o.o_pose, melanges = d.melanges || v_o.o_melanges,
        graines = d.graines || v_o.o_graine, joue_le = now()
      where d.id = v_d.id;
    end if;
    return jsonb_build_object('ok', true, 'partie', internal.main_partie_json(v_d.id));
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- 2. Les salles : les réglages ---------- */

-- Les sept salles : 0 (sans mise), puis la mise de chacun des deux joueurs (SALLES_DE_LA_MAIN de contrat-main-salles.ts).
create or replace function internal.main_salles_mises() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[0, 25, 50, 100, 250, 500, 1000] $$;

-- Les secondes pour poser, à chaque manche ; celles de la révélation de la manche d'avant, et de l'entrée à la première.
create or replace function internal.main_salle_secondes() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 30 $$;
create or replace function internal.main_salle_revelation() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 8 $$;
create or replace function internal.main_salle_entree() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 4 $$;

-- Sans nouvelles depuis ce nombre de secondes, qui attend quitte la salle.
create or replace function internal.main_salle_presence() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 10 $$;

-- Les matchs misés permis par jour, contre tous (la salle sans mise n'a pas de limite).
create or replace function internal.main_salle_par_jour() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 10 $$;

-- Tant que la main est fermée : les secondes avant que la machine ne prenne la place d'en face.
create or replace function internal.main_salle_attente_machine() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 5 $$;

-- La bourse égale des salles misées : ses points au plus (ce que vaut le paquet de départ), et les points d'une carte selon
-- sa rareté (base, commune, peu commune, épique, mystique, légendaire, de saison, divine). POINTS_DE_BOURSE et
-- BOURSE_DE_SALLE de contrat-main-salles.ts.
create or replace function internal.main_bourse() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 28 $$;
create or replace function internal.main_bourse_points() returns integer[]
language sql immutable set search_path = public, pg_temp as $$ select array[0, 1, 2, 3, 4, 5, 5, 5] $$;

-- La bourse d'un paquet : la somme des points de ses cartes (une carte inconnue en vaut 1 000).
create or replace function internal.main_bourse_du_paquet(p_paquet text[]) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(coalesce((internal.main_bourse_points())[c.rar + 1], 1000)), 0)::integer
  from unnest(p_paquet) as x(objet) left join internal.main_cartes c on c.objet = x.objet
$$;

/* ---------- Les salles : les tables ---------- */

-- Qui attend dans quelle salle, avec quel paquet (fixé en entrant) et quel familier (aucun en salle misée).
create table if not exists internal.main_salle_attentes (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  mise integer not null check (mise in (0, 25, 50, 100, 250, 500, 1000)),
  -- 0 : le paquet de départ ; 1 à 3 : un paquet enregistré.
  numero integer not null check (numero between 0 and 3),
  paquet text[] not null check (cardinality(paquet) between 20 and 30),
  familier text,
  entre_le timestamptz not null default now(),
  -- Le dernier appel de l'écran : sans nouvelles depuis 10 secondes, l'attente s'efface.
  vu_le timestamptz not null default now()
);
create index if not exists main_salle_attentes_par_salle on internal.main_salle_attentes (mise, entre_le);

-- Chaque match : ses deux camps (a : celui qui attendait, le camp 0 du moteur ; b : celui qui l'a rejoint, ou la machine
-- dans un essai), ce que chacun a jeté et posé cette manche (jamais montré à l'autre avant la résolution), son temps, son
-- issue et son argent, et le journal de son hasard (jamais montré).
create table if not exists internal.main_matchs (
  id bigint generated always as identity primary key,
  mise integer not null check (mise in (0, 25, 50, 100, 250, 500, 1000)),
  -- La main était fermée : la machine tient la place b, rien n'est misé ni compté.
  essai boolean not null,
  -- La main était ouverte et aucun des deux n'était en essai du mode GOD : le match pourra compter (jetons, phase 5).
  compte boolean not null,
  -- Le jour du début, à l'heure de Paris.
  jour date not null,
  -- Une place vide ensuite : un compte effacé.
  joueur_a uuid references public.profiles (user_id) on delete set null,
  joueur_b uuid references public.profiles (user_id) on delete set null,
  numero_a integer not null check (numero_a between 0 and 3),
  numero_b integer not null check (numero_b between 0 and 3),
  paquet_a text[] not null,
  paquet_b text[] not null,
  familier_a text,
  familier_b text,
  camp_a internal.main_camp not null,
  camp_b internal.main_camp not null,
  manche integer not null default 1 check (manche between 1 and 100),
  -- La graine de la manche en cours, celles de chaque manche et les pioches mélangées : jamais montrées.
  graine bigint not null check (graine between 1 and 2147483646),
  graines bigint[] not null default '{}',
  melanges jsonb not null default '[]',
  -- Les masques sur la main de ce que chacun a jeté et posé cette manche (null : pas encore posé).
  jete_a integer not null default 0,
  jete_b integer not null default 0,
  pose_a integer,
  pose_b integer,
  -- Les manches jouées : { defausses: [a, b], poses: [a, b] (masques), rapport (celui du moteur) }.
  manches jsonb not null default '[]',
  -- La manche s'ouvre après la révélation de la précédente ; à `limite`, qui n'a pas posé perd le match.
  ouverte_le timestamptz not null,
  limite timestamptz not null,
  -- Un essai : l'heure où la machine joue.
  machine_le timestamptz,
  fini boolean not null default false,
  -- Du côté de a : 1 a gagné, -1 b a gagné, 0 égalité.
  verdict integer check (verdict in (-1, 0, 1)),
  -- 'combat' (un territoire tombe, ou la fin des manches), 'temps' (une pose pas faite à temps), 'quitte' (un départ, ou un
  -- compte effacé), 'ferme' (la main fermée pendant le match : égalité).
  fin text check (fin in ('combat', 'temps', 'quitte', 'ferme')),
  -- Ce qui est allé à la cagnotte, et ce qu'a reçu le gagnant ; null sans mise, pour un essai et une égalité.
  cagnotte integer check (cagnotte >= 0),
  gain integer check (gain >= 0),
  saison text,
  commence_le timestamptz not null default now(),
  fini_le timestamptz,
  check (fini = (verdict is not null)),
  check (fini = (fin is not null)),
  check (not essai or joueur_b is null),
  check (limite > ouverte_le)
);
create unique index if not exists main_matchs_un_en_cours_a on internal.main_matchs (joueur_a) where not fini;
create unique index if not exists main_matchs_un_en_cours_b on internal.main_matchs (joueur_b) where not fini;
create index if not exists main_matchs_a_finir on internal.main_matchs (limite) where not fini;
create index if not exists main_matchs_du_jour_a on internal.main_matchs (joueur_a, jour);
create index if not exists main_matchs_du_jour_b on internal.main_matchs (joueur_b, jour);
create index if not exists main_matchs_finis_a on internal.main_matchs (joueur_a, fini_le desc) where fini;
create index if not exists main_matchs_finis_b on internal.main_matchs (joueur_b, fini_le desc) where fini;

-- Tables privées : seules les fonctions ci-dessous les lisent ou les écrivent.
alter table internal.main_salle_attentes enable row level security;
alter table internal.main_matchs enable row level security;
revoke all on table internal.main_salle_attentes, internal.main_matchs from public, anon, authenticated;

/* ---------- 3. Les jetons ---------- */

-- Un jeton : ses statères, et les jetons permis par jour (JETON_EN_STATERES et JETONS_PAR_JOUR de contrat-main-salles.ts).
create or replace function internal.main_jeton_stateres() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 100 $$;
create or replace function internal.main_jetons_par_jour() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 6 $$;
-- Les jours après celui d'un jeton où il peut encore être versé : le temps que la collecte compte la partie du clan.
create or replace function internal.main_jeton_delai() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 2 $$;

-- Chaque jeton gagné : le jour (heure de Paris), l'autre membre battu (sans lien vers son compte : le jeton reste s'il est
-- effacé), ce qui l'a donné (`ref`, comme 'main/salle/12'), et l'heure où ses statères ont été versés (null : en attente).
create table if not exists internal.main_jetons (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  jour date not null,
  adversaire uuid not null,
  ref text not null check (char_length(ref) between 1 and 60),
  gagne_le timestamptz not null default now(),
  verse_le timestamptz,
  primary key (user_id, jour, adversaire),
  unique (user_id, ref),
  check (adversaire <> user_id)
);
create index if not exists main_jetons_en_attente on internal.main_jetons (user_id, jour) where verse_le is null;
alter table internal.main_jetons enable row level security;
revoke all on table internal.main_jetons from public, anon, authenticated;

-- Le compte a-t-il joué avec le clan ce jour-là ? Les jours des boosters de la loterie (internal.loterie_jours_joues).
create or replace function internal.main_jour_joue(p_uid uuid, p_jour date) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from internal.loterie_jours_joues(p_uid, p_jour, p_jour) j where j.user_id = p_uid and j.jour = p_jour)
$$;

-- Verse les jetons en attente d'un compte dont le jour a été joué avec le clan, jusqu'à deux jours après ; jamais pendant un
-- essai du mode GOD (ils attendent sa fin). Rend le nombre de jetons versés.
create or replace function internal.main_verser_jetons(p_uid uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_j internal.main_jetons%rowtype;
  v_n integer := 0;
begin
  if p_uid is null or internal.duel_en_essai(p_uid) then return 0; end if;
  for v_j in select * from internal.main_jetons j
    where j.user_id = p_uid and j.verse_le is null and j.jour >= internal.duel_jour(now()) - internal.main_jeton_delai()
    order by j.jour, j.gagne_le loop
    continue when not internal.main_jour_joue(p_uid, v_j.jour);
    insert into internal.stateres_mouvements (user_id, nature, montant, ref)
    values (p_uid, 'main_jeton', internal.main_jeton_stateres(), 'main/jeton/' || v_j.ref);
    update internal.main_jetons j set verse_le = now() where j.user_id = p_uid and j.jour = v_j.jour and j.adversaire = v_j.adversaire;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Donne un jeton à `p_uid` pour sa victoire sur l'autre membre `p_adversaire` (`p_ref` : ce qui l'a donnée) : la main
-- ouverte, pas d'essai du mode GOD, 6 par jour au plus, un par adversaire et par jour. Le verse aussitôt si le jour est déjà
-- joué avec le clan. Vrai si un jeton est gagné.
create or replace function internal.main_donner_jeton(p_uid uuid, p_adversaire uuid, p_ref text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_jour date := internal.duel_jour(now());
  v_n integer;
begin
  if p_uid is null or p_adversaire is null or p_uid = p_adversaire or p_ref is null then return false; end if;
  if not coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) or internal.duel_en_essai(p_uid) then return false; end if;
  perform pg_advisory_xact_lock(hashtext('gal_main_jetons'), hashtext(p_uid::text));
  if (select count(*) from internal.main_jetons j where j.user_id = p_uid and j.jour = v_jour) >= internal.main_jetons_par_jour() then return false; end if;
  insert into internal.main_jetons (user_id, jour, adversaire, ref) values (p_uid, v_jour, p_adversaire, p_ref) on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;
  perform internal.main_verser_jetons(p_uid);
  return true;
end $$;

-- Chaque minute : les jetons en attente des comptes dont la partie du clan vient d'être comptée.
create or replace function internal.main_verser_les_jetons() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_u uuid;
  v_n integer := 0;
begin
  for v_u in select distinct j.user_id from internal.main_jetons j
    where j.verse_le is null and j.jour >= internal.duel_jour(now()) - internal.main_jeton_delai() order by j.user_id loop
    v_n := v_n + internal.main_verser_jetons(v_u);
  end loop;
  return v_n;
end $$;

/* ---------- Les salles : les aides ---------- */

-- Un seul appel des salles de la main à la fois, pour tout le serveur : deux Gaulois ne rejoignent jamais le même, et une
-- manche ne se résout qu'une fois.
create or replace function internal.main_salle_verrou() returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('gal_main_salles'));
end $$;

-- Les matchs misés commencés ce jour par un compte (hors essais).
create or replace function internal.main_salle_matchs_du_jour(p_uid uuid, p_jour date) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer from internal.main_matchs m
  where not m.essai and m.mise > 0 and m.jour = p_jour and (m.joueur_a = p_uid or m.joueur_b = p_uid)
$$;

-- Les places du paquet que désigne un masque sur la main, dans l'ordre de la main.
create or replace function internal.main_places_du_masque(p_main integer[], p_mask integer) returns integer[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(p_main[i] order by i), '{}')
  from generate_subscripts(coalesce(p_main, '{}'::integer[]), 1) i
  where p_mask is not null and i <= 30 and (p_mask & (1 << (i - 1))) <> 0
$$;

-- Pourquoi ce compte ne peut pas jouer maintenant dans la salle `p_mise` avec ce paquet (numéro, cartes, familier joué), ou
-- null. En salle misée : pas d'essai du mode GOD, la bourse, 10 matchs par jour, et la mise dans son solde.
create or replace function internal.main_salle_refus(p_uid uuid, p_mise integer, p_numero integer, p_paquet text[], p_familier text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_status public.member_status;
  v_refus text;
begin
  select p.status into v_status from public.profiles p where p.user_id = p_uid;
  if v_status is distinct from 'validated' then return 'not_validated'; end if;
  if not exists (select 1 from internal.gaulois g where g.user_id = p_uid) then return 'no_gaulois'; end if;
  if not internal.main_permis(p_uid) then return 'main_fermee'; end if;
  if p_numero = 0 then
    if p_paquet is distinct from internal.main_paquet_de_depart() then return 'paquet_inconnu'; end if;
    if p_familier is not null and p_familier is distinct from internal.main_familier_du_depart(p_uid) then return 'familier_non_possede'; end if;
  else
    v_refus := internal.main_refus_du_paquet_de(p_uid, p_paquet, p_familier);
    if v_refus is not null then return v_refus; end if;
  end if;
  if p_mise > 0 then
    if internal.duel_en_essai(p_uid) then return 'mode_god'; end if;
    if p_familier is not null or internal.main_bourse_du_paquet(p_paquet) > internal.main_bourse() then return 'bourse_depassee'; end if;
    if internal.main_salle_matchs_du_jour(p_uid, internal.duel_jour(now())) >= internal.main_salle_par_jour() then return 'trop_de_matchs'; end if;
    if internal.duel_salle_solde(p_uid) < p_mise then return 'solde_insuffisant'; end if;
  end if;
  return null;
end $$;

-- Ouvre la manche suivante d'un match (ou la première) : ses camps, son hasard, son temps.
create or replace function internal.main_salle_ouvrir(p_id bigint, p_c0 internal.main_camp, p_c1 internal.main_camp, p_num integer, p_secondes integer) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_o record;
  v_ouverte timestamptz := now() + make_interval(secs => p_secondes);
begin
  v_o := internal.main_ouvrir_au_hasard(p_c0, p_c1, p_num);
  update internal.main_matchs m
  set camp_a = v_o.o_c0, camp_b = v_o.o_c1, manche = p_num, graine = v_o.o_g, graines = m.graines || v_o.o_g,
    melanges = m.melanges || v_o.o_melanges, jete_a = 0, jete_b = 0, pose_a = null, pose_b = null,
    ouverte_le = v_ouverte, limite = v_ouverte + make_interval(secs => internal.main_salle_secondes()),
    machine_le = case when m.essai then v_ouverte + make_interval(secs => 1 + least(7, floor(internal.village_hasard() * 8)::integer)) end
  where m.id = p_id;
end $$;

-- Commence un match : `p_a` attendait, `p_b` le rejoint (null : la machine, dans un essai). Les deux pioches mélangées par
-- le serveur, la première manche ouverte ; prend les deux mises (sauf sans mise ou dans un essai) et vide leurs attentes.
-- Rend le numéro du match. Les deux comptes sont déjà verrouillés.
create or replace function internal.main_salle_commencer(p_a uuid, p_numero_a integer, p_paquet_a text[], p_familier_a text,
  p_b uuid, p_numero_b integer, p_paquet_b text[], p_familier_b text, p_mise integer, p_essai boolean) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_n record;
  v_id bigint;
  v_u uuid;
  v_ouverte timestamptz := now() + make_interval(secs => internal.main_salle_entree());
  v_compte boolean := not p_essai and coalesce((select o.ouvert from internal.main_ouverte o where o.id), false)
    and not internal.duel_en_essai(p_a) and not internal.duel_en_essai(p_b);
begin
  v_n := internal.main_nouveau_duel_au_hasard(p_paquet_a, p_paquet_b, array[-1, case when p_essai then 1 else -1 end],
    coalesce(internal.main_familier(p_familier_a), array[-1, 0]) || coalesce(internal.main_familier(p_familier_b), array[-1, 0]));
  insert into internal.main_matchs (mise, essai, compte, jour, joueur_a, joueur_b, numero_a, numero_b, paquet_a, paquet_b,
    familier_a, familier_b, camp_a, camp_b, graine, melanges, ouverte_le, limite)
  values (p_mise, p_essai, v_compte, internal.duel_jour(now()), p_a, p_b, p_numero_a, p_numero_b, p_paquet_a, p_paquet_b,
    p_familier_a, p_familier_b, v_n.o_c0, v_n.o_c1, 1, v_n.o_melanges, v_ouverte, v_ouverte + interval '1 second')
  returning id into v_id;
  perform internal.main_salle_ouvrir(v_id, v_n.o_c0, v_n.o_c1, 1, internal.main_salle_entree());
  if not p_essai and p_mise > 0 then
    -- Les deux mises, dans l'ordre des comptes (règle du journal des statères) ; 'solde_insuffisant' annule tout.
    for v_u in select x from unnest(array[p_a, p_b]) x order by x loop
      perform internal.village_debiter(v_u, 'duel_mise', p_mise, 'main/salle/' || v_id);
    end loop;
  end if;
  delete from internal.main_salle_attentes a where a.user_id = p_a or a.user_id = p_b;
  return v_id;
end $$;

-- Finit un match : son issue et l'argent. `p_verdict` du côté de a. Un compte effacé perd le match.
create or replace function internal.main_salle_finir(p_id bigint, p_verdict integer, p_fin text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.main_matchs%rowtype;
  v_pot integer;
  v_part integer;
  v_gain integer;
  v_gagnant uuid;
  v_saison text;
  v_u uuid;
  v_ref text;
begin
  select * into v_m from internal.main_matchs m where m.id = p_id for update;
  if not found or v_m.fini then return; end if;
  v_ref := 'main/salle/' || p_id;
  -- Une place vide (un compte effacé) perd le match, quoi qu'il arrive : la mise de l'autre n'est jamais perdue.
  if not v_m.essai and p_verdict <> 0 and (v_m.joueur_a is null) <> (v_m.joueur_b is null) then
    p_verdict := case when v_m.joueur_a is null then -1 else 1 end;
    p_fin := 'quitte';
  elsif not v_m.essai and v_m.joueur_a is null and v_m.joueur_b is null then
    p_verdict := 0;
  end if;
  if not v_m.essai and v_m.mise > 0 then
    if p_verdict = 0 then
      -- Égalité : chacun reprend sa mise, dans l'ordre des comptes.
      for v_u in select x from unnest(array[v_m.joueur_a, v_m.joueur_b]) x where x is not null order by x loop
        insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_u, 'duel_rendu', v_m.mise, v_ref);
      end loop;
    else
      v_pot := 2 * v_m.mise;
      v_part := v_pot * internal.duel_salle_part_cagnotte() / 100;
      v_gain := v_pot - v_part;
      v_gagnant := case when p_verdict = 1 then v_m.joueur_a else v_m.joueur_b end;
      v_saison := internal.duel_saison_de_la_cagnotte(v_m.jour);
      insert into internal.stateres_mouvements (user_id, nature, montant, ref) values (v_gagnant, 'duel_gain', v_gain, v_ref);
      if v_part > 0 then
        insert into internal.duel_cagnotte_mouvements (saison, nature, montant, ref) values (v_saison, 'part_du_pot', v_part, v_ref);
      end if;
    end if;
  end if;
  update internal.main_matchs m
  set fini = true, verdict = p_verdict, fin = p_fin, cagnotte = v_part, gain = v_gain, saison = v_saison,
    jete_a = 0, jete_b = 0, pose_a = null, pose_b = null, machine_le = null, fini_le = now()
  where m.id = p_id;
  -- Le jeton du gagnant : une victoire au combat sur un autre membre, dans un match qui compte.
  if not v_m.essai and v_m.compte and p_verdict <> 0 and p_fin = 'combat' and v_m.joueur_a is not null and v_m.joueur_b is not null then
    perform internal.main_donner_jeton(case when p_verdict = 1 then v_m.joueur_a else v_m.joueur_b end,
      case when p_verdict = 1 then v_m.joueur_b else v_m.joueur_a end, v_ref);
  end if;
end $$;

-- Résout la manche en cours quand les deux ont posé, avec le moteur tel quel ; puis ouvre la suivante, ou finit le match.
create or replace function internal.main_salle_resoudre(p_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.main_matchs%rowtype;
  v_r record;
  v_gagnant integer;
begin
  select * into v_m from internal.main_matchs m where m.id = p_id for update;
  if not found or v_m.fini or v_m.pose_a is null or v_m.pose_b is null then return; end if;
  v_r := internal.main_resoudre(v_m.camp_a, v_m.camp_b, v_m.manche, array[v_m.pose_a, v_m.pose_b], v_m.graine);
  update internal.main_matchs m
  set camp_a = v_r.o_c0, camp_b = v_r.o_c1, graine = v_r.o_g,
    manches = m.manches || jsonb_build_array(jsonb_build_object(
      'defausses', jsonb_build_array(v_m.jete_a, v_m.jete_b), 'poses', jsonb_build_array(v_m.pose_a, v_m.pose_b), 'rapport', v_r.o_rapport))
  where m.id = p_id;
  if v_r.o_rapport -> 'fini' <> 'null'::jsonb then
    v_gagnant := (v_r.o_rapport -> 'fini' ->> 'gagnant')::integer;
    perform internal.main_salle_finir(p_id, case v_gagnant when 0 then 1 when 1 then -1 else 0 end, 'combat');
  else
    perform internal.main_salle_ouvrir(p_id, v_r.o_c0, v_r.o_c1, v_m.manche + 1, internal.main_salle_revelation());
  end if;
end $$;

-- Dans un essai, la machine économe jette puis pose, sans voir ce que le joueur a jeté ni posé.
create or replace function internal.main_salle_machine(p_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.main_matchs%rowtype;
  v_c internal.main_camp;
  v_g bigint;
  v_jete integer;
  v_mel jsonb := '[]';
  v_r record;
begin
  select * into v_m from internal.main_matchs m where m.id = p_id for update;
  if not found or v_m.fini or not v_m.essai or v_m.pose_b is not null then return; end if;
  v_c := v_m.camp_b;
  v_g := v_m.graine;
  v_jete := internal.main_choisir_defausse(v_c, v_m.camp_a);
  if v_jete <> 0 then
    v_r := internal.main_defausser_au_hasard(v_c, v_jete, v_g, v_m.manche, 1);
    v_c := v_r.o_c;
    v_g := v_r.o_g;
    v_mel := v_r.o_melanges;
  end if;
  v_r := internal.main_choisir(v_c, v_m.camp_a, v_g);
  update internal.main_matchs m
  set camp_b = v_c, graine = v_r.o_g, jete_b = v_jete, pose_b = v_r.o_mask, melanges = m.melanges || v_mel
  where m.id = p_id;
  perform internal.main_salle_resoudre(p_id);
end $$;

-- Ce que le temps a fait depuis le dernier appel : les attentes sans nouvelles, la machine qui s'assoit et qui joue dans un
-- essai, la main fermée pendant un match, les places vidées par un compte effacé, les manches échues. Sous le verrou.
create or replace function internal.main_salles_balayer() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ouvert boolean := coalesce((select o.ouvert from internal.main_ouverte o where o.id), false);
  v_w internal.main_salle_attentes%rowtype;
  v_m internal.main_matchs%rowtype;
  v_def internal.main_paquets%rowtype;
  v_paquet text[];
  v_familier text;
  v_numero integer;
begin
  delete from internal.main_salle_attentes a
  where a.vu_le < now() - make_interval(secs => internal.main_salle_presence())
     or not internal.main_permis(a.user_id)
     or not exists (select 1 from public.profiles p where p.user_id = a.user_id and p.status = 'validated');
  if not v_ouvert then
    -- La main fermée : la machine prend la place d'en face de celui qui attend (le titulaire), sans mise ; elle joue son
    -- paquet de défense s'il se joue encore (sans familier en salle misée), sinon le même paquet que lui.
    for v_w in select * from internal.main_salle_attentes a
      where a.entre_le <= now() - make_interval(secs => internal.main_salle_attente_machine()) order by a.entre_le loop
      if exists (select 1 from internal.main_matchs m where not m.fini and (m.joueur_a = v_w.user_id or m.joueur_b = v_w.user_id)) then
        delete from internal.main_salle_attentes a where a.user_id = v_w.user_id;
        continue;
      end if;
      select * into v_def from internal.main_paquets p where p.user_id = v_w.user_id and p.defense;
      if found and internal.main_refus_du_paquet_de(v_w.user_id, v_def.cartes, v_def.familier) is null
         and (v_w.mise = 0 or internal.main_bourse_du_paquet(v_def.cartes) <= internal.main_bourse()) then
        v_numero := v_def.numero;
        v_paquet := v_def.cartes;
        v_familier := case when v_w.mise = 0 then v_def.familier end;
      else
        v_numero := v_w.numero;
        v_paquet := v_w.paquet;
        v_familier := v_w.familier;
      end if;
      perform internal.main_salle_commencer(v_w.user_id, v_w.numero, v_w.paquet, v_w.familier, null, v_numero, v_paquet, v_familier, v_w.mise, true);
    end loop;
    -- La main fermée pendant un match entre membres : égalité, chacun reprend sa mise.
    for v_m in select * from internal.main_matchs m where not m.fini and not m.essai order by m.id loop
      perform internal.main_salle_finir(v_m.id, 0, 'ferme');
    end loop;
  end if;
  -- Un compte effacé en plein match : il le perd (internal.main_salle_finir donne le match à la place restée pleine).
  for v_m in select * from internal.main_matchs m where not m.fini and not m.essai and (m.joueur_a is null or m.joueur_b is null) order by m.id loop
    perform internal.main_salle_finir(v_m.id, 1, 'quitte');
  end loop;
  -- La machine joue quand son heure est venue.
  for v_m in select * from internal.main_matchs m where not m.fini and m.essai and m.pose_b is null and m.machine_le <= now() order by m.id loop
    perform internal.main_salle_machine(v_m.id);
  end loop;
  -- Les manches échues : qui n'a pas posé perd ; si aucun des deux n'a posé, égalité.
  for v_m in select * from internal.main_matchs m where not m.fini and m.limite < now() order by m.id loop
    perform internal.main_salle_finir(v_m.id,
      case when v_m.pose_a is not null and v_m.pose_b is null then 1 when v_m.pose_a is null and v_m.pose_b is not null then -1 else 0 end,
      'temps');
  end loop;
end $$;

-- Un match tel que le voit un de ses joueurs (MatchDeLaMain du contrat). De l'autre : son camp public, son familier, et
-- combien il a jeté et posé cette manche ; jamais sa main, sa pioche, son paquet, ni ce qu'il a posé avant la résolution ;
-- jamais une graine, le journal du hasard ni un identifiant de compte.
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
      'paquet', to_jsonb(case when x.moi_a then m.paquet_a else m.paquet_b end),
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
            (select coalesce(jsonb_agg(m.paquet_a[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 0) with ordinality as p(p, o)),
            (select coalesce(jsonb_agg(m.paquet_b[p.p::integer + 1] order by p.o), '[]'::jsonb)
             from jsonb_array_elements_text(e.v -> 'rapport' -> 'poses' -> 1) with ordinality as p(p, o))),
          'rapport', e.v -> 'rapport') order by e.i)
      from jsonb_array_elements(m.manches) with ordinality as e(v, i)), '[]'::jsonb))
  from internal.main_matchs m
  cross join lateral (select m.joueur_a is not distinct from p_uid as moi_a) y
  cross join lateral (select y.moi_a,
      case when y.moi_a then m.camp_a else m.camp_b end as mon_camp, case when y.moi_a then m.camp_b else m.camp_a end as son_camp,
      case when y.moi_a then m.jete_a else m.jete_b end as mon_jete, case when y.moi_a then m.jete_b else m.jete_a end as son_jete,
      case when y.moi_a then m.pose_a else m.pose_b end as ma_pose, case when y.moi_a then m.pose_b else m.pose_a end as sa_pose) x
  where m.id = p_id and (m.joueur_a = p_uid or m.joueur_b = p_uid)
$$;

-- Tout l'écran des salles pour un compte (EtatDesSallesDeLaMain du contrat).
create or replace function internal.main_salles_etat(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_ouvert boolean := coalesce((select o.ouvert from internal.main_ouverte o where o.id), false);
  v_jour date := internal.duel_jour(now());
  v_joues integer := internal.main_salle_matchs_du_jour(p_uid, v_jour);
  v_solde bigint := internal.duel_salle_solde(p_uid);
  v_essai boolean := internal.duel_en_essai(p_uid);
  v_saison text := internal.duel_saison_de_la_cagnotte(v_jour);
begin
  return jsonb_build_object(
    'ok', true,
    'ouvert', v_ouvert,
    'maintenant', now(),
    -- Ton solde, pour la bourse de la barre du jeu ; jamais celui d'un autre.
    'solde', v_solde,
    'god', v_essai,
    'salles', (
      select jsonb_agg(jsonb_build_object(
          'mise', s.mise,
          'attente', exists (select 1 from internal.main_salle_attentes a where a.mise = s.mise and a.user_id <> p_uid),
          'permise', s.mise = 0 or not v_ouvert or (not v_essai and v_joues < internal.main_salle_par_jour() and v_solde >= s.mise))
        order by s.n)
      from unnest(internal.main_salles_mises()) with ordinality s(mise, n)),
    'regles', jsonb_build_object(
      'secondes', internal.main_salle_secondes(), 'revelation', internal.main_salle_revelation(), 'entree', internal.main_salle_entree(),
      'part_cagnotte', internal.duel_salle_part_cagnotte(), 'par_jour', internal.main_salle_par_jour(),
      'bourse', internal.main_bourse(), 'points', to_jsonb(internal.main_bourse_points())),
    'jour', jsonb_build_object('jour', v_jour, 'joues', v_joues, 'au_plus', internal.main_salle_par_jour()),
    'jetons', jsonb_build_object(
      'stateres', internal.main_jeton_stateres(),
      'au_plus', internal.main_jetons_par_jour(),
      'gagnes', (select count(*) from internal.main_jetons j where j.user_id = p_uid and j.jour = v_jour),
      'en_attente', (select count(*) from internal.main_jetons j where j.user_id = p_uid and j.verse_le is null
        and j.jour >= v_jour - internal.main_jeton_delai())),
    'cagnotte', jsonb_build_object(
      'saison', v_saison,
      'nom', (select s.nom from internal.sentier_saisons s where s.saison = v_saison),
      'montant', coalesce((select c.montant from internal.duel_cagnottes c where c.saison = v_saison), 0)),
    'attente', (select jsonb_build_object('mise', a.mise, 'numero', a.numero, 'depuis', a.entre_le)
      from internal.main_salle_attentes a where a.user_id = p_uid),
    'match', (select internal.main_match_vu(m.id, p_uid) from internal.main_matchs m
      where not m.fini and (m.joueur_a = p_uid or m.joueur_b = p_uid) order by m.id desc limit 1),
    'dernier', (select internal.main_match_vu(m.id, p_uid) from internal.main_matchs m
      where m.fini and (m.joueur_a = p_uid or m.joueur_b = p_uid) and m.fini_le > now() - interval '10 minutes'
      order by m.fini_le desc, m.id desc limit 1)
  );
end $$;

-- pg_cron, chaque minute : les manches échues se finissent même quand plus personne n'appelle, et les jetons en attente
-- se versent dès que la partie du clan du jour est comptée.
create or replace function internal.main_salles_reveil() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform internal.main_salle_verrou();
  perform internal.main_salles_balayer();
  perform internal.main_verser_les_jetons();
end $$;

-- Le match en cours d'un compte, verrouillé, prêt à jouer la manche `p_manche` ; sinon une erreur. Rend aussi son camp.
create or replace function internal.main_match_a_jouer(p_uid uuid, p_match bigint, p_manche integer) returns internal.main_matchs
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_m internal.main_matchs%rowtype;
begin
  select * into v_m from internal.main_matchs m where m.id = p_match and (m.joueur_a = p_uid or m.joueur_b = p_uid) for update;
  if not found then perform internal.fail('match_inconnu'); end if;
  if v_m.fini then perform internal.fail('match_fini'); end if;
  if p_manche is distinct from v_m.manche then perform internal.fail('mauvaise_manche'); end if;
  if (case when v_m.joueur_a = p_uid then v_m.pose_a else v_m.pose_b end) is not null then perform internal.fail('cartes_deja_posees'); end if;
  return v_m;
end $$;

/* ---------- Les salles : pour les membres ---------- */

-- L'écran des salles, interrogé chaque seconde : les salles, ton attente, ton match, le dernier fini. Donne aussi des
-- nouvelles de qui attend.
create or replace function public.get_salles_main_gaulois() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_detail text;
begin
  begin
    v_uid := internal.main_joueur();
    if internal.duel_salle_trop_d_appels(v_uid) then perform internal.fail('rate_limited'); end if;
    perform internal.main_salle_verrou();
    update internal.main_salle_attentes a set vu_le = now() where a.user_id = v_uid;
    perform internal.main_salles_balayer();
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Entre dans la salle `p_mise` avec le paquet `p_numero` (0 : le paquet de départ ; 1 à 3 : un paquet enregistré), fixé
-- en entrant, avec son familier dans la salle sans mise : rejoint le premier Gaulois qui y attend et peut jouer (le match
-- commence ; en salle misée, les deux mises sont prises), sinon attend. Quitte l'attente d'une autre salle.
create or replace function public.entrer_salle_main_gaulois(p_mise integer, p_numero integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_ouvert boolean := coalesce((select o.ouvert from internal.main_ouverte o where o.id), false);
  v_paquet text[];
  v_familier text;
  v_refus text;
  v_w internal.main_salle_attentes%rowtype;
  v_adv uuid;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    if p_mise is null or not (p_mise = any (internal.main_salles_mises())) then perform internal.fail('salle_inconnue'); end if;
    if p_numero is null or p_numero not between 0 and 3 then perform internal.fail('invalid_request'); end if;
    if exists (select 1 from internal.main_matchs m where not m.fini and (m.joueur_a = v_uid or m.joueur_b = v_uid)) then
      perform internal.fail('match_en_cours');
    end if;
    if p_numero = 0 then
      v_paquet := internal.main_paquet_de_depart();
      v_familier := internal.main_familier_du_depart(v_uid);
    else
      select p.cartes, p.familier into v_paquet, v_familier from internal.main_paquets p where p.user_id = v_uid and p.numero = p_numero;
      if not found then perform internal.fail('paquet_inconnu'); end if;
    end if;
    -- La bourse égale : aucun familier en salle misée.
    if p_mise > 0 then v_familier := null; end if;
    if not v_ouvert then
      -- L'essai du titulaire : il attend, la machine viendra ; rien n'est misé.
      v_refus := internal.main_salle_refus(v_uid, 0, p_numero, v_paquet, v_familier);
      if v_refus is null and p_mise > 0 and internal.main_bourse_du_paquet(v_paquet) > internal.main_bourse() then v_refus := 'bourse_depassee'; end if;
      if v_refus is not null then perform internal.fail(v_refus); end if;
      insert into internal.main_salle_attentes as a (user_id, mise, numero, paquet, familier) values (v_uid, p_mise, p_numero, v_paquet, v_familier)
      on conflict (user_id) do update set mise = excluded.mise, numero = excluded.numero, paquet = excluded.paquet, familier = excluded.familier,
        entre_le = now(), vu_le = now();
      return internal.main_salles_etat(v_uid);
    end if;
    v_refus := internal.main_salle_refus(v_uid, p_mise, p_numero, v_paquet, v_familier);
    if v_refus = 'bourse_depassee' then
      perform internal.fail(v_refus, jsonb_build_object('bourse', internal.main_bourse_du_paquet(v_paquet), 'au_plus', internal.main_bourse()));
    end if;
    if v_refus is not null then perform internal.fail(v_refus); end if;
    delete from internal.main_salle_attentes a where a.user_id = v_uid;
    -- Le premier qui attend dans cette salle et peut jouer ; ceux qui ne le peuvent plus quittent la salle. Le choix se fait
    -- sans verrou ; puis les deux comptes, et eux seuls, se verrouillent dans l'ordre : deux appels ne s'attendent jamais en
    -- croix.
    for v_w in select * from internal.main_salle_attentes a where a.mise = p_mise and a.user_id <> v_uid order by a.entre_le, a.user_id loop
      if internal.main_salle_refus(v_w.user_id, p_mise, v_w.numero, v_w.paquet, v_w.familier) is not null
         or exists (select 1 from internal.main_matchs m where not m.fini and (m.joueur_a = v_w.user_id or m.joueur_b = v_w.user_id)) then
        delete from internal.main_salle_attentes a where a.user_id = v_w.user_id;
        continue;
      end if;
      v_adv := v_w.user_id;
      exit;
    end loop;
    if v_adv is not null then
      perform internal.village_verrou(least(v_uid, v_adv));
      perform internal.village_verrou(greatest(v_uid, v_adv));
      -- Relu sous les verrous : s'il ne peut plus jouer (il vient de dépenser), il sort de la salle et tu attends à sa place.
      if internal.main_salle_refus(v_w.user_id, p_mise, v_w.numero, v_w.paquet, v_w.familier) is null then
        perform internal.main_salle_commencer(v_w.user_id, v_w.numero, v_w.paquet, v_w.familier, v_uid, p_numero, v_paquet, v_familier, p_mise, false);
        return internal.main_salles_etat(v_uid);
      end if;
      delete from internal.main_salle_attentes a where a.user_id = v_adv;
    end if;
    insert into internal.main_salle_attentes (user_id, mise, numero, paquet, familier) values (v_uid, p_mise, p_numero, v_paquet, v_familier);
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta défausse de la manche `p_manche` du match `p_match` : les cartes de ta main aux places `p_places` du paquet (1 à 3,
-- une fois par manche, avant de poser), jetées, et autant de piochées. L'autre n'en voit que le nombre.
create or replace function public.defausser_salle_main_gaulois(p_match bigint, p_manche integer, p_places integer[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_m internal.main_matchs%rowtype;
  v_a boolean;
  v_c internal.main_camp;
  v_mask integer;
  v_refus text;
  v_r record;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    v_m := internal.main_match_a_jouer(v_uid, p_match, p_manche);
    v_a := v_m.joueur_a = v_uid;
    v_c := case when v_a then v_m.camp_a else v_m.camp_b end;
    v_mask := internal.main_masque(v_c.main, p_places);
    if v_mask is null then perform internal.fail('cartes_invalides'); end if;
    v_refus := internal.main_refus_de_la_defausse(v_c, v_mask);
    if v_refus is not null then perform internal.fail('defausse_refusee', jsonb_build_object('raison', v_refus)); end if;
    v_r := internal.main_defausser_au_hasard(v_c, v_mask, v_m.graine, v_m.manche, case when v_a then 0 else 1 end);
    if v_a then
      update internal.main_matchs m set camp_a = v_r.o_c, graine = v_r.o_g, jete_a = v_mask, melanges = m.melanges || v_r.o_melanges where m.id = v_m.id;
    else
      update internal.main_matchs m set camp_b = v_r.o_c, graine = v_r.o_g, jete_b = v_mask, melanges = m.melanges || v_r.o_melanges where m.id = v_m.id;
    end if;
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Ta pose de la manche `p_manche` du match `p_match` : les cartes de ta main aux places `p_places` du paquet, face
-- cachée. L'autre n'en voit que le nombre ; quand il a posé aussi, la manche se résout.
create or replace function public.poser_salle_main_gaulois(p_match bigint, p_manche integer, p_places integer[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_m internal.main_matchs%rowtype;
  v_a boolean;
  v_c internal.main_camp;
  v_mask integer;
  v_refus text;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    v_m := internal.main_match_a_jouer(v_uid, p_match, p_manche);
    v_a := v_m.joueur_a = v_uid;
    v_c := case when v_a then v_m.camp_a else v_m.camp_b end;
    v_mask := internal.main_masque(v_c.main, p_places);
    if v_mask is null then perform internal.fail('cartes_invalides'); end if;
    v_refus := internal.main_refus_de_la_pose(v_c, v_mask);
    if v_refus is not null then perform internal.fail('pose_refusee', jsonb_build_object('raison', v_refus)); end if;
    if v_a then
      update internal.main_matchs m set pose_a = v_mask where m.id = v_m.id;
    else
      update internal.main_matchs m set pose_b = v_mask where m.id = v_m.id;
    end if;
    perform internal.main_salle_resoudre(v_m.id);
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

-- Quitte ta salle, sans rien perdre ; avec `p_match`, quitte aussi ce match, qui est perdu. Sans `p_match`, un match qui
-- viendrait de commencer (l'écran ne l'a pas encore vu) n'est jamais touché.
create or replace function public.quitter_salle_main_gaulois(p_match bigint default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid;
  v_m internal.main_matchs%rowtype;
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_uid := internal.main_joueur();
    perform internal.main_salle_verrou();
    perform internal.main_salles_balayer();
    delete from internal.main_salle_attentes a where a.user_id = v_uid;
    if p_match is not null then
      select * into v_m from internal.main_matchs m where m.id = p_match and (m.joueur_a = v_uid or m.joueur_b = v_uid) for update;
      if not found then perform internal.fail('match_inconnu'); end if;
      if not v_m.fini then
        perform internal.main_salle_finir(v_m.id, case when v_m.joueur_a = v_uid then -1 else 1 end, 'quitte');
      end if;
    end if;
    return internal.main_salles_etat(v_uid);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

/* ---------- Les droits ---------- */

do $$
declare
  v_f text;
begin
  foreach v_f in array array[
    'internal.main_salles_version()', 'internal.main_graine_au_hasard()', 'internal.main_melanger_au_hasard(integer[])',
    'internal.main_remelanger(internal.main_camp, integer)', 'internal.main_melange_json(integer, integer, integer[])',
    'internal.main_nouveau_duel_au_hasard(text[], text[], integer[], integer[])',
    'internal.main_ouvrir_au_hasard(internal.main_camp, internal.main_camp, integer)',
    'internal.main_defausser_au_hasard(internal.main_camp, integer, bigint, integer, integer)',
    'internal.main_paquet_modeste_au_hasard()', 'internal.main_ouvrir_contre_la_machine(internal.main_camp, internal.main_camp, integer)',
    'internal.main_salles_mises()', 'internal.main_salle_secondes()', 'internal.main_salle_revelation()', 'internal.main_salle_entree()',
    'internal.main_salle_presence()', 'internal.main_salle_par_jour()', 'internal.main_salle_attente_machine()',
    'internal.main_bourse()', 'internal.main_bourse_points()', 'internal.main_bourse_du_paquet(text[])',
    'internal.main_salle_verrou()', 'internal.main_salle_matchs_du_jour(uuid, date)', 'internal.main_places_du_masque(integer[], integer)',
    'internal.main_salle_refus(uuid, integer, integer, text[], text)',
    'internal.main_salle_ouvrir(bigint, internal.main_camp, internal.main_camp, integer, integer)',
    'internal.main_salle_commencer(uuid, integer, text[], text, uuid, integer, text[], text, integer, boolean)',
    'internal.main_salle_finir(bigint, integer, text)', 'internal.main_salle_resoudre(bigint)', 'internal.main_salle_machine(bigint)',
    'internal.main_salles_balayer()', 'internal.main_match_vu(bigint, uuid)', 'internal.main_salles_etat(uuid)', 'internal.main_salles_reveil()',
    'internal.main_match_a_jouer(uuid, bigint, integer)',
    'internal.main_jeton_stateres()', 'internal.main_jetons_par_jour()', 'internal.main_jeton_delai()',
    'internal.main_jour_joue(uuid, date)', 'internal.main_verser_jetons(uuid)', 'internal.main_donner_jeton(uuid, uuid, text)',
    'internal.main_verser_les_jetons()',
    'public.commencer_main_gaulois(text, integer)', 'public.defausser_main_gaulois(bigint, integer, integer[])',
    'public.poser_main_gaulois(bigint, integer, integer[])',
    'public.get_salles_main_gaulois()', 'public.entrer_salle_main_gaulois(integer, integer)',
    'public.defausser_salle_main_gaulois(bigint, integer, integer[])', 'public.poser_salle_main_gaulois(bigint, integer, integer[])',
    'public.quitter_salle_main_gaulois(bigint)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_f);
  end loop;
end $$;

-- Les fonctions de l'écran, pour les membres connectés seulement (chacune revérifie le compte et l'interrupteur).
grant execute on function public.commencer_main_gaulois(text, integer) to authenticated;
grant execute on function public.defausser_main_gaulois(bigint, integer, integer[]) to authenticated;
grant execute on function public.poser_main_gaulois(bigint, integer, integer[]) to authenticated;
grant execute on function public.get_salles_main_gaulois() to authenticated;
grant execute on function public.entrer_salle_main_gaulois(integer, integer) to authenticated;
grant execute on function public.defausser_salle_main_gaulois(bigint, integer, integer[]) to authenticated;
grant execute on function public.poser_salle_main_gaulois(bigint, integer, integer[]) to authenticated;
grant execute on function public.quitter_salle_main_gaulois(bigint) to authenticated;

-- Chaque minute : les manches échues se finissent même quand plus personne n'appelle. La tâche porte un nom : la planifier
-- de nouveau la remplace. Sans pg_cron, rien n'est planifié (chaque appel des salles fait le même travail).
do $cron$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('gal-main-salles', '* * * * *', 'select internal.main_salles_reveil()');
  end if;
end $cron$;

/* ---------- La ligne de contrôle ---------- */

select 'main de Gaulois, hasard, salles et jetons : installés, version ' || internal.main_salles_version() || ', '
  || case when coalesce((select o.ouvert from internal.main_ouverte o where o.id), false) then 'ouverte' else 'fermée' end as controle;
