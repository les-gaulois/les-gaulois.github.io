-- Les paris payés par le jeu dès la semaine du 4 janvier 2027 (2 janvier 2027, demande du pilote : « dès le 4 »).
--
-- La migration 20270102000100 laissait à cette semaine les cotes dans la limite de la cagnotte, parce que deux mises y
-- étaient déjà posées. Le pilote a choisi, avant la clôture des paris, de la passer à la nouvelle règle, ces deux mises
-- comprises : chacune est payée seule, sur son propre écart (internal.prediction_gain).
--
-- Seule la date change : aucune donnée touchée, aucun pari modifié. Les cotes dans la cagnotte (20261229000400) ne
-- règlent donc plus aucune semaine ; celles d'avant le 4 janvier gardent le partage de la cagnotte.
-- La même date à l'écran : JEU_PAIE_DEPUIS (src/lib/pronostics-cotes.ts).
create or replace function internal.prediction_jeu_paie_depuis() returns date
language sql immutable set search_path = public, pg_temp as $$
  select date '2027-01-04'
$$;

revoke all on function internal.prediction_jeu_paie_depuis() from public, anon, authenticated;
