/* Les cinématiques « Encre et éclats » de « La main de Gaulois » (29 novembre 2026, maquette choisie par le pilote) : le
   moteur. Le vrai Gaulois de « Mon Gaulois » (gaulois.ts), ses vrais gestes d'armes (gestes-armes.ts), l'écriture frappée,
   le vrai mur de l'arène (arene.ts), les cartes au dessin de leur objet pour une toile seule (le GIF de l'annonce ; sur le site, les vraies cartes et leur holo sont posées par-dessus la toile, cartes.tsx). Tout se calcule depuis l'instant du plan : rien
   ne s'accumule d'une image à l'autre. Les pixels restent nets (échelles posées sans lissage). Rien ne change une valeur. */
import {
  casesDuGaulois, changerObjet, couleursDeBase, modeleDuGaulois, vignetteDeLObjet, OBJETS, GAULOIS_LARGEUR as GL, type Tenue, type Emplacement,
} from "../../../../../supabase/functions/code-discord/gaulois";
import { imageDeLaPose, poseDuGeste, preparerLesDessins, POSE_DE_REPOS, MILIEU_DU_GAULOIS, MARGES, type DessinsDuGaulois, type Geste, type Pose } from "../../../../lib/jeu/gestes-armes";
import { ecrireFrappe, largeurFrappee, type ReliefFrappe } from "../../../../lib/jeu/ecriture";
import { rouelle, REBORDS, CONTOURS, rareteDeLaCarte } from "../../../../lib/jeu/carte-du-cosmetique";
import type { Planche } from "../../../../lib/jeu/planche";
import { decorDeLArene } from "../arene";

export const W = 1280, H = 720, BAS = 4, FW = W / BAS, FH = H / BAS;
export const NUIT = "#070b1f";
/** Les pieds du Gaulois dans l'image d'une pose : sa rangée 61, plus la marge du haut. */
const PIEDS = MARGES.haut + 62;

