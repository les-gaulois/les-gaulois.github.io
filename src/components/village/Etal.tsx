import type { ComponentChildren } from "preact";
import { NOMS_ENTIERS, NOMS_SUR_L_ETAL, POCHETTES_DE_L_ETAL, motsDesGagnees, type PochetteDeLEtal } from "../../lib/village/etal";
import { stateres } from "../../lib/village/ecran-boutique";
import { Prix } from "./BoutiquePixels";
import { DefileDeCartes, type CarteDuDefile } from "./DefileDeCartes";

/**
 * Les boosters qui défilent de gauche à droite (29 novembre 2026, demande du pilote : « je veux que du défilement de gauche
 * à droite pour tout », puis « je veux pas de cartes pour les boosters mais une belle animation du booster qui défile »), à
 * la place de l'étal du 17 novembre 2026 : le paquet seul, sans carte autour. Celui du milieu flotte doucement et un reflet
 * le traverse de temps en temps (17-jeu-boosters.css) ; il est le booster choisi, et l'onglet ne montre dessous que sa
 * carte, comme avant. Le nom, le prix et les boosters offerts se lisent dans sa carte et pour les lecteurs d'écran.
 */
export function DefileDesBoosters({
  choisie,
  dessins,
  prix,
  gagnees,
  onChoisir,
}: {
  choisie: PochetteDeLEtal;
  dessins: Readonly<Record<PochetteDeLEtal, ComponentChildren>>;
  /** Le prix de chaque booster ; `null` tant qu'il n'est pas lu : il ne s'écrit pas. */
  prix: Readonly<Record<PochetteDeLEtal, number | null>>;
  gagnees: Readonly<Partial<Record<PochetteDeLEtal, number>>>;
  onChoisir: (pochette: PochetteDeLEtal) => void;
}) {
  const cartes = POCHETTES_DE_L_ETAL.map(
    (id): CarteDuDefile => ({
      id,
      nom: NOMS_ENTIERS[id],
      rarete: null,
      prix: prix[id],
      mot: null,
      marque: null,
      // Un booster n'a pas de rareté : sans ses propres mots, la carte se dirait « gratuite ».
      dit: [NOMS_ENTIERS[id], prix[id] !== null ? stateres(prix[id]) : null, motsDesGagnees(gagnees[id])].filter((m): m is string => m !== null).join(", "),
    }),
  );
  const choisir = (id: string): void => {
    const booster = POCHETTES_DE_L_ETAL.find((b) => b === id);
    if (booster) onChoisir(booster);
  };
  return (
    <div class="dc-vitrine bst-defile" data-testid="boosters-defile">
      <DefileDeCartes
        cartes={cartes}
        choisie={choisie}
        onChoisir={choisir}
        onActiver={choisir}
        forme="objet"
        label="Choisir un booster"
        testid="boosters-bande"
        carte={(c) => {
          const id = POCHETTES_DE_L_ETAL.find((b) => b === c.id);
          if (!id) return null;
          const gagnee = motsDesGagnees(gagnees[id]);
          return (
            <span class="bst-defile-place">
              {dessins[id]}
              <span class="bst-defile-nom" aria-hidden="true">
                {NOMS_SUR_L_ETAL[id]}
                {c.prix !== null && <Prix montant={c.prix} class="bst-defile-prix" />}
              </span>
              {gagnee && (
                <span class="bst-defile-offert" aria-hidden="true">
                  {gagnee}
                </span>
              )}
            </span>
          );
        }}
      />
    </div>
  );
}
