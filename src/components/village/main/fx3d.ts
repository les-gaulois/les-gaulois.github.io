/* « La main de Gaulois », version 2 des règles (29 novembre 2026, maquette des combos validée par le pilote) : la scène en relief des effets de carte. Une seule toile par-dessus la page ; chaque grain a
   une place en largeur, hauteur et profondeur, vu en perspective depuis la carte. Ce qui est derrière la carte est coupé
   par son contour : les grains passent devant puis derrière elle. Tout est fait de carrés de pixels, cernés de nuit pour
   se lire sur la page claire comme sur la sombre. Aucun éclair : les lumières montent et descendent en douceur. Rien ne
   change une valeur. Coupé par « réduire les animations » et par la pause. */
import { sansMouvement } from "../casino/commun";

type Pt = { x: number; y: number };
type Demi = { w: number; h: number };
export interface Motif { l: readonly string[]; p: Record<string, string> }
export interface Grain {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number;
  /** Naissance et vie, en millisecondes depuis le début de la scène. */
  n: number; v: number;
  t: number; c: string; m?: Motif; tr?: number; h?: { x: number; y: number; s: number }[];
  pos?: (a: number, p: Grain) => void; sol?: number; a?: number; spin?: number;
  /** Quarts de tour par seconde, déphasage de la rotation, et « habillé » : un dessin donné d'office, à sa petite taille. */
  q?: number; ph?: number; auto?: boolean;
}
type Dessin = (g: CanvasRenderingContext2D, T: number, s: Scene) => void;
/** Le dessin d'un grain qui n'en a pas ; `fixe` : il ne tourne pas (un trait, un bloc de code). */
export type Habit = (p: Grain, i: number) => { m: Motif; fixe?: boolean };
interface Scene { o: Pt; demi: Demi | null; grains: Grain[]; debut: number; dernier: number; duree: number; fond: Dessin[]; devant: Dessin[] }

const F = 520, NUIT = "#070b1f";
let toile: HTMLCanvasElement | null = null, boucle = 0, scenes: Scene[] = [];

const al = (a: number, b: number): number => a + Math.random() * (b - a);
const de = <T,>(t: readonly T[], i: number): T => t[((i % t.length) + t.length) % t.length]!;
const doux = (u: number): number => { const k = Math.max(0, Math.min(1, u)); return 1 - (1 - k) * (1 - k) * (1 - k); };
const cloche = (u: number): number => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u));
export const G = (o: Partial<Grain>): Grain => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, n: 0, v: 1200, t: 6, c: "#f6f1e3", ...o });

/** Un point d'un cercle de rayon r, couché de `ix` (0 : à plat, vu par la tranche ; 1,57 : de face), puis tourné de `iz`. */
export function orbite(p: Grain, r: number, th: number, ix: number, iz = 0, dy = 0): void {
  const x = r * Math.cos(th), z = r * Math.sin(th);
  const y1 = -z * Math.sin(ix), z1 = z * Math.cos(ix);
  p.x = x * Math.cos(iz) - y1 * Math.sin(iz);
  p.y = x * Math.sin(iz) + y1 * Math.cos(iz) + dy;
  p.z = z1;
}
/** Une gerbe : des grains lancés dans toutes les directions de l'espace (ou vers le haut), qui retombent. */
export function gerbe(n: number, couleurs: readonly string[], o: { vit?: number; haut?: boolean; g?: number; n0?: number; sol?: number; tr?: number; t?: number; v?: number; x?: number; y?: number; z?: number; m?: Motif; spin?: boolean } = {}): Grain[] {
  const r: Grain[] = [];
  for (let i = 0; i < n; i++) {
    const th = al(0, Math.PI * 2), u = o.haut ? al(-1, -0.25) : al(-1, 1), k = Math.sqrt(1 - u * u), v = (o.vit ?? 220) * al(0.55, 1.15);
    r.push(G({ x: o.x ?? 0, y: o.y ?? 0, z: o.z ?? 0, vx: k * Math.cos(th) * v, vy: u * v, vz: k * Math.sin(th) * v, g: o.g ?? 520, n: (o.n0 ?? 0) + al(0, 60), v: (o.v ?? 1000) * al(0.8, 1.15), t: (o.t ?? 6) + (i % 3), c: de(couleurs, i), sol: o.sol, tr: o.tr, m: o.m, spin: o.spin ? al(6, 12) : undefined }));
  }
  return r;
}
/** Une lueur douce derrière la carte : elle monte puis redescend, jamais d'un coup. */
export const lueur = (rvb: string, rayon: number, t0 = 0, d = 1300, force = 0.34): Dessin => (g, T, s) => {
  const a = cloche((T - t0) / d) * force;
  if (a <= 0.004) return;
  const gr = g.createRadialGradient(s.o.x, s.o.y, 8, s.o.x, s.o.y, rayon);
  gr.addColorStop(0, `rgba(${rvb},${a})`);
  gr.addColorStop(0.55, `rgba(${rvb},${a * 0.45})`);
  gr.addColorStop(1, `rgba(${rvb},0)`);
  g.fillStyle = gr;
  g.fillRect(s.o.x - rayon, s.o.y - rayon, rayon * 2, rayon * 2);
};
/** Des faisceaux de lumière qui tournent lentement derrière la carte, en éventail ; ils montent et s'éteignent en douceur. */
export const faisceaux = (rvb: string, n = 9, rayon = 210, d = 1500): Dessin => (g, T, s) => {
  const a = cloche(T / d) * 0.3;
  if (a <= 0.004) return;
  const gr = g.createRadialGradient(s.o.x, s.o.y, 20, s.o.x, s.o.y, rayon);
  gr.addColorStop(0, `rgba(${rvb},${a})`);
  gr.addColorStop(1, `rgba(${rvb},0)`);
  g.fillStyle = gr;
  const rot = T / 1400, part = (Math.PI * 2) / n;
  g.beginPath();
  for (let i = 0; i < n; i++) { const th = rot + i * part; g.moveTo(s.o.x, s.o.y); g.lineTo(s.o.x + rayon * Math.cos(th), s.o.y + rayon * 0.8 * Math.sin(th)); g.lineTo(s.o.x + rayon * Math.cos(th + part * 0.42), s.o.y + rayon * 0.8 * Math.sin(th + part * 0.42)); g.closePath(); }
  g.fill();
};
const rvbDe = (hex: string): string => { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };
/** Un reflet qui traverse la carte en biais, comme une lumière qui passe sur elle. */
export const reflet = (rvb = "255,246,214", t0 = 60, d = 520): Dessin => (g, T, s) => {
  const u = (T - t0) / d;
  if (!s.demi || u <= 0 || u >= 1) return;
  const { w, h } = s.demi, x = s.o.x - w - 40 + (2 * w + 80) * u;
  g.save();
  g.beginPath();
  g.rect(s.o.x - w, s.o.y - h, 2 * w, 2 * h);
  g.clip();
  g.globalAlpha = cloche(u) * 0.42;
  g.fillStyle = `rgb(${rvb})`;
  g.beginPath();
  g.moveTo(x, s.o.y - h); g.lineTo(x + 22, s.o.y - h); g.lineTo(x - 18, s.o.y + h); g.lineTo(x - 40, s.o.y + h);
  g.fill();
  g.restore();
};

