// Le pinceau en cases : tout le décor d'une scène est peint case par case, sur la même grille que les paysages du jeu, avec leur trame.
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const trame = (x, y) => B4[(y & 3) * 4 + (x & 3)];
export const borne = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const doux = (a, b, v) => { const t = borne((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mele = (a, b, u) => a + (b - a) * u;
export const hasard = (x, y = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const bruit = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mele(mele(hasard(X, Y), hasard(X + 1, Y), a), mele(hasard(X, Y + 1), hasard(X + 1, Y + 1), a), b); };
export const nuage = (x, y) => bruit(x, y) * 0.55 + bruit(x * 2.1 + 9, y * 2.1 + 4) * 0.3 + bruit(x * 4.3 + 3, y * 4.3 + 7) * 0.15;
export const coul = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const paquet = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;
const vus = new Map();
export const num = (h) => { if (typeof h === "number") return h; let v = vus.get(h); if (v === undefined) vus.set(h, (v = paquet(...coul(h)))); return v; };
/** `v` de 0 (sombre) à 1 (clair) dans une gamme : la trame mêle deux teintes voisines, jamais d'aplat ni de dégradé flou. */
export const teinte = (gamme, v, x, y) => { const n = gamme.length - 1, q = borne(v) * n, i = Math.min(n, Math.floor(q + trame(x, y))); return num(gamme[i]); };

export class Cases {
  constructor(w, h) { this.w = Math.max(1, Math.round(w)); this.h = Math.max(1, Math.round(h)); this.d = new Uint32Array(this.w * this.h); }
  px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = num(c); }
  lu(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  bloc(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, typeof c === "function" ? c(x + i, y + j, i, j) : c); }
  /** Assombrit (k < 1) ou éclaire une case déjà peinte. */
  ton(x, y, k, vers) { const p = this.lu(x, y); if (!p) return; const a = [p & 255, (p >> 8) & 255, (p >> 16) & 255]; const v = vers ? coul(vers) : null; const f = (i) => Math.round(borne(v ? mele(v[i], a[i], k) : a[i] * k, 0, 255)); this.d[(y | 0) * this.w + (x | 0)] = paquet(f(0), f(1), f(2)); }
  poser(l, x, y, cs) { l.forEach((r, j) => [...r].forEach((k, i) => { if (cs[k]) this.px(x + i, y + j, cs[k]); })); }
  toile() { const c = document.createElement("canvas"); c.width = this.w; c.height = this.h; c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h), 0, 0); return c; }
}
/** Une maçonnerie aux pierres inégales : chaque assise a ses hauteurs, chaque pierre sa teinte, un joint creux et une arête claire. */
export const maconnerie = (gamme, graine = 0, H = 6, L = 10) => {
  const memo = new Map();
  const assise = (j) => { let a = memo.get(j); if (!a) { a = []; let x = -Math.floor(hasard(j, graine) * L); while (x < 1400) { const l = Math.round(L * (0.65 + hasard(x, j + graine) * 0.8)); a.push([x, l, hasard(x + 7, j * 3 + graine)]); x += l; } memo.set(j, a); } return a; };
  return (x, y, lum = 0.5) => {
    const j = Math.floor(y / H), dy = y - j * H, a = assise(j), i = a.findIndex(([d, l]) => x >= d && x < d + l), [d, l, r] = a[Math.max(0, i)];
    if (dy === H - 1 || x === d + l - 1) return teinte(gamme, lum * 0.45 - 0.06, x, y);
    let v = lum + (r - 0.5) * 0.26 + (nuage(x / 3, y / 3) - 0.5) * 0.3;
    if (dy === 0) v += 0.16; else if (dy === H - 2) v -= 0.12;
    if (x === d) v += 0.09;
    return teinte(gamme, v, x, y);
  };
};
/** Une lueur tramée, posée par-dessus un décor : des cases pleines, de plus en plus rares en s'éloignant. */
const halos = new Map();
export const lueurTramee = (x, cx, cy, r, c, force = 1, ap = 1) => {
  // Un halo en trame : quatre transparences mêlées case par case, sans aucun rond visible
  const R = Math.max(3, Math.round(r / 3) * 3), cle = R + c + ap; let h = halos.get(cle);
  if (!h) { const l = R * 2 + 1, m = Math.round(R * ap) * 2 + 1; h = Object.assign(document.createElement("canvas"), { width: l, height: m }); const y = h.getContext("2d"), im = y.createImageData(l, m), v = num(c), o = new Uint32Array(im.data.buffer);
    for (let b = 0; b < m; b++) for (let a = 0; a < l; a++) { const d = Math.hypot(a - R, (b - (m >> 1)) / ap) / R; if (d >= 1) continue; const q = Math.floor((1 - d) ** 1.9 * 9 + trame(a, b)) / 9; if (q > 0) o[b * l + a] = ((v & 0xffffff) | (Math.round(Math.min(1, q) * 150) << 24)) >>> 0; }
    y.putImageData(im, 0, 0); halos.set(cle, h); }
  const g = x.globalAlpha; x.globalAlpha = Math.max(0, Math.min(1, force)); x.drawImage(h, Math.round(cx) - R, Math.round(cy) - (h.height >> 1)); x.globalAlpha = g;
};
/** Une flamme en cases, qui se tord : un cœur clair, trois teintes, des étincelles. */
export const flamme = (x, cx, sol, w, h, t, g = 0) => {
  const C = ["#fff6c0", "#ffd84a", "#ff9a2e", "#e2451f"];
  for (let j = 0; j < h; j++) { const u = j / h, larg = w * (1 - u) ** 0.75 * (0.82 + 0.3 * bruit(g + j * 0.35, t * 7 + g)) * (u < 0.16 ? 0.72 + u * 1.7 : 1), dx = Math.sin(t * 6 + j * 0.42 + g) * u * w * 0.24 + (bruit(t * 4 + g, j * 0.22) - 0.5) * u * w * 0.6;
    for (let q = 3; q >= 0; q--) { const l = Math.round(larg * [0.3, 0.56, 0.8, 1][q] * (q < 2 ? borne(1.35 - u * 1.5) : 1)); if (l < 1) continue; x.fillStyle = C[q]; x.fillRect(Math.round(cx + dx - l / 2), sol - j, l, 1); } }
  for (let i = 0; i < 5; i++) { const u = (t * (0.5 + hasard(i, 3) * 0.5) + hasard(i, g * 9 + 1)) % 1; x.globalAlpha = 1 - u; x.fillStyle = i % 2 ? "#ffd84a" : "#ff8a2c"; x.fillRect(Math.round(cx + Math.sin(u * 7 + i * 2) * w * 0.55), Math.round(sol - h * (0.7 + u * 1.3)), 1, 1); }
  x.globalAlpha = 1;
};
