import type { ComponentChildren, JSX } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { medaillon, portraitEnPied } from "../../../lib/jeu/casino-dessins";
import { vignette } from "../../../lib/jeu/casino-hall";
import { SONS } from "../../../lib/jeu/casino-sons";
import { pair } from "../../../lib/jeu/casino-toile";
import { motionAllowed } from "../../../lib/fx/motion";
import type { EtatDuCasino, JeuDuCasino } from "../../../lib/village/contrat-casino";
import { JEUX_DU_HALL, type JeuDuHall } from "../../../lib/village/ecran-casino";
import { Etiquette } from "../../jeu/Pixels";
import { useJour } from "./commun";
import LaGrandeTable from "./GrandeTable";
import { Bilan, etatDuJour, JeuJuste, Parties, ReglesDuCasino, type AccesALaGrandeTable } from "./Hall";
import { Bouton, Mots, Peinture, Pic } from "./Pieces";
import { BandeauDuPlafond } from "./Plafond";

/**
 * Le hall du casino sur un seul écran, en défilé (29 novembre 2026). Demande du pilote : « un casino qui défile de gauche à
 * droite avec le direct intégré dedans, je veux que tout tienne sur une page, sur un écran » ; parmi trois maquettes (le
 * ruban, la galerie, le défilé), il a choisi le défilé, puis fait retirer la ligne des catégories et des règles. Le geste est
 * celui du vestiaire : la carte du milieu en grand, ses voisines plus petites et plus pâles. La grande table en direct est la
 * première carte, puis une carte par jeu, puis « Mon casino » (la ligne du jour, vos dernières parties, votre bilan, le jeu
 * juste et les règles). Sur un téléphone ou une fenêtre trop basse, le hall d'avant reste (`useUnePage`).
 */

/** Assez de place pour tout le hall sur un écran : 64 rem de large, 50 rem de haut (en dessous, le hall d'avant, qui défile). */
export function useUnePage(): boolean {
  const requete = "(min-width: 64rem) and (min-height: 50rem)";
  const [ok, setOk] = useState(() => typeof window !== "undefined" && window.matchMedia(requete).matches);
  useEffect(() => {
    const m = window.matchMedia(requete);
    const suivre = (): void => setOk(m.matches);
    m.addEventListener("change", suivre);
    return () => m.removeEventListener("change", suivre);
  }, []);
  return ok;
}

/** La taille d'un élément, suivie. */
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

/** Une flèche en cases, celle du défilé du vestiaire. */
function Fleche({ sens, actif, aller, nom }: { sens: 1 | -1; actif: boolean; aller: () => void; nom: string }) {
  return (
    <button type="button" class="jeu-btn jeu-n9 cas-btn-bordeaux jeu-btn-ic cas-up-fleche" data-sens={sens} aria-label={nom} title={nom} aria-disabled={!actif} onClick={() => actif && aller()}>
      <svg viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">
        <path fill="currentColor" d={sens < 0 ? "M6 0h2v2H6zM4 2h2v2H4zM2 4h2v2H2zM4 6h2v2H4zM6 8h2v2H6z" : "M2 0h2v2H2zM4 2h2v2H4zM6 4h2v2H6zM4 6h2v2H4zM2 8h2v2H2z"} />
      </svg>
    </button>
  );
}

/** Ce qui, à la table, attend le membre : son tour de parler, ou l'appel de la file. Le défilé ramène alors la table au milieu. */
const LA_TABLE_ATTEND = ".gt-a-vous, .gt-liste li.gt-moi.gt-appele";

/** Une carte du défilé est-elle à l'écran ? La table ne l'est pas tant qu'elle n'a pas répondu. */
const montree = (c: HTMLElement): boolean => c.getClientRects().length > 0;

/** Sous le pointeur, une liste qui peut encore défiler en hauteur dans le sens de la molette (la file d'attente, « Mon casino ») : elle la garde. */
function listeQuiDefile(depuis: EventTarget | null, bande: HTMLElement, dy: number): boolean {
  for (let el = depuis instanceof Element ? depuis : null; el && el !== bande; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) {
      if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    }
  }
  return false;
}

