import type { ComponentChildren } from "preact";
import type { Objet, Vignette } from "../../lib/gaulois";
import { motsDeLaPlaque } from "../../lib/village/ecran-forge";
import { PetitePlaque } from "./BoutiquePixels";
import { CarteDeCosmetique, type ProprietesDeLaCarte } from "./CarteDeCosmetique";
import { DefileDeCartes, piedDuDefile, type CarteDuDefile } from "./DefileDeCartes";

/**
 * Les objets de la garde-robe en grandes cartes qui défilent de gauche à droite (28 novembre 2026, demande du pilote : « tu
 * peux mettre dans les vestiaires et la boutique dans le même style animation de défilement de gauche à droite comme
 * bannière, carte et cadres de la boutique »). Le défilé des bannières, des finitions et des cadres (`DefileDeCartes.tsx`),
 * avec la carte des cosmétiques de chaque objet (`CarteDeCosmetique.tsx`, modèle unique) : son dessin sur son fond, et
 * dans les coins de l'image « Nouveau », « en vente », « essai » et la plaque de la forge. Le texte de sa plaque s'écrit
 * sous la bande, pour la carte du milieu (`FicheDuMilieu`) : une carte de la bande n'a pas de bouton à elle.
 *
 * Rien n'est décidé ici : la page dit ce que fait un geste (`onGeste` : l'objet amené au milieu s'essaie sur le Gaulois),
 * l'appui sur la carte du milieu (`onActiver`), et ce que dit chaque carte (son prix, ou « À vous », « Porté »).
 */

/** Un objet du défilé : ce que sa carte montre et dit. */
export interface ObjetDuDefile {
  id: string;
  objet: Objet;
  vignette: Vignette | null;
  /** La clé de son fond d'objet (`cleDeLObjet` de fonds-objets). */
  fond: string;
  /** Son prix à la boutique ; `null` : la carte dit `mot`. */
  prix: number | null;
  /** Ce qu'il est pour le compte, au pied de la carte : « À vous », « Gratuit », son retour en rayon. */
  mot: string | null;
  /** Au milieu du pied : « Porté », « Essai ». */
  marque: string | null;
  nouveau?: boolean;
  enVente?: boolean;
  essai?: boolean;
  /** Le texte de sa plaque de la forge, s'il est gravé. */
  plaque?: string | null;
  /** Comment poser la chose sur sa carte quand ce n'est pas un objet (un familier : au sol, moins agrandi, sa famille). */
  carte?: Pick<ProprietesDeLaCarte, "pose" | "agrandiAuPlus" | "type">;
}

export function DefileDesObjets({
  objets,
  choisie,
  onChoisir,
  onGeste,
  onActiver,
  activerAuClic,
  label,
  testid,
  children,
}: {
  objets: readonly ObjetDuDefile[];
  choisie: string | null;
  onChoisir: (id: string) => void;
  onGeste?: (id: string) => void;
  onActiver?: (id: string) => void;
  /** Un appui sur une carte de côté l'active aussitôt, sans attendre qu'elle soit au milieu. */
  activerAuClic?: boolean;
  label: string;
  testid: string;
  children?: ComponentChildren;
}) {
  const parId = new Map(objets.map((o) => [o.id, o]));
  const cartes = objets.map(
    (o): CarteDuDefile => ({
      id: o.id,
      nom: o.objet.nom,
      rarete: o.objet.rarete,
      prix: o.prix,
      mot: o.mot,
      marque: o.marque,
      enPlus: [o.nouveau && !o.essai ? "nouveau" : null, o.enVente ? "en vente" : null, o.plaque ? motsDeLaPlaque(o.plaque) : null].filter((m): m is string => m !== null),
    }),
  );
  const carte = (c: CarteDuDefile) => {
    const o = parId.get(c.id);
    if (!o) return null;
    const marques = (
      <>
        {/* Dits par le nom de la carte (`enPlus`), qui passe avant ce qu'elle contient. */}
        {o.nouveau && !o.essai && <span class="case-nouveau">Nouveau</span>}
        {o.enVente && <span class="case-marque">en vente</span>}
        {o.essai && <span class="case-essai">essai</span>}
        {o.plaque && <PetitePlaque />}
      </>
    );
    return <CarteDeCosmetique nom={c.nom} rarete={c.rarete} cle={o.fond} dessin={o.vignette} {...o.carte} pied={piedDuDefile(c)} marques={marques} sansBoite />;
  };
  const milieu = (choisie !== null ? parId.get(choisie) : undefined) ?? objets[0];
  return (
    <div class="dc-vitrine dc-objets">
      <DefileDeCartes cartes={cartes} choisie={choisie} onChoisir={onChoisir} onGeste={onGeste} onActiver={onActiver} activerAuClic={activerAuClic} forme="objet" label={label} carte={carte} testid={testid}>
        {milieu && <FicheDuMilieu o={milieu} />}
        {children}
      </DefileDeCartes>
    </div>
  );
}

/**
 * Sous la bande, ce que la carte du milieu ne peut pas écrire en entier : le texte de sa plaque de la forge. Rien sans
 * plaque. Les effets de l'ancien duel n'y sont plus (28 novembre 2026, demande du pilote).
 */
function FicheDuMilieu({ o }: { o: ObjetDuDefile }) {
  if (!o.plaque) return null;
  return (
    <div class="dc-fiche dc-objet-fiche" data-testid="defile-objet-fiche">
      <p class="dc-plaque">{motsDeLaPlaque(o.plaque)}</p>
    </div>
  );
}
