import { createContext } from "preact";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, grandeTable } from "../../../lib/compte/api";
import { casesDuGaulois, GAULOIS_HAUTEUR, GAULOIS_LARGEUR, type Tenue } from "../../../lib/gaulois";
import { formeDeLaTable, peindreLaGrandeTable, peindreLaSalle, pilesDeJetons, pointDuBord } from "../../../lib/jeu/casino-grande-table";
import { statere } from "../../../lib/jeu/casino-dessins";
import { ATTABLE_HAUTEUR, poseAttable, sansArme } from "../../../lib/village/poses";
import { SONS } from "../../../lib/jeu/casino-sons";
import { jeton, jetonDeMise, pair, poseToile, versLaToile } from "../../../lib/jeu/casino-toile";
import { dos, face } from "../../../lib/jeu/casino-vingt-et-un";
import { SONS_DU_VINGT_ET_UN } from "../../../lib/jeu/casino-vingt-et-un-sons";
import { nombreEcrit } from "../../../lib/jeu/ecriture";
import { CAVE, DONNES_AU_PLUS, PARTIES_PAR_JOUR, SORTES_DE_LA_TABLE, TEMPS_DE_L_APPEL, TEMPS_DE_PAROLE, meilleureMain, nomDeLaMain, type Geste } from "../../../lib/village/casino/grande-table";
import type { CarteDuPoker } from "../../../lib/village/casino/poker";
import type { EtatDeLaTable, FaitDeLaTable, PlaceDeLaTable } from "../../../lib/village/contrat-grande-table";
import { motsDuRefus } from "../../../lib/village/ecran-casino";
import { Etiquette } from "../../jeu/Pixels";
import { peindre } from "../BoutiquePixels";
import { attendre, sansMouvement, useJour } from "./commun";
import { ToileDeLaSalle } from "./SalleDePoker";
import { useCasino } from "./contexte";
import { PanneauDuCroupier, useCroupier } from "./Croupier";
import { Bouton, JetonPose, Mots, Peinture, Pic, pluie } from "./Pieces";

/**
 * « La grande table » (28 novembre 2026, trois maquettes validées, demandée par le pilote : « un poker online en direct qu'on peut voir
 * entre membres, en grand écran », puis « ça manque d'animation, intuitif pour les amateurs de poker, le direct affiché
 * directement dans le casino ») : un poker « Texas hold'em » sans limite, de 2 à 6 Gaulois, que tous les membres
 * regardent se jouer. Une partie lancée se joue jusqu'au bout ; pendant ce temps, on prend un rang dans la file, et les six
 * premiers sont appelés à la fin.
 *
 * Deux allures : `vitrine` dans le hall du casino (la partie en direct, la file, le pupitre de celui qui joue), et l'écran
 * entier ouvert depuis le hall (avec le fil de la partie et les règles).
 *
 * Le serveur bat, distribue, compte le temps et tient les jetons (`grandeTable` de `src/lib/compte/api.ts`, formes dans
 * `contrat-grande-table.ts`) ; l'écran relit l'état chaque seconde et ne fait que montrer. Les animations (cartes
 * distribuées, jetons qui glissent vers le pot puis vers le gagnant) partent de l'écart entre deux lectures : elles ne
 * changent jamais un résultat, et s'arrêtent avec « réduire les animations » et la pause du jeu.
 */

const RYTHME = 1000;
/** Les sons de la table : coupés dans le hall pour qui ne fait que passer. */
const Sonore = createContext(true);

/* ---------- Le lien avec le serveur ---------- */

function useLienDeLaTable() {
  const [etat, setEtat] = useState<EtatDeLaTable | null>(null);
  const [panne, setPanne] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const ecart = useRef(0);
  const recevoir = (e: EtatDeLaTable): void => {
    ecart.current = Date.parse(e.maintenant) - Date.now();
    setEtat(e);
    setPanne(false);
  };
  useEffect(() => {
    let vivant = true;
    let minuteur: ReturnType<typeof setTimeout> | null = null;
    const lire = async (): Promise<void> => {
      try {
        const e = await grandeTable.etat();
        if (vivant) recevoir(e);
      } catch {
        if (vivant) setPanne(true);
      }
      if (vivant) minuteur = setTimeout(() => void lire(), document.hidden ? 4 * RYTHME : RYTHME);
    };
    void lire();
    return () => {
      vivant = false;
      if (minuteur) clearTimeout(minuteur);
    };
  }, []);
  /** Un geste : rend `null` s'il est passé, sinon le code du refus. */
  const geste = async (f: () => Promise<EtatDeLaTable>): Promise<string | null> => {
    setEnvoi(true);
    try {
      recevoir(await f());
      return null;
    } catch (e) {
      return e instanceof ServerError ? e.code : "network";
    } finally {
      setEnvoi(false);
    }
  };
  return { etat, panne, envoi, ecart, geste };
}

/** L'heure du serveur, relue quatre fois par seconde tant que `actif`. */
function useMaintenant(ecart: { current: number }, actif: boolean): number {
  const [t, setT] = useState(() => Date.now() + ecart.current);
  useEffect(() => {
    if (!actif) return;
    setT(Date.now() + ecart.current);
    const id = setInterval(() => setT(Date.now() + ecart.current), 250);
    return () => clearInterval(id);
  }, [actif]);
  return t;
}

/* ---------- Les mots ---------- */

const RANGS = ["as", "2", "3", "4", "5", "6", "7", "8", "9", "10", "valet", "dame", "roi"];
const ENSEIGNES = ["torques", "flammes", "épées", "chênes"];
const nomDeLaCarte = (c: CarteDuPoker): string => `${RANGS[c.r]} de ${ENSEIGNES[c.e]}`;
const listeDeCartes = (cs: readonly CarteDuPoker[]): string => cs.map(nomDeLaCarte).join(", ");
const NOMS_DES_TOURS: Record<string, string> = { flop: "Le flop", turn: "Le tournant", river: "La rivière" };
const memeCarte = (a: CarteDuPoker, b: CarteDuPoker): boolean => a.r === b.r && a.e === b.e;
const dans = (c: CarteDuPoker | null, cs: readonly CarteDuPoker[] | null): boolean => !!c && !!cs?.some((k) => memeCarte(k, c));

function phraseDuFait(f: FaitDeLaTable): string {
  switch (f.quoi) {
    case "donne":
      return `Donne ${f.donne} : blindes ${f.petite} et ${f.grosse}`;
    case "geste":
      return `${f.pseudo} ${motsDuGeste(f.geste, f.montant)}`;
    case "tableau":
      return `${NOMS_DES_TOURS[f.tour] ?? "Le tableau"} : ${listeDeCartes(f.cartes)}`;
    case "gain":
      return f.main ? `${f.pseudo} gagne ${nombreEcrit(f.montant)} avec ${f.main.charAt(0).toLowerCase()}${f.main.slice(1)}` : `${f.pseudo} gagne ${nombreEcrit(f.montant)} : les autres se sont couchés`;
    case "elimine":
      return `${f.pseudo} n'a plus de jetons`;
    case "partie":
      return f.pseudo ? `${f.pseudo} gagne la partie ${f.partie}` : `La partie ${f.partie} commence`;
  }
}

function motsDuGeste(geste: string, montant: number): string {
  switch (geste) {
    case "coucher":
      return "se couche";
    case "parole":
      return "dit parole";
    case "suivre":
      return `suit à ${nombreEcrit(montant)}`;
    case "relancer":
      return `relance à ${nombreEcrit(montant)}`;
    case "tapis":
      return `fait tapis à ${nombreEcrit(montant)}`;
    case "petite":
      return `pose la petite blinde, ${montant}`;
    default:
      return `pose la grosse blinde, ${montant}`;
  }
}

/** Ce que dit le barde d'un geste, en titre court : le pseudo va dessous, il déborderait du panneau. */
function titreDuGeste(geste: string, montant: number): string {
  switch (geste) {
    case "coucher":
      return "Se couche";
    case "parole":
      return "Parole";
    case "suivre":
      return `Suit à ${nombreEcrit(montant)}`;
    case "relancer":
      return `Relance à ${nombreEcrit(montant)}`;
    default:
      return `Tapis à ${nombreEcrit(montant)}`;
  }
}

