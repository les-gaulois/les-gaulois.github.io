/**
 * Le défilement de « Tout OpenFront, vu par le clan » et le mât de « Plus on est de Gaulois » (accueil, 29 décembre 2026) : la page
 * défile. Les premières scènes se suivent dans un seul village, que l'on parcourt vers la droite ; ensuite, une scène en pousse une autre. En pause ou avec « réduire les animations », les scènes se lisent à la
 * suite, chacune arrêtée sur une image parlante. Les vidéos ne se chargent qu'à l'approche de leur scène.
 */
import { ACTIONS_DU_REPLAY, GRIMPE, PASSE, RESTE, type DonneesDuVoyage } from "../../lib/accueil-voyage";
import { chargerUnPaysage } from "../../lib/jeu/charger-paysage";
import type { FondDuJeu } from "../../lib/jeu/fonds-du-jeu";
import { chargerLesScenes } from "../../components/jeu/HallVivant";
import { creerVoyage, type Voyage } from "./voyage";

const PAYSAGES = ["p2-foret", "p3-falaises", "p4-sommets", "p5-plaine", "p6-oppidum", "p7-nuages", "p8-lac"] as const;
// Les numéros des paysages dans `voyage.js`.
const NUMEROS: Readonly<Record<(typeof PAYSAGES)[number], number>> = { "p2-foret": 1, "p3-falaises": 10, "p4-sommets": 11, "p5-plaine": 12, "p6-oppidum": 13, "p7-nuages": 6, "p8-lac": 15 };
/** Les lignes du fil gardées à l'écran. */
const LIGNES = 7;
/** Les images de la vidéo par seconde. */
const CADENCE = 20;

const entre = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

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
async function brancherLeFil(section: HTMLElement, base: string): Promise<(arrete: boolean) => void> {
  const video = section.querySelector<HTMLVideoElement>('[data-scene="replay"] video');
  const liste = section.querySelector<HTMLOListElement>(".ac-rp-fil ol");
  const barre = section.querySelector<HTMLElement>(".ac-rp-barre i");
  const comptes = [...section.querySelectorAll<HTMLElement>("[data-compte]")];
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
    li.innerHTML = `<span>${visage ? `<img src="${visage}" alt="">` : `<em>${nom.charAt(0).toUpperCase()}</em>`}</span><p><b>${nom}</b><time>${heure}</time><br><svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ACTIONS_DU_REPLAY[genre] ?? ""}"/></svg>${texte}</p>`;
    return li;
  };
  let dits = -1;
  return (arrete) => {
    if (barre) barre.style.transform = `scaleX(${arrete ? 1 : video.currentTime / (video.duration || 1)})`;
    const etape = etapes[Math.min(etapes.length - 1, Math.floor(video.currentTime * CADENCE))] ?? 0;
    // Arrêté : l'extrait entier, pas un début presque vide.
    const n = arrete ? faits.length : faits.filter((f) => f[0] <= etape).length;
    if (n === dits) return;
    for (const c of comptes) c.textContent = String(faits.slice(0, n).filter((f) => f[2] === c.dataset["compte"]).length);
    if (dits < 0 || n < dits || n - dits > 5) liste.replaceChildren(...faits.slice(Math.max(0, n - LIGNES), n).map(ligne));
    else
      for (const f of faits.slice(dits, n)) {
        const li = ligne(f);
        li.dataset["neuf"] = "";
        liste.append(li);
        if (liste.children.length > LIGNES) liste.firstElementChild?.remove();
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
  const monde = cale.querySelector<HTMLCanvasElement>(".ac-voy-monde")!;
  const NM = scenes.filter((s) => "village" in s.dataset).length;
  const NQ = scenes.findIndex((s) => s.dataset["scene"] === "quand");
  const reste = (n: number): number => (n === NQ ? GRIMPE : RESTE);
  const debuts = scenes.reduce<number[]>((l, _, n) => [...l, l[n]! + reste(n) + PASSE], [0]);
  const fin = debuts[scenes.length - 1]!;
  const temps = scenes.map(() => 1.2);
  let [W, H, dp] = [0, 0, 1];
  let [vu, but] = [0, 0];
  let loin = true;
  let plat = false;
  let vues = new Set<number>();
  let vide = true;
  let depuis = 0;
  let [cam, camAvant, pas, heure] = [0, 0, 1, 4];
  let auFil = (arrete: boolean): void => void arrete;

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
      const joue = vues.has(n) && !loin && !f && !plat;
      // L'image animée du robot : la fixe la remplace en pause et hors de l'écran.
      const anime = s.querySelector<HTMLImageElement>("img[data-anime]");
      if (anime && ("joue" in anime.dataset) !== joue) {
        anime.dataset["fixe"] ??= anime.src;
        anime.src = joue ? anime.dataset["anime"]! : anime.dataset["fixe"];
        anime.toggleAttribute("data-joue", joue);
      }
      const v = s.querySelector("video");
      if (!v) return;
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
    // Dans le village, l'écran glisse ; après, deux Gaulois poussent l'ancienne image.
    const glisse = i < NM - 1;
    const doux = k * k * (3 - 2 * k);
    cam = glisse ? i + doux : Math.min(i, NM - 1);
    const B = glisse ? W - Math.round((doux * W) / pas) * pas : entre(V.bord(k, W), 0, W);
    monde.style.visibility = i < NM ? "visible" : "hidden";
    monde.style.transform = i === NM - 1 && k > 0 ? `translate3d(${B - W}px,0,0)` : "";
    scenes.forEach((_, n) => montrer(n, n === i ? (k > 0 ? { x: B - W, z: 1, inerte: k > 0.5 } : { z: 1 }) : n === i + 1 && k > 0 ? { x: B, z: 2, inerte: k <= 0.5 } : null));
    if (k > 0 && !glisse) {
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
    if (c.dataset["voyage"] === "monde") {
      if (plat) V.monde(c, NM, W, H, 7, n, 0);
      return;
    }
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
      if (!c || c.dataset["voyage"] === "monde") continue;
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
          f(plat);
        })
        .catch((e: unknown) => console.warn("Accueil :", e));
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
    auFil(f);
  });
  images.push((d) => {
    if (loin || plat || !W) return;
    const avant = vu;
    if (Math.abs(but - vu) > 2.2) vu = but;
    vu += (but - vu) * Math.min(1, d * 11);
    if (Math.abs(but - vu) < 0.0008) vu = but;
    if (avant !== vu || vues.size === 0) placer();
    medias();
    auFil(false);
    depuis += d;
    const bouge = cam !== camAvant;
    if (vues.has(0) || [...vues].some((n) => n < NM)) {
      if (bouge || depuis >= 0.03) {
        heure += bouge ? d : depuis;
        pas = V.monde(monde, NM, W, H, heure, cam, (cam - camAvant) / Math.max(d, 0.001));
        camAvant = cam;
      }
    }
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
