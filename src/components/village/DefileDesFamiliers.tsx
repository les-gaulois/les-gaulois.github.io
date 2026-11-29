import { useState } from "preact/hooks";
import { familierMontre, familiersPossedes, vignetteDuFamilier } from "../../lib/village/ecran-familiers";
import { cleDuFamilier } from "../../lib/village/fonds-objets";
import { Px } from "../jeu/Pixels";
import { carteDuFamilier, nomDeLaTaille } from "./cartes-des-choses";
import { DefileDesObjets, type ObjetDuDefile } from "./DefileDesObjets";
import { AUCUN, avantLesFamiliers, ficheDe, type ChoixDesFamiliers } from "./Familiers";
import { Problem } from "../compte/common";

/** La carte « Aucun » du défilé des familiers : aucun familier ne porte cet identifiant. */
const SANS_FAMILIER = "aucun";

/**
 * Les familiers du vestiaire du jeu, dans le même défilé de gauche à droite que les objets (29 novembre 2026, demande du
 * pilote : « je veux que le familier ait le même défilement que le reste »). Glisser ne fait que parcourir : le choix part
 * au serveur (`choisir_familier`, compté dans la limite d'actions du compte) seulement par un appui sur la carte du milieu,
 * ou par le bouton dessous. La bande garde la carte où le membre l'a menée, quoi que réponde le serveur.
 */
export function DefileDesFamiliers({ etat, occupe, probleme, annonce, onChoisir, onRelire }: ChoixDesFamiliers) {
  const [milieu, setMilieu] = useState<string | null>(null);
  const avant = avantLesFamiliers(etat, onRelire);
  if (avant !== undefined || etat.kind !== "pret") return <>{avant}</>;
  const possedes = familiersPossedes(etat.mes);
  const montre = familierMontre(etat.mes);
  const montreId = montre?.id ?? SANS_FAMILIER;
  const ids = [SANS_FAMILIER, ...possedes.map((f) => f.id)];
  const choisie = milieu !== null && ids.includes(milieu) ? milieu : montreId;
  const montrer = (id: string): void => {
    if (!occupe && id !== montreId) onChoisir(id === SANS_FAMILIER ? null : id);
  };
  const objets: ObjetDuDefile[] = [
    { id: SANS_FAMILIER, objet: AUCUN, vignette: null, fond: cleDuFamilier(SANS_FAMILIER), prix: null, mot: null, marque: montre === null ? "Porté" : null },
    ...possedes.map((familier): ObjetDuDefile => {
      const carte = carteDuFamilier(familier);
      return {
        id: familier.id,
        objet: ficheDe(familier.nom, familier.rarete),
        vignette: vignetteDuFamilier(familier),
        fond: carte.cle,
        prix: null,
        mot: nomDeLaTaille(familier) || null,
        marque: montre?.id === familier.id ? "Porté" : null,
        carte: { pose: carte.pose, agrandiAuPlus: carte.agrandiAuPlus, type: carte.type },
      };
    }),
  ];
  const nomDuMilieu = choisie === SANS_FAMILIER ? null : (possedes.find((f) => f.id === choisie)?.nom ?? null);
  return (
    <div class="familier-choix familier-choix-ouvert" data-testid="familier-choix" aria-busy={occupe}>
      <DefileDesObjets objets={objets} choisie={choisie} onChoisir={setMilieu} onActiver={montrer} label="Mon familier" testid="familier-defile">
        {choisie !== montreId && (
          <div class="familier-montrer">
            <button type="button" class="jeu-btn jeu-n9" disabled={occupe} onClick={() => montrer(choisie)} data-testid="familier-montrer">
              <Px t={nomDuMilieu ? "Le montrer" : "Aucun familier"} couleur="encre" dit={nomDuMilieu ? `Montrer ${nomDuMilieu} à côté de mon Gaulois` : "Ne montrer aucun familier"} />
            </button>
          </div>
        )}
      </DefileDesObjets>
      <Problem message={probleme} />
      <p class="sr-only" role="status" data-testid="familier-annonce">
        {annonce}
      </p>
    </div>
  );
}
