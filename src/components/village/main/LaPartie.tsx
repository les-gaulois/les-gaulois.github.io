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
 */
import type { ComponentChildren, JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, mainDeGaulois } from "../../../lib/compte/api";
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
  PARTS,
  combinaisonsDeLaMain,
  enFois,
  famillesEnJeu,
  ficheDeLaMain,
  masqueDesPlaces,
  nomDeLaFamille,
  nomDeLaFamilleDuFamilier,
  rareteDuFamilier,
  sansPoint,
  texteDuBonus,
  texteDuCompagnon,
  usureDe,
} from "../../../lib/village/ecran-main";
import {
  CARTE_DE_LA_MAIN,
  CIEL,
  FERME,
  REGLES,
  VIF,
  bonusDe,
  cartesDuPaquet,
  detailDuScore,
  familierDuDuel,
  placesDeLaPose,
  refusDeLaDefausse,
  refusDeLaPose,
  scoreDe,
  type DetailDuScore,
} from "../../../../supabase/functions/code-discord/duel/main/index";
import { sansMouvement } from "../casino/commun";
import { CarteDuCompagnon, CarteDuDuel, Dos, MaCarteDuDuel, TENUE_DE_LA_MACHINE } from "./CartesDeLaMain";
import { BH, BW, FRONT_Y, SH, SW, U, Z, dessinerLaCarte, type Zone } from "./carte-du-front";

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
type Ton = "force" | "fois" | "chance";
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
}

const QUI = ["TOI", "MACHINE"] as const;
const signe = (n: number): string => (n < 0 ? "MOINS " : "PLUS ") + Math.abs(n);
const px = (cases: number): string => `${cases * U}px`;
const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
/** Le multiplicateur total d'un détail (combinaison et familier), en centièmes. */
const multTotal = (d: DetailDuScore): number => Math.floor((d.mult * d.fois) / 100);

/** Le familier montré pour la machine : un de sa famille et de sa rareté (le serveur ne dit que celles-ci). */
function familierDeLaMachine(fam: number, rang: number, partie: number): Familier | null {
  const famille = nomDeLaFamilleDuFamilier(fam);
  const rarete = rareteDuFamilier(rang);
  const liste = FAMILIERS.filter((f) => f.famille === famille && f.rarete === rarete);
  return liste.length ? liste[partie % liste.length]! : null;
}

/* ---------- L'aide au premier lancement ---------- */

const ETAPES = [
  { titre: "CHOISIS TES CARTES", texte: "Prends 1 à 5 cartes de ta main. Même emplacement, même famille ou une de chaque : ton score est multiplié.", ici: "main" },
  { titre: "POSE-LES", texte: "La machine pose face cachée. On retourne tout : le plus gros score frappe l'autre.", ici: "boutons" },
  { titre: "TON FAMILIER T'AIDE", texte: "Son bonus vaut tout le duel. Les cartes rares peuvent doubler ton score. Vide le territoire de la machine pour gagner.", ici: "moi" },
] as const;

/* ---------- La partie ---------- */

