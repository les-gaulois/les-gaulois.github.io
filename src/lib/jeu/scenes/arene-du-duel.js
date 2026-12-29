// Le duel sur la terre ferme : le camp du clan, une barrière et ses boucliers, la foule derrière, un rond de terre battue.
import { Cases, nuage, bruit, hasard, teinte, trame, borne } from "./pinceau";
const PRE = ["#1c3a1e", "#2a5426", "#3d7030", "#558c37", "#76a944", "#9fc658"], TERRE = ["#3a2413", "#573619", "#785026", "#99703a", "#b98f50", "#d6b273", "#edd29a"], BOIS = ["#2a170c", "#432613", "#61391d", "#82512b", "#a56f40", "#c8935c"];
let memo = null;
const sol0 = (W, H, sol) => {
  const cle = [W, H, sol].join();
  if (memo?.cle === cle) return memo;
  const c = new Cases(W, H), y0 = sol - 22;
  for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = (y - y0) / (H - y0), n = nuage(x / (5 + d * 9), y / (2 + d * 3)), f = bruit(x / 1.7, y / 1.6), ex = (x - W / 2) / (W * 0.5), ey = (y - sol - 3) / 19, r = 1 - ex ** 4 - ey * ey + (n - 0.5) * 0.5;
    if (y < y0 + 2 * bruit(x / 3, 1)) continue;
    if (r > trame(x, y) * 0.24) { let v = 0.62 - Math.abs(ey) * 0.22 + (n - 0.5) * 0.55 + (f - 0.5) * 0.28 - (r < 0.3 ? 0.14 : 0); if (hasard(x, y) > 0.99) v = 0.98; c.px(x, y, teinte(TERRE, v, x, y)); }
    else c.px(x, y, teinte(PRE, 0.5 - d * 0.22 + (n - 0.5) * 0.7 + (f - 0.5) * 0.3, x, y));
  }
  for (let i = 0; i < W / 9; i++) { const x = Math.floor(hasard(i, 1) * W), y = Math.floor(sol - 12 + hasard(i, 2) * 24), l = 2 + Math.floor(hasard(i, 3) * 3); for (let a = 0; a < l; a++) { c.px(x + a, y - 1, "#e6dfd0"); c.px(x + a, y, "#a19888"); c.px(x + a, y + 1, TERRE[1]); } }
  for (let i = 0; i < W * 0.7; i++) { const x = Math.floor(hasard(i, 21) * W), y = H - Math.floor(hasard(i, 22) * 3), l = 3 + Math.floor(hasard(i, 23) * 7 * Math.abs((x / W) * 2 - 1) + 1); for (let j = 0; j < l; j++) c.px(x + (j > 3 ? (i % 2 ? 1 : -1) : 0), y - j, PRE[borne(1 + Math.floor((j / l) * 4), 0, 5)]); }
  // La barrière, ses poteaux et ses boucliers
  const b = new Cases(W, 40);
  for (const [y, h] of [[12, 4], [25, 4]]) for (let x = 0; x < W; x++) for (let j = 0; j < h; j++) b.px(x, y + j, j === 0 ? BOIS[5] : j === h - 1 ? BOIS[0] : teinte(BOIS, 0.62 + (bruit(x / 9, y + j) - 0.5) * 0.5, x, j));
  const pas = 37, d0 = Math.round((W / 2) % pas);
  for (let i = -1; i * pas < W + pas; i++) {
    const x = d0 + i * pas - 18;
    b.bloc(x, 4, 6, 34, (X, Y, p, q) => (q === 0 && (p === 0 || p === 5) ? 0 : p === 0 ? BOIS[5] : p === 5 ? BOIS[0] : q < 2 ? BOIS[5] : teinte(BOIS, 0.7 - p * 0.09 + (bruit(p, q / 5 + i) - 0.5) * 0.4, X, Y)));
    b.bloc(x - 1, 14, 8, 2, "#d8b27a"); b.bloc(x - 1, 27, 8, 2, "#d8b27a");
    const cx = x + 21, R = [["#7a1022", "#c8203a", "#ef5566"], ["#1a3488", "#2f5fd0", "#6d9cf6"]][((i % 2) + 2) % 2];
    for (let y = -10; y <= 10; y++) for (let X = -10; X <= 10; X++) { const D = Math.hypot(X, y); if (D > 10.4) continue; const q = X + y; b.px(cx + X, 21 + y, D > 9.4 ? "#1a1410" : D > 7.8 ? (q < 0 ? "#ffe27a" : "#a86f16") : D < 2.6 ? (q < 0 ? "#fff6c8" : "#d99a24") : Math.abs(X) < 1 || Math.abs(y) < 1 ? "#ffd84a" : R[q < -5 ? 2 : q > 5 ? 0 : 1]); }
  }
  return (memo = { cle, sol: c.toile(), barriere: b.toile() });
};
export const arene = (x, W, H, t, sol, fond, passant, choc) => {
  const f = fond("p1-camp");
  x.fillStyle = "#4d8fd8"; x.fillRect(0, 0, W, H);
  if (f.complete && f.naturalWidth) { const l = Math.max(640, W); x.drawImage(f, Math.round((W - l) / 2), Math.min(0, Math.round(H * 0.2) - 165), l, 360); }
  const M = sol0(W, H, sol), n = Math.ceil(W / 25) + 1;
  x.fillStyle = "#3d7030"; x.fillRect(0, sol - 24, W, 24);
  for (let i = 0; i < n; i++) {
    const X = Math.round(W / 2 + (i - (n - 1) / 2) * 25), saute = Math.round(Math.max(0, Math.sin(t * 5.2 + i * 1.9)) * (1.5 + choc * 7));
    x.save(); x.translate(X, sol - 14 - saute - (i % 2) * 5); if (X > W / 2) x.scale(-1, 1); x.drawImage(passant(520 + i), -24, -64); x.restore();
  }
  x.fillStyle = "#1a2a5c"; x.globalAlpha = 0.36; x.fillRect(0, 0, W, sol - 14); x.globalAlpha = 1;
  x.drawImage(M.sol, 0, 0);
  x.fillStyle = "#1a0f0855"; x.fillRect(0, sol - 13, W, 4);
  x.drawImage(M.barriere, 0, sol - 49);
};
