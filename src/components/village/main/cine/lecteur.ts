/* Le lecteur des cinématiques « Encre et éclats » pour un écran du duel entre membres (30 novembre 2026) : les salles en
   direct et « Regarder le match ». Un plan à la fois, arrêté quand l'écran se ferme. Avec une heure limite (les salles :
   le moment où les 30 secondes de pose commencent), un plan ne se joue que s'il tient entier avant elle
   (`tientAvantLaPose`), et il est de toute façon coupé juste avant : la cinématique ne mange jamais le temps de poser.
   Elle se passe d'un clic ou d'une touche, et ne se joue ni sous « réduire les animations » ni pendant la pause. */
import { useEffect, useRef } from "preact/hooks";
import { sansMouvement } from "../../casino/commun";
import { tientAvantLaPose, type PlanDeCinematique } from "../../../../lib/village/cinematique-du-duel";
import { FONDU_DE_SORTIE, jouerCinematique, type DonneesDuFilm, type Lecture } from "./index";

export interface LecteurDeCinematique {
  /**
   * Joue un plan et se résout quand il est fini, passé ou sauté. `avant` : l'heure de l'appareil (`Date.now()`) où il doit
   * être fini, fondu compris. `donnees` se calcule seulement si le plan se joue ; une erreur ne bloque rien.
   */
  jouer: (plan: PlanDeCinematique, donnees: () => DonneesDuFilm, avant?: number) => Promise<void>;
  /** Arrête le plan en cours, s'il y en a un. */
  arreter: () => void;
}

export function useCinematique(): LecteurDeCinematique {
  const cine = useRef<Lecture | null>(null);
  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
      cine.current?.arreter();
      cine.current = null;
    };
  }, []);
  const lecteur = useRef<LecteurDeCinematique | null>(null);
  lecteur.current ??= {
    jouer: async (plan, donnees, avant) => {
      if (!vivant.current || sansMouvement()) return;
      if (avant !== undefined && !tientAvantLaPose(plan, avant - Date.now())) return;
      cine.current?.arreter();
      let garde = 0;
      try {
        const l = jouerCinematique(plan, donnees());
        cine.current = l;
        // Le filet : coupée avant l'heure, même si l'onglet a ralenti ses images.
        if (avant !== undefined) garde = window.setTimeout(() => l.arreter(), Math.max(0, avant - Date.now() - FONDU_DE_SORTIE));
        await l.fin;
        if (cine.current === l) cine.current = null;
      } catch {
        // Une cinématique ne bloque jamais le match.
      } finally {
        window.clearTimeout(garde);
      }
    },
    arreter: () => {
      cine.current?.arreter();
      cine.current = null;
    },
  };
  return lecteur.current;
}
