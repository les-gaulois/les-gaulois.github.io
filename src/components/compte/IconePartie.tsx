import { ICONE_COTE, traceIcone, type IconePartieNom } from "../../lib/icones-parties";

/**
 * La petite icône d'une partie, dans le menu des parties du QG et de la Direction : un objet gaulois dessiné en pixels
 * (`src/lib/icones-parties.ts`). Elle prend la couleur du texte qui la porte ; dans les menus et le guide,
 * celle de sa pastille (`.pastille-icone`, src/lib/teintes.ts ; « Les icônes des parties », docs/DESIGN.md). Les cases en demi-teinte sont à moitié transparentes.
 * Décorative : le nom de la partie est écrit à côté, et les lecteurs d'écran ne la lisent pas.
 * `classe` : une autre taille ou une autre couleur que celle du menu (dans le guide du clan, jusqu'à son retrait le 29 décembre 2026, elle prenait la couleur
 * de sa pastille), à la place de `.icone-partie`.
 */
export default function IconePartie({ nom, classe = "icone-partie" }: { nom: IconePartieNom; classe?: string }) {
  const { plein, demi } = traceIcone(nom);
  return (
    <svg class={classe} viewBox={`0 0 ${ICONE_COTE} ${ICONE_COTE}`} fill="currentColor" aria-hidden="true" focusable="false">
      <path d={plein} />
      {demi && <path d={demi} opacity="0.5" />}
    </svg>
  );
}
