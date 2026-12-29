/**
 * Le défilement de « Tout OpenFront, vu par le clan » et le mât de « Plus on est de Gaulois » (accueil, 29 décembre 2026) : la page
 * défile, une scène de plein écran en pousse une autre. En pause ou avec « réduire les animations », les scènes se lisent à la
 * suite, chacune arrêtée sur une image parlante. Les vidéos ne se chargent qu'à l'approche de leur scène.
 */
import { GRIMPE, PASSE, RESTE, type DonneesDuVoyage } from "../../lib/accueil-voyage";
import { chargerUnPaysage } from "../../lib/jeu/charger-paysage";
import type { FondDuJeu } from "../../lib/jeu/fonds-du-jeu";
import { chargerLesScenes } from "../../components/jeu/HallVivant";
import { creerVoyage, type Voyage } from "./voyage";

const PAYSAGES = ["p2-foret", "p3-falaises", "p4-sommets", "p5-plaine", "p6-oppidum", "p7-nuages", "p8-lac"] as const;
// Les numéros des paysages dans `voyage.js`.
const NUMEROS: Readonly<Record<(typeof PAYSAGES)[number], number>> = { "p2-foret": 1, "p3-falaises": 10, "p4-sommets": 11, "p5-plaine": 12, "p6-oppidum": 13, "p7-nuages": 6, "p8-lac": 15 };
/** Les dessins des actions du replay, sur 12 cases. */
const ACTIONS: Readonly<Record<string, string>> = {
  troupes: "M5 0h2v1h1v3H7v1h2v1h1v5H2V6h1V5h2V4H4V1h1z",
  or: "M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2z",
  elimination: "M3 1h6v1h1v5H9v1H8v2H7V9H5v1H4V8H3V7H2V2h1z",
  bombe: "M8 0h2v1H9v1H8zM6 2h2v2h1v1h1v1h1v4h-1v1H9v1H4v-1H3v-1H2V6h1V5h1V4h2z",
  diplomatie: "M2 1h1v1h6v1h1v3H9v1H3v4H2z",
};
/** Les images de la vidéo par seconde. */
const CADENCE = 20;

const entre = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

interface Affiche {
  toile: HTMLCanvasElement;
  images: { image: HTMLImageElement; x: number; y: number }[];
  duree: number;
  i: number;
  t: number;
  fondu: boolean;
}

function affiches(racine: HTMLElement): Affiche[] {
  return [...racine.querySelectorAll<HTMLCanvasElement>("canvas[data-affiche]")].map((toile, n) => ({ toile, images: [], duree: toile.dataset["affiche"] === "flamme" ? 0.15 : 3.6, i: 0, t: n * 0.9, fondu: toile.dataset["affiche"] !== "flamme" }));
}

async function chargerAffiche(a: Affiche, base: string, fige: boolean): Promise<void> {
  if (a.images.length > 0) return;
  const { width: w, height: h } = a.toile;
  const lire = async (nom: string, colonnes: number, n: number): Promise<Affiche["images"]> => {
    const image = new Image();
    image.src = `${base}/accueil/voyage/${nom}.webp`;
    await image.decode();
    return Array.from({ length: n }, (_, k) => ({ image, x: (k % colonnes) * w, y: Math.floor(k / colonnes) * h }));
  };
  if (!a.fondu) a.images = await lire("flamme", 3, 12);
  else {
    const l = await Promise.all(["duel", "boosters", "pass"].map((nom) => lire(nom, 1, 3)));
    a.images = [0, 1, 2].flatMap((k) => l.map((v) => v[k]!));
  }
  a.t = fige ? 0 : a.t;
  poserAffiche(a, 0);
}
function poserAffiche(a: Affiche, i: number): void {
  const v = a.images[i];
  if (v) a.toile.getContext("2d")!.drawImage(v.image, v.x, v.y, a.toile.width, a.toile.height, 0, 0, a.toile.width, a.toile.height);
}
function jouerAffiche(a: Affiche, d: number): void {
  if (a.images.length === 0) return;
  a.t += d;
  const suivante = (a.i + 1) % a.images.length;
  if (a.t < a.duree) return;
  const part = a.fondu ? (a.t - a.duree) / 0.8 : 1;
  if (part < 1) {
    // Le décor se défait case par case, en diagonale.
    const v = a.images[suivante]!;
    const x = a.toile.getContext("2d")!;
    const C = 60;
    for (let ligne = 0; ligne < 13; ligne++)
      for (let col = 0; col < 20; col++) {
        if (part * 1.35 <= (col + ligne * 0.8) / 30 + ((col * 7 + ligne * 13) % 9) / 40) continue;
        const h = Math.min(C, a.toile.height - ligne * C);
        x.drawImage(v.image, v.x + col * C, v.y + ligne * C, C, h, col * C, ligne * C, C, h);
      }
    return;
  }
  a.t = 0;
  a.i = suivante;
  poserAffiche(a, suivante);
}