// ---------------------------------------------------------------------------------------------------------------- calculs
export const borne = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const doux = (t: number): number => { const k = borne(t); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
export const sortie = (t: number): number => 1 - Math.pow(1 - borne(t), 3);
export const entree = (t: number): number => Math.pow(borne(t), 3);
export const rebond = (t: number): number => { const k = borne(t), c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
export const part = (T: number, a: number, b: number): number => borne((T - a) / (b - a));
export const cloche = (u: number): number => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u));
/** Un hasard fixé par sa graine : la même image à chaque fois. */
export function hasard(graine: number): () => number {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Une suite de clés [instant, valeur], adoucie entre deux clés. */
export function cles(T: number, k: readonly (readonly [number, number])[], f: (u: number) => number = doux): number {
  if (T <= k[0]![0]) return k[0]![1];
  for (let i = 1; i < k.length; i++) { const [t1, v1] = k[i]!; const [t0, v0] = k[i - 1]!; if (T < t1) return mix(v0, v1, f((T - t0) / (t1 - t0))); }
  return k[k.length - 1]![1];
}
const RVB = new Map<string, [number, number, number]>();
export function rvb(h: string): [number, number, number] {
  let v = RVB.get(h);
  if (!v) { const n = parseInt(h.slice(1, 7), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; RVB.set(h, v); }
  return v;
}

// ---------------------------------------------------------------------------------------------------------------- toiles
export function toile(w: number, h: number): HTMLCanvasElement { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
export const ctx2 = (c: HTMLCanvasElement): CanvasRenderingContext2D => { const g = c.getContext("2d")!; g.imageSmoothingEnabled = false; return g; };
export function toileDeCases(cases: readonly (string | null)[], w: number, h: number): HTMLCanvasElement {
  const c = toile(w, h), g = ctx2(c), im = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = cases[i]; if (!v) continue; const [r, gg, b] = rvb(v); im.data[i * 4] = r; im.data[i * 4 + 1] = gg; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}
export function toileDePlanche(p: Planche): HTMLCanvasElement {
  const c = toile(p.width, p.height);
  ctx2(c).putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c;
}
const TEINTES = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
function deLaTeinte(src: HTMLCanvasElement, cle: string, faire: (g: CanvasRenderingContext2D, c: HTMLCanvasElement) => void): HTMLCanvasElement {
  let m = TEINTES.get(src); if (!m) { m = new Map(); TEINTES.set(src, m); }
  let c = m.get(cle);
  if (!c) { c = toile(src.width, src.height); const g = ctx2(c); g.drawImage(src, 0, 0); faire(g, c); m.set(cle, c); }
  return c;
}
/** La silhouette d'une toile, d'une seule couleur. */
export const teinte = (src: HTMLCanvasElement, coul: string): HTMLCanvasElement => deLaTeinte(src, "t" + coul, (g, c) => { g.globalCompositeOperation = "source-in"; g.fillStyle = coul; g.fillRect(0, 0, c.width, c.height); });
/** Une toile voilée d'une couleur par-dessus, sans toucher au vide. */
export const voilee = (src: HTMLCanvasElement, voile: string): HTMLCanvasElement => deLaTeinte(src, "v" + voile, (g, c) => { g.globalCompositeOperation = "source-atop"; g.fillStyle = voile; g.fillRect(0, 0, c.width, c.height); });

// ---------------------------------------------------------------------------------------------------------------- le Gaulois
export type Variante = "repos" | "ko";
type Jeu = Record<Variante, { d: DessinsDuGaulois; id: string }>;
export interface GauloisDuFilm { tenue: Tenue; dessins: Jeu; arme: string }
let numero = 0;
/** La peinture de guède de la cinématique : une bande bleue sur les yeux et des coulures, posée seulement sur la peau. */
export function peindre(cases: readonly (string | null)[], tenue: Tenue): (string | null)[] {
  const c = couleursDeBase(tenue);
  const peau = new Set([c["s"], c["S"], c["t"], c["T"]].filter(Boolean));
  const out = cases.slice();
  const p = (x: number, y: number, coul: string): void => { const i = y * GL + x; if (out[i] && peau.has(out[i]!)) out[i] = coul; };
  for (let y = 19; y <= 22; y++) for (let x = 11; x <= 36; x++) p(x, y, y === 19 ? "#4f86e8" : y === 22 ? "#1f4278" : "#2f5fa8");
  for (const [x, y] of [[14, 23], [14, 24], [16, 23], [31, 23], [33, 23], [33, 24]] as const) p(x, y, "#1f4278");
  return out;
}
/** Les dessins d'un Gaulois pour la cinématique : au repos et les yeux fermés ; peint de guède si demandé (pas un Gaulois unique). */
export function gauloisDuFilm(tenue: Tenue, peinture = false): GauloisDuFilm {
  const arme = tenue["arme"] ?? "aucune";
  const sans = changerObjet(tenue, "arme", "aucune");
  const objet = arme !== "aucune" ? casesDuGaulois(tenue, { seulement: ["arme"] }) : null;
  const unique = !!modeleDuGaulois(tenue);
  const fait = (corps: (string | null)[]): { d: DessinsDuGaulois; id: string } => ({ d: preparerLesDessins(peinture && !unique ? peindre(corps, tenue) : corps, objet, couleursDeBase(tenue), !unique), id: "c" + numero++ });
  return { tenue, arme, dessins: { repos: fait(casesDuGaulois(sans)), ko: fait(casesDuGaulois(sans, { yeuxFermes: true })) } };
}

// ---------------------------------------------------------------------------------------------------------------- la scène
export interface Camera { x: number; y: number; z: number }
export interface EtatDuGaulois {
  x: number; y?: number; face: 1 | -1;
  geste?: Geste | null; tg?: number; pose?: Pose; variante?: Variante;
  /** Penché autour des pieds, en radians (positif : vers l'adversaire). */
  penche?: number; alpha?: number; elan?: number;
  /** Lumière de bord côté adversaire et côté dos ; silhouette d'une couleur ; voile ; cerne tout autour. */
  bord?: string | null; dos?: string | null; encre?: string | null; voile?: string | null; cerneTout?: string;
  ombre?: number; sol?: number;
}
const POSES = new Map<string, HTMLCanvasElement>();
function imageDePose(v: { d: DessinsDuGaulois; id: string }, p: Pose): HTMLCanvasElement {
  const cle = `${v.id}|${p.bras}|${p.tete.x},${p.tete.y}|${p.buste.x},${p.buste.y}|${p.objet.x},${p.objet.y},${p.objet.angle},${p.objet.glisse},${p.objet.visible ? 1 : 0},${p.objet.derriere ? 1 : 0}|${p.traine}`;
  let c = POSES.get(cle);
  if (!c) {
    const im = imageDeLaPose(v.d, p);
    c = toileDeCases(im.cases, im.largeur, im.hauteur);
    if (POSES.size > 600) POSES.clear();
    POSES.set(cle, c);
  }
  return c;
}
const poseDe = (g: GauloisDuFilm, e: EtatDuGaulois): Pose => (e.pose ? e.pose : e.geste && e.tg !== undefined ? poseDuGeste(e.geste, e.tg, { arme: g.arme }) : POSE_DE_REPOS);

export class Rendu {
  readonly g: CanvasRenderingContext2D;
  readonly fx: CanvasRenderingContext2D;
  cam: Camera = { x: 0, y: -40, z: 3 };
  secousse = { x: 0, y: 0 };
  constructor(readonly toile: HTMLCanvasElement, readonly toileFx: HTMLCanvasElement) { this.g = ctx2(toile); this.fx = ctx2(toileFx); }
  sx(wx: number): number { return (wx - this.cam.x) * this.cam.z + W / 2 + this.secousse.x; }
  sy(wy: number): number { return (wy - this.cam.y) * this.cam.z + H / 2 + this.secousse.y; }
  /** La caméra qui met le point (wx, wy) du monde au point (px, py) de l'écran. */
  viser(wx: number, wy: number, z: number, px = W / 2, py = H / 2): void { this.cam = { x: wx - (px - W / 2) / z, y: wy - (py - H / 2) / z, z }; }
  /** Une secousse qui s'amortit en `duree` millisecondes. */
  secouer(T: number, t0: number, force: number, duree = 420): void {
    const u = (T - t0) / duree;
    if (u < 0 || u > 1) return;
    const a = force * (1 - u) * (1 - u);
    this.secousse.x += Math.sin(u * 47) * a; this.secousse.y += Math.cos(u * 39) * a * 0.7;
  }
  /** Le calque en gros pixels posé sur l'image, puis vidé. */
  aplatir(): void { this.g.drawImage(this.toileFx, 0, 0, W, H); this.fx.clearRect(0, 0, FW, FH); }
  /** Les coordonnées du monde deviennent celles de l'écran. */
  ecran(): void { this.cam = { x: W / 2, y: H / 2, z: 1 }; this.secousse = { x: 0, y: 0 }; }

  /** Un Gaulois : son ombre couchée, ses fantômes, sa lumière de bord, puis lui. */
  gaulois(g: GauloisDuFilm, e: EtatDuGaulois, T: number, fantomes?: { etat: (T: number) => EtatDuGaulois; n: number; pas: number; coul: string }): void {
    const ctx = this.g, z = this.cam.z;
    const pose = poseDe(g, e);
    const img = imageDePose(g.dessins[e.variante ?? "repos"], pose);
    const x = e.x + e.face * pose.elan * (e.elan ?? 12), y = (e.y ?? 0) + pose.saut, a = e.alpha ?? 1;
    if (fantomes) for (let k = fantomes.n; k >= 1; k--) {
      const ef = fantomes.etat(T - k * fantomes.pas), pf = poseDe(g, ef);
      ctx.save(); ctx.globalAlpha = (1 - k / (fantomes.n + 1)) * 0.42 * a;
      this.poser(teinte(imageDePose(g.dessins[ef.variante ?? "repos"], pf), fantomes.coul), ef.x + ef.face * pf.elan * (ef.elan ?? 12), (ef.y ?? 0) + pf.saut, ef.face, ef.penche ?? 0);
      ctx.restore();
    }
    if ((e.ombre ?? 0.32) > 0) {
      ctx.save();
      ctx.globalAlpha = (e.ombre ?? 0.32) * a * borne(1 + y / 60);
      ctx.translate(Math.round(this.sx(x)), Math.round(this.sy(e.sol ?? 0)));
      ctx.transform(e.face * z, 0, -0.9 * z, -0.24 * z, 0, 0);
      ctx.drawImage(teinte(img, NUIT), -MILIEU_DU_GAULOIS, -PIEDS);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(Math.round(this.sx(x)), Math.round(this.sy(y)));
    if (e.penche) ctx.rotate(e.penche * e.face);
    ctx.scale(e.face * z, z);
    const ox = -MILIEU_DU_GAULOIS, oy = -PIEDS;
    if (e.cerneTout) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) ctx.drawImage(teinte(img, e.cerneTout), ox + dx, oy + dy);
    if (e.bord) { ctx.drawImage(teinte(img, e.bord), ox + 1, oy); ctx.drawImage(teinte(img, e.bord), ox + 1, oy - 1); }
    if (e.dos) ctx.drawImage(teinte(img, e.dos), ox - 1, oy);
    ctx.drawImage(e.encre ? teinte(img, e.encre) : e.voile ? voilee(img, e.voile) : img, ox, oy);
    ctx.restore();
  }
  private poser(c: HTMLCanvasElement, x: number, y: number, face: number, penche: number): void {
    const ctx = this.g, z = this.cam.z;
    ctx.save();
    ctx.translate(Math.round(this.sx(x)), Math.round(this.sy(y)));
    if (penche) ctx.rotate(penche * face);
    ctx.scale(face * z, z);
    ctx.drawImage(c, -MILIEU_DU_GAULOIS, -PIEDS);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------------------------- l'écriture
const MOTS = new Map<string, HTMLCanvasElement>();
export function mot(texte: string, coul: string, relief: ReliefFrappe = "cerne"): HTMLCanvasElement {
  const cle = `${texte}|${coul}|${relief}`;
  let c = MOTS.get(cle);
  if (!c) { c = toileDePlanche(ecrireFrappe(texte, coul, relief)); MOTS.set(cle, c); }
  return c;
}
/** Un mot à `k` pixels par case, posé sur (x, y) selon `ancre` (0 : à gauche, 0,5 : au milieu, 1 : à droite). */
export function ecrireA(ctx: CanvasRenderingContext2D, texte: string, coul: string, x: number, y: number, k: number, o: { relief?: ReliefFrappe; alpha?: number; echelle?: number; rot?: number; ancre?: number } = {}): { l: number; h: number } {
  const c = mot(texte, coul, o.relief ?? "cerne");
  const s = k * (o.echelle ?? 1), l = c.width * s, h = c.height * s;
  if ((o.alpha ?? 1) <= 0.001) return { l, h };
  ctx.save(); ctx.globalAlpha = borne(o.alpha ?? 1);
  ctx.translate(Math.round(x), Math.round(y)); if (o.rot) ctx.rotate(o.rot);
  ctx.drawImage(c, Math.round(-l * (o.ancre ?? 0.5)), Math.round(-h / 2), Math.round(l), Math.round(h));
  ctx.restore();
  return { l, h };
}
/** Un mot lettre par lettre, chaque lettre avec sa part du temps. */
export function ecrireLettres(ctx: CanvasRenderingContext2D, texte: string, coul: string, x: number, y: number, k: number, u: (i: number) => { alpha: number; dy: number }): void {
  const lettres = [...texte], total = largeurFrappee(texte) * k;
  for (let i = 0; i < lettres.length; i++) {
    const l = lettres[i]!; if (l === " ") continue;
    const v = u(i); if (v.alpha <= 0) continue;
    const avant = largeurFrappee(lettres.slice(0, i + 1).join("")) - largeurFrappee(l), c = mot(l, coul);
    ctx.save(); ctx.globalAlpha = borne(v.alpha);
    ctx.drawImage(c, Math.round(x - total / 2 + avant * k), Math.round(y - (c.height * k) / 2 + v.dy), Math.round(c.width * k), Math.round(c.height * k));
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------------------------- éclats
export interface Gerbe { t0: number; x: number; y: number; n: number; couleurs: readonly string[]; vit: number; g?: number; vie: number; taille: number; graine: number; angle?: number; ouvert?: number; sol?: number; tourne?: boolean; frein?: number }
/** Des morceaux de pixels lancés d'un point du monde, calculés d'après l'instant. */
export function gerbe(r: Rendu, e: Gerbe, T: number): void {
  const a = (T - e.t0) / 1000; if (a < 0 || a * 1000 > e.vie * 1.25) return;
  const h = hasard(e.graine), ctx = r.g, z = r.cam.z;
  for (let i = 0; i < e.n; i++) {
    const ang = (e.angle ?? 0) + (h() - 0.5) * (e.ouvert ?? Math.PI * 2), v = e.vit * (0.35 + h() * 0.85), vie = (e.vie * (0.6 + h() * 0.5)) / 1000;
    const t = Math.min(a, vie), fr = e.frein ?? 0, k = fr ? (1 - Math.exp(-fr * t)) / fr : t;
    const x = e.x + Math.cos(ang) * v * k; let y = e.y + Math.sin(ang) * v * k + 0.5 * (e.g ?? 260) * t * t;
    if (e.sol !== undefined && y > e.sol) y = e.sol;
    const vu = 1 - a / vie, s0 = h(), c = e.couleurs[i % e.couleurs.length]!, sens = h();
    if (vu <= 0) continue;
    const s = Math.max(1, Math.round((e.taille * (0.6 + s0 * 0.7) * (0.4 + 0.6 * vu) * z) / 3));
    const px = Math.round(r.sx(x)), py = Math.round(r.sy(y));
    ctx.save();
    if (e.tourne) { ctx.translate(px, py); ctx.rotate(a * (6 + sens * 8) * (sens < 0.5 ? -1 : 1)); ctx.translate(-px, -py); }
    ctx.fillStyle = NUIT; ctx.fillRect(px - s / 2 - 2, py - s / 2 - 2, s + 4, s + 4);
    ctx.fillStyle = c; ctx.fillRect(px - s / 2, py - s / 2, s, s);
    ctx.restore();
  }
}
/** Un anneau de cases qui s'élargit, couché de `plat` (1 : rond, 0,25 : sur le sol). */
export function anneau(r: Rendu, x: number, y: number, t0: number, T: number, o: { duree: number; rayon: number; coul: string; plat?: number; ep?: number; n?: number }): void {
  const u = (T - t0) / o.duree; if (u < 0 || u > 1) return;
  const ctx = r.g, R = o.rayon * sortie(u), n = o.n ?? 48, s = Math.max(2, Math.round((o.ep ?? 2) * r.cam.z * (1 - u * 0.6)));
  ctx.save(); ctx.globalAlpha = 1 - u;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, px = Math.round(r.sx(x + Math.cos(a) * R)), py = Math.round(r.sy(y + Math.sin(a) * R * (o.plat ?? 1))); ctx.fillStyle = NUIT; ctx.fillRect(px - s / 2 - 2, py - s / 2 - 2, s + 4, s + 4); ctx.fillStyle = o.coul; ctx.fillRect(px - s / 2, py - s / 2, s, s); }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------- calque en gros pixels
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
/** Des traits de vitesse qui convergent vers (cx, cy) ; `vit` négatif, ils glissent vers l'extérieur. */
export function traitsDeVitesse(fx: CanvasRenderingContext2D, cx: number, cy: number, T: number, o: { n: number; coul: string; r0: number; graine: number; vit?: number; epaisseur?: number; alpha?: number }): void {
  const h = hasard(o.graine);
  fx.save(); fx.fillStyle = o.coul; fx.globalAlpha = o.alpha ?? 1;
  for (let i = 0; i < o.n; i++) {
    const a = h() * Math.PI * 2, ph = h(), l = 30 + h() * 90, ep = (o.epaisseur ?? 1.6) * (0.5 + h());
    const r = o.r0 + ((((ph * 400 + T * (o.vit ?? 0.25)) % 220) + 220) % 220);
    const x0 = cx + Math.cos(a) * (r + l), y0 = cy + Math.sin(a) * (r + l), x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r;
    const nx = -Math.sin(a) * ep, ny = Math.cos(a) * ep;
    fx.beginPath(); fx.moveTo(x0 + nx, y0 + ny); fx.lineTo(x0 - nx, y0 - ny); fx.lineTo(x1, y1); fx.closePath(); fx.fill();
  }
  fx.restore();
}
/** Des rayons autour de (cx, cy), tournés de `rot`. */
export function rayons(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: number, rot: number, coul: string, alpha: number, R = 2000, plein = 0.5): void {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = coul; ctx.beginPath();
  const p = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) { const a = rot + i * p; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a + p * plein) * R, cy + Math.sin(a + p * plein) * R); ctx.closePath(); }
  ctx.fill(); ctx.restore();
}
let toileTrame: HTMLCanvasElement | null = null;
/** Une trame de points (Bayer) sur le calque en gros pixels : la part couverte suit `f(x, y)`, de 0 à 1. */
export function trame(fx: CanvasRenderingContext2D, coul: string, f: (x: number, y: number) => number, alpha = 1): void {
  toileTrame ??= toile(FW, FH);
  const g = ctx2(toileTrame), im = g.createImageData(FW, FH), d = im.data, [r, gg, b] = rvb(coul);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const v = f(x, y);
    if (v > 0 && BAYER[(y & 3) * 4 + (x & 3)]! / 16 < v) { const i = (y * FW + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  fx.save(); fx.globalAlpha = alpha; fx.drawImage(toileTrame, 0, 0); fx.restore();
}

// ---------------------------------------------------------------------------------------------------------------- l'arène à l'encre
let decorEncre: HTMLCanvasElement | null = null;
/** Le mur de l'arène passé à l'encre : papier, gris bleu tramé, encre ; le rouge et le bleu des étendards gardés. */
export function decorALEncre(): HTMLCanvasElement {
  if (decorEncre) return decorEncre;
  const p = decorDeLArene(), c = toile(p.width, p.height), g = ctx2(c), o = g.createImageData(p.width, p.height), d = p.data;
  const P = rvb("#f6f1e3"), G = rvb("#b9c3dc"), K = rvb(NUIT), R = rvb("#e0263a"), B = rvb("#2f6bff");
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const i = (y * p.width + x) * 4, r = d[i]!, gg = d[i + 1]!, b = d[i + 2]!;
    const L = (0.3 * r + 0.59 * gg + 0.11 * b) / 255, sat = Math.max(r, gg, b) - Math.min(r, gg, b), seuil = BAYER[(y & 3) * 4 + (x & 3)]! / 16;
    let q = L > 0.82 ? P : L > 0.62 ? (seuil < (L - 0.62) / 0.2 ? P : G) : L > 0.36 ? (seuil < (L - 0.36) / 0.26 ? G : K) : K;
    if (sat > 90 && r > gg + 60 && r > b + 40) q = L > 0.5 || seuil < 0.5 ? R : K;
    if (sat > 90 && b > r + 50) q = L > 0.45 || seuil < 0.5 ? B : K;
    o.data[i] = q[0]; o.data[i + 1] = q[1]; o.data[i + 2] = q[2]; o.data[i + 3] = 255;
  }
  g.putImageData(o, 0, 0);
  return (decorEncre = c);
}
/** Le mur, en parallaxe, posé sur l'horizon et répété de côté, coiffé de créneaux. */
export function mur(r: Rendu, c: HTMLCanvasElement, k: number, hauteur: number, pierre: string, joint: string): void {
  const ctx = r.g, z = r.cam.z * k, horizon = r.sy(-4), ox = W / 2 - r.cam.x * z + r.secousse.x;
  const w = c.width * z, h = hauteur * z, y0 = horizon - h;
  for (let i = Math.floor(-ox / w) - 1; ox + i * w < W; i++) ctx.drawImage(c, 0, c.height - hauteur, c.width, hauteur, Math.round(ox + i * w), Math.round(y0), Math.ceil(w) + 1, Math.ceil(h));
  const m = 12 * z, v = 8 * z, hc = 9 * z;
  ctx.fillStyle = joint; ctx.fillRect(0, y0 - 2, W, 2 + z);
  for (let x = -((((-ox) % (m + v)) + m + v) % (m + v)); x < W; x += m + v) { ctx.fillStyle = joint; ctx.fillRect(Math.round(x - z), Math.round(y0 - hc - z), Math.round(m + 2 * z), Math.round(hc + z)); ctx.fillStyle = pierre; ctx.fillRect(Math.round(x), Math.round(y0 - hc), Math.round(m), Math.round(hc)); }
}

// ---------------------------------------------------------------------------------------------------------------- cartes
const CARTES = new Map<string, HTMLCanvasElement>();
/** Une carte du duel : le vrai dessin de l'objet, au rebord et au contour de sa rareté. */
export function carteDObjet(emp: Emplacement, id: string, tenue: Tenue): HTMLCanvasElement {
  const cle = `${emp}|${id}|${tenue["peau"] ?? ""}|${tenue["teinte_cheveux"] ?? ""}`;
  let c = CARTES.get(cle); if (c) return c;
  const L = 42, Hh = 56; c = toile(L, Hh); const g = ctx2(c);
  const rar = rareteDeLaCarte((OBJETS[emp][id] as { rarete?: string } | undefined)?.rarete ?? "commun");
  g.fillStyle = NUIT; g.fillRect(1, 0, L - 2, Hh); g.fillRect(0, 1, L, Hh - 2);
  g.fillStyle = CONTOURS[rar]; g.fillRect(2, 1, L - 4, Hh - 2); g.fillRect(1, 2, L - 2, Hh - 4);
  g.fillStyle = REBORDS[rar]; g.fillRect(3, 3, L - 6, Hh - 6);
  const [r1, g1, b1] = rvb(CONTOURS[rar]);
  for (let y = 5; y < Hh - 5; y++) { const u = (y - 5) / (Hh - 10); g.fillStyle = `rgb(${Math.round(mix(10, r1 * 0.45, u))},${Math.round(mix(18, g1 * 0.45, u))},${Math.round(mix(48, b1 * 0.5 + 20, u))})`; g.fillRect(5, y, L - 10, 1); }
  const v = vignetteDeLObjet(emp, id, tenue);
  if (v) {
    let cases: (string | null)[] = v.cases, w = v.largeur, h = v.hauteur;
    const f = Math.floor(Math.min(32 / w, 40 / h));
    if (f >= 2) { const n: (string | null)[] = []; for (let y = 0; y < h * f; y++) for (let x = 0; x < w * f; x++) n.push(cases[Math.floor(y / f) * w + Math.floor(x / f)] ?? null); cases = n; w *= f; h *= f; }
    while (w > 32 || h > 40) { const n: (string | null)[] = [], w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) n.push(cases[y * 2 * w + x * 2] ?? cases[y * 2 * w + x * 2 + 1] ?? null); cases = n; w = w2; h = h2; }
    const t = toileDeCases(cases, w, h);
    g.drawImage(teinte(t, NUIT), Math.round((L - w) / 2) + 1, Math.round((Hh - h) / 2) + 1);
    g.drawImage(t, Math.round((L - w) / 2), Math.round((Hh - h) / 2));
  }
  CARTES.set(cle, c);
  return c;
}
let laRouelleT: HTMLCanvasElement | null = null;
export const laRouelle = (): HTMLCanvasElement => (laRouelleT ??= toileDePlanche(rouelle(true)));
