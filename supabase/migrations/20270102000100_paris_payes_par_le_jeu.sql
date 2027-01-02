-- Les paris de la semaine payés par le jeu (2 janvier 2027, demande du pilote : « pile que ce soit x10, 3 près x5, à 5 près
-- x3, à 10 près x1,5 et plus loin x0,6 »), dès la semaine du 11 janvier 2027.
--
-- Avant (migration 20261229000400) : les plus près se partageaient la cagnotte des mises, et aucun statère n'était créé.
-- Maintenant, chaque mise est payée seule, sur son propre écart, sans dépendre des autres ni de la cagnotte : le jeu crée
-- des statères pour qui vise juste et en retire à qui est loin. Le pilote l'a choisi le 2 janvier 2027, sachant que sa règle
-- de novembre (« aucun argent n'est généré ») s'arrête là pour les paris. La mise reste de 1 000 statères au plus
-- (internal.prediction_stake_max) : un pari rapporte 10 000 statères au plus.
--
-- Les semaines d'avant gardent leur règle, celle du 4 janvier comprise : ses paris étaient déjà posés, sans retour possible.
-- Rien ne change à la clôture : un pari se pose avant le lundi 0 h de sa semaine, sept jours avant le résultat.
-- Aucune donnée touchée. Le même calcul, en TypeScript : gainDuPari (src/lib/pronostics-cotes.ts), comparé à celui-ci par
-- tests/unit/pronostics-cotes.test.ts.

-- La première semaine payée par le jeu, la même que JEU_PAIE_DEPUIS (src/lib/pronostics-cotes.ts).
create or replace function internal.prediction_jeu_paie_depuis() returns date
language sql immutable set search_path = public, pg_temp as $$
  select date '2027-01-11'
$$;

-- Ce que reçoit une mise selon son écart au résultat, la même grille que COTES. Comptée en dixièmes, sans virgule ; un reste
-- (une mise qui n'est pas un multiple de 10) s'arrondit au statère du dessous.
create or replace function internal.prediction_gain(p_mise integer, p_ecart integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select p_mise * case when p_ecart = 0 then 100 when p_ecart <= 3 then 50 when p_ecart <= 5 then 30 when p_ecart <= 10 then 15 else 6 end / 10
$$;

-- La même que dans la migration 20261229000400, avec le paiement par le jeu avant le partage de la cagnotte. Une mise loin du
-- résultat, dont 0,6 revient, s'écrit au journal comme une mise rendue ('pronostic_rendu'), pas comme un gain. La réponse
-- donne en plus les statères versés (`paid`).
create or replace function public.settle_predictions(p_week date, p_wins integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_done internal.prediction_results;
  v_pot bigint;
  v_best integer;
  v_winning bigint;
  v_gagne bigint;
  v_winners integer := 0;
  v_paid bigint := 0;
  v_pres integer;
  v_row record;
begin
  if p_week is null or extract(isodow from p_week) <> 1 then return internal.error_json('invalid_week', ''); end if;
  if p_wins is null or p_wins not between 0 and 10000 then return internal.error_json('invalid_prediction', ''); end if;
  if internal.prediction_now() < (p_week + 7)::timestamp at time zone 'Europe/Paris' then return internal.error_json('week_not_over', ''); end if;
  perform internal.prediction_refund_stale();

  insert into internal.prediction_results (week, wins, outcome) values (p_week, p_wins, 'regle') on conflict (week) do nothing;
  if not found then
    select * into v_done from internal.prediction_results where week = p_week;
    return jsonb_build_object('ok', true, 'week', p_week, 'already', true, 'outcome', v_done.outcome, 'wins', v_done.wins, 'pot', v_done.pot);
  end if;

  select coalesce(sum(mise), 0) into v_pot from internal.predictions where week = p_week and mise > 0;
  if v_pot > 0 then
    if p_week >= internal.prediction_jeu_paie_depuis() then
      -- Chaque mise, seule, sur son propre écart. Jusqu'à 10 près, elle gagne ; plus loin, une part en revient.
      v_pres := 10;
      update internal.predictions set gain = internal.prediction_gain(mise, abs(wins - p_wins)) where week = p_week and mise > 0;
    else
      select min(abs(wins - p_wins)) into v_best from internal.predictions where week = p_week and mise > 0;
      select sum(mise) into v_winning from internal.predictions where week = p_week and mise > 0 and abs(wins - p_wins) = v_best;
      v_pres := v_best;
      -- Ce que prennent les plus près : tout avant les cotes ; depuis, leur mise multipliée, dans la limite de la cagnotte.
      v_gagne := case when p_week >= internal.prediction_cotes_depuis() then least(v_pot, v_winning * internal.prediction_cote(v_best)) else v_pot end;
      -- Deux partages au prorata, celui des plus près et celui des autres : la part entière de chacun, puis les statères qui
      -- restent, un par un, aux plus grands restes, puis au premier posé.
      update internal.predictions pr set gain = s.part + case when s.rang <= s.somme - s.entier then 1 else 0 end
      from (
        select t.user_id, t.somme, (t.somme * t.mise) / t.total as part,
          sum((t.somme * t.mise) / t.total) over (partition by t.pres) as entier,
          row_number() over (partition by t.pres order by (t.somme * t.mise) % t.total desc, t.updated_at, t.user_id) as rang
        from (
          select user_id, mise, updated_at, abs(wins - p_wins) = v_best as pres,
            case when abs(wins - p_wins) = v_best then v_gagne else v_pot - v_gagne end as somme,
            case when abs(wins - p_wins) = v_best then v_winning else v_pot - v_winning end as total
          from internal.predictions where week = p_week and mise > 0
        ) t
      ) s
      where pr.week = p_week and pr.user_id = s.user_id;
    end if;
    select count(*) into v_winners from internal.predictions where week = p_week and mise > 0 and abs(wins - p_wins) <= v_pres;
    for v_row in select user_id, gain, abs(wins - p_wins) <= v_pres as pres from internal.predictions where week = p_week and gain > 0 order by user_id loop
      insert into internal.stateres_mouvements (user_id, nature, montant, ref)
      values (v_row.user_id, case when v_row.pres then 'pronostic_gain' else 'pronostic_rendu' end, v_row.gain, 'pronostic/' || p_week::text);
      v_paid := v_paid + v_row.gain;
    end loop;
    update internal.prediction_results set pot = v_pot where week = p_week;
  end if;
  return jsonb_build_object('ok', true, 'week', p_week, 'already', false, 'outcome', 'regle', 'wins', p_wins, 'pot', v_pot, 'winners', v_winners, 'paid', v_paid);
end $$;

revoke all on function internal.prediction_jeu_paie_depuis() from public, anon, authenticated;
revoke all on function internal.prediction_gain(integer, integer) from public, anon, authenticated;
revoke all on function public.settle_predictions(date, integer) from public, anon, authenticated;
grant execute on function public.settle_predictions(date, integer) to service_role;