const CASE = 4;
const lutins = new Map<Motif, HTMLCanvasElement[]>();
function tourner(l: readonly string[]): string[] {
  const H = l.length, W = l[0]!.length, r: string[] = [];
  for (let x = 0; x < W; x++) { let s = ""; for (let y = H - 1; y >= 0; y--) s += l[y]![x]; r.push(s); }
  return r;
}
/** Le dessin peint : son ombre portée en bas à droite, son contour de nuit, puis ses couleurs (reflets et creux compris). */
function lutin(m: Motif, quart: number): HTMLCanvasElement {
  let tous = lutins.get(m);
  if (!tous) {
    tous = [];
    let l = [...m.l];
    for (let q = 0; q < 4; q++) {
      const H = l.length, W = l[0]!.length, B = 4, cv = document.createElement("canvas");
      cv.width = W * CASE + 2 * B + 2; cv.height = H * CASE + 2 * B + 2;
      const g = cv.getContext("2d")!;
      const chaque = (f: (x: number, y: number, ch: string) => void): void => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const ch = l[j]![i]!; if (ch !== ".") f(B + i * CASE, B + j * CASE, ch); } };
      g.fillStyle = "rgba(7,11,31,.3)";
      chaque((x, y) => g.fillRect(x + 1, y + 1, CASE + 3, CASE + 3));
      g.fillStyle = NUIT;
      chaque((x, y) => g.fillRect(x - 2, y - 2, CASE + 4, CASE + 4));
      chaque((x, y, ch) => { g.fillStyle = m.p[ch] ?? "#f6f1e3"; g.fillRect(x, y, CASE, CASE); });
      tous.push(cv);
      l = tourner(l);
    }
    lutins.set(m, tous);
  }
  return tous[((quart % 4) + 4) % 4]!;
}

