/**
 * Le familier d'un membre sur sa carte (17 novembre 2026, à la demande du pilote : « faut qu'on puisse ajouter le familier
 * s'ils en ont »), chacun à sa taille et à sa place : à côté de lui, derrière, ou sous
 * lui pour une monture (`carte-familier-pose.ts`, 28 décembre 2026).
 * Son image est publiée sous `/familiers/<identifiant>.png` (`src/pages/familiers/[id].png.ts`), une case par pixel ;
 * une monture avec sa selle, sous `/familiers/<identifiant>-selle.png`.
 */
import sharp from "sharp";
import { familierAPoser } from "../../supabase/functions/code-discord/familiers/familier.ts";
import { FAMILIERS, familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";
import { octetsDeLaCouleur } from "./banniere-image";
import { MONTURES, poseSurLaCarte, type PoseSurLaCarte } from "./carte-familier-pose";
import { beteSellee } from "./monture";

/** Ce qu'une carte sait du familier : son image, ses mesures en pixels, sa taille et sa hauteur au-dessus du sol, en cases. */
export interface FamilierDeCarte extends PoseSurLaCarte {
  id: string;
  nom: string;
  /** L'adresse de son image, sans la base du site. */
  image: string;
  largeur: number;
  hauteur: number;
}

const SELLE = "-selle";
/** Les identifiants des images à publier : tous les familiers, puis les montures sellées. */
export const imagesDesFamiliers = (): string[] => [...FAMILIERS.map((f) => f.id), ...Object.keys(MONTURES).map((id) => id + SELLE)];

/**
 * Le familier de cet identifiant, prêt pour une carte ; `null` : inconnu du dessin, ou sans dessin. `lui` : le portrait du
 * Gaulois de la carte. Une monture n'est montée que par un portrait assis sur elle ; sinon, elle se tient à côté de lui.
 */
export function familierDeCarte(id: string | null | undefined, lui?: { monte?: string } | null): FamilierDeCarte | null {
  const familier = id ? familierDe(id) : null;
  const pose = familier ? familierAPoser(familier) : null;
  const place = familier ? poseSurLaCarte(familier, { monter: lui?.monte === familier.id }) : null;
  if (!familier || !pose || !place) return null;
  return { id: familier.id, nom: familier.nom, image: `/familiers/${encodeURIComponent(familier.id)}${place.monture ? SELLE : ""}.png`, largeur: pose.largeur, hauteur: pose.hauteur, ...place };
}

/** L'image d'un familier, rogné à son cadre, en PNG, ou d'une monture sellée ; `null` pour un identifiant inconnu. */
export async function pngDuFamilier(id: string): Promise<Buffer | null> {
  const sellee = id.endsWith(SELLE);
  const familier = familierDe(sellee ? id.slice(0, -SELLE.length) : id);
  const pose = familier ? (sellee ? beteSellee(familier) : familierAPoser(familier)) : null;
  if (!pose) return null;
  const points = Buffer.alloc(pose.largeur * pose.hauteur * 4);
  pose.cases.forEach((couleur, i) => {
    if (!couleur) return;
    points.set(octetsDeLaCouleur(couleur), i * 4);
    points[i * 4 + 3] = 255;
  });
  return sharp(points, { raw: { width: pose.largeur, height: pose.hauteur, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}
