/**
 * Le monde des Gaulois en cases, pour les scènes de l'accueil (29 décembre 2026) : un ciel, des montagnes, des huttes, un rempart, des
 * arbres, des étendards, posés où il faut, puis animés. Décoratif : rien n'y est une donnée. Tout est dessiné ici, sans image.
 */
import { Cases, nuage, bruit, hasard, teinte, borne, doux, mele, maconnerie, lueurTramee, flamme } from "./pinceau";

const R = Math.round, S = Math.sin;
export const G = {
  nuit: ["#080e2c", "#0d1640", "#152259", "#223274", "#3a4a94", "#6a5fa6", "#a8759f", "#e39a86"],
  pierre: ["#0c1230", "#18214b", "#29356a", "#3f4d88", "#5f70ac", "#8c9dd0", "#c4d0f0"],
  sable: ["#2a1a20", "#4a3028", "#74502f", "#a0753d", "#c89c56", "#e6c681", "#fbeab6"],
  bois: ["#170c0a", "#2f1a10", "#523018", "#7c4c26", "#a87040", "#d09c62"],
  paille: ["#2c1c12", "#573a1a", "#8a6024", "#b88632", "#dcae4e", "#f6d888"],
  torchis: ["#2a2433", "#4c4048", "#786656", "#a8906c", "#d2bc8e", "#f0e2ba"],
  herbe: ["#081c1c", "#0f2e2a", "#1a4634", "#2c633c", "#4a8444", "#7cac52", "#bcd878"],
  terre: ["#1c1220", "#35222a", "#553834", "#7a5640", "#a27a54", "#c8a478"],
  mont: ["#101a48", "#1b2860", "#2c3c7c", "#46589a", "#7084bc", "#b0c0e6", "#eef4ff"],
  or: ["#3a2008", "#7a4a10", "#b97b1a", "#e8ad2e", "#ffd95e", "#fff3b4"],
  rouge: ["#32060f", "#640d22", "#971731", "#c42a42", "#e85866", "#ff9a98"],
  bleu: ["#0a1240", "#142266", "#223a92", "#3a5cc4", "#6c90ec", "#b8d0ff"],
};
const FENETRE = ["#7a3410", "#d8701c", "#ffb03a", "#ffe08a"];