function dessiner(g: CanvasRenderingContext2D, s: Scene, T: number, dt: number, R: DOMRect | null): void {
  type Vu = { p: Grain; x: number; y: number; k: number; a: number; age: number };
  const vus: Vu[] = [];
  for (const p of s.grains) {
    const age = T - p.n;
    if (age < 0 || age > p.v) continue;
    const a = age / 1000;
    if (p.pos) p.pos(a, p);
    else {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.sol !== undefined && p.y > p.sol) { p.y = p.sol; p.vy *= -0.45; p.vx *= 0.7; p.vz *= 0.7; }
    }
    if (F + p.z < 70) continue;
    const k = F / (F + p.z), u = age / p.v;
    const x = s.o.x + p.x * k, y = s.o.y + p.y * k;
    let alpha = (p.a ?? 1) * Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.3);
    // Dans le cadre de l'annonce, les grains s'effacent presque : le texte reste lisible.
    if (R && x > R.left - 8 && x < R.right + 8 && y > R.top - 6 && y < R.bottom + 6) alpha *= 0.22;
    vus.push({ p, x, y, k, a: alpha, age: a });
  }
  vus.sort((a, b) => b.p.z - a.p.z);
  const poserLutin = (p: Grain, x: number, y: number, k: number, age: number, reduit: number): void => {
    const m = p.m!, dim = Math.max(m.l.length, m.l[0]!.length);
    // Jamais de dessin géant tout près du joueur : la case est bornée (4 pixels pour un grain habillé, 8 pour un grand dessin).
    const cell = Math.min(p.auto ? 4 : 8, Math.max(2, Math.round(((p.auto ? (p.t * 3.4) / dim : p.t * 1.7) * k * reduit) / 2) * 2)), e = cell / CASE;
    const sp = lutin(m, p.q ? Math.floor(age * p.q + (p.ph ?? 0)) : 0);
    const c = p.spin ? Math.cos(p.spin * age + (p.ph ?? 0)) : 1, sx = (c < 0 ? -1 : 1) * Math.max(0.2, Math.abs(c));
    g.setTransform(sx * e, 0, 0, e, Math.round(x), Math.round(y));
    g.drawImage(sp, -sp.width / 2, -sp.height / 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  const tracer = (v: Vu): void => {
    const { p } = v;
    if (!p.m) return;
    if (p.tr) {
      const h = (p.h ??= []);
      h.forEach((q, i) => { g.globalAlpha = v.a * 0.55 * ((i + 1) / (h.length + 1)); poserLutin(p, q.x, q.y, q.s, v.age, 0.45 + (0.45 * (i + 1)) / (h.length + 1)); });
      h.push({ x: v.x, y: v.y, s: v.k });
      if (h.length > p.tr) h.shift();
    }
    g.globalAlpha = v.a;
    poserLutin(p, v.x, v.y, v.k, v.age, 1);
  };
  g.imageSmoothingEnabled = false;
  g.save();
  if (s.demi) {
    g.beginPath();
    g.rect(0, 0, g.canvas.width, g.canvas.height);
    g.rect(s.o.x - s.demi.w, s.o.y - s.demi.h, s.demi.w * 2, s.demi.h * 2);
    g.clip("evenodd");
  }
  for (const f of s.fond) { g.globalAlpha = 1; f(g, T, s); }
  for (const v of vus) if (v.p.z > 0) tracer(v);
  g.restore();
  for (const v of vus) if (v.p.z <= 0) tracer(v);
  // Les grands dessins de devant ne passent jamais sur l'annonce : son cadre est retiré de ce qu'ils peuvent peindre.
  g.save();
  if (R) { g.beginPath(); g.rect(0, 0, g.canvas.width, g.canvas.height); g.rect(R.left - 10, R.top - 8, R.width + 20, R.height + 16); g.clip("evenodd"); }
  for (const f of s.devant) { g.globalAlpha = 1; f(g, T, s); }
  g.restore();
  g.globalAlpha = 1;
}

function image(maintenant: number): void {
  boucle = 0;
  if (sansMouvement()) scenes = [];
  scenes = scenes.filter((s) => maintenant - s.debut < s.duree);
  if (!toile || !scenes.length) { toile?.remove(); toile = null; return; }
  if (toile.width !== innerWidth || toile.height !== innerHeight) { toile.width = innerWidth; toile.height = innerHeight; }
  const g = toile.getContext("2d")!;
  g.clearRect(0, 0, toile.width, toile.height);
  const R = document.querySelector(".mg-annonce, .mg-resultat")?.getBoundingClientRect() ?? null;
  for (const s of scenes) {
    const dt = Math.min(0.05, Math.max(0, (maintenant - s.dernier) / 1000));
    s.dernier = maintenant;
    dessiner(g, s, maintenant - s.debut, dt, R);
  }
  boucle = requestAnimationFrame(image);
}

/** Lance une scène : `o` est le centre (la carte), `demi` son demi-contour (ce qui passe derrière est coupé). */
export function scene(o: Pt, demi: Demi | null, x: { grains: Grain[]; fond?: Dessin[]; devant?: Dessin[]; duree?: number; habit?: Habit }): void {
  if (sansMouvement()) return;
  // Plus aucun carré uni : chaque grain sans dessin reçoit le sien, et tourne en relief à son rythme.
  x.grains.forEach((p, i) => {
    if (p.m) return;
    const h = (x.habit ?? HABIT_SIMPLE)(p, i);
    p.m = h.m; p.auto = true; p.ph = al(0, 6.28);
    if (!h.fixe) { p.spin ??= al(3, 7); p.q = al(0.6, 2.4); }
  });
  // Jamais plus de 280 grains à la fois : les scènes les plus vieilles cèdent la place.
  let total = x.grains.length;
  for (let i = scenes.length - 1; i >= 0; i--) { total += scenes[i]!.grains.length; if (total > 280) { scenes.splice(0, i + 1); break; } }
  if (!toile) {
    toile = document.createElement("canvas");
    toile.className = "mg-scene-3d";
    toile.setAttribute("aria-hidden", "true");
    toile.width = innerWidth; toile.height = innerHeight;
    Object.assign(toile.style, { position: "fixed", left: "0", top: "0", zIndex: "59", pointerEvents: "none" });
    document.body.appendChild(toile);
  }
  const t = performance.now();
  scenes.push({ o, demi, grains: x.grains, debut: t, dernier: t, duree: x.duree ?? 1800, fond: x.fond ?? [], devant: x.devant ?? [] });
  if (!boucle) boucle = requestAnimationFrame(image);
}
/** Combien de grains vivent en ce moment (pour les essais). */
export const grainsEnVol = (): number => scenes.reduce((n, s) => n + s.grains.length, 0);

/* ---------- Les petits dessins en pixels (aucun ne rappelle une œuvre : une miche, un bouclier, une note…). ---------- */
const M = (l: string[], p: Record<string, string>): Motif => ({ l, p });
const MICHE = M([".####.", "#+##+#", "######", ".xxxx."], { "#": "#c8853a", "+": "#f3d9a4", x: "#8a4b1c" });
const LOUCHE = M(["....##", "...#..", "..#...", "###...", "###..."], { "#": "#c3cbe0" });
const BOUCLIER = M([".###.", "#####", "##o##", "#####", ".###."], { "#": "#6b7a3a", o: "#ffd84a" });
const NOTE = M(["..###", "..#.#", "..#..", "###..", "###.."], { "#": "#e0263a" });
const NOTE2 = M(["..#.", "..##", "..#.", "###.", "###."], { "#": "#ffd84a" });
const MARTEAU = M(["#######", "#######", "#######", "..xx...", "..xx...", "..xx...", "..xx..."], { "#": "#8a93a8", x: "#8a4b1c" });
const EPEE = M(["...#...", "...#...", "...#...", "...#...", "...#...", ".xxxxx.", "...x...", "...x..."], { "#": "#e6ecf8", x: "#8a93a8" });
const CLOCHE = M(["..#..", ".###.", ".###.", "#####", "..x.."], { "#": "#c98a3c", x: "#f0c27a" });
const BALLON = M([".###.", "#+###", "#####", ".###.", "..x..", "..x.."], { "#": "#ff5fd8", "+": "#ffd0f2", x: "#8a93a8" });
const BALLON2 = M([".###.", "#+###", "#####", ".###.", "..x..", "..x.."], { "#": "#3fe0ff", "+": "#d8f8ff", x: "#8a93a8" });
const PLUME = M(["...##", "..##+", ".##+.", "##+..", "#...."], { "#": "#f6f1e3", "+": "#9fd0ff" });
const VACHE = M(["x.....x", ".#####.", ".#o#o#.", ".##o##.", "..ppp..", "..ppp.."], { "#": "#f6f1e3", o: "#1a1a1a", x: "#c8a07a", p: "#ffb5c8" });
const FUSEE = M(["..#..", ".###.", ".#o#.", ".###.", "#####", "#.r.#"], { "#": "#e6ecf8", o: "#3fe0ff", r: "#ff5a1f" });
const PATTE = M([".#.#.", "#.#.#", ".###.", "#####", ".###."], { "#": "#3d2a14" });
const FEUILLE = M(["..##", ".##+", "##+.", "#..."], { "#": "#8a5a1c", "+": "#c98a3c" });
const CROCHET = M(["[[.", "[..", "[..", "[..", "[[."], { "[": "#5cff7a" });

/* Les détails : chaque dessin a sa couleur, son reflet (clair) et son creux (sombre). */
const teint = (m: Motif, p: Record<string, string>): Motif => ({ l: m.l, p: { ...m.p, ...p } });
const ETINCELLE = M(["..#..", "..+..", "#+w+#", "..+..", "..#.."], { "#": "#ff5a1f", "+": "#ffd84a", w: "#fff8e0" });
const ETINCELLE_FER = teint(ETINCELLE, { "#": "#8a93a8", "+": "#e6ecf8", w: "#ffffff" });
const ETINCELLE_BRONZE = teint(ETINCELLE, { "#": "#8a5a1c", "+": "#f0c27a", w: "#fff2b0" });
const RIVET = M([".##.", "#w+#", "#++x", ".xx."], { "#": "#8a93a8", "+": "#c3cbe0", w: "#ffffff", x: "#4a5266" });
const RIVET_BRONZE = teint(RIVET, { "#": "#c98a3c", "+": "#f0c27a", w: "#fff2b0", x: "#8a5a1c" });
const ECLAT = M(["...w.", "..w+.", ".w++#", "w++#.", "+##.."], { "#": "#8a4b1c", "+": "#ff9a2e", w: "#ffd84a" });
const ECLAT_FER = teint(ECLAT, { "#": "#4a5266", "+": "#c3cbe0", w: "#ffffff" });
const ECLAT_BRONZE = teint(ECLAT, { "#": "#8a5a1c", "+": "#c98a3c", w: "#f0c27a" });
const VAGUE = M(["..ww...", ".w##w..", "w####ww", "#x####x", "xxxxxxx"], { "#": "#3fe0ff", w: "#e8fbff", x: "#1f5fd6" });
const BULLE = M([".##.", "#w.#", "#..#", ".##."], { "#": "#bfefff", w: "#ffffff" });
const POISSON = M([".###..x", "#o###xx", "#+###xx", ".+++..x"], { "#": "#ff9a2e", "+": "#ffd84a", o: "#070b1f", x: "#e0263a" });
const GOUTTE2 = M(["..#..", ".#w#.", "#w###", "#####", ".#x#."], { "#": "#3fe0ff", w: "#ffffff", x: "#1f5fd6" });
const MIETTE = M([".#+", "#+#", "x#."], { "#": "#c8853a", "+": "#f3d9a4", x: "#8a4b1c" });
const SAUCISSE = M([".####.", "#ww###", "x####x", ".xxxx."], { "#": "#c2571a", w: "#ffb08a", x: "#7a2a10" });
const FROMAGE = M(["....##", "..##+#", "##+o+#", "#+++o#", "######"], { "#": "#e0a81e", "+": "#ffd84a", o: "#c98a00" });
const VAPEUR = M([".##..", "#ww#.", "#www#", ".#ww#", "..##."], { "#": "#d8dce8", w: "#ffffff" });
const GRADE = M(["...#...", "...#...", "#######", ".#+++#.", "..#+#..", ".#+.+#.", "##...##"], { "#": "#ffd84a", "+": "#fff2b0" });
const FANION = M(["x####.", "x#++##", "x####.", "x.....", "x....."], { x: "#3d4422", "#": "#6b7a3a", "+": "#a8b06a" });
const CROCHE = M(["..#", "..#", "###", "#w#", "###"], { "#": "#f6f1e3", w: "#ffd84a" });
const RUBAN = M(["##....", "#ww#..", ".#ww#.", "..#wwx", "....xx"], { "#": "#ff5fd8", w: "#ffd0f2", x: "#a8328a" });
const SERPENTIN = M(["#w.....", ".#w..#w", "..#w#w.", "...#w.."], { "#": "#3fe0ff", w: "#d8f8ff" });
const ASTRE = M(["...#...", "..#w#..", "###w###", ".#www#.", ".##.##.", "#.....#"], { "#": "#ffd84a", w: "#fff8e0" });
const DUVET = M([".#.", "#w#", ".#.", ".x."], { "#": "#f6f1e3", w: "#ffffff", x: "#9fd0ff" });
const BLOC = M(["####.##", ".......", "##.####", ".......", "###.#.."], { "#": "#5cff7a" });
const BLOC2 = M(["#.#", ".#.", "#.#"], { "#": "#c8ffd2" });
const TACHE = M([".##..", "####.", "#####", ".###w", "..##."], { "#": "#1a1a1a", w: "#4a4a4a" });
const FLEUR = M([".#.#.", "#####", ".#o#.", "#####", ".#.#."], { "#": "#ffb5c8", o: "#ffd84a" });
const FUMEE = M([".###.", "#www#", "#w###", "##xx#", ".xxx."], { "#": "#8a8a8a", w: "#c8c8c8", x: "#3d3d3d" });
const FLAMME = M(["..#..", ".##..", ".#+#.", "#+w+#", "#+w+#", ".###."], { "#": "#ff5a1f", "+": "#ff9a2e", w: "#ffd84a" });
const GIVRE = M([".#.", "#w#", ".#."], { "#": "#9fd0ff", w: "#ffffff" });
const FLOCON6 = M(["...#...", "#..#..#", ".#.#.#.", "..#w#..", ".#.#.#.", "#..#..#", "...#..."], { "#": "#f6f1e3", w: "#9fd0ff" });
const GRIFFE = M(["..w#", ".w#.", "w#..", "#..."], { "#": "#3d2a14", w: "#f0c27a" });
const OS = M(["#....#", "######", "#wwww#", "#....#"], { "#": "#f6f1e3", w: "#ffffff" });
const CRANE = M([".###.", "#####", "#o#o#", "#####", ".#.#."], { "#": "#f6f1e3", o: "#070b1f" });
const PIECE_FINE = M([".####.", "#wwww#", "#w##+#", "#w##+#", "#++++#", ".xxxx."], { "#": "#ffd84a", w: "#fff8e0", "+": "#e0a81e", x: "#c98a00" });
const VIFS: [string, string, string][] = [["#ff5fd8", "#ffd0f2", "#a8328a"], ["#3fe0ff", "#d8f8ff", "#1f8fb0"], ["#ffd84a", "#fff8e0", "#c98a00"], ["#b98cff", "#eadcff", "#6b2fb3"], ["#ff9a2e", "#ffe0b0", "#c2571a"], ["#ff5a5a", "#ffd0d0", "#a81d2f"]];
const RUBANS = VIFS.map(([a, b, c]) => teint(RUBAN, { "#": a, w: b, x: c }));
const SERPENTINS = VIFS.map(([a, b]) => teint(SERPENTIN, { "#": a, w: b }));
const ASTRES = VIFS.map(([a, b]) => teint(ASTRE, { "#": a, w: b }));
const HABIT_SIMPLE: Habit = (_p, i) => ({ m: de([ETINCELLE, ASTRE, ECLAT], i) });
/** La fête de tous : rubans qui se tordent, serpentins et étoiles de toutes les couleurs (jamais de vert). */
const HABIT_DE_FETE: Habit = (_p, i) => ({ m: i % 3 === 0 ? de(ASTRES, i) : i % 3 === 1 ? de(RUBANS, i) : de(SERPENTINS, i) });
const HABITS: Record<string, Habit> = {
  cuisine: (p, i) => ({ m: p.pos ? de([VAPEUR, VAPEUR, MIETTE], i) : de([MIETTE, SAUCISSE, FROMAGE], i) }),
  armee: (_p, i) => ({ m: de([GRADE, FANION], i), fixe: i % 2 === 1 }),
  fanfare: (_p, i) => ({ m: de([CROCHE, NOTE2, ASTRE], i) }),
  forge: (p, i) => ({ m: p.pos ? de([ETINCELLE, ECLAT], i) : de([ETINCELLE, ETINCELLE, RIVET, ECLAT], i) }),
  fer: (_p, i) => ({ m: de([RIVET, ECLAT_FER, ETINCELLE_FER], i) }),
  bronze: (_p, i) => ({ m: de([ETINCELLE_BRONZE, RIVET_BRONZE, ECLAT_BRONZE], i) }),
  mer: (p, i) => (p.t === 8 ? { m: VAGUE, fixe: true } : { m: de([BULLE, GOUTTE2], i) }),
  fete: HABIT_DE_FETE,
  or: (_p, i) => ({ m: de([ASTRE, PIECE_FINE], i) }),
  plumes: (_p, i) => ({ m: de([DUVET, PLUME], i) }),
  introuvable: (_p, i) => ({ m: i % 6 ? BLOC2 : BLOC, fixe: true }),
  vache: (_p, i) => ({ m: de([TACHE, FLEUR, TACHE, CLOCHE], i) }),
  atomique: (p, i) => (p.tr ? { m: ETINCELLE } : { m: de([FUMEE, FLAMME, FUMEE], i), fixe: true }),
  fusee: (p, i) => (p.tr ? { m: teint(ASTRE, { "#": "#c3cbe0", w: "#ffffff" }) } : { m: de([FLAMME, FLAMME, FUMEE], i), fixe: true }),
  neige: () => ({ m: GIVRE, fixe: true }),
  sauvage: () => ({ m: GRIFFE, fixe: true }),
};
const HABIT_DU_VOL: Habit = (_p, i) => ({ m: de([OS, CRANE, PIECE_FINE], i) });
const HABIT_D_OR: Habit = (_p, i) => ({ m: de([ASTRE, PIECE_FINE, ASTRE], i) });

type Fabrique = (c: readonly string[], d: Demi) => { grains: Grain[]; fond?: Dessin[]; devant?: Dessin[]; duree?: number };
const TAU = Math.PI * 2;

const FAMILLES_3D: Record<string, Fabrique> = {
  // La vapeur monte en deux spirales autour de la carte, les miches et les louches tournent en manège.
  cuisine: (c) => {
    const g: Grain[] = [];
    for (let b = 0; b < 2; b++) for (let i = 0; i < 14; i++) {
      const a0 = b * Math.PI + i * 0.12;
      g.push(G({ n: i * 45, v: 1100, t: 8 - (i % 3), c: i % 2 ? "#f6f1e3" : c[1]!, a: 0.9, pos: (a, p) => { const r = 36 + 50 * a; p.x = r * Math.cos(a0 + 4.2 * a); p.z = r * Math.sin(a0 + 4.2 * a); p.y = 64 - 200 * a; } }));
    }
    for (let i = 0; i < 6; i++) g.push(G({ n: 60, v: 1500, t: 3.4, m: i % 2 ? MICHE : LOUCHE, pos: (a, p) => orbite(p, 108, (i * TAU) / 6 + 3.6 * doux(a / 1.5), 0.3, 0.08, 7 * Math.sin(5 * a + i)) }));
    g.push(...gerbe(10, c, { vit: 180, haut: true, sol: 78, t: 4 }));
    return { grains: g, fond: [lueur("255,170,60", 170)] };
  },
  // Les boucliers font cercle autour de la carte et se resserrent ; les lances arrivent du fond et filent vers le joueur.
  armee: (c) => {
    const g: Grain[] = [];
    for (let i = 0; i < 8; i++) g.push(G({ v: 1600, t: 3.6, m: BOUCLIER, pos: (a, p) => orbite(p, 126 - 44 * doux(a / 1.1), (i * TAU) / 8 + 2.6 * doux(a / 1.6), 0.34, 0, 0) }));
    for (let i = 0; i < 9; i++) {
      const x = al(-170, 170), y = al(-110, 90);
      g.push(G({ n: 120 + i * 70, v: 620, t: 6, c: de(c, i), tr: 7, pos: (a, p) => { p.x = x; p.y = y - 30 * a; p.z = 620 - 1500 * a; } }));
    }
    return { grains: g, fond: [lueur("168,176,106", 150)] };
  },
  // Les notes montent en spirale, trois ondes de son partent de la carte, de face, l'une après l'autre.
  fanfare: (c) => {
    const g: Grain[] = [];
    for (let i = 0; i < 10; i++) g.push(G({ n: i * 70, v: 1200, t: 3.2, m: i % 2 ? NOTE : NOTE2, pos: (a, p) => { const th = i * 0.9 + 3.4 * a, r = 82 + 26 * a; p.x = r * Math.cos(th); p.z = r * Math.sin(th); p.y = 70 - 170 * a + 6 * Math.sin(9 * a); } }));
    for (let o = 0; o < 3; o++) for (let i = 0; i < 22; i++) g.push(G({ n: 80 + o * 230, v: 800, t: 5, c: de(c, o), a: 0.85, pos: (a, p) => orbite(p, 46 + 190 * doux(a / 0.8), (i * TAU) / 22, 1.25, 0.12 * (o - 1), 0) }));
    return { grains: g, fond: [lueur("255,216,74", 170)] };
  },
  // Le marteau tombe sur la carte ; les étincelles giclent, retombent et rebondissent sur le sol, un cercle de chaleur s'étale.
  forge: (c) => {
    const g: Grain[] = [G({ v: 900, t: 5, m: MARTEAU, pos: (a, p) => { const u = Math.min(1, a / 0.22); p.x = 34; p.z = -70; p.y = a < 0.22 ? -210 + 140 * u * u : -70 - 46 * Math.sin(Math.min(1, (a - 0.22) / 0.5) * Math.PI) * 0.6; } })];
    g.push(...gerbe(42, c, { vit: 330, haut: true, n0: 220, sol: 82, tr: 4, t: 4, g: 760, y: -40, v: 1150 }));
    for (let i = 0; i < 26; i++) g.push(G({ n: 230, v: 900, t: 5, c: i % 2 ? "#ff9a2e" : "#ff5a1f", a: 0.85, pos: (a, p) => orbite(p, 30 + 210 * doux(a / 0.9), (i * TAU) / 26, 0.16, 0, 84) }));
    return { grains: g, fond: [lueur("255,140,40", 190, 200, 1100, 0.4)] };
  },
  // Trois anneaux de fer tournent autour de la carte comme un gyroscope ; quatre lames tombent et se plantent.
  fer: (c) => {
    const g: Grain[] = [];
    [[0.3, 0, 3.4], [1.15, 0.9, -2.8], [1.15, -0.9, 2.2]].forEach(([ix, iz, w], k) => {
      for (let i = 0; i < 14; i++) g.push(G({ v: 1500, t: i % 7 ? 5 : 8, c: i % 7 ? de(c, i + k) : "#f6f1e3", pos: (a, p) => orbite(p, 96, (i * TAU) / 14 + w! * a, ix!, iz!, 0) }));
    });
    for (let i = 0; i < 4; i++) { const x = -110 + i * 73, z = i % 2 ? 60 : -60; g.push(G({ n: 200 + i * 90, v: 1000, t: 3.4, m: EPEE, pos: (a, p) => { p.x = x; p.z = z; p.y = -240 + 310 * doux(a / 0.3); } })); }
    return { grains: g, fond: [lueur("195,203,224", 170)] };
  },
  // Le gong : des cercles de bronze partent de la carte et ondulent en profondeur, deux cloches se balancent d'avant en arrière.
  bronze: (c) => {
    const g: Grain[] = [];
    for (let o = 0; o < 4; o++) for (let i = 0; i < 20; i++) g.push(G({ n: o * 170, v: 1000, t: 6, c: de(c, o), a: 0.9, pos: (a, p) => { const r = 40 + 170 * doux(a / 1); orbite(p, r, (i * TAU) / 20 + 0.3 * a, 1.2, 0, 0); p.z += 70 * Math.sin(i * 0.9 - 7 * a); } }));
    for (let i = 0; i < 2; i++) g.push(G({ v: 1600, t: 5, m: CLOCHE, pos: (a, p) => { const s = Math.sin(4.2 * a + i * Math.PI); p.x = (i ? 1 : -1) * 104; p.y = -86 + 12 * Math.abs(s); p.z = 110 * s; } }));
    return { grains: g, fond: [lueur("201,138,60", 180)] };
  },
  // Une houle en relief passe sous la carte, devant et derrière ; des gouttes jaillissent, des bulles montent.
  mer: (c) => {
    const g: Grain[] = [];
    for (let r = 0; r < 5; r++) for (let i = 0; i < 15; i++) {
      const x = -175 + i * 25, z = -130 + r * 65;
      g.push(G({ v: 1650, t: 8, c: de(["#1f5fd6", "#3fe0ff", "#bfefff"], r + (i % 2)), a: 0.92, pos: (a, p) => { p.x = x; p.z = z; p.y = 66 + 22 * Math.sin(x * 0.045 + z * 0.02 - 7 * a) * doux(a / 0.3); } }));
    }
    g.push(...gerbe(16, c, { vit: 300, haut: true, g: 700, n0: 150, m: GOUTTE2, t: 3, y: 40 }));
    for (let i = 0; i < 5; i++) { const x0 = al(-150, 60), z = i % 2 ? 110 : -90, sens = i % 2 ? 1 : -1; g.push(G({ n: 150 + i * 160, v: 900, t: 3.4, m: sens > 0 ? POISSON : { l: POISSON.l.map((s) => [...s].reverse().join("")), p: POISSON.p }, pos: (a, p) => { const u = a / 0.9; p.x = x0 * sens - sens * 120 * u; p.z = z; p.y = 60 - 130 * Math.sin(Math.PI * u); } })); }
    for (let i = 0; i < 7; i++) { const x = al(-120, 120), z = al(-100, 140); g.push(G({ n: 200 + i * 90, v: 1100, t: 6, c: "#bfefff", a: 0.8, pos: (a, p) => { p.x = x + 10 * Math.sin(8 * a + i); p.z = z; p.y = 60 - 150 * a; } })); }
    return { grains: g, fond: [lueur("63,224,255", 180)] };
  },
  // Un bouquet en boule s'ouvre autour de la carte et retombe ; des ballons montent devant et derrière.
  fete: (c) => {
    const g: Grain[] = [];
    for (let i = 0; i < 40; i++) {
      const u = 1 - (2 * (i + 0.5)) / 40, k = Math.sqrt(1 - u * u), th = i * 2.39996;
      g.push(G({ n: 60, v: 1300, t: 6, c: de(c, i), tr: 4, pos: (a, p) => { const r = 170 * doux(a / 0.7); p.x = r * k * Math.cos(th + 0.8 * a); p.z = r * k * Math.sin(th + 0.8 * a); p.y = r * u + 90 * a * a; } }));
    }
    for (let i = 0; i < 8; i++) { const x = -150 + i * 43, z = i % 2 ? 130 : -110; g.push(G({ n: i * 60, v: 1500, t: 3.6, m: i % 2 ? BALLON : BALLON2, pos: (a, p) => { p.x = x + 12 * Math.sin(3 * a + i); p.z = z; p.y = 130 - 190 * a; } })); }
    return { grains: g, fond: [lueur("255,95,216", 180)] };
  },
  // Une fontaine de pièces qui tournent sur elles-mêmes, retombent et rebondissent ; des étoiles d'or tournent autour.
  or: () => {
    const g = gerbe(18, ["#ffd84a"], { vit: 360, haut: true, g: 820, sol: 84, m: PIECE_FINE, t: 2.4, spin: true, v: 1500, y: -20 });
    for (let i = 0; i < 9; i++) g.push(G({ n: i * 50, v: 1400, t: 2.6, m: ASTRE, pos: (a, p) => { orbite(p, 112, (i * TAU) / 9 - 2.6 * a, 0.45, -0.2, 0); p.a = 0.55 + 0.45 * Math.sin(5 * a + i); } }));
    for (let i = 0; i < 24; i++) g.push(G({ n: 150, v: 1000, t: 5, c: i % 2 ? "#ffd84a" : "#c98a00", pos: (a, p) => orbite(p, 40 + 150 * doux(a / 0.9), (i * TAU) / 24, 0.16, 0, 86) }));
    return { grains: g, fond: [lueur("255,216,74", 190, 0, 1400, 0.4)] };
  },
  // Les plumes tombent en se balançant d'avant en arrière ; un coup de vent monte en tourbillon.
  plumes: (c) => {
    const g: Grain[] = [];
    for (let i = 0; i < 12; i++) { const x = al(-130, 130), z = al(-60, 80), ph = al(0, TAU); g.push(G({ n: i * 40, v: 1600, t: 3.4, m: PLUME, pos: (a, p) => { p.x = x + 44 * Math.sin(2.4 * a + ph); p.z = z + 90 * Math.cos(2.4 * a + ph); p.y = -150 + 120 * a + 10 * Math.abs(Math.sin(2.4 * a + ph)); } })); }
    for (let i = 0; i < 20; i++) g.push(G({ n: i * 28, v: 800, t: 5, c: de(c, i), a: 0.8, tr: 3, pos: (a, p) => { const th = i * 0.5 + 7 * a, r = 110 - 60 * a; p.x = r * Math.cos(th); p.z = r * Math.sin(th); p.y = 80 - 260 * a; } }));
    return { grains: g, fond: [lueur("159,208,255", 170)] };
  },
  // La voix de la machine, en vert : un cube en fil de fer tourne autour de la carte, des crochets l'encadrent.
  introuvable: (_c, d) => {
    const g: Grain[] = [], S = 92, coins: [number, number, number][] = [];
    for (let i = 0; i < 8; i++) coins.push([i & 1 ? S : -S, i & 2 ? S : -S, i & 4 ? S : -S]);
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) {
      const A = coins[i]!, B = coins[i | b]!;
      for (let k = 0; k < 6; k++) {
        const u = k / 6, x0 = A[0] + (B[0] - A[0]) * u, y0 = A[1] + (B[1] - A[1]) * u, z0 = A[2] + (B[2] - A[2]) * u;
        g.push(G({ n: (i + k) * 14, v: 1500, t: k ? 5 : 8, c: k ? "#5cff7a" : "#c8ffd2", pos: (a, p) => { const ry = 2.2 * a, rx = 0.5 + 0.5 * a, x1 = x0 * Math.cos(ry) + z0 * Math.sin(ry), z1 = -x0 * Math.sin(ry) + z0 * Math.cos(ry); p.x = x1; p.y = y0 * Math.cos(rx) - z1 * Math.sin(rx); p.z = y0 * Math.sin(rx) + z1 * Math.cos(rx); } }));
      }
    }
    for (let i = 0; i < 2; i++) g.push(G({ v: 1400, t: 6, z: -30, m: i ? { l: CROCHET.l.map((x) => [...x].reverse().join("")), p: CROCHET.p } : CROCHET, pos: (a, p) => { p.x = (i ? 1 : -1) * (d.w + 70 - 44 * doux(a / 0.35)); p.y = 0; p.z = -30; } }));
    // Des lignes d'écran descendent sur la carte, et son contour se dédouble en glissant (jamais d'éclair).
    const lignes: Dessin = (gg, T, s) => {
      const a = cloche(T / 1300) * 0.3;
      gg.save(); gg.beginPath(); gg.rect(s.o.x - d.w - 14, s.o.y - d.h - 14, 2 * d.w + 28, 2 * d.h + 28); gg.clip();
      gg.fillStyle = `rgba(92,255,122,${a})`;
      for (let k = 0; k < 4; k++) { const y = s.o.y - d.h - 20 + (((T * 0.11 + k * 46) % (2 * d.h + 40))); gg.fillRect(s.o.x - d.w - 14, Math.round(y / 2) * 2, 2 * d.w + 28, 6); }
      gg.restore();
      const dx = Math.round(9 * Math.sin(T / 130) * cloche(T / 1200));
      gg.lineWidth = 3;
      gg.globalAlpha = cloche(T / 1200) * 0.8;
      gg.strokeStyle = "#5cff7a"; gg.strokeRect(s.o.x - d.w + dx, s.o.y - d.h, 2 * d.w, 2 * d.h);
      gg.strokeStyle = "#c8ffd2"; gg.strokeRect(s.o.x - d.w - dx, s.o.y - d.h + 3, 2 * d.w, 2 * d.h);
    };
    return { grains: g, fond: [lueur("92,255,122", 170, 0, 1300, 0.22)], devant: [lignes] };
  },
  // Les vaches tournent en manège autour de la carte en sautillant ; les taches noires et blanches s'envolent.
  vache: (c) => {
    const g: Grain[] = [];
    for (let i = 0; i < 6; i++) g.push(G({ v: 1600, t: 3.6, m: VACHE, pos: (a, p) => orbite(p, 118, (i * TAU) / 6 + 3 * doux(a / 1.6), 0.3, -0.06, -14 * Math.abs(Math.sin(7 * a + i))) }));
    for (let i = 0; i < 14; i++) { const th = al(0, TAU), el = al(-0.9, 0.9), v = al(90, 190); g.push(G({ n: 80 + i * 25, v: 1200, t: 9 + (i % 3) * 4, c: de(["#1a1a1a", "#f6f1e3", "#1a1a1a", "#ffb5c8"], i), pos: (a, p) => { const r = v * doux(a / 1.1); p.x = r * Math.cos(th) * Math.cos(el); p.z = r * Math.sin(th) * Math.cos(el); p.y = r * Math.sin(el) - 20 * a; } })); }
    void c;
    return { grains: g, fond: [lueur("255,181,200", 160)] };
  },
  // Trois électrons filent sur leurs orbites, une onde part au sol, une colonne de fumée monte et s'ouvre en chapeau.
  atomique: (c) => {
    const g: Grain[] = [];
    [[0.25, 0], [1.1, 1.05], [1.1, -1.05]].forEach(([ix, iz], k) => g.push(G({ v: 1700, t: 9, c: "#ffd84a", tr: 10, pos: (a, p) => orbite(p, 104, k * 2.1 + 8.5 * a, ix!, iz!, 0) })));
    for (let i = 0; i < 34; i++) g.push(G({ n: 320, v: 1100, t: 7, c: i % 2 ? "#ff9a2e" : "#ff5a1f", a: 0.9, pos: (a, p) => orbite(p, 30 + 290 * doux(a / 1), (i * TAU) / 34, 0.15, 0, 86) }));
    for (let i = 0; i < 44; i++) {
      const th = al(0, TAU), chapeau = i >= 16, r0 = al(4, 20), h = chapeau ? al(170, 215) : al(40, 190), ecart = chapeau ? al(40, 100) : 0;
      g.push(G({ n: 380 + (chapeau ? 250 : (h / 190) * 250) + al(0, 80), v: 1050, t: chapeau ? 11 : 8, c: de(chapeau ? ["#3d3d3d", "#ff9a2e", "#8a8a8a", "#ffd84a"] : ["#ff5a1f", "#ff9a2e", "#3d3d3d"], i), a: 0.92, pos: (a, p) => { const u = doux(a / 0.7), r = r0 + ecart * u; p.x = r * Math.cos(th + a); p.z = r * Math.sin(th + a); p.y = 80 - h * (chapeau ? 1 : u) - (chapeau ? 26 * u : 0) + (chapeau ? 22 * u * u * (r / 100) : 0); } }));
    }
    void c;
    return { grains: g, fond: [lueur("255,140,40", 240, 300, 1500, 0.42)], duree: 2100 };
  },
  // La fusée part de la carte, monte et fonce vers le joueur en laissant sa flamme ; les étoiles filent autour.
  fusee: (c) => {
    const chemin = (a: number): [number, number, number] => { const u = a * a; return [30 * Math.sin(3 * a), 40 - 330 * u, -30 - 300 * u]; };
    const g: Grain[] = [G({ v: 1250, t: 4.4, m: FUSEE, pos: (a, p) => { [p.x, p.y, p.z] = chemin(a); } })];
    for (let i = 0; i < 34; i++) { const n = 40 + i * 30, [x, y, z] = chemin(n / 1000); g.push(G({ n, v: 620, t: 7 - (i % 3), c: de(["#ff5a1f", "#ff9a2e", "#ffd84a", "#c3cbe0"], i), x: x + al(-5, 5), y: y + 22, z, vx: al(-40, 40), vy: al(90, 210), vz: al(-30, 60), g: 120, a: 0.92 })); }
    for (let i = 0; i < 18; i++) { const x = al(-240, 240), y = al(-170, 130); g.push(G({ n: i * 55, v: 560, t: 5, c: i % 3 ? "#c3cbe0" : "#9fd0ff", tr: 6, pos: (a, p) => { p.x = x; p.y = y + 60 * a; p.z = 640 - 1700 * a; } })); }
    void c;
    return { grains: g, fond: [lueur("255,154,46", 170)] };
  },
  // Un cristal de givre pousse en étoile et tourne lentement ; la neige tombe sur trois profondeurs.
  neige: (c) => {
    const g: Grain[] = [];
    for (let b = 0; b < 6; b++) for (let i = 1; i <= 7; i++) for (const cote of i === 4 || i === 6 ? [0, -1, 1] : [0]) {
      const ang = (b * TAU) / 6 + cote * 0.22, r = 26 + i * 15 - Math.abs(cote) * 6;
      g.push(G({ n: i * 55, v: 1500 - i * 55, t: cote ? 5 : 7, c: de(c, i + b), pos: (a, p) => { const ry = 0.9 * a; const x = r * Math.cos(ang); p.x = x * Math.cos(ry); p.z = -x * Math.sin(ry); p.y = r * Math.sin(ang); } }));
    }
    for (let i = 0; i < 24; i++) { const x = al(-210, 210), z = [-190, -40, 230][i % 3]!, y = al(-190, -40), ph = al(0, TAU); g.push(G({ n: i * 30, v: 1500, t: 2.6, m: FLOCON6, a: z > 0 ? 0.8 : 1, pos: (a, p) => { p.x = x + 16 * Math.sin(2.5 * a + ph); p.z = z; p.y = y + 130 * a; } })); }
    return { grains: g, fond: [lueur("159,208,255", 190)] };
  },
  // Trois coups de griffe barrent la carte, les feuilles tourbillonnent, des traces de pattes viennent vers le joueur.
  sauvage: (c, d) => {
    const g: Grain[] = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 13; i++) { const u = i / 12; g.push(G({ n: k * 90 + i * 14, v: 950 - i * 14, t: i > 1 && i < 11 ? 9 : 6, c: i % 4 === 0 ? "#f0c27a" : "#3d2a14", x: (0.9 - 1.8 * u) * d.w * 0.9 + (k - 1) * 30, y: (-1 + 2 * u) * d.h * 0.9, z: -50 })); }
    for (let i = 0; i < 14; i++) g.push(G({ n: i * 35, v: 1300, t: 3.4, m: FEUILLE, pos: (a, p) => { const th = i * 0.45 + 5 * a; orbite(p, 120 - 20 * a, th, 0.5, 0.25, 60 - 120 * a); } }));
    for (let i = 0; i < 5; i++) g.push(G({ n: 250 + i * 150, v: 800, t: 3.6, m: PATTE, x: (i % 2 ? 1 : -1) * 28 + 130, y: 88, z: 260 - i * 105 }));
    void c;
    return { grains: g, fond: [lueur("201,138,60", 160)] };
  },
};

