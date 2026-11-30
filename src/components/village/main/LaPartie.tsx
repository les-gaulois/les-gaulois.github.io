/**
 * Une partie de « La main de Gaulois » contre la machine, sur la carte du front : l'écran de la maquette jouable v21 validée
 * par le pilote le 28 novembre 2026, branché sur le serveur (`mainDeGaulois` de `src/lib/compte/api.ts`, contrat dans
 * `src/lib/village/contrat-main.ts`). Le serveur tire, garde la pioche et la pose cachée de la machine, et résout chaque
 * manche ; l'écran ne fait que montrer et annoncer ce que le moteur calculera (`scoreDe`, `detailDuScore`), dire avant
 * d'envoyer pourquoi une pose ou une défausse serait refusée, et animer la manche jouée depuis le rapport du serveur.
 *
 * Tout tient sur un écran : la planche (la pose de la machine, face cachée, avec le ruban « N POSÉES » ; la rivière du front ;
 * ta pose), les deux camps (Ma carte, le familier compagnon, la bande de territoire), le panneau des combinaisons, « Poser »,
 * « Défausser », puis ta main, rangée et colorée par famille. Sur un téléphone, les camps passent au-dessus et au-dessous de
 * la planche, le panneau et la main dessous. La pause de l'en-tête et « réduire les animations » rendent tout immédiat.
 *
 * Version 2 des règles (29 novembre 2026, maquette des combos validée par le pilote : « Oui, construis ») : le front de la
 * manche sur la rivière ; les combinaisons proposées en boutons colorés, qui lèvent leurs cartes dans la main ; la révélation
 * en annonces, une à la fois, au milieu de la planche, chacune sur son fond animé (`Fond.tsx`) : ta combinaison, chaque
 * multiplicateur de carte (son effet en relief, `fx.ts` et `fx3d.ts`), la farce des Drôles, le combo, les pièges, la
 * machine ; puis le résultat au milieu, et la manche suivante qui vient seule. Aucune animation ne change une valeur : les
 * chiffres sont ceux du moteur et du rapport du serveur.
 *
 * Version 3 (29 novembre 2026, maquette « Duel aux mille decks » validée par le pilote) : le chef joué s'annonce avant la
 * combinaison ; chaque multiplicateur dit le nom de son genre ; chaque piège s'annonce seul, dans l'ordre du moteur, avec ce
 * qu'il a fait (`annonceDuPiege`) et le score juste après lui ; le revenant se dit sans chiffre. Sous ta carte, tes pièges
 * armés (ceux d'en face, en nombre), les boutons CHEF (`mainDeGaulois.jouerChef`) et RÉSERVE (`echangerReserve`, une fois
 * par duel, la carte choisie de ta main contre une de ta réserve) ; dans la main d'en face, les cartes que montrent
 * l'espion et l'augure ; sur tes cartes, PRISE (débarquement) et FÉTICHE. Une partie commencée avant la version 3 n'a rien de
 * tout cela : l'écran la joue comme avant.
 */
import type { ComponentChildren, JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, mainDeGaulois } from "../../../lib/compte/api";
import * as fx from "./fx";
import { Fond, type GenreDeFond } from "./Fond";
/** Les cartes d'une combinaison survolée se lèvent dans la main. */
function montrerLIdee(places: readonly number[]): void {
  for (const el of document.querySelectorAll<HTMLElement>(".mg-main .mg-carte")) el.classList.toggle("mg-dans-idee", places.includes(Number(el.dataset["vol"])));
}
import { errorMessage } from "../../../lib/compte/errors";
import { urlDeLaPlanche, type CouleurDEcriture } from "../../../lib/jeu/dans-la-page";
import type { Tenue } from "../../../lib/gaulois";
import { FAMILIERS, familierDe, type Familier } from "../../../lib/village/familiers";
import type { FinitionDuRayon } from "../../../lib/village/cartes";
import { MACHINE_DU_NIVEAU, campDuMoteur, type MancheDeLaMain, type PartieDeLaMain } from "../../../lib/village/contrat-main";
import {
  CAUSES,
  COULEURS_DES_FAMILLES,
  NOMS_DES_COMBINAISONS,
  RECETTES_DES_COMBINAISONS,
  combinaisonsDeLaMain,
  enFois,
  famillesEnJeu,
  annonceDuPiege,
  ficheDeLaMain,
  masqueDesPlaces,
  nomDeLaFamille,
  nomDeLaFamilleDuFamilier,
  piegesArmesEnMots,
  rareteDuFamilier,
  sansPoint,
  texteDuCompagnon,
  usureDe,
} from "../../../lib/village/ecran-main";
import {
  CARTE_DE_LA_MAIN,
  FAMILLES,
  CIEL,
  FERME,
  NOMS_DES_CHEFS,
  REGLES,
  TEXTES_DES_CHEFS,
  CORBEAU,
  VIF,
  LEGENDES,
  MIROIR,
  TRAHISON,
  V3,
  dosAuMur,
  DRAGON,
  LOUP,
  BOUCLIER,
  LEURRE,
  PIEGE,
  combinaisonDe,
  conditionEnMots,
  CONDITION_DE_L_EMPLACEMENT,
  GENRES_DE_L_EMPLACEMENT,
  NOMS_DES_GENRES,
  cartesDuPaquet,
  detailDuScore,
  familierDuDuel,
  placesDeLaPose,
  refusDeLaDefausse,
  refusDeLaPose,
  scoreDe,
  type Camp,
  type CarteDeLaMain,
  type DetailDuScore,
  effetsDeLaPose,
} from "../../../../supabase/functions/code-discord/duel/main/index";
import { sansMouvement } from "../casino/commun";
import { SONS, reveillerLesSons } from "./sons-de-la-main";
import { CarteDuCompagnon, CarteDuDuel, Dos, MaCarteDuDuel, TENUE_DE_LA_MACHINE } from "./CartesDeLaMain";
import { dessinerLArene } from "./arene";
import { gauloisDuFilm, jouerCinematique, type DonneesDuFilm, type Lecture } from "./cine";
import { adversaireDuDuel, emplacementDeLObjet, faceAFaceAuDebut, familierDuBoss, partDeLaJauge, plansDeLaManche, titreEnLignes, type AdversaireDuDuel, type BossDuDuel, type PlanDeCinematique } from "../../../lib/village/cinematique-du-duel";
import { BH, BW, FRONT_Y, SH, U, Z, type Zone } from "./carte-du-front";
import { bilanDuDuel, cibleDesPieges, effetEnClair, etiquetteDeCarte, partsDuCoup, raisonDeLEffet, recitDuPiege, type EtiquetteDeCarte } from "../../../lib/village/ecran-main-lisible";

/* ---------- Ce que la partie reçoit ---------- */

/** Le joueur sur sa carte : sa tenue, sa bannière (adresse de l'image), sa finition. */
export interface JoueurDeLaMain {
  tenue: Tenue;
  banniere: string | null;
  finition: FinitionDuRayon | null;
}

export interface ProprietesDeLaPartie {
  partie: PartieDeLaMain;
  joueur: JoueurDeLaMain;
  /** L'adresse de la bannière de la machine. */
  banniereDeLaMachine: string;
  /** Le boss du jour qu'on affronte, si l'écran le sait : le film et la planche montrent son Gaulois unique et son titre. */
  boss?: BossDuDuel | null;
  /** L'aide en trois étapes s'ouvre seule au premier lancement. */
  aideAuDebut: boolean;
  onAideVue: () => void;
  /** Ce que la partie rend au serveur : la dernière réponse, pour que l'écran garde la partie à jour. */
  onPartie: (p: PartieDeLaMain) => void;
  /** Le serveur ne reconnaît plus la partie (jouée ailleurs, finie) : l'écran relit tout. */
  onPerdue: () => void;
  rejouer: () => void;
  versLePaquet: () => void;
  /** L'en-tête de l'écran, qui reçoit les boutons de la partie (Aide). */
  tete: (boutons: ComponentChildren) => ComponentChildren;
}

type Phase = "choix" | "jeter" | "revele" | "apres" | "fin";
/** Une ligne d'une annonce ; `titre` : écrite en grand comme la première (le nom d'en face sur deux lignes). */
interface LigneDAnnonce {
  t: string;
  ton: string;
  titre?: boolean;
}
type Ton = string;
interface Bulle {
  cle: number;
  /** `c0-2` : la 3e carte posée de ton camp ; `f1` : le familier de la machine. */
  ou: string;
  texte: string;
  ton: Ton;
}
interface Ligne {
  t: string;
  c: CouleurDEcriture;
  cl: string;
  plie?: boolean;
  cle?: number;
  /** Une clé par texte : la ligne se remonte (et se tamponne) quand son texte change. */
  id?: string;
  /** Les compteurs : la force en bleu, le multiplicateur en rouge ; chacun saute quand il change. */
  cpt?: { force: number; fois: string | null };
}
/** Ce que montre la manche jouée, pas à pas. */
interface Spectacle {
  avant: PartieDeLaMain;
  manche: MancheDeLaMain;
  faces: number;
  comptees: [number, number];
  eclats: Set<string>;
  lignes: Ligne[];
  ruban: string;
  rubanCle: number;
  vies: [number, number];
  maxs: [number, number];
  deltas: [{ t: string; gain: boolean } | null, { t: string; gain: boolean } | null];
  journal: string[];
  coup: { w: number; n: number; arrive: boolean; fondu: boolean } | null;
  /** La main lisible : le calcul de chaque camp (force, fois, score), rempli pas à pas, puis le coup. */
  calc: Calcul;
}
interface Calcul {
  force: [number | null, number | null];
  fois: [string | null, string | null];
  score: [number | null, number | null];
  coup: string | null;
}

const signe = (n: number): string => (n < 0 ? "MOINS " : "PLUS ") + Math.abs(n);
const px = (cases: number): string => `${cases * U}px`;
const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
/**
 * Les cartes posées d'un camp, lues à leur place dans son paquet (sa fétiche comprise : `campDuMoteur`) ; une carte que le
 * paquet ne connaît pas à cette place se lit par son nom.
 */
function cartesPosees(c: Camp, places: readonly number[], ids: readonly string[]): CarteDeLaMain[] {
  return ids.map((id, k) => {
    const x = c.paquet[places[k] ?? -1];
    return x && x.id === id ? x : cartesDuPaquet([id])[0]!;
  });
}
/** Le multiplicateur total d'un détail (combinaison et familier), en centièmes. */
const multTotal = (d: DetailDuScore): number => Math.floor((d.mult * d.fois) / 100);
/** La secousse de la planche quand un gros effet tombe (rien avec « réduire les animations » ni la pause). */
function secouer(fort: boolean): void {
  if (sansMouvement()) return;
  const el = document.querySelector<HTMLElement>(".mg-socle");
  if (!el) return;
  el.classList.remove("mg-secousse", "mg-secousse-forte");
  void el.offsetWidth;
  el.classList.add(fort ? "mg-secousse-forte" : "mg-secousse");
}

/** Le familier montré pour la machine : un de sa famille et de sa rareté (le serveur ne dit que celles-ci). */
function familierDeLaMachine(fam: number, rang: number, partie: number): Familier | null {
  const famille = nomDeLaFamilleDuFamilier(fam);
  const rarete = rareteDuFamilier(rang);
  const liste = FAMILIERS.filter((f) => f.famille === famille && f.rarete === rarete);
  return liste.length ? liste[partie % liste.length]! : null;
}

/* ---------- L'aide au premier lancement ---------- */

const ETAPES = [
  { titre: "CHOISIS TES CARTES", texte: "Prends 1 à 5 cartes. Même emplacement, même famille ou une de chaque : la combinaison multiplie ta force. Chaque carte multiplie encore, plus quand sa condition tient.", ici: "main" },
  { titre: "REGARDE LE CALCUL", texte: "On retourne tout. Le panneau écrit le calcul : force, fois, score. Un piège vole, copie ou retourne un multiplicateur : tu vois le jeton partir.", ici: "boutons" },
  { titre: "LE PLUS GROS SCORE FRAPPE", texte: "Sa combinaison frappe, plus son avance : plus il gagne large, plus il frappe. Vide le territoire de la machine pour gagner.", ici: "moi" },
] as const;

/* ---------- La main lisible : le mémo des règles, ouvert d'un bouton à côté de l'aide ---------- */

