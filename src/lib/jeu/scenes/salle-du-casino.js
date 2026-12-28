/**
 * La salle du casino d'un seul tenant (validée par le pilote le 29 décembre 2026) : la roue, la machine, le vingt-et-un, la grande table,
 * puis les stations ajoutées par `plus`. Un décor : aucune partie ne s'y joue, aucun gain n'y est annoncé. Types : `salle-du-casino.d.ts`.
 */
import { OBJETS, changerObjet, TENUE_DE_DEPART, tenueAuHasard, casesDuGaulois } from "../../gaulois";
import { gaulois as gauloisDuJeu, statere as statereDuJeu } from "../casino-dessins";
import { face as faceDuJeu, dos as dosDuJeu, sabot as sabotDuJeu, TENUE_DU_DRUIDE } from "../casino-vingt-et-un";
import { pilesDeJetons, peindreLaGrandeTable } from "../casino-grande-table";
import { versLaToile } from "../casino-toile";
import { RoueEnPoints, tirerUnLancer, mouvementDeLaRoue } from "../casino-roue";
import {
  metriques,
  peindreMachine,
  piecesDesRouleaux,
  symbole as symboleDuJeu,
  crantDuLevier,
  peindreLevier,
  bandeDuRouleau,
  dureeDuRouleau,
  posDuRouleau,
  departDuRouleau,
} from "../casino-machine";

// Le casino d'un seul tenant : la roue, la machine, le vingt-et-un, le poker. Roue, machine, cartes, table, croupiers et jetons sont ceux du jeu.
const PI = Math.PI,
  R = Math.round,
  rn = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  },
  bo = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  li = (a, b, v) => {
    const t = bo((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  mi = (a, b, u) => a + (b - a) * u;
const cv = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  },
  memo = (f) => {
    const m = new Map();
    return (...a) => {
      const k = a.join("|");
      if (!m.has(k)) m.set(k, f(...a));
      return m.get(k);
    };
  };
const TL = (t) => {
  const c = cv(t.w, t.h);
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(t.d.buffer ?? t.d, t.d.byteOffset || 0, t.w * t.h * 4), t.w, t.h), 0, 0);
  return c;
};
const gau = memo((n, v) => TL(gauloisDuJeu(n, v || ""))),
  carte = memo((e, r) => TL(faceDuJeu({ e, r }))),
  dos = memo(() => TL(dosDuJeu())),
  sab = memo(() => TL(sabotDuJeu())),
  jets = memo((m) => TL(pilesDeJetons(m, 3, 9, 7))),
  st = memo(() => TL(statereDuJeu(16)));
const perso = memo((i, b) => {
  let s = i * 17 + 3;
  const h = () => rn(s++);
  let t = tenueAuHasard(h);
  for (const e of ["tete", "haut", "bas", "pieds"]) {
    const l = Object.keys(OBJETS[e]).filter((k) => /epique|mystique|peu/.test(OBJETS[e][k].rarete || ""));
    t = changerObjet(t, e, l[(h() * l.length) | 0]);
  }
  t = { ...t, arme: "aucune" };
  if (b) t = { ...t, yeux: "rieurs", bouche: "grand-sourire" };
  const c = cv(48, 64),
    x = c.getContext("2d");
  casesDuGaulois(t).forEach((k, j) => {
    if (k) {
      x.fillStyle = k;
      x.fillRect(j % 48, (j / 48) | 0, 1, 1);
    }
  });
  return c;
});
const dru = memo((b) => {
  const c = cv(48, 64),
    x = c.getContext("2d");
  casesDuGaulois({ ...TENUE_DE_DEPART, ...TENUE_DU_DRUIDE, arme: "aucune", ...(b ? { yeux: "rieurs", bouche: "grand-sourire" } : {}) }).forEach((k, j) => {
    if (k) {
      x.fillStyle = k;
      x.fillRect(j % 48, (j / 48) | 0, 1, 1);
    }
  });
  return c;
});
let W = 0,
  H = 0,
  V = 0,
  fond = null,
  sol = 0,
  roue = null,
  rim,
  rcv,
  chif,
  bil,
  mach = null,
  g,
  pr,
  syms,
  lev = {};