/** Sans famille : des éclats partent de la carte en profondeur, vers le fond et vers le joueur, avec leur traînée. */
const ECLATS_PROFONDS: Fabrique = (c) => {
  const g = gerbe(26, c, { vit: 330, g: 60, tr: 5, t: 6, v: 900 });
  for (let i = 0; i < 20; i++) g.push(G({ n: 60, v: 800, t: 5, c: de(c, i), pos: (a, p) => orbite(p, 50 + 130 * doux(a / 0.8), (i * TAU) / 20 + a, 1.2, 0.2, 0) }));
  return { grains: g, fond: [lueur("255,216,74", 150, 0, 1100, 0.26)] };
};

/** Le doublé : deux contours d'or se détachent de la carte en pivotant, deux anneaux se croisent, des étincelles d'or. */
function double(d: Demi): { grains: Grain[]; devant: Dessin[] } {
  const g: Grain[] = [];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 18; i++) g.push(G({ n: 100, v: 1300, t: i % 6 ? 5 : 8, c: i % 2 ? "#ffd84a" : "#fff2b0", pos: (a, p) => orbite(p, 86 + 20 * doux(a), (i * TAU) / 18 + (k ? -3 : 3) * a, 0.7, k ? 0.6 : -0.6, 0) }));
  const cadres: Dessin = (gg, T, s) => {
    const u = T / 1100;
    if (u >= 1) return;
    const ecart = cloche(u) * (d.w * 1.7), th = cloche(u) * 1.1;
    for (const cote of [-1, 1]) {
      const pts = [[-d.w, -d.h], [d.w, -d.h], [d.w, d.h], [-d.w, d.h]].map(([x, y]) => { const z = -x! * Math.sin(th * cote) - 40 * cloche(u), k = F / (F + z); return [s.o.x + (x! * Math.cos(th) + cote * ecart) * k, s.o.y + y! * k] as const; });
      gg.globalAlpha = cloche(u) * 0.9;
      gg.lineJoin = "miter";
      for (const [w, col] of [[8, NUIT], [4, "#ffd84a"]] as const) { gg.lineWidth = w; gg.strokeStyle = col; gg.beginPath(); pts.forEach(([x, y], i) => (i ? gg.lineTo(Math.round(x), Math.round(y)) : gg.moveTo(Math.round(x), Math.round(y)))); gg.closePath(); gg.stroke(); }
    }
  };
  return { grains: g, devant: [cadres] };
}

