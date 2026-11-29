import type { ComponentChildren } from "preact";
import { NOMS_ENTIERS, NOMS_SUR_L_ETAL, POCHETTES_DE_L_ETAL, motsDesGagnees, type PochetteDeLEtal } from "../../lib/village/etal";
import { Prix } from "./BoutiquePixels";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { DefileDeCartes, type CarteDuDefile } from "./DefileDeCartes";

/**
 * Les boosters en cartes qui défilent de gauche à droite (29 novembre 2026, demande du pilote : « je veux que du défilement
 * de gauche à droite pour tout », « pareil pour les boosters »), à la place de l'étal du 17 novembre 2026. Le booster amené
 * au milieu est celui qui est choisi : l'onglet ne montre dessous que sa carte, comme avant. Chaque carte dit son nom, son
 * prix quand il est lu, et combien ont été offerts ou gagnés à la loterie.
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
      enPlus: [motsDesGagnees(gagnees[id])].filter((m): m is string => m !== null),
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
            <CarteDeCosmetique
              nom={NOMS_SUR_L_ETAL[id]}
              rarete={null}
              cle={`booster/${id}`}
              dessin={null}
              type="Booster"
              image={dessins[id]}
              sansBoite
              marques={gagnee && <span class="case-nouveau">{gagnee}</span>}
              pied={["Booster", gagnee ?? "", c.prix !== null ? <Prix montant={c.prix} class="dc-prix" /> : ""]}
            />
          );
        }}
      />
    </div>
  );
}
