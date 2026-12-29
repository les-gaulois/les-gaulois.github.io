// La vitrine dans la salle du trésor : pierre émeraude, niches éclairées où reposent de vrais objets du jeu, colonnes sculptées, étendards, torches, tas de statères et sol de marbre qui reflète.
import { Cases, nuage, bruit, hasard, teinte, borne, doux, maconnerie, lueurTramee, flamme } from "./pinceau";
const MUR = ["#04130f", "#0a231c", "#12382c", "#1d5240", "#2f7258", "#54997a", "#97cfac"], MARBRE = ["#24433c", "#44665b", "#6f9184", "#a4bfae", "#d5e4d2", "#fbfff0"], OR = ["#3a2008", "#7a4a10", "#b97b1a", "#e8ad2e", "#ffd95e", "#fff3b4"], NICHE = ["#0a0f1e", "#1a1a2c", "#3a2c30", "#6e4c34", "#b9803a", "#f4c668"], ROUGE = ["#3c0714", "#75102a", "#a81a34", "#d23148", "#f26a72"], BOIS = ["#1a0d08", "#3a2010", "#643a1c", "#92602e", "#c08a48"];
let memo = null;
// Une niche tous les 78, jamais derrière une colonne ; celle du milieu est cachée par le Gaulois
const PAS = 78, places = (W) => { const n = Math.ceil(W / 2 / PAS) + 1, l = []; for (let i = -n; i <= n; i++) if (i) l.push([Math.round(W / 2 + i * PAS), i]); return l; };
const peindre = (W, H, sol) => {
  const c = new Cases(W, H), m = maconnerie(MUR, 6, 10, 19), cx = W / 2, L = places(W), nh = Math.min(58, sol * 0.52), ny = Math.round(sol * 0.74);
  const li = (x, y) => { let v = 0; for (const [X, i] of L) { const T = X + (i > 0 ? -PAS / 2 : PAS / 2); v = Math.max(v, borne(1 - Math.hypot(x - T, (y - sol * 0.44) * 0.8) / 62)); } return v; };
  for (let y = 0; y < sol; y++) for (let x = 0; x < W; x++) c.px(x, y, m(x, y, 0.2 + li(x, y) * 0.42 + (nuage(x / 24, y / 18) - 0.5) * 0.18 - (y < 16 ? (16 - y) * 0.012 : 0)));
  // Une frise d'or tressée, tout en haut, et la plinthe
  for (let x = 0; x < W; x++) { for (let j = 0; j < 11; j++) { const a = Math.sin(x / 4.2) * 3.4, on = Math.abs(j - 5 - a) < 1.3 || Math.abs(j - 5 + a) < 1.3; c.px(x, 6 + j, j === 0 || j === 10 ? teinte(OR, 0.72, x, j) : on ? teinte(OR, 0.66 + a * 0.07, x, j) : teinte(MUR, 0.12, x, j)); } for (let j = 0; j < 7; j++) c.px(x, sol - 7 + j, teinte(MARBRE, j === 0 ? 0.9 : 0.4 - j * 0.04 + (nuage(x / 7, j / 2) - 0.5) * 0.3, x, j)); }
  // Les niches : voûte, fond chaud, tablette de marbre
  for (const [X] of L) for (let y = Math.round(ny - nh); y < ny + 5; y++) for (let i = -21; i <= 21; i++) { const h = ny - y, r = h > nh - 21 ? Math.hypot(i, h - nh + 21) : Math.abs(i); if (r > 21 || (y >= ny && Math.abs(i) > 21)) continue; const x = X + i;
    if (y >= ny) c.px(x, y, teinte(MARBRE, y === ny ? 1 : 0.62 - (y - ny) * 0.12, x, y)); else if (r > 17) c.px(x, y, teinte(OR, 0.62 - (i / 21) * 0.24 + (r > 20 ? -0.4 : r < 18.2 ? 0.26 : 0), x, y)); else c.px(x, y, teinte(NICHE, 0.96 - Math.hypot(i / 1.1, (h - 16) / 1.25) / 30 + (nuage(x / 4, y / 4) - 0.5) * 0.16, x, y)); }
  // Les colonnes cannelées, chapiteau et base dorés
  for (const [X0, n] of L) { const X = X0 + (n > 0 ? -PAS / 2 : PAS / 2); if (Math.abs(n) === 1) continue;
    for (let y = 17; y < sol; y++) for (let i = -8; i <= 8; i++) { const an = i / 8.6, cannel = Math.sin(i * 1.55) * 0.16; c.px(X + i, y, teinte(MARBRE, 0.66 - an * 0.42 + cannel + (nuage((X + i) / 5, y / 14) - 0.5) * 0.2, X + i, y)); }
    for (const [y0, h, s] of [[17, 9, 1], [sol - 12, 12, -1]]) for (let j = 0; j < h; j++) { const l = 12 - Math.round((s > 0 ? j : h - 1 - j) * 0.35); for (let i = -l; i <= l; i++) c.px(X + i, y0 + j, teinte(OR, 0.68 - (i / l) * 0.3 + (j === 0 ? 0.3 : j === h - 1 ? -0.35 : Math.cos(i * 1.1 + j) * 0.1), X + i, y0 + j)); } }
  // Le sol : un damier de marbre qui fuit vers le mur, avec le reflet des niches
  for (let y = sol; y < H; y++) for (let x = 0; x < W; x++) { const d = (y - sol + 3) / (H - sol + 3), X = (x - cx) / (0.22 + d * 0.98), Z = 26 / (d + 0.1), a = (Math.floor(X / 30 + 500) + Math.floor(Z / 11)) & 1; let v = a ? 0.5 : 0.17; v += (nuage(x / 9, y / 3) - 0.5) * 0.14 + (0.5 - Math.abs(x - cx) / W) * 0.28; const p = L.reduce((q, [u]) => Math.max(q, 1 - Math.abs(x - u) / 14), 0); if (p > 0) v += p * 0.3 * (1 - doux(0, 0.5, d)); c.px(x, y, y === sol ? teinte(OR, 0.8, x, y) : p > 0.25 && d < 0.3 ? teinte(NICHE, v + 0.1, x, y) : teinte(["#06201a", "#0d3228", "#1b5140", "#3a7c63", "#7db596", "#d2ecd0"], v, x, y)); }
  // Les tas de statères et un coffre ouvert, sur les côtés
  const tas = (X, l, h, g) => { for (let k = 0; k < l * h * 0.5; k++) { const u = hasard(k, g) * 2 - 1, q = Math.sqrt(hasard(k, g + 1)), x = X + u * l, y = sol + 13 - (1 - u * u) * h * q; c.bloc(x - 2, y, 5, 2, (a, b, i, j) => (j === 0 ? OR[3 + ((k + i) % 3)] : OR[1 + (i > 2 ? 0 : 1)])); } };
  const bord = Math.min(W * 0.2, 104); tas(bord * 0.42, bord * 0.52, 30, 3); tas(W - bord * 0.42, bord * 0.52, 34, 9);
  const co = Math.round(W - bord * 0.98), cy = sol + 16;
  if (W > 260) { for (let y = 0; y < 17; y++) for (let i = 0; i < 34; i++) c.px(co + i, cy - 17 + y, i < 2 || i > 31 || y === 0 || y === 16 || i % 11 === 5 ? teinte(OR, 0.62 - y * 0.02, i, y) : teinte(BOIS, 0.62 - (i / 34) * 0.3 + (bruit(i / 8, y) - 0.5) * 0.4, i, y)); for (let y = 0; y < 11; y++) for (let i = 1; i < 33; i++) c.px(co + i, cy - 30 + y, y < 2 || i < 3 || i > 30 ? teinte(OR, 0.6, i, y) : teinte(BOIS, 0.24, i, y)); for (let k = 0; k < 40; k++) c.bloc(co + 3 + hasard(k, 31) * 25, cy - 18 - hasard(k, 32) * 5, 4, 2, OR[2 + (k % 4)]); for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) c.px(co + 15 + i, cy - 12 + j, j === 2 && i === 2 ? BOIS[0] : OR[4 - (j >> 1)]); }
  // Les étendards du clan, entre les niches du milieu
  for (const s of [-1, 1]) { const X = Math.round(cx + s * PAS * 0.5), h = Math.round(sol * 0.6); for (let y = 0; y < h; y++) for (let i = -10; i <= 10; i++) { if (y > h - 8 && Math.abs(i) < y - h + 9) continue; const pl = Math.sin(i * 0.6 + y / 16) * 0.2, b = Math.abs(i) > 8 || y < 2; c.px(X + i, 18 + y, b ? teinte(OR, 0.68 + pl, X + i, y) : teinte(ROUGE, 0.52 + pl, X + i, y)); } ["..#####.", ".#......", "#.......", "#...###.", "#.....#.", ".#....#.", "..#####."].forEach((r, j) => [...r].forEach((q, i) => { if (q === "#") c.bloc(X - 6 + i * 1.6, 28 + j * 2, 2, 2, j < 3 ? "#fff8df" : "#f2dfae"); })); }
  return c.toile();
};
export const salleDuTresor = (x, W, H, t, sol, objet) => {
  const cle = [W, H, sol].join(); if (memo?.cle !== cle) memo = { cle, c: peindre(W, H, sol) };
  x.drawImage(memo.c, 0, 0);
  const L = places(W), nh = Math.min(58, sol * 0.52), ny = Math.round(sol * 0.74);
  // Dans chaque niche, un objet divin ou légendaire qui flotte, et son éclat
  L.forEach(([X, n], i) => { if (X < -24 || X > W + 24) return; const o = objet(Math.abs(n) * 2 + (n > 0 ? 1 : 0) + Math.floor((t + i * 1.7) / 9) * 5), y = Math.round(ny - 7 + Math.sin(t * 1.5 + i) * 1.6), k = Math.min(1, 30 / o.width, (nh - 14) / o.height); x.fillStyle = "#04130f66"; x.fillRect(X - 9, ny - 1, 18, 1); x.drawImage(o, Math.round(X - (o.width * k) / 2), Math.round(y - o.height * k), Math.round(o.width * k), Math.round(o.height * k)); const e = (t * 0.35 + i * 0.37) % 1; if (e < 0.16) { const a = X - 9 + hasard(i, 4) * 18, b = ny - 14 - hasard(i, 5) * 18; x.fillStyle = "#fff"; x.fillRect(Math.round(a), Math.round(b) - 2, 1, 5); x.fillRect(Math.round(a) - 2, Math.round(b), 5, 1); } });
  // Les torches, sur les colonnes
  for (const [X0, n] of L) { if (Math.abs(n) === 1) continue; const X = X0 + (n > 0 ? -PAS / 2 : PAS / 2), y = Math.round(sol * 0.5); if (X < -20 || X > W + 20) continue; x.fillStyle = "#3a2010"; x.fillRect(X - 2, y, 4, 13); x.fillStyle = "#e8ad2e"; x.fillRect(X - 4, y - 1, 8, 3); x.fillRect(X - 3, y + 9, 6, 2); flamme(x, X, y - 1, 10, 14 + Math.sin(t * 8 + X) * 2, t, n + 9); lueurTramee(x, X, y - 7, 33, "#ffab45", 0.5 + 0.1 * Math.sin(t * 6 + X)); }
  // L'or scintille
  for (let i = 0; i < 12; i++) { const u = (t * 0.6 + hasard(i, 8)) % 1.6; if (u > 0.3) continue; const g = i % 2, X = Math.round((g ? W - 1 : 0) + (g ? -1 : 1) * hasard(i, 9 + Math.floor(t * 0.6 + hasard(i, 8))) * Math.min(W * 0.16, 84)), Y = Math.round(sol + 9 - hasard(i, 10) * 18); x.fillStyle = "#fffbe0"; x.fillRect(X, Y - 1, 1, 3); x.fillRect(X - 1, Y, 3, 1); }
};