/** La scène d'une carte dont le multiplicateur tombe : celle de sa famille, autour d'elle, devant et derrière. */
export function sceneDeCarte(famille: string | undefined, couleurs: readonly string[], centre: Pt, demi: Demi, estDouble: boolean): void {
  const x = (famille && FAMILLES_3D[famille] ? FAMILLES_3D[famille]! : ECLATS_PROFONDS)(couleurs, demi);
  const devant = [reflet(estDouble ? "255,232,140" : "255,246,214"), ...(x.devant ?? [])];
  let grains = x.grains;
  // Le doublé : ses grains à lui sont des étoiles d'or.
  if (estDouble) { const dd = double(demi); dd.grains.forEach((p, i) => { p.m = i % 3 ? ASTRE : PIECE_FINE; p.auto = true; p.spin = al(3, 7); p.ph = al(0, 6.28); }); grains = [...grains, ...dd.grains]; devant.push(...dd.devant); }
  scene(centre, demi, { grains, fond: [faisceaux(estDouble ? "255,216,74" : rvbDe(famille === "vache" ? "#ffb5c8" : famille === "introuvable" ? "#5cff7a" : couleurs[0] ?? "#ffd84a")), ...(x.fond ?? [])], devant, duree: x.duree, habit: (famille && HABITS[famille]) || HABIT_SIMPLE });
}

