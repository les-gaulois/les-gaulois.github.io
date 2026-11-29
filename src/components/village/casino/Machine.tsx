import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, casino as appels } from "../../../lib/compte/api";
import { gaulois, type Visage } from "../../../lib/jeu/casino-dessins";
import {
  ECLAT_DE_LA_CASE,
  MOTS_DES_FORGES,
  NOMS_DES_FORGES,
  NOMS_DES_SYMBOLES,
  chancesDeLaForge,
  rienDeLaForge,
  SOCLE,
  SONS_DE_LA_MACHINE as SM,
  TITRES_DE_LA_MACHINE,
  TONS_DE_LA_MACHINE,
  bandeDuRouleau,
  casesAMontrer,
  casesDEssai,
  crantDuLevier,
  departDuRouleau,
  dureeDuRouleau,
  emplacementsDuBac,
  entierDuDecor,
  metriques,
  mini,
  motDeLaPlaque,
  peindreLevier,
  peindreLevre,
  peindreMachine,
  peindreSocle,
  piecesDesRouleaux,
  piecesQuiTombent,
  posDuRouleau,
  stateresDuBac,
  symbole,
  type Emplacement,
  type Metriques,
} from "../../../lib/jeu/casino-machine";
import { SONS, type Roulement } from "../../../lib/jeu/casino-sons";
import { ENCRE, JETONS, OR, Toile, borne, ton, versLaToile, type ValeurDeJeton } from "../../../lib/jeu/casino-toile";
import { nombreEcrit } from "../../../lib/jeu/ecriture";
import {
  BRAISE,
  BRAISES_A_LA_FIN,
  COUPS_DE_MARTEAU,
  FORGES,
  FORGE_BLANCHE,
  FOURNAISE,
  TABLES_DES_FORGES,
  VALEURS_DES_BRAISES,
  foisDeLaForge,
  foisDeLaFournaise,
  tirerLaFournaise,
} from "../../../lib/village/casino/machine";
import type { CoupDeLaMachine, ForgeDeLaMachine, FournaiseDeLaMachine, ResultatDeLaMachine } from "../../../lib/village/contrat-casino";
import { motsDuRefus, refusDuJeton, secondesAvantLaMinute } from "../../../lib/village/ecran-casino";
import { anime, montrer, sansMouvement, useLargeurDuJeu } from "./commun";
import { useCasino, type Casino } from "./contexte";
import { PanneauDuCroupier, useCroupier, type CroupierDuJeu } from "./Croupier";
import { Mots, Peinture, Pic, pluie } from "./Pieces";
import { Pupitre, type Engagement, type Mises, type PupitreDuJeu } from "./Pupitre";

/**
 * La machine du forgeron (maquette « Le Palais d'or » de Claude Fable 5.2, validée par le pilote le 22 novembre 2026, portée
 * telle quelle) : trois rouleaux, seule la ligne du milieu paie. Le levier s'attrape et se tire (ou un clic, Entrée, Espace) ;
 * en bas, la mise part au serveur, qui tire le résultat et les neuf cases (`jouer_machine`) ; puis seulement les rouleaux
 * tournent et s'arrêtent de gauche à droite sur ces cases, avec un rebond. Les statères tombent dans le bac, la fête pour 20 et
 * 100 fois. « Voir chaque gain » : des coups d'essai, tirés dans le navigateur, qui ne coûtent ni ne rapportent rien.
 *
 * La mise est le jeton choisi au pupitre : le pupitre du commun n'a ici ni « reprendre » ni « mêmes mises » (comme dans la
 * maquette), d'où son petit double `usePupitreDeLaMachine`, qui prévient et engage comme lui.
 *
 * Depuis le 28 novembre 2026 (« plus d'adrénaline », maquette validée par le pilote : « construit ») : trois forges à choisir (chacune sa table,
 * toutes à rendement exact), la braise et la fournaise (trois braises : des coups de marteau où chaque braise qui tombe
 * reste et remet les coups à trois ; tout est tiré par le serveur avant l'animation), le marteau qui arrête les rouleaux
 * tout de suite (le tirage est déjà fait), et la forge qui chauffe sur un gros gain (la plaque dit tout de suite le vrai gain), la vraie chance dite à la fin.
 */

const REPOS: [string, string] = ["Faites vos jeux", "Tirez le levier"];
const ESSAIS: readonly ResultatDeLaMachine[] = [5, 0, 1, 2, 3, 4, -1];
const RESULTATS: readonly ResultatDeLaMachine[] = [-1, 0, 1, 2, 3, 4, 5];
/** Les trois chaleurs d'un gain : 5 fois la mise et plus, 20 et plus, 100 et plus. */
const CHALEURS: readonly (readonly [fois: number, nom: string, duree: number])[] = [
  [100, "Fer blanc", 4.2],
  [20, "Fer rouge", 2.6],
  [5, "Belle frappe", 1.3],
];
const chaleurDuGain = (fois: number): number => {
  const i = CHALEURS.findIndex(([f]) => fois >= f);
  return i < 0 ? 0 : 3 - i;
};
const CLE_DE_LA_FORGE = "gal-casino-forge";
const forgeGardee = (): ForgeDeLaMachine => {
  try {
    const f = localStorage.getItem(CLE_DE_LA_FORGE);
    if (f === "douce" || f === "vive" || f === "ardente") return f;
  } catch {
    /* le navigateur garde rien : la forge de toujours */
  }
  return "vive";
};
/** Le feu d'une case posée, la cendre d'une case vide, pendant la fournaise. */
const FEU_DE_LA_CASE = "#ff8a2e";
const CENDRE_DE_LA_CASE = "#140804";

interface Rouleau {
  bande: number[];
  n: number;
  pos: number;
  t0: number;
  duree: number;
  vit: number;
  arrete: boolean;
  sonne: boolean;
}
interface Piece {
  i: number;
  x: number;
  y: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  t: number;
  pose: boolean;
  sonne: boolean;
  vu: number;
}
interface Tour {
  id: number;
  res: ResultatDeLaMachine;
  cases: number[][];
  mise: number;
  gain: number;
  forge: ForgeDeLaMachine;
  /** La fournaise tirée avec le coup (résultat 5). */
  fournaise: FournaiseDeLaMachine | null;
  /** Le coup du serveur ; `null` pour un coup d'essai. */
  coup: CoupDeLaMachine | null;
}
/** Une des neuf cases pendant la fournaise : sa braise posée (ce qu'elle vaut), ou son petit rouleau quand elle tourne. */
interface CaseDeFeu {
  fois: number | null;
  /** La braise qui tombera à la fin de ce coup, si elle tombe ici. */
  aVenir: number | null;
  bande: number[];
  n: number;
  pos: number;
  t0: number;
  duree: number;
  arrete: boolean;
  sonne: boolean;
  /** L'heure où la braise s'est posée (sa lueur s'apaise ensuite). */
  neuve: number;
}
interface FeuEnJeu {
  f: FournaiseDeLaMachine;
  cases: CaseDeFeu[];
  /** Le prochain coup de marteau à jouer. */
  coup: number;
  reste: number;
  posees: number;
  /** La somme des braises posées, en fois la mise. */
  total: number;
  attente: number;
  phase: "allume" | "roule" | "attend" | "fin";
}
interface CompteDuGain {
  a: number;
  t0: number;
  duree: number;
  tic: number;
  /** Ce que le croupier montre une fois le compte fini (le gain, sa chance). */
  fin: () => void;
}
interface Sprites {
  fond: HTMLCanvasElement;
  levre: HTMLCanvasElement;
  case: HTMLCanvasElement;
  ombre: HTMLCanvasElement;
  cadre: HTMLCanvasElement;
  halo: HTMLCanvasElement;
  globe: HTMLCanvasElement;
  sym: HTMLCanvasElement[];
  pieces: HTMLCanvasElement[];
  leviers: Map<number, HTMLCanvasElement>;
  textes: Map<string, HTMLCanvasElement>;
}
type Mode = "repos" | "tenu" | "descend" | "bas" | "remonte";
interface Etat {
  g: Metriques | null;
  sp: Sprites | null;
  forgerons: Map<string, HTMLCanvasElement>;
  W: number;
  H: number;
  mx: number;
  avecForgeron: boolean;
  rouleaux: Rouleau[];
  lev: { t: number; v: number; mode: Mode; cran: number; y0: number; bouge: boolean; attente: number; cede: boolean; ignoreClic: number };
  enCours: boolean;
  etatJeu: "pret" | "tourne" | "fournaise" | "paie";
  tour: Tour | null;
  feu: FeuEnJeu | null;
  /** La forge qui chauffe sur un gros gain ; `affiche` : ce que dit la plaque, toujours le vrai gain. */
  compte: CompteDuGain | null;
  affiche: number;
  chaleurVue: number;
  numero: number;
  essai: ResultatDeLaMachine | null;
  vis: Visage;
  roule: Roulement | null;
  lueur: number;
  lueurCible: number;
  lueurFin: number;
  eclat: number;
  gagnantes: number[];
  saut: number;
  horloge: number;
  dernierTic: number;
  tas: Piece[];
  emplacements: Emplacement[];
  aTomber: number;
  prochaine: number;
  intervalle: number;
  total: number;
  enRoute: boolean;
  avant: number;
  stop: () => void;
  monte: boolean;
  /** Finir sans mouvement le tour en cours, si la machine est quittée avant la fin. */
  finir: (() => void) | null;
  minuteries: Set<ReturnType<typeof setTimeout>>;
}

