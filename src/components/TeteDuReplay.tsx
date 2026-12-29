/** Le Gaulois d'un membre, tel que la page le passe (`PortraitDeGaulois`, src/lib/gaulois-site.ts), l'adresse déjà complète. */
export interface PortraitDuJournal {
  image: string;
  largeur: number;
  hauteur: number;
  buste: number;
  /** La rareté la plus haute de ce qu'il porte, comme le cadre de sa carte de la vitrine (`rareteDuCadre`) ; `null` sans elle. */
  rarete: string | null;
  /** L'image de la bannière qu'il a choisie pour son Gaulois (`/bannieres/<id>.png`), pour ses nombres du bilan ; absente sans elle. */
  banniere?: string | null;
}

/** Le côté de la case (`.dons-case`), en pixels, cadre déduit, et ce qu'elle montre sous le visage. */
const COTE = 34;
const SOUS_LE_VISAGE = 6;

/**
 * La tête d'un Gaulois dans une case carrée, pour le fil « Entre Gaulois » et le bilan (demande du pilote, 17 novembre 2026 :
 * « un carré du gaulois à côté de la ligne ») : peinte case pour case, sur le fond et dans le cadre de sa rareté. Qui n'a pas
 * créé le sien : la tenue de départ, en gris, comme sur « Les plus utiles ».
 */
export default function TeteDuReplay({ portrait, ombre }: { portrait: PortraitDuJournal | undefined; ombre: { image: string; largeur: number; hauteur: number } }) {
  const g = portrait ?? ombre;
  return (
    <span class="dons-case" data-rarete={portrait?.rarete ?? undefined} aria-hidden="true">
      <img
        class={portrait ? undefined : "ps-sans"}
        src={g.image}
        width={g.largeur}
        height={g.hauteur}
        style={{ top: `${portrait ? -Math.max(0, portrait.buste - SOUS_LE_VISAGE - COTE) : 0}px` }}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
