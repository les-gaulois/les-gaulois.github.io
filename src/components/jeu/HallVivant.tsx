import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { OBJETS, casesDuGaulois, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { CarteDeCosmetique } from "../village/CarteDeCosmetique";
import { cleDeLObjet } from "../../lib/village/fonds-objets";
import type { LaSalleDuCasino, LesScenes, Outils, Pinceau, Scene } from "../../lib/jeu/scenes/types";
import type { PartieDuJeu } from "./HallDuJeu";
import { Etiquette, Px } from "./Pixels";

/**
 * Le hall vivant (maquette du 28 décembre 2026, validée le 29) : à la place des tuiles à icône, chaque partie du jeu est une
 * scène qui se joue sous le curseur. Les dessins sont dans `src/lib/jeu/scenes/`.
 */
export type { Outils, Pinceau, StationDuCasino } from "../../lib/jeu/scenes/types";

let chargement: Promise<{ jeux: LesScenes; casino: LaSalleDuCasino }> | null = null;
/** Les scènes et la salle du casino sont lourdes : elles arrivent à part, une seule fois par page. */
export function chargerLesScenes() {
  chargement ??= Promise.all([import("../../lib/jeu/scenes/scenes-du-hall.js"), import("../../lib/jeu/scenes/salle-du-casino.js")]).then(
    ([scenes, salle]) => ({ jeux: scenes.JEUX, casino: salle.CASINO }),
    (erreur: unknown) => {
      chargement = null;
      throw erreur;
    },
  );
  return chargement;
}

export const toileDe = (tenue: Tenue): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 64;
  const x = c.getContext("2d")!;
  casesDuGaulois(tenue).forEach((k, i) => {
    if (!k) return;
    x.fillStyle = k;
    x.fillRect(i % 48, Math.floor(i / 48), 1, 1);
  });
  return c;
};

const nuit = (x: Pinceau, W: number, H: number, haut: string, bas: string): void => {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, haut);
  g.addColorStop(1, bas);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
};
const collines = (x: Pinceau, W: number, H: number, y: number, col: string, k: number): void => {
  x.fillStyle = col;
  for (let i = 0; i < W; i++) {
    const h = Math.round(y - Math.sin(i * 0.021 + k) * 9 - Math.sin(i * 0.057 + k * 2) * 4);
    x.fillRect(i, h, 1, H - h);
  }
};

/** L'appel : le clan arrive au pas, un par un, derrière celui qui sonne ; la braise monte. */
const appel = (o: Outils, gens: HTMLCanvasElement[]): Scene => (x, W, H, t) => {
  nuit(x, W, H, "#3a0716", "#d8432b");
  o.lueur(x, W * 0.5, H * 0.95, W * 0.6, "#ffb03a", 0.55);
  collines(x, W, H, H * 0.62, "#6d1220", 1);
  collines(x, W, H, H * 0.78, "#3d0914", 3);
  const sol = H - 6;
  const n = Math.max(4, Math.floor(W / 40));
  const s = t % 12;
  for (let i = 0; i < n; i++) {
    const but = W - 26 - i * ((W - 40) / n);
    const depart = i * 0.7;
    const u = Math.max(0, Math.min(1, (s - depart) / 2.6));
    const part = Math.max(0, (s - 10.6) / 1.4);
    const X = -30 + (but + 30) * u + part * (W + 40);
    const g = gens[i % gens.length]!;
    o.ombre(x, X, sol, 13, 0.4);
    if (u < 1 || part > 0) o.marcher(x, g, X, sol, t * 2.6 + i, {});
    else o.spr(x, g, X, sol - (Math.sin(t * 5 + i * 1.7) > 0.7 ? 3 : 0));
  }
  for (let i = 0; i < 24; i++) {
    const u = (t * 0.12 + o.rn(i)) % 1;
    x.globalAlpha = Math.sin(u * Math.PI) * 0.9;
    x.fillStyle = i % 3 ? "#ffb03a" : "#ffe9a8";
    x.fillRect(Math.round(o.rn(i + 5) * W + Math.sin(t + i) * 5), Math.round(H - u * H), 1 + (i % 2), 1 + (i % 2));
  }
  x.globalAlpha = 1;
};

