import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { arrete, chargerLesScenes, type Outils, type Pinceau } from "./HallVivant";

/** Validé le 29 décembre 2026 : une toile de cases entières qui joue tant qu'elle est à l'écran ; en pause, elle garde une image. Rend `true` si les dessins ne se chargent pas. */
export function useToileDeScene(toile: RefObject<HTMLCanvasElement>, casesDeHaut: number, dessiner: (o: Outils, x: Pinceau, W: number, H: number, t: number, e: number) => void): boolean {
  const [panne, setPanne] = useState(false);
  const dernier = useRef(dessiner);
  dernier.current = dessiner;
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    const x = c.getContext("2d")!;
    let outils: Outils | null = null;
    let image = 0;
    let avant = 0;
    let t = 0;
    let vue = false;
    const peindre = (): void => {
      if (!outils || !c.clientHeight) return;
      const e = echelleDeScene(c.clientHeight, casesDeHaut);
      const W = Math.ceil(c.clientWidth / e);
      const H = Math.ceil(c.clientHeight / e);
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      x.imageSmoothingEnabled = false;
      x.globalAlpha = 1;
      dernier.current(outils, x, W, H, t, e);
    };
    const boucle = (ms: number): void => {
      image = vue ? requestAnimationFrame(boucle) : 0;
      if (ms - avant < 40) return;
      if (!arrete()) t += Math.min(0.1, (ms - avant) / 1000);
      avant = ms;
      peindre();
    };
    const oeil = new IntersectionObserver((e) => {
      vue = e.at(-1)!.isIntersecting;
      if (vue && !image) image = requestAnimationFrame(boucle);
    });
    oeil.observe(c);
    void chargerLesScenes().then(
      ({ jeux }) => (outils = jeux.G2),
      () => setPanne(true),
    );
    return () => {
      vue = false;
      cancelAnimationFrame(image);
      oeil.disconnect();
    };
  }, [toile, casesDeHaut]);
  return panne;
}

/** Les pixels d'une case de la scène, toujours entiers : deux au moins. */
export const echelleDeScene = (hauteur: number, cases: number): number => Math.max(2, Math.round(hauteur / cases));
