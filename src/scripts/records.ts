/**
 * La page Records : le choix du podium, et les quatre scènes de « Tout le clan » (maquette validée par le pilote le 29 décembre
 * 2026). Autant de boucliers, de marches, de Gaulois et d'équipes que le record : les chiffres viennent de la page. Dessinées
 * seulement à l'écran, figées sur leur fin par la pause de l'en-tête et par « réduire les animations ».
 */
import { baseDeLaPyramide, COLONNE, NOMBRE_DE_GAULOIS, pyramide, rangeesDesEquipes } from "../lib/scenes-des-records";

const racine = document.documentElement;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const fige = (): boolean => racine.classList.contains("fx-off") || calme.matches;

for (const choix of document.querySelectorAll<HTMLElement>("[data-choix-podium]")) {
  const boutons = [...choix.querySelectorAll("button")];
  for (const b of boutons)
    b.addEventListener("click", () => {
      for (const autre of boutons) {
        autre.setAttribute("aria-pressed", String(autre === b));
        document.getElementById(autre.dataset["podium"]!)!.hidden = autre !== b;
      }
    });
}

type Crayon = CanvasRenderingContext2D;
interface Pose {
  vers?: number;
  pas?: number;
}
const FILM = '"GAL Pixels", sans-serif';
const COULEURS = ["#e8415a", "#3f7ff0", "#ffcb3a", "#f4f7ff"] as const;

