/* « La main de Gaulois », version 2 des règles (29 novembre 2026, maquette des combos validée par le pilote) : le fond animé derrière chaque annonce du milieu. Une petite toile de 160 × 90 pixels,
   agrandie quatre fois sans lissage (de vrais gros pixels), translucide et fondue sur ses bords : le texte reste devant.
   Un dessin par genre d'annonce. Aucun éclair : tout tourne, monte ou s'étale en douceur. Avec « réduire les animations »
   ou la pause, la toile ne montre qu'une image fixe. */
import { useEffect, useRef } from "preact/hooks";
import type { JSX } from "preact";
import { sansMouvement } from "../casino/commun";

export type GenreDeFond = "combinaison" | "fois" | "fois-or" | "piege" | "combo" | "machine" | "victoire" | "defaite" | "egalite";
const W = 160, H = 90, CX = 80, CY = 45, TAU = Math.PI * 2;
type C2 = CanvasRenderingContext2D;
type RVB = readonly [number, number, number];

// L'angle et l'éloignement de chaque pixel, calculés une fois (le disque est vu un peu couché : plus large que haut).
const ANGLE = new Float32Array(W * H), RAYON = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = x + 0.5 - CX, dy = (y + 0.5 - CY) * 1.5; ANGLE[y * W + x] = Math.atan2(dy, dx) + Math.PI; RAYON[y * W + x] = Math.hypot(dx, dy); }
// Des nombres au hasard fixes, pour que chaque grain garde sa place d'une image à l'autre.
const ALEA = Array.from({ length: 64 }, (_, i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); });

const OR: RVB = [255, 216, 74], CREME: RVB = [255, 242, 176], ORANGE: RVB = [255, 154, 46], ROSE: RVB = [255, 95, 216], VIOLET: RVB = [185, 140, 255], CIEL: RVB = [63, 224, 255];