/** Le piège voleur : des mâchoires violettes se referment sur chaque carte volée, ses pièces filent en cloche vers le
    voleur en passant tout près du joueur. `vols` : le rectangle de la carte volée et le centre du voleur. */
export function sceneDuVol(o: Pt, vols: { de: DOMRect; vers: Pt }[]): void {
  const g: Grain[] = [];
  vols.forEach((v, k) => {
    const ax = v.de.left + v.de.width / 2 - o.x, ay = v.de.top + v.de.height / 2 - o.y, bx = v.vers.x - o.x, by = v.vers.y - o.y;
    for (let j = 0; j < 7; j++) g.push(G({ n: 420 + k * 60 + j * 75, v: 950, t: 2.4, m: PIECE_FINE, c: "#b98cff", tr: 5, spin: 9, pos: (a, p) => { const u = Math.min(1, a / 0.95), s = Math.sin(Math.PI * u); p.x = ax + (bx - ax) * u + 30 * s * (j % 2 ? 1 : -1); p.y = ay + (by - ay) * u - 70 * s; p.z = -250 * s; } }));
    g.push(...gerbe(8, ["#b98cff", "#6b2fb3", "#e6d4ff"], { vit: 190, n0: 260, x: ax, y: ay, t: 5, tr: 3, v: 700 }));
  });
  const machoires: Dessin = (gg, T) => {
    const ferme = T < 260 ? doux(T / 260) : T < 800 ? 1 : 1 - doux((T - 800) / 300);
    if (T > 1100) return;
    gg.globalAlpha = Math.min(1, T / 120) * (T > 800 ? 1 - (T - 800) / 300 : 1) * 0.92;
    for (const v of vols) {
      const r = v.de, dents = 5, l = r.width / dents, haut = Math.round(r.height * 0.3);
      for (const cote of [-1, 1]) {
        const base = cote < 0 ? r.top - 46 + (46 + r.height * 0.2) * ferme : r.bottom + 46 - (46 + r.height * 0.2) * ferme;
        for (const [marge, col] of [[3, NUIT], [0, "#6b2fb3"]] as const) {
          gg.fillStyle = col;
          gg.fillRect(Math.round(r.left - 6 - marge), Math.round(cote < 0 ? base - 12 - marge : base - marge), Math.round(r.width + 12 + 2 * marge), 12 + 2 * marge);
          for (let i = 0; i < dents; i++) for (let e = 0; e < 4; e++) {
            const w = l * (1 - e / 4) - 4, x = r.left + i * l + (l - w) / 2, y = cote < 0 ? base + (e * haut) / 4 : base - ((e + 1) * haut) / 4;
            gg.fillRect(Math.round(x - marge), Math.round(y - marge), Math.round(w + 2 * marge), Math.round(haut / 4 + 2 * marge));
          }
        }
        gg.fillStyle = "#e6d4ff";
        for (let i = 0; i < dents; i++) gg.fillRect(Math.round(r.left + i * l + l / 2 - 3), Math.round(cote < 0 ? base + haut - 6 : base - haut), 6, 6);
      }
    }
  };
  scene(o, null, { grains: g, fond: [lueur("185,140,255", 260, 0, 1500, 0.3)], devant: [machoires], duree: 1900, habit: HABIT_DU_VOL });
}

