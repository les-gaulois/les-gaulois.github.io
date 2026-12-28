/**
 * Les scènes des parties de « Mon Gaulois » (hall vivant, validé par le pilote le 29 décembre 2026) : le duel, les boosters, le marché,
 * le pass, la forge, la loterie et la vitrine se jouent en cases. Tout ce qu'on y voit vient des dessins du jeu ; rien n'y est une
 * donnée. Les types sont dans `scenes-du-hall.d.ts`. Chaque scène reçoit le pinceau, la largeur, la hauteur et le temps en secondes.
 */
import { OBJETS, vignetteDeLObjet, changerObjet, TENUE_DE_DEPART, tenueAuHasard, casesDuGaulois } from "../../gaulois";
import {
  dessinsDuGaulois,
  familleDeLArme,
  IMAGE_DU_GESTE,
  contactEntre,
  instantDeLImpact,
  dureeDuGeste,
  distancesDElanFaceAFace,
  distanceDElan,
  poseDuGeste,
  POSE_DE_REPOS,
  imageDeLaPose,
  MARGES,
  placeDuProjectile,
  imageDuProjectile,
} from "../gestes-armes";
import { booster as boosterDuJeu } from "../boosters-dessins";
import { boosterDuPass } from "../pass-forge";
import { billet as billetDuJeu, ticketDOr } from "../loterie-dessins";
import { medaille as medailleDuJeu, socle as socleDuJeu } from "../loterie-pieces";

