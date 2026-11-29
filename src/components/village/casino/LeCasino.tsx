import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { vignette } from "../../../lib/jeu/casino-hall";
import { SONS } from "../../../lib/jeu/casino-sons";
import { pair } from "../../../lib/jeu/casino-toile";
import type { CoupDuCasino, EtatDuCasino, JeuDuCasino, PartieDuCasino } from "../../../lib/village/contrat-casino";
import { jeuDuHall, resumeDuCoup, type LimitesDuPupitre } from "../../../lib/village/ecran-casino";
import { Etiquette } from "../../jeu/Pixels";
import { PANNE_DU_CASINO, useBourse, useEveilDuSon, useJour } from "./commun";
import { ContexteDuCasino, gestesDeFinDeTour, type Casino } from "./contexte";
import { Hall } from "./Hall";
import { HallUnePage, useUnePage } from "./HallUnePage";
import { Bouton, Mots, Peinture } from "./Pieces";
import LesDes from "./Des";
import LaMachine from "./Machine";
import LaRoue from "./Roue";
import LaCourse from "./Course";
import LaPalissade from "./Palissade";
import LeVingtEtUn from "./VingtEtUn";
import LePoker from "./Poker";
import LaGrandeTable from "./GrandeTable";

/**
 * « Le casino » de « Mon Gaulois » (`/village#casino`, 22 novembre 2026, direction « Le Palais d'or » validée par le pilote,
 * maquette de Claude Fable 5.2 portée telle quelle) : la salle du palais, son enseigne, le hall, et le jeu ouvert à la place
 * du hall. La bourse est celle de la barre du jeu ; le serveur tire tout (`contrat-casino.ts`).
 *
 * Les jeux sont des composants posés dans `JEUX_OUVERTS` ; un jeu qui n'y est pas encore montre « Bientôt ». Mode d'emploi
 * pour en ajouter un : « Le casino du jeu » de docs/DESIGN.md.
 */
const JEUX_OUVERTS: Partial<Record<JeuDuCasino, () => preact.JSX.Element>> = {
  roue: LaRoue,
  machine: LaMachine,
  des: LesDes,
  course: LaCourse,
  palissade: LaPalissade,
  "vingt-et-un": LeVingtEtUn,
  poker: LePoker,
};

const PRETS: ReadonlySet<JeuDuCasino> = new Set(Object.keys(JEUX_OUVERTS) as JeuDuCasino[]);

/** « Bientôt » : un jeu du hall qui n'est pas encore à la table. */
function Bientot({ id, retour }: { id: JeuDuCasino; retour: () => void }) {
  const j = useJour();
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setW(Math.min(520, pair(el.clientWidth - 8)));
  }, []);
  const h = pair(w * 0.54);
  const toile = useMemo(() => (w ? vignette(id, w / 2, h / 2, j) : null), [id, w, h, j]);
  return (
    <div class="cas-bientot" ref={ref}>
      <span class="cas-cadre" style="display:block;line-height:0">
        <Peinture toile={toile} />
      </span>
      <h4 class="cas-titre">
        <Mots t={jeuDuHall(id).nom} couleur="or" relief="ombre" p={3} plie dit={jeuDuHall(id).nom} />
      </h4>
      <Mots t="Bientôt" couleur="or" p={3} />
      <Bouton ton="or" icone="retour" mot="Retour au hall" classe="cas-btn-large" onClick={retour} />
    </div>
  );
}

