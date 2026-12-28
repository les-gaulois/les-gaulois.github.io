import { createPortal } from "preact/compat";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import type { TabItem } from "../compte/Onglets";
import { PetiteIcone, Px } from "./Pixels";

/**
 * Le hall du jeu « Mon Gaulois » : « Ma carte » en est l'écran d'accueil (28 novembre 2026), et chaque partie s'ouvre d'une
 * scène vivante posée autour du Gaulois (`HallVivant.tsx`, 29 décembre 2026). Sur les autres écrans, le bouton « Ma carte » de
 * la barre du jeu y ramène (`VersLeHall`). Ce qui attend derrière une partie se dit en étiquette sur sa scène.
 */
export interface PartieDuJeu extends TabItem {
  /** Le dessin de la partie, parmi les icônes du kit. */
  dessin?: NomDeGrandeIcone;
  /** Ou son dessin fait dans la page (une adresse d'image pour `--i`) : celui du duel, dessiné avec ses écrans. */
  image?: string;
  /** Le mot écrit sur sa tuile, en capitales du kit. */
  mot: string;
  /** La tuile d'or, plus grande : l'action du hall (le duel). */
  or?: boolean;
  /** La tuile rouge : l'appel du clan, écrit en grand, sans icône (28 novembre 2026, demande du pilote). */
  rouge?: boolean;
}

/**
 * Le retour au hall, dans la barre du jeu (`#jeu-vers-hall` de BarreDuJeu.astro), à côté du logo : sur tous les écrans sauf
 * « Ma carte ». La barre reste en haut de l'écran : le bouton se voit même au bas d'une longue partie (la boutique).
 */
export function VersLeHall({ visible, onSelect }: { visible: boolean; onSelect: () => void }) {
  const place = typeof document !== "undefined" ? document.getElementById("jeu-vers-hall") : null;
  if (!place || !visible) return null;
  return createPortal(
    <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 jeu-vers-hall-btn" onClick={onSelect} title="Ma carte" data-testid="jeu-vers-hall">
      <PetiteIcone nom="hall" />
      <Px t="Ma carte" couleur="creme" relief="cerne" muet classe="jeu-vers-hall-mot" />
      <span class="sr-only">Retour à Ma carte</span>
    </button>,
    place,
  );
}