// Les scènes des jeux de Mon Gaulois : tous les dessins viennent du jeu (Gaulois, armes, gestes, boosters, pavés, socles, objets).
const rn = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  },
  bo = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  li = (a, b, v) => {
    const t = bo((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  mi = (a, b, u) => a + (b - a) * u,
  R = Math.round,
  PI = Math.PI;
const cv = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  },
  u32 = new Map([[null, 0]]);
const c32 = (c) => {
  let v = u32.get(c);
  if (v === undefined) {
    v = ((255 << 24) | (parseInt(c.slice(5, 7), 16) << 16) | (parseInt(c.slice(3, 5), 16) << 8) | parseInt(c.slice(1, 3), 16)) >>> 0;
    u32.set(c, v);
  }
  return v;
};
const verser = (c, cases, w, h) => {
  const im = new ImageData(w, h),
    d = new Uint32Array(im.data.buffer);
  for (let i = 0; i < cases.length; i++) d[i] = cases[i] ? c32(cases[i]) : 0;
  c.getContext("2d").putImageData(im, 0, 0);
  return c;
};
const T = (cases, w, h) => verser(cv(w, h), cases, w, h),
  PL = (p) => {
    const c = cv(p.width, p.height);
    c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
    return c;
  };
const memo = (f) => {
  const m = new Map();
  return (...a) => {
    const k = a.join("|");
    if (!m.has(k)) {
      if (m.size > 160) m.clear();
      m.set(k, f(...a));
    }
    return m.get(k);
  };
};
const COUL = { commun: "#c3cee8", "peu-commun": "#4fd08a", epique: "#b57bff", mystique: "#ff6a7c", legendaire: "#ffc23a", saison: "#ffe27a", divin: "#7ff0ff" };
const LIS = {};
for (const e of ["tete", "haut", "bas", "pieds", "arme"]) for (const [id, o] of Object.entries(OBJETS[e])) if (o.rarete) (LIS[o.rarete] ??= []).push([e, id]);
const obj = memo((e, id) => {
  const v = vignetteDeLObjet(e, id);
  return v ? T(v.cases, v.largeur, v.hauteur) : cv(8, 8);
});
const tirer = (r, i) => {
  const l = LIS[r].filter(([e]) => e != "bas");
  return l[(rn(i) * l.length) | 0];
};
const tenue = (...p) => p.reduce((t, [e, id]) => changerObjet(t, e, id), { ...TENUE_DE_DEPART });
const habit = (i) => {
  let s = i * 17 + 3;
  const h = () => rn(s++);
  let t = tenueAuHasard(h);
  for (const e of ["tete", "haut", "bas", "pieds", "arme"]) {
    const l = Object.keys(OBJETS[e]).filter((k) => /epique|mystique|legendaire|peu/.test(OBJETS[e][k].rarete || ""));
    t = changerObjet(t, e, l[(h() * l.length) | 0]);
  }
  return t;
};
const dessin = (t) => T(casesDuGaulois(t), 48, 64),
  passant = memo((i) => dessin(habit(i)));
const fonds = {},
  fond = (n) => {
    if (!fonds[n]) {
      fonds[n] = new Image();
      fonds[n].src = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/paysages/scenes/${n}.webp`;
    }
    return fonds[n];
  };
const decor = (x, W, H, n, dx = 0) => {
  const f = fond(n);
  if (!f.complete || !f.naturalWidth) return;
  const e = Math.max(1, Math.ceil(Math.max(W / 640, H / 360))),
    w = 640 * e,
    h = 360 * e;
  x.drawImage(f, R((W - w) / 2 + dx), H - h, w, h);
};
const spr = (x, s, cx, by, o = {}) => {
  const w = s.width * (o.k || 1),
    h = s.height * (o.k || 1);
  x.save();
  x.translate(R(cx), R(by));
  if (o.r) x.rotate(o.r);
  x.scale((o.miroir ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
  if (o.a !== undefined) x.globalAlpha = o.a;
  x.drawImage(s, -R(w / 2), -R(h * (o.ay ?? 1)), w, h);
  x.restore();
};
const lueur = (x, cx, cy, r, col, a = 1) => {
  if (a <= 0 || r < 1) return;
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col + "00");
  x.save();
  x.globalCompositeOperation = "lighter";
  x.globalAlpha = Math.min(1, a);
  x.fillStyle = g;
  x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  x.restore();
};
const rayons = (x, cx, cy, r, t, col, a = 1, n = 12) => {
  if (a <= 0) return;
  x.save();
  x.globalCompositeOperation = "lighter";
  x.globalAlpha = a;
  x.translate(cx, cy);
  x.rotate(t * 0.25);
  const g = x.createRadialGradient(0, 0, 4, 0, 0, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col + "00");
  x.fillStyle = g;
  for (let i = 0; i < n; i++) {
    const an = (i / n) * 2 * PI,
      l = 0.09 + 0.05 * (i % 2);
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(Math.cos(an - l) * r, Math.sin(an - l) * r);
    x.lineTo(Math.cos(an + l) * r, Math.sin(an + l) * r);
    x.fill();
  }
  x.restore();
};
const gerbe = (x, t, cx, cy, o = {}) => {
  const d = o.d || 0.9;
  if (t < 0 || t > d * 1.4) return;
  const n = o.n || 26,
    v = o.v || 70,
    cs = o.c || ["#fff", "#ffe27a", "#ff9a3c"];
  for (let i = 0; i < n; i++) {
    const s = (o.g || 0) + i * 3.7,
      dd = d * (0.6 + 0.8 * rn(s));
    if (t > dd) continue;
    const u = t / dd,
      an = (o.an ?? -PI / 2) + (rn(s + 1) - 0.5) * (o.ou || 2 * PI),
      vv = v * (0.35 + 0.9 * rn(s + 2)),
      px = cx + Math.cos(an) * vv * t * (1 - u * 0.35),
      py = cy + Math.sin(an) * vv * t * (1 - u * 0.35) + (o.p ?? 60) * t * t,
      q = u < 0.45 ? 2 : 1;
    x.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1;
    x.fillStyle = cs[u < 0.25 ? 0 : i % cs.length];
    x.fillRect(R(px), R(py), q, q);
  }
  x.globalAlpha = 1;
};
const anneau = (x, t, cx, cy, r, col, d = 0.45, ap = 1) => {
  if (t < 0 || t > d) return;
  const u = t / d;
  x.save();
  x.globalAlpha = 1 - u;
  x.strokeStyle = col;
  x.lineWidth = Math.max(1, 4 * (1 - u));
  x.beginPath();
  x.ellipse(cx, cy, r * (1 - (1 - u) ** 3), r * (1 - (1 - u) ** 3) * ap, 0, 0, 7);
  x.stroke();
  x.restore();
};
const ombre = (x, cx, y, w, a = 0.35) => {
  x.fillStyle = `rgba(6,12,34,${a})`;
  x.beginPath();
  x.ellipse(R(cx), R(y), w, Math.max(2, w * 0.16), 0, 0, 7);
  x.fill();
};
// Un Gaulois qui marche : le corps se soulève, une jambe puis l'autre
const marcher = (x, s, cx, by, p, o = {}) => {
  const h = R(Math.abs(Math.sin(p * PI)) * 2),
    k = Math.sin(p * PI) > 0;
  x.save();
  x.translate(R(cx), R(by));
  if (o.miroir) x.scale(-1, 1);
  const w = s.width,
    m = w / 2;
  x.drawImage(s, 0, 0, w, 50, -m, -64 - h, w, 50);
  x.drawImage(s, 0, 50, m - 4, 14, -m + (k ? 1 : -1), -14 - (k ? 3 : 0), m - 4, 14);
  x.drawImage(s, m - 4, 50, m + 4, 14, -4 + (k ? -1 : 1), -14 - (k ? 0 : 3), m + 4, 14);
  x.restore();
};
const piece = memo(() => {
  const c = cv(9, 9),
    x = c.getContext("2d");
  for (let y = 0; y < 9; y++)
    for (let i = 0; i < 9; i++) {
      const d = Math.hypot(i - 4, y - 4);
      if (d < 4.6) {
        x.fillStyle = d > 3.6 ? "#7a4a08" : i + y < 6 ? "#fff1a8" : d > 2.4 ? "#ffcb3a" : "#e0a01c";
        x.fillRect(i, y, 1, 1);
      }
    }
  return c;
});

/* ---- Le duel ---- */
const combattant = (...p) => {
  const t = tenue(...p),
    d = dessinsDuGaulois(t);
  return { t, d, arme: t.arme, geste: familleDeLArme(t.arme), c: cv(IMAGE_DU_GESTE.largeur, IMAGE_DU_GESTE.hauteur) };
};
let paires;
const PAIRES = () =>
  (paires ??= [
    [
      combattant(
        ["tete", "casque-criniere"],
        ["haut", "armure-dragon"],
        ["bas", "braies-or"],
        ["pieds", "bottes-soleil"],
        ["arme", "epee-flamboyante"],
        ["barbe", "moustache"],
      ),
      combattant(["tete", "heaume-couronne"], ["haut", "armure-os"], ["bas", "jambieres-ecailles"], ["pieds", "bottes-ecarlates"], ["arme", "marteau-guerre"]),
    ],
    [
      combattant(["tete", "chapeau-panache"], ["haut", "cape-aurore"], ["bas", "braies-royales"], ["pieds", "bottes-or"], ["arme", "arc"]),
      combattant(["tete", "dragon-fete"], ["haut", "cuirasse-bronze"], ["bas", "jambieres-bronze"], ["pieds", "bottes-ressorts"], ["arme", "trident"]),
    ],
    [
      combattant(["tete", "couronne-givre"], ["haut", "manteau-hermine"], ["bas", "jupe-guerre-or"], ["pieds", "bottes-couronnees"], ["arme", "hache-double"]),
      combattant(["tete", "casque-or"], ["haut", "cape-etoilee"], ["bas", "braies-flammes"], ["pieds", "bottes-plumes"], ["arme", "bouclier-or-cisele"]),
    ],
  ]);
// Chaque échange : l'instant de l'impact, qui frappe (a, b ou les deux), si l'autre pare, et la vie perdue
const ECH = [
    [1.9, "a", 0, 0.3],
    [3.3, "b", 1, 0.06],
    [4.6, "ab", 0, 0],
    [5.8, "b", 0, 0.42],
    [7.1, "a", 1, 0.08],
    [8.35, "a", 0, 0.62, 1],
  ],
  CYD = 11.4;
const duel = (x, W, H, t) => {
  const n = Math.floor(t / CYD),
    s = t % CYD,
    [A, B] = PAIRES()[n % 3],
    sol = H - R(H * 0.13),
    ec = R(Math.min(W - 62, 132)),
    xa = R(W / 2 - ec / 2 - 24),
    xb = xa + ec;
  let sec = 0;
  for (const e of ECH) {
    const d = s - e[0];
    if (d > 0 && d < 0.22) sec = (1 - d / 0.22) * (e[4] ? 5 : e[1] == "ab" ? 4 : 3) * (e[2] ? 0.4 : 1);
  }
  x.save();
  if (sec) x.translate(R(Math.sin(s * 90) * sec), R(Math.cos(s * 70) * sec * 0.5));
  decor(x, W, H, "p3-falaises");
  x.fillStyle = "#0b123055";
  x.fillRect(0, 0, W, H);
  const ct = contactEntre(A.d, B.d, ec);
  let vie = [1, 1],
    va = [1, 1];
  const etat = [A, B].map((c, k) => {
    let g = null,
      lt = 0,
      dist = 0,
      rec = 0,
      flash = 0,
      ko = 0;
    for (const e of ECH) {
      const moi = "ab"[k],
        fr = e[1].includes(moi),
        ge = fr ? c.geste : e[2] ? "garde" : null,
        d = s - e[0];
      if (!fr && e[3]) {
        if (d > 0) vie[k] -= e[3];
        if (d > 0.35) va[k] -= e[3];
      }
      if (!fr && d > 0) {
        if (!e[2] && d < 0.5) {
          rec = Math.max(rec, Math.sin(Math.min(1, d / 0.42) * PI) * 13);
          flash = d < 0.09 ? 1 : 0;
        } else if (e[2] && d < 0.4) rec = Math.max(rec, Math.sin((d / 0.4) * PI) * 5);
        if (e[4]) ko = d;
      }
      if (!ge) continue;
      const im = (instantDeLImpact(ge, c.arme) ?? 300) / 1000,
        du = dureeDuGeste(ge, c.arme) / 1000;
      let q = d + im;
      if (d > 0) q = im + Math.max(0, d - 0.1);
      if (q > 0 && q < du) {
        g = ge;
        lt = q * 1000;
        if (!c["x" + e[0]])
          c["x" + e[0]] =
            e[1] == "ab"
              ? distancesDElanFaceAFace({ d: A.d, geste: A.geste, arme: A.arme }, { d: B.d, geste: B.geste, arme: B.arme }, ct)[k]
              : distanceDElan(c.d, ge, ct, c.arme);
        dist = c["x" + e[0]];
      }
    }
    return { g, lt, dist, rec, flash, ko };
  });
  [A, B]
    .map((c, k) => k)
    .sort((p, q) => (etat[p].g && etat[p].g != "garde" ? 1 : 0) - (etat[q].g && etat[q].g != "garde" ? 1 : 0))
    .forEach((k) => {
      const c = [A, B][k],
        e = etat[k],
        sg = k ? -1 : 1;
      const po = e.g
        ? poseDuGeste(e.g, e.lt, { arme: c.arme })
        : { ...POSE_DE_REPOS, buste: { x: 0, y: Math.sin(s * 3.4 + k * 2) > 0.2 ? 1 : 0 }, tete: { x: 0, y: 0 } };
      const im = imageDeLaPose(c.d, po);
      verser(c.c, im.cases, im.largeur, im.hauteur);
      if (e.flash) {
        const y = c.c.getContext("2d");
        y.globalCompositeOperation = "source-atop";
        y.fillStyle = "#fff";
        y.fillRect(0, 0, im.largeur, im.hauteur);
        y.globalCompositeOperation = "source-over";
      }
      let px = (k ? xb : xa) + sg * (R(po.elan * e.dist) - R(e.rec)),
        py = sol + po.saut,
        ro = 0;
      const ent = li(0, 0.85, s);
      px += -sg * (1 - ent) * (W / 2 + 30);
      py -= Math.abs(Math.sin(ent * PI * 3)) * 7 * (1 - ent);
      if (e.ko) {
        const d = Math.max(0, e.ko - 0.1),
          v = Math.min(1, d / 0.7);
        px -= sg * (v * 34);
        py -= Math.sin(v * PI) * 30;
        ro = ((-sg * v * PI) / 2) * 1;
        py -= v >= 1 ? 0 : 0;
        if (v >= 1) py -= 8;
      }
      const gagne = k == 0 && s > 9.15;
      if (gagne) py -= Math.abs(Math.sin((s - 9.15) * 6)) * 9;
      ombre(x, px + 24, sol + 1, 18);
      x.save();
      x.translate(R(px + 24), R(py) - (ro ? 20 : 0));
      if (ro) x.rotate(ro);
      if (k) x.scale(-1, 1);
      x.drawImage(c.c, -MARGES.gauche - 24, -64 - MARGES.haut + (ro ? 20 : 0));
      x.restore();
      if (po.projectile) {
        const L = k ? -1 : 1,
          dep = { x: px + 24 + L * (im.poing.x - MARGES.gauche - 24), y: py - 64 - MARGES.haut + im.poing.y },
          arr = { x: k ? xa + 34 : xb + 14, y: sol - 34 },
          pl = placeDuProjectile(po.projectile, dep, arr, 1),
          pi = imageDuProjectile(po.projectile.sorte, pl.angle, c.d);
        for (let i = 1; i < 6; i++) {
          x.globalAlpha = 0.5 - i * 0.08;
          x.fillStyle = "#fff6c8";
          x.fillRect(R(pl.x - L * i * 5), pl.y, 5, 1);
        }
        x.globalAlpha = 1;
        x.drawImage(T(pi.cases, pi.largeur, pi.hauteur), pl.x - pi.centre.x, pl.y - pi.centre.y);
      }
    });
  ECH.forEach((e, i) => {
    const d = s - e[0];
    if (d < 0 || d > 1.3) return;
    const cx = e[1] == "ab" ? xa + 24 + ec / 2 : e[1] == "a" ? xb + 12 : xa + 36,
      cy = sol - 36;
    const cs = e[2] ? ["#fff", "#9fd8ff", "#4f9bff"] : e[1] == "ab" ? ["#fff", "#ffe27a", "#ff9a3c"] : ["#fff", "#ffd23f", "#ff4a3c"];
    if (d < 0.13) {
      x.save();
      x.translate(cx, cy);
      x.rotate(i);
      x.fillStyle = "#fff";
      for (let q = 0; q < 8; q++) {
        x.rotate(PI / 4);
        x.fillRect(-1.5, 0, 3, (q % 2 ? 14 : 26) * (1 - d * 4));
      }
      x.restore();
    }
    lueur(x, cx, cy, 60, cs[2], 1 - d * 4);
    anneau(x, d, cx, cy, e[4] ? 70 : 42, cs[1]);
    if (e[4]) anneau(x, d - 0.08, cx, cy, 100, "#ffffff", 0.6);
    gerbe(x, d, cx, cy, { n: e[4] ? 70 : 32, v: e[4] ? 130 : 85, c: cs, g: i * 99 + n * 7, p: 110 });
    if (e[4]) gerbe(x, d - 0.75, xb + 58, sol, { n: 22, v: 40, c: ["#d9c8a0", "#a8946a"], an: -PI / 2, ou: 2.4, g: 5 });
  });
  if (s > 9.1) rayons(x, xa + 24, sol - 34, 90, t, "#ffd23f", li(9.1, 9.6, s) * 0.45 * (1 - li(10.9, 11.4, s)));
  x.restore();
  // Les deux jauges de vie
  const lb = R(Math.min(150, W * 0.4));
  [0, 1].forEach((k) => {
    const X = k ? W - 10 - lb : 10,
      Y = H - 13;
    x.fillStyle = "#070d24";
    x.fillRect(X - 2, Y - 2, lb + 4, 9);
    const f = (v, c) => {
      const w = R(lb * bo(v));
      x.fillStyle = c;
      x.fillRect(k ? X + lb - w : X, Y, w, 5);
    };
    x.fillStyle = "#2a3768";
    x.fillRect(X, Y, lb, 5);
    f(va[k], "#fff3c0");
    f(vie[k], vie[k] < 0.35 ? "#ff4a3c" : k ? "#4f8dff" : "#ff5a64");
    x.fillStyle = "#ffffff55";
    x.fillRect(X, Y, lb, 1);
  });
  const v = Math.max(1 - li(0, 0.5, s), li(CYD - 0.4, CYD, s));
  if (v > 0) {
    x.fillStyle = `rgba(7,13,36,${v})`;
    x.fillRect(0, 0, W, H);
  }
};

/* ---- Les boosters ---- */
const paquet = memo((s) => PL(boosterDuJeu(s)));
const RAR = ["epique", "mystique", "legendaire", "divin", "mystique", "legendaire"],
  SOR = ["surprise", "familiers", "bannieres", "cadres", "effets", "modeles"];
const boosters = (x, W, H, t) => {
  const P = 6.4,
    n = Math.floor(t / P),
    s = t % P,
    r = RAR[n % 6],
    col = COUL[r],
    p = paquet(SOR[n % 6]),
    cx = W / 2,
    cy = H * 0.53;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#160b3c");
  g.addColorStop(1, "#4a1f8a");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const z = 0.3 + rn(i) * 0.9,
      yy = (rn(i + 9) * H - t * 14 * z) % H;
    x.globalAlpha = 0.25 + 0.5 * rn(i + 4);
    x.fillStyle = i % 3 ? "#b79bff" : "#fff";
    x.fillRect(R(rn(i + 2) * W), R((yy + H) % H), z > 0.9 ? 2 : 1, z > 0.9 ? 2 : 1);
  }
  x.globalAlpha = 1;
  const ouv = s - 2.15;
  rayons(x, cx, cy, Math.max(W, H) * 0.75, t * 1.6, col, ouv > 0 ? Math.min(0.75, ouv * 2) * (1 - li(5.7, 6.3, s)) : li(1, 2.1, s) * 0.22, 16);
  if (s < 2.15 || ouv < 0.55) {
    const e = li(0, 0.55, s),
      tr = s > 1.1 && s < 2.15 ? Math.sin(s * 58) * li(1.1, 2.1, s) * 3 : 0,
      py = mi(-90, cy, e) + (s > 0.55 && s < 1.1 ? -Math.sin(((s - 0.55) / 0.55) * PI) * 7 : 0),
      hb = 88,
      co = 15;
    lueur(x, cx, py, 80, col, li(1, 2.1, s) * 0.8);
    const tm = ouv > 0 ? ouv / 0.55 : 0;
    x.save();
    x.translate(R(cx + tr), R(py));
    x.rotate(tr * 0.012);
    if (tm) {
      x.globalAlpha = 1 - tm;
      x.drawImage(p, 0, co, 60, hb - co, -30, -44 + co + R(tm * 60), 60, hb - co);
      x.save();
      x.translate(R(tm * 46), R(-44 - tm * 50));
      x.rotate(tm * 1.8);
      x.drawImage(p, 0, 0, 60, co, -30, 0, 60, co);
      x.restore();
    } else {
      x.drawImage(p, -30, -44);
      if (s > 1.5) {
        x.fillStyle = "#fff";
        x.globalAlpha = li(1.5, 2.1, s);
        x.fillRect(-30, -44 + co, R(60 * li(1.5, 2.1, s)), 2);
      }
    }
    x.restore();
  }
  if (ouv > 0) {
    if (ouv < 0.22) {
      x.fillStyle = "#fff";
      x.globalAlpha = 1 - ouv / 0.22;
      x.fillRect(0, 0, W, H);
      x.globalAlpha = 1;
    }
    const so = li(5.6, 6.3, s);
    lueur(x, cx, cy, 110, col, 0.75 * (1 - so));
    gerbe(x, ouv, cx, cy, { n: 80, v: 150, c: ["#fff", col, "#ffe27a"], g: n * 31, p: 40, d: 1.2 });
    gerbe(x, ouv - 1.15, cx, cy, { n: 44, v: 95, c: ["#fff", col], g: n * 13 + 7, p: 20, d: 1.3 });
    anneau(x, ouv, cx, cy, 120, "#ffffff", 0.6);
    anneau(x, ouv - 1.15, cx, cy, 90, col, 0.5);
  }
  JEUX.sortie?.(ouv > 0 ? { n, rarete: r, u: li(0, 1.15, ouv), so: li(5.6, 6.3, s), t } : null);
};

/* ---- Le marché ---- */
const etal = (x, X, sol, w, a, b) => {
  const y = sol - 94;
  x.fillStyle = "#4a2a12";
  x.fillRect(X + 3, y + 10, 3, 84);
  x.fillRect(X + w - 6, y + 10, 3, 84);
  for (let i = 0; i < w / 8; i++) {
    x.fillStyle = i % 2 ? a : b;
    x.fillRect(X + i * 8, y, Math.min(8, w - i * 8), 13);
    x.fillRect(X + i * 8 + 1, y + 13, Math.min(6, w - i * 8 - 1), 4);
  }
  x.fillStyle = "#ffffff40";
  x.fillRect(X, y, w, 2);
  x.fillStyle = "#00000030";
  x.fillRect(X, y + 11, w, 2);
};
const comptoir = (x, X, sol, w) => {
  x.fillStyle = "#3a200d";
  x.fillRect(X - 2, sol - 25, w + 4, 25);
  x.fillStyle = "#8a5526";
  x.fillRect(X - 2, sol - 25, w + 4, 5);
  x.fillStyle = "#b87a3c";
  x.fillRect(X - 2, sol - 25, w + 4, 1);
  for (let i = 0; i < w; i += 12) {
    x.fillStyle = i % 24 ? "#6b3f1a" : "#5c3515";
    x.fillRect(X + i, sol - 20, Math.min(11, w - i), 20);
  }
};
const marche = (x, W, H, t) => {
  const P = 6.6,
    n = Math.floor(t / P),
    s = t % P,
    sol = H - R(H * 0.1);
  decor(x, W, H, "p1-camp");
  const lE = R(Math.min(130, W * 0.52)),
    X = R(W * 0.5 - lE - 2) + (W > 220 ? -10 : 4),
    v = passant(400 + (n % 4)),
    rr = ["epique", "mystique", "legendaire", "mystique"][n % 4];
  const pris = (n) => tirer(["epique", "mystique", "legendaire", "mystique"][((n % 4) + 4) % 4], n * 7 + 2),
    [e, id] = pris(n),
    ob = obj(e, id);
  etal(x, X, sol, lE, "#c81e32", "#f4ead2");
  ombre(x, X + 30, sol, 16);
  spr(x, v, X + 30, sol - 6 + (s > 3.1 && s < 4 ? -Math.abs(Math.sin((s - 3.1) * 7)) * 5 : Math.sin(t * 2) > 0 ? 1 : 0));
  comptoir(x, X, sol, lE);
  const pl = [0, 1, 2].map((i) => [X + R(lE * (0.42 + 0.24 * i)), sol - 26]);
  [1, 2].forEach((i) => {
    const [a, b] = pris(n + i),
      o = obj(a, b);
    spr(x, o, pl[i][0], pl[i][1]);
  });
  // L'acheteur arrive, paie, reçoit, s'habille et repart
  const xa = X + lE + 34,
    arr = li(0.1, 1.3, s),
    dep = li(5.4, 6.6, s),
    px = mi(W + 40, xa, arr) + dep * (W - xa + 44),
    but = s > 3.75,
    s1 = passantAch(n, but),
    mr = s < 5.35;
  ombre(x, px, sol + 4, 17);
  if (arr < 1 || dep > 0) marcher(x, s1, px, sol + 4, t * 3.4, { miroir: mr });
  else spr(x, s1, px, sol + 4 - (s > 3.75 && s < 4.9 ? Math.abs(Math.sin((s - 3.75) * 6)) * 8 : 0), { miroir: true });
  if (s < 3) {
    spr(x, ob, pl[0][0], pl[0][1] - (s > 1.3 ? Math.abs(Math.sin((s - 1.3) * 5)) * 3 : 0));
    if (s > 1.2) lueur(x, pl[0][0], pl[0][1] - 10, 26, COUL[rr], 0.5);
  }
  for (let i = 0; i < 9; i++) {
    const d = (s - 1.7 - i * 0.1) / 0.75;
    if (d > 0 && d < 1)
      spr(x, piece(), mi(px - 14, X + 34, d), mi(sol - 30, sol - 36, d) - Math.sin(d * PI) * 44, {
        sx: Math.max(0.2, Math.abs(Math.cos(d * 12 + i))),
        ay: 0.5,
      });
  }
  gerbe(x, s - 2.55, X + 34, sol - 38, { n: 22, v: 45, c: ["#fff", "#ffe27a", "#ffb42e"], g: n });
  if (s >= 3 && s < 3.75) {
    const d = (s - 3) / 0.75,
      ox = mi(pl[0][0], px, d),
      oy = mi(pl[0][1] - 8, sol - 34, d) - Math.sin(d * PI) * 40;
    for (let i = 1; i < 7; i++) {
      const q = Math.max(0, d - i * 0.05);
      x.globalAlpha = 0.5 - i * 0.07;
      x.fillStyle = COUL[rr];
      x.fillRect(R(mi(pl[0][0], px, q)) - 2, R(mi(pl[0][1] - 8, sol - 34, q) - Math.sin(q * PI) * 40) - 2, 4, 4);
    }
    x.globalAlpha = 1;
    spr(x, ob, ox, oy, { ay: 0.5, r: d * 2 * PI });
  }
  const h = s - 3.75;
  if (h > 0) {
    rayons(x, px, sol - 34, 74, t * 2, COUL[rr], Math.min(0.6, h * 3) * (1 - li(4.9, 5.4, s)));
    gerbe(x, h, px, sol - 36, { n: 46, v: 90, c: ["#fff", COUL[rr]], g: n * 3, p: 50 });
    anneau(x, h, px, sol - 34, 58, COUL[rr]);
  }
};
const passantAch = memo((n, b) => {
  let u = habit(900 + n);
  const rr = ["epique", "mystique", "legendaire", "mystique"][n % 4],
    [e, id] = tirer(rr, n * 7 + 2);
  u = changerObjet(u, e, e == "tete" || e == "arme" ? Object.keys(OBJETS[e])[0] : Object.keys(OBJETS[e])[1]);
  return dessin(b ? changerObjet(u, e, id) : u);
});

/* ---- Le pass ---- */
const RP = ["commun", "peu-commun", "commun", "epique", "peu-commun", "mystique", "commun", "epique", "peu-commun", "legendaire"],
  bP = memo((r) => PL(boosterDuPass(r)));
const PT = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 7, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 1, 1],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
];
const borne = (x, X, y, no, ok, d) => {
  const s = String(no),
    w = s.length * 5 + 7;
  ombre(x, X, y, 8, 0.3);
  x.fillStyle = "#4a2a12";
  x.fillRect(X - 2, y - 18, 4, 18);
  x.fillStyle = "#8a5526";
  x.fillRect(X - 2, y - 18, 1, 18);
  const Y = y - 30 - (d < 0.5 && ok ? Math.sin((d / 0.5) * PI) * 6 : 0);
  x.fillStyle = "#4a2a12";
  x.fillRect(X - w / 2 - 1, Y - 1, w + 2, 14);
  x.fillStyle = ok ? "#ffcb3a" : "#b87a3c";
  x.fillRect(R(X - w / 2), R(Y), w, 12);
  x.fillStyle = ok ? "#fff1a8" : "#d9a05c";
  x.fillRect(R(X - w / 2), R(Y), w, 1);
  x.fillStyle = "#2a1505";
  [...s].forEach((c, i) =>
    PT[c].forEach((l, q) => {
      for (let b = 0; b < 3; b++) if ((l >> (2 - b)) & 1) x.fillRect(R(X - w / 2) + 4 + i * 5 + b, R(Y) + 3 + q, 1, 1);
    }),
  );
};
const pass = (x, W, H, t) => {
  const M = 1.25,
    A = 1.05,
    P = M + A,
    EC = 92,
    n = Math.floor(t / P),
    s = t % P,
    av = n - 1 + li(0, M, s),
    sol = H - R(H * 0.2),
    dx = av * EC,
    px = R(W * 0.42);
  const f = fond("p5-plaine");
  if (f.complete && f.naturalWidth) {
    const e = Math.max(1, Math.ceil(H / 360)),
      w = 640 * e,
      o = -((dx * 0.25) % w);
    for (let i = 0; i <= W / w + 1; i++) x.drawImage(f, R(o + i * w), H - 360 * e, w, 360 * e);
  }
  const te = x.createLinearGradient(0, sol - 4, 0, H);
  te.addColorStop(0, "#d9ab63");
  te.addColorStop(0.5, "#b98244");
  te.addColorStop(1, "#8a5a2c");
  x.fillStyle = te;
  x.fillRect(0, sol - 4, W, H - sol + 4);
  x.fillStyle = "#f0cd8a";
  x.fillRect(0, sol - 4, W, 1);
  for (let i = 0; i < W / 5 + 2; i++) {
    const X = R(i * 5 - (dx % 5)),
      q = Math.floor(dx / 5) + i,
      z = 2 + R(rn(q) * 4);
    x.fillStyle = rn(q + 7) < 0.5 ? "#5f8a34" : "#86ad44";
    x.fillRect(X, sol - 4 - z, 2, z + 1);
    x.fillRect(X + 2, sol - 3 - (z >> 1), 2, (z >> 1) + 1);
  }
  for (let i = 0; i < W / 46 + 2; i++) {
    const q = Math.floor(dx / 46) + i,
      X = R(q * 46 - dx + rn(q) * 30),
      Y = R(sol + 7 + rn(q + 3) * (H - sol - 14));
    x.fillStyle = "#7a4f27";
    x.fillRect(X, Y + 1, 5, 2);
    x.fillStyle = "#e6c79a";
    x.fillRect(X, Y, 4, 2);
  }
  const br = x.createLinearGradient(px - 170, 0, px, 0);
  br.addColorStop(0, "#ffe27a00");
  br.addColorStop(1, "#ffe27acc");
  x.fillStyle = br;
  x.fillRect(px - 170, sol + 1, 170, 2);
  for (let k = n - 3; k < n + 5; k++) {
    if (k < 0) continue;
    const X = R(px + (k - av) * EC),
      r = RP[k % 10],
      no = (k % 30) + 1,
      d = k < n ? 99 : k == n ? s - M : -1;
    if (X < -50 || X > W + 50) continue;
    const b = bP(r),
      pris = d > 0.25;
    borne(x, X + 30, sol + 2, no, d > 0, Math.max(0, d));
    if (!pris) {
      const by = sol - 70 + Math.sin(t * 2.4 + k) * 3,
        sc = d > 0 ? 1 + d * 1.4 : 1;
      lueur(x, X, by - 14, 34, COUL[r], 0.55);
      spr(x, b, X, by, { k: 0.5, sx: sc, sy: sc });
    } else if (d < 1.4 && d > 0) {
      const u = d - 0.25,
        [e, id] = tirer(r, k * 5 + 1);
      rayons(x, X, sol - 84, 60, t * 2, COUL[r], Math.min(0.8, u * 5) * (1 - li(0.6, 1.1, u)));
      spr(x, obj(e, id), X, sol - 84 - u * 8, { ay: 0.5, a: 1 - li(0.75, 1.1, u), sx: li(0, 0.2, u), sy: li(0, 0.2, u) });
      anneau(x, u, X, sol - 84, 46, COUL[r]);
      gerbe(x, u, X, sol - 84, { n: 44, v: 88, c: ["#fff", COUL[r], "#ffe27a"], g: k * 11, p: 70 });
    }
  }
  const g = passant(77);
  ombre(x, px, sol + 2, 16);
  if (s < M) marcher(x, g, px, sol + 2, t * 3.6);
  else spr(x, g, px, sol + 2 - Math.sin(bo((s - M) / 0.5) * PI) * 12);
};

/* ---- La forge ---- */
const SUITE = ["epique", "mystique", "legendaire"];
let forgeron;
const forge = (x, W, H, t) => {
  const P = 7.4,
    n = Math.floor(t / P),
    s = t % P,
    q = n % 2,
    r1 = SUITE[q],
    r2 = SUITE[q + 1],
    sol = H - R(H * 0.13),
    ax = R(W / 2 + Math.min(36, W * 0.17)),
    ay = sol - 29;
  forgeron ??= combattant(["tete", "bandeau"], ["haut", "tunique"], ["arme", "marteau-forgeron"], ["barbe", "tressee"]);
  const F = forgeron;
  const CO = [3.05, 3.8, 4.55],
    ch = li(1.6, 4.6, s) * (1 - li(5.4, 7.2, s));
  x.fillStyle = "#150b12";
  x.fillRect(0, 0, W, H);
  for (let j = 0; j < H / 12; j++)
    for (let i = -1; i < W / 22 + 1; i++) {
      const X = i * 22 + (j % 2) * 11,
        d = Math.hypot(X - ax, j * 12 - ay) / 150,
        l = bo(0.95 - d) * (0.55 + 0.45 * ch + 0.05 * Math.sin(t * 9));
      x.fillStyle = `rgb(${R(38 + 90 * l)},${R(22 + 38 * l)},${R(30 + 12 * l)})`;
      x.fillRect(X, j * 12, 21, 11);
    }
  x.fillStyle = "#0d070c";
  x.fillRect(0, sol - 2, W, H);
  x.fillStyle = `rgb(${R(70 + 90 * ch)},${R(36 + 30 * ch)},26)`;
  x.fillRect(0, sol - 2, W, 1);
  // Le foyer, au fond
  const fx = ax + R(Math.min(74, W * 0.3)),
    fl = 0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 7.3);
  x.fillStyle = "#241319";
  x.fillRect(fx - 24, sol - 64, 48, 62);
  x.fillStyle = "#0a0508";
  x.fillRect(fx - 17, sol - 46, 34, 44);
  lueur(x, fx, sol - 14, 70 * fl, "#ff7a24", 0.9);
  for (let i = 0; i < 26; i++) {
    const u = (t * (0.8 + rn(i)) + rn(i + 5)) % 1,
      X = fx - 14 + rn(i + 2) * 28,
      h = 30 * (0.5 + rn(i + 7));
    x.fillStyle = u < 0.3 ? "#fff1a8" : u < 0.6 ? "#ffb42e" : "#e0461c";
    x.globalAlpha = 1 - u * 0.7;
    const z = u < 0.5 ? 4 : 2;
    x.fillRect(R(X + Math.sin(t * 5 + i) * 2), R(sol - 4 - u * h), z, z);
  }
  x.globalAlpha = 1;
  for (let i = 0; i < 18; i++) {
    const u = (t * 0.22 + rn(i)) % 1;
    x.fillStyle = "#ff9a3c";
    x.globalAlpha = (1 - u) * 0.8;
    x.fillRect(R(fx - 20 + rn(i + 3) * 40 - u * 60 * rn(i + 8)), R(sol - 20 - u * H * 0.8), 1, 1);
  }
  x.globalAlpha = 1;
  // L'enclume
  ombre(x, ax, sol, 26, 0.6);
  x.fillStyle = "#2b3247";
  x.fillRect(ax - 10, sol - 14, 20, 14);
  x.fillRect(ax - 16, sol - 4, 32, 4);
  x.fillStyle = "#4a5470";
  x.fillRect(ax - 24, ay, 46, 12);
  x.fillRect(ax - 32, ay + 2, 8, 6);
  x.fillStyle = "#8f9cc0";
  x.fillRect(ax - 24, ay, 46, 2);
  x.fillStyle = "#1b2032";
  x.fillRect(ax - 24, ay + 10, 46, 2);
  // Le forgeron, avec le vrai geste du marteau
  const im = instantDeLImpact("masse", "marteau-forgeron") / 1000,
    du = dureeDuGeste("masse", "marteau-forgeron") / 1000;
  let po = null;
  for (const c of CO) {
    const q = s - c + im;
    if (q > 0 && q < du) po = poseDuGeste("masse", q * 1000, { arme: "marteau-forgeron" });
  }
  po ??= { ...POSE_DE_REPOS, buste: { x: 0, y: Math.sin(t * 2.6) > 0.2 ? 1 : 0 }, tete: { x: 0, y: 0 } };
  const ig = imageDeLaPose(F.d, po);
  verser(F.c, ig.cases, ig.largeur, ig.hauteur);
  const gx = ax - 66;
  ombre(x, gx + 24, sol, 17, 0.6);
  x.drawImage(F.c, gx - MARGES.gauche + R(po.elan * 6), sol - 64 - MARGES.haut + po.saut);
  // Trois objets, qui tournent puis tombent sur l'enclume
  const cx = ax,
    cy = ay - 44;
  for (let i = 0; i < 3; i++) {
    const [e, id] = tirer(r1, n * 9 + i * 3 + 1),
      o = obj(e, id),
      en = li(i * 0.18, i * 0.18 + 0.5, s),
      se = li(1.7, 2.7, s);
    if (s < 2.75) {
      const an = t * 2.1 + (i * 2 * PI) / 3 + se * 5,
        ra = 36 * (1 - se),
        X = mi(i == 1 ? cx : i ? W + 30 : -30, cx + Math.cos(an) * ra, en),
        Y = mi(-30, mi(cy + Math.sin(an) * ra * 0.5, ay - 10, se), en);
      lueur(x, X, Y, 24, COUL[r1], 0.7);
      spr(x, o, X, Y, { ay: 0.5, sx: 1 - se * 0.5, sy: 1 - se * 0.5 });
    }
  }
  if (s > 2.6 && s < 5.1) {
    const co = CO.filter((c) => s > c).length,
      rr = 9 + co * 3 + Math.sin(t * 20);
    lueur(x, ax, ay - 8, 30 + co * 16, co > 1 ? COUL[r2] : COUL[r1], 1);
    x.fillStyle = "#fff";
    x.beginPath();
    x.ellipse(ax, ay - 6, rr, rr * 0.62, 0, 0, 7);
    x.fill();
    x.fillStyle = co > 1 ? COUL[r2] : COUL[r1];
    x.globalAlpha = 0.55;
    x.fill();
    x.globalAlpha = 1;
  }
  CO.forEach((c, i) => {
    const d = s - c;
    lueur(x, ax, ay - 8, 80 + i * 22, "#ffcf6a", d > 0 ? 1 - d * 4 : 0);
    gerbe(x, d, ax, ay - 8, { n: 46 + i * 22, v: 120 + i * 30, an: -PI / 2, ou: 2.9, p: 190, c: ["#fff", "#ffe27a", "#ff8a2c"], g: n * 5 + i * 77, d: 0.8 });
    anneau(x, d, ax, ay - 6, 40 + i * 14, "#ffe27a", 0.35, 0.5);
  });
  const f = s - 5.05;
  if (f > 0) {
    const [e, id] = tirer(r2, n * 4 + 2),
      o = obj(e, id),
      u = li(0, 0.8, f),
      so = li(6.9, 7.35, s),
      Y = mi(ay - 10, ay - 52, u) + Math.sin(t * 2.6) * 2;
    if (f < 0.18) {
      x.fillStyle = "#fff";
      x.globalAlpha = 1 - f / 0.18;
      x.fillRect(0, 0, W, H);
      x.globalAlpha = 1;
    }
    rayons(x, ax, Y, 130, t * 2, COUL[r2], Math.min(0.8, f * 2) * (1 - so), 16);
    x.save();
    x.globalCompositeOperation = "lighter";
    x.globalAlpha = 0.35 * (1 - so);
    x.fillStyle = COUL[r2];
    x.fillRect(ax - 14, 0, 28, ay);
    x.restore();
    spr(x, o, ax, Y, { ay: 0.5, k: 2, sx: f < 0.8 ? Math.abs(Math.cos(f * 12)) * 0.7 + 0.3 : 1, a: 1 - so });
    gerbe(x, f, ax, ay - 20, { n: 90, v: 150, c: ["#fff", COUL[r2], "#ffe27a"], p: 60, d: 1.3, g: n * 3 });
  }
};

/* ---- La loterie ---- */
const med = memo((r) => PL(medailleDuJeu(r))),
  bil = memo(() => PL(billetDuJeu())),
  tor = memo(() => PL(ticketDOr())),
  scl = memo((r, l, h) => PL(socleDuJeu(r, l, h)));
const loterie = (x, W, H, t) => {
  const P = 9,
    n = Math.floor(t / P),
    s = t % P,
    sol = H - R(H * 0.06),
    cx = W / 2,
    l = R(Math.min(62, (W - 12) / 3)),
    ORD = [
      [1, 0, 38, 2.6],
      [2, -1, 26, 4],
      [3, 1, 17, 5.3],
    ],
    ME = ["", "#ffd23f", "#dfe8fa", "#e79a5a"];
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#070c26");
  g.addColorStop(1, "#1d2f86");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    x.fillStyle = i % 2 ? "#7c0f22" : "#93142a";
    x.fillRect(R(i * 4 - 2), 0, 4, H);
    x.fillRect(R(W - i * 4 - 2), 0, 4, H);
  }
  x.fillStyle = "#b01c34";
  for (let i = 0; i < W / 18; i++) {
    x.beginPath();
    x.arc(i * 18 + 9, 8, 10, 0, PI);
    x.fill();
  }
  x.fillRect(0, 0, W, 9);
  x.fillStyle = "#ffd23f";
  x.fillRect(0, 8, W, 1);
  // Deux poursuites qui balaient la scène
  [
    [0, 1],
    [W, -1],
  ].forEach(([X, d], i) => {
    const a = PI / 2 - d * (0.55 + 0.3 * Math.sin(t * 0.9 + i * 2));
    x.save();
    x.globalCompositeOperation = "lighter";
    const L = H * 1.4,
      gr = x.createLinearGradient(X, 0, X + Math.cos(a) * L, Math.sin(a) * L);
    gr.addColorStop(0, "#8fb4ff66");
    gr.addColorStop(1, "#8fb4ff00");
    x.fillStyle = gr;
    x.beginPath();
    x.moveTo(X, 10);
    x.lineTo(X + Math.cos(a - 0.13) * L, Math.sin(a - 0.13) * L);
    x.lineTo(X + Math.cos(a + 0.13) * L, Math.sin(a + 0.13) * L);
    x.fill();
    x.restore();
  });
  // Les billets tourbillonnent, puis sont aspirés
  const vo = 1 - li(6, 6.8, s) * 0.75;
  for (let i = 0; i < 34; i++) {
    const b = i % 9 == 0 ? tor() : bil(),
      an = t * (0.6 + rn(i) * 0.7) + i * 1.9,
      ra = W * 0.2 + rn(i + 3) * W * 0.34,
      X = cx + Math.cos(an) * ra,
      Y = H * 0.34 + Math.sin(an * 1.3 + i) * H * 0.22,
      z = Math.sin(an);
    if (z > 0 && s > 7) continue;
    spr(x, b, X, Y, {
      ay: 0.5,
      sx: Math.cos(t * 3 + i) * (i % 9 == 0 ? 0.6 : 0.9),
      sy: i % 9 == 0 ? 0.6 : 0.9,
      r: Math.sin(t + i) * 0.5,
      a: (z < 0 ? 0.45 : 0.95) * vo,
    });
  }
  x.fillStyle = "#0a1238";
  x.fillRect(0, sol, W, H - sol);
  x.fillStyle = "#3a56c8";
  x.fillRect(0, sol, W, 1);
  for (const [r, p, h, ar] of ORD) {
    const X = R(cx + p * (l + 2)),
      Y = sol - h - 14,
      d = s - ar,
      on = d > 0;
    const so = scl(r, l, h + 14);
    x.save();
    x.beginPath();
    x.rect(X - l / 2, Y - 72, l, 72);
    x.clip();
    x.fillStyle = on ? "#18286e" : "#0b1440";
    x.fillRect(X - l / 2, Y - 72, l, 72);
    if (on) {
      rayons(x, X, Y - 32, 60, t * 2, ME[r], 0.55, 12);
      spr(x, passant(200 + n * 3 + r), X, Y - Math.abs(Math.sin(d * 5)) * 8 * (d < 2.6 ? 1 : 0.0));
    } else {
      const v = (s - 0.3) * 7 * (1 - li(ar - 1.3, ar, s) * 0.55),
        q = Math.max(0, v),
        k = Math.floor(q),
        u = q - k;
      for (let i = 0; i < 2; i++) {
        const sp = passant(200 + ((k + i + r * 3) % 9) * 2);
        x.globalAlpha = 0.9;
        x.drawImage(sp, X - 24, R(Y - 64 + (u - i) * 72));
      }
      x.globalAlpha = 1;
      x.fillStyle = "#0b144066";
      x.fillRect(X - l / 2, Y - 72, l, 72);
    }
    x.restore();
    x.strokeStyle = on ? ME[r] : "#3a4c9a";
    x.lineWidth = 2;
    x.strokeRect(X - l / 2 + 1, Y - 73, l - 2, 73);
    x.drawImage(so, R(X - so.width / 2), sol - so.height + 0);
    const m = med(r);
    spr(x, m, X, Y - 62 - (on ? Math.max(0, 1 - d * 3) * 20 : 0), { a: on ? 1 : 0 });
    if (on) {
      lueur(x, X, Y - 36, 70, ME[r], Math.max(0, 1 - d * 2));
      gerbe(x, d, X, Y - 40, { n: 60, v: 115, c: ["#fff", ME[r], "#ffe27a"], p: 95, g: n * 7 + r * 50, d: 1.3 });
      anneau(x, d, X, Y - 36, 64, ME[r]);
    }
  }
  const v = Math.max(1 - li(0, 0.35, s), li(P - 0.35, P, s));
  if (v > 0) {
    x.fillStyle = `rgba(7,12,38,${v})`;
    x.fillRect(0, 0, W, H);
  }
};

/* ---- La vitrine ---- */
const vitrine = (x, W, H, t) => {
  const sol = H - R(H * 0.44),
    cx = R(W / 2);
  const g = x.createLinearGradient(0, 0, 0, sol);
  g.addColorStop(0, "#03150f");
  g.addColorStop(0.6, "#0b4a39");
  g.addColorStop(1, "#0a3328");
  x.fillStyle = g;
  x.fillRect(0, 0, W, sol);
  for (let i = 0; i < W / 13 + 1; i++) {
    x.fillStyle = i % 2 ? "#ffffff07" : "#00000018";
    x.fillRect(i * 13, 0, 6, sol);
  }
  // Des colonnes de marbre et un rideau d'or au fond
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    const X = cx + R(i * Math.max(58, W * 0.16)),
      z = x.createLinearGradient(X - 9, 0, X + 9, 0);
    z.addColorStop(0, "#5f7f78");
    z.addColorStop(0.35, "#f1f6f2");
    z.addColorStop(1, "#46645d");
    x.fillStyle = z;
    x.fillRect(X - 8, 0, 16, sol);
    x.fillStyle = "#c98f12";
    x.fillRect(X - 11, sol - 8, 22, 8);
    x.fillStyle = "#ffe27a";
    x.fillRect(X - 11, sol - 8, 22, 1);
  }
  const p = x.createLinearGradient(0, sol, 0, H);
  p.addColorStop(0, "#134d3d");
  p.addColorStop(1, "#04120d");
  x.fillStyle = p;
  x.fillRect(0, sol, W, H - sol);
  x.strokeStyle = "#ffffff12";
  for (let i = -14; i < 15; i++) {
    x.beginPath();
    x.moveTo(cx + i * 18, sol);
    x.lineTo(cx + i * 60, H);
    x.stroke();
  }
  x.fillStyle = "#ffd23f";
  x.fillRect(0, sol, W, 1);
  rayons(x, cx, sol - H * 0.24, H * 0.85, t * 0.7, "#ffd23f", 0.34, 18);
  // Quatre projecteurs croisés, et leurs poussières
  for (let i = 0; i < 4; i++) {
    const X = cx + (i - 1.5) * W * 0.3,
      a = PI / 2 + (1.5 - i) * 0.2 + Math.sin(t * 0.7 + i * 1.6) * 0.16,
      L = H * 1.2;
    x.save();
    x.globalCompositeOperation = "lighter";
    const q = x.createLinearGradient(X, 0, X + Math.cos(a) * L, Math.sin(a) * L);
    q.addColorStop(0, i % 2 ? "#9ff0ff70" : "#ffe9a870");
    q.addColorStop(1, "#ffe9a800");
    x.fillStyle = q;
    x.beginPath();
    x.moveTo(X - 3, 0);
    x.lineTo(X + Math.cos(a + 0.13) * L, Math.sin(a + 0.13) * L);
    x.lineTo(X + Math.cos(a - 0.13) * L, Math.sin(a - 0.13) * L);
    x.lineTo(X + 3, 0);
    x.fill();
    x.restore();
  }
  // Le Gaulois sur son estrade : il respire, il salue quand une carte arrive devant
  const by = sol + R(H * 0.035),
    ra = R(Math.min(46, W * 0.24));
  x.fillStyle = "#6b4306";
  x.beginPath();
  x.ellipse(cx, by + 9, ra + 8, 11, 0, 0, 7);
  x.fill();
  x.fillStyle = "#e0ac22";
  x.beginPath();
  x.ellipse(cx, by + 5, ra + 8, 11, 0, 0, 7);
  x.fill();
  x.fillStyle = "#8a1428";
  x.beginPath();
  x.ellipse(cx, by + 3, ra + 3, 8.5, 0, 0, 7);
  x.fill();
  x.strokeStyle = "#ffe27a";
  x.lineWidth = 1;
  x.stroke();
  for (let i = 0; i < 16; i++) {
    const a = t * 0.8 + (i / 16) * 2 * PI,
      z = Math.sin(a);
    if (z > 0) {
      x.fillStyle = (i + ((t * 5) | 0)) % 3 ? "#ffe27a" : "#fff";
      x.fillRect(R(cx + Math.cos(a) * (ra + 7)), R(by + 5 + z * 10), 2, 2);
    }
  }
  lueur(x, cx, by - 34, 70, "#ffd23f", 0.5 + 0.15 * Math.sin(t * 3));
  for (let i = 0; i < 34; i++) {
    const u = (t * 0.09 + rn(i)) % 1;
    x.globalAlpha = Math.sin(u * PI) * 0.8;
    x.fillStyle = i % 4 ? "#ffe9a8" : "#9ff0ff";
    x.fillRect(R(rn(i + 4) * W + Math.sin(t + i) * 8), R(H - u * H), i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  }
  x.globalAlpha = 1;
};
// Le forgeron d'une page : le Gaulois du membre, le marteau en main, avec le vrai geste ; q : secondes depuis l'impact.
const forgeronDe = (t) => {
  const u = changerObjet(t, "arme", "marteau-forgeron");
  return { t: u, d: dessinsDuGaulois(u), c: cv(IMAGE_DU_GESTE.largeur, IMAGE_DU_GESTE.hauteur) };
};
const frapper = (x, F, gx, sol, q, t, k = 1) => {
  const im = instantDeLImpact("masse", "marteau-forgeron") / 1000,
    du = dureeDuGeste("masse", "marteau-forgeron") / 1000,
    s = q + im;
  const po =
    s > 0 && s < du
      ? poseDuGeste("masse", s * 1000, { arme: "marteau-forgeron" })
      : { ...POSE_DE_REPOS, buste: { x: 0, y: Math.sin(t * 2.6) > 0.2 ? 1 : 0 }, tete: { x: 0, y: 0 } };
  const ig = imageDeLaPose(F.d, po);
  verser(F.c, ig.cases, ig.largeur, ig.hauteur);
  ombre(x, gx + 24 * k, sol, 17 * k, 0.6);
  x.drawImage(F.c, R(gx + (-MARGES.gauche + po.elan * 6) * k), R(sol + (-64 - MARGES.haut + po.saut) * k), F.c.width * k, F.c.height * k);
};

export const JEUX = {
  duel,
  boosters,
  marche,
  pass,
  forge,
  loterie,
  vitrine,
  G2: {
    forgeronDe,
    frapper,
    vetement: obj,
    borne,
    fond,
    medaille: med,
    billet: bil,
    ticket: tor,
    socle: scl,
    passant,
    spr,
    lueur,
    rayons,
    gerbe,
    anneau,
    ombre,
    marcher,
    rn,
    bo,
    li,
    mi,
    cv,
    habit,
    dessin,
    tenue,
    piece,
    paquet,
    COUL,
  },
};