/** Les étincelles du marteau : quelques points d'or qui jaillissent de la fenêtre des rouleaux et s'éteignent. */
function etincelles(b: HTMLElement, e: Etat): void {
  const g = e.g;
  if (!g) return;
  const x = (e.mx + g.rx + g.INW / 2) * 2;
  const y = (g.ry + 1.5 * g.CH) * 2;
  for (let i = 0; i < 10; i++) {
    const p = document.createElement("i");
    p.className = "machine-etincelle";
    const a = Math.random() * Math.PI * 2;
    const d = 40 + Math.random() * 70;
    p.style.cssText = `left:${x + (Math.random() - 0.5) * g.INW}px;top:${y}px;--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d * 0.7 - 24)}px`;
    b.appendChild(p);
    setTimeout(() => p.remove(), 800);
  }
}

const enToile = (t: Toile): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  versLaToile(c, t);
  return c;
};
const hasard = (): number => entierDuDecor(6);

function etatDeDepart(): Etat {
  // La première image : une ligne ordinaire, tirée comme un coup perdu, pour ne rien promettre.
  const c = casesDEssai(-1);
  return {
    g: null,
    sp: null,
    forgerons: new Map(),
    W: 0,
    H: 0,
    mx: 2,
    avecForgeron: false,
    rouleaux: [0, 1, 2].map((i) => ({ bande: [hasard(), ...c[i]!, hasard()], n: 0, pos: 0, t0: 0, duree: 0, vit: 0, arrete: true, sonne: true })),
    lev: { t: 0, v: 0, mode: "repos", cran: 0, y0: 0, bouge: false, attente: 0, cede: false, ignoreClic: 0 },
    enCours: false,
    etatJeu: "pret",
    tour: null,
    feu: null,
    compte: null,
    affiche: 0,
    chaleurVue: 0,
    numero: 0,
    essai: null,
    vis: "",
    roule: null,
    lueur: 0.18,
    lueurCible: 0.18,
    lueurFin: 0,
    eclat: 0,
    gagnantes: [],
    saut: 0,
    horloge: 0,
    dernierTic: 0,
    tas: [],
    emplacements: [],
    aTomber: 0,
    prochaine: 0,
    intervalle: 0.12,
    total: 0,
    enRoute: false,
    avant: 0,
    stop: () => undefined,
    monte: true,
    finir: null,
    minuteries: new Set(),
  };
}

/**
 * Le pupitre de la machine : les jetons du pupitre du commun, la mise est le jeton choisi (ou le plus gros que la bourse
 * permet). Il prévient avant d'envoyer, comme le commun (table, reste du jour, bourse), et engage la mise au serveur.
 */
function usePupitreDeLaMachine(casino: Casino, crou: CroupierDuJeu, occupe: () => { enCours: boolean; tourne: boolean }): PupitreDuJeu & { regle(): void } {
  const [jeton, setJeton] = useState<ValeurDeJeton>(20);
  const [mise, setMise] = useState(20);
  const [ferme, setFerme] = useState(false);
  const r = useRef({ jeton: 20 as ValeurDeJeton, mise: 20, ferme: false, casino, crou, occupe });
  r.current.casino = casino;
  r.current.crou = crou;
  r.current.occupe = occupe;
  const actions = useMemo(() => {
    const trop = (v: number): boolean => {
      const l = r.current.casino.limites;
      return !l.god && l.bourse !== null && v > l.bourse;
    };
    const verrou = (v: boolean): void => {
      r.current.ferme = v;
      setFerme(v);
    };
    /** La mise est le jeton choisi, ou le plus gros que la bourse permet ; rien de plus haut ne se pose. */
    const regle = (): void => {
      if (r.current.occupe().enCours) return;
      let v: number = r.current.jeton;
      if (trop(v)) {
        const b = r.current.casino.limites.bourse ?? 0;
        v = [...JETONS].reverse().find((j) => j <= b) ?? 0;
        if (v) {
          r.current.jeton = v as ValeurDeJeton;
          setJeton(v as ValeurDeJeton);
        }
      }
      r.current.mise = v;
      setMise(v);
      verrou(false);
    };
    const refus = (code: string): void => {
      SONS.refus();
      const l = r.current.casino.limites;
      const [titre, sous] = code === "rien" ? ["Faites vos jeux", (l.bourse ?? 0) < 10 ? "La bourse ne suffit pas" : "Choisissez un jeton"] : motsDuRefus(code, { reste: l.reste ?? undefined, plafond: r.current.casino.etat.plafond ?? undefined, secondes: code === "rate_limited" ? secondesAvantLaMinute() : undefined });
      if (code === "casino_plafond" || code === "delai") r.current.casino.relire();
      r.current.crou.dit(titre, sous);
    };
    return {
      regle,
      poser: (): boolean => false,
      choisir(v: ValeurDeJeton): void {
        r.current.jeton = v;
        setJeton(v);
        SONS.jeton(JETONS.indexOf(v));
        const o = r.current.occupe();
        // Pendant un tour, le croupier garde son annonce : le jeton vaut pour le tirage suivant.
        if (!o.enCours && !o.tourne) {
          if (trop(v)) r.current.crou.refus("Faites vos jeux", "La bourse ne suffit pas");
          else r.current.crou.dit(...REPOS);
        }
        regle();
      },
      annuler: (): void => undefined,
      vider: (): void => undefined,
      memes: (): void => undefined,
      verrou,
      async engager<T>(envoyer: (mises: Mises, total: number) => Promise<T>): Promise<Engagement<T>> {
        const m = r.current.mise;
        if (r.current.ferme || !m) {
          refus("rien");
          return { ok: false, code: "rien" };
        }
        const non = refusDuJeton(0, m, r.current.casino.limites);
        if (non) {
          refus(non);
          return { ok: false, code: non };
        }
        verrou(true);
        try {
          const valeur = await envoyer({ mise: m }, m);
          return { ok: true, valeur, mises: { mise: m }, total: m };
        } catch (err) {
          verrou(false);
          const code = err instanceof ServerError ? err.code : "network";
          refus(code);
          return { ok: false, code };
        }
      },
      finir: (): void => verrou(false),
    };
  }, []);
  return { mises: mise ? { mise } : {}, total: mise, jeton, dernieres: null, ferme, dernier: null, ...actions };
}

