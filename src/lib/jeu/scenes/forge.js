// La forge refaite en cases, comme les paysages du jeu : pierre noircie, poutres, foyer voûté et sa hotte, soufflet, râtelier de vraies armes, enclume sur son billot. Le feu éclaire tout.
import * as G from "../gestes-armes";
import { nuage, bruit, hasard, teinte, borne, doux, mele, maconnerie, lueurTramee, flamme, Cases } from "./pinceau";
const MUR = ["#120b16", "#22151f", "#38232b", "#543537", "#7a4d42", "#a86d4e", "#dc9c63"], BOIS = ["#170c08", "#2c180d", "#472814", "#69401f", "#8f5c30", "#bb8248", "#e8b06c"], FER = ["#0e1120", "#1c2238", "#313b5a", "#4e5b80", "#7986ab", "#b3bfda", "#f2f6ff"], SOL = ["#100a12", "#1f141b", "#352228", "#523534", "#7a5040", "#a97350"];
const ARC = ["#1c1218", "#3a2428", "#5e3b36", "#8d5c48", "#c08558", "#f0b878"];
const ENCLUME = [
  "..........kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
  ".kkkkkkkkkwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwk..",
  "kllllllllllvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvk..",
  ".kkmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmk..",
  "...kkkmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmdk..",
  "......kkkddddddddddddddddddddddddddddddddddddkk...",
  ".........kkkkkkddddddddddddddddddddddkkkkkkkk.....",
  "...............kkdmmmmmmmmmmmmmmdkk...............",
  ".................kdmmmmmmmmmmmmdk.................",
  ".................kdmmmmmmmmmmmmdk.................",
  "................kdmmmmmmmmmmmmmmdk................",
  "..............kkdmmmmmmmmmmmmmmmmdkk..............",
  "............kkdmmmmmmmmmmmmmmmmmmmmdkk............",
  "...........klllllllllllllllllllllllllllk..........",
  "...........kdddddddddddddddddddddddddddk..........",
  "...........kkkkkkkkkkkkkkkkkkkkkkkkkkkkk..........",
];
const SUITE = ["epique", "mystique", "legendaire"], CO = [3.05, 3.8, 4.55], P = 8.6;
// Dans une petite tuile, le râtelier tomberait sur le forgeron et le soufflet sur l'enclume : ils n'y sont pas.
const place = (W, H) => { const sol = H - Math.round(H * 0.14), ax = Math.round(W * 0.5), fx = Math.round(Math.min(W - 34, W * 0.835)); return { sol, ax, fx, ay: sol - 23, ratelier: sol - Math.round(H * 0.3) > 100, soufflet: fx - ax > 86 }; };