/** Le pari : deux piles de statères montent et descendent, un Gaulois devant chacune. */
const pari = (o: Outils, gens: HTMLCanvasElement[]): Scene => (x, W, H, t) => {
  nuit(x, W, H, "#0b2a4a", "#1f7a8c");
  o.lueur(x, W / 2, H * 0.55, W * 0.45, "#ffd23f", 0.35);
  collines(x, W, H, H * 0.8, "#0a2036", 2);
  const sol = H - 5;
  const p = o.piece();
  for (const k of [0, 1]) {
    const cx = Math.round(W * (k ? 0.72 : 0.28));
    o.ombre(x, cx, sol, 13, 0.4);
    o.spr(x, gens[k]!, cx - (k ? -13 : 13), sol, { miroir: k === 1 });
    const h = 4 + Math.round((0.5 + 0.5 * Math.sin(t * 0.8 + k * Math.PI)) * 8);
    for (let i = 0; i < h; i++) x.drawImage(p, cx + (k ? -16 : 7) + (i % 2), sol - 9 - i * 4);
    const chute = (t * 0.9 + k * 0.5) % 1;
    x.drawImage(p, cx + (k ? -16 : 7), Math.round(-9 + (sol - h * 4) * chute * chute));
  }
};

/** Le conseil : le cercle autour du feu ; tour à tour, un Gaulois se lève. */
const conseil = (o: Outils, gens: HTMLCanvasElement[]): Scene => (x, W, H, t) => {
  nuit(x, W, H, "#0a1230", "#23336f");
  for (let i = 0; i < 40; i++) {
    x.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 0.6 + i));
    x.fillStyle = "#fff";
    x.fillRect(Math.round(o.rn(i) * W), Math.round(o.rn(i + 7) * H * 0.6), 1, 1);
  }
  x.globalAlpha = 1;
  collines(x, W, H, H * 0.72, "#111c4a", 4);
  const sol = H - 5;
  o.lueur(x, W / 2, sol - 8, W * 0.5, "#ff9a3c", 0.6 + 0.08 * Math.sin(t * 9));
  const tour = Math.floor(t / 1.8) % 4;
  [-1.5, 1.5, -0.62, 0.62].forEach((d, i) => {
    const X = Math.round(W / 2 + d * Math.min(46, W * 0.24));
    o.ombre(x, X, sol, 12, 0.4);
    o.spr(x, gens[(i + 1) % gens.length]!, X, sol - (tour === i ? Math.round(Math.abs(Math.sin(t * 5)) * 6) : 0), { miroir: d > 0 });
  });
  for (let i = 0; i < 18; i++) {
    const u = (t * 1.3 + o.rn(i)) % 1;
    x.fillStyle = u < 0.3 ? "#fff1a8" : u < 0.65 ? "#ffb03a" : "#e0452b";
    x.fillRect(Math.round(W / 2 + (o.rn(i + 3) - 0.5) * 16 * (1 - u)), Math.round(sol - 2 - u * 24), 3 - Math.floor(u * 2), 3);
  }
};

/** La vitrine : les vrais Gaulois du clan sur l'estrade, le premier au milieu. */
const surLEstrade = (jeux: LesScenes, gens: HTMLCanvasElement[]): Scene => (x, W, H, t) => {
  jeux.vitrine!(x, W, H, t);
  const by = Math.round(H - H * 0.44) + Math.round(H * 0.035);
  const saut = (i: number): number => ((t + i * 0.9) % 3 < 0.35 ? Math.round(Math.sin((((t + i * 0.9) % 3) / 0.35) * Math.PI) * 6) : 0);
  const ec = Math.min(62, W * 0.27);
  if (gens[1]) jeux.G2.spr(x, gens[1], W / 2 - ec, by + 20 - saut(1));
  if (gens[2]) jeux.G2.spr(x, gens[2], W / 2 + ec, by + 20 - saut(2), { miroir: true });
  if (gens[0]) jeux.G2.spr(x, gens[0], W / 2, by + (H < 130 ? 14 : 4) - saut(0));
};

