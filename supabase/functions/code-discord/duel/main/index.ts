/**
 * « La main de Gaulois », le nouveau duel de cartes de « Mon Gaulois » (chantier du 28 novembre 2026, maquette v21 validée
 * par le pilote) : le moteur partagé, en TypeScript pur et en entiers, lisible par le site comme par la fonction
 * `code-discord` (Deno). « Coup pour coup » (`../`) reste en ligne à côté, jusqu'à ce que le pilote ouvre celui-ci.
 *
 * - `regles.ts` : le réglage v21 en entiers, le hasard de Park et Miller, les cartes, les familles, les familiers ;
 * - `moteur.ts` : le duel, manche par manche, et les choix de la machine ;
 * - `paquets.ts` : le paquet de départ et celui de la machine.
 *
 * Le serveur (migration 20261128002000_main_de_gaulois, fonctions `internal.main_*`) fait foi pour tout duel qui compte ;
 * `tests/unit/main-parite.test.ts` vérifie qu'il rend les mêmes duels que ce moteur, au bit près.
 */
export * from "./regles.ts";
export * from "./moteur.ts";
export * from "./paquets.ts";