export const ciel = (c, W, haut, gamme = G.nuit) => {
  for (let y = 0; y < haut; y++) for (let x = 0; x < W; x++) c.px(x, y, teinte(gamme, 0.02 + (y / haut) ** 1.7 * 0.9 + (nuage(x / 46 + 3, y / 11) - 0.5) * 0.3 * doux(0.1, 0.8, y / haut), x, y));
  for (let i = 0; i < W / 5; i++) { const y = hasard(i, 21) ** 1.6 * haut * 0.7; c.px(hasard(i, 20) * W, y, i % 4 ? "#8fa4e6" : "#ffffff"); }
};
export const lune = (c, X, Y, r) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d > r) continue; c.px(X + x, Y + y, teinte(["#8a95c8", "#b9c3ea", "#e2e8fb", "#fffbe8"], 0.9 - (x + y) / r * 0.2 - (nuage(x / 4 + 30, y / 4 + 9) > 0.58 ? 0.35 : 0) - (d > r - 1 ? 0.2 : 0), x, y)); } };
export const montagnes = (c, W, base, h, graine = 0, sombre = 0) => {
  const crete = (x) => { let v = 0; for (let i = 0; i < 9; i++) { const X = (i + hasard(i, graine)) * W / 7 - W * 0.1, l = 60 + hasard(i, graine + 1) * 70; v = Math.max(v, (1 - Math.abs(x - X) / l) * (0.55 + hasard(i, graine + 2) * 0.45)); } return v * h + nuage(x / 9, graine) * 9; };
  for (let x = 0; x < W; x++) { const H = crete(x), p = crete(x + 3) - crete(x - 3); for (let j = 0; j < H; j++) { const y = base - j, n = nuage(x / 7 + graine, y / 7), neige = j > H * 0.62 - n * 16 && H > h * 0.42; c.px(x, y, teinte(G.mont, (neige ? 0.72 : 0.24) + borne(p * 0.03, -0.2, 0.2) + (n - 0.5) * 0.3 - sombre - (1 - j / Math.max(1, H)) * 0.08, x, y)); } }
};
/** Une hutte ronde : clayonnage, porte et fenêtre allumées, toit de paille ; `sol` : la ligne de terre. */
export const hutte = (c, X, sol, k = 1, porte = 0) => {
  const r = R(21 * k), h = R(15 * k), t = R(31 * k);
  for (let j = 0; j < h; j++) for (let i = -r; i <= r; i++) { const o = i / r, m = i % 7 === 0 || j === 0; c.px(X + i, sol - 1 - j, teinte(m ? G.bois : G.torchis, 0.6 - o * 0.24 - (j > h - 4 ? 0.3 : 0) + (nuage((X + i) / 4, j / 3) - 0.5) * 0.3, X + i, j)); }
  const px = X + R(porte * r), pw = R(4 * k); for (let j = 0; j < h - 2; j++) for (let i = -pw - 1; i <= pw + 1; i++) c.px(px + i, sol - 1 - j, Math.abs(i) > pw || j === h - 3 ? G.bois[1] : teinte(FENETRE, 0.9 - j / h * 0.5 - Math.abs(i) / pw * 0.3, i, j));
  for (let j = 0; j < t; j++) { const l = R((r + 6) * (1 - j / t) ** 0.86) + 1; for (let i = -l; i <= l; i++) { const y = sol - h - j + 2, rang = (j + (Math.abs(i) >> 3)) % 6 === 0; c.px(X + i, y, teinte(G.paille, 0.66 - (i / l) * 0.3 - (rang ? 0.24 : 0) + (bruit((X + i) / 1.6, y / 5) - 0.5) * 0.42 - (j < 2 ? 0.35 : 0), X + i, y)); } }
  for (let j = 0; j < 5; j++) c.px(X + (j > 2 ? 1 : 0), sol - h - t - j + 3, G.bois[3]);
};
/** Une longue maison, le toit qui descend bas, trois boucliers sur le mur. */
export const longue = (c, X, sol, l, k = 1) => {
  const h = R(15 * k), t = R(27 * k), d = l >> 1;
  for (let j = 0; j < h; j++) for (let i = -d; i <= d; i++) c.px(X + i, sol - 1 - j, teinte(i % 12 === 0 || j === 0 ? G.bois : G.torchis, 0.5 - (j > h - 5 ? 0.28 : 0) + (nuage((X + i) / 4, j / 3) - 0.5) * 0.3, X + i, j));
  for (let q = -d + 9; q < d - 8; q += 18) { const p = Math.floor((q + d) / 18) % 3; if (p === 1) for (let j = 0; j < h - 2; j++) for (let i = -5; i <= 5; i++) c.px(X + q + i, sol - 1 - j, Math.abs(i) > 4 || j === h - 3 ? G.bois[1] : teinte(FENETRE, 0.95 - j / h * 0.5 - Math.abs(i) * 0.05, i, j)); else for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const e = Math.hypot(i, j); if (e < 4.6) c.px(X + q + i, sol - 7 + j, e < 1.5 ? G.or[4] : e > 3.5 ? "#dfe6f8" : (p ? G.bleu : G.rouge)[3 - (i > 1 ? 1 : 0)]); } }
  for (let j = 0; j < t; j++) { const e = d + 7 - R(j * 0.34); for (let i = -e; i <= e; i++) { const y = sol - h - j + 3; c.px(X + i, y, j > t - 3 ? teinte(G.bois, 0.7, X + i, y) : teinte(G.paille, 0.62 - (j % 7 === 0 ? 0.24 : 0) + j / t * 0.16 + (bruit((X + i) / 1.7, y / 6) - 0.5) * 0.42 - (j < 2 ? 0.4 : 0), X + i, y)); } }
};
export const chene = (c, X, sol, k = 1, g = 0) => {
  for (let j = 0; j < 30 * k; j++) { const l = (3 + (j < 4 ? 4 - j : 0)) * k; for (let i = -l; i <= l; i++) c.px(X + i, sol - j, teinte(G.bois, 0.5 - i / l * 0.3 + (bruit((X + i) / 1.5, j / 6) - 0.5) * 0.5, X + i, j)); }
  [[0, 46, 19], [-15, 36, 13], [15, 37, 14], [-7, 58, 13], [9, 56, 13]].forEach(([a, b, r], n) => { const q = r * k; for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) { const d = Math.hypot(x, y * 1.12) + nuage((X + x) / 3 + g, y / 3) * 5; if (d < q) c.px(X + a * k + x, sol - b * k + y, teinte(G.herbe, 0.5 - (x + y * 1.5) / q * 0.2 + (nuage((x + n * 9) / 3, y / 3 + g) - 0.5) * 0.6, X + x, y)); } });
};
export const sapin = (c, X, sol, h, l = 0.3) => { for (let j = 0; j < h; j++) { const w = R((h - j) * l * (0.62 + ((j % 11) / 11 < 0.5 ? 0.38 : (1 - (j % 11) / 11) * 0.7))); for (let i = -w; i <= w; i++) c.px(X + i, sol - j, teinte(G.herbe, 0.36 - i / (w + 1) * 0.16 + (bruit((X + i) / 2, j / 2) - 0.5) * 0.4 - (j % 11 < 2 ? 0.16 : 0), X + i, j)); } };
/** Un rempart crénelé : `haut` la ligne où l'on marche, `bas` le pied du mur. `feux` : où brûlent ses torches. */
export const rempart = (c, x0, x1, haut, bas, feux = [], graine = 5) => {
  const m = maconnerie(G.pierre, graine, 9, 17);
  for (let x = Math.max(0, x0); x < Math.min(c.w, x1); x++) {
    const cr = ((x - x0) % 22) < 14; for (let y = haut - (cr ? 15 : 7); y < haut; y++) c.px(x, y, y === haut - (cr ? 15 : 7) ? teinte(G.pierre, 0.9, x, y) : m(x, y, 0.34 + (nuage(x / 20, y / 12) - 0.5) * 0.2));
    for (let y = haut; y < bas; y++) { let v = 0.25 + (nuage(x / 24, y / 18) - 0.5) * 0.2; for (const [X, Y] of feux) if (Math.abs(x - X) < 58) v += borne(1 - Math.hypot(x - X, (y - Y) * 0.8) / 58) * 0.42; const mousse = y > bas - 22 && nuage(x / 6, y / 4) > 0.62 - (y - bas + 22) * 0.012; c.px(x, y, y - haut < 5 ? teinte(G.pierre, y === haut ? 1 : 0.72 - (y - haut) * 0.09, x, y) : y - haut < 8 ? teinte(G.pierre, 0.05, x, y) : mousse ? teinte(G.herbe, 0.3 + v * 0.5, x, y) : m(x, y, v)); }
  }
};
/** Une tour de pierre et son toit, des fenêtres allumées. */
export const tour = (c, X, sol, h, l = 17) => {
  const m = maconnerie(G.pierre, X & 7, 9, 12);
  for (let j = 0; j < h; j++) for (let i = -l; i <= l; i++) c.px(X + i, sol - j, m(X + i, sol - j + 600, 0.42 - i / l * 0.22));
  for (const y of [h * 0.4, h * 0.72]) for (let j = 0; j < 11; j++) for (let i = -3; i <= 3; i++) if (j < 9 || Math.abs(i) < 2) c.px(X + i, sol - y - j, Math.abs(i) === 3 ? G.pierre[0] : teinte(FENETRE, 0.95 - j * 0.05, i, j));
  for (let i = -l - 4; i <= l + 4; i++) for (let j = 0; j < 9; j++) c.px(X + i, sol - h - j, j > 5 && ((i + 99) % 9) > 5 ? 0 : teinte(G.pierre, 0.62 - i / l * 0.22 + (j === 5 ? 0.3 : 0), X + i, j));
  for (let j = 0; j < 34; j++) { const w = R((l + 2) * (1 - j / 34)); for (let i = -w; i <= w; i++) c.px(X + i, sol - h - 9 - j, teinte(G.rouge, 0.54 - i / (w + 1) * 0.3 - (j % 6 === 0 ? 0.22 : 0), X + i, j)); }
};
export const etendard = (c, X, y0, h, l = 9, gamme = G.rouge) => {
  for (let y = 0; y < h; y++) for (let i = -l; i <= l; i++) { if (y > h - 9 && Math.abs(i) < (y - h + 10) * l / 10) continue; const pl = S(i * 0.7 + y / 13) * 0.17; c.px(X + i, y0 + y, Math.abs(i) > l - 2 || y < 2 ? teinte(G.or, 0.66 + pl, i, y) : teinte(gamme, 0.5 + pl, i, y)); }
  [".####.", "#.....", "#.....", "#..##.", "#...#.", "#...#.", ".####."].forEach((r, j) => [...r].forEach((q, i) => { if (q === "#") c.bloc(X - 6 + i * 2, y0 + 8 + j * 2, 2, 2, "#fff4d8"); }));
  for (let i = -l - 2; i <= l + 2; i++) c.bloc(X + i, y0 - 2, 1, 2, G.or[Math.abs(i) > l ? 4 : 2]);
};
export const menhir = (c, X, sol, h) => { for (let j = 0; j < h; j++) { const u = j / h, l = h * 0.21 * (1 - u ** 3 * 0.75) + nuage(j / 6, X) * 2; for (let i = -l; i <= l; i++) c.px(X + i + u * 2, sol - j, j < 4 && nuage(i / 2, j) > 0.4 ? teinte(G.herbe, 0.5, i, j) : teinte(G.pierre, 0.52 - i / l * 0.3 + (nuage((X + i) / 3, j / 3) - 0.5) * 0.45, X + i, j)); } };
/** La terre : une lisière d'herbe puis un chemin battu qui passe d'un bout à l'autre. */
export const terre = (c, W, sol, H, x0 = 0) => { for (let y = sol; y < H; y++) for (let x = 0; x < W; x++) { const X = x + x0, d = y - sol, n = nuage(X / 13, y / 4), herbe = d < 3 + n * 5 || d > (H - sol) * 0.72 + n * 12, cail = hasard(X >> 1, y) > 0.985; c.px(x, y, herbe ? teinte(G.herbe, 0.5 + (n - 0.5) * 0.7 + (d < 2 ? 0.24 : 0), X, y) : cail ? teinte(G.pierre, 0.7, X, y) : teinte(G.terre, 0.56 + (n - 0.5) * 0.8 - d / (H - sol) * 0.1, X, y)); } };