/** Le mot posé à côté d'un siège après son geste (les blindes : leur jeton suffit). */
function bulleDuGeste(d: PlaceDeLaTable["dernier"]): string | null {
  if (!d) return null;
  switch (d.geste) {
    case "parole":
      return "Parole";
    case "suivre":
      return `Suit ${nombreEcrit(d.montant)}`;
    case "relancer":
      return `Relance ${nombreEcrit(d.montant)}`;
    case "tapis":
      return "Tapis";
    default:
      return null;
  }
}

const deuxChiffres = (n: number): string => String(n).padStart(2, "0");
const minutes = (s: number): string => `${Math.floor(s / 60)}:${deuxChiffres(s % 60)}`;

/* ---------- Les mouvements : ce qui vole d'un point à un autre au-dessus de la table ---------- */

type Point = { x: number; y: number };
const versLe = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** Le mouvement vif de la table : un départ franc, une arrivée qui dépasse à peine et se pose. */
const ELAN = "cubic-bezier(.2,.85,.25,1.12)";

/** Fait voler `quoi` de `de` à `a` (en pour cent de la couche), puis le retire. Rien si les mouvements sont arrêtés. */
function voler(couche: HTMLElement, quoi: HTMLCanvasElement, de: Point, a: Point, duree: number, delai: number, sEfface = false): void {
  const W = couche.clientWidth;
  const H = couche.clientHeight;
  quoi.className = "gt-vol";
  quoi.setAttribute("aria-hidden", "true");
  quoi.style.left = `${de.x}%`;
  quoi.style.top = `${de.y}%`;
  couche.append(quoi);
  const dx = ((a.x - de.x) / 100) * W;
  const dy = ((a.y - de.y) / 100) * H;
  const anim = quoi.animate(
    [
      { transform: "translate(-50%, -50%) scale(.85)", opacity: 0 },
      { opacity: 1, offset: 0.12 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: sEfface ? 0 : 1 },
    ],
    { duration: duree, delay: delai, easing: ELAN, fill: "both" },
  );
  anim.onfinish = () => quoi.remove();
  anim.oncancel = () => quoi.remove();
}
const carteDeDos = (largeur: number): HTMLCanvasElement => {
  const c = poseToile(document.createElement("canvas"), dos());
  c.style.width = `${Math.round(largeur)}px`;
  c.style.height = `${Math.round((largeur * 64) / 45)}px`;
  return c;
};
const jetonVolant = (montant: number): HTMLCanvasElement => poseToile(document.createElement("canvas"), jetonDeMise(Math.max(10, montant), 8));
const pieceVolante = (): HTMLCanvasElement => poseToile(document.createElement("canvas"), statere(12));
/** Cache un élément jusqu'à l'arrivée de ce qui vole vers lui. */
function cacher(n: Element | null | undefined, ms: number, ensuite?: () => void): void {
  if (!(n instanceof HTMLElement)) return;
  n.style.opacity = "0";
  setTimeout(() => {
    n.style.opacity = "";
    ensuite?.();
  }, ms);
}
/** Retourne la carte d'une toile : elle se couche, prend sa face, se relève. */
async function retournerLaToile(cv: HTMLCanvasElement, carte: CarteDuPoker, sonore: boolean): Promise<void> {
  if (sonore) SONS_DU_VINGT_ET_UN.retourne();
  cv.style.transition = "transform .09s ease-in";
  cv.style.transform = "scaleX(.04)";
  await attendre(95);
  versLaToile(cv, face(carte));
  cv.style.transition = "transform .16s cubic-bezier(.3,1.6,.5,1)";
  cv.style.transform = "";
  await attendre(170);
  cv.style.transition = "";
}

/* ---------- Les pièces ---------- */

/** Le buste d'un Gaulois, coupé sous les épaules (la file, la fin de partie). Décoratif : son nom est écrit à côté. */
function Buste({ tenue, classe = "" }: { tenue: Tenue | null; classe?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (tenue) peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, casesDuGaulois(tenue));
  }, [tenue]);
  return (
    <span class={`gt-buste ${classe}`} aria-hidden="true">
      <canvas ref={toile} width={GAULOIS_LARGEUR} height={GAULOIS_HAUTEUR} />
    </span>
  );
}

/**
 * Le Gaulois attablé (la pose de `poses.ts`, Claude Fable 5.2) : coupé à la ceinture, sa chope posée sur la table devant
 * lui ; il la lève quand il gagne ; absent, il dort, les yeux fermés. Décoratif : son nom est sur sa plaque.
 */
function Attable({ tenue, chope, dort }: { tenue: Tenue | null; chope: "posee" | "levee"; dort: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const decor = useMemo(() => (tenue ? poseAttable(casesDuGaulois(sansArme(tenue), { yeuxFermes: dort }), chope) : null), [tenue, chope, dort]);
  useEffect(() => {
    if (decor) peindre(toile.current, decor.largeur, decor.hauteur, decor.cases);
  }, [decor]);
  return <canvas class="gt-attable" ref={toile} width={GAULOIS_LARGEUR} height={ATTABLE_HAUTEUR} aria-hidden="true" />;
}

/**
 * Une carte : sa face, ou son dos (`null`), retournée quand elle change, après `delai` (l'abattage montre les mains une à
 * une). `gagne` : dans la main qui gagne ; `perd` : montrée mais hors de la main qui gagne ; `mienne` : dans sa propre
 * meilleure main.
 */
function Carte({ carte, classe = "", gagne = false, perd = false, eteinte = false, mienne = false, delai = 0 }: { carte: CarteDuPoker | null; classe?: string; gagne?: boolean; perd?: boolean; eteinte?: boolean; mienne?: boolean; delai?: number }) {
  const sonore = useContext(Sonore);
  const cv = useRef<HTMLCanvasElement>(null);
  const avant = useRef<string | null | undefined>(undefined);
  const cle = carte ? `${carte.r}-${carte.e}` : null;
  useLayoutEffect(() => {
    const c = cv.current;
    if (!c) return;
    const premiere = avant.current === undefined;
    if (avant.current === cle) return;
    avant.current = cle;
    if (premiere || sansMouvement() || !carte) {
      versLaToile(c, carte ? face(carte) : dos());
      return;
    }
    if (!delai) return void retournerLaToile(c, carte, sonore);
    const id = setTimeout(() => void retournerLaToile(c, carte, sonore), delai);
    return () => clearTimeout(id);
  }, [cle]);
  return (
    <span class={`gt-carte ${gagne ? "gt-gagne" : ""} ${perd ? "gt-perd" : ""} ${mienne ? "gt-mienne" : ""} ${eteinte ? "gt-eteinte" : ""} ${classe}`}>
      <canvas ref={cv} aria-hidden="true" />
      <span class="sr-only">{carte ? nomDeLaCarte(carte) : "Carte cachée"}</span>
    </span>
  );
}

/** Un nombre de jetons qui défile jusqu'à sa nouvelle valeur (après `delai`, le temps que les jetons arrivent). */
function Compteur({ valeur, delai = 0 }: { valeur: number; delai?: number }) {
  const [vu, setVu] = useState(valeur);
  const vuRef = useRef(valeur);
  useEffect(() => {
    const depart = vuRef.current;
    if (depart === valeur) return;
    if (sansMouvement()) {
      vuRef.current = valeur;
      setVu(valeur);
      return;
    }
    const ids: ReturnType<typeof setTimeout>[] = [];
    const PAS = 10;
    for (let k = 1; k <= PAS; k++)
      ids.push(
        setTimeout(() => {
          const v = Math.round(depart + ((valeur - depart) * k) / PAS);
          vuRef.current = v;
          setVu(v);
        }, delai + k * 32),
      );
    return () => ids.forEach(clearTimeout);
  }, [valeur]);
  return <Mots t={nombreEcrit(vu)} couleur="or" muet />;
}

/** Les piles de jetons devant un joueur, ou au pot. Décoratives : le nombre est écrit à côté. */
function Piles({ montant, piles = 3, hauteur = 9, R = 6, classe = "" }: { montant: number; piles?: number; hauteur?: number; R?: number; classe?: string }) {
  const toile = useMemo(() => pilesDeJetons(montant, piles, hauteur, R), [montant, piles, hauteur, R]);
  return toile ? <Peinture toile={toile} classe={`gt-piles ${classe}`} /> : null;
}

/** La pièce du donneur, posée devant le joueur du bouton. */
function PieceDuDonneur() {
  const toile = useMemo(() => jeton(10, 7, true, "D"), []);
  return <Peinture toile={toile} classe="gt-donneur" titre="Le donneur de la donne" />;
}

/* ---------- La salle : la table, les Gaulois autour, le milieu ---------- */

/** Où s'assoient les Gaulois, en angles du bord de la table (90 : au fond, face à nous), selon leur nombre. */
const ANGLES: Record<number, readonly number[]> = {
  1: [90],
  2: [128, 52],
  3: [150, 90, 30],
  4: [160, 113, 67, 20],
  5: [165, 128, 90, 52, 15],
  6: [168, 138, 107, 73, 42, 12],
};

/** Les secondes que prend l'abattage avant que la main gagnante s'allume : chaque main montrée se retourne à son tour. */
const ABATTAGE_DEPART = 380;
const ABATTAGE_PAR_MAIN = 620;

function useTaille(ref: { current: HTMLElement | null }): { w: number; h: number } {
  const [t, setT] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const lire = (): void => setT({ w: el.clientWidth, h: el.clientHeight });
    const obs = new ResizeObserver(lire);
    obs.observe(el);
    lire();
    return () => obs.disconnect();
  }, [ref]);
  return t;
}

