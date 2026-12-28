import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, type MutableRef } from "preact/hooks";
import { arrete, chargerLesScenes, type Pinceau } from "../../jeu/HallVivant";

/** Colle un écran entier au haut de la page, sous la barre du jeu : au premier cran de molette, rien ne monte ni ne descend. */
export function useCollerEnHaut(ref: MutableRef<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const coller = (): void => {
      const el = ref.current;
      if (!el) return;
      el.style.marginTop = "0px";
      let y = 0;
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
      el.style.marginTop = `${-y}px`;
    };
    coller();
    window.addEventListener("resize", coller);
    return () => window.removeEventListener("resize", coller);
  }, []);
}

/** Validé le 29 décembre 2026 : la grande table se joue dans la vraie salle du casino, tentures et lustres, avec ses curieux. */
export function SalleDePoker({ children }: { children: ComponentChildren }) {
  const salle = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  useCollerEnHaut(salle);
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    const x: Pinceau = c.getContext("2d")!;
    let image = 0;
    let vivant = true;
    let avant = 0;
    let t = 1;
    void chargerLesScenes().then(({ casino }) => {
      const boucle = (ms: number): void => {
        if (!vivant) return;
        image = requestAnimationFrame(boucle);
        if (ms - avant < 40) return;
        const d = Math.min(0.1, (ms - avant) / 1000);
        avant = ms;
        const e = Math.max(1, Math.round((c.clientHeight / 330) * 2) / 2);
        const w = Math.ceil(c.clientWidth / e);
        const h = Math.ceil(c.clientHeight / e);
        if (w < 2 || h < 2) return;
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        if (!arrete()) t += d;
        x.imageSmoothingEnabled = false;
        casino.taille(w, h, w);
        casino.dessiner(x, 0, t, () => undefined);
      };
      image = requestAnimationFrame(boucle);
    });
    return () => {
      vivant = false;
      cancelAnimationFrame(image);
    };
  }, []);
  return (
    <div class="cas-table sp" ref={salle} data-testid="casino-salle-de-poker">
      <canvas ref={toile} class="sp-toile" aria-hidden="true" />
      {children}
    </div>
  );
}