/** Le gros combo : un, deux ou trois bouquets en boule qui s'ouvrent en profondeur, et une couronne qui s'étale. */
export function sceneDuCombo(o: Pt, niveau: number): void {
  const c = ["#ff5fd8", "#3fe0ff", "#ffd84a", "#b98cff", "#ff9a2e", "#ff5a5a"], g: Grain[] = [];
  const boules = [[0, 0, 0, 0], [-230, -30, 120, 260], [230, -40, -90, 480]].slice(0, niveau);
  boules.forEach(([cx, cy, cz, n0], b) => {
    const N = niveau === 3 ? 34 : 40;
    for (let i = 0; i < N; i++) {
      const u = 1 - (2 * (i + 0.5)) / N, k = Math.sqrt(1 - u * u), th = i * 2.39996;
      g.push(G({ n: n0!, v: 1250, t: 7, c: de(c, i + b), tr: 4, pos: (a, p) => { const r = (150 + 40 * niveau) * doux(a / 0.75); p.x = cx! + r * k * Math.cos(th + a); p.z = cz! + r * k * Math.sin(th + a); p.y = cy! + r * u + 110 * a * a; } }));
    }
  });
  for (let i = 0; i < 30; i++) g.push(G({ n: 100, v: 1100, t: 6, c: de(["#ffd84a", "#ff9a2e"], i), pos: (a, p) => orbite(p, 60 + (200 + 60 * niveau) * doux(a / 1), (i * TAU) / 30 + 0.6 * a, 0.22, 0, 60) }));
  scene(o, null, { grains: g, fond: [lueur("255,216,74", 240 + 40 * niveau, 0, 1500, 0.2 + 0.06 * niveau)], duree: 2000, habit: (p, i) => (p.tr ? HABIT_DE_FETE(p, i) : HABIT_D_OR(p, i)) });
}