const EMPLACEMENTS_DU_MEMO = ["Arme", "Tête", "Haut", "Pieds", "Bas"] as const;
function Memo({ fermer }: { fermer: () => void }) {
  const premier = useRef<HTMLButtonElement>(null);
  useEffect(() => premier.current?.focus({ preventScroll: true }), []);
  const coups = REGLES.coupDeLaCombinaison;
  const pieges: [string, string][] = [
    ["Corsaire", "vole ton plus gros multiplicateur."],
    ["Leurre", `pare les pièges d'en face, silo compris ; s'il n'y a rien à parer, il vole.`],
    ["Miroir", "copie deux fois ton plus gros multiplicateur, sans te le prendre."],
    ["Trahison", "ton plus gros multiplicateur divise au lieu de multiplier."],
    ["Champ de mines", "reste armé ; la prochaine combinaison d'en face ne compte plus."],
    ["Silo à missiles", `reste armé ; à la manche suivante, ${V3.silo} de territoire en moins en face, sauf leurre.`],
  ];
  return (
    <div class="jeu-panneau jeu-n9 mg-aide mg-memo" role="dialog" aria-label="Le mémo des règles" onKeyDown={(e) => e.key === "Escape" && fermer()} data-testid="main-memo-panneau">
      <span class="mg-px mg-aide-titre">
        <Px t="LE MÉMO" couleur="or" />
      </span>
      <div class="mg-memo-corps">
        <p class="mg-memo-titre">Ton score : la force de tes cartes, fois ta combinaison, fois chaque carte.</p>
        <table class="mg-memo-table">
          <thead>
            <tr>
              <th scope="col">Emplacement</th>
              <th scope="col">Multiplie plus</th>
              <th scope="col">Ses bonus</th>
            </tr>
          </thead>
          <tbody>
            {EMPLACEMENTS_DU_MEMO.map((nom, slot) => (
              <tr key={nom}>
                <th scope="row">{nom}</th>
                <td>{conditionEnMots(CONDITION_DE_L_EMPLACEMENT[slot]!, slot)}</td>
                <td>{GENRES_DE_L_EMPLACEMENT[slot]!.map((g) => NOMS_DES_GENRES[g]).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="mg-memo-titre">Les pièges visent toujours ton plus gros multiplicateur. Un bouclier pare le premier.</p>
        <ul class="mg-memo-liste">
          {pieges.map(([n, t]) => (
            <li key={n}>
              <b>{n}</b> : {t}
            </li>
          ))}
        </ul>
        <p class="mg-memo-titre">
          Le coup : le plus gros score frappe. Sa combinaison donne {coups[0]} sans combinaison, {coups[1]} ou {coups[2]} pour un assaut groupé, {coups[3]} pour une alliance, {coups[4]} pour une armée complète, {coups[5]} pour une bombe H ; son avance ajoute jusqu'à {REGLES.coupDeLEcart} ; {REGLES.plafond} au plus, avant les bonus (capitale, bombardier, éruption).
        </p>
      </div>
      <div class="mg-aide-boutons">
        <button ref={premier} type="button" class="jeu-btn jeu-n9" onClick={fermer}>
          <Px t="FERMER" couleur="encre" />
        </button>
      </div>
    </div>
  );
}

/* ---------- La main lisible : le calcul de la manche, rempli pas à pas pendant la révélation ---------- */

function LeCalcul({ calc }: { calc: Calcul }) {
  const rang = (i: 0 | 1): JSX.Element => (
    <div class={`mg-calc-rang mg-calc-${i ? "lui" : "moi"}`} aria-hidden="true">
      <span class="mg-calc-qui">
        <Px t={i ? "MACHINE" : "TOI"} couleur={i ? "rouge" : "creme"} muet />
      </span>
      <span key={`f${calc.force[i] ?? ""}`} class={`mg-cpt mg-cpt-force ${calc.force[i] === null ? "mg-cpt-attend" : ""}`} data-calc={`force-${i}`}>
        <Px t={calc.force[i] === null ? "?" : String(calc.force[i])} couleur="creme" muet />
      </span>
      <span class="mg-cpt-mot">
        <Px t="FOIS" couleur="doux" muet />
      </span>
      <span key={`x${calc.fois[i] ?? ""}`} class={`mg-cpt mg-cpt-fois ${calc.fois[i] ? "" : "mg-cpt-attend"}`} data-calc={`fois-${i}`}>
        <Px t={calc.fois[i] ?? "?"} couleur="creme" muet />
      </span>
      <span key={`s${calc.score[i] ?? ""}`} class={`mg-cpt mg-calc-score ${calc.score[i] === null ? "mg-cpt-attend" : ""}`} data-calc={`score-${i}`}>
        <Px t={calc.score[i] === null ? "?" : String(calc.score[i])} couleur="creme" muet />
      </span>
    </div>
  );
  return (
    <div class="mg-calc">
      {rang(0)}
      {rang(1)}
      {calc.coup && (
        <span key={calc.coup} class="mg-calc-coup mg-tampon">
          <Px t={calc.coup} couleur="orvif" muet />
        </span>
      )}
    </div>
  );
}

/* ---------- La partie ---------- */

export default function LaPartie(p: ProprietesDeLaPartie) {
  const [partie, setPartieLocale] = useState(p.partie);
  const [phase, setPhase] = useState<Phase>(p.partie.fini ? "fin" : "choix");
  const [pose, setPose] = useState<number[]>([]);
  const [ajeter, setAjeter] = useState<number[]>([]);
  const [jetees, setJetees] = useState<number[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [reserveOuverte, setReserveOuverte] = useState(false);
  const [nouvelles, setNouvelles] = useState<ReadonlySet<number>>(() => new Set(p.partie.manches.length ? [] : p.partie.moi.main));
  const [aide, setAide] = useState<number | null>(p.aideAuDebut && !p.partie.fini ? 0 : null);
  const [memo, setMemo] = useState(false);
  const [allumee, setAllumee] = useState<number | null>(null);
  const [bullesDuDebut, setBullesDuDebut] = useState<Bulle[]>([]);
  const spec = useRef<Spectacle | null>(null);
  const bulles = useRef<Bulle[]>([]);
  const [, setTic] = useState(0);
  const tic = (): void => setTic((n) => n + 1);
  const vite = useRef(false);
  const attente = useRef<{ t: number; ok: () => void } | null>(null);
  const vivant = useRef(true);
  const cles = useRef(1);
  const cine = useRef<Lecture | null>(null);
  useEffect(
    () => () => {
      vivant.current = false;
      if (attente.current) clearTimeout(attente.current.t);
      cine.current?.arreter();
    },
    [],
  );
  /* ---------- Les cinématiques « Encre et éclats » (29 novembre 2026) : les vrais Gaulois, ton Gaulois peint de guède ---------- */
  // L'adversaire, dans le film et sur la planche : la machine, ou le boss du jour (30 novembre 2026), son Gaulois unique et son titre.
  const adversaire = useMemo(() => adversaireDuDuel(p.boss ?? null, TENUE_DE_LA_MACHINE), [p.boss]);
  const QUI = ["TOI", adversaire.carte] as const;
  const acteurs = useRef<Pick<DonneesDuFilm, "toi" | "lui" | "nomLui" | "sujetLui"> | null>(null);
  const jouer = async (plan: PlanDeCinematique, donnees: Partial<DonneesDuFilm> = {}): Promise<void> => {
    if (vite.current || sansMouvement() || !vivant.current) return;
    try {
      acteurs.current ??= { toi: gauloisDuFilm(p.joueur.tenue, true), lui: gauloisDuFilm(adversaire.tenue), nomLui: adversaire.nom, sujetLui: adversaire.sujet };
      const l = jouerCinematique(plan, { ...acteurs.current, cartes: [], combinaison: "", fois: "", attaquant: 0, jauges: { toi: [1, 1], lui: [1, 1] }, ...donnees });
      cine.current = l;
      await l.fin;
      if (cine.current === l) cine.current = null;
    } catch {
      // Une cinématique ne bloque jamais le duel.
    }
  };
  // Le face-à-face, au début d'un duel neuf.
  useEffect(() => {
    if (faceAFaceAuDebut(p.partie.manches.length, p.partie.fini)) void jouer("ouverture");
  }, []);
  const setPartie = (x: PartieDeLaMain): void => {
    setPartieLocale(x);
    p.onPartie(x);
  };

  /* ---------- La mesure : la planche réglée sur la largeur et la hauteur de l'écran ---------- */
  const zone = useRef<HTMLDivElement>(null);
  const socle = useRef<HTMLDivElement>(null);
  const [mesure, setMesure] = useState({ k: 1, etroite: false });
  useLayoutEffect(() => {
    const z = zone.current;
    if (!z) return;
    const regler = (): void => {
      const l = z.getBoundingClientRect().width;
      const etroite = l < 640;
      const s = socle.current;
      // La hauteur se compte depuis le haut de la page : une page un peu défilée ne fait pas grandir la planche.
      const haut = window.innerHeight - ((s ? s.getBoundingClientRect().top : 0) + window.scrollY) - 16;
      const k = Math.max(0.2, Math.min(1.6, l / (BW * U), etroite ? 9 : haut / (BH * U)));
      setMesure((m) => (Math.abs(m.k - k) < 0.0005 && m.etroite === etroite ? m : { k, etroite }));
    };
    regler();
    const o = typeof ResizeObserver === "function" ? new ResizeObserver(regler) : null;
    o?.observe(z);
    window.addEventListener("resize", regler);
    return () => {
      o?.disconnect();
      window.removeEventListener("resize", regler);
    };
  }, []);

  /* ---------- Ce que montre la planche : la partie, ou la manche jouée pendant qu'on la révèle ---------- */
  const enSpectacle = (phase === "revele" || phase === "apres") && spec.current !== null;
  const vue = enSpectacle ? spec.current!.avant : partie;
  const niveau = MACHINE_DU_NIVEAU[partie.niveau];
  const camps = useMemo(() => [campDuMoteur(vue.moi), campDuMoteur(vue.machine, niveau)] as const, [vue, niveau]);
  const paquet = vue.moi.paquet;
  const idDe = (place: number): string => paquet[place]!;

  const monFamilier = useMemo(() => familierDe(partie.moi.familier), [partie.moi.familier]);
  const coteDuMien = useMemo(() => (partie.moi.familier ? familierDuDuel(partie.moi.familier) : null), [partie.moi.familier]);
  // Contre le boss, son propre familier quand la partie le confirme ; sinon un de la famille et de la rareté d'en face.
  const familierMachine = useMemo(() => {
    const duBoss = familierDuBoss(p.boss ?? null, partie.machine.familier);
    return (duBoss ? familierDe(duBoss) : null) ?? familierDeLaMachine(partie.machine.familier[0], partie.machine.familier[1], partie.partie);
  }, [p.boss, partie.machine.familier, partie.partie]);
  const texteMien = coteDuMien ? texteDuCompagnon(coteDuMien[0], coteDuMien[1]) : null;
  const texteMachine = texteDuCompagnon(partie.machine.familier[0], partie.machine.familier[1]);

  // Le familier de la ferme donne son territoire dès le départ : il le dit une fois.
  useEffect(() => {
    if (p.partie.manches.length || p.partie.fini) return;
    const b: Bulle[] = [];
    if (coteDuMien && coteDuMien[0] === FERME) b.push({ cle: cles.current++, ou: "f0", texte: signe(REGLES.familiers[FERME]![coteDuMien[1]]!), ton: "force" });
    const fermeMachine = partie.machine.familier[0] === FERME ? REGLES.familiers[FERME]![partie.machine.familier[1]] : undefined;
    if (fermeMachine !== undefined) b.push({ cle: cles.current++, ou: "f1", texte: signe(fermeMachine), ton: "force" });
    if (!b.length) return;
    setBullesDuDebut(b);
    const t = window.setTimeout(() => setBullesDuDebut([]), sansMouvement() ? 1 : 2600);
    return () => clearTimeout(t);
  }, []);

  /* ---------- Les pauses de la révélation ---------- */
  const attendre = (ms: number): Promise<void> =>
    new Promise((ok) => {
      if (vite.current || sansMouvement() || !vivant.current) return ok();
      const t = window.setTimeout(() => {
        attente.current = null;
        ok();
      }, ms);
      attente.current = { t, ok };
    });
  const passer = (): void => {
    vite.current = true;
    cine.current?.arreter();
    const a = attente.current;
    if (a) {
      clearTimeout(a.t);
      attente.current = null;
      a.ok();
    }
    tic();
  };
  // La pause de l'en-tête passe la révélation en cours.
  useEffect(() => {
    const o = new MutationObserver(() => {
      if (document.documentElement.classList.contains("fx-off")) passer();
    });
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => o.disconnect();
  }, []);

  /* ---------- Le choix ---------- */
  const [cm, ca] = camps;
  const masque = masqueDesPlaces(cm.main, pose);
  const P = useMemo(() => cartesPosees(cm, pose, pose.map(idDe)), [pose, cm]);
  const detail = useMemo(() => {
    if (!P.length || masque <= 0) return null;
    try {
      return detailDuScore(P, cm, ca);
    } catch {
      return null;
    }
  }, [P, cm, ca, masque]);
  // La main lisible : l'étiquette de chaque carte de la main et de la pose, ce qu'elle donnerait posée maintenant (avec la
  // pose en cours), calculée par le moteur.
  const etiquettes = useMemo(() => {
    const m = new Map<number, EtiquetteDeCarte>();
    if (enSpectacle || phase === "fin") return m;
    const effetsDe = (Q: readonly CarteDeLaMain[]): ReturnType<typeof effetsDeLaPose> => {
      try {
        return effetsDeLaPose(Q, cm, ca, combinaisonDe(Q, cm));
      } catch {
        return [];
      }
    };
    const E = effetsDe(P);
    pose.forEach((place, k) => {
      const x = P[k];
      if (x) m.set(place, etiquetteDeCarte(x, E[k] ?? null));
    });
    for (const place of cm.main) {
      const x = cm.paquet[place];
      if (!x || m.has(place)) continue;
      const E2 = effetsDe([...P, x]);
      m.set(place, etiquetteDeCarte(x, E2[E2.length - 1] ?? null));
    }
    return m;
  }, [P, pose, cm, ca, enSpectacle, phase]);
  // La carte qu'un piège d'en face viserait (ton plus gros multiplicateur), et si elle est protégée : marquée sur la pose.
  const cible = useMemo(() => (detail && !enSpectacle ? cibleDesPieges(P, detail.effets) : null), [detail, P, enSpectacle]);
  const placeVisee = cible ? (pose[cible.k] ?? -1) : -1;
  const vif = P.some((x) => (x.k[VIF] ?? 0) > 0) ? 1 : 0;
  const placesMax = cm.limite + vif;
  const idees = useMemo(() => (phase === "choix" && !enSpectacle ? combinaisonsDeLaMain(cm, ca, 2) : []), [cm, ca, phase, enSpectacle]);

  /* ---------- Les vols : une carte choisie glisse de la main à sa place (et revient), une carte piochée part de la pioche ---------- */
  const vols = useRef<Map<string, DOMRect> | null>(null);
  const noterLesVols = (): void => {
    const z = zone.current;
    vols.current = null;
    if (!z || sansMouvement()) return;
    const m = new Map<string, DOMRect>();
    for (const el of z.querySelectorAll<HTMLElement>("[data-vol]")) m.set(el.dataset["vol"]!, el.getBoundingClientRect());
    vols.current = m;
  };
  /** Fait glisser une carte depuis un rectangle de l'écran jusqu'à sa place. L'échelle de la planche se lit sur la carte. */
  const voler = (el: HTMLElement, a: DOMRect, o: { delai?: number; apparait?: boolean } = {}): void => {
    const b = el.getBoundingClientRect();
    const kk = el.offsetWidth ? b.width / el.offsetWidth : 1;
    if (!kk || !b.width) return;
    const dx = (a.left - b.left) / kk;
    const dy = (a.top - b.top) / kk;
    const sx = a.width / b.width;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.02) return;
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx})`, transformOrigin: "0 0", opacity: o.apparait ? 0.4 : 1 },
        { transform: "none", transformOrigin: "0 0", opacity: 1 },
      ],
      { duration: o.apparait ? 420 : 300, delay: o.delai ?? 0, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" },
    );
  };
  useLayoutEffect(() => {
    const avant = vols.current;
    vols.current = null;
    const z = zone.current;
    if (!avant || !z || sansMouvement()) return;
    for (const el of z.querySelectorAll<HTMLElement>("[data-vol]")) {
      const a = avant.get(el.dataset["vol"]!);
      if (a) voler(el, a);
    }
  }, [pose]);
  // Les cartes piochées partent de ta pioche, l'une après l'autre (au début de la partie, la donne).
  useLayoutEffect(() => {
    if (!nouvelles.size || sansMouvement()) return;
    const id = requestAnimationFrame(() => {
      const z = zone.current;
      const pioche = z?.querySelector<HTMLElement>(".mg-pioche-moi");
      if (!z || !pioche) return;
      const a = pioche.getBoundingClientRect();
      let n = 0;
      for (const place of [...nouvelles].sort((x, y) => x - y)) {
        const el = z.querySelector<HTMLElement>(`.mg-main [data-vol="${place}"]`);
        if (el) voler(el, a, { delai: 90 * n++, apparait: true });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [nouvelles]);

  useEffect(() => {
    document.addEventListener("pointerdown", reveillerLesSons);
    document.addEventListener("keydown", reveillerLesSons);
    const front = p.partie.fini ? undefined : window.setTimeout(() => SONS.front(p.partie.moi.front), 500);
    return () => {
      window.clearTimeout(front);
      document.removeEventListener("pointerdown", reveillerLesSons);
      document.removeEventListener("keydown", reveillerLesSons);
    };
  }, []);

  const basculer = (place: number): void => {
    if (envoi) return;
    if (phase === "jeter") {
      if (ajeter.includes(place)) setAjeter(ajeter.filter((x) => x !== place));
      else if (ajeter.length >= REGLES.defausseMax) return setMessage(`${REGLES.defausseMax} cartes au plus`);
      else setAjeter([...ajeter, place]);
      SONS.clic();
      setMessage(null);
      return;
    }
    if (phase !== "choix") return;
    if (pose.includes(place)) {
      SONS.retour();
      noterLesVols();
      setPose(pose.filter((x) => x !== place));
      setMessage(null);
      return;
    }
    const m = masqueDesPlaces(cm.main, [...pose, place]);
    const refus = m > 0 ? refusDeLaPose(cm, m) : "Choisis au moins une carte de ta main.";
    if (refus) return setMessage(sansPoint(refus));
    SONS.prise();
    noterLesVols();
    setPose([...pose, place]);
    setMessage(null);
  };

  const erreur = (e: unknown): void => {
    const code = e instanceof ServerError ? e.code : "network";
    setMessage(sansPoint(errorMessage(code)));
    if (code === "mauvaise_manche" || code === "partie_finie" || code === "duel_inconnu") p.onPerdue();
  };

  /* ---------- Version 3 : le chef et la réserve ---------- */
  const v3 = partie.moi.v3;
  const chef = v3?.chef ?? 0;
  const reserve = partie.moi.reserve ?? [];
  const reservePrete = !!v3 && !v3.reserveFaite && reserve.length > 0;
  /** Ton chef : la relance pioche tout de suite ; un autre se prépare pour la pose de la manche, ou se retire. */
  const jouerLeChef = async (): Promise<void> => {
    if (envoi || phase !== "choix" || !v3 || !chef) return;
    if (v3.chefFait || (chef === CORBEAU && v3.chefCetteManche)) return setMessage(sansPoint(errorMessage("chef_refuse")));
    setEnvoi(true);
    try {
      const r = await mainDeGaulois.jouerChef(partie.partie, partie.manche);
      if (!vivant.current) return;
      SONS.clic();
      if (r.piochees) {
        setPose([]);
        setNouvelles(new Set(r.piochees));
      }
      setPartie(r.partie);
      setMessage(null);
    } catch (e) {
      erreur(e);
    } finally {
      setEnvoi(false);
    }
  };
  const UNE_CARTE_PUIS_LA_RESERVE = "Choisis une seule carte de ta main, puis la réserve";
  const ouvrirLaReserve = (): void => {
    if (envoi || phase !== "choix") return;
    if (reserveOuverte) return setReserveOuverte(false);
    if (pose.length !== 1) return setMessage(UNE_CARTE_PUIS_LA_RESERVE);
    if (v3?.otages.some((x) => x.place === pose[0])) return setMessage("Une carte prise ne s'échange pas");
    SONS.clic();
    setMessage(null);
    setReserveOuverte(true);
  };
  /** La carte choisie de ta main contre la carte `k` de ta réserve, une fois par duel. */
  const echanger = async (k: number): Promise<void> => {
    if (envoi) return;
    const place = pose[0];
    if (pose.length !== 1 || place === undefined) {
      setReserveOuverte(false);
      return setMessage(UNE_CARTE_PUIS_LA_RESERVE);
    }
    setEnvoi(true);
    try {
      const r = await mainDeGaulois.echangerReserve(partie.partie, partie.manche, place, k);
      if (!vivant.current) return;
      SONS.prise();
      setReserveOuverte(false);
      setPose([]);
      setNouvelles(new Set([r.nouvelle]));
      setPartie(r.partie);
      setMessage(null);
    } catch (e) {
      setReserveOuverte(false);
      erreur(e);
    } finally {
      setEnvoi(false);
    }
  };

  const versLaDefausse = (): void => {
    if (phase === "jeter") {
      setPhase("choix");
      setAjeter([]);
      setMessage(null);
      return;
    }
    if (phase !== "choix" || envoi) return;
    if (partie.moi.defausses <= 0) return setMessage(sansPoint(refusDeLaDefausse(cm, 1) ?? "Plus de défausse cette manche."));
    setPhase("jeter");
    setAjeter([]);
    setPose([]);
    setMessage(null);
  };

  const jeter = async (): Promise<void> => {
    if (envoi) return;
    const m = masqueDesPlaces(cm.main, ajeter);
    const refus = m > 0 ? refusDeLaDefausse(cm, m) : "Choisis au moins une carte de ta main.";
    if (refus) return setMessage(sansPoint(refus));
    setEnvoi(true);
    const parties = ajeter.slice();
    SONS.jete();
    setJetees(parties);
    try {
      const [r] = await Promise.all([mainDeGaulois.defausser(partie.partie, partie.manche, parties), attendre(380)]);
      if (!vivant.current) return;
      const avant = new Set(partie.moi.main);
      setNouvelles(new Set(r.partie.moi.main.filter((x) => !avant.has(x))));
      setPartie(r.partie);
      setPhase("choix");
      setAjeter([]);
      setMessage(null);
    } catch (e) {
      erreur(e);
    } finally {
      setJetees([]);
      setEnvoi(false);
    }
  };

  const poser = async (): Promise<void> => {
    if (envoi) return;
    if (!pose.length) return setMessage("Choisis au moins une carte");
    const refus = masque > 0 ? refusDeLaPose(cm, masque) : "Choisis au moins une carte de ta main.";
    if (refus) return setMessage(sansPoint(refus));
    SONS.pose();
    if (aide !== null) {
      setAide(null);
      p.onAideVue();
    }
    setEnvoi(true);
    const avant = partie;
    try {
      const r = await mainDeGaulois.poser(partie.partie, partie.manche, pose);
      if (!vivant.current) return;
      const manche = r.partie.manches.at(-1);
      setPartie(r.partie);
      setEnvoi(false);
      if (!manche) return p.onPerdue();
      await reveler(avant, r.partie, manche);
    } catch (e) {
      setEnvoi(false);
      erreur(e);
    }
  };

  /* ---------- La révélation : les cartes de la machine, les forces, le multiplicateur, le coup, le territoire ---------- */
  async function reveler(avant: PartieDeLaMain, apres: PartieDeLaMain, manche: MancheDeLaMain): Promise<void> {
    const r = manche.rapport;
    const c0 = campDuMoteur(avant.moi);
    const c1 = campDuMoteur(avant.machine, MACHINE_DU_NIVEAU[avant.niveau]);
    const P0 = cartesPosees(c0, r.poses[0], manche.cartes[0]);
    const P1 = cartesDuPaquet(manche.cartes[1]);
    const detailDe = (Px_: typeof P0, c: typeof c0, a: typeof c0): DetailDuScore | null => {
      try {
        return Px_.length ? detailDuScore(Px_, c, a) : null;
      } catch {
        return null;
      }
    };
    const d = [detailDe(P0, c0, c1), detailDe(P1, c1, c0)] as const;
    const s: Spectacle = {
      avant,
      manche,
      faces: 0,
      comptees: [0, 0],
      eclats: new Set(),
      lignes: [],
      calc: { force: [null, null], fois: [null, null], score: [null, null], coup: null },
      ruban: "",
      rubanCle: 0,
      vies: [...r.vieAvant] as [number, number],
      maxs: [avant.moi.vie_max, avant.machine.vie_max],
      deltas: [null, null],
      journal: [],
      coup: null,
    };
    spec.current = s;
    bulles.current = [];
    vite.current = false;
    setPose([]);
    setNouvelles(new Set());
    setPhase("revele");
    const montrer = (): void => {
      if (vivant.current && spec.current === s) tic();
    };
    const bulle = (ou: string, texte: string, ton: Ton): void => {
      bulles.current = [...bulles.current, { cle: cles.current++, ou, texte, ton }];
    };
    const encore = (): boolean => vivant.current && spec.current === s;
    // Les sons de la révélation : seulement quand elle prend son temps (ni « passer », ni pause, ni « réduire les
    // animations », où tout arrive d'un coup) ; le son du résultat, lui, part toujours.
    const sonore = (): boolean => !vite.current && !sansMouvement();

    // Les cartes de la machine, une à une.
    for (let k = 0; k < P1.length; k++) {
      await attendre(320);
      if (!encore()) return;
      s.faces = k + 1;
      if (sonore()) SONS.revele();
      montrer();
    }
    // La révélation en annonces, une à la fois, en gros au milieu de la planche, chacune sur son fond animé.
    await attendre(300);
    if (!encore()) return;
    const nom0 = NOMS_DES_COMBINAISONS[r.combinaisons[0]] ?? "";
    const nom1 = NOMS_DES_COMBINAISONS[r.combinaisons[1]] ?? "";
    const E = [effetsDeLaPose(P0, c0, c1, r.combinaisons[0]), effetsDeLaPose(P1, c1, c0, r.combinaisons[1])] as const;
    const z = s as unknown as { annonce: { l: LigneDAnnonce[]; cle: number; genre: string; niveau: number } | null };
    const annoncer = async (l: LigneDAnnonce[], ms: number, genre = "combinaison", niveau = 1): Promise<boolean> => {
      z.annonce = { l, cle: cles.current++, genre, niveau };
      montrer();
      await attendre(vite.current ? 0 : ms);
      return encore();
    };
    s.lignes = [];
    s.ruban = "";
    // Les cartes comptent : elles s'allument une à une, sans texte.
    for (let k = 0; k < Math.max(P0.length, P1.length); k++) {
      s.eclats = new Set();
      for (let i = 0; i < 2; i++) {
        if (k >= (i ? P1 : P0).length) continue;
        s.comptees[i] = k + 1;
        s.eclats.add(`c${i}-${k}`);
        // Le calcul : la force s'additionne carte par carte.
        s.calc.force[i] = (d[i]?.forces ?? []).slice(0, k + 1).reduce((t, f) => t + f.force, 0);
      }
      montrer();
      {
        const fm = k < P0.length ? (d[0]?.forces[k]?.force ?? 10) : null;
        const fa = k < P1.length ? (d[1]?.forces[k]?.force ?? 10) : null;
        window.setTimeout(() => fx.compterLesCartes({ moi: fm, machine: fa }), 30);
        if (sonore()) SONS.compte(k);
      }
      await attendre(vite.current ? 0 : 300);
      if (!encore()) return;
    }
    // La force entière (l'offensive et le familier de la forêt compris) entre dans le calcul.
    for (let i = 0; i < 2; i++) if ((i ? P1 : P0).length) s.calc.force[i] = d[i]?.somme ?? s.calc.force[i] ?? null;
    const scoreAvantFois = (i: number): number => { const di = d[i]; return di ? Math.floor((Math.max(0, di.somme) * di.mult * di.fois) / 10000) : 0; };
    const enCours: [number, number] = [scoreAvantFois(0), scoreAvantFois(1)];
    const produit: [number, number] = [100, 100];
    const base: [number, number] = [enCours[0], enCours[1]];
    const plans = plansDeLaManche({ combinaisons: r.combinaisons, gagnant: r.gagnant, fini: apres.fini, verdict: apres.verdict });
    // 0. Les chefs joués cette manche (version 3), avant la combinaison.
    for (const i of [0, 1] as const) {
      const ch = r.chefs?.[i] ? ((i ? apres.machine : apres.moi).v3?.chef ?? 0) : 0;
      if (!ch) continue;
      if (!(await annoncer([{ t: i ? "LE CHEF D'EN FACE" : "TON CHEF", ton: i ? "rouge" : "or" }, { t: (NOMS_DES_CHEFS[ch] ?? "").toUpperCase(), ton: "creme" }], 1400, i ? "machine" : "fois-or"))) return;
    }
    // 1. Ta combinaison : la cinématique d'une armée complète ou d'une bombe H, puis sa force.
    if (plans.combinaison && d[0]) {
      const cartes = P0.flatMap((c) => { const emp = emplacementDeLObjet(c.id); return emp ? [{ emp, id: c.id, fetiche: c.fetiche }] : []; });
      await jouer("combinaison", { cartes, combinaison: nom0.toUpperCase(), fois: `FOIS ${enFois(multTotal(d[0]))}` });
      if (!encore()) return;
    }
    if (P0.length && d[0]) {
      if (sonore()) SONS.combinaison(r.combinaisons[0]);
      // La main lisible : la recette de la combinaison et son multiplicateur, puis ce que le camp ajoute (chef, familier,
      // dernier carré) ; le multiplicateur entre dans le calcul.
      const recette = RECETTES_DES_COMBINAISONS[r.combinaisons[0]] ?? "";
      // Ce que le camp multiplie, et qui le fait : le familier des légendes, la doctrine du dernier carré, le chef dragon ou loup
      // (seuls ces chefs touchent ce multiplicateur) ; plusieurs à la fois : « ton camp ».
      const sources = [
        c0.comp === LEGENDES && c0.vie < c1.vie ? "TON FAMILIER" : null,
        dosAuMur(c0, c1) ? "TA DOCTRINE" : null,
        r.chefs?.[0] && (c0.chef === DRAGON || c0.chef === LOUP) ? "TON CHEF" : null,
      ].filter((x): x is string => x !== null);
      const duCamp = d[0].fois !== 100 ? [{ t: `${sources.length === 1 ? sources[0] : "TON CAMP"} : FOIS ${enFois(d[0].fois)}`, ton: "creme" }] : [];
      s.calc.fois[0] = enFois(multTotal(d[0]));
      s.calc.score[0] = enCours[0];
      window.setTimeout(() => fx.envol(fx.centreDe(".mg-annonce"), `FOIS ${enFois(multTotal(d[0]!))}`, "#c2263a", fx.caseDuCalcul("fois-0")), 500);
      if (!(await annoncer([{ t: `${nom0.toUpperCase()} : FOIS ${enFois(d[0].mult)}`, ton: "or" }, { t: recette ? recette.toUpperCase() : "AUCUNE COMBINAISON", ton: "creme" }, ...duCamp, { t: `SCORE ${enCours[0]}`, ton: "score" }], 1800))) return;
    }
    // 2. La chaîne : chaque carte dit pourquoi elle multiplie (la condition de son emplacement, ou son genre), et son jeton
    // va dans le calcul.
    let maillons = 0;
    for (let k = 0; k < P0.length; k++) {
      const e = E[0][k];
      if (!e || e.piege) continue;
      produit[0] = Math.floor((produit[0]! * e.fois) / 100);
      enCours[0] = Math.floor((base[0]! * produit[0]!) / 100);
      maillons++;
      s.eclats = new Set([`c0-${k}`]);
      secouer(e.double || (CARTE_DE_LA_MAIN.get(P0[k]!.id)?.rar ?? 0) >= 5);
      const pourquoi = raisonDeLEffet(P0[k]!, e, k, P0, c0);
      s.calc.fois[0] = d[0] ? enFois(Math.floor((multTotal(d[0]) * produit[0]!) / 100)) : null;
      s.calc.score[0] = enCours[0];
      { const carte = P0[k]!, texte = `FOIS ${enFois(e.fois)}`, double = e.double; window.setTimeout(() => fx.effetDeCarte(carte, texte, double, fx.caseDuCalcul("fois-0")), 40); }
      if (sonore()) SONS.carte(FAMILLES[P0[k]!.fam]?.id ?? null, P0[k]!.slot, e.double, maillons);
      const l = [{ t: pourquoi.titre, ton: "or" }, ...(pourquoi.raison ? [{ t: pourquoi.raison, ton: "creme" }] : []), { t: pourquoi.verdict, ton: pourquoi.ton === "oui" ? "or" : pourquoi.ton === "non" ? "rouge" : "creme" }, { t: `SCORE ${enCours[0]}`, ton: e.double ? "score-arc" : "score" }];
      if (!(await annoncer(l, Math.max(1200, 1900 - 120 * maillons), e.double ? "fois-or" : "fois"))) return;
    }
    // La machine : le multiplicateur de chacune de ses cartes en bulle, tous d'un coup.
    for (let k = 0; k < P1.length; k++) {
      const e = E[1][k];
      if (!e || e.piege) continue;
      produit[1] = Math.floor((produit[1]! * e.fois) / 100);
      bulle(`c1-${k}`, `FOIS ${enFois(e.fois)}`, "fois");
    }
    enCours[1] = Math.floor((base[1]! * produit[1]!) / 100);
    // La farce des Drôles : le score doublé, avant les pièges, comme le moteur.
    for (let i = 0; i < 2; i++) if (r.farces[i as 0 | 1]) enCours[i] = enCours[i]! * 2;
    s.calc.score[0] = enCours[0];
    if (r.farces[0]) {
      window.setTimeout(() => fx.feuDArtifice(200), 40);
      if (sonore()) SONS.farce();
      if (!(await annoncer([{ t: "LA FARCE DES DRÔLES", ton: "or" }, { t: "TON SCORE DOUBLÉ", ton: "creme" }, { t: `SCORE ${enCours[0]}`, ton: "score-arc" }], 1200, "fois-or"))) return;
    }
    // 3. Le gros combo, juste après la chaîne.
    if (produit[0] >= 300) {
      secouer(produit[0] >= 800);
      { const pr = produit[0]!, sc = enCours[0]!; window.setTimeout(() => { fx.feuDArtifice(pr); fx.secousse(sc); }, 40); }
      if (sonore()) SONS.combo(produit[0] >= 2000 ? 3 : produit[0] >= 800 ? 2 : 1);
      if (!(await annoncer([{ t: produit[0] >= 2000 ? "COMBO DÉCHAÎNÉ" : produit[0] >= 800 ? "GROS COMBO" : "BEAU COMBO", ton: "or" }, { t: `SCORE ${enCours[0]}`, ton: "score-arc" }], 1200, "combo", produit[0] >= 2000 ? 3 : produit[0] >= 800 ? 2 : 1))) return;
    }
    // 4. La machine, avant les pièges : sa combinaison, ses multiplicateurs (en bulles sur ses cartes) et son score.
    if (r.avantPieges) {
      enCours[0] = r.avantPieges[0];
      enCours[1] = r.avantPieges[1];
    }
    s.eclats = new Set(P1.map((_, k) => `c1-${k}`));
    s.calc.fois[1] = P1.length && d[1] ? enFois(Math.floor((multTotal(d[1]) * produit[1]!) / 100)) : null;
    s.calc.score = [enCours[0], P1.length ? enCours[1] : 0];
    if (sonore()) SONS.machine();
    const sesCartes = produit[1]! > 100 ? [{ t: `SES CARTES : FOIS ${enFois(produit[1]!)}`, ton: "creme" }] : [];
    // Le nom d'en face en titre, sur deux lignes s'il est trop large (le titre d'un boss).
    if (!(await annoncer([...titreEnLignes(adversaire.nom).map((t) => ({ t, ton: "rouge", titre: true })), { t: P1.length && d[1] ? `${nom1.toUpperCase()} : FOIS ${enFois(d[1].mult)}` : "RIEN DE POSÉ", ton: "creme" }, ...sesCartes, ...(r.farces[1] ? [{ t: "SA FARCE : SCORE DOUBLÉ", ton: "creme" }] : []), { t: `SCORE ${P1.length ? enCours[1] : 0}`, ton: "score" }], 1900, "machine"))) return;
    // 5. Les pièges (version 3) : un à la fois, dans l'ordre du moteur, chacun avec son geste (le jeton volé, copié,
    // retourné, renvoyé ; la mine, le missile) et les deux scores juste après lui. Une partie commencée avant la version 3
    // n'a ni ces scores ni l'issue : ses pièges volent, comptés ici.
    // Après un piège, le calcul garde le lien entre ses cases : le multiplicateur devient le score divisé par la force.
    const apresLePiege = (sc: [number, number]): void => {
      for (let i = 0; i < 2; i++) {
        const f = s.calc.force[i];
        if (f && s.calc.fois[i] !== null && sc[i] !== s.calc.score[i]) s.calc.fois[i] = enFois(Math.floor((100 * sc[i]!) / f));
      }
      s.calc.score = sc;
    };
    const geste = (pg: NonNullable<typeof r.pieges>[number]): void => {
      const o = 1 - pg.camp;
      const depuis = pg.k >= 0 ? fx.carteDOu(`c${pg.camp}-${pg.k}`) : (document.querySelector(`.mg-joueur-${pg.camp ? "machine" : "moi"} .mg-armes`) ?? fx.caseDuCalcul(`score-${pg.camp}`));
      const vers = pg.carte >= 0 ? fx.carteDOu(`c${o}-${pg.carte}`) : null;
      const texte = `FOIS ${enFois(pg.fois)}`;
      if (pg.issue === "prend") {
        if (pg.sorte === MIROIR) fx.copie(vers, depuis, texte);
        else if (pg.sorte === TRAHISON) fx.retourne(vers, texte);
        else if (vers) fx.vol(vers, depuis, texte);
      } else if (pg.issue === "leurre" || pg.issue === "bouclier" || pg.issue === "chef" || pg.issue === "sam") {
        fx.rebond(depuis, fx.carteDOu(`c${o}-0`) ?? fx.caseDuCalcul(`score-${o}`));
      } else if (pg.issue === "saute") fx.mine([...document.querySelectorAll(`.mg-socle [data-ou^="c${o}-"]`)]);
      else if (pg.issue === "explose") fx.missile(depuis, fx.bandeDe(o), `MOINS ${V3.silo}`);
      else if (pg.issue === "desamorce") fx.rebond(depuis, fx.bandeDe(o));
    };
    // Les marques qui restent sur les cartes jusqu'au coup : la carte volée, copiée ou retournée, et le piège qui l'a fait ;
    // le piège paré, et la carte qui l'a paré.
    const marquer = (pg: NonNullable<typeof r.pieges>[number]): void => {
      const o = 1 - pg.camp;
      if (pg.issue === "prend" && pg.carte >= 0) {
        bulle(`c${o}-${pg.carte}`, pg.sorte === MIROIR ? "COPIÉ" : pg.sorte === TRAHISON ? "RETOURNÉ" : "VOLÉ", "vole");
        if (pg.k >= 0) bulle(`c${pg.camp}-${pg.k}`, pg.sorte === TRAHISON ? "IL DIVISE" : pg.sorte === MIROIR ? `FOIS ${enFois(pg.fois)} DEUX FOIS` : `PLUS FOIS ${enFois(pg.fois)}`, "prise");
      } else if (pg.issue === "leurre" || pg.issue === "bouclier" || pg.issue === "chef" || pg.issue === "sam" || pg.issue === "desamorce") {
        if (pg.k >= 0) bulle(`c${pg.camp}-${pg.k}`, "PARÉ", "pare");
        const j = (o ? P1 : P0).findIndex((x) => (pg.issue === "bouclier" ? x.effet !== PIEGE && x.genre === BOUCLIER : x.effet === PIEGE && x.sorte === LEURRE));
        if (j >= 0) bulle(`c${o}-${j}`, "PARADE", "pare");
      }
    };
    for (const pg of r.pieges ?? []) {
      const a = annonceDuPiege(pg);
      const o = 1 - pg.camp;
      const avantLui: [number, number] = [enCours[0]!, enCours[1]!];
      if (pg.apres) {
        enCours[0] = pg.apres[0];
        enCours[1] = pg.apres[1];
      } else {
        enCours[o] = Math.floor((enCours[o]! * 100) / pg.fois);
        enCours[pg.camp] = Math.floor((enCours[pg.camp]! * pg.fois) / 100);
      }
      s.eclats = new Set([pg.k >= 0 ? `c${pg.camp}-${pg.k}` : "", pg.carte >= 0 ? `c${o}-${pg.carte}` : "", (pg.carte2 ?? -1) >= 0 ? `c${o}-${pg.carte2}` : ""].filter(Boolean));
      secouer(a.fort);
      window.setTimeout(() => geste(pg), 60);
      marquer(pg);
      apresLePiege([enCours[0]!, enCours[1]!]);
      if (sonore()) SONS.piege(pg.camp === 0);
      // Le récit : qui joue quel piège, ce qu'il fait et sur quelle carte, puis les scores avant et après lui.
      const recit = recitDuPiege({ ...pg, apres: [enCours[0]!, enCours[1]!] }, [P0, P1], avantLui);
      if (!(await annoncer(recit.map((t, i) => ({ t, ton: i === 0 ? "violet" : / DEVIENT /.test(t) ? "or" : "creme" })), 2600, "piege"))) return;
    }
    if (r.pieges?.length) apresLePiege([r.scores[0], r.scores[1]]);
    // 6. Le coup, avant de partir : qui gagne et de combien, ce que frappe sa combinaison, son avance, le coup.
    const parts = partsDuCoup(r);
    s.calc.coup = parts.at(-1) ?? null;
    if (!(await annoncer(parts.map((t, i) => ({ t, ton: i === 0 ? (r.gagnant === 1 ? "rouge" : "or") : i === parts.length - 1 && r.gagnant >= 0 ? "score" : "creme" })), 2300, r.gagnant === 1 ? "machine" : "combinaison"))) return;
    z.annonce = null;
    s.rubanCle++;
    montrer();
    await attendre(650);
    if (!encore()) return;
    s.comptees = [0, 0];
    s.eclats = new Set();
    bulles.current = [];
    // Le coup part.
    const w = r.gagnant;
    const titreDuResultat = w === 0 ? "TU GAGNES" : w === 1 ? `${adversaire.nom} GAGNE` : r.melee ? "MÊLÉE : CHACUN PERD" : "ÉGALITÉ";
    s.lignes = [];
    const lignesDuTitre = w === 1 ? titreEnLignes(titreDuResultat) : [titreDuResultat];
    (s as unknown as { resultat: unknown }).resultat = { titre: titreDuResultat, lignes: lignesDuTitre, scores: `${r.scores[0]} CONTRE ${r.scores[1]}`, w };
    if (w === 0) window.setTimeout(() => fx.victoire(), 60);
    if (r.fini) SONS.fin(r.fini.gagnant === 0 ? 1 : r.fini.gagnant === 1 ? -1 : 0);
    else if (w >= 0) SONS.coup(r.degats, w === 0);
    else if (r.melee) SONS.melee();
    else SONS.egalite();
    if (w >= 0) { const sc = r.scores[w] ?? 0; window.setTimeout(() => fx.secousse(sc), 60); }
    montrer();
    const noter = (t: string): void => {
      s.journal = [...s.journal, t];
    };
    if (plans.coup !== null && !vite.current && !sansMouvement()) {
      // La cinématique du coup, avec les vraies jauges : le territoire avant le coup, puis après ses dégâts.
      const v = r.vieAvant, m = s.maxs, perdant = 1 - plans.coup;
      const apresLeCoup = (i: 0 | 1): number => (i === perdant ? v[i] - r.degats : v[i]);
      await jouer("coup", {
        attaquant: plans.coup,
        jauges: { toi: [partDeLaJauge(v[0], m[0]), partDeLaJauge(apresLeCoup(0), m[0])], lui: [partDeLaJauge(v[1], m[1]), partDeLaJauge(apresLeCoup(1), m[1])] },
      });
      if (!encore()) return;
    } else if (w >= 0 && !vite.current && !sansMouvement()) {
      s.coup = { w, n: r.degats, arrive: false, fondu: false };
      montrer();
      await attendre(80);
      if (!encore()) return;
      s.coup = { ...s.coup, arrive: true };
      montrer();
      await attendre(780);
      if (!encore()) return;
      s.coup = { ...s.coup, fondu: true };
      montrer();
      await attendre(320);
      if (!encore()) return;
      s.coup = null;
    }
    if (w >= 0 && !r.degats) noter("LA DÉFENSE ARRÊTE LE COUP");
    if (w >= 0) {
      const c = w ? avant.machine : avant.moi;
      if (c.comp === CIEL) {
        bulle(`f${w}`, signe(c.comp_n), "force");
        noter(`${QUI[w]} : FAMILIER, ${signe(c.comp_n)} À LA SUIVANTE`);
      }
    }
    montrer();
    // Le territoire, mouvement par mouvement, avec sa cause.
    for (const m of r.mouvements) {
      s.vies = [...s.vies] as [number, number];
      s.vies[m.camp as 0 | 1] += m.n;
      s.deltas = [...s.deltas] as Spectacle["deltas"];
      s.deltas[m.camp as 0 | 1] = m.n ? { t: signe(m.n), gain: m.n > 0 } : null;
      const cause = (CAUSES[m.cause] ?? m.cause).toUpperCase();
      noter(m.n ? `${QUI[m.camp as 0 | 1]} : ${cause} ${signe(m.n)}` : `${QUI[m.camp as 0 | 1]} : ${cause}`);
      if (sonore() && m.cause === "usure") SONS.usure(Math.round(-m.n / 8));
      else if (sonore() && m.cause === "pillage") SONS.pillage();
      montrer();
      await attendre(560);
      if (!encore()) return;
    }
    for (const a of r.alliances) {
      noter(`${QUI[a.camp as 0 | 1]} : ALLIANCE ${nomDeLaFamille(a.fam).toUpperCase()}`);
      montrer();
      await attendre(650);
      if (!encore()) return;
    }
    // Le compte juste : rien au-dessus du maximum, et le territoire qu'une famille ajoute.
    s.vies = [apres.moi.vie, apres.machine.vie];
    s.maxs = [apres.moi.vie_max, apres.machine.vie_max];
    s.deltas = [null, null];
    bulles.current = [];
    montrer();
    // Ta victoire, en dernier plan d'un duel gagné.
    if (plans.victoire) {
      await jouer("victoire");
      if (!encore()) return;
    }
    setPhase("apres");
    vite.current = false;
    montrer();
  }

  /** La manche suivante : la nouvelle main, la pose cachée de la machine ; ou la fin. */
  const suite = (): void => {
    const s = spec.current;
    if (partie.fini) {
      spec.current = null;
      setPhase("fin");
      return;
    }
    const avant = new Set(s ? s.avant.moi.main : []);
    setNouvelles(new Set(partie.moi.main.filter((x) => !avant.has(x))));
    spec.current = null;
    bulles.current = [];
    setMessage(null);
    setPose([]);
    SONS.front(partie.moi.front);
    setPhase("choix");
  };
  // La manche suivante vient seule, sans « Suite » (29 novembre 2026) ; le bouton la fait venir tout de suite, et en pause ou
  // sans animations (WCAG 2.2.1), elle attend le bouton.
  const suiteRef = useRef(suite);
  suiteRef.current = suite;
  useEffect(() => {
    if (phase !== "apres" || sansMouvement()) return;
    const t = window.setTimeout(() => suiteRef.current(), 2600);
    return () => window.clearTimeout(t);
  }, [phase]);

  const leBouton = (): void => {
    if (phase === "jeter") void jeter();
    else if (phase === "choix") void poser();
    else if (phase === "revele") passer();
    else if (phase === "apres") suite();
  };

  /* ---------- Ce que montre la planche ---------- */
  const s = enSpectacle ? spec.current! : null;
  const r = s?.manche.rapport ?? null;
  const vies: [number, number] = s ? s.vies : [partie.moi.vie, partie.machine.vie];
  const maxs: [number, number] = s ? s.maxs : [partie.moi.vie_max, partie.machine.vie_max];
  const mesPosees: { place: number; id: string }[] = s && r ? r.poses[0].map((place, k) => ({ place, id: s.manche.cartes[0][k]! })) : pose.map((place) => ({ place, id: idDe(place) }));
  const enMain = vue.moi.main.filter((x) => !(s && r ? r.poses[0].includes(x) : pose.includes(x)));
  const machinePosees = s ? s.manche.cartes[1].length : phase === "fin" ? 0 : partie.machine.posees;
  const machineJetees = s ? s.manche.jetees[1] : partie.machine.jetees;
  const derniere = vue.manches.at(-1) ?? null;
  const dessusMachine = vue.machine.defausse > 0 && derniere ? (derniere.cartes[1].at(-1) ?? null) : null;
  const dessusMoi = vue.moi.defausse.length ? idDe(vue.moi.defausse.at(-1)!) : null;
  const num = s ? s.manche.rapport.num : partie.manche;
  const toutes = useMemo(() => vue.moi.main.map(idDe), [vue]);
  const familles = useMemo(() => famillesEnJeu(toutes), [toutes]);
  const couleurDe = new Map(familles.map((f) => [f.fam, f.couleur]));
  const mesBulles = [...bullesDuDebut, ...(s ? bulles.current : [])];
  const bullesDe = (ou: string) =>
    mesBulles
      .filter((b) => b.ou === ou)
      .map((b) => (
        <span key={b.cle} class={`mg-pop mg-pop-${b.ton}`}>
          <Px t={b.texte} couleur="creme" />
        </span>
      ));
  const usure = usureDe(num, cm, ca);
  const usureSuivante = usureDe(num + 1, cm, ca);

  /* ---------- Les morceaux ---------- */
  const carteEnJeu = (place: number, id: string, o: { posee?: boolean; ou?: string; k?: number; camp?: 0 | 1 } = {}): JSX.Element => {
    const c = CARTE_DE_LA_MAIN.get(id);
    const fam = c && c.fam >= 0 && couleurDe.has(c.fam) ? c.fam : null;
    const camp = o.camp ?? 0;
    const k = o.k ?? -1;
    const compte = s !== null && k >= 0 && k < s.comptees[camp];
    const eclat = s !== null && k >= 0 && s.eclats.has(`c${camp}-${k}`);
    const classes = [
      "mg-carte mg-cc",
      fam !== null ? "mg-fam" : "",
      fam !== null && fam === allumee ? "mg-meme" : "",
      o.posee ? "mg-posee" : "",
      o.posee && phase === "choix" && detail && detail.combinaison > 0 ? "mg-dans-combi" : "",
      nouvelles.has(place) && !o.posee ? "mg-arrive" : "",
      phase === "jeter" && ajeter.includes(place) ? "mg-a-jeter" : "",
      jetees.includes(place) ? "mg-jetee" : "",
      compte ? "mg-compte-ici" : "",
      eclat ? "mg-eclat" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const presse = o.posee || (phase === "jeter" && ajeter.includes(place));
    const fiche = ficheDeLaMain(id);
    const fetiche = camp === 0 && cm.paquet[place]?.id === id && !!cm.paquet[place]?.fetiche;
    const prise = camp === 0 && !!vue.moi.v3?.otages.some((x) => x.place === place);
    const etiquette = camp === 0 && !s ? etiquettes.get(place) : undefined;
    return (
      <div key={`p${place}`} class={classes} data-ou={o.ou} data-vif={etiquette && etiquette.ton !== "piege" ? `Maintenant : ${etiquette.haut.toLowerCase()}, ${etiquette.bas}` : undefined} data-loupe={`o:${id}${fetiche ? ":f" : ""}`} data-vol={place} data-fam={fam ?? undefined} data-fx={eclat ? (fiche?.rarete ?? "base") : undefined} style={fam !== null ? `--fam:${couleurDe.get(fam)}` : undefined}>
        <CarteDuDuel id={id} fetiche={fetiche} vif={etiquette} bouton={{ onClick: () => basculer(place), "aria-pressed": presse ? "true" : "false", "data-place": String(place) }} />
        {prise && (
          <span class="mg-insigne mg-insigne-prise">
            <Px t="PRISE" couleur="creme" dit="Prise en face" />
          </span>
        )}
        {fetiche && (
          <span class="mg-insigne mg-insigne-fetiche">
            <Px t="FÉTICHE" couleur="encre" dit="Ta fétiche" />
          </span>
        )}
        {o.posee && !s && place === placeVisee && cible && (
          <span class={`mg-visee ${cible.protege ? "mg-visee-protegee" : ""}`} title={cible.protege ? `${cible.ligne}. ${cible.protege}` : cible.ligne}>
            {cible.marque}
          </span>
        )}
        {o.ou && bullesDe(o.ou)}
      </div>
    );
  };

  const place = (z: Zone, classe: string, enfant: ComponentChildren, cle?: string): JSX.Element => (
    <div key={cle} class={`mg-place ${classe}`} style={{ left: px(z.x), top: px(z.y) }}>
      {enfant}
    </div>
  );

  const tas = (z: typeof Z.moi | typeof Z.machine, nPioche: number, nDefausse: number, dessus: string | null): JSX.Element[] => [
    place(
      z.pioche,
      z === Z.moi ? "mg-pioche mg-pioche-moi" : "mg-pioche",
      <>
        {Array.from({ length: Math.min(3, nPioche) }, (_, i) => (
          <Dos key={i} classe={`mg-tas-${i}`} />
        ))}
        <span class="mg-compte">
          <Px t={String(nPioche)} couleur="creme" dit={pluriel(nPioche, "carte dans la pioche", "cartes dans la pioche")} />
        </span>
      </>,
      "pioche",
    ),
    place(
      z.defausse,
      "mg-defausse",
      <>
        {dessus && nDefausse > 0 && (
          <div class="mg-carte mg-cc mg-inerte">
            <CarteDuDuel id={dessus} />
          </div>
        )}
        <span class="mg-compte">
          <Px t={String(nDefausse)} couleur="creme" dit={pluriel(nDefausse, "carte dans la défausse", "cartes dans la défausse")} />
        </span>
      </>,
      "defausse",
    ),
  ];

  // Le chef et la réserve, sous ta carte, le temps du choix (version 3).
  const actionsV3 =
    phase === "choix" && v3 && (chef > 0 || reservePrete) ? (
      <div class="mg-actions" role="group" aria-label="Ton chef et ta réserve">
        {chef > 0 && (
          <button
            type="button"
            class={`jeu-btn jeu-n9 mg-chef ${v3.chefCetteManche ? "jeu-btn-clair" : "jeu-btn-bleu"}`}
            aria-pressed={v3.chefCetteManche ? "true" : "false"}
            aria-disabled={v3.chefFait || (chef === CORBEAU && v3.chefCetteManche) || envoi ? "true" : "false"}
            aria-label={`Ton chef, ${NOMS_DES_CHEFS[chef] ?? ""} : ${TEXTES_DES_CHEFS[chef] ?? ""}${v3.chefFait ? " Déjà joué." : v3.chefCetteManche ? " Prêt pour cette manche." : ""}`}
            title={`${NOMS_DES_CHEFS[chef] ?? ""} : ${TEXTES_DES_CHEFS[chef] ?? ""}${v3.chefFait ? " Déjà joué." : ""}`}
            onClick={() => void jouerLeChef()}
            data-testid="main-chef"
          >
            <Px t={v3.chefFait ? "CHEF JOUÉ" : v3.chefCetteManche ? "CHEF PRÊT" : "CHEF"} couleur={v3.chefCetteManche ? "encre" : "creme"} muet />
          </button>
        )}
        {reservePrete && (
          <button
            type="button"
            class="jeu-btn jeu-btn-bleu jeu-n9 mg-reserve-btn"
            aria-expanded={reserveOuverte ? "true" : "false"}
            aria-disabled={envoi ? "true" : "false"}
            aria-label="Ta réserve : une fois par duel, la carte choisie de ta main contre une de ta réserve"
            title="Une fois par duel : la carte choisie de ta main contre une de ta réserve"
            onClick={ouvrirLaReserve}
            data-testid="main-reserve"
          >
            <Px t="RÉSERVE" couleur="creme" muet />
          </button>
        )}
      </div>
    ) : null;

  const camp = (qui: "moi" | "machine"): JSX.Element => {
    const i = qui === "moi" ? 0 : 1;
    const f = qui === "moi" ? monFamilier : familierMachine;
    const texte = qui === "moi" ? texteMien : texteMachine;
    const v = Math.max(0, vies[i]!);
    const max = maxs[i]!;
    const banniere = qui === "moi" ? p.joueur.banniere : p.banniereDeLaMachine;
    const delta = s?.deltas[i] ?? null;
    const lui = Math.max(0, vue.machine.main - machinePosees);
    // L'espion (une carte) et l'augure (toute la main) montrent des cartes d'en face, hors de sa pose, le temps du choix.
    const vues = s ? [] : (vue.machine.vues ?? []).slice(0, lui);
    const armes = piegesArmesEnMots((qui === "moi" ? vue.moi : vue.machine).v3?.armes ?? [], qui === "moi");
    const z = Z[qui].joueur;
    return (
      <div class={`mg-joueur mg-joueur-${qui} ${aide !== null && ETAPES[aide]!.ici === qui ? "mg-aide-ici" : ""}`} style={mesure.etroite ? undefined : { left: px(z.x), top: px(z.y) }}>
        <div class="mg-camp-gauche">
          <div class="mg-macarte" tabIndex={0} role="img" aria-label={qui === "moi" ? "Ta carte" : `La carte ${adversaire.de}`} data-loupe={`m:${qui}`}>
            <MaCarteDuDuel tenue={qui === "moi" ? p.joueur.tenue : adversaire.tenue} banniere={banniere} finition={qui === "moi" ? p.joueur.finition : null} nom={QUI[i]} />
          </div>
          {qui === "machine" && (
            <div class="mg-main-lui" role={vues.length ? "group" : "img"} aria-label={`${lui === 1 ? "Une carte en main" : `${lui} cartes en main`}${vues.length ? `, dont ${vues.length === 1 ? "une que tu vois" : `${vues.length} que tu vois`}` : ""}`}>
              {Array.from({ length: lui }, (_, k) => {
                const id = vues[k];
                const f = id ? ficheDeLaMain(id) : null;
                return id && f ? (
                  <div key={`v${k}`} class="mg-carte mg-cc mg-vue-lui" data-loupe={`o:${id}`} tabIndex={0} role="img" aria-label={`Une carte de sa main que tu vois : ${f.nom}`} title="Une carte de sa main que tu vois">
                    <CarteDuDuel id={id} />
                  </div>
                ) : (
                  <Dos key={k} />
                );
              })}
            </div>
          )}
        </div>
        <div class="mg-camp-droite">
          {f && texte ? (
            <div class="mg-carte mg-cc mg-familier" tabIndex={0} data-loupe={`f:${f.id}`} aria-label={`${qui === "moi" ? "Ton familier" : `Le familier ${adversaire.de}`} : ${f.nom}. ${texte}`}>
              <CarteDuCompagnon familier={f} texte={texte} />
              {bullesDe(`f${i}`)}
            </div>
          ) : (
            qui === "moi" && <span class="mg-sans-familier">{bullesDe("f0")}</span>
          )}
          {armes && (
            <span class="mg-armes" role="status">
              <Px t={armes} couleur="creme" />
            </span>
          )}
          {qui === "moi" && actionsV3}
          <div class="mg-identite">
            <div class={`jeu-tube jeu-n9 mg-bande ${delta?.gain ? "mg-bande-gain" : ""}`} role="meter" aria-label={qui === "moi" ? "Ton territoire" : `Le territoire ${adversaire.de}`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={v}>
              <span class="mg-fantome" style={{ width: `${((100 * Math.min(max, v)) / Math.max(1, max)).toFixed(2)}%` }} aria-hidden="true" />
              <span class={`mg-plein ${banniere ? "" : "mg-plein-uni"}`} style={{ width: `${((100 * Math.min(max, v)) / Math.max(1, max)).toFixed(2)}%`, backgroundImage: banniere ? `url("${banniere}")` : undefined }} />
              <span class="mg-chiffre">
                <Px t={String(v)} couleur="creme" muet />
              </span>
            </div>
            <span class="mg-sur">
              <Px t={`SUR ${max}`} couleur="texte" muet />
            </span>
            <span class={`mg-delta ${delta ? "mg-montre" : ""} ${delta?.gain ? "mg-gain" : ""}`} aria-hidden="true">
              <Px t={delta?.t ?? " "} couleur="creme" muet />
            </span>
          </div>
        </div>
      </div>
    );
  };

  /* ---------- Le panneau ---------- */
  const lignesDuPanneau = (): { lignes: Ligne[]; dit: string; idees: boolean } => {
    if (s) {
      // La main lisible : le calcul tient le haut du panneau ; dessous, la dernière ligne du journal.
      const journal = s.journal.slice(-1).map((t, i, l): Ligne => ({ t, c: "doux", cl: "mg-combi-detail mg-journal mg-tombe", plie: true, cle: s.journal.length - l.length + i }));
      const k = s.calc;
      const dit = [0, 1].map((i) => (k.score[i] === null ? "" : `${i ? "La machine" : "Toi"} : force ${k.force[i] ?? 0}, fois ${k.fois[i] ?? 1}, score ${k.score[i]}`)).filter(Boolean);
      return { lignes: journal, dit: [...dit, k.coup ?? "", ...s.journal].filter(Boolean).join(". ").toLowerCase(), idees: false };
    }
    if (phase === "jeter") {
      const k = ajeter.length;
      return {
        lignes: [
          { t: message ? message.toUpperCase() : "DÉFAUSSE", c: "or", cl: "mg-combi-nom" },
          { t: k ? pluriel(k, "CARTE À JETER", "CARTES À JETER") : `CHOISIS DE 1 À ${REGLES.defausseMax} CARTES`, c: "texte", cl: "mg-combi-score" },
          { t: "TU EN PIOCHES AUTANT", c: "doux", cl: "mg-combi-detail" },
        ],
        dit: [message, "Défausse", k ? `${k} à jeter` : `Choisis de 1 à ${REGLES.defausseMax} cartes`, "Tu en pioches autant"].filter(Boolean).join(". "),
        idees: false,
      };
    }
    const l: Ligne[] = [];
    if (message) l.push({ t: message.toUpperCase(), c: "or", cl: "mg-combi-nom" });
    if (!pose.length || !detail) {
      const u = usure ? `USURE CETTE MANCHE : ${usure}` : usureSuivante ? `USURE À LA PROCHAINE : ${usureSuivante}` : null;
      if (!message && !idees.length) l.push({ t: `MANCHE ${num}`, c: "or", cl: "mg-combi-nom" });
      if (u) l.push({ t: u, c: "texte", cl: "mg-combi-score" });
      if (!idees.length) l.push({ t: `CHOISIS DE 1 À ${cm.limite} CARTES`, c: "doux", cl: "mg-combi-detail" });
      else l.push({ t: "TES COMBINAISONS", c: "doux", cl: "mg-combi-detail" });
      return { lignes: l, dit: [message, `Manche ${num}`, u?.toLowerCase(), `Choisis de 1 à ${cm.limite} cartes`].filter(Boolean).join(". "), idees: idees.length > 0 };
    }
    const nom = detail.combinaison === 3 && detail.alliance >= 0 ? `Alliance ${nomDeLaFamille(detail.alliance)}` : (NOMS_DES_COMBINAISONS[detail.combinaison] ?? "");
    // La main lisible : le multiplicateur entier (combinaison, camp et cartes), pour que la force fois lui donne le score.
    const fois = enFois(Math.floor((multTotal(detail) * detail.foisCartes) / 100));
    const recette = RECETTES_DES_COMBINAISONS[detail.combinaison] ?? "";
    if (!message) l.push({ t: nom.toUpperCase(), c: "or", cl: "mg-combi-nom mg-tampon", id: `n${nom}` });
    if (recette) l.push({ t: recette.toUpperCase(), c: "doux", cl: "mg-combi-detail mg-recette", id: `r${recette}` });
    l.push({ t: `FORCE ${detail.somme} FOIS ${fois}`, c: "texte", cl: "mg-cpts", cpt: { force: detail.somme, fois } });
    l.push({ t: `SCORE ${detail.score}`, c: "texte", cl: "mg-combi-score" });
    const places = placesDeLaPose(P);
    if (!recette) l.push({ t: `${places} SUR ${placesMax} PLACES`, c: "doux", cl: "mg-combi-detail" });
    return { lignes: l, dit: message ?? `${nom}, fois ${fois} : ${detail.score}. ${places} sur ${placesMax} places.`, idees: false };
  };
  const panneau = lignesDuPanneau();

  /* ---------- Le bouton ---------- */
  const bleu = phase === "revele";
  const motDuBouton = phase === "jeter" ? "JETER" : phase === "choix" ? "POSER" : phase === "revele" ? "PASSER" : "MANCHE SUIVANTE";
  const ditDuBouton = phase === "jeter" ? "Jeter les cartes marquées" : phase === "choix" ? "Poser" : phase === "revele" ? "Passer la révélation" : partie.fini ? "Voir la fin du duel" : "Manche suivante";
  const boutonGris = envoi || (phase === "choix" && !pose.length) || (phase === "jeter" && !ajeter.length);
  const reste = partie.moi.defausses;

  const hud = (
    <div class="mg-hud" style={mesure.etroite ? undefined : { left: px(Z.moi.hud.x), top: px(Z.moi.hud.y) }}>
      <div class={`jeu-panneau jeu-n9 mg-combi ${s ? "mg-combi-calc" : ""}`} role="status" aria-live="polite" aria-label={panneau.dit}>
        {s && <LeCalcul calc={s.calc} />}
        {panneau.lignes.map((l, i) =>
          l.cpt ? (
            <span key={`c${i}`} class={l.cl} aria-hidden="true">
              <span key={`f${l.cpt.force}`} class="mg-cpt mg-cpt-force">
                <Px t={String(l.cpt.force)} couleur="creme" muet />
              </span>
              <span class="mg-cpt-mot">
                <Px t="FOIS" couleur="doux" muet />
              </span>
              <span key={`x${l.cpt.fois ?? ""}`} class={`mg-cpt mg-cpt-fois ${l.cpt.fois ? "" : "mg-cpt-attend"}`}>
                <Px t={l.cpt.fois ?? "?"} couleur="creme" muet />
              </span>
            </span>
          ) : (
            <span key={l.cle !== undefined ? `k${l.cle}` : l.id ?? `l${i}`} class={l.cl}>
              <Px t={l.t} couleur={l.c} plie={l.plie} muet />
            </span>
          ),
        )}
        {panneau.idees &&
          idees.map((x) => (
            <button
              key={x.places.join()}
              type="button"
              class={`mg-idee mg-idee-c${x.nom.startsWith("Alliance") ? 3 : Math.max(0, NOMS_DES_COMBINAISONS.indexOf(x.nom as never))}`}
              aria-label={`Poser ${x.nom.toLowerCase()}, ${x.score}`}
              title="Choisir ces cartes"
              onMouseEnter={() => montrerLIdee(x.places)}
              onMouseLeave={() => montrerLIdee([])}
              onFocus={() => montrerLIdee(x.places)}
              onBlur={() => montrerLIdee([])}
              onClick={() => {
                if (phase !== "choix" || envoi) return;
                SONS.clic();
                montrerLIdee([]);
                noterLesVols();
                setPose(x.places.slice());
                setMessage(null);
              }}
            >
              <span class="mg-idee-nom">
                <Px t={x.nom.toUpperCase()} couleur="creme" relief="ombre" muet />
              </span>
              <span class="mg-idee-score">
                <Px t={String(x.score)} couleur="creme" relief="ombre" muet />
              </span>
            </button>
          ))}
      </div>
      <div class={`mg-boutons ${aide !== null && ETAPES[aide]!.ici === "boutons" ? "mg-aide-ici" : ""}`}>
        {(phase === "choix" || phase === "jeter") && (
          <button
            type="button"
            class="jeu-btn jeu-btn-bleu jeu-n9 mg-jeter"
            aria-disabled={phase === "choix" && !reste ? "true" : "false"}
            aria-label={phase === "jeter" ? "Annuler la défausse" : reste ? "Défausser : jeter de 1 à 3 cartes et en piocher autant" : "Défausser : déjà faite cette manche"}
            title={phase === "jeter" ? "Garder ces cartes" : reste ? "Jeter de 1 à 3 cartes et en piocher autant, une fois par manche" : "Une défausse par manche : déjà faite"}
            onClick={versLaDefausse}
            data-testid="main-defausser"
          >
            <Px t={phase === "jeter" ? "ANNULER" : "DÉFAUSSER"} couleur="creme" muet />
          </button>
        )}
        {phase !== "fin" && (
          <button type="button" class={`jeu-btn jeu-n9 mg-poser ${bleu ? "jeu-btn-bleu" : ""}`} aria-disabled={boutonGris ? "true" : "false"} aria-label={ditDuBouton} onClick={leBouton} data-testid="main-poser">
            <Px t={motDuBouton} couleur={bleu ? "creme" : "encre"} muet />
          </button>
        )}
      </div>
      {reserveOuverte && phase === "choix" && pose.length === 1 && (
        <div
          class="jeu-panneau jeu-n9 mg-reserve"
          role="dialog"
          aria-label="Ta réserve : choisis la carte qui entre"
          onKeyDown={(e) => {
            if (e.key === "Escape") setReserveOuverte(false);
          }}
          data-testid="main-reserve-panneau"
        >
          <span class="mg-px">
            <Px t="TA RÉSERVE : CHOISIS LA CARTE QUI ENTRE" couleur="texte" plie muet />
          </span>
          <div class="mg-reserve-cartes">
            {reserve.map((id, k) => {
              const f = ficheDeLaMain(id);
              return (
                <div key={`r${k}`} class="mg-carte mg-cc" data-loupe={`o:${id}`}>
                  <CarteDuDuel id={id} bouton={{ onClick: () => void echanger(k), "aria-label": `Faire entrer ${f?.nom ?? id}${f ? `. ${f.nomDeLEffet ?? "Effet"} : ${f.texteDeLaCarte}` : ""}` }} />
                </div>
              );
            })}
          </div>
          <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={() => setReserveOuverte(false)} data-testid="main-reserve-fermer">
            <Px t="FERMER" couleur="creme" />
          </button>
        </div>
      )}
    </div>
  );

  const familleDuGroupe = (place: number): number | null => {
    const c = CARTE_DE_LA_MAIN.get(idDe(place));
    return c && c.fam >= 0 && couleurDe.has(c.fam) ? c.fam : null;
  };
  const libres = enMain;
  const largeurDeMain = Math.min(118, Math.floor((900 - (Math.max(1, libres.length) - 1) * 12) / Math.max(1, libres.length)));
  const main = (
    <div
      class={`mg-main ${aide !== null && ETAPES[aide]!.ici === "main" ? "mg-aide-ici" : ""}`}
      role="group"
      aria-label="Ta main"
      style={mesure.etroite ? undefined : `left:${px(Z.moi.main.x)};top:${px(Z.moi.main.y)};--lm:${largeurDeMain}px`}
      data-testid="main-main"
    >
      {familles.map((f) => {
        const cs = libres.filter((x) => familleDuGroupe(x) === f.fam);
        if (!cs.length) return null;
        const nom = nomDeLaFamille(f.fam);
        return (
          <div key={`g${f.fam}`} class="mg-groupe" style={`--fam:${f.couleur}`} role="group" aria-label={`${nom}, ${f.n} sur ${f.pieces} pièces`}>
            {cs.map((x) => carteEnJeu(x, idDe(x)))}
            <span class={`mg-groupe-nom ${f.prete ? "mg-groupe-pret" : ""}`} title={`${nom} : ${f.n} sur ${f.pieces} pièces pour l'alliance.`}>
              <Px t={f.prete ? `${nom.toUpperCase()} : ALLIANCE` : `${nom.toUpperCase()} ${f.n} SUR ${f.pieces}`} couleur="encre" plie muet />
            </span>
          </div>
        );
      })}
      {libres.filter((x) => familleDuGroupe(x) === null).map((x) => carteEnJeu(x, idDe(x)))}
    </div>
  );

  /* ---------- La fin ---------- */
  const fin =
    phase === "fin" ? (
      <FinDeLaPartie partie={partie} joueur={p.joueur} adversaire={adversaire} banniereDeLaMachine={p.banniereDeLaMachine} rejouer={p.rejouer} versLePaquet={p.versLePaquet} />
    ) : null;

  // Le survol (ou le clavier) d'une carte d'une famille allume toute sa famille, en main et posées.
  const suivreLaFamille = (e: Event): void => {
    const c = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(".mg-fam");
    const f = c?.dataset["fam"] !== undefined ? Number(c.dataset["fam"]) : null;
    if (f !== allumee) setAllumee(f);
  };

  const k = mesure.k;
  const ouvert = placesMax > cm.limite && phase === "choix";
  const machineFaces = s ? s.manche.cartes[1] : [];
  const contenuMachine = (i: number): JSX.Element => (
    <>
      {i < machinePosees && <Dos classe={s && i < s.faces ? "mg-retourne" : ""} />}
      {s && machineFaces[i] && (
        <div data-ou={`c1-${i}`} class={`mg-carte mg-cc mg-inerte mg-face ${i < s.faces ? "" : "mg-cachee"} ${i < s.comptees[1] ? "mg-compte-ici" : ""} ${s.eclats.has(`c1-${i}`) ? "mg-eclat" : ""}`} data-fx={ficheDeLaMain(machineFaces[i]!)?.rarete}>
          <CarteDuDuel id={machineFaces[i]!} />
          {bullesDe(`c1-${i}`)}
        </div>
      )}
    </>
  );
  const contenuMoi = (i: number): JSX.Element | null => {
    const c = mesPosees[i];
    return c ? carteEnJeu(c.place, c.id, { posee: true, ou: `c0-${i}`, k: i, camp: 0 }) : null;
  };
  // Le ruban de la machine ne paraît que pendant la révélation (sa force, sa combinaison, son score). Avant, ses dos posés
  // disent combien elle en a posé (29 novembre 2026, demande du pilote : plus de « N POSÉES ») : la phrase reste pour un
  // lecteur d'écran.
  const resultat = (s as unknown as { resultat?: { titre: string; lignes: string[]; scores: string; w: number } } | null)?.resultat ?? null;
  const annonce = (s as unknown as { annonce?: { l: LigneDAnnonce[]; cle: number; genre?: GenreDeFond; niveau?: number } | null } | null)?.annonce ?? null;
  const COULEUR_DE_L_ANNONCE: Record<string, CouleurDEcriture> = { or: "orvif", rouge: "rouge", creme: "creme", violet: "epique" };
  const leResultat = (style?: JSX.CSSProperties): JSX.Element | null =>
    phase === "fin" ? null : annonce ? (
      <div key={`a${annonce.cle}`} class="mg-resultat mg-annonce" style={style} role="status" aria-live="polite" aria-label={annonce.l.map((x) => x.t).join(", ").toLowerCase()}>
        <Fond genre={annonce.genre ?? "combinaison"} niveau={annonce.niveau ?? 1} />
        {annonce.l.map((x, i) => {
          if (x.ton !== "score" && x.ton !== "score-arc") return <Px key={i} t={x.t} couleur={COULEUR_DE_L_ANNONCE[x.ton] ?? "creme"} relief="cerne" muet classe={i === 0 || x.titre ? "mg-resultat-titre" : ""} />;
          const mots = x.t.split(" "), nombre = mots.pop() ?? "";
          return (
            <span key={i} class="mg-ligne-score">
              {mots.length > 0 && <Px t={mots.join(" ")} couleur="creme" relief="cerne" muet />}
              <span class="mg-nombre">
                {[...nombre].map((ch, j) => (
                  <Px key={j} t={ch} couleur={x.ton === "score-arc" ? (fx.COULEURS_DES_CHIFFRES[j % fx.COULEURS_DES_CHIFFRES.length] as CouleurDEcriture) : "creme"} relief="cerne" muet classe={`mg-chiffre mg-chiffre-${j % 8} ${x.ton === "score-arc" ? "mg-chiffre-arc" : ""}`} />
                ))}
              </span>
            </span>
          );
        })}
      </div>
    ) : !resultat ? null : (
      <div class={`mg-resultat ${resultat.w === 0 ? "mg-resultat-gagne" : resultat.w === 1 ? "mg-resultat-perdu" : ""}`} style={style} role="status" aria-live="polite" aria-label={`${resultat.titre}, ${resultat.scores}`.toLowerCase()}>
        <Fond genre={resultat.w === 0 ? "victoire" : resultat.w === 1 ? "defaite" : "egalite"} />
        {resultat.lignes.map((t, i) => (
          <Px key={i} t={t} couleur="creme" relief="cerne" muet classe="mg-resultat-titre" />
        ))}
        <Px t={resultat.scores} couleur="creme" relief="cerne" muet />
      </div>
    );
  const ruban = (style?: JSX.CSSProperties): JSX.Element | null =>
    phase === "fin" || resultat || annonce ? null : s?.ruban ? (
      <span key={`r${s.rubanCle}`} class={`jeu-ruban jeu-n9 mg-posees ${s.rubanCle ? "mg-tombe" : ""}`} style={style}>
        <Px t={s.ruban} couleur="creme" />
      </span>
    ) : s ? null : (
      <span class="sr-only">{`${adversaire.qui} a posé ${machinePosees === 1 ? "une carte" : `${machinePosees} cartes`} face cachée${machineJetees ? ` et en a jeté ${machineJetees}` : ""}.`}</span>
    );
  // Sur un téléphone : pas de planche réduite, les deux poses en grand, l'une au-dessus de l'autre.
  const tel = (
    <div class={`jeu-panneau jeu-n9 mg-tel ${ouvert ? "mg-renfort-ouvert" : ""}`} role="group" aria-label="La planche de jeu">
      <div class="mg-tel-rang">
        {Z.machine.pose.map((_, i) =>
          i < 5 || machinePosees > 5 ? (
            <div key={`m${i}`} class="mg-tel-place mg-place-machine">
              {contenuMachine(i)}
            </div>
          ) : null,
        )}
      </div>
      <div class="mg-tel-front">
        {leResultat()}
        {ruban()}
      </div>
      <div class="mg-tel-rang">
        {Z.moi.pose.map((_, i) =>
          i < 5 || ouvert || mesPosees[5] ? (
            <div key={`t${i}`} class={`mg-tel-place mg-place-moi ${i === 5 ? "mg-renfort" : ""}`}>
              {contenuMoi(i)}
            </div>
          ) : null,
        )}
      </div>
      <div class="mg-tel-tas">
        <span class="mg-pioche-moi mg-tel-pioche">
          <Px t={`TA PIOCHE ${vue.moi.pioche}`} couleur="texte" muet />
        </span>
        <span>
          <Px t={`DÉFAUSSE ${vue.moi.defausse.length}`} couleur="texte" muet />
        </span>
      </div>
      {s?.coup && (
        <span class={`jeu-ruban jeu-n9 mg-coup ${s.coup.w === 0 ? "jeu-ruban-bleu" : ""}`} style={{ left: "50%", top: `${(s.coup.arrive ? 1 - s.coup.w : s.coup.w) === 0 ? 70 : 22}%`, opacity: s.coup.fondu ? "0" : "1" }} aria-hidden="true">
          <Px t={`LE COUP : ${s.coup.n}`} couleur="creme" muet />
        </span>
      )}
    </div>
  );
  const table = (
    <div class={`mg-table ${ouvert ? "mg-renfort-ouvert" : ""}`} role="group" aria-label="La planche de jeu" style={`--k:${k.toFixed(4)}`}>
      <span class="mg-bois" style={{ backgroundImage: urlDeLaPlanche("mg-arene", dessinerLArene) }} aria-hidden="true" />
      {/* La machine : sa pose cachée, sa défausse et sa pioche. */}
      {Z.machine.pose.map((z, i) =>
        place(
          z,
          `mg-place-machine ${i === 5 ? "mg-renfort" : ""}`,
          contenuMachine(i),
          `m${i}`,
        ),
      )}
      {tas(Z.machine, vue.machine.pioche, vue.machine.defausse, dessusMachine)}
      {!mesure.etroite && camp("machine")}
      {ruban({ left: px(BW / 2), top: px(16 + SH + 1) })}
      {leResultat({ left: px(BW / 2), top: px(FRONT_Y) })}
      {/* Toi : ta pose (le renfort ouvre la 6e place), ta pioche et ta défausse. */}
      {Z.moi.pose.map((z, i) => place(z, `mg-place-moi ${i === 5 ? "mg-renfort" : ""}`, contenuMoi(i), `t${i}`))}
      {tas(Z.moi, vue.moi.pioche, vue.moi.defausse.length, dessusMoi)}
      {!mesure.etroite && camp("moi")}
      {s?.coup && (
        <span class={`jeu-ruban jeu-n9 mg-coup ${s.coup.w === 0 ? "jeu-ruban-bleu" : ""}`} style={{ left: px(BW / 2), top: px((s.coup.arrive ? 1 - s.coup.w : s.coup.w) === 0 ? Z.moi.tapis.y + Z.moi.tapis.h / 2 : Z.machine.tapis.y + Z.machine.tapis.h / 2), opacity: s.coup.fondu ? "0" : "1" }} aria-hidden="true">
          <Px t={`LE COUP : ${s.coup.n}`} couleur="creme" muet />
        </span>
      )}
      {!mesure.etroite && phase !== "fin" && hud}
      {!mesure.etroite && phase !== "fin" && main}
      {!mesure.etroite && fin}
    </div>
  );

  return (
    <>
      {p.tete(
        <>
          <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-aide-btn" aria-label="Comment jouer" onClick={() => setAide(0)} data-testid="main-aide">
            <Px t="AIDE" couleur="creme" muet />
          </button>
          <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-aide-btn" aria-label="Le mémo des règles" aria-expanded={memo ? "true" : "false"} onClick={() => setMemo((m) => !m)} data-testid="main-memo">
            <Px t="MÉMO" couleur="creme" muet />
          </button>
        </>,
      )}
      <div ref={zone} class={`mg-plateau mg-entree ${mesure.etroite ? "mg-telephone" : ""} ${phase === "fin" ? "mg-fini" : ""} ${vite.current ? "mg-vite" : ""}`} onPointerOver={suivreLaFamille} onFocusIn={suivreLaFamille} data-testid="main-plateau" data-phase={phase}>
        <div class={`mg-scene ${mesure.etroite ? "mg-etroite" : ""}`}>
          {mesure.etroite && camp("machine")}
          {mesure.etroite ? (
            tel
          ) : (
            <div ref={socle} class="mg-socle" style={{ width: `${BW * U * k}px`, height: `${BH * U * k}px` }}>
              {table}
            </div>
          )}
          {mesure.etroite && camp("moi")}
          {memo && <Memo fermer={() => setMemo(false)} />}
          {aide !== null && (
            <Aide
              n={aide}
              suite={() => {
                if (aide + 1 >= ETAPES.length) {
                  setAide(null);
                  p.onAideVue();
                } else setAide(aide + 1);
              }}
              passer={() => {
                setAide(null);
                p.onAideVue();
              }}
            />
          )}
        </div>
        {mesure.etroite && phase !== "fin" && hud}
        {mesure.etroite && phase !== "fin" && main}
        {mesure.etroite && fin}
      </div>
      <Loupe racine={zone} familiers={{ moi: monFamilier, machine: familierMachine }} textes={{ moi: texteMien, machine: texteMachine }} joueur={p.joueur} adversaire={adversaire} banniereDeLaMachine={p.banniereDeLaMachine} />
    </>
  );
}

