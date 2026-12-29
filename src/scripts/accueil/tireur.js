// Un Gaulois articulé : le vrai dessin du jeu, dont on bouge le buste, la tête, les hanches, les genoux, et qui a deux vrais bras (épaule, coude, main).
import { dessinsDuGaulois } from "../../lib/jeu/gestes-armes";
import { changerObjet } from "../../lib/gaulois";
import { num } from "../../lib/jeu/scenes/pinceau";
export const LT = 104, HT_ = 84, OX = 28, OY = 18, HANCHE = 50, PIED = 62;
const memo = new Map();
export const articuler = (tenue) => { const cle = JSON.stringify(tenue); if (memo.has(cle)) return memo.get(cle); const d = dessinsDuGaulois(changerObjet(tenue, "arme", "aucune")), corps = Uint32Array.from(d.corps, (c) => (c ? num(c) : 0));
  // La manche : la couleur la plus fréquente de l'épaule, et la suivante pour son ombre
  const compte = new Map(); for (let y = 36; y < 41; y++) for (let x = 5; x < 15; x++) { const c = d.corps[y * 48 + x]; if (c && c !== d.couleurs.k) compte.set(c, (compte.get(c) ?? 0) + 1); }
  const [a, b] = [...compte].sort((p, q) => q[1] - p[1]).map((p) => p[0]); const lum = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.6 + parseInt(c.slice(5, 7), 16) * 0.1; const [m1, m2] = [a ?? "#888888", b ?? a ?? "#666666"].sort((p, q) => lum(q) - lum(p));
  const r = { corps, libre: d.brasMobiles, k: num("#1a1410"), s: num(d.couleurs.s ?? "#f0c08a"), S: num(d.couleurs.S ?? "#c98f5a"), m: num(m1), M: num(m2), im: new ImageData(LT, HT_), poings: new ImageData(LT, HT_) }; memo.set(cle, r); return r; };
const capsule = (o, x0, y0, x1, y1, r, f) => { const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1; for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.max(y0, y1) + r; y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.max(x0, x1) + r; x++) { const u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2)), ex = x - x0 - dx * u, ey = y - y0 - dy * u; if (ex * ex + ey * ey <= r * r && x >= 0 && y >= 0 && x < LT && y < HT_) o[y * LT + x] = f(ey, u); } };
/** Le coude, là où deux os de longueur `l` se plient vers le bas. */
const coude = (a, b, l) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, l * l - (d * d) / 4)); return [mx - (dy / d) * h, my + (dx / d) * h]; };
/**
 * `p` : penche (cases par rangée, vers l'arrière), tasse (le bassin descend), tete (la tête en plus, en cases), pa / pb (le pied avant / arrière : [avance, lève]),
 * ma / mb (la main avant / arrière, en cases du Gaulois). Rend deux images : le corps, puis les poings, pour que la corde passe entre les deux.
 */
export const poser = (A, p) => { const o = new Uint32Array(A.im.data.buffer), q = new Uint32Array(A.poings.data.buffer); o.fill(0); q.fill(0); const ta = Math.round(p.tasse), pt = (x, y, c) => { if (c && x >= 0 && y >= 0 && x < LT && y < HT_) o[y * LT + x] = c; };
  // Les jambes : la hanche suit le bassin, le pied reste où il est posé, le genou plie entre les deux
  for (const [g0, g1, [px, py], ge] of [[24, 36, p.pa, p.genou ?? 2], [12, 24, p.pb, 1]]) { const haut = HANCHE + ta, bas = PIED - Math.round(py), n = bas - haut; for (let j = 0; j < n; j++) { const s = j / (n - 1 || 1), y = HANCHE + Math.round(s * (PIED - HANCHE - 1)), f = Math.min(1, s / 0.62), dx = Math.round(px * f + ge * Math.sin(Math.min(1, s) * Math.PI)); for (let x = g0; x < g1; x++) pt(OX + x + dx, OY + haut + j, A.corps[y * 48 + x]); } }
  const dxDe = (y) => -Math.round(p.penche * (HANCHE - y));
  // Les pans qui tombent plus bas que la ceinture (cape, plumes)
  for (let y = HANCHE; y < 64; y++) for (let x = 0; x < 48; x++) if (x < 12 || x > 35) pt(OX + x + Math.round(p.penche * (y - HANCHE) * 0.6), OY + y + ta, A.corps[y * 48 + x]);
  for (let y = HANCHE; y >= 0; y--) { const tete = y < 34, dx = dxDe(y) + (tete ? Math.round(p.tete ?? 0) : 0), dy = ta + (tete ? Math.round(p.teteY ?? 0) : 0); for (let x = 0; x < 48; x++) { if (y > 41 && y < 50 && ((x > 6 && x < 14) || (x > 33 && x < 41))) continue; pt(OX + x + dx, OY + y + dy, A.corps[y * 48 + x]); } }
  // Les deux bras : manche jusqu'au coude, avant-bras nu, poing serré
  const L = 10.5; for (const [ex, m] of [[36, p.ma], [12, p.mb]]) { const e = [OX + ex + dxDe(40), OY + 40 + ta], h = [OX + m[0], OY + m[1]], c = coude(e, h, Math.min(L, Math.hypot(h[0] - e[0], h[1] - e[1]) / 2 + 1.4)); for (const [a, b] of [[e, c], [c, h]]) capsule(o, ...a, ...b, 3.5, () => A.k); capsule(o, ...e, ...c, 2.5, (v) => (v > 0.8 ? A.M : A.m)); capsule(o, ...c, ...h, 2.4, (v) => (v > 0.8 ? A.S : A.s));
    const hx = Math.round(h[0]), hy = Math.round(h[1]); for (let y = -4; y <= 3; y++) for (let x = -3; x <= 3; x++) { const bord = y === -4 || y === 3 || Math.abs(x) === 3; if ((y === -4 || y === 3) && Math.abs(x) > 1) continue; if ((y === -3 || y === 2) && Math.abs(x) === 3) continue; const X = hx + x, Y = hy + y; if (X < 0 || Y < 0 || X >= LT || Y >= HT_) continue; q[Y * LT + X] = bord ? A.k : y === 2 || x === 2 || (y === 0 && x > -2) ? A.S : A.s; } }
  return A; };
const T1 = [], toileDe = (im, n) => { const c = (T1[n] ??= Object.assign(document.createElement("canvas"), { width: LT, height: HT_ })); c.getContext("2d").putImageData(im, 0, 0); return c; };
export const peindre = (x, im, X, sol, k, miroir, n) => { const c = toileDe(im, n); x.save(); x.translate(Math.round(X), Math.round(sol)); x.scale(miroir ? -k : k, k); x.drawImage(c, -OX - 24, -OY - PIED); x.restore(); };