const lum = (x, X, Y, r, c, a) => {
  if (a <= 0) return;
  const q = x.createRadialGradient(X, Y, 0, X, Y, r);
  q.addColorStop(0, c);
  q.addColorStop(1, c + "00");
  x.save();
  x.globalCompositeOperation = "lighter";
  x.globalAlpha = Math.min(1, a);
  x.fillStyle = q;
  x.fillRect(X - r, Y - r, 2 * r, 2 * r);
  x.restore();
};
const omb = (x, X, Y, w, a = 0.45) => {
  x.fillStyle = `rgba(5,2,8,${a})`;
  x.beginPath();
  x.ellipse(X, Y, w, w * 0.17, 0, 0, 7);
  x.fill();
};
const pose = (x, s, X, by, k = 2, o = {}) => {
  x.save();
  x.translate(R(X), R(by));
  if (o.r) x.rotate(o.r);
  x.scale((o.m ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
  if (o.a !== undefined) x.globalAlpha = o.a;
  x.drawImage(s, -R((s.width * k) / 2), -R(s.height * k * (o.ay ?? 1)), s.width * k, s.height * k);
  x.restore();
};
let N = 4,
  VU = 0,
  PLUS = [];
const taille = (w, h, v, vu) => {
  VU = vu || v;
  if (W === w && H === h && V === v) return;
  W = w;
  H = h;
  V = v;
  N = R(w / v);
  sol = R(h * 0.86);
  fond = cv(w, h);
  const x = fond.getContext("2d");
  // Le mur de velours, ses lambris, ses colonnes d'or
  const q = x.createLinearGradient(0, 0, 0, sol);
  q.addColorStop(0, "#240611");
  q.addColorStop(0.55, "#6d1230");
  q.addColorStop(1, "#3a0a1b");
  x.fillStyle = q;
  x.fillRect(0, 0, w, sol);
  for (let Y = 0; Y < sol; Y += 14)
    for (let X = ((Y / 14) % 2) * 14 - 14; X < w; X += 28) {
      x.fillStyle = "#ffd0a014";
      x.beginPath();
      x.moveTo(X + 14, Y);
      x.lineTo(X + 20, Y + 7);
      x.lineTo(X + 14, Y + 14);
      x.lineTo(X + 8, Y + 7);
      x.fill();
      x.fillStyle = "#ffd84a2e";
      x.fillRect(X + 13, Y + 6, 2, 2);
    }
  const lb = R(sol * 0.74);
  x.fillStyle = "#1b0710";
  x.fillRect(0, lb, w, sol - lb);
  x.fillStyle = "#c98f12";
  x.fillRect(0, lb - 3, w, 3);
  x.fillStyle = "#ffe27a";
  x.fillRect(0, lb - 3, w, 1);
  for (let X = 6; X < w; X += 58) {
    x.fillStyle = "#34101d";
    x.fillRect(X, lb + 8, 46, sol - lb - 16);
    x.fillStyle = "#8a5a0a";
    x.strokeStyle = "#8a5a0a";
    x.strokeRect(X + 3.5, lb + 11.5, 39, sol - lb - 23);
  }
  // Le tapis
  const p = x.createLinearGradient(0, sol, 0, h);
  p.addColorStop(0, "#4d0d20");
  p.addColorStop(1, "#8c1730");
  x.fillStyle = p;
  x.fillRect(0, sol, w, h - sol);
  for (let r = 0; r < 4; r++) {
    const Y = sol + 4 + r * r * 4 + r * 6,
      z = 5 + r * 3;
    for (let X = (r % 2) * z * 2; X < w; X += z * 4) {
      x.fillStyle = "#e0ac2266";
      x.beginPath();
      x.moveTo(X, Y - z * 0.45);
      x.lineTo(X + z, Y);
      x.lineTo(X, Y + z * 0.45);
      x.lineTo(X - z, Y);
      x.fill();
    }
  }
  x.fillStyle = "#ffd84a";
  x.fillRect(0, sol, w, 2);
  for (let i = 0; i <= N; i++) {
    const X = R(i * v),
      b = 26;
    const c = x.createLinearGradient(X - b / 2, 0, X + b / 2, 0);
    c.addColorStop(0, "#6b4306");
    c.addColorStop(0.35, "#ffe27a");
    c.addColorStop(0.6, "#c98f12");
    c.addColorStop(1, "#4a2c04");
    x.fillStyle = c;
    x.fillRect(X - b / 2, 0, b, sol);
    x.fillRect(X - b / 2 - 6, sol - 16, b + 12, 16);
    x.fillRect(X - b / 2 - 6, lb - 34, b + 12, 10);
    x.fillStyle = "#00000040";
    for (let k = -1; k < 2; k++) x.fillRect(X + k * 7 - 1, 0, 2, lb - 34);
  }
  // De grands rideaux de chaque côté des colonnes, et les tableaux du mur
  for (let i = 0; i < N; i++)
    for (const s of [1, -1]) {
      const X = R(s > 0 ? i * v + 14 : (i + 1) * v - 14);
      for (let k = 0; k < 4; k++) {
        const wv = R(15 - k * 2.4),
          X2 = X + s * k * 11;
        x.fillStyle = ["#b3142d", "#8c1024", "#a01229", "#6a0a1c"][k];
        x.beginPath();
        x.moveTo(X2, 0);
        x.lineTo(X2 + s * wv, 0);
        x.quadraticCurveTo(X2 + s * wv, lb * 0.5, X + s * 4, lb * 0.72);
        x.lineTo(X, lb * 0.72);
        x.fill();
      }
      x.fillStyle = "#ffd84a";
      x.fillRect(Math.min(X, X + s * 12), R(lb * 0.7), 12, 4);
    }
  // La vraie roue
  const RO = Math.min(106, R(Math.min(h * 0.3, v * 0.36)));
  roue = new RoueEnPoints(RO);
  rim = new ImageData(new Uint8ClampedArray(roue.pts.buffer), roue.S, roue.S);
  rcv = cv(roue.S, roue.S);
  const T2 = (T) => {
    const c = cv(1, 1);
    versLaToile(c, T);
    return c;
  };
  chif = roue.chiffres.map(T2);
  bil = T2(roue.bille);
  tour = null;
  if (!mach) {
    g = metriques(1);
    mach = TL(peindreMachine(g));
    const u = piecesDesRouleaux(g);
    pr = { case: TL(u.case), ombre: TL(u.ombre), cadre: TL(u.cadre), halo: TL(u.halo), globe: TL(u.globe) };
    syms = [0, 1, 2, 3, 4, 5].map((i) => TL(symboleDuJeu(i, g.S)));
  }
};
let tour = null,
  rot0 = 0.2,
  fac = -1,
  sens = 1;
const station1 = (x, X, t) => {
  const cx = X + V * (V > 330 ? 0.6 : 0.5),
    S = roue.S,
    cy = sol - S / 2 - R(H * 0.02),
    gx = V > 330 ? cx - S / 2 - 62 : X + V * 0.2;
  if (!tour || t > tour.t0 + tour.m.fin + 2.4 || t < tour.t0) {
    const l = tirerUnLancer(false, fac);
    fac = l.rang;
    sens = -sens;
    const k = (Math.random() * 36) | 0;
    tour = { k, t0: t, m: mouvementDeLaRoue(k, rot0, l.lancer, sens) };
  }
  const s = t - tour.t0,
    v = tour.m.position(s),
    fini = s > tour.m.pose;
  rot0 = v.rot;
  roue.peindre(v.rot, fini ? tour.k : -1, fini ? 1 + Math.sin(s * 7) : 0);
  const y = rcv.getContext("2d");
  y.putImageData(rim, 0, 0);
  chif.forEach((c, k) => {
    const p = roue.placeDuChiffre(k, v.rot);
    y.drawImage(c, p.x, p.y);
  });
  const b = roue.placeDeLaBille(v.billeA, v.billeR);
  y.drawImage(bil, b.x, b.y);
  // Des rayons tournent derrière la roue ; son pied d'or la porte
  x.save();
  x.translate(cx, cy);
  x.rotate(t * 0.12);
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 14; i++) {
    x.rotate(PI / 7);
    x.fillStyle = i % 2 ? "#ffb42e1f" : "#ff5a6a1a";
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(S * 0.95, -S * 0.1);
    x.lineTo(S * 0.95, S * 0.1);
    x.fill();
  }
  x.restore();
  lum(x, cx, cy, S * 0.8, "#ffb42e", 0.32);
  omb(x, cx, sol + 10, S * 0.42, 0.6);
  x.fillStyle = "#6b4306";
  x.beginPath();
  x.moveTo(cx - 16, cy);
  x.lineTo(cx + 16, cy);
  x.lineTo(cx + 54, sol + 10);
  x.lineTo(cx - 54, sol + 10);
  x.fill();
  x.fillStyle = "#e0ac22";
  x.beginPath();
  x.moveTo(cx - 10, cy);
  x.lineTo(cx + 4, cy);
  x.lineTo(cx + 20, sol + 8);
  x.lineTo(cx - 42, sol + 8);
  x.fill();
  x.fillStyle = "#ffe27a";
  x.fillRect(cx - 60, sol + 6, 120, 3);
  x.fillStyle = "#8a5a0a";
  x.fillRect(cx - 60, sol + 9, 120, 6);
  x.fillStyle = "#0b0306";
  x.beginPath();
  x.arc(cx, cy, S / 2 + 4, 0, 7);
  x.fill();
  x.drawImage(rcv, R(cx - S / 2), R(cy - S / 2));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 2 * PI,
      on = (i + ((t * 7) | 0)) % 4 == 0 || (fini && ((t * 8) | 0) % 2);
    x.fillStyle = on ? "#fff6cf" : "#a8700c";
    x.fillRect(R(cx + Math.cos(a) * (S / 2 + 5)) - 2, R(cy + Math.sin(a) * (S / 2 + 5)) - 2, 4, 4);
  }
  // Le croupier : il lance, il suit la bille, il annonce
  const vi = s < 1 ? "Lance" : fini ? "Joie" : "",
    bras = s < 0.8 ? Math.sin((s / 0.8) * PI) * 8 : 0;
  omb(x, gx, sol + 22, 34);
  pose(x, gau("roue", vi), gx + bras, sol + 22 - (fini ? Math.abs(Math.sin((s - tour.m.pose) * 6)) * 8 : Math.sin(t * 2.6) > 0 ? 2 : 0), V > 330 ? 2 : 1.4);
  if (V > 330) {
    for (let i = 0; i < 2; i++) {
      const px = cx + S / 2 + 44 + i * 62;
      if (px > X + V - 34) break;
      omb(x, px, sol + 30, 34);
      pose(
        x,
        perso(41 + i, fini && (tour.k + i) % 2),
        px,
        sol + 30 - (fini && (tour.k + i) % 2 ? Math.abs(Math.sin(s * 7 + i)) * 16 : Math.sin(t * 2.2 + i * 2) > 0.3 ? 2 : 0),
        2,
        { m: true },
      );
    }
  }
  if (fini) {
    const u = s - tour.m.pose;
    for (let i = 0; i < 26; i++) {
      const a = rn(i + tour.k) * 2 * PI,
        z = 60 + rn(i * 3) * 120,
        e = 1 - Math.exp(-u * 2.4),
        al = 1 - u / 1.9;
      if (al <= 0) break;
      x.globalAlpha = al;
      x.fillStyle = i % 2 ? "#ffe27a" : "#fff";
      x.fillRect(R(cx + Math.cos(a) * (S * 0.3 + z * e)), R(cy + Math.sin(a) * (S * 0.3 + z * e) + u * u * 30), 3, 3);
    }
    x.globalAlpha = 1;
  }
};
const SER = [
  [3, 3, 3],
  [1, 0, 3],
  [0, 0, 0],
  [4, 2, 1],
  [2, 2, 2],
];
const station2 = (x, X, t) => {
  const P = 5.4,
    n = Math.floor(t / P),
    s = t % P;
  const cote = mach.width + g.lev.w + 4;
  const base = sol + 14;
  const place = V > 520 ? [X + V * 0.42] : V > 330 ? [X + V * 0.4] : [X + V * 0.42];
  const autres = V > 420 ? [X + V * 0.42 - cote - 30, X + V * 0.42 + cote + 24] : [];
  for (const [i, mx] of autres.entries()) {
    x.globalAlpha = 1;
    omb(x, mx, base, 70, 0.6);
    x.drawImage(mach, R(mx - mach.width / 2), base - mach.height);
    rouleaux(x, mx - mach.width / 2, base - mach.height, (t + 1.7 + i * 1.3) % P, n + i + 7);
    x.fillStyle = "#14040cc0";
    x.globalCompositeOperation = "source-atop";
    x.globalAlpha = 0.42;
    x.fillRect(R(mx - mach.width / 2), base - mach.height, mach.width, mach.height);
    x.globalCompositeOperation = "source-over";
    x.globalAlpha = 1;
  }
  const mx = place[0],
    ox = R(mx - mach.width / 2),
    oy = base - mach.height;
  omb(x, mx, base, 78, 0.7);
  lum(x, mx, oy + mach.height * 0.55, 150, "#ffb42e", 0.3);
  x.drawImage(mach, ox, oy);
  const gagne = rouleaux(x, ox, oy, s, n);
  const q = s < 0.55 ? Math.sin(((s / 0.55) * PI) / 2) : s < 0.95 ? 1 - (s - 0.55) / 0.4 : 0,
    cr = crantDuLevier(q),
    L = (lev[cr] ??= TL(peindreLevier(g, cr)));
  x.drawImage(L, ox + g.lev.x, oy + g.lev.y);
  for (let i = 0; i < 7; i++) {
    const on = (i + ((t * 6) | 0)) % 3 == 0 || (gagne && ((t * 9) | 0) % 2);
    if (on) lum(x, ox + 12 + i * 17, oy + 12, 12, "#fff0a0", 0.9);
  }
  const px = ox + mach.width + (V > 330 ? 72 : 34),
    jo = gagne > 0;
  omb(x, px, sol + 26, 34);
  pose(x, perso(61 + (n % 3), jo), px - q * 12, sol + 26 - (jo ? Math.abs(Math.sin(gagne * 7)) * 22 : q * -5), 2, { m: true, r: -q * 0.1 });
  // La pluie de statères quand la ligne sort
  if (jo)
    for (let i = 0; i < 46; i++) {
      const u = gagne - 0.05 - i * 0.028;
      if (u < 0 || u > 1.5) continue;
      const vx = (rn(i + n) - 0.35) * 110,
        X2 = mx + vx * u,
        Y2 = oy + g.bac.y - 150 * u + rn(i * 3) * -40 * u + 330 * u * u;
      if (Y2 > sol + 34) continue;
      pose(x, st(), X2, Y2, 1, { ay: 0.5, sx: Math.max(0.15, Math.abs(Math.cos(u * 14 + i))) });
    }
  if (jo) {
    x.save();
    x.translate(mx, oy + g.ry + g.CH * 1.5);
    x.rotate(t * 0.6);
    x.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      x.rotate(PI / 6);
      x.fillStyle = "#ffd23f22";
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(190, -18);
      x.lineTo(190, 18);
      x.fill();
    }
    x.restore();
  }
};
const rouleaux = (x, ox, oy, s, n) => {
  const res = SER[n % 5],
    av = SER[(n + 4) % 5],
    pareil = res[0] == res[1] && res[1] == res[2],
    col = (r, k) => [(r + k * 2 + 1) % 6, r, (r + k + 3) % 6];
  let fin = 0;
  for (let i = 0; i < 3; i++) {
    const X = ox + g.rx + i * (g.CW + g.SEP),
      Y = oy + g.ry;
    let sd = n * 31 + i * 7;
    const b = bandeDuRouleau(i, col(res[i], i), col(av[i], i), () => Math.floor(rn(sd++) * 6)),
      d = dureeDuRouleau(i),
      pp = posDuRouleau(b.n, d, s - 0.5 - departDuRouleau(i)),
      vit = pp.cogne || s < 0.5 ? 0 : 1;
    fin = Math.max(fin, 0.5 + departDuRouleau(i) + d);
    x.save();
    x.beginPath();
    x.rect(X, Y, g.CW, 3 * g.CH);
    x.clip();
    const p0 = Math.floor(pp.pos);
    for (let k = -1; k < 5; k++) {
      const id = b.bande[p0 + k + 1];
      if (id === undefined) continue;
      const y = Y + (k - (pp.pos - p0)) * g.CH;
      x.drawImage(pr.case, X, R(y));
      const im = syms[id];
      if (vit && s - 0.5 > 0.25 && s - 0.5 < d * 0.75) {
        x.globalAlpha = 0.35;
        for (let q = -2; q < 3; q++) x.drawImage(im, (X + (g.CW - im.width) / 2) | 0, R(y + (g.CH - im.height) / 2 + q * 4));
        x.globalAlpha = 1;
      } else x.drawImage(im, (X + (g.CW - im.width) / 2) | 0, R(y + (g.CH - im.height) / 2));
    }
    x.drawImage(pr.ombre, X, Y);
    x.restore();
  }
  const ga = pareil && s > fin + 0.1 ? s - fin - 0.1 : 0;
  if (ga && ((ga * 6) | 0) % 2 == 0) for (let i = 0; i < 3; i++) x.drawImage(pr.cadre, ox + g.rx + i * (g.CW + g.SEP), oy + g.ry + g.CH);
  return ga;
};
// Le vingt-et-un du druide : deux parties qui alternent, un vrai vingt-et-un et une pioche
const MAINS = [
  {
    j: [
      [0, 0],
      [1, 12],
    ],
    d: [
      [2, 8],
      [3, 6],
    ],
    t: "21",
  },
  {
    j: [
      [1, 4],
      [0, 5],
      [2, 9],
    ],
    d: [
      [3, 9],
      [1, 7],
    ],
    t: "21",
  },
];
const retourner = (x, c, X, Y, u, k, r = 0) => {
  const sx = Math.cos((1 - u) * PI),
    im = sx > 0 ? carte(...c) : dos();
  x.save();
  x.translate(R(X), R(Y));
  x.rotate(r);
  x.fillStyle = "#05020855";
  x.fillRect(-22 * k + 3, -32 * k + 4, 45 * k, 64 * k);
  x.scale(Math.max(0.05, Math.abs(sx)), 1);
  x.drawImage(im, -R((im.width * k) / 2), -R((im.height * k) / 2), im.width * k, im.height * k);
  x.restore();
};
const table = (x, cx, y, w, h, c1 = "#1f8a47", c2 = "#0d5a2e") => {
  omb(x, cx, y + h + 8, w * 0.52, 0.6);
  x.fillStyle = "#2a0710";
  x.beginPath();
  x.ellipse(cx, y + 12, w / 2 + 9, h + 6, 0, 0, PI);
  x.fill();
  x.fillStyle = "#8a5a0a";
  x.beginPath();
  x.ellipse(cx, y + 4, w / 2 + 9, h + 6, 0, 0, PI);
  x.fill();
  x.fillStyle = "#ffd84a";
  x.beginPath();
  x.ellipse(cx, y + 1, w / 2 + 8, h + 5, 0, 0, PI);
  x.fill();
  x.fillStyle = "#48101f";
  x.beginPath();
  x.ellipse(cx, y, w / 2 + 6, h + 3, 0, 0, PI);
  x.fill();
  const q = x.createRadialGradient(cx, y + h * 0.3, 8, cx, y + h * 0.3, w * 0.55);
  q.addColorStop(0, "#2fb060");
  q.addColorStop(0.6, c1);
  q.addColorStop(1, c2);
  x.fillStyle = q;
  x.beginPath();
  x.ellipse(cx, y, w / 2 - 3, h - 4, 0, 0, PI);
  x.fill();
  x.fillStyle = "#48101f";
  x.fillRect(cx - w / 2 - 6, y - 5, w + 12, 6);
  x.fillStyle = "#ffd84a";
  x.fillRect(cx - w / 2 - 6, y - 5, w + 12, 1);
  x.strokeStyle = "#ffd84a88";
  x.lineWidth = 2;
  x.beginPath();
  x.ellipse(cx, y, w / 2 - 24, h - 18, 0, 0.12, PI - 0.12);
  x.stroke();
};
const station3 = (x, X, t) => {
  const P = 7.6,
    n = Math.floor(t / P),
    s = t % P,
    M = MAINS[n % 2],
    cx = X + V / 2,
    w = Math.min(V * 0.92, 430),
    y = R(sol - H * 0.2),
    h = R(H * 0.27),
    ga = s > 5 && s < 7.3,
    k = V > 330 ? 1.05 : 0.8;
  lum(x, cx, y - 40, 190, "#ffcf6a", 0.26);
  pose(x, dru(ga), cx, y + 8 - (Math.sin(t * 2.4) > 0.2 ? 2 : 0), 2.6);
  table(x, cx, y, w, h);
  x.drawImage(sab(), R(cx + w / 2 - 74), y - 6, sab().width * 1.5, sab().height * 1.5);
  const src = [cx + w / 2 - 56, y + 12],
    ordre = [
      ["j", 0],
      ["d", 0],
      ["j", 1],
      ["d", 1],
      ["j", 2],
    ];
  ordre.forEach(([q, i], o) => {
    const c = M[q][i];
    if (!c) return;
    const d = 0.35 + o * 0.55 + (q == "j" && i == 2 ? 0.9 : 0),
      u = li(d, d + 0.5, s),
      so = li(7, 7.5, s);
    if (s < d) return;
    const nb = M[q].length,
      tx = cx + (i - (nb - 1) / 2) * (q == "j" ? 36 : 34) * k,
      ty = q == "j" ? y + h * 0.62 : y + h * 0.16,
      ret = q == "d" && i == 1 ? li(4.1, 4.5, s) : li(d + 0.2, d + 0.6, s);
    retourner(
      x,
      c,
      mi(src[0], tx, u) - so * w,
      mi(src[1], ty, u) - Math.sin(u * PI) * 16 - (ga && q == "j" ? Math.abs(Math.sin((s - 5) * 7 + i)) * 7 : 0),
      ret,
      q == "j" ? k : k * 0.8,
      (1 - u) * 2.2 + (q == "j" ? (i - (nb - 1) / 2) * 0.06 : 0),
    );
  });
  pose(x, jets(ga ? 560 : 280), cx - w / 2 + 58, y + h * 0.6, 1.6);
  if (ga) {
    for (let i = 0; i < 18; i++) {
      const u = bo((s - 5 - i * 0.04) / 0.7);
      if (u <= 0 || u >= 1) continue;
      pose(x, st(), mi(cx, cx - w / 2 + 58, u), mi(y, y + h * 0.5, u) - Math.sin(u * PI) * 46, 1, {
        ay: 0.5,
        sx: Math.max(0.2, Math.abs(Math.cos(u * 9 + i))),
      });
    }
    lum(x, cx, y + h * 0.6, 120, "#ffd23f", 0.5 * (1 - li(6.6, 7.3, s)));
  }
  if (V > 330)
    for (const [i, f] of [
      [0, -1],
      [1, 1],
    ]) {
      const px = cx + f * (w / 2 + 30);
      if (px < X + 30 || px > X + V - 30) continue;
      omb(x, px, sol + 30, 34);
      pose(x, perso(81 + i, ga), px, sol + 30 - (ga ? Math.abs(Math.sin((s - 5) * 6 + i)) * 14 : Math.sin(t * 2 + i) > 0.3 ? 2 : 0), 2, { m: f > 0 });
    }
};
let tab = null;
const COM = [
  [1, 9],
  [1, 10],
  [1, 11],
  [0, 3],
  [3, 6],
];
const station4 = (x, X, t) => {
  const P = 8.6,
    s = t % P,
    n = Math.floor(t / P),
    cx = X + V / 2,
    tw = R(Math.min(V * 1.0, 470)),
    th = R(tw * (V > 330 ? 0.5 : 0.72));
  if (!tab || tab.w != tw) tab = { w: tw, c: TL(peindreLaGrandeTable(tw, th, false, false)) };
  const oy = R(sol + 34 - th * 0.95),
    ga = s > 6.1 && s < 8.2,
    q = n % 4;
  lum(x, cx, oy + th * 0.4, 220, "#ffcf6a", 0.3);
  const pl = V > 330 ? [-0.36, -0.2, 0.2, 0.36] : [-0.3, 0.3];
  const kk = V > 330 ? 2 : 1.25;
  pose(x, gau("barde", ga ? "Joie" : s % 2 < 1 ? "" : "Clin"), cx, oy + th * 0.42, kk);
  pl.forEach((f, i) => {
    const gn = ga && i == q % pl.length;
    pose(
      x,
      perso(101 + i, gn),
      cx + f * tw,
      oy + th * (0.5 + Math.abs(f) * 0.12) - (gn ? Math.abs(Math.sin((s - 6.1) * 7)) * 22 : Math.sin(t * 2 + i * 1.7) > 0.4 ? 2 : 0),
      kk,
      { m: f > 0 },
    );
  });
  omb(x, cx, oy + th * 0.96, tw * 0.42, 0.5);
  x.drawImage(tab.c, R(cx - tw / 2), oy);
  // Les mises glissent au milieu, les cinq cartes se retournent, le pot part au gagnant
  pl.forEach((f, i) => {
    const X0 = cx + f * tw * 0.86,
      Y0 = oy + th * 0.52;
    for (const c of [0, 1]) {
      const u = li(0.2 + i * 0.12 + c * 0.3, 0.6 + i * 0.12 + c * 0.3, s);
      if (u <= 0) continue;
      const gn = ga && i == q % pl.length;
      retourner(
        x,
        i == q % pl.length ? [1, [8, 12][c]] : [2, 3 + c + i],
        mi(cx, X0 + c * 13 - 6, u),
        mi(oy + th * 0.5, Y0, u) - (gn ? 6 : 0),
        gn ? li(6.1, 6.5, s) : 0,
        0.46,
        (c - 0.5) * 0.16,
      );
    }
    const m = li(1.6 + i * 0.12, 2.2 + i * 0.12, s);
    if (m > 0 && s < 6.3) pose(x, jets(80 + i * 60), mi(X0, cx + f * 46, m), mi(Y0 + 18, oy + th * 0.76, m) - Math.sin(m * PI) * 12, 0.8);
  });
  COM.forEach((c, i) => {
    const d = 2.5 + (i < 3 ? i * 0.18 : 0.6 + (i - 2) * 0.85),
      u = li(d, d + 0.35, s);
    if (s < d) return;
    const h = ga && i < 3 ? Math.abs(Math.sin((s - 6.1) * 6 + i)) * 5 : 0;
    retourner(x, c, mi(cx, cx + (i - 2) * 32, u), oy + th * 0.6 - h, li(d + 0.15, d + 0.5, s), 0.64);
  });
  if (s > 6.3) {
    const u = li(6.3, 7.1, s),
      f = pl[q % pl.length];
    pose(x, jets(890), mi(cx, cx + f * tw * 0.8, u), mi(oy + th * 0.76, oy + th * 0.66, u) - Math.sin(u * PI) * 22, 1.2);
    for (let i = 0; i < 22; i++) {
      const e = s - 6.4;
      if (e < 0 || e > 1.3) break;
      x.globalAlpha = 1 - e / 1.3;
      x.fillStyle = i % 2 ? "#ffe27a" : "#fff";
      x.fillRect(R(cx + f * tw * 0.8 + (rn(i) - 0.5) * 150 * e), R(oy + th * 0.3 - rn(i + 5) * 90 * e + 90 * e * e), 3, 3);
    }
    x.globalAlpha = 1;
  }
};
const ST = [station1, station2, station3, station4];
const aide = { pose, omb, lum, table, retourner, gau, perso, jets, st, li, mi, bo, rn, sab, TL, sol: () => sol, H: () => H, V: () => V };
const plus = (l) => {
  PLUS = l;
};
const dessiner = (x, cam, t, scene) => {
  const a = Math.max(0, Math.min(W - VU, cam));
  x.globalAlpha = 1;
  x.drawImage(fond, 0, 0);
  if (scene) scene(x, 0, t, aide);
  else
    for (let i = 0; i < N; i++) {
      const X = i * V;
      if (X > a + VU + 40 || X + V < a - 40) continue;
      x.save();
      x.beginPath();
      x.rect(X + 0, 0, V, H);
      x.clip();
      (i < 4 ? ST[i] : PLUS[i - 4])?.(x, X, t + i * 1.3, aide);
      x.restore();
    }
  // Les lustres et les lampes passent plus vite que le mur : la salle a de la profondeur
  for (let i = 0; i <= N; i++) {
    const X = (i + 0.5) * V + (a - i * V) * -0.16,
      Y = R(H * 0.1);
    if (X < a - 90 || X > a + VU + 90) continue;
    x.fillStyle = "#8a5a0a";
    x.fillRect(X - 1, 0, 3, Y);
    x.fillStyle = "#ffe27a";
    x.fillRect(X - 34, Y, 70, 3);
    x.fillStyle = "#c98f12";
    x.fillRect(X - 24, Y + 3, 50, 4);
    x.fillRect(X - 10, Y + 7, 22, 4);
    for (let k = -3; k < 4; k++) {
      const f = 0.8 + 0.2 * Math.sin(t * 8 + k * 2 + i);
      x.fillStyle = "#fff6cf";
      x.fillRect(X + k * 11 - 1, Y - 6, 3, 6);
      lum(x, X + k * 11, Y - 6, 20, "#ffcf6a", 0.5 * f);
    }
    lum(x, X, Y, 120, "#ffb42e", 0.2);
  }
  // Au premier plan, le cordon de velours
  for (let i = 0; i < N * 3; i++) {
    const X = i * V * 0.42 - a * 0.28 + 60;
    if (X < a - 140 || X > a + VU + 140) continue;
    const Y = H - 34;
    x.fillStyle = "#5a3a06";
    x.fillRect(X - 3, Y, 7, 34);
    x.fillStyle = "#ffd84a";
    x.fillRect(X - 2, Y, 2, 34);
    x.beginPath();
    x.arc(X, Y - 2, 6, 0, 7);
    x.fill();
    x.strokeStyle = "#5a0a1a";
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(X, Y + 3);
    x.quadraticCurveTo(X + V * 0.21, Y + 30, X + V * 0.42, Y + 3);
    x.stroke();
    x.strokeStyle = "#e0263a";
    x.lineWidth = 3;
    x.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const u = (t * 0.07 + rn(i)) % 1;
    x.globalAlpha = Math.sin(u * PI) * 0.5;
    x.fillStyle = "#ffe9a8";
    x.fillRect(R(a + rn(i + 4) * VU), R(H - u * H), 2, 2);
  }
  x.globalAlpha = 1;
};

export const CASINO = { taille, dessiner, plus };