export default function LeCasino({ etatDuServeur, relire }: { etatDuServeur: EtatDuCasino; relire: () => void }) {
  useEveilDuSon();
  const [etat, setEtat] = useState(etatDuServeur);
  useEffect(() => setEtat(etatDuServeur), [etatDuServeur]);
  const bourse = useBourse(etat.solde);
  const [ouvert, setOuvert] = useState<JeuDuCasino | null>(null);
  // La grande table (poker en direct, maquette du 28 novembre 2026) : à part des jeux du hall, elle a son lien au serveur.
  const [direct, setDirect] = useState(false);
  const salle = useRef<HTMLElement>(null);
  const dernierOuvert = useRef<JeuDuCasino | null>(null);

  const ouvrir = (id: JeuDuCasino): void => {
    SONS.entree();
    dernierOuvert.current = id;
    setOuvert(id);
  };
  const fermer = (): void => {
    setOuvert(null);
    setDirect(false);
    // Le hall relit le serveur : « Vos dernières parties » et le reste du jour sont ceux du serveur.
    relire();
  };
  // Une animation en panne (`PANNE_DU_CASINO`) : le jeu ouvert repart. En se démontant, il finit son tour sans mouvement (la
  // bourse reçoit le solde du serveur, la partie s'inscrit) ; il revient au repos, et le hall relit le serveur. Une fois
  // toutes les 5 secondes au plus, pour qu'une panne qui se répète ne le fasse pas repartir sans fin ; une panne pendant ces
  // 5 secondes attend la fin de la fenêtre (une seule reprise en attente), elle n'est jamais oubliée.
  const [reprise, setReprise] = useState(0);
  const derniereReprise = useRef(0);
  const repriseEnAttente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const relireRef = useRef(relire);
  relireRef.current = relire;
  useEffect(() => {
    const reprendre = (): void => {
      repriseEnAttente.current = null;
      derniereReprise.current = Date.now();
      setReprise((n) => n + 1);
      relireRef.current();
    };
    const panne = (): void => {
      const attente = derniereReprise.current + 5000 - Date.now();
      if (attente <= 0) return reprendre();
      repriseEnAttente.current ??= setTimeout(reprendre, attente);
    };
    window.addEventListener(PANNE_DU_CASINO, panne);
    return () => {
      window.removeEventListener(PANNE_DU_CASINO, panne);
      if (repriseEnAttente.current) clearTimeout(repriseEnAttente.current);
    };
  }, []);
  // Échap ramène au hall, comme le bouton de retour.
  useEffect(() => {
    if (!ouvert && !direct) return;
    const echap = (e: KeyboardEvent): void => {
      if (e.key === "Escape") fermer();
    };
    document.addEventListener("keydown", echap);
    return () => document.removeEventListener("keydown", echap);
  }, [ouvert, direct]);
  // Le jeu ouvert : le focus va au retour ; revenu au hall, il retourne à la vignette du jeu quitté.
  useLayoutEffect(() => {
    const el = salle.current;
    if (!el) return;
    el.classList.remove("cas-monte");
    void el.offsetWidth;
    el.classList.add("cas-monte");
    if (ouvert || direct) {
      window.scrollTo(0, 0);
      el.querySelector<HTMLElement>(".cas-retour")?.focus({ preventScroll: true });
    } else if (dernierOuvert.current)
      el.querySelector<HTMLElement>(`.cas-vignette[data-jeu="${dernierOuvert.current}"], .cas-up-grande[data-jeu="${dernierOuvert.current}"] button`)?.focus({ preventScroll: true });
  }, [ouvert, direct]);

  const casino = useMemo((): Casino => {
    const limites: LimitesDuPupitre = { plafond: etat.mise_au_plus, bourse, reste: etat.reste_du_jour, god: etat.god };
    const surCoup = (coup: CoupDuCasino): void => {
      const resume = resumeDuCoup(coup as CoupDuCasino & Record<string, unknown>);
      setEtat((e) => {
        const partie: PartieDuCasino | null = resume ? { partie: coup.partie, jeu: coup.jeu, mise: coup.mise, rendu: coup.rendu, god: coup.god, le: new Date().toISOString(), resume } : null;
        return { ...e, mise_du_jour: coup.mise_du_jour, reste_du_jour: coup.reste_du_jour, parties: partie ? [partie, ...e.parties.filter((p) => p.partie !== coup.partie)].slice(0, 10) : e.parties };
      });
    };
    return { etat, bourse, limites, retour: fermer, relire: () => relireRef.current(), ...gestesDeFinDeTour(surCoup) };
  }, [etat, bourse]);

  const jeu = ouvert ? jeuDuHall(ouvert) : null;
  const Jeu = ouvert ? JEUX_OUVERTS[ouvert] : undefined;
  // Le hall sur un écran, en défilé (29 novembre 2026), dès que l'écran est assez grand ; sinon le hall d'avant, qui défile.
  const unePage = useUnePage() && !jeu && !direct;
  const versLaTable = {
    ouvrir: (): void => {
      SONS.entree();
      dernierOuvert.current = null;
      setDirect(true);
    },
  };
  return (
    <ContexteDuCasino.Provider value={casino}>
      <section class={`jeu-ecran jeu-n9 cas-ecran cas-salle casino-jeu ${unePage ? "cas-une-page" : ""}`} aria-labelledby="cas-enseigne" ref={salle} data-testid="casino">
        <h3 class="sr-only" id="cas-enseigne">
          {direct ? "La grande table" : jeu ? jeu.nom : "Le casino"}
        </h3>
        {!jeu && !direct &&
          (unePage ? (
            <HallUnePage etat={etat} prets={PRETS} ouvrir={ouvrir} direct={versLaTable} revenir={dernierOuvert.current} />
          ) : (
            <Hall etat={etat} prets={PRETS} ouvrir={ouvrir} direct={versLaTable} />
          ))}
        {direct && (
          <div class="cas-table">
            <div class="cas-table-tete">
              <Bouton icone="retour" nom="Retour au hall du casino" classe="cas-retour" onClick={fermer} />
              <Etiquette t="Le casino ne prend rien" ton="or" dit="Le casino ne prend rien : tout ce qui est misé va aux joueurs" />
            </div>
            <LaGrandeTable key={`direct-${reprise}`} />
          </div>
        )}
        {jeu && (
          <div class="cas-table">
            <div class="cas-table-tete">
              <Bouton icone="retour" nom="Retour au hall du casino" classe="cas-retour" onClick={fermer} />
              <Etiquette t={jeu.rend} ton="or" dit={jeu.rend} />
              {etat.god && <Etiquette t="Essai" ton="rouge" dit="Essai : rien n'est misé ni rendu" />}
            </div>
            {Jeu ? <Jeu key={`${ouvert}-${reprise}`} /> : <Bientot id={jeu.id} retour={fermer} />}
          </div>
        )}
      </section>
    </ContexteDuCasino.Provider>
  );
}
