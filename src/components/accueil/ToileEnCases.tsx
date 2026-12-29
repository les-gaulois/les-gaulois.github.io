import { useEffect, useRef } from "preact/hooks";
import type { Pinceau } from "../../lib/jeu/scenes/types";
import { arrete } from "../jeu/HallVivant";

/**
 * Une toile en cases qui remplit son parent, chaque case agrandie d'un nombre entier de points de l'écran : jamais floue (29 décembre
 * 2026). Elle joue tant qu'on la voit ; en pause, elle s'arrête sur l'image de `repos`. `haut` : ses cases de haut, à peu près.
 */
export function ToileEnCases({ haut, repos, dessin }: { haut: number; repos: number; dessin: (x: Pinceau, W: number, H: number, t: number) => void }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = toile.current!;
    const boite = c.parentElement!;
    const x = c.getContext("2d")!;
    let [t, avant, image, vue] = [1.2, 0, 0, false];
    const peindre = (a: number): void => {
      const dp = devicePixelRatio || 1;
      const [w, h] = [boite.clientWidth * dp, boite.clientHeight * dp];
      if (!w || !h) return;
      const e = Math.max(1, Math.min(Math.round(h / haut), Math.floor(w / 108)));
      const [W, H] = [Math.ceil(w / e), Math.ceil(h / e)];
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
        c.style.width = `${(W * e) / dp}px`;
        c.style.height = `${(H * e) / dp}px`;
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = 1;
      x.imageSmoothingEnabled = false;
      dessin(x, W, H, a);
    };
    const boucle = (ms: number): void => {
      image = 0;
      if (!vue) return;
      if (arrete()) return peindre(repos);
      image = requestAnimationFrame(boucle);
      if (ms - avant < 40) return;
      t += Math.min(0.1, (ms - avant) / 1000);
      avant = ms;
      peindre(t);
    };
    const reprendre = (): void => {
      if (vue && !image) image = requestAnimationFrame(boucle);
    };
    const oeil = new IntersectionObserver((e) => {
      vue = e.at(-1)!.isIntersecting;
      reprendre();
    });
    oeil.observe(boite);
    const pause = new MutationObserver(reprendre);
    pause.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const taille = new ResizeObserver(reprendre);
    taille.observe(boite);
    // Le décor d'une scène arrive après elle : arrêtée, elle se repeint une fois.
    const encore = setTimeout(reprendre, 1200);
    return () => {
      vue = false;
      cancelAnimationFrame(image);
      clearTimeout(encore);
      oeil.disconnect();
      pause.disconnect();
      taille.disconnect();
    };
  }, [dessin, haut, repos]);
  return <canvas ref={toile} class="ac-cases" aria-hidden="true" />;
}