/** Le vestiaire, derrière la carte du joueur : les vêtements sur leur tringle, le rideau, la lumière qui balaie. */
const vestiaire = (o: Outils): Scene => (x, W, H, t) => {
  nuit(x, W, H, "#4a2414", "#1c0d10");
  x.fillStyle = "#00000038";
  for (let i = 0; i < W; i += 15) x.fillRect(i, 0, 1, H);
  const sol = Math.round(H * 0.84);
  x.fillStyle = "#150a10";
  x.fillRect(0, sol, W, H - sol);
  x.fillStyle = "#7a3b1c";
  x.fillRect(0, sol, W, 2);
  o.lueur(x, W / 2, H * 0.4, W * 0.62, "#ffc46a", 0.55);
  // La tringle et ses habits, qui se balancent quand la scène joue.
  const y = Math.round(H * 0.13);
  x.fillStyle = "#c98f12";
  x.fillRect(0, y, W, 2);
  const HABITS = ["cape-aurore", "manteau-hermine", "armure-dragon", "cape-etoilee", "cuirasse-bronze", "armure-os"];
  const n = Math.max(4, Math.floor(W / 30));
  for (let i = 0; i < n; i++) {
    const X = ((i + 0.5) * W) / n;
    x.fillStyle = "#e8d9b0";
    x.fillRect(Math.round(X), y, 1, 6);
    o.spr(x, o.vetement("haut", HABITS[i % HABITS.length]!), X, y + 5, { ay: 0, r: Math.sin(t * 2 + i) * 0.07 });
  }
  for (const k of [0, 1]) {
    for (let i = 0; i < 16; i++) {
      x.fillStyle = i % 5 === 4 ? "#5c0f1c" : i % 5 === 0 ? "#e0455a" : "#b4243a";
      const bas = H - 4 + Math.round(Math.sin(i * 0.8 + t * 1.4) * 1.5);
      x.fillRect(k ? W - 1 - i : i, 0, 1, bas);
    }
  }
  for (let i = 0; i < 16; i++) {
    const u = (t * 0.1 + o.rn(i)) % 1;
    x.globalAlpha = Math.sin(u * Math.PI) * 0.8;
    x.fillStyle = "#ffe9a8";
    x.fillRect(Math.round(20 + o.rn(i + 5) * (W - 40)), Math.round(sol - u * sol), 1, 1);
  }
  x.globalAlpha = 1;
};

/** L'image arrêtée de chaque scène : l'instant de son mouvement qui se lit le mieux. */
const IMAGE: Readonly<Record<string, number>> = { duel: 1.2, pochettes: 3.4, casino: 0, sentier: 2.6, marche: 5.5, forge: 2, loterie: 5, vitrine: 2, ensemble: 8, pari: 2, conseil: 1.8, gaulois: 0 };
/** Sur un écran tactile, sans curseur : la seule scène au milieu de l'écran joue, l'autre s'arrête. */
let quiJoue: (() => void) | null = null;

