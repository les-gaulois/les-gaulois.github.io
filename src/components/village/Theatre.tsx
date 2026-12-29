import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Outils, Pinceau } from "../jeu/HallVivant";
import { Px } from "../jeu/Pixels";
import { echelleDeScene, useToileDeScene } from "../jeu/toile-de-scene";

/**
 * Validé le 29 décembre 2026 : la grande scène d'une partie, comme le théâtre de la loterie. `peindre` dessine ; ce qui se lit
 * et se clique est posé par-dessus en vraies pages (`children`, placés en cases avec `--e`), et le `panneau` à droite, ou
 * dessous sur un petit écran. La scène ne dit jamais rien que l'écran ne dise.
 */
export type Peintre = (o: Outils, x: Pinceau, W: number, H: number, t: number, large: boolean) => void;

export function Theatre({ id, titre, sous, haut: hautLarge = 150, etroit = hautLarge, peindre, children, panneau, testid }: { id: string; titre: string; sous?: ComponentChildren; haut?: number; /** Cases de haut sur un petit écran. */ etroit?: number; peindre: Peintre; children?: ComponentChildren; panneau?: ComponentChildren; testid?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const [e, setE] = useState(4);
  const [petit, setPetit] = useState(false);
  const haut = petit ? etroit : hautLarge;
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    const taille = new ResizeObserver(() => (setPetit(c.clientWidth < 900), setE(echelleDeScene(c.clientHeight, haut))));
    taille.observe(c);
    return () => taille.disconnect();
  }, [haut]);
  useToileDeScene(toile, haut, (o, x, W, H, t, k) => peindre(o, x, W, H, t, W * k >= 900));
  return (
    <section class="theatre" data-scene={id} data-panneau={panneau ? "" : undefined} aria-label={titre} style={`--e:${e}`} data-testid={testid}>
      <div class="th-corps">
        <div class="th-scene">
          <canvas ref={toile} class="rp-toile" aria-hidden="true" />
          <div class="th-nom">
            <Px t={titre} couleur="creme" relief="cerne" muet classe="lt-nom" />
            {sous}
          </div>
          {children}
        </div>
        {panneau && <div class="th-panneau">{panneau}</div>}
      </div>
    </section>
  );
}

/** Le milieu de l'action : la scène laisse la droite au panneau sur un grand écran. */
export const milieu = (W: number, large: boolean): number => Math.round(large ? W * 0.32 : W / 2);

export const degrade = (x: Pinceau, W: number, y0: number, y1: number, ...c: string[]): void => {
  const g = x.createLinearGradient(0, y0, 0, y1);
  c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k));
  x.fillStyle = g;
  x.fillRect(0, y0, W, y1 - y0);
};
export const etoiles = (o: Outils, x: Pinceau, W: number, bas: number, t: number, n = 60): void => {
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.8 + i * 2.3));
    x.fillStyle = i % 5 ? "#dfe8ff" : "#ffe9a8";
    x.fillRect(Math.round(o.rn(i) * W), Math.round(o.rn(i + 90) * bas), i % 9 ? 1 : 2, i % 9 ? 1 : 2);
  }
  x.globalAlpha = 1;
};
/** Une crête de collines, sans répétition visible. */
export const crete = (W: number, X: number, y: number, k: number, a = 12): number => Math.round(y - Math.sin(X * 0.013 + k) * a - Math.sin(X * 0.041 + k * 2.1) * a * 0.35 + (W > 0 ? 0 : 1));
export const collines = (x: Pinceau, W: number, H: number, y: number, col: string, k: number, a = 12): void => {
  x.fillStyle = col;
  for (let i = 0; i < W; i++) {
    const h = crete(W, i, y, k, a);
    x.fillRect(i, h, 1, H - h);
  }
};
export const feu = (o: Outils, x: Pinceau, X: number, y: number, t: number, g = 1, force = 1): void => {
  o.lueur(x, X, y - 8 * g, (46 + Math.sin(t * 9 + X) * 4) * g * force, "#ff8a2c", 0.85 * force);
  x.fillStyle = "#3a1c0a";
  x.fillRect(Math.round(X - 9 * g), Math.round(y - 3), Math.round(18 * g), 3);
  if (force < 0.2) return;
  for (let i = 0; i < 22 * g; i++) {
    const u = (t * (0.9 + o.rn(i)) + o.rn(i + 5)) % 1;
    x.fillStyle = u < 0.25 ? "#fff6c2" : u < 0.55 ? "#ffb42e" : "#e0461c";
    x.globalAlpha = 1 - u * 0.75;
    const z = u < 0.5 ? 3 : 2;
    x.fillRect(Math.round(X - 7 * g + o.rn(i + 2) * 14 * g + Math.sin(t * 5 + i) * 2), Math.round(y - 3 - u * 24 * g * (0.5 + o.rn(i + 7))), z, z);
  }
  x.globalAlpha = 1;
};
export const poussieres = (o: Outils, x: Pinceau, W: number, H: number, t: number, n: number, ...c: string[]): void => {
  for (let i = 0; i < n; i++) {
    const u = (t * (0.05 + o.rn(i) * 0.07) + o.rn(i + 3)) % 1;
    x.globalAlpha = Math.sin(u * Math.PI) * 0.85;
    x.fillStyle = c[i % c.length]!;
    x.fillRect(Math.round(o.rn(i + 5) * W + Math.sin(t + i) * 7), Math.round(H - u * H), 1 + (i % 2), 1 + (i % 2));
  }
  x.globalAlpha = 1;
};
/** Le coffre ouvert et son tas de pièces, rangée par rangée ; rend le nombre de rangées. */
export const coffreDOr = (o: Outils, x: Pinceau, cx: number, sol: number, t: number, pieces: number): number => {
  // Le tas, rangée par rangée, dans son coffre ouvert
  const p = o.piece();
  const pw = p.width;
  const base = 13;
  x.fillStyle = "#3a1c08";
  x.fillRect(cx - 58, sol - 16, 116, 18);
  let reste = pieces;
  let y = sol - 12;
  let rang = 0;
  while (reste > 0 && rang < 26) {
    const large2 = Math.max(1, base - Math.floor(rang * 0.55));
    for (let k = 0; k < large2 && reste > 0; k++, reste--) {
      const X = cx + (k - (large2 - 1) / 2) * 8 + (o.rn(rang * 17 + k) - 0.5) * 4;
      const brille = Math.sin(t * 2.2 + k * 1.7 + rang * 2.3) > 0.96;
      o.spr(x, p, X, y + 4, { k: Math.min(1, 12 / pw), sy: 0.85 });
      if (brille) {
        x.fillStyle = "#ffffff";
        x.fillRect(Math.round(X) - 2, y - 2, 5, 1);
        x.fillRect(Math.round(X), y - 4, 1, 5);
      }
    }
    y -= 4;
    rang++;
  }
  x.fillStyle = "#6b3a14";
  x.fillRect(cx - 62, sol - 14, 124, 20);
  x.fillStyle = "#8f5522";
  for (let i = 0; i < 3; i++) x.fillRect(cx - 62, sol - 12 + i * 6, 124, 4);
  x.fillStyle = "#e0ac22";
  for (const k of [-60, -24, 20, 54]) x.fillRect(cx + k, sol - 15, 6, 21);
  x.fillRect(cx - 63, sol - 16, 126, 3);
  x.fillRect(cx - 7, sol - 12, 14, 12);
  x.fillStyle = "#3a1c08";
  x.fillRect(cx - 2, sol - 9, 4, 6);
  return rang;
};
