/**
 * Ce que montrent les grandes scènes de l'accueil (maquette validée par le pilote le 29 décembre 2026), choisi à la
 * construction parmi ce que le site publie déjà : rien d'inventé, rien de ce qu'un joueur anonyme ne montre pas.
 */
import { familierAPoser } from "../../supabase/functions/code-discord/familiers/familier";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index";
import { gauloisEnVedette, type GauloisDeLAccueil } from "./accueil-jeu";
import { fmtInt } from "./format";
import type { Tenue } from "./gaulois";
import type { AccountLevel } from "./schemas";

/** Le familier d'un Gaulois, en cases. Une palette et une lettre par case (« . » : rien) : dix fois plus court dans la page. */
export interface FamilierDeLArene {
  w: number;
  h: number;
  /** De combien de cases il flotte au-dessus du sol. */
  y: number;
  palette: string[];
  cases: string;
}
export interface GauloisDeLArene {
  nom: string;
  sous: string;
  tenue: Tenue;
  fam: FamilierDeLArene | null;
  /** L'identifiant du familier, pour les vraies cartes. */
  familier: string | null;
}

/** La dernière rangée du dessin d'un Gaulois : ses pieds. Un familier qui s'arrête plus haut vole. */
const SOL = 63;

/** La lettre d'une couleur de la palette : à partir de « 0 », plus loin que le point. */
const lettre = (i: number): string => String.fromCharCode(48 + i);

export function familierDeLArene(id: string | null | undefined): FamilierDeLArene | null {
  const familier = id ? familierDe(id) : null;
  const pose = familier ? familierAPoser(familier) : null;
  if (!pose) return null;
  const palette = [...new Set(pose.cases.filter((c) => c !== null))];
  return { w: pose.largeur, h: pose.hauteur, y: SOL - (pose.haut + pose.hauteur - 1), palette, cases: pose.cases.map((c) => (c === null ? "." : lettre(palette.indexOf(c)))).join("") };
}

/**
 * Les Gaulois du haut de l'accueil : les plus hautes raretés portées, puis le plus de victoires (`gauloisEnVedette`). Sous le
 * pseudo, ses victoires sous le tag du clan ; sans ce nombre, rien n'est écrit.
 */
export function gauloisDeLArene<G extends GauloisDeLAccueil & { id: string; pseudo: string }>(gaulois: readonly G[], tenueDe: (id: string) => Tenue | null, familierDuJoueur: (id: string) => string | null, combien = 6): GauloisDeLArene[] {
  return gauloisEnVedette(gaulois, combien).flatMap((g) => {
    const tenue = tenueDe(g.id);
    if (!tenue) return [];
    const n = g.victoires;
    return [{ nom: g.pseudo, sous: n === null ? "" : `${fmtInt(n)} ${n > 1 ? "victoires" : "victoire"} avec le clan`, tenue, fam: familierDeLArene(familierDuJoueur(g.id)), familier: familierDuJoueur(g.id) }];
  });
}

/** Le Gaulois de la commande `/gaulois` : un vrai membre, son niveau OpenFront et ses victoires d'affilée quand le site les connaît. */
export interface GauloisDeLaCommande {
  nom: string;
  tenue: Tenue;
  familier: string | null;
  compte: AccountLevel | null;
  serie: number;
}
