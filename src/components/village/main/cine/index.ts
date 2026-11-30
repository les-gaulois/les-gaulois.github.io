/* Joue un plan de la cinématique « Encre et éclats » par-dessus le duel, sur tout l'écran. On la passe d'un clic, d'une
   touche (Échap, Entrée, Espace) ou du bouton « Passer » ; la pause de l'en-tête la passe aussi (`passer` de la partie).
   Elle ne se joue pas sous « réduire les animations » ni pendant la pause. Le son suit le réglage du jeu (`sonVoulu`).
   Une erreur (toile refusée par le navigateur, son) ne laisse jamais la couche à l'écran : elle s'arrête et le duel suit. */
import { h, render } from "preact";
import { sansMouvement } from "../../casino/commun";
import { sonVoulu } from "../../../../lib/jeu/sons";
import { Px } from "../../../jeu/Pixels";
import { DUREES_DES_PLANS, type PlanDeCinematique } from "../../../../lib/village/cinematique-du-duel";
import { Rendu, W, H, FW, FH, toile } from "./moteur";
import { dessinerPlan, sonsDuPlan, type DonneesDuFilm } from "./encre";
import { poserLesCartes, type CartesDuFilm } from "./cartes";
import { Sono } from "./sons";

export type { DonneesDuFilm } from "./encre";
export { gauloisDuFilm } from "./moteur";

export interface Lecture {
  /** Se résout quand le plan est fini ou passé. */
  fin: Promise<void>;
  arreter: () => void;
}
/** Le fondu de sortie, en millisecondes, après la fin ou « Passer ». */
export const FONDU_DE_SORTIE = 180;
const RIEN: Lecture = { fin: Promise.resolve(), arreter: () => undefined };
const sono = new Sono();

/** Ce que dit le plan à un lecteur d'écran ; quand on regarde un match (`nomToi`), le camp de gauche par son nom. */
const leGauloisDe = (nom: string): string => `le Gaulois de ${nom.toLowerCase()}`;
export const DIT: Readonly<Record<PlanDeCinematique, (d: DonneesDuFilm) => string>> = {
  ouverture: (d) => `Face-à-face : ${d.nomToi ? d.nomToi.toLowerCase() : "ton Gaulois"} contre ${d.nomLui.toLowerCase()}`,
  combinaison: (d) => `${d.nomToi ? `La combinaison de ${d.nomToi.toLowerCase()}` : "Ta combinaison"} : ${d.combinaison.toLowerCase()}, ${d.fois.toLowerCase()}`,
  coup: (d) => {
    const qui = d.attaquant === 1 ? (d.sujetLui ?? leGauloisDe(d.nomLui)) : d.nomToi ? leGauloisDe(d.nomToi) : "ton Gaulois";
    return `${qui.charAt(0).toUpperCase()}${qui.slice(1)} charge et frappe`;
  },
  victoire: (d) => (d.nomToi ? `Victoire du Gaulois de ${d.nomToi.toLowerCase()}` : "Victoire de ton Gaulois"),
};

export function jouerCinematique(plan: PlanDeCinematique, d: DonneesDuFilm): Lecture {
  if (typeof document === "undefined" || sansMouvement()) return RIEN;
  // La toile d'abord : si le navigateur la refuse, rien n'est encore posé dans la page.
  let ecran: HTMLCanvasElement, r: Rendu;
  try {
    ecran = toile(W, H);
    r = new Rendu(ecran, toile(FW, FH));
  } catch {
    return RIEN;
  }
  const duree = DUREES_DES_PLANS[plan], dit = DIT[plan](d);
  const voile = document.createElement("div");
  voile.className = "mg-cine";
  voile.setAttribute("role", "dialog");
  voile.setAttribute("aria-modal", "true");
  voile.setAttribute("aria-label", dit);
  ecran.className = "mg-cine-ecran";
  ecran.setAttribute("aria-hidden", "true");
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = "jeu-btn jeu-n9 mg-cine-passer";
  const avant = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  // Les vraies cartes de ta combinaison, avec leur holo, par-dessus la toile (`cartes.tsx`) ; la toile ne les peint plus.
  let cartes: CartesDuFilm | null = null, film = d;
  let image = 0, fini = false, finir: () => void = () => undefined;
  const fin = new Promise<void>((ok) => (finir = ok));
  const touche = (e: KeyboardEvent): void => {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); arreter(); }
    // Le focus reste dans la couche : son seul bouton.
    else if (e.key === "Tab") { e.preventDefault(); bouton.focus({ preventScroll: true }); }
  };
  const arreter = (): void => {
    if (fini) return;
    fini = true;
    cancelAnimationFrame(image);
    sono.couper();
    window.removeEventListener("keydown", touche, true);
    voile.classList.add("mg-cine-sort");
    window.setTimeout(() => {
      try { render(null, bouton); } catch { /* déjà vide */ }
      cartes?.retirer();
      voile.remove();
      // La mémoire de la toile rendue tout de suite (Safari en garde peu).
      ecran.width = 0; ecran.height = 0;
      if (avant?.isConnected) avant.focus({ preventScroll: true });
      finir();
    }, FONDU_DE_SORTIE);
  };
  voile.addEventListener("click", arreter);
  window.addEventListener("keydown", touche, true);

  try {
    render(h(Px, { t: "Passer", couleur: "encre", relief: "plat", dit: "Passer la cinématique" }), bouton);
    voile.append(ecran);
    if (plan === "combinaison" && d.cartes.length > 0) {
      cartes = poserLesCartes(voile, d.cartes);
      film = { ...d, cartesEnPage: true };
    }
    voile.append(bouton);
    document.body.appendChild(voile);
    bouton.focus({ preventScroll: true });
    dessinerPlan(r, plan, 0, film);
    cartes?.poser(0);
  } catch {
    arreter();
    return { fin, arreter };
  }
  const debut = performance.now();
  try {
    if (sonVoulu()) {
      const t0 = sono.ouvrir();
      if (t0 !== null) for (const [ms, f] of sonsDuPlan(plan, d.cartes.length)) f(sono, t0 + ms / 1000);
    }
  } catch {
    // Sans son, la cinématique se joue quand même.
    sono.couper();
  }
  const boucle = (): void => {
    if (fini) return;
    const t = performance.now() - debut;
    if (t >= duree || sansMouvement()) return arreter();
    try {
      dessinerPlan(r, plan, t, film);
      cartes?.poser(t);
    } catch {
      return arreter();
    }
    image = requestAnimationFrame(boucle);
  };
  image = requestAnimationFrame(boucle);
  return { fin, arreter };
}