export async function lancerLeVoyage({ donnees, base, fige }: { donnees: DonneesDuVoyage; base: string; fige: () => boolean }): Promise<void> {
  const section = document.getElementById("voyage");
  const venir = document.getElementById("venir");
  const [{ jeux }, ...fonds] = await Promise.all([chargerLesScenes(), ...PAYSAGES.map((id) => chargerUnPaysage(id, base))]);
  const parNumero: Record<number, FondDuJeu> = {};
  PAYSAGES.forEach((id, i) => (parNumero[NUMEROS[id]] = fonds[i]!));
  await document.fonts.load('700 40px "GAL Pixels"', "0123").catch(() => []);
  const V = creerVoyage(donnees, jeux.G2, parNumero);
  const arrets: ((f: boolean) => void)[] = [];
  const images: ((d: number) => void)[] = [];
  if (section) brancherLeVoyage(section, V, base, fige, arrets, images);
  if (venir) brancherLeMat(venir, V, donnees, fige, arrets, images);
  const suivre = (): void => {
    const f = fige();
    V.fixer(f);
    arrets.forEach((a) => a(f));
  };
  new MutationObserver(suivre).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", suivre);
  suivre();
  let avant = performance.now();
  const boucle = (ms: number): void => {
    const d = Math.min(0.1, (ms - avant) / 1000);
    avant = ms;
    if (!document.hidden && !fige()) images.forEach((i) => i(d));
    requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);
}

type Fait = [etape: number, heure: string, genre: string, nom: string, texte: string];

/** Le fil du replay : ce que fait chaque joueur, au moment où la vidéo le montre. Rend la fonction qui le met à l'heure. */
async function brancherLeFil(section: HTMLElement, base: string): Promise<() => void> {
  const video = section.querySelector<HTMLVideoElement>('[data-scene="replay"] video');
  const liste = section.querySelector<HTMLOListElement>(".ac-fil ol");
  if (!video || !liste) return () => undefined;
  const reponse = await fetch(`${base}/accueil/voyage/replay.json`);
  if (!reponse.ok) throw new Error(`fil du replay : ${reponse.status}`);
  const { t: etapes, f: faits } = (await reponse.json()) as { t: number[]; f: Fait[] };
  const visages = JSON.parse(liste.dataset["visages"] ?? "{}") as Record<string, string>;
  const ligne = ([, heure, genre, nom, texte]: Fait): HTMLLIElement => {
    const li = document.createElement("li");
    li.dataset["genre"] = genre;
    const visage = visages[nom];
    // Le texte vient de notre propre fichier, écrit à partir de la partie rejouée : du gras et de l'italique, rien d'autre.
    li.innerHTML = `<span>${visage ? `<img src="${visage}" alt="">` : `<em>${nom.charAt(0).toUpperCase()}</em>`}</span><p><b>${nom}</b><time>${heure}</time><br><svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ACTIONS[genre] ?? ""}"/></svg>${texte}</p>`;
    return li;
  };
  let dits = -1;
  return () => {
    const etape = etapes[Math.min(etapes.length - 1, Math.floor(video.currentTime * CADENCE))] ?? 0;
    const n = faits.filter((f) => f[0] <= etape).length;
    if (n === dits) return;
    if (dits < 0 || n < dits || n - dits > 5) liste.replaceChildren(...faits.slice(Math.max(0, n - 9), n).map(ligne));
    else
      for (const f of faits.slice(dits, n)) {
        const li = ligne(f);
        li.dataset["neuf"] = "";
        liste.append(li);
        if (liste.children.length > 10) liste.firstElementChild?.remove();
      }
    dits = n;
  };
}

