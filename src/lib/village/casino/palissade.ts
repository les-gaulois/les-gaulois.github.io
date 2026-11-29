/**
 * Les règles de la palissade, reprises au chiffre près de la maquette validée (`c2/jeux/palissade/regles.js`) : le statère
 * tombe de pieu en pieu sur huit rangées, une chance sur deux à chaque fois d'aller à gauche ou à droite, et finit dans une
 * des neuf coupes. Deux tables, choisies avant de lâcher (maquette du 28 novembre 2026) :
 * - la sage (celle de toujours) : 19, 4, 1,5, 0,5, 0,2, 0,5, 1,5, 4 et 19 fois la mise (mise comprise) ;
 * - l'ardente : 50, 8, 0,5, 0, 0, 0, 0,5, 8 et 50 fois la mise.
 * Les chances sur 256 sont les mêmes pour les deux (le chemin ne dépend pas de la table) ; chacune rend en moyenne exactement
 * la mise (`dixiemesSur256`). Le serveur tire les huit choix (`jouer_palissade`).
 */
import type { TableDeLaPalissade } from "../contrat-casino";
import { parDixiemes } from "./commun";

export const RANGEES = 8;
/** Ce que rendent les neuf coupes de chaque table, de gauche à droite, en dixièmes de la mise. */
export const DIXIEMES_PAR_TABLE: Readonly<Record<TableDeLaPalissade, readonly number[]>> = {
  sage: [190, 40, 15, 5, 2, 5, 15, 40, 190],
  ardente: [500, 80, 5, 0, 0, 0, 5, 80, 500],
};
/** Les neuf coupes de la table sage (celle de toujours), de gauche à droite : ce qu'elles rendent, en dixièmes de la mise. */
export const DIXIEMES_DES_COUPES: readonly number[] = DIXIEMES_PAR_TABLE.sage;
/** Les chances de chaque coupe sur 256 (huit choix à une chance sur deux), les mêmes pour les deux tables. */
export const CHANCES_DES_COUPES: readonly number[] = [1, 8, 28, 56, 70, 56, 28, 8, 1];

/**
 * Ce que rend une table sur 256 lâchers d'une mise, en dixièmes de cette mise : la somme, coupe par coupe, de ses chances
 * fois ce qu'elle rend. 2 560, soit exactement 256 mises, pour les deux tables :
 * - sage : 2 × (1 × 190 + 8 × 40 + 28 × 15 + 56 × 5) + 70 × 2 = 2 × 1 210 + 140 = 2 560 ;
 * - ardente : 2 × (1 × 500 + 8 × 80 + 28 × 5 + 56 × 0) + 70 × 0 = 2 × 1 280 = 2 560.
 */
export const dixiemesSur256 = (table: TableDeLaPalissade): number => DIXIEMES_PAR_TABLE[table].reduce((s, d, k) => s + d * (CHANCES_DES_COUPES[k] ?? 0), 0);

/** La coupe d'arrivée d'un chemin (0 à gauche, 1 à droite) : le nombre de pas à droite. */
export const coupeDe = (chemin: readonly number[]): number => chemin.reduce((a, b) => a + b, 0);

/** Ce que rend la coupe `k` de la table `table`, en dixièmes de la mise. */
export const dixiemesDeLaCoupe = (k: number, table: TableDeLaPalissade = "sage"): number => DIXIEMES_PAR_TABLE[table]?.[k] ?? 0;

/** Ce que rend la coupe `k` pour une mise multiple de 10, mise comprise : toujours un nombre entier. Table sage sans `table`. */
export const renduDeLaCoupe = (mise: number, k: number, table: TableDeLaPalissade = "sage"): number => parDixiemes(mise, dixiemesDeLaCoupe(k, table));
