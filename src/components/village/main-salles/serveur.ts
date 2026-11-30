/**
 * Le lien de l'écran des salles de « La main de Gaulois » avec le serveur, comme celui des salles du duel
 * (`../duel-salles/serveur.ts`) : l'état relu chaque seconde dans une salle ou un match (sans abonnement en temps réel),
 * moins souvent dans le hall ; les gestes envoyés ; l'écart entre l'horloge de l'appareil et celle du serveur. Le serveur
 * décide de tout ; ici, seulement le rythme des appels et la lecture de ce qu'il rend (`ecran-main-salles.ts`).
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { ServerError, sallesDeLaMain } from "../../../lib/compte/api";
import type { NumeroDePaquet } from "../../../lib/village/contrat-main";
import type { EtatDesSallesDeLaMain } from "../../../lib/village/contrat-main-salles";
import { lireLesSallesDeLaMain } from "../../../lib/village/ecran-main-salles";
import { ecartDHorloge } from "../../../lib/village/ecran-salles";
import { messageOf } from "../../compte/common";

const RYTHME_DU_MATCH = 1000;
const RYTHME_DU_HALL = 4000;

export interface LienDesSallesDeLaMain {
  etat: EtatDesSallesDeLaMain | null;
  /** Le serveur a refusé le dernier geste, ou ne répond pas : son message ; null sinon. */
  erreur: string | null;
  /** La dernière lecture n'a pas abouti : l'écran le dit et réessaie. */
  panne: boolean;
  /** L'écart d'horloge, en millisecondes, à ajouter à `Date.now()`. */
  ecart: number;
  /** Un geste part : les boutons attendent. */
  envoi: boolean;
  entrer: (mise: number, numero: 0 | NumeroDePaquet) => Promise<boolean>;
  defausser: (match: number, manche: number, places: readonly number[]) => Promise<boolean>;
  poser: (match: number, manche: number, places: readonly number[]) => Promise<boolean>;
  /**
   * Le deck en salle (30 novembre 2026) : préparer ou retirer son chef pour la pose de la manche (la relance pioche tout de
   * suite), et une fois par match la carte `place` de la main contre la carte `k` de la réserve.
   */
  jouerChef: (match: number, manche: number) => Promise<boolean>;
  echangerReserve: (match: number, manche: number, place: number, k: number) => Promise<boolean>;
  /** Quitte la salle ; avec `match`, quitte aussi ce match (il est perdu). */
  quitter: (match?: number | null) => Promise<boolean>;
  effacerErreur: () => void;
}

/** L'état des salles, tenu à jour. Une seule relecture à la fois ; jamais un état plus vieux que le dernier montré. */
export function useLienDesSallesDeLaMain(): LienDesSallesDeLaMain {
  const [etat, setEtat] = useState<EtatDesSallesDeLaMain | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const ecart = useRef(0);
  const numero = useRef(0);
  const montre = useRef(0);
  const enVol = useRef(false);
  const vivant = useRef(true);
  const dernier = useRef<EtatDesSallesDeLaMain | null>(null);

  const appliquer = (brut: unknown, n: number, recuLe: number): EtatDesSallesDeLaMain | null => {
    const e = lireLesSallesDeLaMain(brut);
    if (!e) return null;
    if (vivant.current && n > montre.current) {
      montre.current = n;
      ecart.current = ecartDHorloge(e.maintenant, recuLe);
      dernier.current = e;
      setEtat(e);
    }
    return e;
  };

  const lire = async (): Promise<void> => {
    if (enVol.current) return;
    enVol.current = true;
    const n = ++numero.current;
    try {
      setPanne(appliquer(await sallesDeLaMain.etat(), n, Date.now()) === null);
    } catch (e) {
      if (e instanceof ServerError && e.code === "rate_limited") return;
      if (e instanceof ServerError && e.code !== "network") setErreur(messageOf(e));
      setPanne(true);
    } finally {
      enVol.current = false;
    }
  };

  useEffect(() => {
    vivant.current = true;
    let minuterie = 0;
    const suivant = (): void => {
      if (!vivant.current) return;
      const e = dernier.current;
      minuterie = window.setTimeout(() => {
        if (vivant.current) void lire().finally(suivant);
      }, e && (e.match || e.attente) ? RYTHME_DU_MATCH : RYTHME_DU_HALL);
    };
    void lire().finally(suivant);
    return () => {
      vivant.current = false;
      window.clearTimeout(minuterie);
    };
  }, []);

  const geste = async (f: () => Promise<unknown>): Promise<boolean> => {
    setEnvoi(true);
    const n = ++numero.current;
    try {
      const e = appliquer(await f(), n, Date.now());
      setErreur(null);
      return e !== null;
    } catch (err) {
      setErreur(messageOf(err));
      return false;
    } finally {
      setEnvoi(false);
    }
  };

  return {
    etat,
    erreur,
    panne,
    ecart: ecart.current,
    envoi,
    entrer: (mise, numero) => geste(() => sallesDeLaMain.entrer(mise, numero)),
    defausser: (match, manche, places) => geste(() => sallesDeLaMain.defausser(match, manche, places)),
    poser: (match, manche, places) => geste(() => sallesDeLaMain.poser(match, manche, places)),
    jouerChef: (match, manche) => geste(() => sallesDeLaMain.jouerChef(match, manche)),
    echangerReserve: (match, manche, place, k) => geste(() => sallesDeLaMain.echangerReserve(match, manche, place, k)),
    quitter: (match = null) => geste(() => sallesDeLaMain.quitter(match)),
    effacerErreur: () => setErreur(null),
  };
}