// ---- Ce qui bouge, par-dessus
export const torche = (x, X, y, t, g = 0, force = 0.55) => { x.fillStyle = "#3a2010"; x.fillRect(X - 1, y, 3, 12); x.fillStyle = "#e8ad2e"; x.fillRect(X - 3, y - 1, 7, 2); x.fillRect(X - 2, y + 8, 5, 2); lueurTramee(x, X, y - 6, 42, "#ffab45", force + 0.08 * S(t * 7 + g)); flamme(x, X, y - 1, 10, 14 + S(t * 8 + g) * 2, t, g % 13); };
export const lanternes = (x, x0, x1, y, t, pas = 21) => { const n = Math.max(1, R((x1 - x0) / 96)), l = (x1 - x0) / n; x.fillStyle = "#1a1330"; for (let k = 0; k < n; k++) { const v = S(t * 0.9 + k) * 1.2; for (let i = 0; i < l; i++) { const u = i / l; x.fillStyle = "#1a1330"; x.fillRect(R(x0 + k * l + i), R(y + u * (1 - u) * 46 + v * S(u * Math.PI)), 1, 1); } const m = R(l / pas); for (let i = 1; i < m; i++) { const u = i / m, X = R(x0 + (k + u) * l), Y = R(y + u * (1 - u) * 46 + v * S(u * Math.PI)); const c = (i + k) % 3; lueurTramee(x, X, Y + 5, 15, ["#ffb347", "#ff6a4a", "#7fb4ff"][c], 0.55 + 0.15 * S(t * 4 + i * 2 + k)); x.fillStyle = ["#ffb52e", "#f2603c", "#6ca0ff"][c]; x.fillRect(X - 2, Y + 1, 5, 6); x.fillStyle = ["#fff0a8", "#ffd0a8", "#e0eeff"][c]; x.fillRect(X - 1, Y + 2, 2, 3); x.fillStyle = "#4a2410"; x.fillRect(X - 2, Y, 5, 1); } } };
export const etoiles = (x, W, h, t, n = 24) => { for (let i = 0; i < n; i++) { const v = S(t * (0.7 + hasard(i, 41)) + i * 3); if (v < 0.35) continue; const X = R(hasard(i, 42) * W), Y = R(hasard(i, 43) * h); x.fillStyle = "#fff"; x.fillRect(X, Y, 1, 1); if (v > 0.86) { x.fillStyle = "#b8c8ff"; x.fillRect(X - 1, Y, 3, 1); x.fillRect(X, Y - 1, 1, 3); } } };
export const lucioles = (x, W, y0, y1, t, n = 18, g = 0) => { for (let i = 0; i < n; i++) { const v = S(t * 1.1 + i * 2.3); if (v < 0) continue; x.globalAlpha = v; x.fillStyle = i % 3 ? "#ffe27a" : "#c8ff9a"; x.fillRect(R((hasard(i, g + 51) * W + t * (3 + (i % 4)) + S(t * 0.7 + i) * 9) % W), R(mele(y0, y1, hasard(i, g + 52)) + S(t * 0.9 + i * 1.7) * 6), 1, 1); } x.globalAlpha = 1; };
export const fumee = (x, X, y, t, g = 0) => { for (let i = 0; i < 7; i++) { const u = (t * 0.13 + i / 7 + g * 0.17) % 1, r = 2 + u * 5; x.globalAlpha = (1 - u) * 0.34; x.fillStyle = "#c3cbe8"; const cx = X + S(u * 5 + g) * 4 + u * 14, cy = y - u * 44; for (let j = -r; j <= r; j++) { const w = Math.sqrt(r * r - j * j); x.fillRect(R(cx - w), R(cy + j), R(w * 2), 1); } } x.globalAlpha = 1; };
export const fanion = (x, X, y, t, c = "#d6263f", g = 0) => { x.fillStyle = "#c08a48"; x.fillRect(X, y, 1, 26); x.fillStyle = "#ffd95e"; x.fillRect(X - 1, y - 2, 3, 2); for (let i = 0; i < 17; i++) { const h = R(10 - i * 0.55), d = R(S(t * 5 - i * 0.5 + g) * i * 0.12); x.fillStyle = S(t * 5 - i * 0.5 + g) > 0.35 ? "#ff7d86" : c; x.fillRect(X + 1 + i, y + 1 + (i >> 2) + d, 1, h); } };

