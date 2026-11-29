import { COIN_AU_REPOS, CH, CL, MARGE_DU_RABAT, dosDecolle } from "../../../lib/jeu/casino-vingt-et-un";
import { SONS_DU_VINGT_ET_UN } from "../../../lib/jeu/casino-vingt-et-un-sons";
import { versLaToile, type Toile } from "../../../lib/jeu/casino-toile";
import { anime, sansMouvement } from "./commun";

/**
 * La carte qu'on décolle (maquette du 28 novembre 2026, au vingt-et-un et au poker du barde) : une carte que le serveur a
 * déjà tirée arrive face cachée, son coin bas droit à peine levé ; on le glisse vers le haut pour soulever le dos, et la face
 * paraît petit à petit dessous, à l'endroit (`dosDecolle`). Un clic, Entrée ou Espace la retourne d'un coup ; sans geste,
 * elle se retourne seule au bout de `delai`. Le jeu ne reste jamais bloqué, et rien n'y change la carte.
 *
 * Seulement quand les animations sont permises : sous la pause du jeu ou « réduire les animations », les jeux retournent
 * la carte comme avant, sans glisser (`sansMouvement`).
 */

/** Le temps qu'une carte attend un geste avant de se retourner seule. */
export const ATTENTE_DE_LA_CARTE = 6000;
/** Lâchée avant d'être montrée, elle attend moins longtemps : elle se retournera seule quoi qu'il arrive. */
export const ATTENTE_APRES_LE_LACHER = 3500;
/**
 * La part découverte qui suffit : en glissant, la carte se retourne aussitôt (le doigt arrive au haut de la carte) ; en
 * lâchant, elle finit de se retourner.
 */
export const ASSEZ_EN_GLISSANT = 0.45;
export const ASSEZ_EN_LACHANT = 0.3;
/** Un doigt qui bouge de moins que cela (en pixels) a touché la carte, il ne l'a pas glissée. */
const UN_TOUCHER = 6;
/** Le cycle du coin qui respire au repos, en millisecondes. */
export const RESPIRATION = 4500;

type Point = { x: number; y: number };
const REPOS: Point = { ...COIN_AU_REPOS };
const doux = (u: number): number => 0.5 - Math.cos(Math.PI * u) / 2;

/**
 * Une carte se décolle seulement quand les animations sont permises : sous la pause du jeu ou « réduire les animations »,
 * elle se retourne comme avant, d'un coup et sans glisser.
 */
export const carteDecollable = (): boolean => !sansMouvement();

/**
 * Le coin qui respire au repos, à l'instant `u` (de 0 à 1) de son cycle : il se lève d'un point sur un et demi, puis se
 * repose. Jamais plus haut : il découvrirait de quoi distinguer une figure d'une autre carte.
 */
export function coinQuiRespire(u: number): Point {
  const h = u < 0.3 ? doux(u / 0.3) : u < 0.6 ? doux(1 - (u - 0.3) / 0.3) : 0;
  return { x: REPOS.x - h, y: REPOS.y - 1.5 * h };
}

/**
 * Le coin tiré, d'après le geste : `depart` le coin quand le doigt s'est posé, (`px`, `py`) le chemin du doigt en pixels,
 * `echelle` les pixels d'un point de la carte. Le coin suit le doigt ; tiré tout droit vers le haut, il part un peu vers la
 * gauche, et le pli reste en biais. Il ne descend pas sous son repos et ne sort pas de 6 points de la carte.
 */
export function coinTire(depart: Point, px: number, py: number, echelle: number): Point {
  const dx = px / echelle;
  const dy = py / echelle;
  return { x: Math.min(REPOS.x, Math.max(-6, depart.x + dx - 0.3 * Math.max(0, -dy))), y: Math.min(REPOS.y, Math.max(-6, depart.y + dy)) };
}

/** Ce que fait la carte qu'on lâche : un toucher la retourne (par le clic qui suit), un dos assez soulevé s'envole, sinon elle retombe. */
export function auLacher(devoile: number, bouge: boolean): "toucher" | "montree" | "retombe" {
  if (!bouge) return "toucher";
  return devoile >= ASSEZ_EN_LACHANT ? "montree" : "retombe";
}

