-- La cagnotte de la saison des duels gardée pour le nouveau duel (28 novembre 2026).
--
-- « La main de Gaulois » remplace « Coup pour coup » : c'est la nouvelle version du duel. À la question « La cagnotte du 29
-- décembre, on la partage comme prévu ? », le pilote a répondu « Garde-la au nouveau ». La cagnotte de la saison 1 (les 10 %
-- des pots des salles des deux duels) ne se partage donc pas le mardi 29 décembre 2026 à 21 h 30 entre les trois premiers du
-- tableau de « Coup pour coup » : elle reste entière, tenue par son journal (internal.duel_cagnotte_mouvements), pour la
-- saison du nouveau duel, dont la règle de partage reste à choisir avec le pilote (elle devra tenir l'essai contre le hasard).
--
-- Comment : une saison gardée n'a plus d'heure de partage. internal.duel_saison_partage_le rend null pour elle ; le réveil
-- du tableau (internal.duel_tableau_reveil, toutes les 5 minutes et à chaque lecture du tableau) ne partage que les saisons
-- dont l'heure est passée, et ne la partage donc jamais ; il ne déplace que la cagnotte d'une saison déjà partagée ou
-- « a-venir », et ne touche donc pas à celle-ci (elle reçoit toujours le reste d'une saison d'avant, comme toute saison).
-- L'écran du tableau (get_tableau_duel, partage_le null) dit que la cagnotte est gardée pour le nouveau duel, sans montrer de
-- parts : il lit une saison sans heure de partage depuis le site du 28 novembre 2026, à publier AVANT de coller ce fichier.
--
-- Rien n'est effacé, aucune ligne n'est changée, aucun statère n'est créé ni ne bouge. Les semaines, l'insigne du mardi et
-- les parts des salles continuent comme avant. Rendre une saison à son partage : retirer sa ligne de
-- internal.duel_saisons_gardees.

create table if not exists internal.duel_saisons_gardees (
  saison text primary key,
  garde_le timestamptz not null default now(),
  raison text not null
);
alter table internal.duel_saisons_gardees enable row level security;
revoke all on internal.duel_saisons_gardees from public, anon, authenticated;

-- La saison 1, si elle n'est pas déjà partagée.
insert into internal.duel_saisons_gardees (saison, raison)
select s.saison, 'Choix du pilote du 28 novembre 2026 (« Garde-la au nouveau ») : cagnotte gardée pour la saison du nouveau duel.'
from internal.sentier_saisons s
where s.saison = 'saison-1'
  and not exists (select 1 from internal.duel_saisons_partagees p where p.saison = s.saison)
on conflict (saison) do nothing;

-- L'heure du partage d'une saison : le premier mardi 21 h 30 qui suit sa fin ; aucune pour une saison gardée.
create or replace function internal.duel_saison_partage_le(p_saison text) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when exists (select 1 from internal.duel_saisons_gardees g where g.saison = p_saison) then null
    else internal.duel_semaine_fin(internal.duel_semaine_de(internal.duel_saison_fin(p_saison)))
  end
$$;
revoke all on function internal.duel_saison_partage_le(text) from public, anon, authenticated;
