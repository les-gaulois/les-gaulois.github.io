/* « La main de Gaulois », version 2 des règles (29 novembre 2026, maquette des combos validée par le pilote) : les effets rigolos de la révélation, selon la carte. Rien ne change une valeur : ce ne sont
   que des décors par-dessus la planche, coupés par « réduire les animations » et par la pause de l'en-tête. Aucun éclair :
   des morceaux qui volent, des mots qui sautent, une secousse, un bug d'écran qui tremble. */
import { sansMouvement } from "../casino/commun";
import * as r3 from "./fx3d";
import { FAMILLES, type CarteDeLaMain } from "../../../../supabase/functions/code-discord/duel/main/index";

export const COULEURS_DES_CHIFFRES = ["orvif", "cyan", "magenta", "orange", "violet", "rouge"] as const;

interface Theme { mot: string; couleurs: string[]; n: number; fort?: boolean; hacker?: boolean; haut?: boolean }
/** La manière dont la carte pivote vers le joueur, selon sa famille. */
export const MANIERES: Record<string, string> = { forge: "frappe", fer: "frappe", bronze: "frappe", atomique: "frappe", fusee: "monte", plumes: "monte", fanfare: "monte", neige: "frisson", sauvage: "frisson", vache: "frisson", introuvable: "bug", or: "tour", fete: "tour" };
export const THEMES: Record<string, Theme> = {
  cuisine: { mot: "MIAM", couleurs: ["#c8853a", "#f3d9a4", "#8a4b1c"], n: 14 },
  armee: { mot: "EN AVANT", couleurs: ["#6b7a3a", "#a8b06a", "#3d4422"], n: 14 },
  fanfare: { mot: "TAGADA", couleurs: ["#ffd84a", "#e0263a", "#f6f1e3"], n: 16 },
  forge: { mot: "CLANG", couleurs: ["#ff9a2e", "#ffd84a", "#ff5a1f"], n: 18 },
  fer: { mot: "CLONG", couleurs: ["#c3cbe0", "#8a93a8", "#f6f1e3"], n: 14 },
  bronze: { mot: "BONG", couleurs: ["#c98a3c", "#8a5a1c", "#f0c27a"], n: 14 },
  mer: { mot: "PLOUF", couleurs: ["#3fe0ff", "#1f5fd6", "#bfefff"], n: 18 },
  fete: { mot: "YOUPI", couleurs: ["#ff5fd8", "#3fe0ff", "#ffd84a", "#b98cff", "#ff9a2e"], n: 24 },
  or: { mot: "BLING", couleurs: ["#ffd84a", "#fff2b0", "#c98a00"], n: 22 },
  plumes: { mot: "FLAP", couleurs: ["#f6f1e3", "#9fd0ff", "#3fe0ff"], n: 14 },
  introuvable: { mot: "ERREUR 404", couleurs: ["#5cff7a", "#3fe0ff", "#ff5fd8"], n: 16, hacker: true },
  vache: { mot: "MEUH", couleurs: ["#f6f1e3", "#1a1a1a", "#ffb5c8"], n: 16 },
  atomique: { mot: "BOUM", couleurs: ["#ff5a1f", "#ffd84a", "#ff9a2e", "#3d3d3d"], n: 28, fort: true },
  fusee: { mot: "WOUSH", couleurs: ["#ff9a2e", "#ffd84a", "#c3cbe0"], n: 20, haut: true },
  neige: { mot: "BRRR", couleurs: ["#f6f1e3", "#bfefff", "#9fd0ff"], n: 18 },
  sauvage: { mot: "GRRR", couleurs: ["#8a5a1c", "#c98a3c", "#3d2a14"], n: 14 },
};
const PAR_EMPLACEMENT: Theme[] = [
  { mot: "TCHAC", couleurs: ["#f6f1e3", "#c3cbe0", "#ffd84a"], n: 12 },
  { mot: "BOING", couleurs: ["#ffd84a", "#ff5fd8", "#3fe0ff"], n: 12 },
  { mot: "BONK", couleurs: ["#c3cbe0", "#8a93a8", "#f6f1e3"], n: 12 },
  { mot: "HOP", couleurs: ["#c8a07a", "#e8d4b0", "#8a6a4a"], n: 12 },
  { mot: "HOUPLA", couleurs: ["#ff9a2e", "#ffd84a", "#f6f1e3"], n: 12 },
];
export function themeDe(c: CarteDeLaMain): Theme {
  const f = c.fam >= 0 ? FAMILLES[c.fam]?.id : undefined;
  return (f && THEMES[f]) || PAR_EMPLACEMENT[c.slot] || PAR_EMPLACEMENT[0]!;
}