/** Le Gaulois à sa place : sa plaque (nom, jetons, ce qu'il vient de faire), le temps qui lui reste, lui attablé. */
function Siege({ p, bord, e, maintenant, gagnant, revele }: { p: PlaceDeLaTable; bord: Point; e: EtatDeLaTable; maintenant: number; gagnant: boolean; revele: number }) {
  const parle = e.a_qui === p.place && e.phase === "jeu" && !e.gains;
  const reste = parle && e.jusqu_a ? Math.max(0, Math.ceil((Date.parse(e.jusqu_a) - maintenant) / 1000)) : 0;
  const part = parle ? Math.min(1, reste / TEMPS_DE_PAROLE) : 0;
  const bulle = bulleDuGeste(p.dernier);
  const etat = p.elimine ? "Sorti" : p.absent ? "Absent" : p.couche ? "Couché" : null;
  // Le gagnant lève sa chope quand sa main s'allume, et la garde levée jusqu'à la donne suivante.
  const [joie, setJoie] = useState(false);
  useEffect(() => {
    if (!gagnant) {
      setJoie(false);
      return;
    }
    const id = setTimeout(() => setJoie(true), sansMouvement() ? 0 : revele);
    return () => clearTimeout(id);
  }, [gagnant]);
  const geste = p.dernier && !e.gains ? `${p.dernier.geste}-${p.dernier.montant}` : "";
  return (
    <div
      class={`gt-siege ${bord.x > 66 ? "gt-droite" : ""} ${p.moi ? "gt-moi" : ""} ${parle ? "gt-parle" : ""} ${p.couche ? "gt-hors" : ""} ${p.elimine ? "gt-sorti" : ""} ${joie ? "gt-joie" : ""}`}
      style={`--x:${bord.x}%;--y:${bord.y}%`}
      data-place={p.place}
      role="group"
      aria-label={`${p.pseudo}${p.moi ? ", vous" : ""} : ${nombreEcrit(p.tapis)} jetons${etat ? `, ${etat.toLowerCase()}` : ""}${parle ? `, parle, ${reste} secondes` : ""}`}
    >
      <span class="gt-plaque jeu-n9 cas-panneau">
        <span class="gt-pseudo">{p.pseudo}</span>
        <span class="gt-tapis">
          <Compteur valeur={p.tapis} delai={gagnant ? revele + 650 : 0} />
        </span>
        {etat ? (
          <span class="gt-etat">
            <Etiquette t={etat} ton={etat === "Couché" ? "bleu" : "rouge"} />
          </span>
        ) : p.tapis === 0 && p.aDesCartes && !gagnant ? (
          <span class="gt-etat gt-bulle">
            <Etiquette t="Tapis" ton="or" />
          </span>
        ) : (
          bulle &&
          !e.gains && (
            <span class="gt-etat gt-bulle" key={geste}>
              <Etiquette t={bulle} ton={p.dernier?.geste === "relancer" ? "or" : "bleu"} />
            </span>
          )
        )}
      </span>
      <span class="gt-temps" aria-hidden="true">
        {parle && <i style={`width:${(part * 100).toFixed(1)}%`} class={reste <= 5 ? "gt-presse" : ""} />}
      </span>
      <span class={`gt-gaulois ${geste && p.dernier?.geste !== "coucher" && p.dernier?.geste !== "parole" ? "gt-mise-geste" : ""}`} key={geste}>
        <Attable tenue={p.tenue} chope={joie ? "levee" : "posee"} dort={p.absent} />
      </span>
    </div>
  );
}