export const creerForge = (O) => {
  const { combattant, verser, tirer, obj, COUL, gerbe, spr, sortie } = O;
  let forgeron, murs = null; const propres = new Map();
  // Les dessins d'armes portent un bout de la main du Gaulois : au râtelier, personne ne les tient
  const propre = (o) => { if (!propres.has(o)) { const c = Object.assign(document.createElement("canvas"), { width: o.width, height: o.height }), y = c.getContext("2d"); y.drawImage(o, 0, 0); const d = y.getImageData(0, 0, o.width, o.height), p = d.data; for (let i = 0; i < p.length; i += 4) if ((i / 4) % o.width < 6 && (i / 4 / o.width) > o.height * 0.7 && p[i] > 190 && p[i + 1] > 130 && p[i + 1] < 215 && p[i + 2] > 95 && p[i + 2] < 185) p[i + 3] = 0; y.putImageData(d, 0, 0); propres.set(o, c); } return propres.get(o); };
  // Trois lumières du même décor : braise, feu, coup de marteau. On passe de l'une à l'autre, jamais de voile flou
  const peindreLeDecor = (W, H, F) => {
    const { sol, ax, fx, ay, ratelier } = place(W, H), m = maconnerie(MUR, 3, 9, 17), arc = maconnerie(ARC, 8, 7, 11), c = new Cases(W, H);
    const li = (x, y) => borne(1.05 - Math.hypot(x - fx, (y - sol + 22) * 1.15) / 178) ** 1.5 * F;
    for (let y = 0; y < sol; y++) for (let x = 0; x < W; x++) c.px(x, y, m(x, y, 0.13 + li(x, y) * 0.72 + (nuage(x / 26, y / 18) - 0.5) * 0.14));
    // Le sol dallé, luisant devant le feu
    for (let y = sol - 5; y < H; y++) for (let x = 0; x < W; x++) {
      const d = y - sol + 5, X = (x - W / 2) / (0.75 + d * 0.022), r = d < 6 ? 0 : d < 14 ? 1 : 2, a = Math.floor((X + r * 13) / 27), j = (((X + r * 13) % 27) + 27) % 27 < 1.1 || d === 0 || d === 6 || d === 14;
      c.px(x, y, teinte(SOL, (j ? 0.02 : 0.2 + (hasard(a, r) - 0.5) * 0.18) + li(x, y) * (j ? 0.3 : 0.78) + (nuage(x / 5, y / 2) - 0.5) * 0.2, x, y));
    }
    // Les poutres
    const yp = Math.round(H * 0.3), poutre = (x0, y0, w, h) => c.bloc(x0, y0, w, h, (x, y, i, j) => { const u = w > h ? j / h : i / w, fil = w > h ? bruit(x / 14, j * 1.3) : bruit(i * 1.3, y / 14); return teinte(BOIS, (u < 0.14 ? 0.56 : u > 0.82 ? 0.04 : 0.24) + (fil - 0.5) * 0.36 + li(x, y) * 0.6, x, y); });
    for (let x = 0; x < W; x++) for (let j = 0; j < 6; j++) c.ton(x, yp + 10 + j, 0.5 + j * 0.08);
    poutre(0, yp, W, 10); for (let i = 0; i < 6; i++) poutre(Math.round((i + 0.3) * (W / 6)), yp - 7, 9, 8);
    poutre(7, yp + 10, 9, sol - yp - 14);
    for (let i = 0; i < 17; i++) for (let q = 0; q < 6; q++) c.px(16 + i, yp + 27 - i + q, teinte(BOIS, (q === 0 ? 0.6 : q === 5 ? 0 : 0.25) + li(16 + i, yp + 20) * 0.5, i, q));
    // Le râtelier, où pendent de vraies armes du jeu
    const ry = yp + 21, rx = Math.round(W * 0.115), rl = Math.round(W * 0.27);
    if (ratelier) c.bloc(rx, ry, rl, 4, (x, y, i, j) => teinte(BOIS, (j === 0 ? 0.75 : 0.34) + li(x, y) * 0.4, x, y));
    if (ratelier) for (let i = 0; i < rl; i += 13) { c.px(rx + i + 4, ry + 4, FER[5]); c.px(rx + i + 4, ry + 5, FER[3]); }
    // La hotte, l'arc du foyer, sa gorge
    const hw = 31, h0 = sol - 66;
    for (let y = 0; y < h0; y++) { const l = Math.round(mele(15, hw + 3, borne((y - yp + 6) / (h0 - yp + 6)) ** 1.3)); for (let x = -l; x <= l; x++) c.px(fx + x, y, Math.abs(x) === l ? "#120b16" : arc(fx + x, y, 0.22 + li(fx + x, y) * 0.42 - (x / l) * 0.16)); }
    c.bloc(fx - hw - 5, h0 - 1, hw * 2 + 10, 6, (x, y, i, j) => teinte(BOIS, (j === 0 ? 0.85 : j === 5 ? 0.05 : 0.42) + (bruit(x / 8, j) - 0.5) * 0.4, x, y));
    for (let y = h0 + 5; y < sol; y++) for (let x = -hw; x <= hw; x++) {
      const gy = y - (h0 + 31), r = Math.hypot(x, Math.min(0, gy)), X = fx + x;
      if (r < 20 && y < sol - 12) { c.px(X, y, teinte(["#0a0508", "#2a0d0a", "#5e1c10", "#a33a18", "#ee7a2c"], F * 0.6 - r / 48 + (y - sol) / 190 + 0.1, X, y)); continue; }
      if (r < 27 && gy < 0) { const an = (Math.atan2(gy, x) / Math.PI) * 11, joint = Math.abs(an - Math.round(an)) < 0.07; c.px(X, y, r > 26 || joint ? ARC[0] : teinte(["#5e3b36", "#8d5c48", "#c08558", "#f0b878", "#ffdca0"], 0.3 + hasard(Math.floor(an), 5) * 0.3 + (20.5 / r) * 0.32 * F, X, y)); }
      else c.px(X, y, arc(X, y, 0.4 + 0.24 * F - (x / hw) * 0.12));
    }
    c.bloc(fx - hw - 3, sol - 13, hw * 2 + 6, 4, (x, y, i, j) => (j === 0 ? "#ffd08a" : j === 3 ? ARC[0] : teinte(["#8d5c48", "#c08558", "#f0b878"], 0.6 - j * 0.2, x, y)));
    for (let i = 0; i < 34; i++) c.bloc(fx - 17 + Math.floor(hasard(i, 1) * 33), sol - 14 - Math.floor(hasard(i, 2) * 5), 3, 2, hasard(i, 3) < 0.45 * F ? (i % 2 ? "#ffb03a" : "#ff6a24") : "#1a0f12");
    // Le tas de charbon
    for (let i = 0; i < 40; i++) { const u = hasard(i, 11), x = 20 + Math.floor(u * 26), l = Math.round((1 - Math.abs(u * 2 - 1)) * 11 * hasard(i, 12)); c.bloc(x, sol - l, 4, 3, teinte(["#0c0910", "#1c1720", "#3a2f3a", "#6e4a42"], hasard(i, 13) * 0.6 + 0.2 * F, x, i)); }
    // L'enclume, sur son billot cerclé
    for (let y = 0; y < 13; y++) c.bloc(ax - 17, sol - 6 + y, 34, 1, (X, Y, i) => ((y === 0 || y === 12) && (i < 1 || i > 32) ? c.lu(X, Y) : y === 3 || y === 4 || y === 9 ? FER[y === 4 ? 1 : i > 20 ? 4 : 3] : teinte(BOIS, 0.2 + (i / 34) * 0.5 * F + (bruit(i / 2, y / 9) - 0.5) * 0.4 + (y === 0 ? 0.3 : 0), X, Y)));
    ENCLUME.forEach((r, j) => [...r].forEach((q, i) => { if (q === ".") return; const X = ax - 25 + i, Y = ay + 2 + j; c.px(X, Y, q === "k" ? FER[0] : q === "w" ? FER[6] : teinte(FER, { l: 0.82, v: 0.66, m: 0.42, d: 0.2 }[q] + (i / 50 - 0.4) * 0.3 * F, X, Y)); }));
    return c.toile();
  };
  const decor = (W, H) => { const cle = W + "x" + H; if (murs?.cle !== cle) murs = { cle, t: [0.62, 0.86, 1.12].map((F) => peindreLeDecor(W, H, F)) }; return murs; };
  return (x, W, H, t) => {
    const n = Math.floor(t / P), s = t % P, q = n % 2, r1 = SUITE[q], r2 = SUITE[q + 1], { sol, ax, fx, ay, ratelier, soufflet } = place(W, H), D = decor(W, H), souffle = Math.max(0, Math.sin(t * 2.2)), feu = 0.5 + 0.5 * Math.sin(t * 9) * Math.sin(t * 5.3);
    const niv = CO.some((c) => s > c && s < c + 0.14) || (s > 5.05 && s < 5.3) ? 2 : souffle * 0.7 + feu * 0.4 > 0.52 ? 1 : 0;
    x.imageSmoothingEnabled = false; x.drawImage(D.t[niv], 0, 0);
    const yp = Math.round(H * 0.3), rx = Math.round(W * 0.115), rl = Math.round(W * 0.27);
    if (ratelier) ["epee-longue", "hache-double", "epee-or", "bouclier-rond-peint"].forEach((id, i) => { const o = propre(obj("arme", id)); x.drawImage(o, Math.round(rx + 7 + i * (rl / 3.6) - o.width / 2), yp + 25); });
    // Le soufflet respire, le feu lui répond
    const sx = fx - 47, o = Math.round(souffle * 5), b = (c, X, Y, w, h) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
    if (soufflet) {
    b(BOIS[0], sx - 16, sol - 25 - o, 27, 4); b(BOIS[4], sx - 15, sol - 25 - o, 25, 2);
    for (let j = 0; j < 9 + o; j++) { const l = 11 - Math.round(Math.abs(j - (9 + o) / 2) * 0.35); b(["#3a1a14", "#8a4030", "#5e281f"][j % 3], sx - 3 - l, sol - 21 - o + j, l * 2, 1); }
    b(BOIS[3], sx - 15, sol - 12, 25, 3); b(BOIS[0], sx - 15, sol - 9, 25, 1); b(BOIS[0], sx - 12, sol - 9, 3, 9); b(BOIS[0], sx + 5, sol - 9, 3, 9); b(FER[4], sx + 10, sol - 16, 9, 2); b(FER[1], sx + 10, sol - 14, 9, 1);
    }
    flamme(x, fx, sol - 15, 27, 19 + Math.round(souffle * 9), t, 2); flamme(x, fx - 8, sol - 15, 13, 13 + souffle * 6, t + 4, 5); flamme(x, fx + 9, sol - 15, 12, 12 + souffle * 5, t + 7, 8);
    lueurTramee(x, fx, sol - 22, 52 + niv * 7, "#ff8a2c", 0.4 + souffle * 0.15);
    for (let i = 0; i < 20; i++) { const u = (t * 0.17 + hasard(i, 1)) % 1; x.globalAlpha = 1 - u; b(i % 3 ? "#ff9a3c" : "#ffe27a", Math.round(fx + (hasard(i, 2) - 0.5) * 30 - u * 90 * hasard(i, 3) + Math.sin(t * 2 + i) * 3), Math.round(sol - 24 - u * H * 0.7), 1, 1); }
    x.globalAlpha = 1;
    // Le forgeron, avec le vrai geste du marteau
    forgeron ??= combattant(["tete", "bandeau"], ["haut", "tunique"], ["arme", "marteau-forgeron"], ["barbe", "tressee"]);
    const F = forgeron, im = G.instantDeLImpact("masse", "marteau-forgeron") / 1000, du = G.dureeDuGeste("masse", "marteau-forgeron") / 1000;
    let po = null;
    for (const c of CO) { const z = s - c + im; if (z > 0 && z < du) po = G.poseDuGeste("masse", z * 1000, { arme: "marteau-forgeron" }); }
    po ??= { ...G.POSE_DE_REPOS, buste: { x: 0, y: Math.sin(t * 2.6) > 0.2 ? 1 : 0 }, tete: { x: 0, y: 0 } };
    const ig = G.imageDeLaPose(F.d, po), gx = ax - 73;
    verser(F.c, ig.cases, ig.largeur, ig.hauteur);
    b("#0a0508a0", gx + 8, sol - 1, 32, 3); b("#0a0508a0", gx + 12, sol + 2, 24, 1);
    x.drawImage(F.c, gx - G.MARGES.gauche + Math.round(po.elan * 6), sol - 63 - G.MARGES.haut + po.saut);
    // Trois objets d'une rareté tournent, puis se fondent sur l'enclume
    const cy = ay - 40;
    for (let i = 0; i < 3 && s < 2.75; i++) {
      const [em, id] = tirer(r1, n * 9 + i * 3 + 1), en = doux(i * 0.18, i * 0.18 + 0.5, s), se = doux(1.7, 2.7, s), an = t * 1.9 + (i * 2 * Math.PI) / 3 + se * 5, ra = 38 * (1 - se);
      const X = mele(i === 1 ? ax : i ? W + 30 : -30, ax + Math.cos(an) * ra, en), Y = mele(-30, mele(cy + Math.sin(an) * ra * 0.42, ay - 6, se), en);
      lueurTramee(x, X, Y, 17, COUL[r1], 0.75); spr(x, obj(em, id), X, Y, { ay: 0.5 });
    }
    if (s > 2.6 && s < 5.1) { const co = CO.filter((c) => s > c).length, l = 9 + co * 2, C = co > 1 ? COUL[r2] : COUL[r1]; lueurTramee(x, ax, ay, 24 + co * 11, C, 1); b(C, ax - l, ay - 2, l * 2, 5); b("#ffb03a", ax - l + 1, ay - 2, l * 2 - 2, 4); b("#fff1a8", ax - l + 3, ay - 2, l * 2 - 6, 3); b("#ffffff", ax - l + 5, ay - 2, l, 1); }
    CO.forEach((c, i) => { const d = s - c; if (d > 0 && d < 0.2) lueurTramee(x, ax, ay - 4, 58 + i * 14, "#ffe27a", 1 - d * 5); gerbe(x, d, ax, ay - 5, { n: 44 + i * 20, v: 120 + i * 30, an: -Math.PI / 2, ou: 2.9, p: 190, c: ["#fff", "#ffe27a", "#ff8a2c"], g: n * 5 + i * 77, d: 0.8 }); });
    const f = s - 5.05, so = doux(7.9, 8.4, s);
    if (f > 0) {
      if (f < 0.16) { x.globalAlpha = 1 - f / 0.16; b("#fff6d8", 0, 0, W, H); x.globalAlpha = 1; }
      lueurTramee(x, ax, ay - 38, 66 + Math.sin(t * 3) * 3, COUL[r2], 0.9 * (1 - so));
      gerbe(x, f, ax, ay - 18, { n: 90, v: 150, c: ["#fff", COUL[r2], "#ffe27a"], p: 60, d: 1.3, g: n * 3 });
      for (let i = 0; i < 16; i++) { const u = (t * 0.4 + hasard(i, 6)) % 1; x.globalAlpha = (1 - u) * (1 - so); b(i % 2 ? "#fff" : COUL[r2], Math.round(ax + (hasard(i, 7) - 0.5) * 74), Math.round(ay - u * 74), 1, 1); }
      x.globalAlpha = 1;
    }
    sortie(f > 0 ? { objet: tirer(r2, n * 4 + 2), rarete: r2, u: doux(0, 0.9, f), so, t, X: ax / W, Y: (ay - 50) / H } : null);
  };
};