const centre = (el: Element | null): { x: number; y: number } | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
/** Le milieu de la planche : là où tombent les annonces (la rivière), sinon le milieu du socle. */
const centreDeLaPlanche = (): { x: number; y: number } => centre(document.querySelector(".mg-annonce, .mg-resultat")) ?? centre(document.querySelector(".mg-socle")) ?? { x: innerWidth / 2, y: innerHeight / 2 };
function poser<T extends HTMLElement>(el: T): T {
  el.style.position = "fixed";
  el.style.pointerEvents = "none";
  el.style.zIndex = "60";
  document.body.appendChild(el);
  return el;
}
const finir = (a: Animation, el: HTMLElement): void => { a.onfinish = () => el.remove(); a.oncancel = () => el.remove(); };

/** Des morceaux de pixels qui jaillissent d'un point. */
export function eclats(p: { x: number; y: number }, couleurs: readonly string[], n: number, o: { force?: number; haut?: boolean; taille?: number } = {}): void {
  for (let i = 0; i < n; i++) {
    const t = (o.taille ?? 7) + Math.round(Math.random() * 5);
    const el = poser(document.createElement("span"));
    Object.assign(el.style, { left: `${p.x - t / 2}px`, top: `${p.y - t / 2}px`, width: `${t}px`, height: `${t}px`, background: couleurs[i % couleurs.length]!, boxShadow: "0 0 0 2px #070b1f" });
    const ang = o.haut ? -Math.PI / 2 + (Math.random() - 0.5) * 1.1 : Math.random() * Math.PI * 2;
    const d = (o.force ?? 1) * (70 + Math.random() * 110);
    const dx = Math.cos(ang) * d, dy = Math.sin(ang) * d;
    const a = el.animate(
      [
        { transform: "translate(0,0) rotate(0deg) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.7}px,${dy * 0.7 - 30}px) rotate(${180 + Math.random() * 180}deg) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px,${dy + 40}px) rotate(${360 + Math.random() * 180}deg) scale(.6)`, opacity: 0 },
      ],
      { duration: 850 + Math.random() * 450, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
    finir(a, el);
  }
}

/** Un mot qui saute (onomatopée), cerné de nuit pour se lire sur la carte. */
export function mot(p: { x: number; y: number }, texte: string, couleur: string, o: { mono?: boolean; grand?: boolean } = {}): void {
  const el = poser(document.createElement("span"));
  el.textContent = texte;
  Object.assign(el.style, {
    left: `${p.x}px`, top: `${p.y}px`, translate: "-50% -50%", whiteSpace: "nowrap", color: couleur,
    font: o.mono ? `700 ${o.grand ? 26 : 20}px "JetBrains Mono", ui-monospace, monospace` : `${o.grand ? 56 : 40}px "Jersey 10", "Courier New", monospace`,
    letterSpacing: o.mono ? "0" : ".04em",
    textShadow: "2px 0 #070b1f, -2px 0 #070b1f, 0 2px #070b1f, 0 -2px #070b1f, 2px 2px #070b1f, -2px -2px #070b1f, 2px -2px #070b1f, -2px 2px #070b1f, 0 5px 0 rgb(7 11 31 / .45)",
  });
  const r = (Math.random() - 0.5) * 16;
  const a = el.animate(
    [
      { transform: `translateY(10px) rotate(${r}deg) scale(.3)`, opacity: 0 },
      { transform: `translateY(-26px) rotate(${r}deg) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translateY(-40px) rotate(${r}deg) scale(1)`, opacity: 1, offset: 0.75 },
      { transform: `translateY(-60px) rotate(${r}deg) scale(.9)`, opacity: 0 },
    ],
    { duration: 1100, easing: "ease-out" },
  );
  finir(a, el);
}

/** Le multiplicateur s'envole de sa carte vers l'annonce, au milieu. */
export function envol(depuis: { x: number; y: number }, texte: string, couleur: string): void {
  const vers = centreDeLaPlanche();
  const el = poser(document.createElement("span"));
  el.textContent = texte;
  Object.assign(el.style, { left: `${depuis.x}px`, top: `${depuis.y}px`, translate: "-50% -50%", font: `34px "Jersey 10", "Courier New", monospace`, color: couleur, whiteSpace: "nowrap", textShadow: "2px 0 #070b1f, -2px 0 #070b1f, 0 2px #070b1f, 0 -2px #070b1f" });
  const a = el.animate(
    [
      { transform: "translate(0,0) scale(.8)", opacity: 0 },
      { transform: "translate(0,-20px) scale(1.2)", opacity: 1, offset: 0.25 },
      { transform: `translate(${(vers.x - depuis.x) * 0.55}px,${(vers.y - depuis.y) * 0.55}px) scale(.8)`, opacity: 0 },
    ],
    { duration: 520, easing: "cubic-bezier(.5,0,.6,1)" },
  );
  finir(a, el);
}

/** Le bug d'écran des cartes introuvables : la planche tremble en décalant ses couleurs, et la machine parle en vert. */
export function bug(p: { x: number; y: number }, texte: string, enBas = true): void {
  const socle = document.querySelector<HTMLElement>(".mg-socle");
  if (socle) {
    socle.classList.remove("mg-bug");
    void socle.offsetWidth;
    socle.classList.add("mg-bug");
    setTimeout(() => socle.classList.remove("mg-bug"), 700);
  }
  mot(p, texte, "#5cff7a", { mono: true, grand: true });
  mot({ x: p.x + 30, y: p.y + (enBas ? 30 : -30) }, "ACCÈS PIRATÉ", "#5cff7a", { mono: true });
}

/** L'effet d'une carte dont le multiplicateur tombe : ses morceaux, son mot, son envol vers l'annonce. */
export function effetDeCarte(c: CarteDeLaMain, texte: string, double: boolean): void {
  if (sansMouvement()) return;
  const el = document.querySelector(".mg-socle .mg-eclat");
  const p = centre(el);
  if (!el || !p) return;
  const r = el.getBoundingClientRect(), enBas = p.y >= centreDeLaPlanche().y;
  const ici = { x: p.x, y: enBas ? r.bottom + 26 : r.top - 26 };
  const t = themeDe(c);
  const famille = c.fam >= 0 ? FAMILLES[c.fam]?.id : undefined;
  const carte = (el.querySelector(".cc-carte") ?? el).getBoundingClientRect();
  r3.pivot(el as HTMLElement, double ? "tour" : (famille && MANIERES[famille]) || "tourne", double || !!t.fort);
  r3.sceneDeCarte(famille, t.couleurs, p, { w: carte.width / 2, h: carte.height / 2 }, double);
  if (t.hacker) bug(ici, t.mot, enBas);
  else mot(ici, t.mot, t.couleurs[0]!);
  if (double) mot({ x: ici.x, y: ici.y + (enBas ? 34 : -34) }, "DOUBLÉ", "#ffd84a");
  envol(p, texte, double ? "#ffd84a" : "#ff5a5a");
}

let drapeau: string | null = null;
/** Le drapeau noir des pirates, en pixels (un dessin simple, tête de mort et os croisés). */
function drapeauDesPirates(): string {
  if (drapeau) return drapeau;
  const motif = [
    "...........",
    "...#####...",
    "..#######..",
    "..#.###.#..",
    "..#######..",
    "...##.##...",
    "....###....",
    ".#.......#.",
    "..##...##..",
    "....###....",
    "..##...##..",
    ".#.......#.",
  ];
  const k = 6, w = 15, h = motif.length + 2;
  const cv = document.createElement("canvas");
  cv.width = w * k;
  cv.height = h * k;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#070b1f";
  g.fillRect(0, 0, w * k, h * k);
  g.fillStyle = "#f6f1e3";
  motif.forEach((ligne, y) => [...ligne].forEach((ch, x) => { if (ch === "#") g.fillRect((x + 2) * k, (y + 1) * k, k, k); }));
  drapeau = cv.toDataURL();
  return drapeau;
}

/** Les pièges voleurs : le drapeau des pirates, « À L'ABORDAGE », les pièces d'or qui passent du volé au voleur. */
export function pirates(voleurEnBas: boolean): void {
  if (sansMouvement()) return;
  const cartes = [...document.querySelectorAll(".mg-socle .mg-eclat")];
  const p = centreDeLaPlanche();
  const haut = cartes.filter((e) => (centre(e)?.y ?? 0) < p.y), bas = cartes.filter((e) => (centre(e)?.y ?? 0) >= p.y);
  const voleurs = voleurEnBas ? bas : haut, voles = voleurEnBas ? haut : bas;
  // Le drapeau se pose à gauche de l'annonce et le cri au-dessus d'elle : jamais sur son texte.
  const annonce = document.querySelector<HTMLElement>(".mg-annonce");
  // La taille posée de l'annonce (elle arrive en grossissant : son contour mesuré serait trop petit).
  // Au moment du piège, l annonce précédente peut encore être à l écran : une marge sûre autour de l annonce du piège (trois lignes).
  const cadre = { left: p.x - Math.max(annonce?.offsetWidth ?? 0, 470) / 2, top: p.y - Math.max(annonce?.offsetHeight ?? 0, 190) / 2 };
  const img = poser(document.createElement("img"));
  img.src = drapeauDesPirates();
  img.alt = "";
  Object.assign(img.style, { left: `${cadre.left - 60}px`, top: `${p.y - 40}px`, width: "90px", translate: "-50% 0", imageRendering: "pixelated", boxShadow: "0 0 0 3px #3d2a14", transformOrigin: "left center" });
  finir(img.animate(
    [
      { transform: "translateY(-80px) skewY(0deg)", opacity: 0 },
      { transform: "translateY(0) skewY(-6deg)", opacity: 1, offset: 0.2 },
      { transform: "translateY(0) skewY(6deg)", opacity: 1, offset: 0.45 },
      { transform: "translateY(0) skewY(-5deg)", opacity: 1, offset: 0.7 },
      { transform: "translateY(-20px) skewY(0deg)", opacity: 0 },
    ],
    { duration: 1500, easing: "ease-in-out" },
  ), img);
  mot({ x: p.x, y: cadre.top - 40 }, "À L'ABORDAGE", "#ffd84a", { grand: true });
  // Les mâchoires du piège sur chaque carte volée, et ses pièces qui filent en relief vers un voleur.
  r3.sceneDuVol(p, voles.flatMap((v, i) => { const vers = centre(voleurs[i % Math.max(1, voleurs.length)] ?? null) ?? p; return [{ de: v.getBoundingClientRect(), vers }]; }));
  for (const v of voleurs) r3.pivot(v as HTMLElement, "tourne", false);
  for (const v of voles) r3.pivot(v as HTMLElement, "frisson", false);
}

/** Le gros combo : un feu de confettis au milieu, plus grand quand le combo l'est. */
export function feuDArtifice(produit: number): void {
  if (sansMouvement()) return;
  const p = centreDeLaPlanche();
  r3.sceneDuCombo(p, produit >= 2000 ? 3 : produit >= 800 ? 2 : 1);
  if (produit >= 800) flammes(produit >= 2000 ? 4 : 2);
}

/** La victoire : des confettis des deux côtés de la planche. */
export function victoire(): void {
  if (sansMouvement()) return;
  const p = centreDeLaPlanche();
  const couleurs = ["#ff5fd8", "#3fe0ff", "#ffd84a", "#b98cff", "#ff9a2e"];
  void couleurs;
  r3.sceneDeVictoire(p);
}

/* ---------- Le « jus » des jeux de cartes (29 nov., « améliore les animations comme sur Balatro ») : sans rien copier de
   son dessin, les cartes qui sautent quand elles comptent, leur force qui jaillit, la secousse à la taille du score, les
   flammes des gros combos. ---------- */

/** Une carte qui compte : elle saute et se tord, plus fort pour un gros effet. */
export function sautDeCarte(el: Element | null, fort = false): void {
  if (sansMouvement() || !el) return;
  const c = (el.querySelector(".cc-carte") ?? el) as HTMLElement;
  c.animate(
    [
      { transform: "scale(1) rotate(0deg)" },
      { transform: `scale(${fort ? 1.24 : 1.12}) rotate(-7deg)`, offset: 0.22 },
      { transform: `scale(${fort ? 1.1 : 1.05}) rotate(6deg)`, offset: 0.48 },
      { transform: "scale(1.03) rotate(-3deg)", offset: 0.74 },
      { transform: "scale(1) rotate(0deg)" },
    ],
    { duration: fort ? 560 : 400, easing: "ease-out" },
  );
}

/** Une petite étiquette qui jaillit au-dessus d'une carte (la force qu'elle apporte). */
export function puce(el: Element | null, texte: string, fond: string): void {
  if (sansMouvement() || !el) return;
  const r = el.getBoundingClientRect();
  const p = poser(document.createElement("span"));
  p.textContent = texte;
  Object.assign(p.style, {
    left: `${r.left + r.width / 2}px`, top: `${r.top + 6}px`, translate: "-50% -100%", padding: "1px 8px 3px", borderRadius: "5px",
    background: fond, color: "#f6f1e3", border: "2px solid #f6f1e3", boxShadow: "0 3px 0 rgb(7 11 31 / .5)",
    font: `24px "Jersey 10", "Courier New", monospace`, whiteSpace: "nowrap",
  });
  finir(p.animate(
    [
      { transform: "translateY(12px) scale(.4)", opacity: 0 },
      { transform: "translateY(-6px) scale(1.15)", opacity: 1, offset: 0.25 },
      { transform: "translateY(-14px) scale(1)", opacity: 1, offset: 0.7 },
      { transform: "translateY(-30px) scale(.9)", opacity: 0 },
    ],
    { duration: 820, easing: "ease-out" },
  ), p);
}

/** Les cartes allumées comptent : chacune saute, et sa force jaillit (bleu pour toi, rouge pour la machine). */
export function compterLesCartes(forces: { moi: number | null; machine: number | null }): void {
  if (sansMouvement()) return;
  for (const el of document.querySelectorAll(".mg-socle .mg-eclat")) {
    const moi = !!el.closest(".mg-place-moi");
    const n = moi ? forces.moi : forces.machine;
    sautDeCarte(el);
    if (n !== null) puce(el, `FORCE ${n}`, moi ? "#1f5fd6" : "#c2263a");
  }
}

/** La planche secouée à la taille du score : plus il est gros, plus elle tremble (12 cases au plus). */
export function secousse(score: number): void {
  if (sansMouvement()) return;
  const socle = document.querySelector<HTMLElement>(".mg-socle");
  if (!socle) return;
  const a = Math.min(12, 2 + Math.log10(Math.max(10, score)) * 2.2);
  socle.animate(
    [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k, i) => ({ translate: `${k * a}px ${i % 2 ? -k * a * 0.4 : k * a * 0.3}px` })),
    { duration: 420 + a * 25, easing: "ease-out" },
  );
}

/** Des flammes qui montent du score, pour les gros combos : des braises qui s'élèvent pendant un peu plus d'une seconde. */
export function flammes(intensite: number): void {
  if (sansMouvement()) return;
  r3.sceneDesFlammes(centreDeLaPlanche(), intensite);
}

/* ---------- L'arrière-plan vivant (29 nov., « davantage d'animations en arrière-plan ») : le mur de l'arène
   (`decorDeLArene`, un motif de 640 × 400 pixels posé en haut à gauche de l'écran) garde ses braseros tous les 160 pixels
   (flamme vers 62 pixels de haut) et ses étendards tous les 160 pixels (de 140 à 252). Par-dessus : des flammes vivantes,
   leur lueur et leurs braises, un reflet de vent sur les étendards, des grains de poussière. Lent et doux. ---------- */
export function ambiance(): () => void {
  const fond = document.querySelector<HTMLElement>("[data-jeu-fond]");
  if (!fond) return () => {};
  const couche = document.createElement("div");
  couche.className = "mg-ambiance";
  couche.setAttribute("aria-hidden", "true");
  fond.appendChild(couche);
  const dessiner = (): void => {
    couche.textContent = "";
    const W = innerWidth, H = innerHeight;
    for (let j = 0; 400 * j < H + 40; j++) {
      for (let i = 0; 80 + 160 * i < W + 40; i++) {
        const b = document.createElement("span");
        b.className = "mg-brasero";
        Object.assign(b.style, { left: `${80 + 160 * i}px`, top: `${72 + 400 * j}px` });
        b.style.setProperty("--d", `-${((i * 0.37 + j * 0.53) % 1.7).toFixed(2)}s`);
        b.innerHTML = '<i class="mg-lueur"></i><i class="mg-flamme"></i><i class="mg-braise"></i><i class="mg-braise"></i><i class="mg-braise"></i>';
        couche.appendChild(b);
      }
      for (let i = 0; 160 * i < W + 40; i++) {
        const v = document.createElement("span");
        v.className = "mg-vent";
        Object.assign(v.style, { left: `${160 * i - 16}px`, top: `${144 + 400 * j}px` });
        v.style.setProperty("--d", `-${((i * 1.3 + j) % 6).toFixed(1)}s`);
        couche.appendChild(v);
      }
    }
    for (let k = 0; k < 24; k++) {
      const g = document.createElement("span");
      g.className = "mg-poussiere";
      Object.assign(g.style, { left: `${Math.round(Math.random() * W)}px`, top: `${Math.round(H * 0.3 + Math.random() * H * 0.8)}px` });
      g.style.setProperty("--t", `${(16 + Math.random() * 14).toFixed(1)}s`);
      g.style.setProperty("--d", `-${(Math.random() * 20).toFixed(1)}s`);
      g.style.setProperty("--x", `${Math.round((Math.random() - 0.5) * 120)}px`);
      couche.appendChild(g);
    }
  };
  dessiner();
  let minuterie = 0;
  const auRedimensionnement = (): void => { window.clearTimeout(minuterie); minuterie = window.setTimeout(dessiner, 200); };
  addEventListener("resize", auRedimensionnement);
  return () => { removeEventListener("resize", auRedimensionnement); couche.remove(); };
}