/* ---------- L'aide ---------- */

function Aide({ n, suite, passer }: { n: number; suite: () => void; passer: () => void }) {
  const E = ETAPES[n]!;
  const derniere = n === ETAPES.length - 1;
  const premier = useRef<HTMLButtonElement>(null);
  useEffect(() => premier.current?.focus({ preventScroll: true }), [n]);
  return (
    <div class="jeu-panneau jeu-n9 mg-aide" role="dialog" aria-label={`Comment jouer, étape ${n + 1} sur ${ETAPES.length}`} data-testid="main-aide-panneau">
      <span class="mg-px mg-aide-etape">
        <Px t={`ÉTAPE ${n + 1} SUR ${ETAPES.length}`} couleur="doux" />
      </span>
      <span class="mg-px mg-aide-titre">
        <Px t={E.titre} couleur="or" plie />
      </span>
      <p class="mg-aide-texte">{E.texte}</p>
      <div class="mg-aide-boutons">
        <button ref={premier} type="button" class="jeu-btn jeu-n9" onClick={suite}>
          <Px t={derniere ? "JOUER" : "SUITE"} couleur="encre" />
        </button>
        {!derniere && (
          <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={passer}>
            <Px t="PASSER" couleur="creme" />
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- La fin ---------- */

/** La plus belle pose de la partie, de ton côté : son nom, son score et ses cartes. */
export function plusBelleCombinaison(partie: PartieDeLaMain): { nom: string; score: number; cartes: readonly string[] } | null {
  let best: { nom: string; score: number; cartes: readonly string[] } | null = null;
  for (const m of partie.manches) {
    const r = m.rapport;
    if (!m.cartes[0].length) continue;
    if (best && r.scores[0] <= best.score) continue;
    const alliance = r.combinaisons[0] === 3 ? r.alliances.find((a) => a.camp === 0) : undefined;
    best = { nom: alliance ? `Alliance ${nomDeLaFamille(alliance.fam)}` : (NOMS_DES_COMBINAISONS[r.combinaisons[0]] ?? ""), score: r.scores[0], cartes: m.cartes[0] };
  }
  return best;
}

/** Les confettis d'une victoire : aux couleurs des familles et de l'or, une seule pluie, lente. Décor. */
const CONFETTIS = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  d: ((i * 7) % 10) / 6,
  t: 4.5 + ((i * 5) % 7) / 2.5,
  r: ((i * 53) % 360) - 180,
  c: [...COULEURS_DES_FAMILLES, "#ffd84a"][i % 5]!,
}));

function FinDeLaPartie({ partie, joueur, adversaire, banniereDeLaMachine, rejouer, versLePaquet }: { partie: PartieDeLaMain; joueur: JoueurDeLaMain; adversaire: AdversaireDuDuel; banniereDeLaMachine: string; rejouer: () => void; versLePaquet: () => void }) {
  const gagne = partie.verdict === 1;
  const machine = partie.verdict === -1;
  const nul = partie.verdict === 0;
  const best = plusBelleCombinaison(partie);
  const bilan = bilanDuDuel(partie.manches);
  const premier = useRef<HTMLButtonElement>(null);
  useEffect(() => premier.current?.focus({ preventScroll: true }), []);
  return (
    <div class={`jeu-panneau jeu-n9 mg-fin ${gagne ? "mg-fin-gagne" : ""}`} role="group" aria-label="La fin du duel" data-testid="main-fin">
      {gagne && (
        <span class="mg-confettis" aria-hidden="true">
          {CONFETTIS.map((c, i) => (
            <i key={i} style={`--x:${c.x}%;--d:${c.d.toFixed(2)}s;--t:${c.t.toFixed(2)}s;--r:${c.r}deg;--c:${c.c}`} />
          ))}
        </span>
      )}
      <span class={`jeu-ruban jeu-n9 mg-fin-titre ${gagne ? "jeu-ruban-bleu" : ""}`}>
        <Px t={gagne ? "GAGNÉ" : nul ? "ÉGALITÉ" : "PERDU"} couleur="creme" />
      </span>
      <span class="mg-px">
        <Px t={partie.abandon ? "PAR ABANDON" : `À LA MANCHE ${partie.manche}`} couleur="texte" plie />
      </span>
      {partie.manches.length > 0 && (
        <span class="mg-px mg-fin-bilan">
          <Px t={`MANCHES GAGNÉES : ${bilan.manches[0]} CONTRE ${bilan.manches[1]}, TON PLUS GROS COUP : ${bilan.plusGrosCoup}`} couleur="texte" plie />
          <Px t={`TES VOLS : ${bilan.vols}, TES PARADES : ${bilan.parades}, VOLÉS CHEZ TOI : ${bilan.volesChezToi}`} couleur="texte" plie />
        </span>
      )}
      <div class="mg-fin-milieu">
        <div class="mg-fin-carte" role="img" aria-label={machine ? `La carte ${adversaire.de}, qui gagne` : gagne ? "Ta carte, qui gagne" : "Ta carte"}>
          <MaCarteDuDuel tenue={machine ? adversaire.tenue : joueur.tenue} banniere={machine ? banniereDeLaMachine : joueur.banniere} finition={machine ? null : joueur.finition} nom={machine ? adversaire.carte : "TOI"} />
        </div>
        {best && (
          <div class="mg-fin-bloc">
            <span class="mg-px">
              <Px t="TA PLUS BELLE COMBINAISON" couleur="doux" plie />
            </span>
            <span class="mg-px">
              <Px t={`${best.nom.toUpperCase()} : ${best.score}`} couleur="or" plie />
            </span>
            <div class="mg-fin-cartes" role="img" aria-label={`Ses cartes : ${best.cartes.map((id) => ficheDeLaMain(id)?.nom ?? id).join(", ")}`}>
              {best.cartes.map((id, i) => (
                <div key={i} class="mg-carte mg-cc mg-inerte">
                  <CarteDuDuel id={id} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <p class="mg-note mg-avis">{partie.compte ? "Une victoire : 5 pas du pass, la première partie du jour contre cet adversaire." : "Partie d'essai : rien ne se gagne."}</p>
      <div class="mg-fin-boutons">
        <button ref={premier} type="button" class="jeu-btn jeu-n9" onClick={rejouer} data-testid="main-rejouer">
          <Px t="REJOUER" couleur="encre" />
        </button>
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={versLePaquet}>
          <Px t="MON PAQUET" couleur="creme" />
        </button>
      </div>
    </div>
  );
}

/* ---------- La loupe : la carte survolée (ou choisie au clavier) en grand, à côté d'elle ---------- */

function Loupe({
  racine,
  familiers,
  textes,
  joueur,
  adversaire,
  banniereDeLaMachine,
}: {
  racine: { current: HTMLElement | null };
  familiers: { moi: Familier | null; machine: Familier | null };
  textes: { moi: string | null; machine: string | null };
  joueur: JoueurDeLaMain;
  adversaire: AdversaireDuDuel;
  banniereDeLaMachine: string;
}) {
  const [vue, setVue] = useState<{ quoi: string; x: number; y: number; l: number; vif?: string | undefined } | null>(null);
  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    const sous = (e: Event): HTMLElement | null => {
      const c = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-loupe]");
      return c && !c.closest(".mg-inerte") ? c : null;
    };
    const montrer = (c: HTMLElement): void => {
      const quoi = c.dataset["loupe"]!;
      const grande = quoi.startsWith("m:") ? 200 : 250;
      const L = Math.min(grande, window.innerWidth - 24);
      // Une carte d'objet : son effet en clair sous elle (la main lisible), d'où la place en plus.
      const H = quoi.startsWith("m:") ? (L * 80) / 48 + 70 : (L * 98) / 70 + (quoi.startsWith("o:") ? 170 : 90);
      const r = c.getBoundingClientRect();
      // Une carte de la main : la loupe se pose au bout de la main, pour ne cacher ni elle ni sa famille.
      const m = c.closest(".mg-main");
      const a = m ? m.getBoundingClientRect() : r;
      const droite = a.right + 14 + L <= window.innerWidth - 8;
      const gauche = a.left - 14 - L >= 8;
      const x = droite ? a.right + 14 : gauche ? a.left - 14 - L : Math.max(8, Math.min(window.innerWidth - L - 8, r.left + r.width / 2 - L / 2));
      const y = Math.max(8, Math.min(window.innerHeight - H - 8, r.top + r.height / 2 - H / 2));
      setVue({ quoi, x, y, l: L, vif: c.dataset["vif"] });
    };
    const survol = (e: PointerEvent): void => {
      if (e.pointerType === "touch") return;
      const c = sous(e);
      if (c) montrer(c);
      else setVue(null);
    };
    const focus = (e: FocusEvent): void => {
      const c = sous(e);
      if (c) montrer(c);
      else setVue(null);
    };
    const cacher = (): void => setVue(null);
    el.addEventListener("pointerover", survol);
    el.addEventListener("pointerleave", cacher);
    el.addEventListener("focusin", focus);
    el.addEventListener("click", cacher, true);
    window.addEventListener("scroll", cacher, true);
    return () => {
      el.removeEventListener("pointerover", survol);
      el.removeEventListener("pointerleave", cacher);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("click", cacher, true);
      window.removeEventListener("scroll", cacher, true);
    };
  }, []);
  if (typeof document === "undefined") return null;
  let contenu: JSX.Element | null = null;
  if (vue) {
    const [sorte, id, marque] = vue.quoi.split(":") as [string, string, string | undefined];
    if (sorte === "o") {
      const f = ficheDeLaMain(id);
      const x = cartesDuPaquet([id], marque === "f" ? id : null)[0];
      const clair = x ? effetEnClair(x) : null;
      contenu = f ? (
        <div class="mg-carte mg-cc">
          <CarteDuDuel id={id} largeur={vue.l} fetiche={marque === "f"} />
          {clair && (
            <p class="mg-loupe-clair">
              {vue.vif && <b class="mg-loupe-vif">{vue.vif}</b>}
              <span>
                <b>{clair.gras}</b> : {clair.texte}
              </span>
            </p>
          )}
        </div>
      ) : null;
    } else if (sorte === "f") {
      const f = familiers.moi?.id === id ? familiers.moi : familiers.machine?.id === id ? familiers.machine : null;
      const texte = familiers.moi?.id === id ? textes.moi : textes.machine;
      if (f && texte)
        contenu = (
          <div class="mg-carte mg-cc">
            <CarteDuCompagnon familier={f} texte={texte} largeur={vue.l} />
          </div>
        );
    } else if (sorte === "m") {
      const moi = id === "moi";
      contenu = (
        <div class="mg-macarte mg-macarte-grande">
          <MaCarteDuDuel tenue={moi ? joueur.tenue : adversaire.tenue} banniere={moi ? joueur.banniere : banniereDeLaMachine} finition={moi ? joueur.finition : null} nom={moi ? "TOI" : adversaire.carte} />
        </div>
      );
    }
  }
  return createPortal(
    <div class={`mg-loupe ${vue && contenu ? "mg-loupe-vue" : ""}`} aria-hidden="true" inert style={vue ? { width: `${vue.l}px`, left: `${vue.x}px`, top: `${vue.y}px` } : undefined}>
      {contenu}
    </div>,
    document.body,
  );
}

/** La combinaison et le score d'une pose, pour l'écran d'accueil et les tests : ceux que le serveur calculera. */
export function scoreAnnonce(partie: PartieDeLaMain, places: readonly number[]): { score: number; combinaison: number } | null {
  const c = campDuMoteur(partie.moi);
  const a = campDuMoteur(partie.machine, MACHINE_DU_NIVEAU[partie.niveau]);
  const m = masqueDesPlaces(c.main, places);
  if (m <= 0 || refusDeLaPose(c, m)) return null;
  const [score, combinaison] = scoreDe(cartesPosees(c, places, places.map((x) => partie.moi.paquet[x]!)), c, a);
  return { score, combinaison };
}

