/* « Encre et éclats » : les quatre plans de la cinématique du duel, au trait de manga, tels que la maquette choisie par le
   pilote le 29 novembre 2026. Le face-à-face sur un écran coupé en deux, bleu et rouge ; ta combinaison, tes vraies cartes
   qui tombent et son vrai multiplicateur ; le coup, la charge, l'arrêt sur image en case rouge, les vraies jauges ; ta
   victoire. Un seul éclair par plan du coup, jamais répété : la case rouge monte en 60 ms, reste environ 220 ms et
   redescend en 80 ms (WCAG 2.3.1 : moins de trois par seconde). */
import type { Emplacement } from "../../../../../supabase/functions/code-discord/gaulois";
import { familleDeLArme, poseDuGeste, POSE_DE_REPOS, type Pose } from "../../../../lib/jeu/gestes-armes";
import { placeDuMotDOr, type PlanDeCinematique } from "../../../../lib/village/cinematique-du-duel";
import {
  W, H, FW, FH, NUIT, Rendu, borne, mix, doux, sortie, entree, rebond, part, cloche, cles, hasard,
  ecrireA, ecrireLettres, mot, gerbe, anneau, traitsDeVitesse, rayons, trame, mur, decorALEncre, carteDObjet, laRouelle, type GauloisDuFilm, type EtatDuGaulois,
} from "./moteur";
import type { Sono } from "./sons";

const PAPIER = "#f6f1e3", OR = "#ffd84a", BLEU = "#2f6bff", BLEU_N = "#0b3fc4", ROUGE = "#e0263a", ROUGE_N = "#a8101f", MUR = 178;
/** La largeur d'un nom du face-à-face, en pixels de l'écran : son cartouche reste dans sa moitié (« LA MACHINE » en prend 366). */
const NOM_AU_PLUS = 440;

export interface DonneesDuFilm {
  toi: GauloisDuFilm;
  lui: GauloisDuFilm;
  /** Le nom écrit de l'adversaire : « LA MACHINE », ou le titre du boss du jour (`adversaireDuDuel`). */
  nomLui: string;
  /** Qui frappe, pour un lecteur d'écran (« Le Dragon rouge ») ; sans lui, « Le Gaulois de » et le nom. */
  sujetLui?: string;
  /**
   * Le nom écrit du camp de gauche quand celui qui voit n'est pas ce joueur (regarder un match) ; absent : « TOI », et le
   * lecteur d'écran dit « ton Gaulois ».
   */
  nomToi?: string;
  /**
   * Ta combinaison : ses cartes posées (`fetiche` : la fétiche du paquet joué), son nom, son chiffre d'or écrit (le
   * multiplicateur « FOIS 4 », ou le score « SCORE 342 » : salles, match regardé, GIF de l'annonce).
   */
  cartes: readonly { emp: Emplacement; id: string; fetiche?: boolean }[];
  /** Les vraies cartes, avec leur holo, sont posées par-dessus la toile (`cartes.tsx`, sur le site) : la toile ne les peint pas. */
  cartesEnPage?: boolean;
  combinaison: string;
  fois: string;
  /** Qui frappe au coup (0 : toi), et les jauges de territoire avant et après le coup, en part de 0 à 1. */
  attaquant: 0 | 1;
  jauges: { toi: readonly [number, number]; lui: readonly [number, number] };
}

const figee = (geste: Parameters<typeof poseDuGeste>[0], t: number, arme: string): Pose => poseDuGeste(geste, t, { arme });
const gesteDe = (arme: string): "lame" | "masse" | "hampe" => { const f = familleDeLArme(arme); return f === "lame" || f === "hampe" ? f : "masse"; };
/** Le mot du coup, selon l'arme : la lame et la hampe tranchent, le reste cogne. */
const motDuCoup = (arme: string): string => (gesteDe(arme) === "masse" ? "BONK" : "TCHAC");

