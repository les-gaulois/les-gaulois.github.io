import { useCallback, useEffect, useState } from "preact/hooks";
import { mainDeGaulois } from "../../../lib/compte/api";
import type { EtatDeLaMain } from "../../../lib/village/contrat-main";

/** L'adresse de la partie du jeu dans « Mon Gaulois » : `/village#main`. Ce fichier reste léger : le menu le lit pour tous. */
export const ANCRE_MAIN = "main";

/**
 * Qui voit « La main de Gaulois » dans le menu du jeu (28 novembre 2026) : le serveur seul le dit. Tant que l'interrupteur
 * `internal.main_ouverte` est fermé, `get_main_gaulois` refuse `main_fermee` à tout autre compte que le pilote ; tant que la
 * migration n'est pas collée, la fonction n'existe pas. Dans les deux cas, rien ne paraît : ni onglet, ni bouton grisé.
 */
export interface AccesALaMain {
  /** `undefined` : en lecture ; `null` : pas de jeu pour ce compte. */
  etat: EtatDeLaMain | null | undefined;
  /** Relit tout l'écran (après une partie, un paquet enregistré) ; rend le nouvel état, ou null si le serveur ne répond plus. */
  relire: () => Promise<EtatDeLaMain | null>;
}

/** L'état du jeu, lu une fois que le Gaulois du membre existe. */
export function useMainDuServeur(actif: boolean): AccesALaMain {
  const [etat, setEtat] = useState<EtatDeLaMain | null | undefined>(undefined);
  const relire = useCallback(
    () =>
      mainDeGaulois.etat().then(
        (e) => {
          const bon = e && typeof e === "object" && e.ok === true ? e : null;
          setEtat((x) => bon ?? (x === undefined ? null : x));
          return bon;
        },
        () => {
          // Une panne après une première lecture ne cache pas le jeu en pleine partie : l'état d'avant reste.
          setEtat((x) => (x === undefined ? null : x));
          return null;
        },
      ),
    [],
  );
  useEffect(() => {
    if (actif) void relire();
  }, [actif, relire]);
  return { etat, relire };
}
