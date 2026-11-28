import type { ComponentChildren, ComponentType, JSX } from "preact";
import type { RareteDObjet } from "../../lib/gaulois";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";

/**
 * Les pièces du jeu que la boutique donne au rayon des bannières, et le vestiaire du jeu au pli « Ma bannière sur /gaulois »
 * (28 novembre 2026, demande du pilote : la tête et les boutons des rayons qui défilent « plus en thème avec le reste ») :
 * la tête du rayon (`TeteDuDefile`), celle du pli (`TeteDuPli`), les boutons, les prix et les étiquettes en pixels, tous de
 * `BoutiqueDuJeu.tsx`. `Bannieres.tsx` ne les importe pas, comme la fenêtre de son booster : « Mon compte »,
 * qui montre la bannière du membre, ne charge ainsi ni ces pièces ni les feuilles du jeu. Ici, des types seulement.
 */

/** Un bouton du jeu : d'or pour l'action, bleu pour le reste ; son texte en pixels. */
export interface ProprietesDuBoutonDuJeu {
  t: string;
  bleu?: boolean;
  /** L'icône du kit devant le mot, décorative. */
  icone?: NomDeGrandeIcone;
  /** Un bouton à bascule (« Essayer sur mon Gaulois ») : enfoncé ou non. */
  presse?: boolean;
  /** Son nom entier pour les lecteurs d'écran, quand le mot écrit ne suffit pas. */
  dit?: string;
  disabled?: boolean;
  onClick: () => void;
  testid?: string;
  classe?: string;
  children?: ComponentChildren;
}

/** Un prix en pixels : la pièce et le nombre. */
export interface ProprietesDuPrixDuJeu {
  valeur: number;
  couleur?: "texte" | "encre" | "creme";
  classe?: string;
}

/** La tête d'un rayon qui défile : ce qui se montre aujourd'hui, le compte, « Retirer » et les filtres de rareté. */
export interface ProprietesDeLaTeteDuDefile<R extends RareteDObjet> {
  id: string;
  titre: string;
  icone: NomDeGrandeIcone;
  /** Combien sont au membre ; `null` tant que le serveur ne l'a pas dit. */
  possedes: number | null;
  total: number;
  /** Où se montre ce qu'on porte (« Sur /gaulois »), en pixels. */
  ou: string;
  /** Ce qu'on y montre (« « Rubis » », « pas de cadre »), en lettres du site. */
  porte: string;
  retirer: { t: string; dit: string; disabled: boolean; onClick: () => void; testid: string } | null;
  raretes: readonly R[];
  comptes: Readonly<Record<R, number>>;
  retenue: R | null;
  onRarete: (r: R | null) => void;
  /** Ce que compte un filtre, au singulier et au pluriel, pour les lecteurs d'écran. */
  chose: readonly [string, string];
  /** Le début des repères de test (`<prefixe>-porte`, `-compte`, `-raretes`, `<prefixe>-<rareté>`). */
  prefixe: string;
}

/** Une étiquette en pixels (« Sur /gaulois ») ; `dit` : son sens pour un lecteur d'écran. */
export interface ProprietesDeLEtiquetteDuJeu {
  t: string;
  ton?: "rouge" | "bleu" | "or";
  dit?: string;
  classe?: string;
}

/** La tête du pli « Ma bannière sur /gaulois » du vestiaire : son titre, ce qu'il montre, et s'il est ouvert. */
export interface ProprietesDeLaTeteDuPli {
  titre: string;
  nom: string;
  ouvert: boolean;
}

/** Les pièces du jeu données au rayon des bannières de la boutique, et au pli « Ma bannière » du vestiaire. */
export interface KitDuDefile {
  Tete: <R extends RareteDObjet>(p: ProprietesDeLaTeteDuDefile<R>) => JSX.Element;
  Bouton: ComponentType<ProprietesDuBoutonDuJeu>;
  Prix: ComponentType<ProprietesDuPrixDuJeu>;
  Etiquette: ComponentType<ProprietesDeLEtiquetteDuJeu>;
  TeteDuPli: ComponentType<ProprietesDeLaTeteDuPli>;
}