export const arrete = (): boolean => document.documentElement.classList.contains("fx-off") || matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * La toile d'une scène : ses cases font deux ou trois pixels. Au repos, elle est une image ; elle ne joue, à vingt images par
 * seconde, que sous le curseur ou au clavier (demande du pilote, 28 décembre 2026 : « ça fait une surcharge d'animations »).
 * L'hôte est l'élément `data-hote` qui la porte : la tuile, l'en-tête ou la carte du joueur.
 */
export function SceneVivante({ id, gens, enContinu = false, enGrand = false }: { id: string; gens: readonly Tenue[]; /** L'en-tête d'une partie : sa scène joue tant qu'elle est à l'écran. */ enContinu?: boolean; /** Sur l'accueil, en grand : la scène garde sa hauteur en cases, ses cases grossissent. */ enGrand?: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const boite = useRef<HTMLSpanElement>(null);
  const [carte, setCarte] = useState<{ nom: string; rarete: string; emplacement: keyof typeof OBJETS; objet: string } | null>(null);
  const cle = JSON.stringify(gens);
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    let vivant = true;
    let image = 0;
    let dernier = 0;
    // Sur l'accueil, la forge s'arrête sur l'objet fini : sa carte se lit.
    const repos = enGrand && id === "forge" ? 7 : (IMAGE[id] ?? 2);
    let temps = repos;
    let dessiner: ((x: Pinceau, W: number, H: number, t: number) => void) | null = null;
    const x = c.getContext("2d")!;
    const peindre = (): void => {
      // La loterie (trois marches) et le duel (les barres de vie) gardent leur hauteur : 150 et 108 cases au moins.
      const auHall = Math.min(c.clientWidth > 420 ? 3 : 2, id === "loterie" ? c.clientHeight / 150 : id === "duel" ? c.clientHeight / 108 : id === "gaulois" ? c.clientHeight / 78 : 3);
      // En grand, une case fait un nombre entier de points de l'écran : la toile peut dépasser un peu, elle n'est jamais étirée.
      const dp = enGrand ? devicePixelRatio || 1 : 1;
      const [l, h] = enGrand ? [c.parentElement!.clientWidth * dp, c.parentElement!.clientHeight * dp] : [c.clientWidth, c.clientHeight];
      const echelle = enGrand ? Math.max(1, Math.min(Math.round(h / (id === "loterie" ? 195 : id === "forge" ? 210 : 168)), Math.floor(l / 166))) : auHall;
      const W = Math.ceil(l / echelle);
      const H = Math.ceil(h / echelle);
      if (!W || !H || !dessiner) return;
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
        if (enGrand) {
          c.style.width = `${(W * echelle) / dp}px`;
          c.style.height = `${(H * echelle) / dp}px`;
        }
      }
      x.imageSmoothingEnabled = false;
      dessiner(x, W, H, temps);
    };
    const boucle = (ms: number): void => {
      if (arrete()) return cesser();
      image = requestAnimationFrame(boucle);
      if (ms - dernier < 48) return;
      temps += Math.min(0.1, (ms - dernier) / 1000);
      dernier = ms;
      peindre();
    };
    const hote = c.closest<HTMLElement>("[data-hote]")!;
    const jouer = (): void => {
      if (image || arrete()) return;
      hote.dataset.joue = "";
      dernier = performance.now();
      image = requestAnimationFrame(boucle);
    };
    const cesser = (): void => {
      cancelAnimationFrame(image);
      image = 0;
      delete hote.dataset.joue;
      temps = repos;
      peindre();
    };
    const auClavier = (): void => {
      if (hote.matches(":focus-visible") || hote.querySelector(":focus-visible")) jouer();
    };
    const tactile = matchMedia("(hover: none)").matches;
    const oeil = new IntersectionObserver(
      (e) => {
        if (e.at(-1)!.isIntersecting) {
          if (quiJoue !== cesser) quiJoue?.();
          quiJoue = cesser;
          jouer();
        } else if (quiJoue === cesser) {
          quiJoue = null;
          cesser();
        }
      },
      { rootMargin: "-44% 0px -44% 0px" },
    );
    // En continu : la scène s'arrête hors de l'écran, et reprend quand le bouton pause est relâché.
    let vue = false;
    const suivre = (): void => (vue ? jouer() : cesser());
    const enVue = new IntersectionObserver((e) => {
      vue = e.at(-1)!.isIntersecting;
      suivre();
    });
    const pause = new MutationObserver(() => vue && jouer());
    if (enContinu) {
      enVue.observe(hote);
      pause.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    } else if (tactile) oeil.observe(hote);
    else {
      hote.addEventListener("pointerenter", jouer);
      hote.addEventListener("pointerleave", cesser);
      hote.addEventListener("focusin", auClavier);
      hote.addEventListener("focusout", cesser);
    }
    const taille = new ResizeObserver(peindre);
    taille.observe(enGrand ? c.parentElement! : c);
    void chargerLesScenes().then(({ jeux, casino }) => {
      if (!vivant) return;
      const o = jeux.G2;
      const clan = gens.map(toileDe);
      while (clan.length < 7) clan.push(o.passant(400 + clan.length * 3));
      if (id === "casino") {
        dessiner = (y, W, H, t) => {
          // La salle entière est plus large que la tuile : la vue s'arrête à chaque jeu, puis glisse au suivant.
          const h = Math.max(H, 210);
          // Dans un en-tête bas et large, la salle garde sa taille et montre son milieu.
          const k0 = W / H > 5 ? 1 : H / h;
          const l = Math.round(W / k0);
          const v = Math.max(l, 300);
          casino.taille(v * 4, h, v);
          const s = t / 7;
          const k = Math.floor(s) % 4;
          const u = Math.max(0, (s % 1) * 7 - 5.4) / 1.6;
          const glisse = u * u * (3 - 2 * u);
          const cam = (k + (k === 3 ? -3 * glisse : glisse)) * v;
          y.save();
          y.scale(k0, k0);
          y.translate(-Math.round(cam + (v - l) / 2), k0 === 1 ? -Math.round((h - H) * 0.5) : 0);
          casino.dessiner(y, cam, t);
          y.restore();
        };
      } else if (id === "vitrine") dessiner = surLEstrade(jeux, clan);
      else if (id === "gaulois") dessiner = vestiaire(o);
      else if (id === "ensemble") dessiner = appel(o, clan);
      else if (id === "pari") dessiner = pari(o, clan.slice(1));
      else if (id === "conseil") dessiner = conseil(o, clan);
      else dessiner = jeux[{ duel: "duel", pochettes: "boosters", marche: "marche", sentier: "pass", forge: "forge", loterie: "loterie" }[id] ?? "pass"]!;
      if (id === "pochettes") {
        let n = -1;
        jeux.sortie = (s) => {
          const b = boite.current;
          if (!b) return;
          b.style.visibility = s ? "visible" : "hidden";
          if (!s) return;
          if (s.n !== n) {
            n = s.n;
            // La carte tirée est un vrai objet du jeu, dans la vraie carte. Un décor : ce tirage n'est celui de personne.
            const rarete = s.rarete;
            const tous = (Object.keys(OBJETS) as (keyof typeof OBJETS)[]).flatMap((emplacement) =>
              Object.entries(OBJETS[emplacement] as Record<string, { nom: string; rarete?: string }>).filter(([k, v]) => v.rarete === rarete && vignetteDeLObjet(emplacement, k)).map(([objet, v]) => ({ nom: v.nom, rarete, emplacement, objet })),
            );
            setCarte(tous[(n * 11 + 8) % tous.length] ?? null);
          }
          const angle = (1 - s.u) * 720;
          b.style.transform = `translate(-50%,-50%) translateY(${Math.sin(s.t * 2) * 4 + s.so * s.so * 400}px) perspective(900px) rotateY(${angle}deg) scale(${0.35 + 0.65 * (1 - (1 - s.u) ** 2)})`;
        };
      }
      if (id === "forge") {
        let vu = "";
        jeux.sortieDeForge = (s) => {
          const b = boite.current;
          if (!b) return;
          b.style.visibility = s ? "visible" : "hidden";
          if (!s) return;
          const [emplacement, objet] = s.objet as [keyof typeof OBJETS, string];
          if (vu !== objet) {
            vu = objet;
            const o = (OBJETS[emplacement] as Record<string, { nom: string }>)[objet];
            setCarte(o ? { nom: o.nom, rarete: s.rarete, emplacement, objet } : null);
          }
          const u = 1 - (1 - s.u) ** 3;
          b.style.left = `${s.X * 100}%`;
          b.style.top = `${s.Y * 100}%`;
          b.style.transform = `translate(-50%,-50%) translateY(${(1 - u) * 40 + Math.sin(s.t * 2) * 4}px) perspective(900px) rotateY(${(1 - u) * 180}deg) scale(${(0.2 + 0.8 * u) * (1 - s.so)})`;
        };
      }
      peindre();
      // Les images de décor arrivent après : une scène arrêtée se repeint une fois.
      setTimeout(() => vivant && peindre(), 900);
    });
    return () => {
      vivant = false;
      cancelAnimationFrame(image);
      oeil.disconnect();
      enVue.disconnect();
      pause.disconnect();
      if (quiJoue === cesser) quiJoue = null;
      hote.removeEventListener("pointerenter", jouer);
      hote.removeEventListener("pointerleave", cesser);
      hote.removeEventListener("focusin", auClavier);
      hote.removeEventListener("focusout", cesser);
      taille.disconnect();
    };
  }, [id, cle, enContinu, enGrand]);
  return (
    <span class="hv-scene" aria-hidden="true">
      <canvas ref={toile} />
      {(id === "pochettes" || id === "forge") && (
        <span ref={boite} class="hv-carte-tiree">
          {carte && <CarteDeCosmetique key={carte.objet} nom={carte.nom} rarete={carte.rarete} cle={cleDeLObjet(carte.emplacement, carte.objet)} dessin={vignetteDeLObjet(carte.emplacement as never, carte.objet as never)} largeur={enGrand ? (id === "forge" ? Math.round(Math.min(230, innerHeight * 0.24, innerWidth * 0.32)) : 210) : id === "forge" ? 76 : 118} />}
        </span>
      )}
    </span>
  );
}

