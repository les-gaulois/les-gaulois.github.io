import { useEffect, useRef } from "preact/hooks";
import { arrete } from "./HallVivant";

/**
 * Validé le 29 décembre 2026 : l'air de chaque partie. Derrière ses panneaux, quelques cases dérivent lentement, propres au
 * lieu : des braises à la forge, des épis au pass, des billets à la loterie, des feuilles au marché. Décoratif, douze images
 * par seconde, arrêté par le bouton pause et par le réglage de l'appareil.
 */
type Grain = { couleurs: readonly string[]; n: number; l: number; h: number; vy: number; vx: number; tourne?: boolean };
const GRAINS: Readonly<Record<string, Grain>> = {
  forge: { couleurs: ["#ffe27a", "#ff9a3c", "#ff5a2c"], n: 46, l: 1, h: 1, vy: -9, vx: 3 },
  ensemble: { couleurs: ["#ffe9a8", "#ffb03a", "#ff6a3c"], n: 40, l: 1, h: 1, vy: -7, vx: 3 },
  pochettes: { couleurs: ["#ffffff", "#c9a8ff", "#8b5cf6"], n: 60, l: 1, h: 1, vy: -3, vx: 0 },
  marche: { couleurs: ["#a6ea86", "#5fae4a", "#ffd23f"], n: 26, l: 3, h: 2, vy: 7, vx: 6, tourne: true },
  sentier: { couleurs: ["#ffe9a8", "#ffcb5a", "#fff6da"], n: 40, l: 2, h: 1, vy: 2, vx: 9 },
  loterie: { couleurs: ["#f4ead2", "#ffd23f", "#e8d9b0"], n: 26, l: 6, h: 3, vy: 8, vx: 3, tourne: true },
  vitrine: { couleurs: ["#ffe9a8", "#9ff0ff", "#ffffff"], n: 44, l: 1, h: 1, vy: -4, vx: 1 },
  pari: { couleurs: ["#ffd23f", "#fff1a8", "#e0a01c"], n: 18, l: 3, h: 3, vy: 8, vx: 0, tourne: true },
  conseil: { couleurs: ["#ffffff", "#b4c3ff"], n: 54, l: 1, h: 1, vy: -1.5, vx: 0 },
  casino: { couleurs: ["#ffd23f", "#ff8d9c"], n: 28, l: 1, h: 1, vy: -4, vx: 1 },
  gaulois: { couleurs: ["#ffe9a8", "#ffcf9a"], n: 34, l: 1, h: 1, vy: -3, vx: 1 },
};
const hasard = (i: number): number => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function AmbianceDeLaPartie({ partie }: { partie: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const grain = GRAINS[partie];
  useEffect(() => {
    const c = toile.current;
    if (!c || !grain) return;
    const x = c.getContext("2d")!;
    let t = 20;
    const peindre = (): void => {
      const W = Math.ceil(innerWidth / 3);
      const H = Math.ceil(innerHeight / 3);
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      x.clearRect(0, 0, W, H);
      for (let i = 0; i < grain.n; i++) {
        const z = 0.5 + hasard(i) * 0.9;
        const Y = (((hasard(i + 9) * (H + 20) + t * grain.vy * z) % (H + 20)) + H + 20) % (H + 20) - 10;
        const X = (((hasard(i + 3) * (W + 20) + t * grain.vx * z + Math.sin(t * 0.7 + i) * 5) % (W + 20)) + W + 20) % (W + 20) - 10;
        const l = grain.tourne ? Math.max(1, Math.round(grain.l * Math.abs(Math.cos(t * 1.4 * z + i)))) : grain.l;
        x.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(t * 0.5 + i))) * 0.75;
        x.fillStyle = grain.couleurs[i % grain.couleurs.length]!;
        x.fillRect(Math.round(X), Math.round(Y), l, grain.h);
      }
    };
    peindre();
    const minuterie = setInterval(() => {
      if (arrete() || document.hidden) return;
      t += 1 / 12;
      peindre();
    }, 1000 / 12);
    addEventListener("resize", peindre);
    return () => {
      clearInterval(minuterie);
      removeEventListener("resize", peindre);
    };
  }, [grain]);
  return grain ? <canvas ref={toile} class="hv-ambiance" aria-hidden="true" /> : null;
}
