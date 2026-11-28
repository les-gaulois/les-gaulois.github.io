import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { casesDuGaulois, GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, type Tenue } from "../../../lib/gaulois";
import { petitGaulois } from "../../../lib/jeu/clan-dessins";
import type { CouleurDEcriture } from "../../../lib/jeu/dans-la-page";
import { enCapitales, largeurDuTexte, signesInconnus } from "../../../lib/jeu/ecriture";
import { lireVitrine } from "../../../lib/village/vitrine";
import { Px } from "../../jeu/Pixels";
import { peindre } from "../BoutiquePixels";
import { ImageEnCases } from "../ImageEnCases";

/**
 * Les Gaulois des membres, pour les parties du clan (28 novembre 2026) : celui qui appelle, ceux qui ont misé, l'auteur
 * d'une idée paraissent par leur Gaulois en pixels, retrouvé dans la vitrine (`get_village`, lue une seule fois par page)
 * par leur nom. Un nom qu'elle ne connaît pas montre une silhouette, jamais le Gaulois d'un autre.
 */
let lecture: Promise<ReadonlyMap<string, Tenue>> | null = null;
const cle = (nom: string): string => nom.trim().toLocaleLowerCase("fr");

function lireLesGaulois(): Promise<ReadonlyMap<string, Tenue>> {
  lecture ??= call<unknown>("get_village").then(
    (reponse) => new Map((lireVitrine(reponse) ?? []).map((g) => [cle(g.nom), g.tenue] as const)),
    () => {
      lecture = null;
      return new Map<string, Tenue>();
    },
  );
  return lecture;
}

export type GauloisDuClan = ReadonlyMap<string, Tenue> | null;

/** La tenue de chaque Gaulois du clan, par nom ; `null` tant que la vitrine n'est pas lue. */
export function useGauloisDuClan(actif = true): GauloisDuClan {
  const [gaulois, setGaulois] = useState<GauloisDuClan>(null);
  useEffect(() => {
    if (actif) void lireLesGaulois().then(setGaulois);
  }, [actif]);
  return gaulois;
}

export const tenueDe = (gaulois: GauloisDuClan, nom: string): Tenue | null => gaulois?.get(cle(nom)) ?? null;

/**
 * Le buste d'un Gaulois (le haut de son dessin, coupé sous les épaules), agrandi d'un nombre entier, sans lissage.
 * Décoratif : son nom est toujours écrit à côté. Sans tenue connue, une silhouette.
 */
export function Buste({ tenue, echelle = 2, entier = false, classe = "" }: { tenue: Tenue | null; echelle?: number; entier?: boolean; classe?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const cases = useMemo(() => casesDuGaulois(tenue ?? TENUE_DE_DEPART), [tenue]);
  useEffect(() => peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, cases), [cases]);
  return (
    <span class={`clan-buste ${entier ? "clan-buste-entier" : ""} ${tenue ? "" : "clan-buste-inconnu"} ${classe}`} style={`--e:${echelle}`} aria-hidden="true">
      <canvas ref={toile} width={GAULOIS_LARGEUR} height={GAULOIS_HAUTEUR} />
    </span>
  );
}

/** Un nom de membre : en pixels s'il s'y écrit et tient dans `auPlus` cases, sinon en lettres du site. */
export function Nom({ nom, couleur = "texte", auPlus = 110, classe = "" }: { nom: string; couleur?: CouleurDEcriture; auPlus?: number; classe?: string }) {
  const capitales = enCapitales(nom);
  if (signesInconnus(capitales).length === 0 && largeurDuTexte(capitales) <= auPlus) return <Px t={nom} couleur={couleur} dit={nom} classe={classe} />;
  return <span class={`clan-nom-texte ${classe}`}>{nom}</span>;
}

/** Une pile de petites têtes : autant que de Gaulois annoncés, cinq au plus, puis « +n ». Décorative : le nombre est dit. */
export function Pile({ n, auPlus = 5, echelle = 2 }: { n: number; auPlus?: number; echelle?: number }) {
  if (n < 1) return null;
  const montrees = Math.min(n, auPlus);
  return (
    <span class="clan-pile" style={`--pe:${echelle}`} aria-hidden="true">
      {Array.from({ length: montrees }, (_, i) => (
        <ImageEnCases key={i} cle={`clan-tete-${i}`} dessin={() => petitGaulois(i)} echelle={echelle} classe="clan-pile-tete" />
      ))}
      {n > montrees && <Px t={`+${n - montrees}`} couleur="creme" relief="cerne" muet classe="clan-pile-plus" />}
    </span>
  );
}
