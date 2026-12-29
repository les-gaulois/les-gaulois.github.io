// La loterie sur un vrai théâtre : une arche de pierre ouverte sur le village la nuit, deux rideaux de velours noués, des lanternes, des braseros, des dalles éclairées et le clan de dos.
import { Cases, nuage, bruit, hasard, teinte, borne, doux, mele, maconnerie, lueurTramee, flamme } from "./pinceau";
const PIERRE = ["#0b1030", "#161f4c", "#26336c", "#3b4b8c", "#5a6caf", "#8798d0", "#c3cff0"], VELOURS = ["#22040f", "#470a1c", "#74102a", "#a21a35", "#cd2f49", "#ee6470"], OR = ["#3a2008", "#7a4a10", "#b97b1a", "#e8ad2e", "#ffd95e", "#fff3b4"], DALLE = ["#0c1130", "#1a2350", "#2c3a74", "#455694", "#6b7dbb", "#a9b8e6"], BRONZE = ["#1c1320", "#3f2a2a", "#6e4a34", "#a8743c", "#dca860"];
let memo = null;
const lanternes = (W) => { const l = [], n = Math.max(5, Math.round(W / 34)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; l.push([Math.round(u * W), Math.round(20 + Math.sin(((u * 3) % 1) * Math.PI) * 11), i]); } return l; };
// La largeur d'un rideau à chaque hauteur : ample en haut, serré par sa cordelière, évasé en bas
const ampleur = (y, W, sol) => { const L = Math.min(W * 0.17, 74), n = sol * 0.62; return y < n ? mele(L, L * 0.42, doux(sol * 0.1, n, y) ** 1.4) : mele(L * 0.42, L * 0.7, doux(n, sol, y) ** 0.7); };
const peindre = (W, H, sol) => {
  const c = new Cases(W, H), m = maconnerie(PIERRE, 4, 9, 17), cx = W / 2, ra = Math.min(W * 0.36, 168), ha = sol * 0.86;
  // L'arche : l'ouverture reste vide, le village se voit au travers
  for (let y = 0; y < sol; y++) for (let x = 0; x < W; x++) {
    const X = (x + 0.5 - cx) / ra, Y = (sol - y) / ha, d = Y < 0.45 ? Math.abs(X) : Math.hypot(X, (Y - 0.45) / 0.55);
    if (d < 1) continue;
    if (d < 1.085) { const an = Y < 0.45 ? Math.floor(y / 11) : Math.floor(Math.atan2(Y - 0.45, X) * 9), bord = d > 1.07 || d < 1.012; c.px(x, y, teinte(PIERRE, (bord ? 0.86 : 0.58) + (hasard(an, X > 0 ? 3 : 8) - 0.5) * 0.24 + (nuage(x / 3, y / 3) - 0.5) * 0.2, x, y)); continue; }
    c.px(x, y, m(x, y, 0.24 + 0.2 * borne(1.5 - d) + (nuage(x / 22, y / 16) - 0.5) * 0.16));
  }
  // La scène, en dalles qui fuient, plus claires devant les gagnants
  for (let y = sol; y < H; y++) for (let x = 0; x < W; x++) {
    const d = y - sol, X = (x - cx) / (1 + d * 0.05), r = d < 4 ? 0 : d < 11 ? 1 : 2, j = (((X + r * 15) % 30) + 30) % 30 < 1 || d === 4 || d === 11, l = 0.62 - Math.abs(x - cx) / (W * 0.72);
    c.px(x, y, d === 0 ? teinte(DALLE, 1, x, y) : teinte(DALLE, (j ? 0.08 : 0.3) + l * (j ? 0.25 : 0.62) + (nuage(x / 6, y / 2) - 0.5) * 0.2, x, y));
  }
  // Le velours : de vrais plis, une frange d'or, une cordelière et son gland
  for (const cote of [0, 1]) for (let y = 0; y < sol + 2; y++) { const a = ampleur(y, W, sol), serre = a / ampleur(0, W, sol);
    for (let i = 0; i < a; i++) { const x = cote ? W - 1 - i : i, u = i / serre, pli = Math.sin(u * 0.62 + Math.sin(y / 30 + u / 20) * 0.5), v = 0.42 + pli * 0.3 + (bruit(u / 3, y / 22) - 0.5) * 0.24 - (i > a - 2 ? 0.3 : 0) + (y / sol) * 0.06; c.px(x, y, y > sol - 5 ? teinte(OR, 0.5 + pli * 0.3 - (y % 2) * 0.12, x, y) : y === sol - 6 ? OR[1] : teinte(VELOURS, v, x, y)); }
    const n = Math.round(sol * 0.62); if (Math.abs(y - n) < 4) for (let i = 0; i < a + 1; i++) c.px(cote ? W - 1 - i : i, y, teinte(OR, 0.75 - Math.abs(y - n + 1) * 0.16 + ((i + y) % 4 === 0 ? 0.2 : 0), i, y)); }
  for (const cote of [0, 1]) { const y0 = Math.round(sol * 0.62) + 3, x0 = Math.round(ampleur(sol * 0.62, W, sol)) - 2; for (let j = 0; j < 17; j++) { const l = j < 7 ? 1 : j < 9 ? 3 : 2; for (let i = -l; i <= l; i++) { const x = cote ? W - 1 - x0 - i : x0 + i; c.px(x, y0 + j, teinte(OR, 0.7 - Math.abs(i) * 0.16 + (j === 7 ? 0.3 : 0) - (j > 9 && i % 2 ? 0.25 : 0), x, j)); } } }
  // Le lambrequin en festons
  const f = Math.max(26, Math.round(W / Math.round(W / 34)));
  for (let x = 0; x < W; x++) { const u = ((x + f / 2) % f) / f - 0.5, h = 9 + Math.sqrt(Math.max(0, 0.25 - u * u)) * 22; for (let y = 0; y < h; y++) c.px(x, y, y > h - 3 ? teinte(OR, 0.62 + (x % 2 ? -0.2 : 0.14) - u * 0.4, x, y) : y < 3 ? teinte(OR, 0.9 - y * 0.25, x, y) : teinte(VELOURS, 0.5 + Math.sin((u * 26) / (0.55 + y / 26)) * 0.24 - u * 0.24 - (y < 5 ? 0.2 : 0), x, y)); }
  return c.toile();
};
const dos = new Map();
/** `coups` : l'éclat de chaque gagnant qui paraît, de 0 à 1, à la couleur de sa médaille. */
export const theatre = (x, W, H, t, sol, fond, passant, coups) => {
  const cle = [W, H, sol].join(); if (memo?.cle !== cle) memo = { cle, c: peindre(W, H, sol) };
  x.fillStyle = "#0d1540"; x.fillRect(0, 0, W, H);
  const f = fond("p6-oppidum"); if (f.complete && f.naturalWidth) { x.drawImage(f, Math.round(W / 2 - 430), Math.round(sol * 0.52 - 128), 640, 360); x.globalAlpha = 0.5; x.fillStyle = "#0b1342"; x.fillRect(0, 0, W, sol); x.globalAlpha = 1; }
  for (let i = 0; i < 26; i++) { x.globalAlpha = 0.45 + 0.55 * Math.sin(t * (1 + hasard(i, 2)) + i * 2) ** 2; x.fillStyle = "#e6edff"; x.fillRect(Math.round(W / 2 + (hasard(i, 5) - 0.5) * W * 0.66), Math.round(sol * (0.16 + hasard(i, 6) * 0.3)), 1, 1); } x.globalAlpha = 1;
  x.drawImage(memo.c, 0, 0);
  // Les lanternes, sur leur fil
  const l = lanternes(W);
  l.forEach(([X, Y, i]) => { const b = Math.round(Math.sin(t * 1.3 + i) * 1), v = 0.62 + 0.2 * Math.sin(t * 5 + i * 2.1); x.fillStyle = "#1a1330"; x.fillRect(X, 14, 1, Y - 14); lueurTramee(x, X + b, Y + 4, 21, i % 3 ? "#ffb347" : "#ff6a4a", v); x.fillStyle = "#6e2a10"; x.fillRect(X - 3 + b, Y, 7, 1); x.fillRect(X - 2 + b, Y + 8, 5, 1); x.fillStyle = i % 3 ? "#ffb52e" : "#f2603c"; x.fillRect(X - 3 + b, Y + 1, 7, 7); x.fillStyle = "#fff0a8"; x.fillRect(X - 1 + b, Y + 2, 3, 4); });
  // Deux braseros de bronze
  const bx = Math.round(ampleur(sol * 0.8, W, sol) + 15);
  if (W > 250) for (const X of [bx, W - bx]) { for (let j = 0; j < 7; j++) { x.fillStyle = BRONZE[j === 0 ? 4 : j < 3 ? 3 : 2]; const w = 10 - j; x.fillRect(X - w, sol - 25 + j, w * 2, 1); } x.fillStyle = BRONZE[2]; x.fillRect(X - 2, sol - 18, 4, 14); x.fillStyle = BRONZE[3]; x.fillRect(X - 2, sol - 18, 1, 14); x.fillRect(X - 7, sol - 4, 14, 4); flamme(x, X, sol - 25, 15, 17 + Math.sin(t * 7 + X) * 2, t, X % 9); lueurTramee(x, X, sol - 32, 36, "#ff9a3c", 0.55); }
  for (const { X, Y, a, c } of coups) if (a > 0.02) lueurTramee(x, X, Y, 54, c, a);
  return () => {
    // Le clan, de dos, au pied de la scène
    if (H - sol < 20) return; const n = Math.ceil(W / 27) + 1, joie = Math.max(0, ...coups.map((c) => c.a));
    for (let i = 0; i < n; i++) { let s = dos.get(i); if (!s) { s = Object.assign(document.createElement("canvas"), { width: 48, height: 34 }); const y = s.getContext("2d"); y.drawImage(passant(640 + i), 0, 0); y.globalCompositeOperation = "source-atop"; y.fillStyle = "#0a1034"; y.globalAlpha = 0.95; y.fillRect(0, 0, 48, 64); dos.set(i, s); } x.drawImage(s, Math.round(i * 27 - 36 + (i % 2) * 5), Math.round(H - 23 + (i % 3) * 3 - Math.abs(Math.sin(t * 7 + i * 1.7)) * (0.8 + joie * 7))); }
  };
};
