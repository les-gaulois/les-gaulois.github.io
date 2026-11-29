import { motionAllowed } from "../../lib/fx/motion";

/**
 * Ce qui reste de l'essayage du vestiaire de « Mon Gaulois » (21 novembre 2026) : l'emplacement qui reçoit un essai, et sa
 * petite animation. Le glisser d'une carte sur le Gaulois est parti le 29 novembre 2026, avec les grilles de cartes : tout
 * le vestiaire défile de gauche à droite (`DefileDesObjets.tsx`), et la carte amenée au milieu s'essaie d'elle-même.
 */

/** L'emplacement d'une cible autour du Gaulois : l'onglet du vestiaire qui porte son nom. */
export const emplacementDe = (cible: string): HTMLElement | null => document.getElementById(`vestiaire-rayon-${cible}`);

/** Fait jouer une classe d'animation une fois : retirée à la fin, ou au plus tard après `duree`. */
export function jouerUneFois(el: HTMLElement | null, classe: string, duree: number): void {
  if (!el || !motionAllowed()) return;
  el.classList.remove(classe);
  void el.offsetWidth;
  el.classList.add(classe);
  const fini = (): void => el.classList.remove(classe);
  el.addEventListener("animationend", fini, { once: true });
  window.setTimeout(fini, duree);
}
