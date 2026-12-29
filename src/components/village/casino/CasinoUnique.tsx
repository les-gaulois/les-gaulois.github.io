import { useEffect, useRef, useState } from "preact/hooks";
import { familierQuiCourt } from "../../../lib/jeu/casino-course";
import { peindreDe, type Matrice } from "../../../lib/jeu/casino-des";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { logoDuCasino } from "../../../lib/jeu/logos-du-casino";
import type { EtatDuCasino, JeuDuCasino } from "../../../lib/village/contrat-casino";
import { jeuDuHall } from "../../../lib/village/ecran-casino";
import { arrete, chargerLesScenes, type Pinceau, type StationDuCasino } from "../../jeu/HallVivant";
import { Etiquette, Px } from "../../jeu/Pixels";
import { useCollerEnHaut } from "./SalleDePoker";
import { Bilan, JeuJuste, Parties, ReglesDuCasino, type AccesALaGrandeTable } from "./Hall";

/**
 * Validé le 29 décembre 2026 : un seul casino, comme sur le nouveau site. La salle entière est d'un tenant ; la molette de la
 * page fait avancer la caméra d'un jeu à l'autre, sans carte ni flèche. Les tours joués au mur sont un décor : rien n'y est misé.
 */
const FERRURE = ["#8a5a0a", "#ffd84a", "#c98f12"] as const;

/** La course des familiers : six couloirs, une ligne d'arrivée, le gagnant salue. */
const COUREURS = ["agneau-laineux", "poule-rousse", "lapin-de-garenne", "cochon-rose", "oie-blanche", "ane-gris"];
const course: StationDuCasino = (x, X, t, a) => {
  const [V, sol, H] = [a.V(), a.sol(), a.H()];
  const P = 9;
  const s = t % P;
  const n = Math.floor(t / P);
  const g = X + V * 0.12;
  const d = X + V * 0.9;
  const voies = 5;
  const haut = sol - H * 0.36;
  const pas = (H * 0.4) / voies;
  a.lum(x, X + V / 2, haut, V * 0.4, "#ffcf6a", 0.3);
  x.fillStyle = "#4a2c04";
  x.fillRect(g - 12, haut - 16, d - g + 24, pas * voies + 28);
  x.fillStyle = FERRURE[1];
  x.fillRect(g - 12, haut - 16, d - g + 24, 3);
  x.fillRect(g - 12, haut + pas * voies + 9, d - g + 24, 3);
  // Le fanion au-dessus de la piste
  for (let i = 0; i < 22; i++) {
    const fx = g + ((d - g) * i) / 21;
    x.fillStyle = ["#e0263a", "#ffffff", "#2f6bff"][i % 3]!;
    x.beginPath();
    x.moveTo(fx - 7, haut - 13);
    x.lineTo(fx + 7, haut - 13);
    x.lineTo(fx + Math.sin(t * 3 + i) * 2, haut + 1);
    x.fill();
  }
  const temps = Array.from({ length: voies }, (_, v) => 5 + a.rn(n * 11 + v) * 1.7);
  const premier = temps.indexOf(Math.min(...temps));
  for (let v = 0; v < voies; v++) {
    const y = haut + v * pas;
    x.fillStyle = v % 2 ? "#2c8f3e" : "#37a34a";
    x.fillRect(g, y, d - g, pas);
    x.fillStyle = "#ffffff3a";
    x.fillRect(g, y, d - g, 1);
  }
  for (let j = 0; j < voies * 4; j++)
    for (const k of [0, 1]) {
      x.fillStyle = (j + k) % 2 ? "#ffffff" : "#11131f";
      x.fillRect(d - 46 + k * 6, haut + (j * pas) / 4, 6, pas / 4);
    }
  for (let v = 0; v < voies; v++) {
    const y = haut + (v + 1) * pas - 3;
    const u = Math.max(0, s - 0.8) / temps[v]!;
    const allure = Math.min(1.12, u + Math.sin(u * 9 + v * 2 + n) * 0.025 * (1 - Math.min(1, u)));
    const cx = a.mi(g + 24, d - 46, allure);
    const f = familierQuiCourt(COUREURS[(v + n) % COUREURS.length]!) ?? familierQuiCourt("agneau-laineux");
    if (!f) continue;
    const court = u > 0 && u < 1.1;
    const joie = v === premier && u >= 1;
    a.omb(x, Math.min(cx, d - 18), y, 14, 0.35);
    a.pose(x, a.TL(f.toile), Math.min(cx, d - 18), y - (court ? Math.abs(Math.sin(t * 13 + v)) * 6 : joie ? Math.abs(Math.sin(t * 7)) * 10 : 0), 1.6, { r: court ? Math.sin(t * 13 + v) * 0.08 : 0 });
    if (court)
      for (let i = 0; i < 4; i++) {
        x.fillStyle = `rgba(240,225,190,${0.5 - i * 0.11})`;
        x.fillRect(Math.round(cx - 22 - i * 9 - ((t * 60) % 9)), Math.round(y - 2 - (i % 2) * 3), 4, 2);
      }
    if (joie) a.lum(x, d - 18, y - 14, 60, "#ffd23f", 0.8);
  }
  a.omb(x, X + V * 0.06, sol + 26, 34);
  a.pose(x, a.gau("course", s < 0.8 ? "Lance" : s > Math.min(...temps) + 0.8 ? "Joie" : ""), X + V * 0.065, sol + 26 - (Math.sin(t * 3) > 0.3 ? 2 : 0), 2);
};