function brancherLeVoyage(section: HTMLElement, V: Voyage, base: string, fige: () => boolean, arrets: ((f: boolean) => void)[], images: ((d: number) => void)[]): void {
  const cale = section.querySelector<HTMLElement>(".ac-voy-cale")!;
  const scenes = [...cale.querySelectorAll<HTMLElement>(".ac-sc")];
  const passage = cale.querySelector<HTMLCanvasElement>(".ac-voy-passage")!;
  const px = passage.getContext("2d")!;
  const etapes = cale.querySelector<HTMLElement>(".ac-voy-etapes")!;
  const titre = section.querySelector<HTMLElement>(".ac-voy-titre")!;
  const NQ = scenes.findIndex((s) => s.dataset["scene"] === "quand");
  const reste = (n: number): number => (n === NQ ? GRIMPE : RESTE);
  const debuts = scenes.reduce<number[]>((l, _, n) => [...l, l[n]! + reste(n) + PASSE], [0]);
  const fin = debuts[scenes.length - 1]!;
  const temps = scenes.map(() => 1.2);
  const lesAffiches = affiches(section);
  let [W, H, dp] = [0, 0, 1];
  let [vu, but] = [0, 0];
  let loin = true;
  let plat = false;
  let vues = new Set<number>();
  let vide = true;
  let depuis = 0;
  let auFil = (): void => undefined;

  const montrer = (n: number, o: { x?: number; z?: number; inerte?: boolean } | null): void => {
    const s = scenes[n]!;
    s.style.display = o ? "block" : "none";
    s.inert = !o || !!o.inerte;
    s.style.transform = o?.x === undefined ? "" : `translate3d(${o.x}px,0,0)`;
    s.style.zIndex = o?.z === undefined ? "" : String(o.z);
  };
  const medias = (): void => {
    const f = fige();
    scenes.forEach((s, n) => {
      const v = s.querySelector("video");
      if (!v) return;
      const joue = vues.has(n) && !loin && !f && !plat;
      if (joue && v.paused) void v.play().catch(() => undefined);
      else if (!joue && !v.paused) v.pause();
    });
  };
  const placer = (): void => {
    if (plat || !W) return;
    let i = scenes.length - 1;
    while (i > 0 && vu < debuts[i]!) i--;
    const k = i < scenes.length - 1 ? entre((vu - debuts[i]! - reste(i)) / PASSE) : 0;
    vues = new Set(k > 0 ? [i, i + 1] : [i]);
    const B = entre(V.bord(k, W), 0, W);
    scenes.forEach((_, n) => montrer(n, n === i ? (k > 0 ? { x: B - W, z: 1, inerte: k > 0.5 } : { z: 1 }) : n === i + 1 && k > 0 ? { x: B, z: 2, inerte: k <= 0.5 } : null));
    if (k > 0) {
      V.passage(px, i, k, W, H);
      px.globalAlpha = 1;
      vide = false;
    } else if (!vide) {
      px.clearRect(0, 0, W, H);
      vide = true;
    }
    [...etapes.children].forEach((b, n) => (n === i + (k > 0.5 ? 1 : 0) ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    medias();
  };
  const peindre = (n: number, d: number): void => {
    const c = scenes[n]!.querySelector<HTMLCanvasElement>("canvas[data-voyage]");
    if (!c) return;
    temps[n]! += d;
    const x = c.getContext("2d")!;
    const t = plat ? 7 : temps[n]!;
    x.setTransform(dp, 0, 0, dp, 0, 0);
    x.globalAlpha = 1;
    x.imageSmoothingEnabled = false;
    const scene = V.scenes[c.dataset["voyage"] ?? ""];
    if (scene) scene(x, W, H, t, n === NQ ? (plat ? 1 : entre((vu - debuts[NQ]! - 0.06) / (GRIMPE - 0.16))) : null);
    else V.paysage(x, W, H, t, Number(c.dataset["fond"]), "nuit" in c.dataset);
  };
  const mesurer = (): void => {
    W = cale.clientWidth;
    H = plat ? scenes[0]!.clientHeight || innerHeight : cale.clientHeight;
    if (!W || !H) return;
    dp = Math.min(devicePixelRatio || 1, Math.sqrt(4.2e6 / (W * H)), 2);
    for (const s of scenes) {
      const c = s.querySelector<HTMLCanvasElement>("canvas[data-voyage]");
      if (!c) continue;
      c.width = Math.round(W * dp);
      c.height = Math.round(H * dp);
    }
    passage.width = W;
    passage.height = H;
    vide = true;
    if (plat) scenes.forEach((_, n) => peindre(n, 0));
    else placer();
  };
  const cibler = (): void => {
    const r = section.getBoundingClientRect();
    loin = r.top > innerHeight * 1.2 || r.bottom < -innerHeight * 0.2;
    but = entre(-(r.top + titre.offsetHeight) / innerHeight, 0, fin);
    if (loin) medias();
  };
  etapes.innerHTML = "";
  scenes.forEach((s, n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", s.dataset["nom"] ?? "");
    b.addEventListener("click", () => scrollTo({ top: section.getBoundingClientRect().top + scrollY + titre.offsetHeight + (debuts[n]! + 0.02) * innerHeight, behavior: fige() ? "instant" : "smooth" }));
    etapes.append(b);
  });
  addEventListener("scroll", cibler, { passive: true });
  new ResizeObserver(mesurer).observe(cale);
  const approche = new IntersectionObserver(
    (e) => {
      if (!e.at(-1)!.isIntersecting) return;
      approche.disconnect();
      void brancherLeFil(section, base)
        .then((f) => {
          auFil = f;
          f();
        })
        .catch((e: unknown) => console.warn("Accueil :", e));
      lesAffiches.forEach((a) => void chargerAffiche(a, base, fige()).catch(() => undefined));
    },
    { rootMargin: "900px" },
  );
  approche.observe(section);
  arrets.push((f) => {
    plat = f;
    section.toggleAttribute("data-plat", f);
    section.setAttribute("data-vif", "");
    if (f) {
      scenes.forEach((_, n) => montrer(n, {}));
      vues = new Set(scenes.keys());
      medias();
    }
    mesurer();
    cibler();
  });
  images.push((d) => {
    if (loin || plat || !W) return;
    const avant = vu;
    if (Math.abs(but - vu) > 2.2) vu = but;
    vu += (but - vu) * Math.min(1, d * 11);
    if (Math.abs(but - vu) < 0.0008) vu = but;
    if (avant !== vu || vues.size === 0) placer();
    medias();
    auFil();
    for (const a of lesAffiches) if (vues.has(scenes.findIndex((s) => s.contains(a.toile)))) jouerAffiche(a, d);
    depuis += d;
    if (depuis < 0.03) return;
    vues.forEach((n) => peindre(n, depuis));
    depuis = 0;
  });
}

function brancherLeMat(venir: HTMLElement, V: Voyage, donnees: DonneesDuVoyage, fige: () => boolean, arrets: ((f: boolean) => void)[], images: ((d: number) => void)[]): void {
  const toile = venir.querySelector<HTMLCanvasElement>(".ac-mat")!;
  const x = toile.getContext("2d")!;
  const boutons = [...venir.querySelectorAll<HTMLButtonElement>("[data-groupe]")];
  const dits = [...venir.querySelectorAll<HTMLElement>("[data-dit]")];
  let [g, t, debut, depuis] = [0, 0, 0, 0];
  let main = false;
  let vu = false;
  const peindre = (): void => {
    x.imageSmoothingEnabled = false;
    x.globalAlpha = 1;
    x.clearRect(0, 0, toile.width, toile.height);
    if (toile.width) V.mat(x, toile.width, toile.height, t, g);
  };
  const poser = (): void => {
    for (let i = 0; i < 60; i++) {
      t += 0.1;
      peindre();
    }
  };
  const choisir = (n: number): void => {
    g = n;
    debut = t;
    boutons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
    dits.forEach((p, i) => (p.hidden = i !== n));
  };
  boutons.forEach((b, n) =>
    b.addEventListener("click", () => {
      main = true;
      choisir(n);
      if (fige()) poser();
    }),
  );
  venir.setAttribute("data-vif", "");
  choisir(0);
  new ResizeObserver(() => {
    toile.width = toile.clientWidth;
    toile.height = toile.clientHeight;
    peindre();
  }).observe(toile);
  new IntersectionObserver((e) => (vu = e.at(-1)!.isIntersecting)).observe(toile);
  arrets.push((f) => {
    if (f) poser();
  });
  images.push((d) => {
    if (!vu) return;
    depuis += d;
    if (depuis < 0.03) return;
    t += Math.min(0.1, depuis);
    depuis = 0;
    if (!main && t - debut > (g === donnees.groupes.length - 1 ? 6 : 3.4)) choisir((g + 1) % donnees.groupes.length);
    peindre();
  });
}