/** Ouvre une partie du jeu depuis sa tuile. */
function ouvrirDepuis(e: MouseEvent, ouvrirLaPartie: () => void): void {
    // La scène s'agrandit jusqu'à remplir l'écran, et la partie s'ouvre dessous. Sans cette fonction du navigateur, en pause ou
    // si l'appareil demande moins d'animations, la partie s'ouvre d'un coup.
    const el = e.currentTarget as HTMLElement;
    const doc = document as Document & { startViewTransition?: (f: () => Promise<void>) => { finished: Promise<void> } };
    if (!doc.startViewTransition || arrete()) return ouvrirLaPartie();
    el.style.viewTransitionName = "partie";
    doc.startViewTransition(async () => {
      el.style.viewTransitionName = "";
      ouvrirLaPartie();
      await new Promise((r) => setTimeout(r, 60));
    });
}

/**
 * La tuile du milieu : la bannière du joueur remplit la case avec les effets de sa finition, son Gaulois et son familier
 * devant, sans le format carte (demande du pilote, 28 décembre 2026) ; toute la tuile mène au vestiaire.
 */
export function TuileDuVestiaire({ children, nom, onSelect }: { children: ComponentChildren; nom: string | null; onSelect: () => void }) {
  return (
    <div class="hv-tuile hv-moi" data-partie="gaulois">
      {children}
      {nom && <span class="hv-pseudo">{nom}</span>}
      <span class="hv-nom">
        <Px t="Vestiaire" couleur="creme" relief="cerne" muet />
      </span>
      <button type="button" class="hv-moi-ouvrir" onClick={(e) => ouvrirDepuis(e, onSelect)} data-testid="ma-carte-habiller">
        <span class="sr-only">Le vestiaire : habiller mon Gaulois</span>
      </button>
    </div>
  );
}