/** La palissade : les billes rebondissent de pieu en pieu jusqu'aux coupes. */
const palissade: StationDuCasino = (x, X, t, a) => {
  const [V, sol, H] = [a.V(), a.sol(), a.H()];
  const cx = X + V * 0.5;
  const rangs = 8;
  const dx = Math.min(V * 0.07, H * 0.075);
  const haut = H * 0.2;
  const dy = (sol - 26 - haut) / (rangs + 1.4);
  const w = dx * (rangs + 2.2);
  x.fillStyle = "#1b0a04";
  x.fillRect(cx - w / 2 - 10, haut - 34, w + 20, sol + 12 - haut + 34);
  const bois = x.createLinearGradient(0, haut - 30, 0, sol);
  bois.addColorStop(0, "#4b2a83");
  bois.addColorStop(1, "#1c0f45");
  x.fillStyle = bois;
  x.fillRect(cx - w / 2 - 4, haut - 28, w + 8, sol + 4 - haut + 28);
  for (const [i, c] of FERRURE.entries()) {
    x.strokeStyle = c;
    x.lineWidth = 2;
    x.strokeRect(cx - w / 2 - 9 + i * 2, haut - 33 + i * 2, w + 18 - i * 4, sol + 10 - haut + 34 - i * 4);
  }
  a.lum(x, cx, haut + 40, w * 0.7, "#8f6bff", 0.45);
  const P = 5.2;
  const billes = [0, 1, 2].map((k) => {
    const q = t + (k * P) / 3;
    const n = Math.floor(q / P) * 3 + k;
    const s = (q % P) / 0.42;
    let col = 0;
    const r = Math.floor(s);
    for (let i = 0; i < Math.min(r, rangs); i++) col += a.rn(n * 9 + i) > 0.5 ? 1 : 0;
    const vers = r < rangs && a.rn(n * 9 + r) > 0.5 ? 1 : 0;
    return { r, u: s - r, col, vers };
  });
  for (let r = 0; r < rangs; r++)
    for (let j = 0; j <= r; j++) {
      const px = cx + (j - r / 2) * dx;
      const py = haut + (r + 0.6) * dy;
      const touche = billes.some((b) => b.r === r && b.u < 0.4 && Math.abs(cx + (b.col - r / 2) * dx - px) < 2);
      if (touche) a.lum(x, px, py, 22, "#ffe27a", 1);
      x.fillStyle = touche ? "#ffffff" : "#ffe27a";
      x.beginPath();
      x.arc(px, py, touche ? 5 : 3.6, 0, 7);
      x.fill();
      x.fillStyle = "#8a5a0a";
      x.fillRect(px - 2, py + 2, 4, 2);
    }
  const COULEURS = ["#ffd23f", "#e0263a", "#a24bff", "#2f6bff", "#5a6280", "#2f6bff", "#a24bff", "#e0263a", "#ffd23f"];
  for (let k = 0; k <= rangs; k++) {
    const px = cx + (k - rangs / 2) * dx;
    const b = billes.find((q) => q.r >= rangs && q.col === k);
    const y = sol - 22 + (b ? 4 : 0);
    if (b) a.lum(x, px, y, 46, COULEURS[k]!, 1.1 - Math.min(1, (b.r - rangs + b.u) / 4));
    x.fillStyle = "#0a0518";
    x.fillRect(px - dx * 0.44, y - 1, dx * 0.88, 20);
    x.fillStyle = COULEURS[k]!;
    x.fillRect(px - dx * 0.4, y + 2, dx * 0.8, 15);
    x.fillStyle = "#ffffff66";
    x.fillRect(px - dx * 0.4, y + 2, dx * 0.8, 3);
  }
  for (const b of billes) {
    if (b.r >= rangs) continue;
    const de = cx + (b.col - b.r / 2) * dx;
    const vers = de + (b.vers - 0.5) * dx;
    const bx = a.mi(de, vers, b.u);
    const by = haut + (b.r + 0.6 + b.u) * dy - 9 - Math.sin(b.u * Math.PI) * dy * 0.3;
    a.lum(x, bx, by, 26, "#ff9a3c", 0.9);
    x.fillStyle = "#ff8a2c";
    x.beginPath();
    x.arc(bx, by, 6, 0, 7);
    x.fill();
    x.fillStyle = "#fff1a8";
    x.fillRect(bx - 3, by - 4, 3, 3);
  }
  const joie = billes.some((b) => b.r >= rangs && b.r < rangs + 3);
  for (const [i, f] of [-1, 1].entries()) {
    const px = cx + f * (w / 2 + 52);
    if (px < X + 26 || px > X + V - 26) continue;
    a.omb(x, px, sol + 28, 34);
    a.pose(x, i ? a.perso(141, joie) : a.gau("palissade", joie ? "Joie" : ""), px, sol + 28 - (joie ? Math.abs(Math.sin(t * 7 + i)) * 12 : Math.sin(t * 2 + i) > 0.3 ? 2 : 0), 2, { m: f > 0 });
  }
};