export default function LaPartie(p: ProprietesDeLaPartie) {
  const [partie, setPartieLocale] = useState(p.partie);
  const [phase, setPhase] = useState<Phase>(p.partie.fini ? "fin" : "choix");
  const [pose, setPose] = useState<number[]>([]);
  const [ajeter, setAjeter] = useState<number[]>([]);
  const [jetees, setJetees] = useState<number[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [nouvelles, setNouvelles] = useState<ReadonlySet<number>>(() => new Set(p.partie.manches.length ? [] : p.partie.moi.main));
  const [aide, setAide] = useState<number | null>(p.aideAuDebut && !p.partie.fini ? 0 : null);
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
  useEffect(
    () => () => {
      vivant.current = false;
      if (attente.current) clearTimeout(attente.current.t);
    },
    [],
  );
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
  const familierMachine = useMemo(() => familierDeLaMachine(partie.machine.familier[0], partie.machine.familier[1], partie.partie), [partie.machine.familier, partie.partie]);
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
  const P = useMemo(() => cartesDuPaquet(pose.map(idDe)), [pose, paquet]);
  const detail = useMemo(() => {
    if (!P.length || masque <= 0) return null;
    try {
      return detailDuScore(P, cm, ca);
    } catch {
      return null;
    }
  }, [P, cm, ca, masque]);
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

  const basculer = (place: number): void => {
    if (envoi) return;
    if (phase === "jeter") {
      if (ajeter.includes(place)) setAjeter(ajeter.filter((x) => x !== place));
      else if (ajeter.length >= REGLES.defausseMax) return setMessage(`${REGLES.defausseMax} cartes au plus`);
      else setAjeter([...ajeter, place]);
      setMessage(null);
      return;
    }
    if (phase !== "choix") return;
    if (pose.includes(place)) {
      noterLesVols();
      setPose(pose.filter((x) => x !== place));
      setMessage(null);
      return;
    }
    const m = masqueDesPlaces(cm.main, [...pose, place]);
    const refus = m > 0 ? refusDeLaPose(cm, m) : "Choisis au moins une carte de ta main.";
    if (refus) return setMessage(sansPoint(refus));
    noterLesVols();
    setPose([...pose, place]);
    setMessage(null);
  };

  const erreur = (e: unknown): void => {
    const code = e instanceof ServerError ? e.code : "network";
    setMessage(sansPoint(errorMessage(code)));
    if (code === "mauvaise_manche" || code === "partie_finie" || code === "duel_inconnu") p.onPerdue();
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
    const P0 = cartesDuPaquet(manche.cartes[0]);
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
      lignes: [{ t: "LA RÉVÉLATION", c: "or", cl: "mg-combi-nom" }],
      ruban: pluriel(avant.machine.posees, "POSÉE", "POSÉES"),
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

    // Les cartes de la machine, une à une.
    for (let k = 0; k < P1.length; k++) {
      await attendre(320);
      if (!encore()) return;
      s.faces = k + 1;
      montrer();
    }
    // Les forces montent, carte par carte, des deux côtés.
    await attendre(300);
    if (!encore()) return;
    const nom0 = NOMS_DES_COMBINAISONS[r.combinaisons[0]] ?? "";
    const nom1 = NOMS_DES_COMBINAISONS[r.combinaisons[1]] ?? "";
    const somme: [number, number] = [0, 0];
    const compteurs = (force: number, fois: string | null): Ligne => ({ t: fois ? `FORCE ${force} FOIS ${fois}` : `FORCE ${force}`, c: "texte", cl: "mg-cpts", cpt: { force, fois } });
    s.lignes = [{ t: nom0.toUpperCase(), c: "or", cl: "mg-combi-nom mg-tampon", id: `n${nom0}` }, compteurs(0, null)];
    s.ruban = "FORCE 0";
    montrer();
    for (let k = 0; k < Math.max(P0.length, P1.length); k++) {
      await attendre(200);
      if (!encore()) return;
      for (let i = 0; i < 2; i++) {
        const f = d[i]?.forces[k];
        const x = (i ? P1 : P0)[k];
        if (!f || !x) continue;
        somme[i as 0 | 1] += f.force;
        s.comptees[i] = k + 1;
        s.eclats.add(`c${i}-${k}`);
        const plus = REGLES.rareteForce[x.rar] ?? 0;
        if (plus) bulle(`c${i}-${k}`, signe(plus), "force");
        else if (r.chances[i as 0 | 1].includes(k)) bulle(`c${i}-${k}`, "FOIS 2", "chance");
      }
      s.lignes = [s.lignes[0]!, compteurs(somme[0], null)];
      s.ruban = `FORCE ${somme[1]}`;
      montrer();
    }
    // Les bonus des cartes et de la pose entière : force d'avance, usine, embargo, navire de guerre…
    const parts = new Map<string, number>();
    for (const x of [...(d[0]?.forces.flatMap((f) => f.parts.filter((q) => q.quoi !== "base")) ?? []), ...(d[0]?.extras ?? [])]) parts.set(x.quoi, (parts.get(x.quoi) ?? 0) + x.n);
    if (parts.size || d[1]?.extras.length) {
      await attendre(300);
      if (!encore()) return;
      s.lignes = [s.lignes[0]!, compteurs(d[0]?.somme ?? 0, null)];
      const dits = [...parts].filter(([, n]) => n).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 2);
      if (dits.length) s.lignes.push({ t: dits.map(([q, n]) => `${(PARTS[q] ?? q).toUpperCase()} ${signe(n)}`).join(", "), c: "doux", cl: "mg-combi-detail", plie: true });
      s.ruban = `FORCE ${d[1]?.somme ?? 0}`;
      // Le familier de la forêt : sa force pour un assaut groupé.
      for (let i = 0; i < 2; i++) {
        const x = d[i]?.extras.find((e) => e.quoi === "familier");
        if (x) bulle(`f${i}`, signe(x.n), "force");
      }
      montrer();
    }
    // Le multiplicateur tombe, et celui du familier des légendes quand on est derrière.
    await attendre(380);
    if (!encore()) return;
    for (let i = 0; i < 2; i++) {
      const di = d[i];
      if (di && di.fois !== 100) bulle(`f${i}`, `FOIS ${enFois(di.fois)}`, "fois");
    }
    const sansDouble = [d[0]?.score ?? 0, d[1]?.score ?? 0];
    s.lignes = [s.lignes[0]!, compteurs(d[0]?.somme ?? 0, enFois(d[0] ? multTotal(d[0]) : 100)), ...s.lignes.slice(2), { t: `SCORE ${sansDouble[0]}`, c: "texte", cl: "mg-combi-score mg-tombe", cle: cles.current++ }];
    s.ruban = P1.length ? `${nom1.toUpperCase()}, FOIS ${enFois(d[1] ? multTotal(d[1]) : 100)} : ${sansDouble[1]}` : "RIEN DE POSÉ";
    montrer();
    // La chance des cartes rares et la farce du familier drôle : le score double, une fois par chance.
    const doubles = [0, 1].map((i) => r.chances[i as 0 | 1].length + (r.farces[i as 0 | 1] ? 1 : 0));
    if (doubles[0] || doubles[1]) {
      await attendre(520);
      if (!encore()) return;
      for (let i = 0; i < 2; i++) if (r.farces[i as 0 | 1]) bulle(`f${i}`, "FOIS 2", "chance");
      if (doubles[0]) s.lignes = [...s.lignes, { t: `${doubles[0] > 1 ? `FOIS ${2 ** doubles[0]}` : "DOUBLÉ"} : ${r.scores[0]}`, c: "or", cl: "mg-combi-score mg-tombe", cle: cles.current++ }];
      if (doubles[1]) s.ruban = `LA MACHINE : ${doubles[1] > 1 ? `FOIS ${2 ** doubles[1]}` : "DOUBLÉ"} : ${r.scores[1]}`;
      montrer();
    }
    s.rubanCle++;
    montrer();
    await attendre(650);
    if (!encore()) return;
    s.comptees = [0, 0];
    s.eclats = new Set();
    bulles.current = [];
    // Le coup part.
    const w = r.gagnant;
    s.lignes = [
      { t: w === 0 ? "TU GAGNES" : w === 1 ? "LA MACHINE GAGNE" : "ÉGALITÉ", c: "or", cl: "mg-combi-nom" },
      { t: `${r.scores[0]} CONTRE ${r.scores[1]}`, c: "texte", cl: "mg-combi-score" },
    ];
    montrer();
    const noter = (t: string): void => {
      s.journal = [...s.journal, t];
    };
    if (w >= 0 && !vite.current && !sansMouvement()) {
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
      s.deltas[m.camp as 0 | 1] = { t: signe(m.n), gain: m.n > 0 };
      noter(`${QUI[m.camp as 0 | 1]} : ${(CAUSES[m.cause] ?? m.cause).toUpperCase()} ${signe(m.n)}`);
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
    setPhase("choix");
  };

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
  const motUsure = usure ? `USURE : ${usure}` : usureSuivante ? "USURE À LA PROCHAINE" : `USURE À LA ${REGLES.usureDebut}E`;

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
    return (
      <div key={`p${place}`} class={classes} data-loupe={`o:${id}`} data-vol={place} data-rar={c && (REGLES.rareteChance[c.rar] ?? 0) > 0 ? "chance" : undefined} data-fam={fam ?? undefined} data-fx={eclat ? (fiche?.rarete ?? "base") : undefined} style={fam !== null ? `--fam:${couleurDe.get(fam)}` : undefined}>
        <CarteDuDuel id={id} bouton={{ onClick: () => basculer(place), "aria-pressed": presse ? "true" : "false", "data-place": String(place) }} />
        {o.ou && bullesDe(o.ou)}
      </div>
    );
  };

  const place = (z: Zone, classe: string, enfant: ComponentChildren, cle?: string): JSX.Element => (
    <div key={cle} class={`mg-place ${classe}`} style={{ left: px(z.x), top: px(z.y) }}>
      {enfant}
    </div>
  );
  const grave = (t: string, z: Zone, classe = ""): JSX.Element => (
    <span class={`mg-grave ${classe}`} style={{ left: px(z.x), top: px(z.y) }}>
      <Px t={t} couleur="encre" />
    </span>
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
    grave("PIOCHE", { x: z.pioche.x + SW / 2, y: z.pioche.y + SH + 3 }, "mg-sous"),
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
    grave("DÉFAUSSE", { x: z.defausse.x + SW / 2, y: z.defausse.y + SH + 3 }, "mg-sous"),
  ];

  const camp = (qui: "moi" | "machine"): JSX.Element => {
    const i = qui === "moi" ? 0 : 1;
    const f = qui === "moi" ? monFamilier : familierMachine;
    const texte = qui === "moi" ? texteMien : texteMachine;
    const pan = qui === "moi" ? vue.moi.pan : vue.machine.pan;
    const v = Math.max(0, vies[i]!);
    const max = maxs[i]!;
    const banniere = qui === "moi" ? p.joueur.banniere : p.banniereDeLaMachine;
    const delta = s?.deltas[i] ?? null;
    const lui = Math.max(0, vue.machine.main - machinePosees);
    const z = Z[qui].joueur;
    return (
      <div class={`mg-joueur mg-joueur-${qui} ${aide !== null && ETAPES[aide]!.ici === qui ? "mg-aide-ici" : ""}`} style={mesure.etroite ? undefined : { left: px(z.x), top: px(z.y) }}>
        <div class="mg-camp-gauche">
          <div class="mg-macarte" tabIndex={0} role="img" aria-label={qui === "moi" ? "Ta carte" : "La carte de la machine"} data-loupe={`m:${qui}`}>
            <MaCarteDuDuel tenue={qui === "moi" ? p.joueur.tenue : TENUE_DE_LA_MACHINE} banniere={banniere} finition={qui === "moi" ? p.joueur.finition : null} nom={QUI[i]} />
          </div>
          {qui === "machine" && (
            <div class="mg-main-lui" role="img" aria-label={lui === 1 ? "Une carte en main" : `${lui} cartes en main`}>
              {Array.from({ length: lui }, (_, k) => (
                <Dos key={k} />
              ))}
            </div>
          )}
        </div>
        <div class="mg-camp-droite">
          {f && texte ? (
            <div class="mg-carte mg-cc mg-familier" tabIndex={0} data-loupe={`f:${f.id}`} aria-label={`${qui === "moi" ? "Ton familier" : "Le familier de la machine"} : ${f.nom}. ${texte}`}>
              <CarteDuCompagnon familier={f} texte={texte} />
              {bullesDe(`f${i}`)}
            </div>
          ) : (
            qui === "moi" && <span class="mg-sans-familier">{bullesDe("f0")}</span>
          )}
          <div class="mg-identite">
            <div class={`jeu-tube jeu-n9 mg-bande ${delta?.gain ? "mg-bande-gain" : ""}`} role="meter" aria-label={qui === "moi" ? "Ton territoire" : "Le territoire de la machine"} aria-valuemin={0} aria-valuemax={max} aria-valuenow={v}>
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
        {pan >= 0 && (
          <span class="mg-allie" title={texteDuBonus(bonusDe(pan))}>
            <Px t={`ALLIANCE : ${nomDeLaFamille(pan).toUpperCase()}`} couleur="texte" plie />
          </span>
        )}
      </div>
    );
  };

  /* ---------- Le panneau ---------- */
  const lignesDuPanneau = (): { lignes: Ligne[]; dit: string; idees: boolean } => {
    if (s) {
      const journal = s.journal.slice(-2).map((t, i, l): Ligne => ({ t, c: "doux", cl: i === l.length - 1 ? "mg-combi-detail mg-journal mg-tombe" : "mg-combi-detail mg-journal", plie: true, cle: s.journal.length - l.length + i }));
      return { lignes: [...s.lignes, ...journal], dit: [...s.lignes.map((l) => l.t), ...s.journal].join(". ").toLowerCase(), idees: false };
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
    const fois = enFois(multTotal(detail));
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
  const motDuBouton = phase === "jeter" ? "JETER" : phase === "choix" ? "POSER" : phase === "revele" ? "PASSER" : "SUITE";
  const ditDuBouton = phase === "jeter" ? "Jeter les cartes marquées" : phase === "choix" ? "Poser" : phase === "revele" ? "Passer la révélation" : partie.fini ? "Voir la fin du duel" : "Manche suivante";
  const boutonGris = envoi || (phase === "choix" && !pose.length) || (phase === "jeter" && !ajeter.length);
  const reste = partie.moi.defausses;

  const hud = (
    <div class="mg-hud" style={mesure.etroite ? undefined : { left: px(Z.moi.hud.x), top: px(Z.moi.hud.y) }}>
      <div class="jeu-panneau jeu-n9 mg-combi" role="status" aria-live="polite" aria-label={panneau.dit}>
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
              class="mg-idee"
              aria-label={`Poser ${x.nom.toLowerCase()}, ${x.score}`}
              title="Choisir ces cartes"
              onClick={() => {
                if (phase !== "choix" || envoi) return;
                noterLesVols();
                setPose(x.places.slice());
                setMessage(null);
              }}
            >
              <span class="mg-idee-nom">
                <Px t={x.nom.toUpperCase()} couleur="doux" plie muet />
              </span>
              <span class="mg-idee-score">
                <Px t={String(x.score)} couleur="texte" muet />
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
            <span class={`mg-groupe-nom ${f.prete ? "mg-groupe-pret" : ""}`} title={`${nom} : ${f.n} sur ${f.pieces} pièces pour l'alliance. ${texteDuBonus(bonusDe(f.fam))}`}>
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
      <FinDeLaPartie partie={partie} joueur={p.joueur} banniereDeLaMachine={p.banniereDeLaMachine} rejouer={p.rejouer} versLePaquet={p.versLePaquet} />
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
        <div class={`mg-carte mg-cc mg-inerte mg-face ${i < s.faces ? "" : "mg-cachee"} ${i < s.comptees[1] ? "mg-compte-ici" : ""} ${s.eclats.has(`c1-${i}`) ? "mg-eclat" : ""}`} data-fx={ficheDeLaMain(machineFaces[i]!)?.rarete}>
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
  const ruban = (style?: JSX.CSSProperties): JSX.Element | null =>
    phase === "fin" ? null : (
      <span key={`r${s?.rubanCle ?? 0}`} class={`jeu-ruban jeu-n9 mg-posees ${s && s.rubanCle ? "mg-tombe" : ""}`} style={style}>
        <Px
          t={s ? s.ruban : pluriel(machinePosees, "POSÉE", "POSÉES") + (machineJetees ? `, ${pluriel(machineJetees, "JETÉE", "JETÉES")}` : "")}
          couleur="creme"
          dit={s ? undefined : `La machine a posé ${machinePosees === 1 ? "une carte" : `${machinePosees} cartes`} face cachée${machineJetees ? ` et en a jeté ${machineJetees}` : ""}`}
        />
      </span>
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
        {ruban()}
        <span class="mg-tel-mots">
          <Px t={`MANCHE ${num}, ${motUsure}`} couleur="doux" plie muet />
        </span>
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
      <span class="mg-bois" style={{ backgroundImage: urlDeLaPlanche("mg-carte-du-front", dessinerLaCarte) }} aria-hidden="true" />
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
      {grave(`MANCHE ${num}`, { x: 214, y: FRONT_Y }, "mg-centre-mot")}
      {grave(motUsure, { x: 420, y: FRONT_Y }, "mg-centre-mot")}
      {/* Toi : ta pose (le renfort ouvre la 6e place), ta pioche et ta défausse. */}
      {Z.moi.pose.map((z, i) => place(z, `mg-place-moi ${i === 5 ? "mg-renfort" : ""}`, contenuMoi(i), `t${i}`))}
      {!mesPosees[5] && grave("RENFORT", { x: Z.moi.pose[5]!.x + SW / 2, y: Z.moi.pose[5]!.y + SH / 2 }, "mg-centre-mot mg-mot-renfort")}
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
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-aide-btn" aria-label="Comment jouer" onClick={() => setAide(0)} data-testid="main-aide">
          <Px t="AIDE" couleur="creme" muet />
        </button>,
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
      <Loupe racine={zone} familiers={{ moi: monFamilier, machine: familierMachine }} textes={{ moi: texteMien, machine: texteMachine }} joueur={p.joueur} banniereDeLaMachine={p.banniereDeLaMachine} />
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

function FinDeLaPartie({ partie, joueur, banniereDeLaMachine, rejouer, versLePaquet }: { partie: PartieDeLaMain; joueur: JoueurDeLaMain; banniereDeLaMachine: string; rejouer: () => void; versLePaquet: () => void }) {
  const gagne = partie.verdict === 1;
  const machine = partie.verdict === -1;
  const nul = partie.verdict === 0;
  const best = plusBelleCombinaison(partie);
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
      <div class="mg-fin-milieu">
        <div class="mg-fin-carte" role="img" aria-label={machine ? "La carte de la machine, qui gagne" : gagne ? "Ta carte, qui gagne" : "Ta carte"}>
          <MaCarteDuDuel tenue={machine ? TENUE_DE_LA_MACHINE : joueur.tenue} banniere={machine ? banniereDeLaMachine : joueur.banniere} finition={machine ? null : joueur.finition} nom={machine ? "MACHINE" : "TOI"} />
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
  banniereDeLaMachine,
}: {
  racine: { current: HTMLElement | null };
  familiers: { moi: Familier | null; machine: Familier | null };
  textes: { moi: string | null; machine: string | null };
  joueur: JoueurDeLaMain;
  banniereDeLaMachine: string;
}) {
  const [vue, setVue] = useState<{ quoi: string; x: number; y: number; l: number } | null>(null);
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
      const H = quoi.startsWith("m:") ? (L * 80) / 48 + 70 : (L * 98) / 70 + 90;
      const r = c.getBoundingClientRect();
      // Une carte de la main : la loupe se pose au bout de la main, pour ne cacher ni elle ni sa famille.
      const m = c.closest(".mg-main");
      const a = m ? m.getBoundingClientRect() : r;
      const droite = a.right + 14 + L <= window.innerWidth - 8;
      const gauche = a.left - 14 - L >= 8;
      const x = droite ? a.right + 14 : gauche ? a.left - 14 - L : Math.max(8, Math.min(window.innerWidth - L - 8, r.left + r.width / 2 - L / 2));
      const y = Math.max(8, Math.min(window.innerHeight - H - 8, r.top + r.height / 2 - H / 2));
      setVue({ quoi, x, y, l: L });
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
    const [sorte, id] = vue.quoi.split(":") as [string, string];
    if (sorte === "o") {
      const f = ficheDeLaMain(id);
      contenu = (
        <>
          <div class="mg-carte mg-cc">
            <CarteDuDuel id={id} largeur={vue.l} />
          </div>
          {f?.nomDeFamille && (
            <div class="mg-loupe-famille">
              <b>
                {f.nomDeFamille} : {f.pieces} pièces font l'alliance
              </b>
              <span>{f.bonus}</span>
            </div>
          )}
        </>
      );
    } else if (sorte === "f") {
      const f = familiers.moi?.id === id ? familiers.moi : familiers.machine?.id === id ? familiers.machine : null;
      const texte = familiers.moi?.id === id ? textes.moi : textes.machine;
      if (f && texte)
        contenu = (
          <>
            <div class="mg-carte mg-cc">
              <CarteDuCompagnon familier={f} texte={texte} largeur={vue.l} />
            </div>
            <div class="mg-loupe-famille">
              <b>{f.nom} : son bonus vaut tout le duel</b>
              <span>{texte}</span>
            </div>
          </>
        );
    } else if (sorte === "m") {
      const moi = id === "moi";
      contenu = (
        <>
          <div class="mg-macarte mg-macarte-grande">
            <MaCarteDuDuel tenue={moi ? joueur.tenue : TENUE_DE_LA_MACHINE} banniere={moi ? joueur.banniere : banniereDeLaMachine} finition={moi ? joueur.finition : null} nom={moi ? "TOI" : "MACHINE"} />
          </div>
          <div class="mg-loupe-famille">
            <b>{moi ? "Ta carte" : "La carte de la machine"}</b>
            <span>{moi ? "Ses chiffres restent sur « Ma carte »." : "La machine joue contre toi."}</span>
          </div>
        </>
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
  const [score, combinaison] = scoreDe(cartesDuPaquet(places.map((x) => partie.moi.paquet[x]!)), c, a);
  return { score, combinaison };
}