/** Une partie fermée le temps qu'on la refasse : sa scène joue encore, mais rien ne s'ouvre, et la case le dit. */
function TuileFermee({ p, gens }: { p: PartieDuJeu; gens: readonly Tenue[] }) {
  return (
    <div class="hv-tuile hv-fermee" data-hote data-testid={`hall-${p.id}`} data-partie={p.id}>
      <SceneVivante id={p.id} gens={gens} />
      <span class="hv-nom">
        <Px t={p.mot} couleur="creme" relief="cerne" muet />
      </span>
      <span class="hv-bientot">
        <Px t="En développement" couleur="creme" relief="cerne" muet />
      </span>
      <span class="sr-only">{p.label} : en développement</span>
    </div>
  );
}
const FERMEES: readonly string[] = ["duel"];

function Tuile({ p, gens, onSelect }: { p: PartieDuJeu; gens: readonly Tenue[]; onSelect: (id: string) => void }) {
  const attente = p.count && p.count.value > 0 ? p.count : null;
  return (
    <button type="button" class="hv-tuile" data-hote data-testid={`hall-${p.id}`} data-partie={p.id} data-attend={attente?.tone === "vif" ? "" : undefined} onClick={(e) => ouvrirDepuis(e, () => onSelect(p.id))}>
      <SceneVivante id={p.id} gens={gens} />
      <span class="hv-nom">
        <Px t={p.mot} couleur="creme" relief="cerne" muet />
      </span>
      <span class="sr-only">{p.label}</span>
      {attente && <Etiquette t={attente.text ?? String(attente.value)} ton={attente.tone === "vif" ? "rouge" : "or"} dit={`, ${attente.words}`} classe="hv-attente" />}
    </button>
  );
}

/** Le hall : les scènes des parties, autour de la carte du joueur. */
export function ScenesDuHall({ parties, gens, onSelect }: { parties: readonly PartieDuJeu[]; gens: readonly Tenue[]; onSelect: (id: string) => void }) {
  return (
    <nav class="hv-scenes" aria-label="Les parties du jeu" data-testid="hall-scenes">
      {parties.map((p) => (FERMEES.includes(p.id) ? <TuileFermee key={p.id} p={p} gens={gens} /> : <Tuile key={p.id} p={p} gens={gens} onSelect={onSelect} />))}
    </nav>
  );
}

/** L'en-tête d'une partie : la même tuile qu'au hall, en large. */
export function EnTeteDeLaPartie({ partie, gens, children }: { partie: PartieDuJeu; gens: readonly Tenue[]; children?: ComponentChildren }) {
  return (
    <div class="hv-entete" data-hote data-partie={partie.id}>
      <SceneVivante key={partie.id} id={partie.id} gens={gens} enContinu />
      <span class="hv-nom">
        <Px t={partie.mot} couleur="creme" relief="cerne" muet />
      </span>
      {children}
    </div>
  );
}