/** La victoire : deux fontaines de pièces et d'étoiles des deux côtés, qui retombent et rebondissent. */
export function sceneDeVictoire(o: Pt): void {
  const g: Grain[] = [];
  for (const cote of [-1, 1]) {
    g.push(...gerbe(14, ["#ffd84a"], { vit: 420, haut: true, g: 700, sol: 150, m: PIECE_FINE, t: 2.4, spin: true, v: 1700, x: cote * 280, y: 60 }));
    g.push(...gerbe(26, ["#ff5fd8", "#3fe0ff", "#ffd84a", "#b98cff", "#ff9a2e"], { vit: 380, haut: true, g: 560, tr: 4, t: 6, v: 1500, x: cote * 280, y: 60, n0: 120 }));
    for (let i = 0; i < 6; i++) g.push(G({ n: 200 + i * 80, v: 1300, t: 3, m: ASTRE, pos: (a, p) => { orbite(p, 90, i + 3 * a, 0.5, cote * 0.3, -60 - 80 * a); p.x += cote * 280; } }));
  }
  scene(o, null, { grains: g, fond: [lueur("255,216,74", 320, 0, 1700, 0.26)], duree: 2100, habit: HABIT_DE_FETE });
}

/** La carte pivote vers le joueur, en relief : chaque famille a sa manière de bouger. */
export function pivot(el: HTMLElement, maniere: string, fort: boolean): void {
  if (sansMouvement()) return;
  const P = "perspective(620px) ";
  const z = fort ? 110 : 80;
  const images: Record<string, Keyframe[]> = {
    tourne: [
      { transform: P + "translateZ(0) rotateY(0) rotateX(0)" },
      { transform: P + `translateZ(${z}px) rotateY(-32deg) rotateX(10deg)`, offset: 0.24 },
      { transform: P + `translateZ(${z * 0.8}px) rotateY(24deg) rotateX(-6deg)`, offset: 0.52 },
      { transform: P + "translateZ(24px) rotateY(-8deg) rotateX(2deg)", offset: 0.78 },
      { transform: P + "translateZ(0) rotateY(0) rotateX(0)" },
    ],
    tour: [
      { transform: P + "translateZ(0) rotateY(0)" },
      { transform: P + `translateZ(${z}px) rotateY(180deg) rotateX(8deg)`, offset: 0.4 },
      { transform: P + `translateZ(${z}px) rotateY(360deg) rotateX(-6deg)`, offset: 0.72 },
      { transform: P + "translateZ(0) rotateY(360deg)" },
    ],
    frappe: [
      { transform: P + "translateZ(0) rotateX(0) scale(1,1)" },
      { transform: P + `translateZ(${z}px) rotateX(26deg) scale(1,1)`, offset: 0.2 },
      { transform: P + "translateZ(-30px) rotateX(-14deg) scale(1.12,.86)", offset: 0.36 },
      { transform: P + "translateZ(30px) rotateX(8deg) scale(.97,1.05)", offset: 0.6 },
      { transform: P + "translateZ(0) rotateX(0) scale(1,1)" },
    ],
    monte: [
      { transform: P + "translate3d(0,0,0) rotateX(0)" },
      { transform: P + `translate3d(0,-26px,${z}px) rotateX(24deg) rotateZ(-4deg)`, offset: 0.3 },
      { transform: P + `translate3d(0,-18px,${z * 0.7}px) rotateX(-10deg) rotateZ(4deg)`, offset: 0.62 },
      { transform: P + "translate3d(0,0,0) rotateX(0)" },
    ],
    frisson: [
      { transform: P + "translateZ(0) rotateZ(0)" },
      { transform: P + `translateZ(${z * 0.7}px) rotateZ(-5deg) rotateY(-14deg)`, offset: 0.2 },
      { transform: P + `translateZ(${z * 0.7}px) rotateZ(5deg) rotateY(10deg)`, offset: 0.4 },
      { transform: P + `translateZ(${z * 0.6}px) rotateZ(-4deg) rotateY(-8deg)`, offset: 0.6 },
      { transform: P + "translateZ(20px) rotateZ(3deg)", offset: 0.8 },
      { transform: P + "translateZ(0) rotateZ(0)" },
    ],
    bug: [
      { transform: P + "translateZ(0) skewX(0) rotateY(0)" },
      { transform: P + `translateZ(${z}px) skewX(-10deg) rotateY(-26deg)`, offset: 0.25 },
      { transform: P + `translateZ(${z}px) skewX(8deg) rotateY(20deg)`, offset: 0.5 },
      { transform: P + "translateZ(30px) skewX(-4deg) rotateY(-8deg)", offset: 0.75 },
      { transform: P + "translateZ(0) skewX(0) rotateY(0)" },
    ],
  };
  const carte = (el.querySelector(".cc-carte") ?? el) as HTMLElement;
  const avant = el.style.zIndex;
  el.style.zIndex = "45";
  const a = carte.animate(images[maniere] ?? images["tourne"]!, { duration: maniere === "tour" ? 900 : 760, easing: "cubic-bezier(.3,.9,.4,1)" });
  a.onfinish = a.oncancel = () => { el.style.zIndex = avant; };
}

/** Les braises des gros combos : de petites flammes et des étincelles qui montent du score en se balançant. */
export function sceneDesFlammes(o: Pt, intensite: number): void {
  const g: Grain[] = [];
  for (let i = 0; i < 18 * intensite; i++) { const x = al(-140, 140), z = al(-120, 160), ph = al(0, 6.28); g.push(G({ n: i * (1200 / (18 * intensite)), v: 1000, t: 5 + (i % 3), pos: (a, p) => { p.x = x + 12 * Math.sin(5 * a + ph); p.z = z; p.y = 50 - 170 * a; } })); }
  scene(o, null, { grains: g, duree: 2300, habit: (_p, i) => (i % 3 ? { m: FLAMME, fixe: true } : { m: ETINCELLE }) });
}