const tourne = (u: number, v: number, w: number): Matrice => {
  const [a, b, c, d, e, f] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v), Math.cos(w), Math.sin(w)];
  return [c * e, -c * f, d, a * f + b * d * e, a * e - b * d * f, -b * c, b * f - a * d * e, b * e + a * d * f, a * c];
};
/** Les dés : deux vrais dés d'ivoire roulent sur la table. */
const des: StationDuCasino = (x, X, t, a) => {
  const [V, sol, H] = [a.V(), a.sol(), a.H()];
  const P = 5.4;
  const s = t % P;
  const n = Math.floor(t / P);
  const cx = X + V / 2;
  const w = Math.min(V * 0.92, 460);
  const y = sol - H * 0.16;
  const h = H * 0.24;
  const fini = s > 2.6 && s < 4.8;
  a.lum(x, cx, y - 40, 200, "#ffcf6a", 0.3);
  a.pose(x, a.gau("des", s < 0.6 ? "Lance" : fini ? "Joie" : ""), cx, y + 8 - (fini ? Math.abs(Math.sin(s * 7)) * 7 : Math.sin(t * 2.4) > 0.2 ? 2 : 0), 2.6);
  a.table(x, cx, y, w, h, "#b01c34", "#5c0a1c");
  a.pose(x, a.jets(280), cx - w / 2 + 62, y + h * 0.6, 1.6);
  a.pose(x, a.jets(560), cx + w / 2 - 62, y + h * 0.6, 1.6);
  for (const k of [0, 1]) {
    const u = a.li(0.3 + k * 0.1, 2.3 + k * 0.2, s);
    const quart = (i: number): number => (Math.floor(a.rn(n * 7 + k * 3 + i) * 4) * Math.PI) / 2;
    const reste = (1 - u) * 14;
    const M = tourne(quart(1) + reste, quart(2) + reste * 0.7, quart(3) + reste * 0.4);
    const de = a.TL(peindreDe(34, M));
    const bond = Math.abs(Math.sin(u * Math.PI * 4)) * (1 - u) * 90;
    const dx = a.mi(cx - w * 0.36, cx - 26 + k * 58, u);
    const dy = y + h * (0.4 + k * 0.14);
    a.omb(x, dx, dy + 18, 20 - bond * 0.1, 0.45);
    if (fini) a.lum(x, dx, dy, 60, "#ffd23f", 0.6);
    a.pose(x, de, dx, dy - bond, 1.3, { ay: 0.5 });
  }
  for (const [i, f] of [-1, 1].entries()) {
    const px = cx + f * (w / 2 + 30);
    if (px < X + 30 || px > X + V - 30) continue;
    a.omb(x, px, sol + 30, 34);
    a.pose(x, a.perso(121 + i, fini), px, sol + 30 - (fini ? Math.abs(Math.sin(s * 6 + i)) * 14 : 0), 2, { m: f > 0 });
  }
};