/** Les cartes à collectionner : `sols` les lignes où marchent les porteurs (le chemin de ronde, puis la route) ; sans eux, le mur entier. */
export const parade = (W, H, sols) => {
  const deux = sols.length > 1, haut = sols[0], bas = deux ? sols[1] : H - 26, feux = [];
  for (let x = 46; x < W; x += 104) for (let y = haut + 52; y < bas - 40; y += 150) feux.push([x, y]);
  // Une très longue liste répète le bas du mur : tout dessiner prendrait trop de temps
  const HM = Math.min(H, haut + 460), c = new Cases(W, HM), b = Math.min(bas, HM);
  ciel(c, W, haut); lune(c, R(W * 0.7), R(haut * 0.2), 13); montagnes(c, W, haut, Math.min(120, haut * 0.5), 7);
  for (let i = 0; i < W / 15; i++) sapin(c, R(i * 15 + hasard(i, 61) * 9), haut, 26 + hasard(i, 62) * 24);
  const maisons = []; for (let i = 0, X = 34; X < W; i++, X += 82) { if (i % 4 === 2) tour(c, X, haut, 62); else if (i % 4 === 0) { longue(c, X, haut - 4, 72, 1.15); maisons.push([X + 20, haut - 46, i]); } else { hutte(c, X, haut - 4, 1.2, i % 2 ? 0.2 : -0.2); maisons.push([X, haut - 56, i]); } }
  rempart(c, 0, W, haut, b, feux);
  for (let i = 0, X = 98; X < W; i++, X += 104) etendard(c, X, haut + 26, 64, 10, i % 2 ? G.bleu : G.rouge);
  if (b < HM) { terre(c, W, b - 5, HM, 9); for (let i = 0; i < W / 9; i++) { const X = hasard(i, 71) * W, h = 3 + hasard(i, 72) * 6; for (let j = 0; j < h; j++) c.px(X + S(j / 3 + i) * 1.4, b - 5 - j, G.herbe[3 + (j > h / 2 ? 2 : 0)]); } }
  const base = c.toile(), fixe = Object.assign(document.createElement("canvas"), { width: W, height: H }), f = fixe.getContext("2d");
  f.drawImage(base, 0, 0); for (let y = HM; y < H; y += 270) f.drawImage(base, 0, HM - 270, W, 270, 0, y, W, 270);
  const tours = []; for (let X = 34 + 164; X < W; X += 328) tours.push(X);
  return (x, t) => { x.drawImage(fixe, 0, 0); etoiles(x, W, haut * 0.5, t); maisons.forEach(([X, y, g]) => fumee(x, X, y, t, g)); tours.forEach((X, i) => fanion(x, X, haut - 128, t, "#d6263f", i)); feux.forEach(([X, Y], i) => torche(x, X, Y, t, i)); if (deux) lanternes(x, 0, W, haut + 9, t); lucioles(x, W, bas - 40, bas, t); };
};

