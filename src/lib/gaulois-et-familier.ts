/**
 * Un Gaulois et son familier en un seul dessin, à la place qu'ils ont sur la carte du membre (`carte-familier-pose.ts`) :
 * assis dessus, à côté, devant ou derrière. Pour les images de Discord (affiche de victoire, arrivées), qui n'ont pas de
 * page pour les poser. Point par point, sans lissage.
 */
import { familierAPoser, type Familier } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { octetsDeLaCouleur } from "./banniere-image";
import { ECHELLE_DU_GAULOIS, poseSurLaCarte, type PoseSurLaCarte } from "./carte-familier-pose";
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR } from "./gaulois";
import { FINESSE, beteSellee, gauloisMonte } from "./monture";

export interface Ensemble {
  /** Rouge, vert, bleu, opacité, ligne après ligne ; le bas de l'image est le sol. */
  points: Buffer;
  largeur: number;
  hauteur: number;
  /** La colonne de l'axe du corps du Gaulois. */
  axe: number;
}

interface Calque {
  cases: readonly (string | null)[];
  /** Les cases d'une rangée, et leur nombre de rangées. */
  colonnes: number;
  rangees: number;
  /** Le bord gauche, le bas et la taille, en pixels de l'image, depuis l'axe et le sol. */
  gauche: number;
  bas: number;
  largeur: number;
  hauteur: number;
}

/** Pose des dessins en cases l'un sur l'autre, rognés à ce qu'ils occupent. */
export function empiler(calques: readonly Calque[]): Ensemble {
  const x0 = Math.floor(Math.min(...calques.map((c) => c.gauche)));
  const x1 = Math.ceil(Math.max(...calques.map((c) => c.gauche + c.largeur)));
  const haut = Math.ceil(Math.max(...calques.map((c) => c.bas + c.hauteur)));
  const [largeur, hauteur] = [x1 - x0, haut];
  const points = Buffer.alloc(largeur * hauteur * 4);
  let [gauche, droite, premiere] = [largeur, -1, hauteur];
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      for (let i = calques.length - 1; i >= 0; i--) {
        const c = calques[i]!;
        const u = Math.floor(((x + 0.5 + x0 - c.gauche) / c.largeur) * c.colonnes);
        const v = Math.floor(((y + 0.5 - (haut - c.bas - c.hauteur)) / c.hauteur) * c.rangees);
        const couleur = u >= 0 && u < c.colonnes && v >= 0 && v < c.rangees ? c.cases[v * c.colonnes + u] : null;
        if (!couleur) continue;
        points.set([...octetsDeLaCouleur(couleur), 255], (y * largeur + x) * 4);
        gauche = Math.min(gauche, x);
        droite = Math.max(droite, x);
        premiere = Math.min(premiere, y);
        break;
      }
    }
  }
  if (droite < 0) return { points, largeur, hauteur, axe: -x0 };
  const [w, h] = [droite - gauche + 1, hauteur - premiere];
  const rogne = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) points.copy(rogne, y * w * 4, ((y + premiere) * largeur + gauche) * 4, ((y + premiere) * largeur + gauche + w) * 4);
  return { points: rogne, largeur: w, hauteur: h, axe: -x0 - gauche };
}

/** Le calque du familier seul, posé depuis le milieu de la carte. */
export function calqueDuFamilier(familier: Familier, pose: PoseSurLaCarte, parCase: number): Calque | null {
  const dessin = pose.monture ? beteSellee(familier) : familierAPoser(familier);
  if (!dessin) return null;
  const e = pose.echelle * parCase;
  return { cases: dessin.cases, colonnes: dessin.largeur, rangees: dessin.hauteur, gauche: pose.gauche * parCase, bas: pose.lever * parCase, largeur: dessin.largeur * e, hauteur: dessin.hauteur * e };
}

/**
 * Le Gaulois (sa grille entière) et son familier. `parCase` : pixels par case de la carte. `coupe` : la rangée où s'arrête un
 * buste, dont le bas devient le sol ; en buste, il ne monte pas sa bête, et `partDuFamilier` la réduit d'autant.
 */
export function gauloisEtSonFamilier(debout: readonly (string | null)[], familier: Familier, parCase: number, { coupe, partDuFamilier = 1 }: { coupe?: number; partDuFamilier?: number } = {}): Ensemble | null {
  const pose = poseSurLaCarte(familier, { monter: coupe === undefined });
  const bete = pose && calqueDuFamilier(familier, pose, parCase * partDuFamilier);
  if (!pose || !bete) return null;
  const monte = pose.monture ? gauloisMonte(debout, familier) : null;
  const e = ECHELLE_DU_GAULOIS * parCase;
  // Rien sous l'image : si la bête descend sous le sol, tout remonte d'autant.
  const monter = Math.max(0, -bete.bas);
  bete.bas += monter;
  const rangees = monte ? monte.hauteur : (coupe ?? GAULOIS_HAUTEUR);
  const lui: Calque = {
    cases: monte?.cases ?? debout.slice(0, rangees * GAULOIS_LARGEUR),
    colonnes: GAULOIS_LARGEUR * (monte ? FINESSE : 1),
    rangees: rangees * (monte ? FINESSE : 1),
    gauche: pose.decale * parCase * partDuFamilier - (GAULOIS_LARGEUR / 2) * e,
    bas: pose.sol * parCase * partDuFamilier + monter,
    largeur: GAULOIS_LARGEUR * e,
    hauteur: rangees * e,
  };
  const ensemble = empiler(pose.derriere ? [bete, lui] : [lui, bete]);
  return { ...ensemble, axe: Math.round(ensemble.axe + pose.decale * parCase * partDuFamilier) };
}