/** Le poker du barde : cinq cartes, on en change deux, et le carré sort. */
const MAIN = [[0, 9], [1, 9], [3, 4], [2, 9], [2, 2]];
const NEUVES = [null, null, [3, 9], null, [1, 12]];
const poker: StationDuCasino = (x, X, t, a) => {
  const [V, sol, H] = [a.V(), a.sol(), a.H()];
  const s = t % 8;
  const cx = X + V / 2;
  const w = Math.min(V * 0.92, 470);
  const y = sol - H * 0.2;
  const h = H * 0.27;
  const gagne = s > 5.3 && s < 7.4;
  a.lum(x, cx, y - 40, 200, "#ffcf6a", 0.3);
  a.pose(x, a.gau("barde", gagne ? "Joie" : s % 2 < 1 ? "" : "Clin"), cx, y + 8 - (Math.sin(t * 2.4) > 0.2 ? 2 : 0), 2.6);
  a.table(x, cx, y, w, h, "#2a57c8", "#10256e");
  MAIN.forEach((c, i) => {
    const neuve = NEUVES[i];
    const u = a.li(0.3 + i * 0.22, 0.8 + i * 0.22, s);
    if (u <= 0) return;
    const part = neuve ? a.li(2.8, 3.2, s) : 0;
    const vient = neuve ? a.li(3.3 + i * 0.1, 3.8 + i * 0.1, s) : 1;
    const tx = cx + (i - 2) * 58;
    const ty = y + h * 0.5 - (gagne && c[1] === 9 ? Math.abs(Math.sin((s - 5.3) * 6 + i)) * 10 : 0);
    const sort = a.li(7.4, 7.9, s) * w;
    if (part < 1) a.retourner(x, c, a.mi(cx, tx, u) - sort, a.mi(y, ty, u) + part * 90, a.li(1.6 + i * 0.12, 2 + i * 0.12, s), 1.2, (i - 2) * 0.05);
    if (neuve && vient > 0) a.retourner(x, neuve, a.mi(cx, tx, vient) - sort, a.mi(y, ty, vient), a.li(4 + i * 0.1, 4.5 + i * 0.1, s), 1.2, (i - 2) * 0.05);
  });
  if (gagne) a.lum(x, cx, y + h * 0.5, 190, "#ffd23f", 0.4);
  a.pose(x, a.jets(gagne ? 890 : 180), cx - w / 2 + 44, y + h * 0.66, 1.5);
};

type Lieu = JeuDuCasino | "direct";
/** L'ordre de la salle : les quatre stations de `casino-vue.js`, puis celles d'ici. */
const SALLE: readonly Lieu[] = ["roue", "machine", "vingt-et-un", "direct", "course", "palissade", "des", "poker"];
const nomDe = (l: Lieu): string => (l === "direct" ? "La grande table" : jeuDuHall(l).nom);
/** Le nom court, sous le logo de la barre des jeux. */
const COURT: Readonly<Record<Lieu, string>> = { roue: "Roue", machine: "Machine", "vingt-et-un": "Vingt-et-un", direct: "Grande table", course: "Course", palissade: "Palissade", des: "Dés", poker: "Poker" };