function Salle({ e, decalage, maintenant, etroit, vitrine }: { e: EtatDeLaTable; decalage: number; maintenant: number; etroit: boolean; vitrine: boolean }) {
  // La grande table se joue toujours dans la salle de nuit.
  const j = useJour() && vitrine;
  const sonore = useContext(Sonore);
  const ref = useRef<HTMLElement>(null);
  const fond = useRef<HTMLCanvasElement>(null);
  const plateau = useRef<HTMLCanvasElement>(null);
  const vols = useRef<HTMLDivElement>(null);
  const { w, h } = useTaille(ref);
  // La salle et la table se repeignent quand la salle change de taille (le grand écran, une fenêtre tournée) ou de thème.
  useLayoutEffect(() => {
    if (!w || !h || !fond.current || !plateau.current) return;
    if (vitrine) versLaToile(fond.current, peindreLaSalle(pair(w) / 2, pair(h) / 2, j, etroit));
    versLaToile(plateau.current, peindreLaGrandeTable(pair(w) / 2, pair(h) / 2, j, etroit));
  }, [w, h, j, etroit]);
  // Les Gaulois en pixels entiers : deux fois plus grands sur un ordinateur, trois fois en grand écran. Une salle plus
  // basse que la moitié de sa largeur (le hall sur un écran) les garde à la taille de sa hauteur.
  const s = w >= 1400 && h >= 600 ? 3 : w >= 720 && h >= 250 ? 2 : 1;

  const forme = formeDeLaTable(etroit);
  const centre: Point = { x: forme.cx * 100, y: forme.cy * 100 };
  // Les places dans l'ordre de la table, la sienne au milieu du fond (ou la première, pour qui regarde).
  // Un Gaulois sans jetons quitte la table (le fil le dit, la fin de partie le classe).
  const assis = e.places.filter((p) => !p.elimine);
  const tri = assis.map((p) => p.place).sort((a, b) => ((a - decalage + 6) % 6) - ((b - decalage + 6) % 6));
  const n = Math.max(1, Math.min(6, tri.length));
  const m = Math.floor(n / 2);
  const ordre = decalage === (e.places.find((p) => p.moi)?.place ?? -1) ? [...tri.slice(n - m), ...tri.slice(0, n - m)] : tri;
  const angles = ANGLES[n]!;
  const bordDe = (place: number): Point => pointDuBord(forme, angles[Math.max(0, ordre.indexOf(place))] ?? 90);
  const devantDe = (place: number): Point => versLe(bordDe(place), centre, etroit ? 0.34 : 0.24);
  const miseDe = (place: number): Point => versLe(bordDe(place), centre, etroit ? 0.66 : vitrine ? 0.6 : 0.42);
  const ou = useRef({ bordDe, devantDe, miseDe });
  ou.current = { bordDe, devantDe, miseDe };

  const pot = e.pots.reduce((x, p) => x + p.montant, 0) + e.places.reduce((x, p) => x + p.mise, 0);
  const tableau = [0, 1, 2, 3, 4].map((i) => e.tableau[i] ?? null);
  const cinqDuGain = e.gains?.find((g) => g.cinq)?.cinq ?? null;
  const gagnants = new Set((e.gains ?? []).map((g) => g.place));
  const moi = e.places.find((p) => p.moi) ?? null;
  const maMain = moi?.cartes && !moi.couche && e.tableau.length >= 3 ? meilleureMain([...moi.cartes, ...e.tableau]).cinq : null;
  // L'abattage : les mains montrées se retournent une à une, en partant de la gauche du donneur, puis la gagnante s'allume.
  const montrees = e.gains?.some((g) => g.main) ? e.places.filter((p) => p.cartes && !p.moi).sort((a, b) => ((a.place - (e.bouton ?? 0) + 5) % 6) - ((b.place - (e.bouton ?? 0) + 5) % 6)) : [];
  const delaiDe = (place: number): number => {
    const k = montrees.findIndex((p) => p.place === place);
    return k < 0 ? 0 : ABATTAGE_DEPART + k * ABATTAGE_PAR_MAIN;
  };
  const revele = sansMouvement() ? 0 : e.gains ? ABATTAGE_DEPART + montrees.length * ABATTAGE_PAR_MAIN + (montrees.length ? 150 : 0) : 0;
  const auMontre = !!cinqDuGain;

  /* --- Les annonces des grands moments : un tapis, une grosse relance, un gros pot, une partie qui commence --- */
  const [annonce, setAnnonce] = useState<{ t: string; sous: string; n: number } | null>(null);
  const annoncer = (t: string, sous: string, apres = 0): void => {
    setTimeout(() => setAnnonce({ t, sous, n: Date.now() }), apres);
  };
  useEffect(() => {
    if (!annonce) return;
    const id = setTimeout(() => setAnnonce(null), 1900);
    return () => clearTimeout(id);
  }, [annonce]);

  /* --- Les mouvements, d'une lecture à la suivante --- */
  const avant = useRef<EtatDeLaTable | null>(null);
  useLayoutEffect(() => {
    const a = avant.current;
    avant.current = e;
    const couche = vols.current;
    const el = ref.current;
    if (!a || !couche || !el || e.phase !== "jeu") return;
    const { devantDe: D, miseDe: M } = ou.current;
    const nouvelleDonne = a.phase !== "jeu" || a.partie !== e.partie || a.donne !== e.donne;
    // Les grands moments se disent même sans mouvement.
    if (a.phase !== "jeu" || a.partie !== e.partie) annoncer(`Partie ${e.partie}`, `${e.places.length} Gaulois à la table`);
    const nouveaux = e.fil.filter((f) => f.n > (a.fil.at(-1)?.n ?? 0));
    for (const f of nouveaux) {
      if (f.quoi !== "geste") continue;
      if (f.geste === "tapis") annoncer("Tapis", f.pseudo);
      else if (f.geste === "relancer" && f.montant >= Math.max(4 * e.blindes[1], 2.5 * Math.max(...a.places.map((p) => p.mise), e.blindes[1]))) annoncer("Grosse relance", `${f.pseudo} : ${nombreEcrit(f.montant)}`);
    }
    if (e.gains && !a.gains) {
      const total = e.gains.reduce((x, g) => x + g.montant, 0);
      if (total >= 300) annoncer("Gros pot", `${nombreEcrit(total)} jetons`, revele);
    }
    if (sansMouvement()) return;
    const W = el.clientWidth;
    const largeurDeCarte = Math.max(24, Math.min(64, W * 0.04));
    if (nouvelleDonne) {
      // La donne : deux tours de cartes, une à une, en partant de la gauche du donneur.
      const servis = e.places.filter((p) => p.aDesCartes).sort((x, y) => ((x.place - (e.bouton ?? 0) + 5) % 6) - ((y.place - (e.bouton ?? 0) + 5) % 6));
      servis.forEach((p, k) =>
        [0, 1].forEach((r) => {
          const delai = (r * servis.length + k) * 85;
          voler(couche, carteDeDos(largeurDeCarte), centre, D(p.place), 240, delai);
          cacher(el.querySelectorAll(`.gt-devant[data-place="${p.place}"] .gt-carte`)[r], delai + 240);
          if (sonore) setTimeout(() => SONS_DU_VINGT_ET_UN.carte(), delai);
        }),
      );
      const fin = servis.length * 2 * 85 + 240;
      for (const p of e.places)
        if (p.mise > 0) {
          voler(couche, jetonVolant(p.mise), D(p.place), M(p.place), 260, fin);
          cacher(el.querySelector(`.gt-mise[data-place="${p.place}"]`), fin + 260);
        }
      return;
    }
    for (const p of e.places) {
      const pa = a.places.find((x) => x.place === p.place);
      // Une mise de plus : ses jetons glissent de ses piles vers sa place ; un tapis part en trois piles.
      if (p.mise > (pa?.mise ?? 0)) {
        const fois = p.tapis === 0 ? 3 : 1;
        for (let k = 0; k < fois; k++) voler(couche, jetonVolant(p.mise - (pa?.mise ?? 0)), D(p.place), M(p.place), 260, k * 70);
        cacher(el.querySelector(`.gt-mise[data-place="${p.place}"]`), 260 + (fois - 1) * 70);
      }
      // Couché : ses deux cartes repartent vers le milieu et s'effacent.
      if (pa && !pa.couche && p.couche && !p.moi) [0, 1].forEach((r) => voler(couche, carteDeDos(largeurDeCarte), D(p.place), centre, 320, r * 60, true));
    }
    // Fin d'un tour d'enchères : les mises vont au pot.
    let apres = 0;
    if (e.tableau.length > a.tableau.length || (!!e.gains && !a.gains)) {
      const ramassees = a.places.filter((p) => p.mise > 0);
      ramassees.forEach((p, k) => voler(couche, jetonVolant(p.mise), M(p.place), centre, 300, k * 45));
      if (ramassees.length) {
        if (sonore) SONS.ramasse();
        apres = 300 + ramassees.length * 45;
      }
    }
    // Les cartes du tableau : servies du sabot face cachée, puis retournées.
    if (e.tableau.length > a.tableau.length) {
      const s0 = el.getBoundingClientRect();
      for (let i = a.tableau.length; i < e.tableau.length; i++) {
        const k = i - a.tableau.length;
        const delai = apres + k * 170;
        const case_ = el.querySelector<HTMLElement>(`[data-tableau="${i}"]`);
        const cv = case_?.querySelector("canvas");
        if (!case_ || !cv) continue;
        const r = case_.getBoundingClientRect();
        const cible = { x: ((r.left + r.width / 2 - s0.left) / s0.width) * 100, y: ((r.top + r.height / 2 - s0.top) / s0.height) * 100 };
        versLaToile(cv, dos());
        voler(couche, carteDeDos(r.width), { x: 50, y: 8 }, cible, 280, delai);
        if (sonore) setTimeout(() => SONS_DU_VINGT_ET_UN.carte(), delai);
        const carte = e.tableau[i]!;
        cacher(case_, delai + 280, () => void attendre(60 + k * 50).then(() => retournerLaToile(cv, carte, sonore)));
      }
    }
    // Les gains, quand la main gagnante s'est allumée : le pot glisse vers chaque gagnant, et les statères jaillissent.
    if (e.gains && !a.gains) {
      const t = Math.max(apres, revele) + 200;
      e.gains.forEach((g, i) => {
        for (let k = 0; k < 4; k++) voler(couche, jetonVolant(Math.ceil(g.montant / 4)), centre, D(g.place), 420, t + i * 140 + k * 80);
        const ici = D(g.place);
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2;
          voler(couche, pieceVolante(), ici, { x: ici.x + Math.cos(ang) * 7, y: ici.y + Math.sin(ang) * 12 - 6 }, 650, t + 480 + i * 140, true);
        }
      });
      if (sonore) {
        setTimeout(() => SONS.ramasse(), t);
        if (e.gains.some((g) => e.places.find((p) => p.place === g.place)?.moi)) e.gains.forEach((_, i) => SONS.piece((t + 500) / 1000 + i * 0.08, i));
      }
    }
  }, [e]);

  const devant = (p: PlaceDeLaTable) => {
    const d = devantDe(p.place);
    const gagnant = gagnants.has(p.place);
    // Un joueur couché n'a plus ses cartes devant lui (elles sont parties au milieu) ; les siennes restent, éteintes.
    const cartes = p.cartes ?? (p.aDesCartes && !p.couche ? [null, null] : []);
    return (
      <div key={`d${p.place}`} class={`gt-devant ${p.moi ? "gt-moi" : ""}`} data-place={p.place} style={`--x:${d.x}%;--y:${d.y}%`}>
        {cartes.length > 0 && (
          <span class="gt-cartes-siege" key={`${e.partie}-${e.donne}`} aria-label={`${p.pseudo} : ${p.cartes ? listeDeCartes(p.cartes) : "deux cartes cachées"}`}>
            {cartes.map((c, i) => (
              <Carte key={i} carte={c} delai={delaiDe(p.place)} gagne={gagnant && dans(c, cinqDuGain)} perd={auMontre && !!c && !dans(c, cinqDuGain)} mienne={!e.gains && dans(c, maMain)} eteinte={p.couche} />
            ))}
          </span>
        )}
        {e.phase === "jeu" && <Piles montant={p.tapis} />}
        {e.phase === "jeu" && e.bouton === p.place && <PieceDuDonneur />}
      </div>
    );
  };

  return (
    <section class={`gt-salle ${etroit ? "gt-en-hauteur" : ""} ${vitrine ? "gt-salle-vitrine" : ""}`} ref={ref} aria-label="La grande table" style={`--s:${s};--revele:${revele}ms`}>
      <canvas class="gt-fond" ref={fond} aria-hidden="true" />
      {(e.phase === "jeu" || e.phase === "fin") && assis.map((p) => <Siege key={p.place} p={p} bord={bordDe(p.place)} e={e} maintenant={maintenant} gagnant={gagnants.has(p.place)} revele={revele} />)}
      <canvas class="gt-plateau" ref={plateau} aria-hidden="true" />
      {(e.phase === "jeu" || e.phase === "fin") && assis.map(devant)}
      <div class="gt-milieu" style={`--x:${centre.x}%;--y:${centre.y + 4}%`}>
        {e.phase === "jeu" && (
          <>
            <div class="gt-tableau" role="group" aria-label={e.tableau.length ? `Le tableau : ${listeDeCartes(e.tableau)}` : "Le tableau : pas encore de carte"}>
              {tableau.map((c, i) =>
                c ? (
                  <span key={`${e.partie}-${e.donne}-${i}`} class="gt-case" data-tableau={i}>
                    <Carte carte={c} gagne={dans(c, cinqDuGain)} perd={auMontre && !dans(c, cinqDuGain)} mienne={!e.gains && dans(c, maMain)} />
                  </span>
                ) : (
                  <span key={i} class="gt-carte gt-vide" aria-hidden="true" />
                ),
              )}
            </div>
            {pot > 0 && !e.gains && (
              <div class="gt-pot" key={pot}>
                <Piles montant={pot} piles={5} hauteur={10} R={7} />
                <Mots t={`Pot ${nombreEcrit(pot)}`} couleur="creme" relief="cerne" dit={`Pot : ${nombreEcrit(pot)} jetons`} />
                {e.pots.length > 1 && <Mots t={`dont ${e.pots.length - 1} à côté`} couleur="creme" relief="ombre" muet />}
              </div>
            )}
            {e.gains && <Gains e={e} />}
          </>
        )}
        {e.phase === "fin" && e.resultats && <Resultats e={e} />}
        {e.phase === "repos" && (
          <div class="gt-attente">
            <Mots t="La table attend" couleur="orvif" relief="cerne" p={3} />
            <Mots t="Deux Gaulois dans la file suffisent" couleur="creme" relief="ombre" plie />
          </div>
        )}
        {e.phase === "appel" && (
          <div class="gt-attente">
            <Mots t="Appel de la file" couleur="orvif" relief="cerne" p={3} />
            <Mots t={`${e.file.filter((f) => f.pret).length} prêts sur ${Math.min(6, e.file.length)}`} couleur="creme" relief="ombre" />
          </div>
        )}
      </div>
      {e.phase === "jeu" &&
        e.places.map((p) =>
          p.mise > 0 ? (
            <span key={`m${p.place}-${p.mise}`} class="gt-mise" data-place={p.place} style={`--x:${miseDe(p.place).x}%;--y:${miseDe(p.place).y}%`}>
              <JetonPose montant={p.mise} petit />
              <Mots t={nombreEcrit(p.mise)} couleur="creme" relief="cerne" muet />
            </span>
          ) : null,
        )}
      {annonce && (
        <div class="gt-annonce" key={annonce.n} role="status">
          <Mots t={annonce.t} couleur="orvif" relief="cerne" p={etroit ? 3 : 5} />
          <Mots t={annonce.sous} couleur="creme" relief="cerne" p={etroit ? 2 : 3} />
        </div>
      )}
      <div class="gt-vols" ref={vols} aria-hidden="true" />
    </section>
  );
}

