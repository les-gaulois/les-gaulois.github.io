import type { DonneesDeLArmee } from "../../lib/armee-accueil";

/** Lance la scène. Faux : ce navigateur n'a pas de quoi la dessiner, l'image reste. */
export function lancerLaCharge(o: { section: HTMLElement; donnees: DonneesDeLArmee; planche: string; fige: () => boolean }): Promise<boolean>;