export interface CarteADecoller {
  /** La boîte de la carte (positionnée) : le dos décollé s'y pose, par-dessus la face. */
  boite: HTMLElement;
  /** La toile de la face, sous le dos. */
  toile: HTMLCanvasElement;
  /** La face, celle que le serveur a tirée. */
  face: Toile;
  /** Ce qui reçoit le doigt, la souris et le clavier : un bouton. */
  prise: HTMLElement;
  /** Retournée seule après ce temps sans geste, en millisecondes ; `null` : seulement par `retourner`. */
  delai: number | null;
  /** Le doigt ou la souris se pose sur la carte. */
  surGeste?(): void;
}
export interface Decollage {
  /** Le doigt ou la souris tient la carte en ce moment. */
  readonly tenue: boolean;
  /** Se résout une fois la face montrée, entière. */
  readonly vue: Promise<void>;
  /** La retourne d'un coup. */
  retourner(): void;
  /** Le jeu est quitté : plus un son ni un mouvement, la face est posée, `vue` se résout. */
  arreter(): void;
}

export function decoller(c: CarteADecoller): Decollage {
  const { boite, toile, prise } = c;
  const M = MARGE_DU_RABAT;
  const rabat = document.createElement("canvas");
  rabat.className = "vu-rabat";
  rabat.setAttribute("aria-hidden", "true");
  rabat.style.left = `${(-M / CL) * 100}%`;
  rabat.style.top = `${(-M / CH) * 100}%`;
  rabat.style.width = `${((CL + 2 * M) / CL) * 100}%`;
  rabat.style.height = `${((CH + 2 * M) / CH) * 100}%`;

  let coin: Point = { ...REPOS };
  let peint = "";
  let devoile = 0;
  const peindre = (p: Point): void => {
    // au demi-point près : un geste lent ne repeint que ce qui change
    const x = Math.round(p.x * 2) / 2;
    const y = Math.round(p.y * 2) / 2;
    coin = p;
    const cle = `${x}|${y}`;
    if (cle === peint) return;
    peint = cle;
    const r = dosDecolle({ x, y });
    versLaToile(rabat, r.toile);
    devoile = r.devoile;
  };
  peindre(REPOS);
  // Le dos d'abord, puis la face dessous, dans le même instant : rien ne paraît avant le geste.
  boite.append(rabat);
  versLaToile(toile, c.face);

  let finie = false;
  let tenue = false;
  let bouge = false;
  let depart: Point = { x: 0, y: 0 };
  let coinDepart: Point = REPOS;
  let echelle = 2;
  let frotte = { d: 0, t: 0 };
  let arretBoucle: (() => void) | null = null;
  let minuteur = 0;
  let resoudre: () => void = () => undefined;
  const vue = new Promise<void>((ok) => (resoudre = ok));

  const arreterLaBoucle = (): void => {
    arretBoucle?.();
    arretBoucle = null;
  };
  /** Au repos, le coin se lève un peu et se repose, lentement, toutes les quatre secondes et demie : il invite au geste. */
  const respirer = (): void => {
    arreterLaBoucle();
    let t0 = -1;
    arretBoucle = anime((t) => {
      if (finie || tenue) return false;
      if (t0 < 0) t0 = t;
      peindre(coinQuiRespire(((t - t0) % RESPIRATION) / RESPIRATION));
    });
  };
  /** Lâchée trop tôt, la carte retombe doucement sur le feutre. */
  const retomber = (): void => {
    arreterLaBoucle();
    const de = coin;
    let t0 = -1;
    arretBoucle = anime((t) => {
      if (finie || tenue) return false;
      if (t0 < 0) t0 = t;
      const u = Math.min(1, (t - t0) / 420);
      const k = 1 - (1 - u) ** 3;
      peindre({ x: de.x + (REPOS.x - de.x) * k, y: de.y + (REPOS.y - de.y) * k });
      if (u < 1) return;
      arretBoucle = null;
      respirer();
      return false;
    });
  };
  const attendreLeGeste = (ms: number | null): void => {
    clearTimeout(minuteur);
    if (ms !== null) minuteur = window.setTimeout(() => (tenue ? attendreLeGeste(1200) : ouvrir("coup")), ms);
  };

  const ecoutes: [string, EventListener][] = [];
  const ecouter = <K extends keyof HTMLElementEventMap>(nom: K, f: (e: HTMLElementEventMap[K]) => void): void => {
    prise.addEventListener(nom, f as EventListener);
    ecoutes.push([nom, f as EventListener]);
  };
  const finir = (): void => {
    finie = true;
    tenue = false;
    clearTimeout(minuteur);
    arreterLaBoucle();
    for (const [nom, f] of ecoutes) prise.removeEventListener(nom, f);
  };

  /** La carte se montre : le dos s'envole s'il était bien soulevé, sinon la carte se retourne d'un coup. */
  function ouvrir(comment: "glisse" | "coup"): void {
    if (finie) return;
    finir();
    SONS_DU_VINGT_ET_UN.retourne();
    if (comment === "glisse") {
      rabat.style.transition = "opacity .3s ease, translate .3s ease";
      rabat.style.opacity = "0";
      rabat.style.translate = "-4px -10px";
      window.setTimeout(() => {
        rabat.remove();
        resoudre();
      }, 300);
      return;
    }
    for (const el of [toile, rabat]) {
      el.style.transition = "transform .1s ease-in";
      el.style.transform = "scaleX(.04)";
    }
    window.setTimeout(() => {
      rabat.remove();
      toile.style.transition = "transform .17s cubic-bezier(.3,1.5,.5,1)";
      toile.style.transform = "";
      window.setTimeout(() => {
        toile.style.transition = "";
        resoudre();
      }, 175);
    }, 105);
  }

  ecouter("pointerdown", (e) => {
    if (finie || (e.pointerType === "mouse" && e.button !== 0)) return;
    tenue = true;
    bouge = false;
    arreterLaBoucle();
    clearTimeout(minuteur);
    echelle = Math.max(0.5, boite.getBoundingClientRect().width / CL);
    depart = { x: e.clientX, y: e.clientY };
    coinDepart = coin;
    try {
      prise.setPointerCapture(e.pointerId);
    } catch {
      // Sans capture, le geste s'arrête au bord de la carte : rien de plus.
    }
    c.surGeste?.();
  });
  ecouter("pointermove", (e) => {
    if (!tenue || finie) return;
    const px = e.clientX - depart.x;
    const py = e.clientY - depart.y;
    if (!bouge && Math.hypot(px, py) < UN_TOUCHER) return;
    bouge = true;
    const { x, y } = coinTire(coinDepart, px, py, echelle);
    const avant = Math.hypot(CL - coin.x, CH - coin.y);
    peindre({ x, y });
    // le carton frotte, à peine, quand le coin avance ou recule
    frotte.d += Math.abs(Math.hypot(CL - x, CH - y) - avant);
    if (frotte.d >= 5 && e.timeStamp - frotte.t > 90) {
      SONS_DU_VINGT_ET_UN.frotte();
      frotte = { d: 0, t: e.timeStamp };
    }
    if (devoile >= ASSEZ_EN_GLISSANT) ouvrir("glisse");
  });
  const lacher = (): void => {
    if (!tenue || finie) return;
    tenue = false;
    // Lâchée, la carte attend de nouveau, moins longtemps : elle se retournera seule quoi qu'il arrive.
    attendreLeGeste(c.delai === null ? null : Math.min(c.delai, ATTENTE_APRES_LE_LACHER));
    const issue = auLacher(devoile, bouge);
    if (issue === "montree") ouvrir("glisse");
    else if (issue === "retombe") retomber();
    // un toucher : le clic qui suit la retourne
  };
  ecouter("pointerup", lacher);
  ecouter("pointercancel", lacher);
  ecouter("lostpointercapture", lacher);
  ecouter("click", (e) => {
    if (finie) return;
    // Le clic qui suit un glissé ne retourne rien ; Entrée et Espace (un clic sans pointeur) la retournent toujours.
    if (bouge && e.detail !== 0) {
      bouge = false;
      return;
    }
    ouvrir("coup");
  });

  respirer();
  attendreLeGeste(c.delai);

  return {
    get tenue() {
      return tenue;
    },
    vue,
    retourner: () => ouvrir("coup"),
    arreter: () => {
      if (finie) return;
      finir();
      rabat.remove();
      toile.style.transition = "";
      toile.style.transform = "";
      resoudre();
    },
  };
}
