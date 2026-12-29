-- Les cotes des paris de la semaine (29 décembre 2026, demande du pilote : « un joueur qui mise 1000 ne gagne pas plus que
-- quelqu'un qui mise 50, le système est injuste »). Validé sur maquette, à partir de la semaine du 4 janvier 2027.
--
-- Avant : la cagnotte entière allait aux plus près, quelle que soit leur mise. Maintenant, les plus près gagnent leur mise
-- multipliée par leur cote, d'autant plus haute que leur écart est petit, sans jamais dépasser la cagnotte ; ce qu'ils ne
-- prennent pas est rendu aux autres, au prorata de leur mise. La somme versée reste exactement la cagnotte : aucun statère
-- n'est créé ni perdu. Les semaines d'avant gardent l'ancienne règle. Le même calcul, en TypeScript : partageAvecCotes
-- (src/lib/pronostics-cotes.ts), comparé à celui-ci par tests/unit/pronostics-cotes.test.ts.

-- La première semaine aux cotes.
create or replace function internal.prediction_cotes_depuis() returns date
language sql immutable set search_path = public, pg_temp as $$
  select date '2027-01-04'
$$;

-- La cote d'un écart au résultat, la même que COTES (src/lib/pronostics-cotes.ts).
create or replace function internal.prediction_cote(p_ecart integer) returns integer
language sql immutable set search_path = public, pg_temp as $$
  select case when p_ecart = 0 then 10 when p_ecart <= 3 then 5 when p_ecart <= 10 then 3 else 2 end
$$;

-- La même que dans la migration 20261115000400, sauf le partage. Une part rendue à qui n'est pas le plus près s'écrit au
-- journal comme une mise rendue ('pronostic_rendu'), pas comme un gain.
create or replace function public.settle_predictions(p_week date, p_wins integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_done internal.prediction_results;
  v_pot bigint;
  v_best integer;
  v_winning bigint;
  v_gagne bigint;
  v_winners integer := 0;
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
    select min(abs(wins - p_wins)) into v_best from internal.predictions where week = p_week and mise > 0;
    select sum(mise), count(*) into v_winning, v_winners from internal.predictions where week = p_week and mise > 0 and abs(wins - p_wins) = v_best;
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
    for v_row in select user_id, gain, abs(wins - p_wins) = v_best as pres from internal.predictions where week = p_week and gain > 0 order by user_id loop
      insert into internal.stateres_mouvements (user_id, nature, montant, ref)
      values (v_row.user_id, case when v_row.pres then 'pronostic_gain' else 'pronostic_rendu' end, v_row.gain, 'pronostic/' || p_week::text);
    end loop;
    update internal.prediction_results set pot = v_pot where week = p_week;
  end if;
  return jsonb_build_object('ok', true, 'week', p_week, 'already', false, 'outcome', 'regle', 'wins', p_wins, 'pot', v_pot, 'winners', v_winners);
end $$;

revoke all on function internal.prediction_cotes_depuis() from public, anon, authenticated;
revoke all on function internal.prediction_cote(integer) from public, anon, authenticated;
revoke all on function public.settle_predictions(date, integer) from public, anon, authenticated;
grant execute on function public.settle_predictions(date, integer) to service_role;