function sol(r: Rendu): void {
  const ctx = r.g, top = Math.round(r.sy(-4)), z = r.cam.z, xm = r.sx(0), pente = 0.55;
  ctx.fillStyle = PAPIER; ctx.fillRect(0, top, W, H - top);
  ctx.fillStyle = "rgba(47,107,255,.16)"; ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(xm, top); ctx.lineTo(xm - (H - top) * pente, H); ctx.lineTo(0, H); ctx.fill();
  ctx.fillStyle = "rgba(224,38,58,.16)"; ctx.beginPath(); ctx.moveTo(xm, top); ctx.lineTo(W, top); ctx.lineTo(W, H); ctx.lineTo(xm - (H - top) * pente, H); ctx.fill();
  for (const d of [3, 7, 12, 18, 26, 36, 48, 62, 80, 100]) { const y = Math.round(r.sy(-4 + d)); if (y > H) break; ctx.fillStyle = "#b9c3dc"; ctx.fillRect(0, y, W, Math.max(1, Math.round(z * 0.6))); }
  ctx.fillStyle = NUIT; ctx.beginPath(); ctx.moveTo(xm - z, top); ctx.lineTo(xm + z, top); ctx.lineTo(xm + z * 2 - (H - top) * pente, H); ctx.lineTo(xm - z * 2 - (H - top) * pente, H); ctx.fill();
  ctx.fillRect(0, top - Math.round(z), W, Math.max(2, Math.round(z)));
}
/** Les deux jauges de territoire : la tienne à gauche, la sienne à droite ; la part perdue reste un instant en crème. */
function jauges(r: Rendu, toi: number, toiTrace: number, lui: number, luiTrace: number, nomToi: string, nomLui: string, alpha: number): void {
  const ctx = r.g; if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha;
  const y = 34, h = 26, l = 440, g = 60;
  for (const [cote, v, trace, coul] of [[-1, toi, toiTrace, BLEU], [1, lui, luiTrace, ROUGE]] as const) {
    const x0 = cote < 0 ? W / 2 - g / 2 - l : W / 2 + g / 2;
    ctx.fillStyle = NUIT; ctx.fillRect(x0 - 6, y - 6, l + 12, h + 12);
    ctx.fillStyle = PAPIER; ctx.fillRect(x0 - 3, y - 3, l + 6, h + 6);
    ctx.fillStyle = "#3a4466"; ctx.fillRect(x0, y, l, h);
    const lt = Math.round(l * trace), lv = Math.round(l * v);
    ctx.fillStyle = "#fffbe6"; if (cote < 0) ctx.fillRect(x0 + l - lt, y, lt, h); else ctx.fillRect(x0, y, lt, h);
    ctx.fillStyle = coul; if (cote < 0) ctx.fillRect(x0 + l - lv, y, lv, h); else ctx.fillRect(x0, y, lv, h);
    ctx.fillStyle = "rgba(255,255,255,.35)"; if (cote < 0) ctx.fillRect(x0 + l - lv, y, lv, 6); else ctx.fillRect(x0, y, lv, 6);
  }
  ecrireA(ctx, nomToi, PAPIER, W / 2 - g / 2 - l, y + h + 26, 3, { ancre: 0 });
  ecrireA(ctx, nomLui, PAPIER, W / 2 + g / 2 + l, y + h + 26, 3, { ancre: 1 });
  ctx.restore();
}
/** Une bande d'encre au pinceau, aux bords déchirés, qui se déroule de gauche à droite. */
function pinceau(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, h: number, u: number, coul: string, graine: number): void {
  if (u <= 0) return;
  const hs = hasard(graine), xf = mix(x0, x1, sortie(u));
  ctx.fillStyle = coul;
  for (let x = x0; x < xf; x += 8) {
    const a = hs() * 0.28 + 0.08, b = hs() * 0.28 + 0.08, hh = h * (x > xf - 40 ? (xf - x) / 40 : 1);
    ctx.fillRect(Math.round(x), Math.round(y - hh / 2 + hh * a * 0.5), 8, Math.round(hh * (1 - a * 0.5 - b * 0.5)));
  }
  const hs2 = hasard(graine + 9);
  for (let i = 0; i < 18; i++) { const x = mix(x0, xf, hs2()), dy = (hs2() - 0.5) * h * 1.5, s = 4 + hs2() * 8; if (Math.abs(dy) > h / 2) ctx.fillRect(Math.round(x), Math.round(y + dy), s, s); }
}
function confettis(r: Rendu, T: number, t0: number, n: number, couleurs: readonly string[], graine: number): void {
  const ctx = r.g, h = hasard(graine), a = (T - t0) / 1000; if (a < 0) return;
  for (let i = 0; i < n; i++) {
    const x0 = h() * W, d = h() * 0.9, v = 110 * (0.6 + h() * 0.8), sw = 20 + h() * 40, f = 1.5 + h() * 2, s = 12 * (0.6 + h() * 0.8);
    const t = a - d; if (t < 0) continue;
    const y = -30 + t * v, x = x0 + Math.sin(t * f + i) * sw; if (y > H + 20) continue;
    const plat = Math.abs(Math.cos(t * f * 1.7 + i));
    ctx.fillStyle = NUIT; ctx.fillRect(Math.round(x - s / 2 - 2), Math.round(y - (s * plat) / 2 - 2), Math.round(s + 4), Math.round(s * plat + 4));
    ctx.fillStyle = couleurs[i % couleurs.length]!; ctx.fillRect(Math.round(x - s / 2), Math.round(y - (s * plat) / 2), Math.round(s), Math.max(2, Math.round(s * plat)));
  }
}
/** La carte peinte sur la toile (le GIF de l'annonce, sans page) : le dessin de l'objet au rebord de sa rareté, sans holo. */
function poserCarte(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, k: number, rot: number): void {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot);
  ctx.fillStyle = "rgba(7,11,31,.35)"; ctx.fillRect(Math.round((-c.width * k) / 2 + 10), Math.round((-c.height * k) / 2 + 14), Math.round(c.width * k), Math.round(c.height * k));
  ctx.drawImage(c, Math.round((-c.width * k) / 2), Math.round((-c.height * k) / 2), Math.round(c.width * k), Math.round(c.height * k));
  ctx.restore();
}
/** La largeur d'une carte posée, en pixels de la toile : 2,8 pixels pour chacune des 70 cases de la vraie carte (98 de haut). */
export const LARGEUR_DE_LA_CARTE = 196;
const DEMI_HAUTEUR_DE_LA_CARTE = (LARGEUR_DE_LA_CARTE * 98) / 70 / 2;
export interface PlaceDeLaCarte {
  /** Son milieu, en pixels de la toile ; `sol` : là où elle touche (l'anneau et la gerbe). */
  x: number;
  y: number;
  sol: number;
  echelle: number;
  /** Sa rotation, en radians. */
  rot: number;
  vue: boolean;
  /** La lumière de la carte (`--cc-x`, `--cc-y`, `--cc-o` de `CarteDeCosmetique`), de 0 à 1. */
  lumiere: { x: number; y: number; o: number };
}
/**
 * La carte `i` des `n` de ta combinaison, à l'instant `t` du plan : elle tombe en tournant, rebondit en se posant dans
 * l'éventail, puis un reflet passe une fois sur elle, doucement, de gauche à droite (la carte penche avec lui).
 */