/** L'arène du classement : `titre` le bas du titre, écrit sur le ciel, `sol` la ligne où se posent les pierres du podium ; le clan remplit les gradins. */
export const arene = (W, H, titre, sol, passant) => {
  const PAS = 21, mur = 34, RANGS = borne(Math.floor((sol - mur - titre - 40) / PAS), 2, 6), h0 = sol - mur, haut = h0 - RANGS * PAS, c = new Cases(W, H), m = maconnerie(G.pierre, 3, 9, 18), feux = [];
  for (let x = R(W / 2) % 92; x < W; x += 92) feux.push([x, h0 + 11]);
  ciel(c, W, haut + 20); lune(c, R(W * 0.12), R(haut * 0.36), 13); montagnes(c, W, haut + 14, Math.min(90, haut * 0.5), 19);
  for (let y = haut - 12; y < h0; y++) for (let x = 0; x < W; x++) { const d = y - haut; if (d < 0) { if ((x % 26) < 17 || d > -5) c.px(x, y, d === -12 || (d === -4 && (x % 26) >= 17) ? teinte(G.pierre, 0.9, x, y) : m(x, y, 0.42)); continue; } const j = d % PAS, u = d / (RANGS * PAS); c.px(x, y, j === 0 ? teinte(G.pierre, 0.62 + u * 0.3, x, y) : j < 4 ? teinte(G.pierre, 0.5 + u * 0.16 + (nuage(x / 5, y) - 0.5) * 0.2, x, y) : teinte(G.pierre, 0.12 + u * 0.12 + (nuage(x / 6, y / 4) - 0.5) * 0.16, x, y)); }
  // Le mur de l'arène, ses torches et ses boucliers
  for (let y = h0; y < sol; y++) for (let x = 0; x < W; x++) { let v = 0.36; for (const [X, Y] of feux) if (Math.abs(x - X) < 50) v += borne(1 - Math.hypot(x - X, y - Y) / 50) * 0.36; const j = y - h0; c.px(x, y, j < 5 ? teinte(G.or, 0.72 - j * 0.12 + (x % 8 < 4 ? 0.1 : -0.1), x, y) : m(x, y, v - (j > mur - 5 ? 0.24 : 0))); }
  for (let i = 0; i < feux.length + 1; i++) { const X = (feux[0]?.[0] ?? 0) - 46 + i * 92; for (const [d, g] of [[-19, G.rouge], [0, G.or], [19, G.bleu]]) for (let y = -8; y <= 8; y++) for (let q = -8; q <= 8; q++) { const e = Math.hypot(q, y); if (e < 8.6) c.px(X + d + q, h0 + 19 + y, e > 7 ? "#dfe6f8" : e < 2.4 ? G.or[5 - (q > 0 ? 1 : 0)] : g[(Math.abs(q) < 1.5 || Math.abs(y) < 1.5) && d ? 4 : 3 - (q + y > 5 ? 1 : 0)]); } }
  // Le sable, ratissé, plus clair au pied du podium
  for (let y = sol; y < H; y++) for (let x = 0; x < W; x++) { const d = y - sol, l = 0.74 - Math.hypot((x - W / 2) / W, d / 420) * 0.62; c.px(x, y, teinte(G.sable, Math.max(0.3, l) + (nuage(x / 12, y / 3) - 0.5) * 0.36 - (d < 4 ? 0.3 - d * 0.07 : 0) + (hasard(x, y) > 0.992 ? 0.4 : 0), x, y)); }
  const fixe = c.toile(), gens = [], tetes = new Map();
  const tete = (i, r) => { const cle = `${i % 40}|${r}`; let s = tetes.get(cle); if (!s) { s = Object.assign(document.createElement("canvas"), { width: 48, height: 40 }); const y = s.getContext("2d"); y.drawImage(passant(700 + (i % 40)), 0, 0); y.globalCompositeOperation = "source-atop"; y.fillStyle = "#0c1440"; y.globalAlpha = 0.5 - r * 0.075; y.fillRect(0, 0, 48, 40); tetes.set(cle, s); } return s; };
  for (let r = 0; r < RANGS; r++) for (let i = 0; i * 31 < W + 40; i++) gens.push([i * 31 - 30 + (r % 2) * 15 + R(hasard(i, r) * 5), haut + r * PAS + PAS, r, i * 7 + r * 13]);
  return (x, t) => {
    x.drawImage(fixe, 0, 0); etoiles(x, W, haut * 0.8, t, 18); for (let i = 0, X = 26; X < W; i++, X += 78) fanion(x, X, haut - 38, t, i % 2 ? "#3a5cc4" : "#d6263f", i);
    // La ola passe de gauche à droite, rang après rang, puis tout le monde souffle
    for (const [X, y, r, n] of gens) { const o = X / W - ((t * 0.32) % 2.2) + 0.3 + r * 0.03, saut = Math.abs(o) < 0.12 ? Math.cos(o / 0.12 * Math.PI / 2) * 9 : Math.max(0, S(t * 3 + n)) * 1.2, s = tete(n, r); x.save(); x.beginPath(); x.rect(X, 0, 48, y); x.clip(); x.drawImage(s, X, R(y - 27 - saut)); x.restore(); }
    feux.forEach(([X, Y], i) => torche(x, X, Y, t, i)); lanternes(x, 0, W, haut - 26, t); lucioles(x, W, sol, H, t, 14, 3);
  };
};

