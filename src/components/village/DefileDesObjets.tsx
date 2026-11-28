import type { ComponentChildren } from "preact";
import type { Objet, Vignette } from "../../lib/gaulois";
import { motsDeLaPlaque } from "../../lib/village/ecran-forge";
import { PetitePlaque } from "./BoutiquePixels";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { DefileDeCartes, piedDuDefile, type CarteDuDefile } from "./DefileDeCartes";
import { useEffetsDeLaChose } from "./effets-des-cartes";

/**
 * Les objets de la garde-robe en grandes cartes qui défilent de gauche à droite (28 novembre 2026, demande du pilote : « tu
 * peux mettre dans les vestiaires et la boutique dans le même style animation de défilement de gauche à droite comme
 * bannière, carte et cadres de la boutique »). Le défilé des bannières, des finitions et des cadres (`DefileDeCartes.tsx`),
 * avec la carte des cosmétiques de chaque objet (`CarteDeCosmetique.tsx`, modèle unique) : son dessin sur son fond, son
 * rôle et sa force au duel, et dans les coins de l'image « Nouveau », « en vente », « essai » et la plaque de la forge. Ses
 * effets du duel et le texte de sa plaque s'écrivent sous la bande, pour la carte du milieu (`FicheDuMilieu`) : une carte
 * de la bande n'a pas de bouton à elle.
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
}

export function DefileDesObjets({
  objets,
  choisie,
  onChoisir,
  onGeste,
  onActiver,
  label,
  testid,
  children,
}: {
  objets: readonly ObjetDuDefile[];
  choisie: string | null;
  onChoisir: (id: string) => void;
  onGeste?: (id: string) => void;
  onActiver?: (id: string) => void;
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
    return <CarteDeCosmetique nom={c.nom} rarete={c.rarete} cle={o.fond} dessin={o.vignette} pied={piedDuDefile(c)} marques={marques} sansBoite />;
  };
  const milieu = (choisie !== null ? parId.get(choisie) : undefined) ?? objets[0];
  return (
    <div class="dc-vitrine dc-objets">
      <DefileDeCartes cartes={cartes} choisie={choisie} onChoisir={onChoisir} onGeste={onGeste} onActiver={onActiver} forme="objet" label={label} carte={carte} testid={testid}>
        {milieu && <FicheDuMilieu o={milieu} />}
        {children}
      </DefileDeCartes>
    </div>
  );
}

/**
 * Sous la bande, ce que la carte du milieu ne peut pas écrire en entier : ses effets au duel (quand le duel se voit) et le
 * texte de sa plaque de la forge. Rien quand elle n'a ni l'un ni l'autre.
 */
function FicheDuMilieu({ o }: { o: ObjetDuDefile }) {
  const effets = useEffetsDeLaChose(o.fond);
  const lignes = effets?.lignes ?? [];
  const duel = effets?.duel ?? null;
  if (lignes.length === 0 && !duel && !o.plaque) return null;
  return (
    <div class="dc-fiche dc-objet-fiche" data-testid="defile-objet-fiche">
      {(lignes.length > 0 || duel) && (
        <ul class="dc-effets" aria-label={`Au duel, « ${o.objet.nom} »`}>
          {lignes.map((l, i) => (
            <li key={i} class="dc-effet" data-ton={l.ton ?? undefined}>
              {l.icone ? <i class="dc-effet-icone" style={{ backgroundImage: l.icone }} aria-hidden="true" /> : <i class="dc-effet-sans" aria-hidden="true" />}
              <span>
                {l.gras && <b>{l.gras}</b>} {l.texte}
              </span>
            </li>
          ))}
          {duel && (
            <li class="dc-effet dc-effet-repos">
              <i class="dc-effet-sans" aria-hidden="true" />
              <span>
                Repos : {duel.repos} manche{duel.repos > 1 ? "s" : ""} après avoir servi.
              </span>
            </li>
          )}
        </ul>
      )}
      {o.plaque && <p class="dc-plaque">{motsDeLaPlaque(o.plaque)}</p>}
    </div>
  );
}