/** La fin d'une donne, sur le velours : qui gagne, avec quelle main. */
function Gains({ e }: { e: EtatDeLaTable }) {
  const parPlace = new Map<number, { montant: number; main: string | null }>();
  for (const g of e.gains ?? []) {
    const x = parPlace.get(g.place) ?? { montant: 0, main: g.main };
    x.montant += g.montant;
    parPlace.set(g.place, x);
  }
  return (
    <div class="gt-gains" role="status">
      {[...parPlace].map(([place, g]) => (
        <span key={place} class="gt-gain">
          <Mots t={`${e.places.find((p) => p.place === place)?.pseudo ?? ""} gagne ${nombreEcrit(g.montant)}`} couleur="orvif" relief="cerne" p={3} />
          {g.main && <Mots t={g.main} couleur="creme" relief="cerne" />}
        </span>
      ))}
    </div>
  );
}

/** La fin d'une partie, sur le feutre : qui garde quoi, en statères rendus. */
function Resultats({ e }: { e: EtatDeLaTable }) {
  const r = e.resultats ?? [];
  const premier = r.find((x) => x.rang === 1);
  return (
    <div class="gt-resultats jeu-n9 cas-panneau" role="group" aria-label={`Partie ${e.partie} finie`}>
      <Mots t={`Partie ${e.partie} finie`} couleur="or" p={3} />
      {premier && (
        <span class="gt-champion">
          <Buste tenue={premier.tenue} classe="gt-saute" />
          <span>
            <strong class="gt-pseudo">{premier.pseudo}</strong> gagne la partie
          </span>
        </span>
      )}
      <ol>
        {r.map((x) => (
          <li key={x.rang} class={x.moi ? "gt-moi" : ""}>
            <span class="gt-pseudo">{x.pseudo}</span>
            <span>{nombreEcrit(x.jetons)} jetons</span>
            <strong class={x.net > 0 ? "gt-plus" : ""}>{x.net > 0 ? `${nombreEcrit(x.net)} de gagnés` : x.net < 0 ? `${nombreEcrit(-x.net)} de perdus` : "cave rendue"}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- Le pupitre du joueur ---------- */

/** L'échelle des mains, de la plus forte à la plus faible, la sienne en or. */
function Echelle({ sorte }: { sorte: number | null }) {
  return (
    <ol class="gt-echelle" aria-label="Les mains, de la plus forte à la plus faible">
      {[...SORTES_DE_LA_TABLE].map((nom, i) => ({ nom, i })).reverse().map(({ nom, i }) => (
        <li key={nom} class={i === sorte ? "gt-la-mienne" : ""} aria-current={i === sorte ? "true" : undefined}>
          {nom}
        </li>
      ))}
    </ol>
  );
}

/** Un geste du pupitre : le bouton, et sous lui ce qu'il fait, en mots simples. */
function GesteDuPupitre({ aide, ...b }: { aide: string } & Parameters<typeof Bouton>[0]) {
  return (
    <span class="gt-geste">
      <Bouton {...b} />
      <span class="gt-aide" aria-hidden="true">
        {aide}
      </span>
    </span>
  );
}

type CoupDAvance = "passe" | "suivre" | null;

function Pupitre({ e, envoi, jouer, revenir, maintenant }: { e: EtatDeLaTable; envoi: boolean; jouer: (g: Geste, m?: number) => void; revenir: () => void; maintenant: number }) {
  const moi = e.places.find((p) => p.moi) ?? null;
  const g = e.moi.gestes;
  const [relance, setRelance] = useState(0);
  const [choix, setChoix] = useState<{ coup: CoupDAvance; tour: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const tour = `${e.partie}-${e.donne}-${e.tour}`;
  // Un coup d'avance vaut pour le tour d'enchères où il a été choisi.
  const avance: CoupDAvance = choix?.tour === tour ? choix.coup : null;
  const setAvance = (coup: CoupDAvance): void => setChoix(coup ? { coup, tour } : null);
  useEffect(() => {
    if (!g) return;
    if (g.relancer) setRelance(g.relancer.min);
    // Le coup d'avance choisi se joue tout seul.
    if (avance) {
      setChoix(null);
      if (avance === "passe") jouer(g.parole ? "parole" : "coucher");
      else jouer(g.parole ? "parole" : g.suivre !== null ? "suivre" : "tapis");
      return;
    }
    // À son tour, le pupitre se montre s’il est sous le bas de l’écran.
    ref.current?.scrollIntoView({ block: "nearest", behavior: sansMouvement() ? "auto" : "smooth" });
  }, [`${tour}-${e.a_qui}`, !!g]);
  if (!moi) return null;
  const main = moi.cartes ? meilleureMain([...moi.cartes, ...e.tableau]) : null;
  const nomDeMaMain = main ? nomDeLaMain(main) : null;
  if (moi.elimine)
    return (
      <div class="gt-pupitre jeu-n9 cas-panneau">
        <Mots t="Plus de jetons" couleur="or" />
        <p class="gt-dit">Vous regardez la fin de la partie.</p>
      </div>
    );
  if (moi.absent)
    return (
      <div class="gt-pupitre jeu-n9 cas-panneau">
        <Mots t="Vous êtes absent" couleur="or" />
        <p class="gt-dit">Couché d'office à chaque donne, blindes payées.</p>
        <Bouton ton="or" mot="Je reviens" classe="cas-btn-large" disabled={envoi} onClick={revenir} />
      </div>
    );
  const reste = g && e.jusqu_a ? Math.max(0, Math.ceil((Date.parse(e.jusqu_a) - maintenant) / 1000)) : 0;
  const pot = e.pots.reduce((s, p) => s + p.montant, 0) + e.places.reduce((s, p) => s + p.mise, 0);
  const aSuivre = Math.max(0, Math.max(...e.places.map((p) => p.mise)) - moi.mise);
  const potEntier = g?.relancer ? Math.min(g.relancer.max, Math.max(g.relancer.min, moi.mise + aSuivre * 2 + pot)) : 0;
  const pas = e.blindes[1];
  const peutAvancer = !g && !moi.couche && moi.tapis > 0 && !e.gains && e.a_qui !== null;
  return (
    <div class={`gt-pupitre jeu-n9 cas-panneau ${g ? "gt-a-vous" : ""}`} ref={ref}>
      {moi.cartes && (
        <span class="gt-mes-cartes" aria-label={`Vos cartes : ${listeDeCartes(moi.cartes)}`}>
          {moi.cartes.map((c, i) => (
            <Carte key={`${e.partie}-${e.donne}-${i}`} carte={c} eteinte={moi.couche} mienne={!e.gains && e.tableau.length >= 3 && dans(c, main?.cinq ?? null)} />
          ))}
        </span>
      )}
      <div class="gt-ma-main">
        <Mots t={nomDeMaMain ? `Votre main : ${nomDeMaMain}` : "Votre main"} couleur="or" />
        {g ? (
          <Mots t={`À vous : ${reste} s`} couleur={reste <= 5 ? "rouge" : "texte"} dit={`À vous de parler : ${reste} secondes`} />
        ) : (
          <Mots t={e.gains ? "Fin de la donne" : moi.couche ? "Couché pour cette donne" : "Attendez votre tour"} couleur="doux" />
        )}
        <span class="gt-chiffres">
          <span>
            Pot : <strong>{nombreEcrit(pot)}</strong>
          </span>
          {aSuivre > 0 && !moi.couche && (
            <span>
              Pour suivre : <strong>{nombreEcrit(Math.min(aSuivre, moi.tapis))}</strong>
            </span>
          )}
        </span>
      </div>
      {g && (
        <div class="gt-gestes">
          {g.coucher && <GesteDuPupitre mot="Se coucher" aide="abandonner la main" disabled={envoi} onClick={() => jouer("coucher")} />}
          {g.parole && <GesteDuPupitre ton="bleu" mot="Parole" aide="passer sans miser" disabled={envoi} onClick={() => jouer("parole")} />}
          {g.suivre !== null && <GesteDuPupitre ton="bleu" mot={`Suivre ${nombreEcrit(g.suivre)}`} nom={`Suivre : ${nombreEcrit(g.suivre)} jetons`} aide="égaler la mise" disabled={envoi} onClick={() => jouer("suivre")} />}
          {g.suivre === null && !g.parole && <GesteDuPupitre ton="bleu" mot={`Tapis ${nombreEcrit(g.tapis)}`} nom={`Suivre avec tout son tapis : ${nombreEcrit(g.tapis)}`} aide="miser tous ses jetons" disabled={envoi} onClick={() => jouer("tapis")} />}
          {g.relancer && (
            <span class="gt-relance">
              <label class="sr-only" for="gt-montant">
                Relancer à
              </label>
              <input id="gt-montant" type="range" min={g.relancer.min} max={g.relancer.max} step={pas} value={relance} onInput={(ev) => setRelance(Math.min(g.relancer!.max, Math.max(g.relancer!.min, Number((ev.target as HTMLInputElement).value))))} />
              <span class="gt-raccourcis">
                {(
                  [
                    ["Mini", g.relancer.min],
                    ["Pot", potEntier],
                    ["Tapis", g.relancer.max],
                  ] as const
                ).map(([mot, v]) => (
                  <button key={mot} type="button" class="jeu-btn jeu-n9 cas-btn-bordeaux gt-petit" aria-pressed={relance === v} onClick={() => setRelance(v)}>
                    <Mots t={mot} couleur="creme" relief="cerne" />
                  </button>
                ))}
              </span>
              <GesteDuPupitre
                ton="or"
                mot={relance >= g.relancer.max ? `Tapis ${nombreEcrit(relance)}` : `Relancer à ${nombreEcrit(relance)}`}
                nom={relance >= g.relancer.max ? `Tapis : ${nombreEcrit(relance)}` : `Relancer à ${nombreEcrit(relance)}`}
                aide={relance >= g.relancer.max ? "miser tous ses jetons" : "monter la mise"}
                classe="cas-btn-large"
                disabled={envoi}
                onClick={() => jouer(relance >= g.relancer!.max ? "tapis" : "relancer", relance)}
              />
            </span>
          )}
        </div>
      )}
      {peutAvancer && (
        <fieldset class="gt-avance">
          <legend>Coup d'avance</legend>
          <label>
            <input type="checkbox" checked={avance === "passe"} onChange={() => setAvance(avance === "passe" ? null : "passe")} /> Parole, ou se coucher
          </label>
          <label>
            <input type="checkbox" checked={avance === "suivre"} onChange={() => setAvance(avance === "suivre" ? null : "suivre")} /> Suivre tout
          </label>
        </fieldset>
      )}
      <Echelle sorte={main ? main.sorte : null} />
    </div>
  );
}

/* ---------- La file et le fil ---------- */

function LaFile({ e, envoi, entrer, quitter, pret, maintenant }: { e: EtatDeLaTable; envoi: boolean; entrer: () => void; quitter: () => void; pret: () => void; maintenant: number }) {
  const assis = e.places.some((p) => p.moi);
  const moi = e.file.find((f) => f.moi) ?? null;
  const appele = e.phase === "appel" && moi && moi.rang <= 6;
  // Assis, sans personne dans la file : rien à montrer ici.
  if (assis && e.file.length === 0) return null;
  const reste = e.phase === "appel" && e.jusqu_a ? Math.max(0, Math.ceil((Date.parse(e.jusqu_a) - maintenant) / 1000)) : 0;
  return (
    <section class="gt-bloc cas-bloc gt-file jeu-n9 cas-panneau" aria-labelledby="gt-r-file">
      <h4 class="jeu-ruban jeu-ruban-bleu jeu-n9 cas-ruban-bloc" id="gt-r-file">
        <Mots t="La file d'attente" couleur="creme" relief="cerne" />
      </h4>
      {appele && !moi.pret && (
        <div class="gt-appel">
          <Mots t="À vous : prenez place" couleur="or" />
          <p class="gt-dit">
            La cave est de {CAVE} statères, rendus en jetons à la fin. {minutes(reste)} pour répondre.
          </p>
          <Bouton ton="or" mot="Je suis là" nom={`Je suis là : prendre place, cave de ${CAVE} statères`} classe="cas-btn-large" disabled={envoi || e.moi.god} onClick={pret} />
        </div>
      )}
      {appele && moi.pret && (
        <div class="gt-appel">
          <Mots t="Vous êtes prêt" couleur="or" />
          <p class="gt-dit">La partie commence dans {minutes(reste)}, ou dès que tous les appelés sont là.</p>
        </div>
      )}
      {e.file.length > 0 && (
        <ol class="gt-liste">
          {e.file.map((f) => (
            <li key={f.rang} class={`${f.moi ? "gt-moi" : ""} ${e.phase === "appel" && f.rang <= 6 ? "gt-appele" : ""}`}>
              <span class="gt-rang">
                <Mots t={String(f.rang)} couleur="or" muet />
              </span>
              <Buste tenue={f.tenue} />
              <span class="gt-pseudo">
                {f.pseudo}
                {f.moi && <span class="sr-only"> (vous)</span>}
              </span>
              {f.pret && <Etiquette t="Prêt" ton="or" dit="Prêt" />}
            </li>
          ))}
        </ol>
      )}
      {!assis && !moi && (
        <>
          <p class="gt-dit">{e.phase === "jeu" ? "Une partie se joue : on prend place à la suivante." : "Les six premiers de la file prennent place."}</p>
          <Bouton ton="or" mot="Rejoindre la file" classe="cas-btn-large" disabled={envoi || e.moi.god} onClick={entrer} />
          {e.moi.god && <p class="gt-dit gt-raison">Mode GOD : on regarde seulement.</p>}
        </>
      )}
      {moi && !appele && (
        <>
          <p class="gt-dit">
            Vous êtes {moi.rang === 1 ? "le premier" : `${moi.rang}e`} de la file{moi.rang <= 6 ? " : vous prenez place à la fin de la partie." : "."}
          </p>
          {moi.pret && <p class="gt-dit gt-raison">Votre cave est gardée ; quitter la file la rend.</p>}
          <Bouton mot="Quitter la file" disabled={envoi} onClick={quitter} />
        </>
      )}
      {moi && appele && <Bouton mot="Quitter la file" disabled={envoi} onClick={quitter} />}
    </section>
  );
}

function LeFil({ e }: { e: EtatDeLaTable }) {
  const faits = [...e.fil].reverse().slice(0, 9);
  return (
    <section class="gt-bloc cas-bloc gt-fil-bloc jeu-n9 cas-panneau" aria-labelledby="gt-r-fil">
      <h4 class="jeu-ruban jeu-ruban-bleu jeu-n9 cas-ruban-bloc" id="gt-r-fil">
        <Mots t="Le fil de la partie" couleur="creme" relief="cerne" />
      </h4>
      <ol class="gt-fil">
        {faits.map((f) => (
          <li key={f.n} class={`gt-fait-${f.quoi}`}>
            {phraseDuFait(f)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- L'écran ---------- */

/**
 * La grande table. `vitrine` : dans le hall du casino, la partie en direct avec la file et, pour qui joue, son pupitre ;
 * `ouvrir` y mène à l'écran entier (le fil de la partie et les règles).
 */
export default function LaGrandeTable({ vitrine = false, ouvrir }: { vitrine?: boolean; ouvrir?: () => void }) {
  const casino = useCasino();
  const lien = useLienDeLaTable();
  const crou = useCroupier("barde");
  const scene = useRef<HTMLDivElement>(null);
  const dire = useRef<HTMLParagraphElement>(null);
  const [grand, setGrand] = useState(false);
  const [etroit, setEtroit] = useState(false);
  const [compacte, setCompacte] = useState(false);
  const e = lien.etat;
  const maintenant = useMaintenant(lien.ecart, !!e?.jusqu_a);
  const assis = !!e?.places.some((p) => p.moi);
  // Dans le hall, la table ne fait du bruit que pour qui joue, attend, ou l'a mise en grand.
  const sonore = !vitrine || assis || !!e?.file.some((f) => f.moi) || grand;

  // La salle passe en hauteur sur un téléphone, ses sièges rétrécissent sur une fenêtre moyenne.
  useLayoutEffect(() => {
    const el = scene.current;
    if (!el) return;
    const obs = new ResizeObserver(() => {
      setEtroit(el.clientWidth < 560);
      setCompacte(el.clientWidth < 900);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [!!e]);

  /* --- Le grand écran : tout l'écran quand le navigateur le permet, sinon la scène par-dessus la page --- */
  const basculer = (): void => {
    const el = scene.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (grand) setGrand(false);
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => setGrand(true));
    else setGrand(true);
  };
  useEffect(() => {
    const suivre = (): void => setGrand(document.fullscreenElement === scene.current);
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);
  // Échap quitte le grand écran avant de quitter la table (le casino ramène au hall sur Échap).
  useEffect(() => {
    if (!grand || document.fullscreenElement) return;
    const echap = (ev: KeyboardEvent): void => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      setGrand(false);
    };
    window.addEventListener("keydown", echap, true);
    return () => window.removeEventListener("keydown", echap, true);
  }, [grand]);

  /* --- Ce que dit le barde, et les sons, à chaque nouvelle lecture --- */
  const avant = useRef<EtatDeLaTable | null>(null);
  const annoncer = (t: string): void => {
    const el = dire.current;
    if (!el) return;
    el.textContent = "";
    el.textContent = t;
  };
  useEffect(() => {
    const a = avant.current;
    avant.current = e;
    if (!e) return;
    if (!a) {
      crou.dit(e.phase === "jeu" ? `Partie ${e.partie}, donne ${e.donne}` : e.phase === "repos" ? "La table attend" : "Bienvenue à la grande table", e.phase === "jeu" ? `Blindes ${e.blindes[0]} et ${e.blindes[1]}` : "Le poker en direct des Gaulois");
      return;
    }
    const moi = e.places.find((p) => p.moi) ?? null;
    if (e.phase === "jeu" && (a.partie !== e.partie || a.donne !== e.donne)) {
      crou.efface();
      crou.dit(`Donne ${e.donne} sur ${DONNES_AU_PLUS}`, `Blindes ${e.blindes[0]} et ${e.blindes[1]}`);
    } else if (e.tableau.length > a.tableau.length && e.tour && NOMS_DES_TOURS[e.tour]) {
      crou.dit(NOMS_DES_TOURS[e.tour]!, listeDeCartes(e.tableau.slice(a.tableau.length)));
      annoncer(`${NOMS_DES_TOURS[e.tour]} : ${listeDeCartes(e.tableau.slice(a.tableau.length))}.`);
    }
    // Les gestes arrivés depuis la dernière lecture : le bruit des jetons, le mot du barde pour le dernier.
    const nouveaux = e.fil.filter((f) => f.n > (a.fil.at(-1)?.n ?? 0));
    const gestes = nouveaux.filter((f): f is Extract<FaitDeLaTable, { quoi: "geste" }> => f.quoi === "geste" && f.geste !== "petite" && f.geste !== "grosse");
    if (sonore)
      gestes.forEach((f, i) => {
        if (f.geste !== "coucher" && f.geste !== "parole") setTimeout(() => SONS.jeton(i), i * 90);
      });
    const dernier = gestes.at(-1);
    if (dernier && !e.gains) {
      const suivant = e.a_qui !== null ? e.places.find((p) => p.place === e.a_qui)?.pseudo : null;
      crou.dit(titreDuGeste(dernier.geste, dernier.montant), suivant ? `${dernier.pseudo}, puis ${suivant} parle` : dernier.pseudo);
    }
    if (e.gains && !a.gains) {
      const g = e.gains[0]!;
      const qui = e.places.find((p) => p.place === g.place);
      const total = e.gains.filter((x) => x.place === g.place).reduce((s, x) => s + x.montant, 0);
      const gagnants = [...new Set(e.gains.filter((x) => x.pot === 0).map((x) => x.place))].map((pl) => e.places.find((p) => p.place === pl)?.pseudo ?? "");
      if (gagnants.length > 1) crou.dit("Pot partagé", `${gagnants.join(" et ")} : ${g.main ?? ""}`);
      else crou.dit(`Gagne ${nombreEcrit(total)}`, `${qui?.pseudo ?? ""} : ${g.main ? g.main.toLowerCase() : "les autres se sont couchés"}`);
      crou.visage(qui?.moi ? "Joie" : "Clin");
      annoncer(`${qui?.pseudo ?? ""} gagne ${nombreEcrit(total)} jetons${g.main ? `, ${g.main}` : ""}.`);
      if (qui?.moi && sonore) e.gains.forEach((_, i) => SONS.piece(0.9 + i * 0.08, i));
    }
    if (!e.gains && a.gains) crou.visage("");
    if (e.a_qui !== null && e.a_qui === moi?.place && a.a_qui !== e.a_qui && e.moi.gestes) {
      if (sonore) SONS_DU_VINGT_ET_UN.regarde();
      crou.dit("À vous de parler", `${TEMPS_DE_PAROLE} secondes`);
      annoncer(`À vous de parler : ${TEMPS_DE_PAROLE} secondes.`);
    }
    if (e.phase === "fin" && a.phase !== "fin") {
      const premier = e.resultats?.find((r) => r.rang === 1);
      crou.dit(premier ? "Partie gagnée" : "La partie est finie", premier ? `${premier.pseudo} ; les jetons redeviennent des statères` : "Les jetons redeviennent des statères");
      crou.visage("Joie");
      // La pluie lente des statères, pour tous ceux qui regardent.
      pluie(scene.current?.querySelector<HTMLElement>(".gt-salle") ?? null, premier?.moi ? 24 : 12);
      casino.relire();
    }
    if (e.phase === "appel" && a.phase !== "appel") {
      const moiFile = e.file.find((f) => f.moi);
      if (moiFile && moiFile.rang <= 6) {
        if (sonore) SONS.entree();
        crou.dit("À vous : prenez place", `${TEMPS_DE_L_APPEL} secondes pour dire « Je suis là »`);
        annoncer(`La partie suivante vous appelle : ${TEMPS_DE_L_APPEL} secondes pour dire « Je suis là ».`);
      } else crou.dit("Appel de la file", "La partie suivante se prépare");
    }
  }, [e]);

  const refus = (code: string | null): void => {
    if (!code) return;
    const [titre, sous] = motsDuRefus(code, {});
    crou.refus(titre, sous);
  };
  const jouer = (g: Geste, m = 0): void => {
    if (!e?.partie) return;
    void lien.geste(() => grandeTable.jouer(e.partie!, e.donne, g, m)).then(refus);
  };

  // Dans le hall, rien tant que la table n'a pas répondu : un serveur sans la grande table ne laisse aucune trace.
  if (!e && vitrine) return null;
  if (!e)
    return (
      <div class="cas-jeu gt-jeu">
        <p class="gt-dit">{lien.panne ? "La grande table ne répond pas : nouvel essai dans une seconde." : "La table s'ouvre…"}</p>
      </div>
    );
  const moi = e.places.find((p) => p.moi) ?? null;
  const decalage = moi?.place ?? 0;
  const enJeu = e.phase === "jeu";
  const aMoiDeJouer = !!e.moi.gestes;
  return (
    <Sonore.Provider value={sonore}>
      <div class={`cas-jeu gt-jeu ${vitrine ? "gt-vitrine" : ""}`}>
        <div class={`gt-scene ${grand ? "gt-grand" : ""} ${compacte ? "gt-compacte" : ""} ${etroit ? "gt-etroite" : ""} ${vitrine ? "gt-en-vitrine" : ""}`} ref={scene}>
          {/* En grand écran, seule la table est montrée par le navigateur : elle emporte sa salle avec elle. */}
          {grand && <ToileDeLaSalle />}
          <div class="gt-tete">
            <Etiquette t="En direct" ton="rouge" dit="En direct" />
            {vitrine && <h4 class="cas-titre gt-titre">La grande table</h4>}
            {aMoiDeJouer && <Etiquette t="À vous de jouer" ton="or" dit="À vous de jouer" />}
            <span class="gt-info">
              {enJeu ? (
                <>
                  <Mots t={`Partie ${e.partie}`} couleur="or" />
                  <Mots t={`Donne ${e.donne} sur ${e.donnes_au_plus}`} />
                  <Mots t={`Blindes ${e.blindes[0]} et ${e.blindes[1]}`} couleur="doux" />
                </>
              ) : (
                <Mots t={e.phase === "fin" ? `Partie ${e.partie} finie` : e.phase === "appel" ? "La partie suivante se prépare" : "Pas de partie"} couleur="or" />
              )}
              <Mots t={`${e.regardent} ${e.regardent > 1 ? "regardent" : "regarde"}`} couleur="doux" dit={`${e.regardent} ${e.regardent > 1 ? "Gaulois regardent" : "Gaulois regarde"}`} />
            </span>
            {lien.panne && <Etiquette t="Hors ligne" ton="rouge" dit="Le serveur ne répond pas : nouvel essai chaque seconde" />}
            <span class="gt-boutons">
              <Bouton ton="bleu" mot={grand ? "Quitter le grand écran" : "Grand écran"} onClick={basculer} />
              {vitrine && ouvrir && !grand && <Bouton ton="or" mot="Le fil et les règles" nom="Ouvrir la grande table : le fil de la partie et les règles" onClick={ouvrir} />}
            </span>
          </div>
          <div class="gt-corps">
            <div class="gt-centre">
              <Salle e={e} decalage={decalage} maintenant={maintenant} etroit={etroit} vitrine={vitrine && !grand} />
              {moi && enJeu && <Pupitre e={e} envoi={lien.envoi} jouer={jouer} revenir={() => void lien.geste(grandeTable.revenir).then(refus)} maintenant={maintenant} />}
            </div>
            <aside class="gt-cote">
              <PanneauDuCroupier croupier={crou} classe="gt-croupier" />
              <LaFile
                e={e}
                envoi={lien.envoi}
                maintenant={maintenant}
                entrer={() => void lien.geste(grandeTable.entrer).then(refus)}
                quitter={() => void lien.geste(grandeTable.quitter).then(refus)}
                pret={() => void lien.geste(grandeTable.pret).then(refus)}
              />
              {(!vitrine || grand) && <LeFil e={e} />}
            </aside>
          </div>
          <p class="sr-only" aria-live="polite" ref={dire} />
        </div>
        {!vitrine && (
          <details class="cas-pli cas-panneau jeu-n9 gt-regles">
            <summary>
              <Pic nom="livre" />
              <Mots t="Les règles" />
              <span class="cas-chev">
                <Pic nom="chevron" />
              </span>
            </summary>
            <ul>
              <li>Poker « Texas hold'em » sans limite, de 2 à 6 Gaulois. Deux cartes à soi, cinq au milieu pour tous : la meilleure main de cinq cartes gagne le pot.</li>
              <li>Les mains, de la plus forte à la plus faible : quinte flush, carré, full, couleur, quinte, brelan, deux paires, paire, hauteur. Pendant la donne, votre pupitre montre votre main et l'éclaire dans cette échelle ; ses cartes sont soulignées d'or.</li>
              <li>À votre tour : se coucher (abandonner la main), parole (passer sans miser, quand personne n'a misé), suivre (égaler la mise), relancer (monter la mise), tapis (miser tous ses jetons). Le coup d'avance se joue tout seul quand votre tour vient.</li>
              <li>Cave : {CAVE} statères, pris quand vous prenez place, et rendus en jetons. À la fin de la partie, chaque jeton qui vous reste redevient un statère.</li>
              <li>Le casino ne prend rien : tout ce qui est misé va aux joueurs.</li>
              <li>Blindes de 5 et 10, doublées toutes les 3 donnes. La partie finit quand un seul Gaulois a des jetons, ou après la {DONNES_AU_PLUS}e donne.</li>
              <li>{TEMPS_DE_PAROLE} secondes pour parler. Sans réponse : parole si c'est possible, sinon vous vous couchez. Deux fois de suite : vous êtes absent, couché d'office jusqu'à « Je reviens ».</li>
              <li>Une partie lancée se joue jusqu'au bout. Pendant ce temps, prenez un rang dans la file : à la fin, les six premiers sont appelés et ont {TEMPS_DE_L_APPEL} secondes pour dire « Je suis là ».</li>
              <li>Tous les membres regardent, depuis le hall du casino ou en grand écran. Les cartes des joueurs restent cachées : seules celles montrées à l'abattage se voient.</li>
              <li>Le serveur bat et distribue les cartes, compte le temps et tient les jetons ; l'écran ne fait que les montrer.</li>
              <li>Au plus {PARTIES_PAR_JOUR} parties par jour et par Gaulois.</li>
              <li>Mode GOD : on regarde seulement.</li>
            </ul>
          </details>
        )}
      </div>
    </Sonore.Provider>
  );
}