/** Une pierre taillée pour les marches du podium. */
export const pierreDeMarche = (gamme) => { const c = new Cases(108, 108), m = maconnerie(G[gamme], 9, 12, 27); for (let y = 0; y < 108; y++) for (let x = 0; x < 108; x++) c.px(x, y, m(x, y, 0.46)); return c.toile(); };

/** La cour d'honneur des plus utiles : un étendard derrière chacun, à la couleur de sa place, et des dalles éclairées. */
export const cour = (W, H, sol, places) => {
  const haut = R(sol * 0.36), feux = [], c = new Cases(W, H), l = places.length > 1 ? Math.min(23, R((places[1][0] - places[0][0]) * 0.34)) : 20;
  places.forEach(([X], i) => { if (i) feux.push([R((X + places[i - 1][0]) / 2), haut + 46]); });
  const pas = places.length > 1 ? places[1][0] - places[0][0] : 90; for (let X = places[0][0] - pas / 2; X > 0; X -= pas) feux.push([R(X), haut + 46]); feux.push([R(places.at(-1)[0] + pas / 2), haut + 46]);
  ciel(c, W, haut + 4); lune(c, R(W * 0.3), R(haut * 0.42), 12); montagnes(c, W, haut, haut * 0.55, 31);
  for (let i = 0; i < W / 14; i++) sapin(c, R(i * 14 + hasard(i, 81) * 9), haut, 20 + hasard(i, 82) * 20);
  tour(c, R(W * 0.1), haut, 44, 15); rempart(c, 0, W, haut, sol, feux, 8);
  places.forEach(([X, g]) => etendard(c, X, haut + 11, sol - haut - 16, l, G[g]));
  // Des dalles qui fuient, une allée rouge jusqu'aux champions
  for (let y = sol; y < H; y++) for (let x = 0; x < W; x++) { const d = (y - sol + 4) / (H - sol + 4), X = (x - W / 2) / (0.4 + d * 0.9), a = (Math.floor(X / 26 + 400) + Math.floor(20 / (d + 0.16))) & 1; c.px(x, y, y - sol < 2 ? teinte(G.or, 0.76 - (y - sol) * 0.3, x, y) : y - sol < 11 ? teinte(G.rouge, 0.5 - (y - sol) * 0.025 + (nuage(x / 5, y / 2) - 0.5) * 0.2, x, y) : y - sol < 13 ? teinte(G.or, 0.55, x, y) : teinte(G.pierre, (a ? 0.44 : 0.24) + (nuage(x / 8, y / 3) - 0.5) * 0.18, x, y)); }
  const fixe = c.toile();
  return (x, t) => { x.drawImage(fixe, 0, 0); etoiles(x, W, haut * 0.7, t, 14); for (let i = 0, X = 30; X < W; i++, X += 96) fanion(x, X, haut - 38, t, i % 2 ? "#3a5cc4" : "#d6263f", i); feux.forEach(([X, Y], i) => torche(x, X, Y, t, i, 0.7)); lucioles(x, W, haut + 20, sol, t, 12, 5); };
};