export default function LaMachine() {
  const casino = useCasino();
  const crou = useCroupier("forgeron");
  const racine = useRef<HTMLDivElement>(null);
  const salle = useRef<HTMLDivElement>(null);
  const boite = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLCanvasElement>(null);
  const levierEl = useRef<HTMLButtonElement>(null);
  const W = useLargeurDuJeu(racine);
  const k = W >= 760 ? 1.5 : 1;
  const avecForgeron = W >= 1240;
  const pret = W >= 120;
  const wRef = useRef(W);
  wRef.current = W;

  const s = useRef<Etat>(null as unknown as Etat);
  if (!s.current) s.current = etatDeDepart();
  const casinoRef = useRef(casino);
  casinoRef.current = casino;
  const crouRef = useRef(crou);
  crouRef.current = crou;

  const pup = usePupitreDeLaMachine(casino, crou, () => ({ enCours: s.current.enCours, tourne: s.current.etatJeu === "tourne" }));
  const pupRef = useRef(pup);
  pupRef.current = pup;

  const [enCours, setEnCours] = useState(false);
  const [prise, setPrise] = useState(false);
  const [sorti, setSorti] = useState<ResultatDeLaMachine | null>(null);
  const [lumiere, setLumiere] = useState<"" | "gagne" | "fete" | "feu">("");
  const [fanion, setFanion] = useState<{ texte: string; vu: boolean }>({ texte: "", vu: false });
  // La forge choisie (gardée dans ce navigateur), les coups de marteau qui restent pendant la fournaise, le marteau prêt à
  // frapper, la chaleur de la forge sur un gros gain (0 à 3).
  const [forge, setForge] = useState<ForgeDeLaMachine>(forgeGardee);
  const forgeRef = useRef(forge);
  forgeRef.current = forge;
  const [coups, setCoups] = useState<number | null>(null);
  const [frappable, setFrappable] = useState(false);
  const [chaleur, setChaleur] = useState(0);
  const chances = useMemo(() => chancesDeLaForge(forge), [forge]);
  const choisirLaForge = (f: ForgeDeLaMachine): void => {
    if (s.current.enCours || f === forgeRef.current) return;
    setForge(f);
    try {
      localStorage.setItem(CLE_DE_LA_FORGE, f);
    } catch {
      /* rien de gardé : la forge vaut pour cette visite */
    }
    SONS.jeton(FORGES.indexOf(f) * 2);
    crouRef.current.dit(`La forge ${NOMS_DES_FORGES[f].toLowerCase()}`, MOTS_DES_FORGES[f]);
  };
  // Vos tirages : les derniers résultats de ce compte, lus au serveur, puis ceux de cette visite.
  const [tours, setTours] = useState<ResultatDeLaMachine[]>(() =>
    casino.etat.parties
      .map((p) => (p.resume.jeu === "machine" ? p.resume.resultat : null))
      .filter((r): r is ResultatDeLaMachine => r !== null && RESULTATS.includes(r))
      .slice(0, 10),
  );

  const plusTard = (f: () => void, ms: number): void => {
    const e = s.current;
    const m = setTimeout(() => {
      e.minuteries.delete(m);
      if (e.monte) f();
    }, ms);
    e.minuteries.add(m);
  };

  /* ---------- Le dessin d'une image ---------- */
  const forgeron = (v: Visage): HTMLCanvasElement => {
    const e = s.current;
    let c = e.forgerons.get(v);
    if (!c) e.forgerons.set(v, (c = enToile(gaulois("forgeron", v))));
    return c;
  };
  const texte = (t: string, c: readonly [number, number, number]): HTMLCanvasElement => {
    const sp = s.current.sp!;
    const cle = t + c.join(",");
    let cv = sp.textes.get(cle);
    if (!cv) sp.textes.set(cle, (cv = enToile(motDeLaPlaque(t, c))));
    return cv;
  };
  const levier = (t: number): HTMLCanvasElement => {
    const e = s.current;
    const q = crantDuLevier(t);
    let c = e.sp!.leviers.get(q);
    if (!c) e.sp!.leviers.set(q, (c = enToile(peindreLevier(e.g!, q))));
    return c;
  };
  /** Pendant la fournaise, les neuf cases à la place des rouleaux : les braises posées et leur valeur, les cases qui tournent, la cendre. */
  const dessineLeFeu = (c: CanvasRenderingContext2D, g: Metriques, sp: Sprites, fe: FeuEnJeu, calme: boolean): void => {
    const e = s.current;
    const mise = e.tour?.mise ?? 0;
    const { CW, CH, S, SEP } = g;
    const sx = (CW - S - 2) >> 1;
    const sy = (CH - S - 2) >> 1;
    for (let i = 0; i < 3; i++) {
      const x0 = e.mx + g.rx + i * (CW + SEP);
      const y0 = g.ry;
      c.save();
      c.beginPath();
      c.rect(x0, y0, CW, 3 * CH);
      c.clip();
      for (let j = 0; j < 3; j++) {
        const k = fe.cases[i * 3 + j]!;
        const y = y0 + j * CH;
        c.drawImage(sp.case, x0, y);
        if (!k.arrete) {
          c.save();
          c.beginPath();
          c.rect(x0, y, CW, CH);
          c.clip();
          c.globalAlpha = 0.5;
          c.fillStyle = CENDRE_DE_LA_CASE;
          c.fillRect(x0, y, CW, CH);
          c.globalAlpha = 1;
          const pied = Math.floor(k.pos);
          for (let jj = pied - 1; jj <= pied + 1; jj++) if (k.bande[jj + 1] === BRAISE) c.drawImage(sp.sym[BRAISE]!, x0 + sx, y + Math.round((jj - k.pos) * CH) + sy);
          c.restore();
        } else if (k.fois !== null) {
          const age = e.horloge - k.neuve;
          c.globalAlpha = 0.32 + (calme ? 0 : 0.5 * Math.max(0, 1 - age / 0.9));
          c.fillStyle = FEU_DE_LA_CASE;
          c.fillRect(x0, y + 1, CW, CH - 2);
          c.globalAlpha = 1;
          const saut = !calme && age < 0.3 ? -Math.round(Math.sin((age / 0.3) * Math.PI) * 2) : 0;
          c.drawImage(sp.sym[BRAISE]!, x0 + sx, y + sy + saut);
          const t = nombreEcrit(k.fois * mise);
          const ombre = texte(t, ENCRE);
          const clair = texte(t, ton(OR, 7));
          const tx = x0 + ((CW - clair.width) >> 1);
          const ty = y + CH - clair.height;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const)
            c.drawImage(ombre, tx + dx, ty + dy);
          c.drawImage(clair, tx, ty);
        } else {
          c.globalAlpha = 0.62;
          c.fillStyle = CENDRE_DE_LA_CASE;
          c.fillRect(x0, y, CW, CH);
          c.globalAlpha = 1;
        }
      }
      c.drawImage(sp.ombre, x0, y0);
      c.restore();
    }
  };
  const dessine = (): void => {
    const e = s.current;
    const g = e.g;
    const sp = e.sp;
    const c = scene.current?.getContext("2d");
    if (!g || !sp || !c) return;
    const { CW, CH, SEP, S, BW, U } = g;
    const { mx, W: Wc, H } = e;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, Wc, H);
    c.drawImage(sp.fond, 0, 0);
    const calme = sansMouvement();
    if (e.feu) dessineLeFeu(c, g, sp, e.feu, calme);
    else e.rouleaux.forEach((r, i) => {
      const x0 = mx + g.rx + i * (CW + SEP);
      const y0 = g.ry;
      const sx = x0 + ((CW - S - 2) >> 1);
      const sy = (CH - S - 2) >> 1;
      c.save();
      c.beginPath();
      c.rect(x0, y0, CW, 3 * CH);
      c.clip();
      const pied = Math.floor(r.pos);
      const flou = Math.abs(r.vit) > 9;
      for (let j = pied - 1; j <= pied + 3; j++) {
        const sy0 = r.bande[j + 1];
        if (sy0 === undefined) continue;
        const sym = sp.sym[sy0]!;
        const y = y0 + Math.round((j - r.pos) * CH);
        const gagne = r.arrete && e.eclat > 0 && j === 1 && e.gagnantes.includes(i);
        c.drawImage(sp.case, x0, y);
        if (gagne) {
          c.globalAlpha = e.eclat * 0.6;
          c.fillStyle = ECLAT_DE_LA_CASE;
          c.fillRect(x0, y + 1, CW, CH - 2);
          c.globalAlpha = 1;
        }
        const dy = gagne && !calme && e.lueurFin ? Math.round(Math.sin(e.horloge * 2.4 - i * 0.8) * 1.3 * e.eclat) : 0;
        if (flou) {
          const d = Math.round(CH * 0.2);
          c.globalAlpha = 0.45;
          c.drawImage(sym, sx, y + sy - d);
          c.drawImage(sym, sx, y + sy + d);
          c.globalAlpha = 0.8;
        }
        c.drawImage(sym, sx, y + sy + dy);
        c.globalAlpha = 1;
        if (gagne) {
          c.globalAlpha = e.eclat;
          c.drawImage(sp.cadre, x0, y);
          c.globalAlpha = 1;
        }
      }
      c.drawImage(sp.ombre, x0, y0);
      c.restore();
    });
    // la plaque : la mise, ou le gain
    const tour = e.tour;
    const gagne = e.etatJeu !== "tourne" && e.etatJeu !== "fournaise" && tour !== null && tour.gain > 0 && (e.gagnantes.length > 0 || e.feu !== null);
    const mise = (e.etatJeu === "tourne" || e.etatJeu === "fournaise") && tour ? tour.mise : pupRef.current.total;
    const mot =
      e.etatJeu === "fournaise" && e.feu && tour
        ? "TOTAL " + nombreEcrit(e.feu.total * tour.mise)
        : e.compte
          ? "GAIN " + nombreEcrit(Math.round(e.affiche))
          : gagne
            ? (tour.res === 4 ? "RENDU " : "GAIN ") + nombreEcrit(tour.gain)
            : mise
              ? "MISE " + mise
              : "MISE";
    const t = texte(mot, gagne || e.compte || e.feu ? ton(OR, 7) : ton(OR, 5));
    c.drawImage(t, mx + Math.round(BW / 2 - t.width / 2), g.plq.y + ((g.plq.h - 7) >> 1));
    for (const p of e.tas) c.drawImage(sp.pieces[p.pose ? 0 : p.vu]!, mx + Math.round(p.x), Math.round(p.y));
    c.drawImage(sp.levre, mx + g.bac.x - 1, g.bac.y + g.bac.h - U(6) - 1);
    c.drawImage(levier(e.lev.t), mx + g.lev.x, g.lev.y);
    // les globes : leur lueur monte et descend lentement
    const n = Math.min(1.25, e.lueur);
    const rh = sp.halo.width / 2;
    for (const cx of [U(12), BW - 1 - U(12)]) {
      const x = mx + cx;
      const y = g.yB - U(5);
      c.globalAlpha = borne(n * 0.85);
      c.drawImage(sp.globe, x - (sp.globe.width >> 1), y - (sp.globe.height >> 1));
      c.globalAlpha = borne(0.15 + n * 0.7);
      c.drawImage(sp.halo, x - rh, y - rh);
    }
    c.globalAlpha = 1;
    if (e.avecForgeron) {
      let dy = 0;
      if (e.saut && e.horloge >= e.saut) {
        const u = (e.horloge - e.saut) / 0.5;
        if (u < 1) dy = -Math.round(Math.sin(u * Math.PI) * 8);
        else if (tour && tour.res >= 0 && tour.res <= 1 && u > 1.6 && u < 2.6) dy = -Math.round(Math.sin((u - 1.6) * Math.PI) * 6);
      }
      const f = forgeron(e.vis);
      c.drawImage(f, 1 + ((46 - f.width) >> 1), H - SOCLE - 2 - f.height + 2 + dy);
    }
  };

  /* ---------- La boucle : celle du commun, qui s'arrête dès que plus rien ne bouge ---------- */
  const reveiller = (): void => {
    const e = s.current;
    if (e.enRoute) return void dessine();
    e.enRoute = true;
    e.avant = 0;
    e.stop = anime((t) => {
      const dt = Math.min(0.05, e.avant ? (t - e.avant) / 1000 : 0.016);
      e.avant = t;
      const bouge = pas(dt);
      dessine();
      if (!bouge || !e.monte) {
        e.enRoute = false;
        e.avant = 0;
        return false;
      }
    });
  };

  /* ---------- Le levier : on l'attrape, il résiste, il cède, il remonte en ressort ---------- */
  const pasDuLevier = (dt: number): boolean => {
    const lev = s.current.lev;
    if (lev.mode === "tenu") return true;
    if (lev.mode === "descend") {
      lev.t = Math.min(1, lev.t + (dt / 0.11) * (1.05 - lev.t * 0.2));
      const cran = Math.floor(lev.t * 7);
      if (cran > lev.cran) {
        lev.cran = cran;
        SM.cliquet(cran);
      }
      if (lev.t >= 1) {
        lev.t = 1;
        lev.mode = "bas";
        lev.attente = 0.14;
        SM.declic();
        void declenche();
      }
      return true;
    }
    if (lev.mode === "bas") {
      lev.attente -= dt;
      if (lev.attente <= 0) {
        lev.mode = "remonte";
        lev.v = 0;
      }
      return true;
    }
    if (lev.mode === "remonte") {
      // un ressort, un peu trop fort : il dépasse, cogne, se pose
      lev.v += (-210 * lev.t - 13 * lev.v) * dt;
      lev.t += lev.v * dt;
      if (lev.t < -0.045) {
        lev.t = -0.045;
        if (lev.v < -0.6) SM.retour();
        lev.v = Math.abs(lev.v) * 0.28;
      }
      if (Math.abs(lev.t) < 0.004 && Math.abs(lev.v) < 0.05) {
        lev.t = 0;
        lev.v = 0;
        lev.mode = "repos";
        lev.cran = 0;
        return false;
      }
      return true;
    }
    return false;
  };
  /** Au clic, au clavier, au bouton d'or : la machine tire le levier elle-même. */
  const tirerLeLevier = (): void => {
    const e = s.current;
    const lev = e.lev;
    if (e.enCours || (lev.mode !== "repos" && lev.mode !== "remonte")) return;
    if (sansMouvement()) {
      SM.declic();
      void declenche();
      return;
    }
    lev.mode = "descend";
    lev.cran = Math.floor(Math.max(0, lev.t) * 7);
    reveiller();
  };
  const tirerRef = useRef(tirerLeLevier);
  tirerRef.current = tirerLeLevier;

  /**
   * Le marteau : pendant que ça tourne, un coup arrête tout de suite les rouleaux (ou les cases de la fournaise), l'un après
   * l'autre, sur les cases déjà tirées par le serveur ; pendant que le gain monte, il le pose d'un coup. Rien ne change au
   * tirage : seulement le temps qu'on attend.
   */
  const frapper = (): void => {
    const e = s.current;
    if (sansMouvement()) return;
    let n = 0;
    const presser = (r: { arrete: boolean; t0: number; duree: number }): void => {
      if (r.arrete || e.horloge - r.t0 >= r.duree - n * 0.07) return;
      r.t0 = e.horloge + n * 0.07 - r.duree;
      n++;
    };
    if (e.etatJeu === "tourne") e.rouleaux.forEach(presser);
    else if (e.etatJeu === "fournaise" && e.feu?.phase === "roule") e.feu.cases.forEach(presser);
    else if (e.compte) {
      e.compte.t0 = e.horloge - e.compte.duree;
      return void reveiller();
    }
    if (!n) return;
    SM.marteau();
    const b = boite.current;
    if (b) {
      b.classList.remove("machine-frappe");
      void b.offsetWidth;
      b.classList.add("machine-frappe");
      etincelles(b, e);
    }
    reveiller();
  };
  const frapperRef = useRef(frapper);
  frapperRef.current = frapper;

  /* ---------- La partie ---------- */
  /** Efface les marques du coup d'avant. */
  const nettoyer = (): void => {
    const e = s.current;
    setSorti(null);
    crouRef.current.efface();
    e.vis = "";
    setLumiere("");
    setFanion((f) => ({ ...f, vu: false }));
    for (const c of boite.current?.querySelectorAll(".cas-pluie") ?? []) c.remove();
    e.gagnantes = [];
    e.eclat = 0;
    e.lueurFin = 0;
    e.tas.length = 0;
    e.aTomber = 0;
    e.saut = 0;
    e.etatJeu = "pret";
    e.feu = null;
    e.compte = null;
    e.affiche = 0;
    setCoups(null);
    setChaleur(0);
  };
  const poserLesRouleaux = (): void => {
    const e = s.current;
    const tour = e.tour;
    if (!tour) return;
    e.rouleaux.forEach((r, i) => {
      r.bande = [hasard(), ...tour.cases[i]!, hasard()];
      r.n = 0;
      r.pos = 0;
      r.vit = 0;
      r.arrete = true;
      r.sonne = true;
    });
    e.roule?.fin();
    e.roule = null;
  };

  /** Le levier est en bas : la mise est prise, LE TIRAGE est fait par le serveur, puis seulement les rouleaux partent. */
  async function declenche(): Promise<void> {
    const e = s.current;
    if (e.enCours) return;
    e.enCours = true;
    setEnCours(true);
    const essaiRes = e.essai;
    e.essai = null;
    const cr = crouRef.current;
    let tour: Tour;
    const forgeDuTour = forgeRef.current;
    if (essaiRes === null) {
      const pris = await pupRef.current.engager((_m, total) => appels.machine(total, forgeDuTour));
      if (!pris.ok) {
        e.enCours = false;
        setEnCours(false);
        pupRef.current.regle();
        return;
      }
      const coup = pris.valeur;
      // La machine a été quittée pendant que le serveur répondait : le tour se finit sans un son ni un mouvement.
      if (!e.monte) {
        casinoRef.current.finDeTour({ coup, muet: true });
        return;
      }
      casinoRef.current.prendreLaMise(coup);
      const res: ResultatDeLaMachine = RESULTATS.includes(coup.resultat) ? coup.resultat : -1;
      const cases = casesAMontrer(res, coup.cases);
      // La fournaise vient du serveur ; s'il n'en envoie pas pour une fournaise (jamais), l'écran n'en montre aucune.
      const fournaise = res === FOURNAISE && coup.fournaise && foisDeLaFournaise(coup.fournaise) * coup.mise === coup.rendu ? coup.fournaise : null;
      tour = { id: ++e.numero, res, cases, mise: coup.mise, gain: coup.rendu, forge: coup.forge ?? forgeDuTour, fournaise, coup };
      e.finir = () => {
        e.finir = null;
        casinoRef.current.finDeTour({ coup, muet: true });
      };
    } else {
      // Un coup d'essai : rien ne part au serveur, rien n'est compté.
      pupRef.current.verrou(true);
      const mise = pupRef.current.total || pupRef.current.jeton;
      const cases = casesDEssai(essaiRes);
      const fournaise = essaiRes === FOURNAISE ? tirerLaFournaise(cases, entierDuDecor) : null;
      const gain = mise * (fournaise ? foisDeLaFournaise(fournaise) : foisDeLaForge(forgeDuTour, essaiRes));
      tour = { id: ++e.numero, res: essaiRes, cases, mise, gain, forge: forgeDuTour, fournaise, coup: null };
    }
    nettoyer();
    e.tour = tour;
    e.etatJeu = "tourne";
    e.lueurCible = 0.3;
    cr.dit("Rien ne va plus", sansMouvement() ? (tour.coup ? "Les rouleaux tournent" : "Coup d'essai") : "Frappez pour arrêter");
    if (!sansMouvement()) setFrappable(true);
    cr.visage("Lance");
    e.vis = "Lance";
    if (wRef.current < 1240) montrer(salle.current);
    if (sansMouvement()) {
      poserLesRouleaux();
      SM.clonc(2);
      plusTard(conclure, 350);
      return void reveiller();
    }
    e.rouleaux.forEach((r, i) => {
      const vus = r.bande.slice(1, 4);
      const b = bandeDuRouleau(i, tour.cases[i]!, vus, hasard);
      r.bande = b.bande;
      r.n = b.n;
      r.pos = b.n;
      r.t0 = e.horloge + departDuRouleau(i);
      r.duree = dureeDuRouleau(i);
      r.arrete = false;
      r.sonne = false;
      r.vit = 0;
    });
    SONS.lance();
    e.roule = SONS.roulement(330, 1.1, 0.05);
    reveiller();
  }

  /** Les rouleaux sont arrêtés : la fournaise s'allume s'il y a trois braises, sinon le tour se paie. */
  function conclure(): void {
    const e = s.current;
    if (e.etatJeu !== "tourne" || !e.tour) return;
    setFrappable(false);
    if (e.tour.res === FOURNAISE && e.tour.fournaise) return allumerLaFournaise(e.tour.fournaise);
    payer();
  }

  /* ---------- La fournaise : les trois braises restent, les six autres cases tournent à chaque coup de marteau ---------- */
  const caseVide = (): CaseDeFeu => ({ fois: null, aVenir: null, bande: [], n: 0, pos: 0, t0: 0, duree: 0, arrete: true, sonne: true, neuve: 0 });
  /** Le décor des petits rouleaux de la fournaise : une braise une fois sur trois, sinon la cendre ; jamais le résultat. */
  const decorDuFeu = (): number => (entierDuDecor(3) ? -1 : BRAISE);
  function allumerLaFournaise(f: FournaiseDeLaMachine): void {
    const e = s.current;
    const cr = crouRef.current;
    const cases = Array.from({ length: 9 }, caseVide);
    const fe: FeuEnJeu = { f, cases, coup: 0, reste: COUPS_DE_MARTEAU, posees: 0, total: 0, attente: 0, phase: "allume" };
    for (const b of f.braises.slice(0, 3)) {
      const k = cases[b.case]!;
      k.fois = b.fois;
      k.neuve = e.horloge + fe.posees * 0.25;
      fe.total += b.fois;
      fe.posees++;
    }
    e.feu = fe;
    e.etatJeu = "fournaise";
    if (sansMouvement()) {
      // Sans mouvement : la fournaise se pose finie, d'un coup.
      for (const b of f.braises.slice(3)) {
        cases[b.case]!.fois = b.fois;
        fe.total += b.fois;
      }
      fe.posees = f.braises.length;
      fe.coup = f.coups.length;
      return payer();
    }
    SM.soufflet();
    setLumiere("feu");
    setFanion({ texte: "La fournaise", vu: true });
    setCoups(fe.reste);
    cr.dit("La fournaise s'allume", "Chaque braise reste et rend ce qu'elle porte");
    cr.visage("Bee");
    e.vis = "Bee";
    e.lueurCible = 0.9;
    fe.attente = e.horloge + 2.2;
    reveiller();
  }
  /** Un coup de marteau : les cases vides tournent toutes de la même façon, qu'une braise y tombe ou non. */
  function lancerUnCoup(): void {
    const e = s.current;
    const fe = e.feu!;
    if (fe.coup >= fe.f.coups.length) return void (fe.phase = "fin");
    if (fe.coup === 0) setFanion((x) => ({ ...x, vu: false }));
    const tombe = fe.f.coups[fe.coup]!;
    const valeurs = new Map(tombe.map((c, i) => [c, fe.f.braises[fe.posees + i]!.fois]));
    let ordre = 0;
    fe.cases.forEach((k, c) => {
      if (k.fois !== null) return;
      const ici = valeurs.get(c);
      k.aVenir = ici ?? null;
      k.n = 7 + ordre;
      // Au-dessus et au-dessous de l'arrivée, la cendre : rien ne dépasse au rebond, aucune braise « tout près » d'une case vide.
      k.bande = [-1, ici === undefined ? -1 : BRAISE, -1, ...Array.from({ length: k.n - 2 }, decorDuFeu), -1, -1];
      k.pos = k.n;
      k.t0 = e.horloge + 0.08 + ordre * 0.07;
      k.duree = 0.62 + ordre * 0.05;
      k.arrete = false;
      k.sonne = false;
      ordre++;
    });
    fe.phase = "roule";
    SM.marteau();
    setFrappable(true);
  }
  function finirLeCoup(): void {
    const e = s.current;
    const fe = e.feu!;
    const cr = crouRef.current;
    const tombe = fe.f.coups[fe.coup]!;
    fe.coup++;
    setFrappable(false);
    if (tombe.length) {
      fe.reste = COUPS_DE_MARTEAU;
      cr.dit(tombe.length > 1 ? `${tombe.length} braises tombent` : "Une braise tombe", "Les coups repartent à trois");
      cr.visage("Joie");
    } else {
      fe.reste--;
      SM.coupVide(fe.reste);
      cr.dit(fe.reste ? `Encore ${fe.reste} coup${fe.reste > 1 ? "s" : ""}` : "Le feu retombe", fe.reste ? "de marteau" : "");
    }
    setCoups(fe.reste);
    if (fe.coup >= fe.f.coups.length) {
      fe.phase = "fin";
      fe.attente = e.horloge + 0.8;
    } else {
      fe.phase = "attend";
      fe.attente = e.horloge + 0.55;
    }
  }
  function pasDuFeu(): void {
    const e = s.current;
    const fe = e.feu!;
    if (sansMouvement()) {
      // la pause arrive en pleine fournaise : elle se pose finie
      for (const b of fe.f.braises.slice(fe.posees)) {
        const k = fe.cases[b.case]!;
        k.fois = b.fois;
        k.aVenir = null;
        k.arrete = true;
        fe.total += b.fois;
      }
      fe.posees = fe.f.braises.length;
      for (const k of fe.cases) k.arrete = true;
      fe.coup = fe.f.coups.length;
      setCoups(null);
      return payer();
    }
    if (fe.phase === "allume" || fe.phase === "attend") {
      if (e.horloge >= fe.attente) lancerUnCoup();
      return;
    }
    if (fe.phase === "fin") {
      if (e.horloge >= fe.attente) {
        setCoups(null);
        payer();
      }
      return;
    }
    let tous = true;
    for (const k of fe.cases) {
      if (k.arrete) continue;
      const p = posDuRouleau(k.n, k.duree, e.horloge - k.t0);
      k.pos = p.pos;
      if (p.cogne && !k.sonne) {
        k.sonne = true;
        if (k.aVenir !== null) {
          k.fois = k.aVenir;
          k.aVenir = null;
          k.neuve = e.horloge;
          fe.total += k.fois;
          fe.posees++;
          SM.braise(fe.posees);
        } else SONS.cloison(0.012);
      }
      if (p.arrete) k.arrete = true;
      else tous = false;
    }
    if (tous) finirLeCoup();
  }

  /*
   * ---------- La forge qui chauffe : la plaque dit le vrai gain dès le début (un chiffre animé ne montre jamais que sa vraie
   * valeur, docs/design/46), seules la chaleur et ses noms montent jusqu'à celle du gain, avec le son ----------
   */
  function pasDuCompte(): void {
    const e = s.current;
    const ct = e.compte!;
    const tour = e.tour;
    const u = borne((e.horloge - ct.t0) / ct.duree);
    const v = 1 - Math.pow(1 - u, 2.2);
    e.affiche = ct.a;
    if (e.horloge - ct.tic > 0.07 && u < 1) {
      ct.tic = e.horloge;
      SM.compte(v);
    }
    const finale = tour && tour.mise ? chaleurDuGain(ct.a / tour.mise) : 0;
    const ch = Math.min(finale, 1 + Math.floor(v * finale));
    if (ch > e.chaleurVue) {
      e.chaleurVue = ch;
      setChaleur(ch);
      setFanion({ texte: CHALEURS[3 - ch]![1], vu: true });
      if (ch > 1) SM.braise(3 + ch * 2);
    }
    e.lueurCible = 0.4 + 0.8 * v * (ch / 3 + 0.2);
    if (u >= 1) {
      e.compte = null;
      ct.fin();
      setFrappable(false);
      if (tour) {
        const id = tour.id;
        plusTard(() => {
          if (s.current.numero === id) setFanion((f) => ({ ...f, vu: false }));
        }, 2600);
      }
    }
  }

  /** Le tour se paie : le croupier, la plaque (le vrai gain ; la forge chauffe dès 5 fois la mise), le bac, la fête. */
  function payer(): void {
    const e = s.current;
    if ((e.etatJeu !== "tourne" && e.etatJeu !== "fournaise") || !e.tour) return;
    const tour = e.tour;
    const { res, mise, gain, coup, id, forge: f } = tour;
    const calme = sansMouvement();
    const cr = crouRef.current;
    const fois = mise ? gain / mise : 0;
    const ch = chaleurDuGain(fois);
    e.etatJeu = "paie";
    e.finir = null;
    setFrappable(false);
    // La fin du tour : la barre reçoit le solde du serveur ; la machine a ses sons à elle.
    if (coup) casinoRef.current.finDeTour({ coup, muet: true });
    SM.fin(fois >= 100 ? 0 : fois >= 20 ? 1 : fois >= 5 ? 2 : fois >= 2 ? 3 : fois > 0 ? 4 : -1);
    const ESSAI = "Coup d'essai";
    const chance = res === FOURNAISE ? `La fournaise : ${chancesDeLaForge(f)[5]}` : res >= 0 ? `Chance de ce tirage : ${chancesDeLaForge(f)[res]}` : undefined;
    const NOTE = coup ? chance : "Rien n'est compté";
    if (res < 0) {
      cr.dit("Pas de trio", coup ? "" : ESSAI);
      cr.resultat({ signe: "", rendu: gain, mise, note: coup ? undefined : NOTE });
      e.vis = "Clin";
      e.lueurCible = 0.18;
    } else {
      const titre = res === FOURNAISE && tour.fournaise?.blanche ? "La forge blanche" : TITRES_DE_LA_MACHINE[res]!;
      // Quand la forge chauffe, le croupier ne dit le gain qu'à la fin (la plaque, elle, le montre tout de suite).
      const annonce = (): void => {
        cr.dit(titre, coup ? `${res === 4 ? "Mise rendue" : "Rendu"} : ${nombreEcrit(gain)} statères` : ESSAI);
        cr.resultat({ signe: fois === 1 ? "" : String(fois), ton: TONS_DE_LA_MACHINE[res], rendu: gain, mise, note: NOTE });
      };
      if (ch && !calme) cr.dit(titre, "Le feu monte");
      else annonce();
      e.vis = ch >= 2 ? "Bee" : "Joie";
      e.gagnantes = res === FOURNAISE ? [] : res === 4 ? [0] : [0, 1, 2];
      setSorti(res);
      e.lueurCible = [0.45, 0.8, 1, 1.2][ch]! + (fois >= 2 && ch === 0 ? 0.17 : 0);
      const duree = [fois >= 2 ? 2.8 : 2.2, 3.6, 7, 10][ch]!;
      e.lueurFin = e.horloge + duree + (ch && !calme ? CHALEURS[3 - ch]![2] : 0);
      setLumiere(ch >= 2 ? "fete" : "gagne");
      plusTard(
        () => {
          if (s.current.numero === id) setLumiere("");
        },
        (e.lueurFin - e.horloge) * 1000,
      );
      e.total = stateresDuBac(gain, e.emplacements.length); // jamais plus de pièces que de dizaines gagnées
      if (calme) {
        e.eclat = 1;
        e.lueur = e.lueurCible;
        setChaleur(ch);
        if (ch) setFanion({ texte: CHALEURS[3 - ch]![1], vu: true });
        for (let i = 0; i < e.total; i++) poserPiece(i);
      } else {
        const retard = ch >= 3 ? 0.9 : ch >= 2 ? 0.65 : 0.25;
        e.aTomber = e.total;
        e.intervalle = borne((2.6 + (ch ? CHALEURS[3 - ch]![2] : 0)) / e.total, 0.07, 0.2);
        e.prochaine = e.horloge + retard;
        e.saut = e.horloge + 0.1;
        if (ch) {
          // la plaque dit le vrai gain, la forge chauffe à mesure jusqu'à sa chaleur
          e.chaleurVue = 0;
          e.affiche = gain;
          e.compte = { a: gain, t0: e.horloge + 0.2, duree: CHALEURS[3 - ch]![2], tic: 0, fin: annonce };
          setFrappable(true);
        }
        if (ch >= 2) {
          // la fête des 20 fois et plus
          const n = e.g && e.g.k > 1 ? 16 : 10;
          pluie(boite.current, n);
          if (ch >= 3)
            plusTard(() => {
              if (s.current.numero === id) pluie(boite.current, n);
            }, 2700);
        }
      }
    }
    cr.visage(e.vis);
    if (coup) {
      setTours((t) => [res, ...t].slice(0, 10));
      pupRef.current.finir();
    }
    e.enCours = false;
    setEnCours(false);
    pupRef.current.regle();
    reveiller();
  }

  const poserPiece = (i: number): void => {
    const e = s.current;
    const p = e.emplacements[i % e.emplacements.length]!;
    e.tas.push({ i, x: p.x, y: p.y, x0: p.x, y0: p.y, cx: p.x, cy: p.y, t: 1, pose: true, sonne: true, vu: 0 });
  };
  const lacherPiece = (i: number): void => {
    const e = s.current;
    const g = e.g!;
    const p = e.emplacements[i % e.emplacements.length]!;
    const x0 = g.BW / 2 - 7 + (Math.random() * 2 - 1) * g.U(14);
    const y0 = g.bac.y - 2;
    e.tas.push({ i, x: x0, y: y0, x0, y0, cx: p.x, cy: p.y, t: 0, pose: false, sonne: false, vu: 0 });
  };

  /** Une image : le levier, les rouleaux, les pièces, les lueurs. Rend vrai tant que quelque chose bouge. */
  function pas(dt: number): boolean {
    const e = s.current;
    let bouge = pasDuLevier(dt);
    e.horloge += dt;
    const der = e.rouleaux[2]!;
    if (e.etatJeu === "tourne" && e.tour && !der.arrete) {
      bouge = true;
      if (sansMouvement()) {
        // la pause arrive en plein tour : on pose le résultat
        poserLesRouleaux();
        SM.clonc(2);
        conclure();
        return true;
      }
      let finis = 0;
      e.rouleaux.forEach((r, i) => {
        if (r.arrete) {
          finis++;
          return;
        }
        const avantPos = r.pos;
        const p = posDuRouleau(r.n, r.duree, e.horloge - r.t0);
        r.pos = p.pos;
        if (p.cogne && !r.sonne) {
          r.sonne = true;
          SM.clonc(i);
          if (e.roule) {
            if (i === 2) {
              e.roule.fin();
              e.roule = null;
            } else e.roule.regle([0.035, 0.02][i]!, 300 - i * 40);
          }
        }
        if (p.arrete) {
          r.arrete = true;
          finis++;
        }
        r.vit = dt > 0 ? (avantPos - r.pos) / dt : 0;
        // les dernières cases passent une à une
        if (i === 2 && r.vit > 0.5 && r.vit < 9 && Math.floor(avantPos) !== Math.floor(r.pos) && e.horloge - e.dernierTic > 0.07) {
          SONS.cloison(0.014);
          e.dernierTic = e.horloge;
        }
      });
      if (finis === 3) {
        for (const r of e.rouleaux) r.vit = 0;
        conclure();
      }
    }
    if (e.etatJeu === "fournaise" && e.feu) {
      bouge = true;
      pasDuFeu();
    }
    if (e.compte) {
      bouge = true;
      pasDuCompte();
    }
    if (e.feu && !sansMouvement() && e.feu.cases.some((k) => k.fois !== null && e.horloge - k.neuve < 1)) bouge = true;
    // les statères tombent un à un dans le bac
    if (e.aTomber > 0 && e.horloge >= e.prochaine) {
      lacherPiece(e.total - e.aTomber);
      e.aTomber--;
      e.prochaine = e.horloge + e.intervalle;
    }
    for (const p of e.tas) {
      if (p.pose) continue;
      bouge = true;
      p.t += dt;
      const chute = 0.22;
      const u = p.t / chute;
      if (u < 1) {
        p.x = p.x0 + (p.cx - p.x0) * u;
        p.y = p.y0 + (p.cy - p.y0) * u * u;
        p.vu = Math.floor(p.t * 22) % 3;
      } else {
        const v = (p.t - chute) / 0.16;
        if (!p.sonne) {
          p.sonne = true;
          SONS.piece(0, p.i);
        }
        if (v >= 1) {
          p.x = p.cx;
          p.y = p.cy;
          p.pose = true;
        } else {
          p.x = p.cx;
          p.y = p.cy - Math.sin(v * Math.PI) * 3;
          p.vu = 0;
        }
      }
    }
    if (e.aTomber > 0) bouge = true;
    if (e.etatJeu === "paie" && e.aTomber === 0 && e.tas.every((p) => p.pose)) e.etatJeu = "pret";
    // la lumière monte et descend lentement
    if (e.lueurFin && e.horloge > e.lueurFin) {
      e.lueurFin = 0;
      e.lueurCible = 0.18;
    }
    e.lueur += (e.lueurCible - e.lueur) * (1 - Math.exp(-dt / 0.6));
    if (Math.abs(e.lueurCible - e.lueur) > 0.01) bouge = true;
    else e.lueur = e.lueurCible;
    const ec = e.gagnantes.length && e.etatJeu !== "tourne" ? 1 : 0;
    if (Math.abs(ec - e.eclat) > 0.002) {
      e.eclat += (ec - e.eclat) * (1 - Math.exp(-dt / 0.4));
      bouge = true;
    } else e.eclat = ec;
    if (e.saut && e.horloge - e.saut < 1.4) bouge = true;
    if (e.gagnantes.length && e.lueurFin && !sansMouvement()) bouge = true; // les symboles gagnants se balancent doucement
    return bouge;
  }

  /* ---------- La machine à sa taille : peinte une fois, à 2 pixels par point ---------- */
  useLayoutEffect(() => {
    const e = s.current;
    const cv = scene.current;
    if (!pret || !cv) return;
    const g = metriques(k);
    const mx = avecForgeron ? 50 : 2;
    let Wc = mx + g.BW + g.lev.w + 1;
    Wc += Wc % 2;
    const fond = new Toile(Wc, g.MH);
    // la table peinte sur la machine dit les gains de la forge choisie
    fond.pose(peindreMachine(g, TABLES_DES_FORGES[forge].fois), mx, 0);
    if (avecForgeron) fond.pose(peindreSocle(SOCLE), 0, g.MH - SOCLE - 2);
    const p = piecesDesRouleaux(g);
    Object.assign(e, { g, mx, W: Wc, H: g.MH, avecForgeron });
    e.sp = {
      fond: enToile(fond),
      levre: enToile(peindreLevre(g)),
      case: enToile(p.case),
      ombre: enToile(p.ombre),
      cadre: enToile(p.cadre),
      halo: enToile(p.halo),
      globe: enToile(p.globe),
      sym: [0, 1, 2, 3, 4, 5].map((i) => enToile(symbole(i, g.S))),
      pieces: piecesQuiTombent().map(enToile),
      leviers: new Map(),
      textes: new Map(),
    };
    cv.width = Wc;
    cv.height = g.MH;
    cv.style.width = Wc * 2 + "px";
    cv.style.height = g.MH * 2 + "px";
    const b = boite.current;
    if (b) {
      b.style.setProperty("--dr", Wc * 2 + "px");
      b.style.setProperty("--hx", (mx + g.BW / 2) * 2 + "px");
      b.style.setProperty("--fx", mx * 2 + "px");
      b.style.setProperty("--fw", g.BW * 2 + "px");
      b.style.setProperty("--ty", g.tab.y * 2 + "px");
      b.style.setProperty("--th", g.tab.h * 2 + "px");
    }
    salle.current?.style.setProperty("--dr", Wc * 2 + "px");
    const l = levierEl.current;
    if (l) l.style.cssText = `left:${(mx + g.BW - g.U(3)) * 2}px;top:${(g.lev.y - 2) * 2}px;width:${(Wc - mx - g.BW + g.U(3)) * 2}px;height:${(g.lev.h + 4) * 2}px`;
    e.emplacements = emplacementsDuBac(g);
    for (const pc of e.tas) {
      const pl = e.emplacements[pc.i % e.emplacements.length]!;
      pc.x = pc.cx = pl.x;
      pc.y = pc.cy = pl.y;
      pc.pose = true;
    }
    reveiller();
  }, [pret, k, avecForgeron, forge]);

  useEffect(() => {
    crou.dit(...REPOS);
  }, []);
  // La bourse change : la mise suit (jamais plus que ce qu'elle permet).
  useEffect(() => {
    pup.regle();
  }, [casino.bourse]);
  useEffect(() => {
    dessine();
  }, [pup.total]);
  // Espace ou Entrée, quand rien d'autre n'a le focus : la machine tire le levier.
  useEffect(() => {
    const touche = (ev: KeyboardEvent): void => {
      if ((ev.key === " " || ev.key === "Enter") && (ev.target === document.body || ev.target === document.documentElement)) {
        ev.preventDefault();
        if (ev.repeat) return;
        const e = s.current;
        if (e.etatJeu === "tourne" || e.etatJeu === "fournaise" || e.compte) frapperRef.current();
        else tirerRef.current();
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, []);
  useEffect(
    () => () => {
      // On quitte la machine en plein tour : le tour se finit sans mouvement (la bourse reçoit son solde, la partie s'inscrit).
      const e = s.current;
      e.monte = false;
      e.stop();
      e.roule?.fin();
      e.roule = null;
      for (const m of e.minuteries) clearTimeout(m);
      e.minuteries.clear();
      e.finir?.();
    },
    [],
  );

  /* ---------- Le levier sous la main ---------- */
  const surPrise = (ev: PointerEvent): void => {
    const e = s.current;
    const lev = e.lev;
    if (ev.button > 0 || e.enCours || sansMouvement() || (lev.mode !== "repos" && lev.mode !== "remonte") || !e.g) return;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    lev.mode = "tenu";
    lev.y0 = ev.clientY - (Math.max(0, lev.t) * 4 * e.g.L) / 0.62;
    lev.bouge = false;
    lev.cran = 0;
    lev.t = Math.max(0, lev.t);
    setPrise(true);
    SM.prise();
    reveiller();
  };
  const surTire = (ev: PointerEvent): void => {
    const e = s.current;
    const lev = e.lev;
    if (lev.mode !== "tenu" || !e.g) return;
    const brut = (ev.clientY - lev.y0) / (4 * e.g.L); // la course du pommeau : 2 L points, 4 L pixels
    if (Math.abs(ev.clientY - lev.y0) > 4) lev.bouge = true;
    lev.t = borne(brut * 0.62, 0, 0.5); // il résiste : il suit la main de loin
    const cran = Math.floor(lev.t * 7);
    if (cran > lev.cran) SM.cliquet(cran);
    lev.cran = cran;
    if (brut >= 0.68) {
      // il cède
      setPrise(false);
      lev.mode = "descend";
      lev.cede = true;
    }
    reveiller();
  };
  const surLache = (): void => {
    const lev = s.current.lev;
    if (lev.cede) {
      lev.cede = false;
      lev.ignoreClic = performance.now();
    }
    if (lev.mode !== "tenu") return;
    setPrise(false);
    if (lev.bouge) {
      lev.mode = "remonte";
      lev.v = 0;
      SM.lache();
      lev.ignoreClic = performance.now();
    } else lev.mode = "repos";
    reveiller();
  };
  const surClic = (): void => {
    const lev = s.current.lev;
    if (lev.ignoreClic && performance.now() - lev.ignoreClic < 400) return;
    if (lev.mode === "descend" || lev.mode === "bas") return;
    tirerLeLevier();
  };
  const essayer = (r: ResultatDeLaMachine): void => {
    const e = s.current;
    if (e.enCours || (e.lev.mode !== "repos" && e.lev.mode !== "remonte")) return;
    e.essai = r;
    montrer(salle.current);
    tirerLeLevier();
  };

  /* ---------- Autour de la machine : la table des gains sur le feutre, les derniers tirages, les coups d'essai ---------- */
  const sym24 = useMemo(() => [0, 1, 2, 3, 4, 5, -1].map((i) => symbole(i, 24)), []);
  const t24 = (i: number): Toile => sym24[i < 0 ? 6 : i]!;
  const v = pup.total;
  const table = TABLES_DES_FORGES[forge];
  const g = s.current.g;
  const fenetre = g ? `left:${(s.current.mx + g.cad.x) * 2}px;top:${g.cad.y * 2}px;width:${g.cad.w * 2}px;height:${g.cad.h * 2}px` : "";
  const fournaiseMoyenne = BRAISES_A_LA_FIN.reduce((a, [k, n]) => a + k * n, 0) / 100;
  const braiseMoyenne = VALEURS_DES_BRAISES.reduce((a, [f, n]) => a + f * n, 0) / 100;

  return (
    <div class="cas-jeu machine-jeu" ref={racine}>
      <div class="machine-salle" ref={salle}>
        <section class="machine-cote" aria-label="La machine">
          <div class={`machine-boite ${lumiere ? "machine-gagne" : ""} ${lumiere === "fete" ? "machine-fete" : ""} ${lumiere === "feu" ? "machine-feu" : ""}`} data-forge={forge} data-chaleur={chaleur || undefined} ref={boite}>
            <i class="machine-halo" />
            <canvas ref={scene} class="machine-scene" role="img" aria-label="La machine du forgeron : trois rouleaux, seule la ligne du milieu paie" />
            <button
              ref={levierEl}
              class={`machine-levier ${prise ? "machine-prise" : ""}`}
              type="button"
              title="Tirer le levier"
              aria-label={v ? `Tirer le levier : un tirage à ${v} statères` : "Tirer le levier"}
              aria-disabled={enCours ? "true" : undefined}
              onPointerDown={surPrise}
              onPointerMove={surTire}
              onPointerUp={surLache}
              onPointerCancel={surLache}
              onClick={surClic}
            />
            {frappable && (
              <button
                class="machine-frapper"
                type="button"
                style={fenetre}
                title="Frapper"
                aria-label="Frapper : tout s'arrête tout de suite. Le tirage est déjà fait, rien ne change."
                onPointerDown={(ev) => {
                  if (ev.button === 0) {
                    ev.preventDefault();
                    frapper();
                  }
                }}
                onClick={(ev) => {
                  if (ev.detail === 0) frapper();
                }}
              />
            )}
            {coups !== null && (
              <div class="machine-coups jeu-n9" role="status">
                <span class="sr-only">{`Coups de marteau : ${coups}`}</span>
                <Mots t="Coups de marteau" muet />
                <span class="machine-coups-liste" aria-hidden="true">
                  {Array.from({ length: COUPS_DE_MARTEAU }, (_, i) => (
                    <span key={i} class={`cas-gemme jeu-n9 ${i < coups ? "cas-rouge" : "machine-vide"}`}>
                      {i < coups && <Peinture toile={mini(BRAISE)} />}
                    </span>
                  ))}
                </span>
              </div>
            )}
            <div class={`machine-fanion ${fanion.vu ? "machine-vu" : ""}`} aria-hidden="true">
              {fanion.texte && (
                <span class="jeu-ruban cas-ruban jeu-n9">
                  <Mots t={fanion.texte} couleur="creme" relief="ombre" muet />
                </span>
              )}
            </div>
          </div>
          <div class="machine-tours">
            <Mots t="Vos tirages" couleur="doux" />
            <span class="machine-liste" role="list" aria-label="Vos derniers tirages">
              {tours.map((r, i) => (
                <span key={`${i}-${r}`} class={`cas-gemme jeu-n9 ${r < 0 ? "" : "cas-" + TONS_DE_LA_MACHINE[r]}`} role="listitem" aria-label={r < 0 ? "Rien" : r === 4 ? "Gui, mise rendue" : r === FOURNAISE ? "La fournaise" : `Trois ${NOMS_DES_SYMBOLES[r]}`}>
                  {r >= 0 && <Peinture toile={mini(r)} />}
                </span>
              ))}
              {Array.from({ length: 10 - tours.length }, (_, i) => (
                <span key={`v${i}`} class="cas-gemme jeu-n9 machine-vide" aria-hidden="true" />
              ))}
            </span>
          </div>
        </section>
        <div class="machine-droite">
          <PanneauDuCroupier croupier={crou} />
          <div class="machine-forges" role="group" aria-label="Choisir la forge">
            {FORGES.map((f) => (
              <button
                key={f}
                type="button"
                class={`machine-forge jeu-n9 ${forge === f ? "machine-forge-choisie" : ""}`}
                data-forge={f}
                aria-pressed={forge === f}
                aria-label={`Forge ${NOMS_DES_FORGES[f].toLowerCase()} : ${MOTS_DES_FORGES[f].toLowerCase()}`}
                disabled={enCours && forge !== f}
                onClick={() => choisirLaForge(f)}
              >
                <span class="machine-forge-feu" aria-hidden="true">
                  {Array.from({ length: FORGES.indexOf(f) + 1 }, (_, i) => (
                    <Peinture key={i} toile={mini(BRAISE)} />
                  ))}
                </span>
                <Mots t={NOMS_DES_FORGES[f]} couleur="creme" relief="ombre" muet />
                <span class="machine-forge-mot">
                  <Mots t={MOTS_DES_FORGES[f]} couleur="doux" muet plie />
                </span>
              </button>
            ))}
          </div>
          <Pupitre pupitre={pup} action="Tirer" iconeAction="levier" nomAction="Tirer le levier" surAction={tirerLeLevier} classe="machine-pupitre" />
          <div class="cas-tapis" role="group" aria-label={`La table des gains de la forge ${NOMS_DES_FORGES[forge].toLowerCase()}`}>
            <div class="machine-tapis" role="list">
              {([5, 0, 1, 2, 3, 4] as const).map((r) => {
                const fois = r === FOURNAISE ? 0 : table.fois[r]!;
                const marque = sorti === null ? "" : sorti === r ? "cas-sorti" : "cas-eteint";
                const long = r === FOURNAISE ? "La fournaise" : r === 4 ? "Mise rendue" : `${fois} fois la mise`;
                const court = r === FOURNAISE ? "Fournaise" : r === 4 ? "Rendue" : `${fois} fois`;
                return (
                  <div
                    key={r}
                    class={`machine-ligne jeu-n9 cas-halo ${r === FOURNAISE ? "machine-ligne-feu" : ""} ${marque}`}
                    role="listitem"
                    aria-label={
                      r === FOURNAISE
                        ? `Trois braises n'importe où : la fournaise. ${chances[5]}.`
                        : r === 4
                          ? `Un brin de gui sur le premier rouleau, sans trio : mise rendue. ${chances[r]}.`
                          : `Trois ${NOMS_DES_SYMBOLES[r]} : ${fois} fois la mise. ${chances[r]}.`
                    }
                  >
                    <span class="machine-trio" aria-hidden="true">
                      {[0, 1, 2].map((j) => (
                        <Peinture key={j} toile={t24(r === 4 && j ? -1 : r)} />
                      ))}
                    </span>
                    <span class="machine-mots" aria-hidden="true">
                      <span class="machine-long">
                        <Mots t={long} couleur="creme" relief="ombre" muet />
                      </span>
                      <span class="machine-court">
                        <Mots t={court} couleur="creme" relief="ombre" muet />
                      </span>
                      <Mots t={chances[r]!} couleur="orvif" muet />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <details class="cas-pli cas-panneau jeu-n9 machine-regles">
        <summary>
          <Pic nom="livre" />
          <Mots t="Les règles" />
          <span class="cas-chev">
            <Pic nom="chevron" />
          </span>
        </summary>
        <ul>
          <li>Un tirage coûte un jeton : 10, 20, 50, 100 ou 200 statères. Seule la ligne du milieu paie, sauf les braises.</li>
          <li>
            Trois forges : la douce (des petits gains souvent), la vive (la plus proche de la machine d'avant) et l'ardente (des gains rares, jusqu'à 250 fois la mise). Chacune a sa table, sur le feutre avec ses chances ; toutes rendent en moyenne exactement la mise.
          </li>
          <li>
            Forge {NOMS_DES_FORGES[forge].toLowerCase()} : trois statères d'or {table.fois[0]} fois la mise, mise comprise ({chances[0]}) ; trois torques d'or {table.fois[1]} fois ({chances[1]}) ; trois enseignes au sanglier {table.fois[2]} fois ({chances[2]}) ; trois amphores{" "}
            {table.fois[3]} fois ({chances[3]}) ; un brin de gui sur le premier rouleau, sans trio, la mise rendue ({chances[4]}). Sinon, rien : {nombreEcrit(rienDeLaForge(forge))} fois sur 10 000.
          </li>
          <li>
            Trois braises n'importe où sur les neuf cases allument la fournaise, {chances[5]} dans les trois forges ; hors de la fournaise, la machine ne montre jamais deux braises. Chaque braise reste et porte de 1 à 20 fois la mise. Trois coups de marteau : à chaque coup, les cases vides tournent ; une braise qui tombe reste et remet les coups à trois. Les neuf cases remplies :
            la forge blanche, {FORGE_BLANCHE} fois la mise de plus. En moyenne, une fournaise finit avec {fournaiseMoyenne} braises de {braiseMoyenne} fois la mise chacune ; elle rend au plus 230 fois la mise.
          </li>
          <li>Pendant que ça tourne, frappez (un clic sur les rouleaux, Espace ou Entrée) : tout s'arrête tout de suite. Le tirage est déjà fait, rien ne change.</li>
          <li>Le serveur tire le résultat et toute la fournaise avant que les rouleaux tournent, et la machine ne fabrique aucun « presque gagné ».</li>
        </ul>
      </details>
      <details class="cas-pli cas-panneau jeu-n9 machine-regles">
        <summary>
          <Pic nom="machine" />
          <Mots t="Voir chaque gain" />
          <span class="cas-chev">
            <Pic nom="chevron" />
          </span>
        </summary>
        <p class="machine-mot">Des coups d'essai : ils ne coûtent rien et ne rapportent rien.</p>
        <div class="machine-essais">
          {ESSAIS.map((r) => (
            <button
              key={r}
              type="button"
              class="machine-essai jeu-n9"
              disabled={enCours}
              aria-label={"Coup d'essai : " + (r < 0 ? "rien" : r === FOURNAISE ? "la fournaise" : r === 4 ? "un brin de gui, mise rendue" : `trois ${NOMS_DES_SYMBOLES[r]}, ${table.fois[r]} fois la mise`)}
              onClick={() => essayer(r)}
            >
              <Peinture toile={t24(r)} />
              <Mots t={r < 0 ? "Rien" : r === FOURNAISE ? "Fournaise" : r === 4 ? "Rendue" : `${table.fois[r]} fois`} couleur="creme" muet />
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