export function CasinoUnique({ etat, ouvrir, direct, revenir }: { etat: EtatDuCasino; ouvrir: (id: JeuDuCasino) => void; direct: AccesALaGrandeTable; revenir: JeuDuCasino | null }) {
  const piste = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const racine = useRef<HTMLDivElement>(null);
  useCollerEnHaut(racine);
  const [ici, setIci] = useState(0);
  const aller = (i: number, doux = true): void => {
    const p = piste.current;
    const c = toile.current;
    if (!p || !c) return;
    const haut = p.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(c.parentElement!).top);
    scrollTo({ top: haut + ((p.offsetHeight - c.clientHeight) * i) / (SALLE.length - 1), behavior: doux && !arrete() ? "smooth" : "auto" });
  };
  useEffect(() => {
    const c = toile.current;
    const p = piste.current;
    if (!c || !p) return;
    const x: Pinceau = c.getContext("2d")!;
    let image = 0;
    let vivant = true;
    let avant = 0;
    let t = 0;
    let cam = -1;
    if (revenir) aller(SALLE.indexOf(revenir), false);
    void chargerLesScenes().then(({ casino }) => {
      if (!vivant) return;
      casino.plus([course, palissade, des, poker]);
      const boucle = (ms: number): void => {
        image = requestAnimationFrame(boucle);
        if (ms - avant < 24) return;
        const d = Math.min(0.1, (ms - avant) / 1000);
        avant = ms;
        const large = c.clientWidth;
        const haut = c.clientHeight;
        const cadre = c.getBoundingClientRect();
        if (!large || !haut || cadre.bottom < 0 || cadre.top > innerHeight) return;
        const e = Math.max(1, Math.round((haut / 330) * 2) / 2);
        const vu = Math.ceil(large / e);
        const v = Math.floor(Math.min(large, Math.max(large * 0.62, 900)) / e);
        const h = Math.ceil(haut / e);
        if (c.width !== vu || c.height !== h) {
          c.width = vu;
          c.height = h;
        }
        x.imageSmoothingEnabled = false;
        const part = Math.max(0, Math.min(1, (cadre.top - p.getBoundingClientRect().top) / Math.max(1, p.offsetHeight - haut)));
        const n = part * (SALLE.length - 1);
        // La salle suit la molette sans à-coup ; en pause, elle va droit au but.
        cam = cam < 0 || arrete() ? n : cam + (n - cam) * (1 - Math.exp(-d * 9));
        if (Math.abs(cam - n) < 0.0005) cam = n;
        if (!arrete()) t += d;
        casino.taille(v * SALLE.length, h, v, vu);
        const px = Math.max(0, Math.min(v * SALLE.length - vu, cam * v - (vu - v) / 2));
        x.setTransform(1, 0, 0, 1, -Math.round(px), 0);
        casino.dessiner(x, px, t + 1);
        x.setTransform(1, 0, 0, 1, 0, 0);
        setIci(Math.round(n));
      };
      image = requestAnimationFrame(boucle);
    });
    return () => {
      vivant = false;
      cancelAnimationFrame(image);
    };
  }, []);
  const lieu = SALLE[ici]!;
  const entrerDans = (l: Lieu): void => (l === "direct" ? direct.ouvrir() : ouvrir(l));
  const entrer = (): void => entrerDans(lieu);
  return (
    <div class="cu" ref={racine} data-testid="casino-unique">
      <div class="cu-piste" ref={piste} style={`--n:${SALLE.length}`}>
        <section class="cu-salle" aria-label="La salle du casino">
          <canvas ref={toile} class="rp-toile cu-toile" aria-hidden="true" onClick={entrer} />
          <div class="cu-nom">
            <Px t="Casino" couleur="creme" relief="cerne" muet />
          </div>
          <div class="cu-lieu" key={lieu} aria-live="polite" data-jeu={lieu}>
            <Px t={nomDe(lieu)} couleur="creme" relief="cerne" classe="cu-titre" plie />
            <Etiquette t={lieu === "direct" ? "En direct" : jeuDuHall(lieu).rend} ton={lieu === "direct" ? "rouge" : "or"} />
            <button type="button" class="jeu-btn jeu-n9 cu-jouer" onClick={entrer} data-testid="casino-jouer">
              <Px t={lieu === "direct" ? "S'asseoir" : "Jouer"} couleur="encre" dit={`Jouer : ${nomDe(lieu)}`} />
            </button>
          </div>
          <nav class="cu-lieux" aria-label="Les jeux de la salle">
            {SALLE.map((l, i) => (
              <button key={l} type="button" aria-current={i === ici ? "true" : undefined} aria-label={`Jouer : ${nomDe(l)}${l === "direct" ? ", en direct" : ""}`} onClick={() => entrerDans(l)} data-testid={`casino-aller-${l}`}>
                <i class="cu-logo" aria-hidden="true" style={`--i:${urlDeLaPlanche(`casino-logo|${l}`, () => logoDuCasino(l))}`} />
                <span>{COURT[l]}</span>
                {l === "direct" && <b>En direct</b>}
              </button>
            ))}
          </nav>
        </section>
      </div>
      <div class="cu-bas">
        <section class="cu-bloc" aria-labelledby="cu-parties">
          <h4 id="cu-parties">
            <Px t="Vos dernières parties" couleur="creme" relief="cerne" />
          </h4>
          <Parties etat={etat} />
        </section>
        <section class="cu-bloc" aria-label="Votre casino">
          <Bilan etat={etat} />
          <JeuJuste />
          <ReglesDuCasino etat={etat} />
        </section>
      </div>
    </div>
  );
}