function scenes(planche: HTMLImageElement): void {
  const gaulois = (x: Crayon, i: number, X: number, Y: number, { vers = 1, pas }: Pose = {}): void => {
    const sx = (i % NOMBRE_DE_GAULOIS) * COLONNE;
    x.save();
    x.translate(Math.round(X), Math.round(Y));
    x.scale(vers, 1);
    if (pas === undefined) x.drawImage(planche, sx, 0, 96, 100, -48, -100, 96, 100);
    else {
      const a = pas % 2 < 1;
      x.drawImage(planche, sx, 0, 96, 86, -48, -100 - (a ? 1 : 0), 96, 86);
      x.drawImage(planche, sx, 86, 48, 14, -48, -14 - (a ? 3 : 0), 48, 14);
      x.drawImage(planche, sx + 48, 86, 48, 14, 0, -14 - (a ? 0 : 3), 48, 14);
    }
    x.restore();
  };
  const ombre = (x: Crayon, X: number, Y: number, l: number): void => {
    x.fillStyle = "#0a123055";
    x.fillRect(Math.round(X - l / 2), Y - 2, l, 3);
    x.fillRect(Math.round(X - l / 2 + 3), Y - 3, l - 6, 5);
  };
  const cases = (x: Crayon, couleur: string, ...r: [number, number, number, number][]): void => {
    x.fillStyle = couleur;
    for (const [a, b, l, h] of r) x.fillRect(a, b, l, h);
  };
  const ecu = (x: Crayon, X: number, Y: number, c: string): void => {
    cases(x, "#0a1230", [X + 2, Y, 8, 12], [X, Y + 2, 12, 8], [X + 1, Y + 1, 10, 10]);
    cases(x, c, [X + 3, Y + 1, 6, 10], [X + 1, Y + 3, 10, 6], [X + 2, Y + 2, 8, 8]);
    cases(x, "#ffffff66", [X + 3, Y + 2, 4, 1], [X + 2, Y + 3, 1, 3]);
    cases(x, "#0a123044", [X + 3, Y + 9, 6, 1], [X + 9, Y + 4, 1, 5]);
    cases(x, "#d9a441", [X + 4, Y + 4, 4, 4]);
    cases(x, "#fff1b8", [X + 5, Y + 4, 2, 2]);
  };
  const fanion = (x: Crayon, X: number, Y: number, t: number, h = 58): void => {
    cases(x, "#0a1230", [X - 1, Y - h - 1, 4, h + 1]);
    cases(x, "#d9a441", [X, Y - h, 2, h]);
    for (let i = 0; i < 30; i++) {
      const d = Math.round((Math.sin(t * 3 - i * 0.28) * i) / 12);
      const q = i > 22 ? i - 22 : 0;
      cases(x, "#0a1230", [X + 2 + i, Y - h + d + q - 1, 1, 22 - 2 * q]);
      cases(x, Math.sin(t * 3 - i * 0.28) > 0.2 ? "#ff5b72" : "#e8415a", [X + 2 + i, Y - h + d + q, 1, 20 - 2 * q]);
    }
    x.fillStyle = "#f4f7ff";
    x.font = `8px ${FILM}`;
    x.fillText("GAL", X + 6, Y - h + 13);
  };

  type Dessin = (x: Crayon, W: number, H: number, t: number) => void;
  /** 1. Une pyramide : un bouclier par victoire. */
  const boucliers = (n: number): Dessin => {
    const places = pyramide(n);
    const base = baseDeLaPyramide(n);
    const large = base * 13;
    const pas = 3.9 / n;
    return (x, W, H, t) => {
      const u = t % 14;
      const X0 = Math.round(Math.min(W - large - 26, W * (W < 420 ? 0.61 : 0.66) - large / 2));
      const Y0 = H - 20;
      ombre(x, X0 + large / 2, H - 7, large + 14);
      places.forEach(([r, k], i) => {
        const d = u - i * pas;
        if (d < 0) return;
        const c = Math.min(1, d / 0.3);
        ecu(x, X0 + k * 13 + Math.round(r * 6.5), Math.round(Y0 - r * 9 - (1 - c * c) * 150), COULEURS[(r + k * 3) % 4]!);
      });
      const fini = u - 4.2;
      const [r, k] = places.at(-1)!;
      if (fini > 0) {
        const c = Math.min(1, fini / 0.4);
        const b = fini > 0.5 && fini < 4 ? Math.max(0, Math.sin((fini - 0.5) * 5)) * 7 : 0;
        gaulois(x, 0, X0 + k * 13 + r * 6.5 + 6, Y0 - r * 9 + 1 - (1 - c * c) * 120 - b);
      }
      for (const [i, X] of [[1, X0 - 24], [2, X0 + large + 16]] as const) {
        ombre(x, X, H - 7, 30);
        gaulois(x, i, X, H - 7 - (fini > 0 ? Math.max(0, Math.sin(u * 5 + i)) * 5 : 0), { vers: i === 1 ? 1 : -1 });
      }
    };
  };
  /** 2. Un escalier : une marche par victoire. */
  const marches = (n: number): Dessin => (x, W, H, t) => {
    const u = t % 13;
    const l = Math.floor((W - 26) / n);
    const h = 90 / n;
    const X = (i: number) => 13 + i * l;
    const k = Math.min(n - 1, Math.max(-1, ((u - 0.6) * 2.4 * n) / 15));
    const e = Math.floor(k);
    const f = k - e;
    for (let i = n - 1; i >= 0; i--) {
      const Y = Math.round(H - 14 - i * h);
      const on = i <= e;
      cases(x, "#0a1230", [X(i) - 1, Y - 13, l + 2, H - Y + 13]);
      cases(x, on ? "#e0a526" : "#6d7cae", [X(i), Y - 12, l, H - Y + 12]);
      cases(x, on ? "#ffe07c" : "#a9b6dc", [X(i), Y - 12, l, 3]);
      const joint = on ? "#b97a14" : "#56649a";
      for (let y = Y - 1, q = 0; y < H; y += 9, q++) cases(x, joint, [X(i), y, l, 1], [X(i) + (q % 2 ? l >> 2 : (l * 3) >> 2), y, 1, 9]);
      if (l >= 13) {
        x.fillStyle = on ? "#0a1230" : "#f4f7ff";
        x.font = `9px ${FILM}`;
        x.textAlign = "center";
        x.fillText(String(i + 1), X(i) + l / 2, Y - 1);
        x.textAlign = "left";
      }
    }
    const sol = (i: number) => (i < 0 ? H - 4 : H - 26 - i * h);
    const de = Math.max(-1, e);
    const xx = de < 0 ? -8 + (k + 1) * 24 : X(de) + l / 2 + f * l;
    const yy = sol(de) + (sol(Math.min(n - 1, de + 1)) - sol(de)) * f - Math.sin(f * Math.PI) * 9;
    const fin = e >= n - 1;
    if (fin) fanion(x, W - 34, Math.round(sol(n - 1)) + 2, t);
    gaulois(x, 3, Math.min(xx, X(n - 1) + l / 2 - (fin ? 14 : 0)), yy - (fin ? Math.max(0, Math.sin(u * 6)) * 7 : 0), fin ? {} : { pas: u * 7 });
  };
  /** 3. La fête : un Gaulois par Gaulois de la partie. */
  const fete = (n: number): Dessin => (x, W, H, t) => {
    const rangs = Math.ceil(n / 7);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / 7);
      const dans = Math.min(7, n - r * 7);
      const e = Math.min(50, (W - 50) / 7);
      const k = i - r * 7;
      const X = W / 2 + (k - (dans - 1) / 2) * e + (r % 2 ? e / 4 : -e / 4);
      const Y = H - 8 - (rangs - 1 - r) * Math.min(30, 60 / rangs);
      const a = Math.max(0, Math.sin(t * 2.4 - k * 0.55 - r * 0.4));
      const saute = a > 0.35;
      ombre(x, X, Y, 30);
      gaulois(x, i, X, Y - (saute ? (a - 0.35) * 17 : 0), { vers: k > dans / 2 ? -1 : 1 });
    }
  };
  /** 4. Toutes les équipes de la partie : les autres tombent, la nôtre reste. */
  const equipes = (n: number, taille: number): Dessin => {
    let graine = 7;
    const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    const ECHELLES = [0.34, 0.4, 0.47, 0.55];
    const SOLS = [0, 14, 30, 49];
    const liste = rangeesDesEquipes(n - 1).flatMap((dans, r) => Array.from({ length: dans }, (_, i) => ({ r, i, dans, ordre: hasard(), teinte: Math.floor(hasard() * 360) })));
    [...liste].sort((a, b) => a.ordre - b.ordre).forEach((e, i) => (e.ordre = i / Math.max(1, liste.length - 1)));
    // Au plus quatre joueurs dessinés par équipe : au-delà, ils se cacheraient.
    const membres = Math.max(1, Math.min(4, taille));
    const petits = liste.map(({ r, teinte }, k) =>
      Array.from({ length: membres }, (_, q) => {
        const z = ECHELLES[r]!;
        const c = document.createElement("canvas");
        const x = c.getContext("2d", { willReadFrequently: true })!;
        const w = (c.width = Math.round(60 * z));
        const h = (c.height = Math.round(76 * z));
        x.imageSmoothingQuality = "high";
        x.drawImage(planche, ((k * 5 + q * 3 + r) % NOMBRE_DE_GAULOIS) * COLONNE + 18, 24, 60, 76, 0, 0, w, h);
        x.globalCompositeOperation = "source-atop";
        x.fillStyle = `hsl(${teinte} 70% 50% / .8)`;
        x.fillRect(0, Math.round(h * 0.6), w, Math.round(h * 0.24));
        const d = x.getImageData(0, 0, w, h);
        for (let a = 3; a < d.data.length; a += 4) d.data[a] = d.data[a]! > 110 ? 255 : 0;
        x.putImageData(d, 0, 0);
        return c;
      }),
    );
    const ecart = (q: number) => 2 * q - (membres - 1);
    return (x, W, H, t) => {
      const u = t % 15;
      const c = u < 2 ? -1 : (u - 2) / 8;
      liste.forEach(({ r, i, dans, ordre }, j) => {
        const z = ECHELLES[r]!;
        const Y = H - 78 + SOLS[r]!;
        const X = ((i + 0.5) * W) / dans;
        const d = (c - ordre) * 8;
        if (d < 0) {
          const m = Math.sin(t * 5 + j) > 0.5 ? 1 : 0;
          petits[j]!.forEach((p, q) => x.drawImage(p, Math.round(X + ecart(q) * z * 11 - p.width / 2), Math.round(Y - p.height - (q % 2 ? m : 0))));
        } else if (d < 0.7) {
          const e = 3 + d * 8;
          cases(x, `rgba(235,240,255,${1 - d / 0.7})`, [Math.round(X - e - 3), Math.round(Y - 10), 6, 5], [Math.round(X + e * 0.6 - 3), Math.round(Y - 15), 6, 5], [Math.round(X - 3), Math.round(Y - 7 - d * 9), 6, 5]);
        }
      });
      const fini = c >= 1;
      for (let q = 0; q < membres; q++) {
        const s = ecart(q);
        const X = W / 2 + s * 24;
        ombre(x, X, H - 7, 34);
        gaulois(x, 5 + q * 4, X, H - 7 - (fini ? Math.max(0, Math.sin(t * 6 + s)) * 8 : 0), { vers: s > 0 ? -1 : 1 });
      }
      fanion(x, Math.round(W / 2) - 1, H - 8, t, 86);
    };
  };

  /** L'image fixe de chaque scène : le record entier est à l'écran. */
  const FIN = { bestDay: 6.5, streak: 9, biggestGroup: 2, mostTeams: 1.2 } as const;
  const actives = [...document.querySelectorAll<HTMLCanvasElement>("canvas[data-record]")].flatMap((toile) => {
    const x = toile.getContext("2d");
    const n = Number(toile.dataset["nombre"]);
    const sorte = toile.dataset["record"] as keyof typeof FIN;
    if (!x || !(n > 0) || !(sorte in FIN)) return [];
    const dessin = sorte === "bestDay" ? boucliers(n) : sorte === "streak" ? marches(n) : sorte === "biggestGroup" ? fete(n) : equipes(n, Number(toile.dataset["taille"]) || 1);
    return [{ toile, x, dessin, fin: FIN[sorte], vu: false, t: 0 }];
  });
  const tailler = (s: (typeof actives)[number]): void => {
    const q = Math.max(1, Math.round(s.toile.clientWidth / 350));
    s.toile.width = Math.ceil(s.toile.clientWidth / q);
    s.toile.height = Math.ceil(s.toile.clientHeight / q);
    dessiner(s);
  };
  const dessiner = (s: (typeof actives)[number]): void => {
    s.x.clearRect(0, 0, s.toile.width, s.toile.height);
    s.x.imageSmoothingEnabled = false;
    s.dessin(s.x, s.toile.width, s.toile.height, fige() ? s.fin : s.t);
  };
  const taille = new ResizeObserver((l) => l.forEach((e) => tailler(actives.find((s) => s.toile === e.target)!)));
  const vue = new IntersectionObserver((l) => l.forEach((e) => (actives.find((s) => s.toile === e.target)!.vu = e.isIntersecting)), { threshold: 0.2 });
  for (const s of actives) {
    taille.observe(s.toile);
    vue.observe(s.toile);
  }
  let avant = performance.now();
  let arrete = false;
  const boucle = (t: number): void => {
    const d = Math.min(0.1, Math.max(0, (t - avant) / 1000));
    if (d >= 0.03 || t < avant) {
      avant = t;
      const f = fige();
      if (!f || !arrete)
        for (const s of actives) {
          if (!s.vu && !f) continue;
          s.t += d;
          dessiner(s);
        }
      arrete = f;
    }
    requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);
}

const planche = document.querySelector<HTMLImageElement>("[data-planche]");
if (planche) void Promise.all([planche.decode(), document.fonts.load(`9px ${FILM}`)]).then(() => scenes(planche)).catch((e: unknown) => console.error(e));