export function placeDeLaCarte(i: number, n: number, t: number): PlaceDeLaCarte {
  const pas = Math.min(168, 900 / Math.max(1, n - 1)), c = i - (n - 1) / 2;
  const t0 = 120 + i * 170, u = part(t, t0, t0 + 260);
  const x = W / 2 + c * pas, y = H * 0.44 + Math.abs(c) * 16, rot = c * 0.07;
  const l = doux(part(t, t0 + 200, t0 + 1500));
  return {
    x,
    y: mix(-260, y, entree(u)),
    sol: y + DEMI_HAUTEUR_DE_LA_CARTE - 20,
    echelle: u >= 1 ? 1 + 0.08 * cloche(part(t, t0 + 260, t0 + 420)) : 1,
    rot: mix(rot - 0.9, rot, sortie(u)),
    vue: u > 0,
    lumiere: { x: mix(0.12, 0.88, l), y: mix(0.3, 0.62, l), o: borne(0.4 + 0.25 * l + 0.35 * cloche(l)) },
  };
}

/** Le face-à-face : l'écran coupé en biais, toi en bleu, l'adversaire en rouge, « CONTRE » au milieu. */
function ouverture(r: Rendu, t: number, d: DonneesDuFilm): void {
  const ctx = r.g;
  const panneaux = [[-1, d.toi, BLEU_N, BLEU, -W * (1 - sortie(t / 450)), 1], [1, d.lui, ROUGE_N, ROUGE, W * (1 - sortie((t - 100) / 450)), -1]] as const;
  for (const [cote, g, fond, clair, off, face] of panneaux) {
    ctx.save(); ctx.translate(off, 0);
    ctx.beginPath();
    if (cote < 0) { ctx.moveTo(0, 0); ctx.lineTo(W * 0.56, 0); ctx.lineTo(W * 0.44, H); ctx.lineTo(0, H); } else { ctx.moveTo(W * 0.56, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(W * 0.44, H); }
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = fond; ctx.fillRect(0, 0, W, H);
    const hx = cote < 0 ? FW * 0.26 : FW * 0.74, hy = FH * 0.42;
    trame(r.fx, clair, (x, y) => borne(0.75 - Math.hypot(x - hx, (y - hy) * 1.4) / 140) * (cote < 0 ? (x < FW * 0.56 ? 1 : 0) : x > FW * 0.44 ? 1 : 0));
    traitsDeVitesse(r.fx, hx, hy, t, { n: 46, coul: PAPIER, r0: 46, graine: cote < 0 ? 3 : 4, vit: -0.08, epaisseur: 1.1 });
    r.aplatir();
    r.viser(0, -42, cles(t, [[0, 8.2], [2300, 9.6]]), cote < 0 ? W * 0.25 : W * 0.75, H * 0.44);
    r.gaulois(g, { x: 0, face, pose: cote < 0 ? figee("garde", 250, g.arme) : figee("masse", 300, g.arme), bord: PAPIER, ombre: 0 }, t);
    ctx.restore();
  }
  ctx.fillStyle = NUIT; ctx.beginPath(); ctx.moveTo(W * 0.56 - 20, 0); ctx.lineTo(W * 0.56 + 20, 0); ctx.lineTo(W * 0.44 + 20, H); ctx.lineTo(W * 0.44 - 20, H); ctx.fill();
  ctx.fillStyle = PAPIER; ctx.beginPath(); ctx.moveTo(W * 0.56 - 11, 0); ctx.lineTo(W * 0.56 + 11, 0); ctx.lineTo(W * 0.44 + 11, H); ctx.lineTo(W * 0.44 - 11, H); ctx.fill();
  const u = part(t, 650, 980);
  if (u > 0) {
    rayons(ctx, W / 2, H / 2, 16, t / 2600, OR, 0.22 * u, 260, 0.4);
    ecrireA(ctx, "CONTRE", OR, W / 2, H / 2, 7, { echelle: mix(2.4, 1, rebond(u)), alpha: part(t, 650, 720), rot: -0.08 });
  }
  for (const [x, texte, a, coul] of [[70, d.nomToi ?? "TOI", 0, BLEU_N], [W - 70, d.nomLui, 1, ROUGE_N]] as const) {
    const v = sortie(part(t, 900, 1250)), dx = (a ? 1 : -1) * 260 * (1 - v), y = H - 70;
    // Un long nom s'écrit plus petit, pour que son cartouche reste dans sa moitié de l'écran.
    const k = Math.min(6, NOM_AU_PLUS / ecrireA(ctx, texte, PAPIER, 0, 0, 1, { alpha: 0 }).l), l = ecrireA(ctx, texte, PAPIER, 0, 0, k, { alpha: 0 }).l;
    ctx.save(); ctx.globalAlpha = v;
    ctx.fillStyle = NUIT; ctx.fillRect(Math.round((a ? x - l - 26 : x - 26) + dx), y - 44, Math.round(l + 52), 88);
    ctx.fillStyle = coul; ctx.fillRect(Math.round((a ? x - l - 20 : x - 20) + dx), y - 38, Math.round(l + 40), 76);
    ctx.restore();
    ecrireA(ctx, texte, PAPIER, x + dx, y, k, { ancre: a, alpha: v });
  }
}

/**
 * Ta combinaison : tes cartes tombent en éventail, son nom au pinceau, son multiplicateur dans les rayons d'or. Les cartes
 * sont les vraies, avec leur holo (`cartes.tsx`, posées par-dessus la toile aux places de `placeDeLaCarte`) ; la toile
 * peint l'encre autour d'elles, l'anneau et la gerbe là où chacune touche. Sans page (le GIF de l'annonce sur Discord), la
 * toile peint elle-même les cartes, aux mêmes places (`carteDObjet`, sans holo).
 */
function combinaison(r: Rendu, t: number, d: DonneesDuFilm): void {
  const ctx = r.g;
  ctx.fillStyle = PAPIER; ctx.fillRect(0, 0, W, H);
  traitsDeVitesse(r.fx, FW / 2, FH / 2, t, { n: 90, coul: NUIT, r0: 66, graine: 7, vit: -0.05, epaisseur: 1.3 });
  trame(r.fx, NUIT, (x, y) => borne((Math.hypot(x - FW / 2, (y - FH / 2) * 1.6) - 120) / 90));
  r.aplatir();
  r.ecran();
  const n = d.cartes.length;
  for (let i = 0; i < n; i++) {
    const p = placeDeLaCarte(i, n, t), t0 = 380 + i * 170, c = d.cartes[i]!;
    if (!d.cartesEnPage && p.vue) poserCarte(ctx, carteDObjet(c.emp, c.id, d.toi.tenue), p.x, p.y, 4.4 * p.echelle, p.rot);
    anneau(r, p.x, p.sol, t0, t, { duree: 420, rayon: 120, coul: PAPIER, plat: 0.3, ep: 5 });
    gerbe(r, { t0, x: p.x, y: p.sol, n: 10, couleurs: [NUIT, OR, PAPIER], vit: 380, g: 900, vie: 520, taille: 16, graine: 40 + i, angle: -Math.PI / 2, ouvert: 2.2 }, t);
  }
  // Quand on regarde un match : à qui est cette combinaison, sur un cartouche d'encre en haut à gauche.
  if (d.nomToi) {
    const v = part(t, 150, 400), k = Math.min(5, NOM_AU_PLUS / ecrireA(ctx, d.nomToi, PAPIER, 0, 0, 1, { alpha: 0 }).l);
    const l = ecrireA(ctx, d.nomToi, PAPIER, 0, 0, k, { alpha: 0 }).l, y = Math.round(H * 0.17);
    ctx.save(); ctx.globalAlpha = v; ctx.fillStyle = NUIT; ctx.fillRect(28, y - 36, Math.round(l + 40), 72); ctx.restore();
    ecrireA(ctx, d.nomToi, PAPIER, 48, y, k, { ancre: 0, alpha: v });
  }
  const ub = part(t, 1150, 1400);
  pinceau(ctx, W * 0.06, W * 0.94, H * 0.83, 104, ub, NUIT, 11);
  pinceau(ctx, W * 0.08, W * 0.9, H * 0.83, 78, part(t, 1190, 1430), ROUGE, 12);
  if (ub > 0) ecrireA(ctx, d.combinaison, PAPIER, W / 2 + 120 * (1 - sortie(part(t, 1200, 1500))), H * 0.83, 6, { alpha: part(t, 1200, 1300) });
  const uf = part(t, 1450, 1800);
  if (uf > 0) {
    // Un mot long (« FOIS 12,25 », le score de l'annonce) se resserre et recule pour rester dans l'image.
    const o = placeDuMotDOr(mot(d.fois, OR).width, W);
    rayons(ctx, o.x, H * 0.17, 14, t / 2000, OR, 0.5 * uf, 200, 0.42);
    ecrireA(ctx, d.fois, OR, o.x, H * 0.17, o.k, { echelle: mix(2.2, 1, rebond(uf)), rot: mix(-0.6, -0.1, sortie(uf)), alpha: part(t, 1450, 1520) });
  }
}

/** Le coup : la charge et ses fantômes, l'arrêt sur image en case rouge, les éclats, l'autre qui recule ; les vraies jauges. */
function coup(r: Rendu, t: number, d: DonneesDuFilm): void {
  const ctx = r.g, s: 1 | -1 = d.attaquant === 0 ? 1 : -1;
  const A = d.attaquant === 0 ? d.toi : d.lui, D = d.attaquant === 0 ? d.lui : d.toi;
  const ga = gesteDe(A.arme), rythme = ga === "masse" ? 410 / 340 : 1;
  // Le temps du geste : la charge, la frappe, l'arrêt sur image de 1 140 à 1 500, puis la fin du geste.
  const tg = (tt: number): number => (tt < 800 ? 0 : tt < 1140 ? tt - 800 : tt < 1500 ? 340 : tt - 1160);
  const xA = (tt: number): number => s * cles(tt, [[0, -70], [800, -70], [1100, 14], [2400, 14], [3200, -8]], (u) => u);
  const etatA = (tt: number): EtatDuGaulois => {
    const base: EtatDuGaulois = { x: xA(tt), face: s, bord: PAPIER };
    if (tt < 500) return { ...base, pose: figee("garde", 250, A.arme) };
    if (tt < 800) return { ...base, pose: figee("elan", 420, A.arme) };
    const g = tg(tt);
    return g < 800 ? { ...base, geste: ga, tg: g * rythme } : { ...base, pose: figee("garde", 250, A.arme) };
  };
  const xD = s * cles(t, [[0, 76], [1500, 76], [2100, 126], [3200, 108]]);
  const etatD: EtatDuGaulois = {
    x: xD, face: (-s) as 1 | -1, bord: PAPIER,
    pose: t < 1500 ? figee("masse", 300, D.arme) : t < 2300 ? POSE_DE_REPOS : figee("garde", 250, D.arme),
    variante: t >= 1500 && t < 2300 ? "ko" : "repos",
    penche: t >= 1500 ? -0.32 * Math.exp(-(t - 1500) / 320) * Math.cos((t - 1500) / 140) : 0,
  };
  r.cam = { x: s * cles(t, [[0, 0], [800, 0], [1140, 44], [1500, 46], [2400, 60], [3200, 10]]), y: -38, z: cles(t, [[0, 3.3], [800, 3.5], [1140, 4.3], [1500, 4.7], [2400, 3.9], [3200, 3.4]]) };
  r.secousse = { x: 0, y: 0 }; r.secouer(t, 1500, 16, 500);
  ctx.fillStyle = PAPIER; ctx.fillRect(0, 0, W, H);
  mur(r, decorALEncre(), 0.55, MUR, PAPIER, NUIT);
  sol(r);
  if (t > 780 && t < 1180) for (let k = 0; k < 2; k++) traitsDeVitesse(r.fx, s > 0 ? FW * 3 : -FW * 2, FH * (0.3 + k * 0.4), t, { n: 30, coul: NUIT, r0: 600, graine: 20 + k, vit: 1.2, epaisseur: 0.8, alpha: 0.7 });
  r.aplatir();
  r.gaulois(D, etatD, t);
  r.gaulois(A, etatA(t), t, t > 800 && t < 1200 ? { etat: etatA, n: 5, pas: 34, coul: d.attaquant === 0 ? BLEU : ROUGE } : undefined);
  const choc = { x: xD - 18 * s, y: -36 };
  gerbe(r, { t0: 1500, x: choc.x, y: choc.y, n: 44, couleurs: [OR, PAPIER, NUIT, ROUGE], vit: 150, g: 320, vie: 900, taille: 6, graine: 5, sol: 0, tourne: true }, t);
  gerbe(r, { t0: 1500, x: xD, y: 0, n: 22, couleurs: ["#cfc9b8", PAPIER], vit: 70, g: 60, vie: 800, taille: 7, graine: 6, angle: -Math.PI / 2, ouvert: 2.6, frein: 3 }, t);
  anneau(r, choc.x, choc.y, 1500, t, { duree: 520, rayon: 70, coul: OR, ep: 2.4 });
  anneau(r, xD, 0, 1500, t, { duree: 700, rayon: 80, coul: NUIT, plat: 0.22, ep: 1.6 });
  const a = part(t, 1140, 1200) * (1 - part(t, 1420, 1500));
  if (a > 0) {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = ROUGE; ctx.fillRect(0, 0, W, H); ctx.restore();
    const cx = r.sx(choc.x) / 4, cy = r.sy(choc.y) / 4;
    rayons(r.fx, cx, cy, 30, 0.3, NUIT, a, 600, 0.35);
    trame(r.fx, ROUGE_N, (x, y) => borne(Math.hypot(x - cx, y - cy) / 160) * 0.9, a);
    r.aplatir();
    r.gaulois(D, { ...etatD, encre: NUIT, bord: null, cerneTout: PAPIER, alpha: a, ombre: 0 }, t);
    r.gaulois(A, { ...etatA(t), bord: null, cerneTout: PAPIER, alpha: a, ombre: 0 }, t);
    ecrireA(ctx, motDuCoup(A.arme), PAPIER, r.sx(choc.x) + 40 * s, r.sy(choc.y) - 130, 10, { rot: -0.12 * s, alpha: a, echelle: mix(1.5, 1, sortie(part(t, 1140, 1260))) });
  }
  const j = d.jauges, v = (p: readonly [number, number], t0: number, t1: number): number => cles(t, [[t0, p[0]], [t1, p[1]]]);
  r.ecran();
  jauges(r, v(j.toi, 1550, 1750), v(j.toi, 2000, 2600), v(j.lui, 1550, 1750), v(j.lui, 2000, 2600), d.nomToi ?? "TOI", d.nomLui, part(t, 300, 600));
}

/** Ta victoire : les rayons d'or, la rouelle, l'adversaire à genoux derrière, « VICTOIRE » lettre par lettre. */
function victoire(r: Rendu, t: number, d: DonneesDuFilm): void {
  const ctx = r.g;
  ctx.fillStyle = PAPIER; ctx.fillRect(0, 0, W, H);
  r.viser(0, -40, cles(t, [[0, 6.4], [2600, 5.4]]), W * 0.36, H * 0.5);
  rayons(r.fx, r.sx(0) / 4, r.sy(-40) / 4, 22, t / 3800, OR, 0.9, 600, 0.45);
  trame(r.fx, NUIT, (x, y) => borne((Math.hypot(x - FW / 2, (y - FH / 2) * 1.5) - 130) / 80));
  r.aplatir();
  const ro = laRouelle(), k = 11;
  ctx.save(); ctx.globalAlpha = 0.3; ctx.translate(r.sx(0), r.sy(-42)); ctx.rotate(t / 2400); ctx.drawImage(ro, (-ro.width * k) / 2, (-ro.height * k) / 2, ro.width * k, ro.height * k); ctx.restore();
  r.gaulois(d.lui, { x: 70, y: 6, sol: 0, face: -1, variante: "ko", voile: "rgba(185,195,220,.55)", penche: 0.16, ombre: 0.2 }, t);
  r.gaulois(d.toi, { x: 0, face: 1, pose: t < 260 ? figee("garde", 250, d.toi.arme) : figee("masse", 300, d.toi.arme), bord: OR, dos: NUIT, y: -4 * cloche(part(t, 260, 600)) }, t);
  r.ecran();
  pinceau(ctx, W * 0.28, W * 0.98, H * 0.78, 128, part(t, 250, 520), NUIT, 31);
  pinceau(ctx, W * 0.3, W * 0.96, H * 0.78, 100, part(t, 290, 560), ROUGE, 32);
  ecrireLettres(ctx, "VICTOIRE", PAPIER, W * 0.63, H * 0.78, 10, (i) => ({ alpha: part(t, 350 + i * 60, 410 + i * 60), dy: -80 * (1 - rebond(part(t, 350 + i * 60, 610 + i * 60))) }));
  confettis(r, t, 400, 46, [NUIT, OR, ROUGE, BLEU], 88);
}

const PLANS: Record<PlanDeCinematique, (r: Rendu, t: number, d: DonneesDuFilm) => void> = { ouverture, combinaison, coup, victoire };
export function dessinerPlan(r: Rendu, plan: PlanDeCinematique, t: number, d: DonneesDuFilm): void {
  const g = r.g;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.imageSmoothingEnabled = false;
  r.fx.clearRect(0, 0, FW, FH); r.secousse = { x: 0, y: 0 };
  PLANS[plan](r, t, d);
}

type Son = readonly [number, (s: Sono, t: number) => void];
/** Les sons de chaque plan, à l'instant voulu (en millisecondes depuis le début du plan). */
export const SONS: Readonly<Record<PlanDeCinematique, readonly Son[]>> = {
  ouverture: [[0, (s, t) => s.tambour(t, 64)], [60, (s, t) => s.fouet(t, 0.4)], [650, (s, t) => { s.choc(t); s.cor(t); }], [900, (s, t) => s.tambour(t, 80)], [1500, (s, t) => s.tambour(t, 70)]],
  combinaison: [...[0, 1, 2, 3, 4, 5].map((i): Son => [380 + i * 170, (s, t) => s.carte(t, 440 + i * 70)]), [1150, (s, t) => s.fouet(t, 0.3)], [1450, (s, t) => { s.choc(t, true); s.accord(t, [196, 247, 294], 1.2); }]],
  coup: [[500, (s, t) => s.tambour(t, 60)], [800, (s, t) => s.fouet(t, 0.36, 0.7)], [1140, (s, t) => s.choc(t, true)], [1500, (s, t) => s.grondement(t)]],
  victoire: [[0, (s, t) => s.accord(t, [262, 330, 392, 523], 2.2, 0.11)], [350, (s, t) => s.tambour(t, 70)], [650, (s, t) => s.tambour(t, 76)], [950, (s, t) => s.cloche(t)]],
};
/** Le nombre de cartes qui sonnent : autant que de cartes posées. */
export const sonsDuPlan = (plan: PlanDeCinematique, cartes: number): readonly Son[] => (plan === "combinaison" ? SONS.combinaison.filter((x, i) => i >= 6 || i < cartes) : SONS[plan]);
