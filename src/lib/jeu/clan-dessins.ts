/**
 * Les petits dessins des parties du clan de « Mon Gaulois » (28 novembre 2026) : la petite tête de Gaulois qui compte, sur
 * une heure de « Ce soir je joue », les membres qui viennent. Elle ne montre personne : le serveur ne donne que leur
 * nombre. Cheveux et tunique changent d'une tête à l'autre, pour que la pile se lise comme un groupe.
 */
import { PAL } from "./palette";
import { grille, type Planche } from "./planche";

/** Une tête et ses épaules, sur 10 cases sur 10 : `h` les cheveux, `p` la peau, `q` son ombre, `t` la tunique, `k` l'encre. */
const TETE = [
  "...kkkk...",
  "..khhhhk..",
  ".khhhhhhk.",
  ".khppppqk.",
  "kkpkppkqkk",
  ".kppppppk.",
  "..kqppqk..",
  ".kkttttkk.",
  "kttttttttk",
  "kttttttttk",
];

const CHEVEUX = ["#ffd84a", "#a8682f", "#d9742a", "#4a5578", "#cfc9b8"] as const;
const TUNIQUES = ["#2f6bff", "#e0263a", "#3fce6a", "#8b5cf6", "#d9a21b"] as const;

/** La `i`-ième petite tête d'une pile : ses couleurs tournent, sans hasard (la même pile se redessine pareille). */
export function petitGaulois(i: number): Planche {
  return grille(TETE, { k: PAL.k, p: "#f2c79a", q: "#d39b68", h: CHEVEUX[i % CHEVEUX.length]!, t: TUNIQUES[(i * 2 + 1) % TUNIQUES.length]! });
}