/** Des rayons qui tournent autour du centre ; au-delà de `couronne`, ils tournent dans l'autre sens. */
function rayons(g: C2, T: number, n: number, vit: number, couleurs: readonly RVB[], aMax: number, couronne = 999): void {
  const img = g.getImageData(0, 0, W, H), d = img.data, part = TAU / (2 * n);
  for (let i = 0; i < W * H; i++) {
    const r = RAYON[i]!;
    if (r < 9 || r > 78) continue;
    const ang = ANGLE[i]! + (r > couronne ? -T * vit * 1.4 : T * vit) + 400;
    const k = Math.floor(ang / part);
    if (k & 1) continue;
    const c = couleurs[(k >> 1) % couleurs.length]!;
    const a = aMax * Math.min(1, (r - 9) / 10) * Math.min(1, (78 - r) / 46);
    d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = Math.round(255 * a);
  }
  g.putImageData(img, 0, 0);
}
function halo(g: C2, c: RVB, a: number, R = 70): void {
  const gr = g.createRadialGradient(CX, CY, 2, CX, CY, R);
  gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${a})`);
  gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = gr;
  g.save(); g.translate(CX, CY); g.scale(1, 0.62); g.translate(-CX, -CY); g.fillRect(0, -30, W, H + 60); g.restore();
  g.globalCompositeOperation = "source-over";
}
function nuit(g: C2, a: number): void {
  const gr = g.createRadialGradient(CX, CY, 6, CX, CY, 80);
  gr.addColorStop(0, `rgba(7,11,31,${a})`);
  gr.addColorStop(0.55, `rgba(7,11,31,${a * 0.8})`);
  gr.addColorStop(1, "rgba(7,11,31,0)");
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = gr;
  g.save(); g.translate(CX, CY); g.scale(1, 0.6); g.translate(-CX, -CY); g.fillRect(0, -40, W, H + 80); g.restore();
  g.globalCompositeOperation = "source-over";
}
const pt = (g: C2, x: number, y: number, t: number, c: string, a: number): void => { g.globalAlpha = Math.max(0, Math.min(1, a)); g.fillStyle = c; g.fillRect(Math.round(x - t / 2), Math.round(y - t / 2), t, t); };
/** Un cercle couché, en pointillés, qui tourne : les points du fond sont plus pâles que ceux de devant. */
function cercle(g: C2, rx: number, ry: number, n: number, rot: number, c: string, a: number, t = 2): void {
  for (let i = 0; i < n; i++) { const th = (i * TAU) / n + rot, s = Math.sin(th); pt(g, CX + rx * Math.cos(th), CY + ry * s, s > 0.2 ? t + 1 : t, c, a * (0.45 + 0.55 * (s + 1) / 2)); }
}
const SIGNES = ["#.#.#.#.#", ".#.###.#.", "##..#..##", "#..###..#", ".#.#.#.#.", "###.#..#."];

const DESSINS: Record<GenreDeFond, (g: C2, T: number, niveau: number) => void> = {
  // La combinaison : un cercle de signes qui tourne à plat autour du titre, un second en sens inverse, un halo d'or.
  combinaison: (g, T) => {
    for (let i = 0; i < 12; i++) {
      const th = (i * TAU) / 12 + T * 0.5, s = Math.sin(th), x = CX + 62 * Math.cos(th), y = CY + 27 * s, k = s > 0.3 ? 3 : 2, m = SIGNES[i % SIGNES.length]!;
      for (let j = 0; j < 9; j++) if (m[j] === "#") pt(g, x + ((j % 3) - 1) * k, y + (Math.floor(j / 3) - 1) * k, k, i % 2 ? "#ffd84a" : "#fff2b0", 0.4 + 0.6 * (s + 1) / 2);
    }
    cercle(g, 44, 17, 60, -T * 0.8, "#fff2b0", 1, 1);
    cercle(g, 74, 34, 56, T * 0.25, "#ffb52e", 1);
    halo(g, OR, 0.42 + 0.08 * Math.sin(T * 2));
  },
  // Un multiplicateur : des ondes de choc rouges qui s'étalent, des traits de vitesse qui convergent vers le chiffre.
  fois: (g, T) => {
    for (let j = 0; j < 3; j++) { const u = (T * 0.8 + j / 3) % 1; cercle(g, 12 + 68 * u, (12 + 68 * u) * 0.42, 110, j, j % 2 ? "#ff5a5a" : "#ff8a7a", Math.min(1, (1 - u) * 1.6), u < 0.6 ? 2 : 1); }
    for (let i = 0; i < 16; i++) {
      const th = (i * TAU) / 16 + 0.2, u = (T * 1.5 + ALEA[i]!) % 1, r = 78 - 52 * u;
      for (let k = 0; k < 6; k++) pt(g, CX + (r + k * 2) * Math.cos(th), CY + (r + k * 2) * Math.sin(th) * 0.6, 2, "#ffb0a0", (1 - u) * (1 - k / 6));
    }
    halo(g, [224, 38, 58], 0.5 + 0.06 * Math.sin(T * 3));
  },
  // Un multiplicateur doublé : des rayons d'or qui tournent, deux cercles qui se croisent.
  "fois-or": (g, T) => {
    rayons(g, T, 10, 0.55, [OR, CREME], 0.62);
    cercle(g, 50, 20, 30, T * 1.2, "#fff2b0", 0.95, 2);
    cercle(g, 66, 30, 36, -T * 0.9, "#ffd84a", 0.9);
    halo(g, OR, 0.5);
  },
  // Un piège : des éclats violets foncent du fond vers le joueur, des mâchoires bâillent en haut et en bas.
  piege: (g, T) => {
    for (let i = 0; i < 48; i++) {
      const th = ALEA[i]! * TAU + i, u = (T * 0.6 + ALEA[(i + 17) % 64]!) % 1, r = 5 + 84 * u * u, t = u > 0.8 ? 3 : u > 0.5 ? 2 : 1;
      for (let k = 0; k < 4; k++) pt(g, CX + (r - k * (1 + 3 * u)) * Math.cos(th), CY + (r - k * (1 + 3 * u)) * Math.sin(th) * 0.62, t, ["#b98cff", "#e6d4ff", "#6b2fb3"][i % 3]!, u * (1 - k / 4));
    }
    const ouvre = 5 + 5 * Math.sin(T * 2.2);
    g.globalAlpha = 0.6;
    g.fillStyle = "#6b2fb3";
    for (let x = 0; x < W; x++) { const d = Math.abs((x % 16) - 8), h = 12 - d - ouvre + 6; if (h > 0) { g.fillRect(x, 8, 1, h); g.fillRect(x, H - 8 - h, 1, h); } }
    // Le titre du piège est violet : le milieu du fond reste clair pour qu'il se lise.
    halo(g, [236, 224, 255], 0.7, 44);
  },
  // Le combo : des rayons de plus en plus nombreux et rapides, une couronne en sens inverse, des braises qui montent.
  combo: (g, T, n) => {
    rayons(g, T, 6 + 3 * n, 0.3 + 0.15 * n, n >= 3 ? [OR, ROSE, CIEL, ORANGE, VIOLET] : n === 2 ? [OR, ORANGE, ROSE] : [OR, ORANGE], 0.5 + 0.1 * n, n >= 2 ? 46 : 999);
    for (let i = 0; i < 10 * n; i++) { const u = (T * (0.35 + 0.4 * ALEA[i]!) + ALEA[(i + 9) % 64]!) % 1; pt(g, 12 + ALEA[(i + 23) % 64]! * 136 + 3 * Math.sin(T * 3 + i), H - 4 - 80 * u, u < 0.5 ? 2 : 1, i % 2 ? "#ff9a2e" : "#ffd84a", Math.sin(Math.PI * u)); }
    if (n >= 3) { const u = (T * 0.8) % 1; cercle(g, 14 + 62 * u, (14 + 62 * u) * 0.45, 40, T, "#fff2b0", (1 - u) * 0.9, 2); }
    halo(g, n >= 3 ? ROSE : OR, 0.36 + 0.06 * n);
  },
  // La machine : deux engrenages de fer rouge qui s'entraînent, une ligne de balayage lente.
  machine: (g, T) => {
    const roue = (cx: number, cy: number, R: number, dents: number, rot: number, c: string): void => {
      const N = dents * 12;
      for (let i = 0; i < N; i++) { const th = (i * TAU) / N, dent = Math.floor(((th + rot) / TAU) * dents * 2 + 400) & 1, r = R + (dent ? 4 : 0); for (let e = 0; e < 3; e++) pt(g, cx + (r - e) * Math.cos(th), cy + (r - e) * Math.sin(th) * 0.86, 1, c, 0.9 - e * 0.15); }
      for (let i = 0; i < 16; i++) pt(g, cx + R * 0.42 * Math.cos((i * TAU) / 16 - rot), cy + R * 0.42 * 0.86 * Math.sin((i * TAU) / 16 - rot), 2, c, 0.8);
      for (let k = 0; k < 4; k++) for (let e = 3; e < R - 3; e += 2) pt(g, cx + e * Math.cos(k * TAU / 4 - rot), cy + e * 0.86 * Math.sin(k * TAU / 4 - rot), 1, c, 0.55);
    };
    roue(56, 47, 27, 10, T * 0.7, "#e0263a");
    roue(104, 36, 15, 6, -T * 0.7 * (10 / 6) + 0.3, "#8a93a8");
    roue(112, 64, 10, 4, T * 0.7 * (10 / 4), "#c2263a");
    pt(g, CX, 6 + ((T * 22) % 78), 1, "#e0263a", 0.001);
    g.globalAlpha = 0.28; g.fillStyle = "#e0263a"; g.fillRect(8, Math.round(6 + ((T * 22) % 78)), W - 16, 2);
    halo(g, [194, 38, 58], 0.3);
  },
  // La victoire : de larges rayons d'or lents, des étoiles qui montent en scintillant doucement.
  victoire: (g, T) => {
    rayons(g, T, 8, 0.3, [OR, CREME], 0.66);
    for (let i = 0; i < 18; i++) { const u = (T * (0.2 + 0.25 * ALEA[i]!) + ALEA[(i + 5) % 64]!) % 1, x = 10 + ALEA[(i + 31) % 64]! * 140, y = H - 6 - 78 * u, a = Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(T * 2.5 + i)); pt(g, x, y, 1, "#fff2b0", a); pt(g, x - 1, y, 1, "#ffd84a", a * 0.8); pt(g, x + 1, y, 1, "#ffd84a", a * 0.8); pt(g, x, y - 1, 1, "#ffd84a", a * 0.8); pt(g, x, y + 1, 1, "#ffd84a", a * 0.8); }
    cercle(g, 70, 32, 40, T * 0.4, "#fff2b0", 0.9);
    halo(g, OR, 0.55);
  },
  // La défaite : une cendre bleutée tombe lentement.
  defaite: (g, T) => {
    for (let i = 0; i < 36; i++) { const u = (T * (0.12 + 0.14 * ALEA[i]!) + ALEA[(i + 7) % 64]!) % 1; pt(g, 8 + ALEA[(i + 29) % 64]! * 144 + 4 * Math.sin(T + i), 6 + 78 * u, i % 3 ? 1 : 2, i % 2 ? "#8a93a8" : "#5a6688", Math.sin(Math.PI * u) * 0.9); }
    halo(g, [40, 52, 96], 0.4);
  },
  // L'égalité : deux cercles crème qui tournent en sens inverse.
  egalite: (g, T) => {
    cercle(g, 60, 26, 36, T * 0.5, "#f6f1e3", 0.9, 2);
    cercle(g, 46, 18, 28, -T * 0.5, "#c3cbe0", 0.9);
    halo(g, [195, 203, 224], 0.36);
  },
};

export function Fond({ genre, niveau = 1 }: { genre: GenreDeFond; niveau?: number }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d", { willReadFrequently: true });
    if (!g) return;
    const dessin = DESSINS[genre] ?? DESSINS.combinaison;
    let id = 0, T = 0.7, avant = 0;
    const image = (t: number): void => {
      const fige = sansMouvement();
      if (avant && !fige) T += Math.min(0.05, (t - avant) / 1000);
      avant = t;
      g.globalAlpha = 1;
      g.clearRect(0, 0, W, H);
      dessin(g, T, niveau);
      // Sous tout le reste, une nuit translucide : les couleurs claires se lisent aussi sur la page blanche.
      nuit(g, genre === "defaite" ? 0.6 : 0.74);
      id = requestAnimationFrame(image);
    };
    image(0);
    return () => cancelAnimationFrame(id);
  }, [genre, niveau]);
  return <canvas ref={ref} class={`mg-fond mg-fond-${genre}`} width={W} height={H} aria-hidden="true" data-genre={genre} />;
}
