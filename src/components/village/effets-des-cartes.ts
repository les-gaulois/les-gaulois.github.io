/**
 * Ce que la carte d'un cosmétique peut dire de ses effets : seulement ceux qu'on lui donne (`effets` de `CarteDeCosmetique`),
 * comme les cartes du nouveau duel, « La main de Gaulois » (`main/CartesDeLaMain.tsx`). Depuis le 28 novembre 2026 (demande
 * du pilote : ces effets « sont faux car ils appartiennent à l'ancien jeu de duel et non au nouveau »), plus aucune carte de
 * la garde-robe, de la boutique ou des boosters n'écrit d'elle-même les effets, la force, le coût ni le repos de l'ancien
 * duel, « Coup pour coup ».
 */

/** Une ligne de la fiche : l'icône (adresse d'image), le mot en gras, la phrase, et son ton (effet unique, panoplie). */
export interface LigneDEffet {
  icone: string | null;
  /** Le côté de l'icône, en cases : 15 pour la tuile d'un rôle, 11 pour un mot-clé. */
  cases: number;
  gras: string;
  texte: string;
  /** `vif-…` : la ligne vivante du duel (ce que la carte donnerait posée maintenant), écrite en grand dans la bande. */
  ton: "unique" | "alerte" | "panoplie" | "vif-actif" | "vif-repos" | "vif-bonus" | "vif-piege" | null;
}

/** La carte du duel d'un objet : son rôle, sa force et ses mots-clés. Ni énergie ni repos : le nouveau duel n'en a pas. */
export interface CarteDuDuel {
  role: string;
  roleNom: string;
  couleurDuRole: string;
  urlDuRole: string;
  force: number;
  /** Les icônes des mots-clés, trois au plus, dans l'ordre de la carte. */
  icones: readonly { url: string; nom: string }[];
  unique: string | null;
  /** Le numéro de la carte dans le catalogue du duel (son ordre), et combien il y en a : le pied de la fiche en grand. */
  numero: number;
  total: number;
}

export interface EffetsDeCarte {
  /** `null` pour un familier : il n'a pas de carte, seulement l'effet de son compagnon. */
  duel: CarteDuDuel | null;
  lignes: readonly LigneDEffet[];
}
