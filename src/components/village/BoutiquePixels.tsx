import { useEffect, useRef } from "preact/hooks";
import { casesDuStatere, type TailleStatere } from "../../../supabase/functions/code-discord/statere";
import { RARETES_DES_OBJETS as RARETES, type RareteDObjet as Rarete } from "../../lib/gaulois";
import { nombre } from "../../lib/village/ecran-boutique";
import { peindre } from "../../lib/village/peindre";
import { PLAQUE } from "../../lib/village/plaque";
import { IconeDeRarete } from "./IconeDeRarete";

export { peindre };

/**
 * Un dessin en pixels, décoratif : chaque case vaut `echelle` pixels, un nombre entier, pour des bords nets. Ce qu'il
 * montre est toujours écrit à côté.
 */
export function Pixels({ largeur, hauteur, cases, echelle, class: classe = "" }: { largeur: number; hauteur: number; cases: readonly (string | null)[]; echelle: number; class?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => peindre(toile.current, largeur, hauteur, cases), [largeur, hauteur, cases]);
  return <canvas ref={toile} width={largeur} height={hauteur} class={`pixels ${classe}`} style={{ width: `${largeur * echelle}px`, height: `${hauteur * echelle}px` }} aria-hidden="true" />;
}

const PIECES = new Map<TailleStatere, (string | null)[]>();
const piece = (taille: TailleStatere): (string | null)[] => {
  let cases = PIECES.get(taille);
  if (!cases) PIECES.set(taille, (cases = casesDuStatere(taille)));
  return cases;
};

/** Le statère, la pièce du village : décorative, le mot « statères » est toujours écrit ou dit à côté. */
export function Piece({ taille = 16, echelle = 1 }: { taille?: TailleStatere; echelle?: number }) {
  return <Pixels largeur={taille} hauteur={taille} cases={piece(taille)} echelle={echelle} class="piece" />;
}

/** Un prix : la pièce et le nombre. Les lecteurs d'écran entendent « 2 500 statères ». */
export function Prix({ montant, class: classe = "" }: { montant: number; class?: string }) {
  return (
    <span class={`prix ${classe}`}>
      <Piece />
      <span class="tnum">{nombre(montant)}</span>
      <span class="sr-only"> statères</span>
    </span>
  );
}

/**
 * La rareté, écrite, avec son icône (21 novembre 2026, à la place des losanges qui la comptaient, de un à cinq, six pour le
 * divin) : la couleur n'est jamais le seul repère, l'icône monte en prestige d'une rareté à l'autre.
 */
export function MarqueDeRarete({ rarete }: { rarete: Rarete }) {
  return (
    <span class="case-rarete">
      <span class="case-rang" aria-hidden="true">
        <IconeDeRarete rarete={rarete} />
      </span>
      {RARETES[rarete].nom}
    </span>
  );
}

/**
 * La petite plaque dorée d'un objet gravé à la forge, décorative : son texte est écrit à côté ou dans le nom de la case.
 * Ici, et non dans Forge.tsx, pour que les cases du vestiaire la dessinent sans charger la forge.
 */
export function PetitePlaque({ echelle = 3 }: { echelle?: number }) {
  return <Pixels largeur={PLAQUE.largeur} hauteur={PLAQUE.hauteur} cases={PLAQUE.cases} echelle={echelle} class="plaque-coin" />;
}