/**
 * Un seul village d'un bout à l'autre de quatre écrans : la place où l'on regarde les parties, la porte du rempart où s'affichent les
 * victoires, le marché, puis la clairière du grand feu. `cam` : le nombre d'écrans parcourus.
 */
export const village = (W, H, ecrans, passant) => {
  const etroit = W < H, sol = H - (etroit ? 34 : Math.max(38, R(H * 0.17))), large = W * ecrans, hz = sol - R(H * 0.2);
  const fond = new Cases(W, H); ciel(fond, W, hz + 20); lune(fond, R(W * (etroit ? 0.84 : 0.59)), R(H * (etroit ? 0.265 : 0.17)), etroit ? 11 : 14); const nuit = fond.toile();
  const Wm = W + R(W * 0.14 * ecrans), cm = new Cases(Wm, H); montagnes(cm, Wm, sol, H * 0.42, 3, 0.04); const monts = cm.toile();
  const Wl = W + R(W * 0.42 * ecrans), cl = new Cases(Wl, H);
  for (let i = 0; i < Wl / 13; i++) sapin(cl, R(i * 13 + hasard(i, 91) * 10), sol, 40 + hasard(i, 92) * 34);
  for (let i = 0, X = 40; X < Wl; i++, X += 74) if (i % 3 === 1) longue(cl, X, sol - 9, 62, 0.95); else hutte(cl, X, sol - 9, 1.05, i % 2 ? 0.25 : -0.25);
  // La brume du soir pose le lointain derrière le village
  for (let y = 0; y < H; y++) for (let x = 0; x < Wl; x++) cl.ton(x, y, 0.62, "#223274");
  const loin = cl.toile();
  // Ce qui est posé dans le village : [quoi, place en écrans, …]
  const P = (u) => R(u * W), feux = [], fums = [], fans = [], foyers = [], lans = [];
  const poses = [
    // 1 : la place, entre deux tours, un mur pour y tendre l'écran
    [0.02, 60, (c, X) => chene(c, X, sol, 1.5, 2)], [0.17, 50, (c, X) => hutte(c, X, sol, 1.7, 0.2)],
    [0.66, W * 0.38, (c, X) => rempart(c, X - R(W * 0.37), X + R(W * 0.38), sol - R(H * 0.5), sol, feux.map(([a, b]) => [a - P(0.66) + X, b]))],
    [0.285, 30, (c, X) => tour(c, X, sol, R(H * 0.56), 15)],
    // 2 : la porte du rempart, pavoisée
    [1.0, 60, (c, X) => chene(c, X + 6, sol, 1.35, 5)], [1.15, 70, (c, X) => longue(c, X, sol, 92, 1.55)],
    [1.66, W * 0.38, (c, X) => rempart(c, X - R(W * 0.36), X + R(W * 0.37), sol - R(H * 0.62), sol, feux.map(([a, b]) => [a - P(1.66) + X, b]), 11)],
    [1.292, 30, (c, X) => tour(c, X, sol, R(H * 0.66), 16)], [2.03, 30, (c, X) => tour(c, X, sol, R(H * 0.6), 16)],
    // 3 : le marché, ses étals rayés
    ...[0.14, 0.36, 0.62, 0.86].map((u, i) => [2 + u, 70, (c, X) => (i % 2 ? hutte(c, X, sol, 2, 0) : longue(c, X, sol, 104, 1.7))]),
    ...[0.25, 0.5, 0.75].map((u, i) => [2 + u, 40, (c, X) => { for (let j = 0; j < 40; j++) for (const s of [-24, 23]) c.bloc(X + s, sol - j, 2, 1, G.bois[3]); for (let j = 0; j < 14; j++) for (let k = -29; k <= 29; k++) if (j < 11 || (k + 60) % 8 < 5) c.px(X + k, sol - 52 + j, Math.floor((k + 64) / 8) % 2 ? teinte(i % 2 ? G.bleu : G.rouge, 0.6 - j * 0.02, k, j) : teinte(G.torchis, 0.95 - j * 0.03, k, j)); for (let j = 0; j < 13; j++) for (let k = -26; k <= 26; k++) c.px(X + k, sol - j, teinte(G.bois, 0.6 - (j % 5 === 0 ? 0.3 : 0), X + k, j)); }]),
    // 4 : la clairière, ses pierres levées et le grand feu
    [3.02, 60, (c, X) => chene(c, X, sol, 1.9, 7)], ...[0.2, 0.34, 0.47, 0.62, 0.8, 0.93].map((u, i) => [3 + u, 30, (c, X) => menhir(c, X, sol - 1, 44 + (i % 3) * 13)]), [4.0, 60, (c, X) => chene(c, X - 4, sol, 1.8, 9)],
  ];
  for (const u of etroit ? [0.36, 0.95, 1.38, 1.96] : [0.335, 0.97, 1.345, 1.97]) feux.push([P(u), sol - R(H * 0.3)]);
  fums.push([P(0.17), sol - 74, 0], [P(1.15) + 22, sol - 62, 1], [P(2.36), sol - 88, 2], [P(2.14), sol - 66, 3], [P(2.86), sol - 88, 4]);
  fans.push([P(0.285), sol - R(H * 0.56) - 68], [P(1.292), sol - R(H * 0.66) - 68], [P(2.03), sol - R(H * 0.6) - 68]);
  foyers.push([P(etroit ? 3.5 : 3.41), 1.5], [P(2.02) + 60, 0.7]); lans.push([P(2.08), P(3), sol - 96]);
  const plans = Array.from({ length: ecrans }, (_, n) => { const c = new Cases(W, H); for (const [u, l, f] of poses) { const X = P(u) - n * W; if (X + l + 40 > 0 && X - l - 40 < W) f(c, X); } terre(c, W, sol - 3, H, n * W); for (let i = 0; i < W / 6; i++) { const X = hasard(i, 95 + n) * W, h = 2 + hasard(i, 96) * 6; for (let j = 0; j < h; j++) c.px(X + S(j / 3 + i) * 1.4, sol - 3 - j, G.herbe[3 + (j > h / 2 ? 2 : 0)]); } return c.toile(); });
  const herbes = new Cases(large + W, 16); for (let i = 0; i < (large + W) / 3; i++) { const X = hasard(i, 98) * (large + W), h = 4 + hasard(i, 99) * 11; for (let j = 0; j < h; j++) herbes.px(X + S(j / 4 + i) * 2, 15 - j, G.herbe[(j > h * 0.6 ? 4 : 2) - (i % 2)]); } const devant = herbes.toile();
  const troupe = Array.from({ length: !passant ? 0 : etroit ? 3 : 4 }, (_, i) => passant(520 + i * 3));
  return (x, t, cam, allure) => {
    const C = R(cam * W); x.drawImage(nuit, 0, 0); etoiles(x, W, hz * 0.8, t, 26); x.drawImage(monts, -R(C * 0.14), 0); x.drawImage(loin, -R(C * 0.42), 0);
    const vu = (X, m = 60) => X - C > -m && X - C < W + m;
    for (const [X, y, g] of fums) if (vu(X)) fumee(x, X - C, y, t, g);
    for (let n = 0; n < ecrans; n++) if (n * W - C > -W && n * W - C < W) x.drawImage(plans[n], n * W - C, 0);
    fans.forEach(([X, y], i) => vu(X) && fanion(x, X - C, y, t, i % 2 ? "#3a5cc4" : "#d6263f", i));
    feux.forEach(([X, y], i) => vu(X) && torche(x, X - C, y, t, i, 0.75));
    for (const [a, b, y] of lans) if (b > C && a < C + W) lanternes(x, a - C, b - C, y, t);
    for (const [X, k] of foyers) if (vu(X, 140)) { lueurTramee(x, X - C, sol - 20 * k, R(84 * k), "#ff9a3c", 0.75 + 0.1 * S(t * 8)); x.fillStyle = "#3a2010"; for (let i = -3; i <= 3; i++) x.fillRect(R(X - C + i * 5 * k - 3), sol - 3 - (3 - Math.abs(i)), 8, 3); flamme(x, X - C, sol - 4, R(26 * k), R(46 * k + S(t * 6) * 4), t, 3); flamme(x, R(X - C - 9 * k), sol - 3, R(14 * k), R(25 * k), t + 2, 8); flamme(x, R(X - C + 10 * k), sol - 3, R(13 * k), R(22 * k), t + 5, 11); }
    // La troupe avance avec la page, et s'arrête quand elle s'arrête
    const marche = Math.abs(allure) > 0.02, sens = allure < 0 ? -1 : 1;
    troupe.forEach((g, i) => { const X = R(W * (etroit ? 0.2 : 0.045) + i * (etroit ? W * 0.3 : 29)), b = R(H - (i % 2 ? 9 : 4)), p = cam * W / 9 + i * 0.6, h = marche ? Math.abs(S(p)) * 3 : (S(t * 2.2 + i) > 0.6 ? 1 : 0), d = marche ? R(S(p) * 3) : 0; x.save(); x.translate(X, b); x.scale(sens, 1); x.fillStyle = "#04081a80"; x.fillRect(-15, -2, 30, 3); x.drawImage(g, 0, 0, 48, 51, -24, R(-64 - h), 48, 51); x.drawImage(g, 0, 51, 24, 13, -24 + d, -13 - (d > 1 ? 2 : 0), 24, 13); x.drawImage(g, 24, 51, 24, 13, -d, -13 - (d < -1 ? 2 : 0), 24, 13); x.restore(); });
    x.drawImage(devant, -R(C * 1.25) % (large + W), H - 13); lucioles(x, W, sol - 60, H, t, 16, 7);
  };
};