/**
 * Le défilé : au doigt, à la molette (verticale, elle passe d'une carte à l'autre ; la page ne défile plus), aux flèches, au
 * clavier, ou par les points dessous. Un appui sur une carte de côté l'amène au milieu sans rien ouvrir. Chaque carte porte
 * sa clé (`data-cas-carte`) : `direct`, l'identifiant d'un jeu, `moi`. `depart` : la carte à mettre au milieu en arrivant
 * (le jeu qu'on vient de quitter), sinon la table.
 */
function Defile({ label, points, depart, children }: { label: string; points: readonly { cle: string; contenu: ComponentChildren; nom: string }[]; depart: string | null; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [bords, setBords] = useState({ g: false, d: true });
  const [milieu, setMilieu] = useState<string | null>(null);
  const milieuRef = useRef<string | null>(null);
  // Le membre a-t-il déjà bougé le défilé ? Tant que non, la table qui arrive prend le milieu (sauf retour d'un jeu).
  const touche = useRef(false);
  const cartes = (): HTMLElement[] => [...(ref.current?.children ?? [])].filter((c): c is HTMLElement => c instanceof HTMLElement && c.dataset["casCarte"] !== undefined && montree(c));
  const allerA = (cle: string, doux = true): void => {
    const el = ref.current;
    const c = cartes().find((x) => x.dataset["casCarte"] === cle);
    if (!el || !c) return;
    el.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - el.clientWidth / 2, behavior: doux && motionAllowed() ? "smooth" : "auto" });
  };
  const allerDe = (sens: 1 | -1): void => {
    const liste = cartes();
    const i = liste.findIndex((c) => c.dataset["casCarte"] === milieuRef.current);
    const c = liste[Math.max(0, Math.min(liste.length - 1, i + sens))];
    if (c) allerA(c.dataset["casCarte"]!);
  };
  const parLeMembre = (f: () => void) => (): void => {
    touche.current = true;
    f();
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let image = 0;
    const lire = (): void => {
      image = 0;
      const max = el.scrollWidth - el.clientWidth;
      setBords({ g: el.scrollLeft > 2, d: el.scrollLeft < max - 2 });
      const mid = el.scrollLeft + el.clientWidth / 2;
      let proche: string | null = null;
      let mieux = Infinity;
      const liste = cartes();
      liste.forEach((c) => {
        const a = Math.min(2, Math.abs((c.offsetLeft + c.offsetWidth / 2 - mid) / Math.max(1, c.offsetWidth)));
        if (a < mieux) {
          mieux = a;
          proche = c.dataset["casCarte"] ?? null;
        }
        c.style.setProperty("--e", String(1 - 0.2 * Math.min(1, a)));
        c.style.setProperty("--o", String(a <= 0.5 ? 1 : Math.max(0.55, 1 - (a - 0.5) * 0.6)));
      });
      liste.forEach((c) => c.toggleAttribute("data-milieu", c.dataset["casCarte"] === proche));
      milieuRef.current = proche;
      setMilieu(proche);
    };
    const surDefile = (): void => {
      image ||= requestAnimationFrame(lire);
    };
    // La molette : une carte par cran ; l'élan d'un pavé tactile ne compte pas pendant le pas.
    let cumul = 0;
    let dernierPas = 0;
    const roue = (e: WheelEvent): void => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.ctrlKey) return;
      if (listeQuiDefile(e.target, el, e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      touche.current = true;
      if (e.timeStamp - dernierPas < 380) {
        cumul = 0;
        return;
      }
      cumul += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? el.clientWidth : 1);
      if (Math.abs(cumul) < 40) return;
      dernierPas = e.timeStamp;
      allerDe(cumul > 0 ? 1 : -1);
      cumul = 0;
    };
    const auDoigt = (): void => {
      touche.current = true;
    };
    // La table : quand elle arrive (sa première réponse), elle prend le milieu si le membre n'a pas encore bougé ; quand elle
    // attend le membre (son tour, l'appel de la file), elle revient au milieu, une fois par attente.
    const direct = el.querySelector<HTMLElement>('[data-cas-carte="direct"]');
    let presente = !!direct && montree(direct);
    let attendait = false;
    const table = new MutationObserver(() => {
      if (!direct) return;
      const la = montree(direct);
      if (la && !presente) allerA(touche.current ? (milieuRef.current ?? "direct") : (depart ?? "direct"), false);
      presente = la;
      const attend = la && !!direct.querySelector(LA_TABLE_ATTEND);
      if (attend && !attendait && milieuRef.current !== "direct") allerA("direct");
      attendait = attend;
    });
    if (direct) table.observe(direct, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    el.addEventListener("scroll", surDefile, { passive: true });
    el.addEventListener("wheel", roue, { passive: false });
    el.addEventListener("pointerdown", auDoigt, { passive: true });
    el.addEventListener("keydown", auDoigt, { passive: true });
    const obs = new ResizeObserver(surDefile);
    obs.observe(el);
    // De retour d'un jeu, sa carte est au milieu.
    if (depart) allerA(depart, false);
    lire();
    return () => {
      el.removeEventListener("scroll", surDefile);
      el.removeEventListener("wheel", roue);
      el.removeEventListener("pointerdown", auDoigt);
      el.removeEventListener("keydown", auDoigt);
      obs.disconnect();
      table.disconnect();
      cancelAnimationFrame(image);
    };
  }, []);
  const auClic = (e: JSX.TargetedMouseEvent<HTMLDivElement>): void => {
    if (!(e.target instanceof Element)) return;
    const c = e.target.closest<HTMLElement>("[data-cas-carte]");
    if (!c || c.hasAttribute("data-milieu")) return;
    e.preventDefault();
    e.stopPropagation();
    allerA(c.dataset["casCarte"]!);
  };
  return (
    <div class="cas-up-cadre">
      <div class="cas-up-rail">
        <Fleche sens={-1} actif={bords.g} aller={parLeMembre(() => (SONS.survol(), allerDe(-1)))} nom="Carte précédente" />
        <div class="cas-up-bande" ref={ref} tabIndex={0} role="region" aria-label={label} onClickCapture={auClic} data-testid="casino-defile">
          {children}
        </div>
        <Fleche sens={1} actif={bords.d} aller={parLeMembre(() => (SONS.survol(), allerDe(1)))} nom="Carte suivante" />
      </div>
      <nav class="cas-up-points" aria-label={`${label} : aller à`}>
        {points.map((p) => (
          <button key={p.cle} type="button" class="cas-up-point" data-cle={p.cle} aria-current={p.cle === milieu ? "true" : undefined} aria-label={p.nom} title={p.nom} onClick={parLeMembre(() => allerA(p.cle))}>
            {p.contenu}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** « Mon casino » : la ligne du jour, vos dernières parties, votre bilan, le jeu juste et les règles ; il défile en hauteur. */
function MonCasino({ etat }: { etat: EtatDuCasino }) {
  return (
    <div class="cas-up-moi cas-up-interne">
      <h4 class="cas-titre cas-up-moi-titre">
        <Mots t="Mon casino" couleur="or" relief="ombre" p={3} dit="Mon casino" />
      </h4>
      <div class="cas-remise">
        <Pic nom="sablier" />
        <Mots t={etatDuJour(etat)} couleur="doux" plie />
      </div>
      <section class="jeu-n9 cas-panneau cas-bloc" aria-labelledby="cas-up-r-parties">
        <h4 class="jeu-ruban jeu-ruban-bleu jeu-n9 cas-ruban-bloc" id="cas-up-r-parties">
          <Mots t="Vos dernières parties" couleur="creme" relief="cerne" />
        </h4>
        <Parties etat={etat} />
      </section>
      <Bilan etat={etat} />
      <JeuJuste />
      <ReglesDuCasino etat={etat} />
    </div>
  );
}

/** La grande carte d'un jeu : sa peinture en grand, son croupier en pied, ce qu'il rend, son nom et « Jouer ». */
function GrandeCarte({ jeu, ouvert, ouvrir }: { jeu: JeuDuHall; ouvert: boolean; ouvrir: (id: JeuDuCasino) => void }) {
  const j = useJour();
  const ref = useRef<HTMLDivElement>(null);
  const { w, h } = useTaille(ref);
  const tw = w ? pair(w) : 0;
  const th = h ? pair(h) : 0;
  // La peinture des vignettes du hall, à deux fois sa taille : son sujet garde sa place dans une carte en grand.
  const toile = useMemo(() => (tw && th ? vignette(jeu.id, Math.round(tw / 4), Math.round(th / 4), j) : null), [jeu.id, tw, th, j]);
  const portrait = useMemo(() => portraitEnPied(jeu.croupier, j), [jeu.croupier, j]);
  return (
    <div class="cas-up-grande cas-cadre" ref={ref} data-jeu={jeu.id}>
      <Peinture toile={toile} classe="cas-up-fond" />
      <i class="cas-reflet cas-decor" style="--d:3s" />
      <Peinture toile={portrait} classe="cas-up-croupier" titre="Le croupier, un Gaulois" />
      <div class="cas-up-grande-texte jeu-n9 cas-panneau">
        <Etiquette t={jeu.rend} ton="or" dit={jeu.rend} />
        <h4 class="cas-titre">
          <Mots t={jeu.nom} couleur="or" relief="ombre" p={4} plie dit={jeu.nom} />
        </h4>
        <Bouton ton="or" icone="jouer" mot={ouvert ? "Jouer" : "Bientôt"} nom={`Jouer : ${jeu.nom}`} classe="cas-btn-large" onClick={() => ouvrir(jeu.id)} />
      </div>
    </div>
  );
}

/** Le hall sur un écran : la grande table en direct, les sept jeux, « Mon casino ». `revenir` : le jeu qu'on vient de quitter. */
export function HallUnePage({ etat, prets, ouvrir, direct, revenir }: { etat: EtatDuCasino; prets: ReadonlySet<JeuDuCasino>; ouvrir: (id: JeuDuCasino) => void; direct: AccesALaGrandeTable; revenir: JeuDuCasino | null }) {
  const j = useJour();
  const [depart] = useState(() => (JEUX_DU_HALL.some((x) => x.id === revenir) ? revenir : null));
  const points = useMemo(
    () => [
      { cle: "direct", nom: "La grande table, en direct", contenu: <Etiquette t="En direct" ton="rouge" /> },
      ...JEUX_DU_HALL.map((jeu) => ({ cle: jeu.id, nom: jeu.nom, contenu: <Peinture toile={medaillon(jeu.croupier, 15, j)} /> })),
      { cle: "moi", nom: "Mon casino : vos parties, votre bilan et les règles", contenu: <Pic nom="livre" /> },
    ],
    [j],
  );
  return (
    <div class="cas-hall cas-up">
      <BandeauDuPlafond />
      <Defile label="Le casino" points={points} depart={depart}>
        <div class="cas-up-carte cas-up-carte-direct gt-dans-le-hall" data-cas-carte="direct">
          <LaGrandeTable vitrine ouvrir={direct.ouvrir} />
        </div>
        {JEUX_DU_HALL.map((jeu) => (
          <div key={jeu.id} class="cas-up-carte" data-cas-carte={jeu.id}>
            <GrandeCarte jeu={jeu} ouvert={prets.has(jeu.id)} ouvrir={ouvrir} />
          </div>
        ))}
        <div class="cas-up-carte cas-up-carte-moi" data-cas-carte="moi">
          <MonCasino etat={etat} />
        </div>
      </Defile>
    </div>
  );
}
