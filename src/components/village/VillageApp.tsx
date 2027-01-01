import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { call as appeler } from "../../lib/compte/api";
import { useArrivee } from "../compte/arrivee";
import { DemandeLienOpenFront } from "../compte/LienOpenFront";
import { Partie, useTabs } from "../compte/Onglets";
import { Loading, useMe } from "../compte/common";
import { AttenteDeLEcran, useEcranALaDemande } from "./EcranALaDemande";
import Vestiaire from "../compte/Vestiaire";
import MaCarte, { useCarteDuJoueur } from "../jeu/MaCarte";
import { VersLeHall, type PartieDuJeu } from "../jeu/HallDuJeu";
import { AmbianceDeLaPartie } from "../jeu/AmbianceDeLaPartie";
import { EnTeteDeLaPartie } from "../jeu/HallVivant";
import { DecorDuLobby, MenuDuLobby, QuetesDuLobby, type Quete } from "../jeu/LobbyDuJeu";
import { RessourcesDuJeu } from "../jeu/RessourcesDuJeu";
import { ANCRE_MARCHE, RAYON_POCHETTES } from "../../lib/village/boutique-rayons";
import { ANCRE_BANNIERES } from "../../lib/village/ecran-bannieres";
import { ANCRE_FAMILIERS } from "../../lib/village/ecran-familiers";
import { ANCRE_LOTERIE, joursAvantLeTirage, lirePochettesGagnees, motsAvantLeTirage } from "../../lib/village/loterie";
import { ANCRE_MODELES } from "../../lib/village/modeles";
import { boostersAOuvrir } from "../../lib/village/premiers-pas";
import { gainsDeLaSemaine, rappelDeLaSemaine } from "../../lib/village/semaine";
import { ANCRE_SENTIER } from "../../lib/village/sentier";
import Boutique from "./Boutique";
import { LeMarche } from "./marche/LeMarche";
import LoterieDuMardi from "./Loterie";
import AtelierDeLaForge from "./Forge";
import PointsDoubles from "./PointsDoubles";
import VestiaireDuJeu from "./VestiaireDuJeu";
import LesPremiersPas, { usePremiersPas } from "./PremiersPas";
import LaSemaineDuGuerrier, { useSemaine } from "./SemaineDuGuerrier";
import LeSentier, { objetsQuiAttendent, useSentier } from "./Sentier";
import VitrineDuJeu from "./VitrineDuJeu";
import MesStateres from "./MesStateres";
import { ANCRE_DUEL, useAccesAuDuel } from "./duel/acces";
import { ANCRE_CASINO, casinoDejaVu, noterCasinoVu, useCasinoDuServeur } from "./casino/acces";
import { ANCRE_MAIN, useMainDuServeur } from "./main/acces";
import { GardeDuDuel } from "./main/GardeDuDuel";
import { pollsAwaitingVote } from "../../lib/compte/qg";
import { predictionClosed, predictionToDo } from "../../lib/compte/qg-semaine";
import { waitingOthers } from "../../lib/compte/salons";
import { start as releverLesAppels, subscribe as suivreLesAppels } from "../compte/appels";
import AppelDansLaBarre from "./clan/AppelDansLaBarre";
import { ANCRE_CONSEIL, ANCRE_ENSEMBLE, ANCRE_PARI, useLeClan } from "./clan/donnees";
import { useGauloisDuClan } from "./clan/gaulois";
import JouerEnsemble from "./clan/JouerEnsemble";
import LeConseil from "./clan/LeConseil";
import PariDeLaSemaine from "./clan/PariDeLaSemaine";

/** « Ma carte », la première partie du jeu depuis le 21 novembre 2026 : `/village` s'ouvre sur elle. */
export const ANCRE_MA_CARTE = "ma-carte";
/** « Mes statères » (maquette du 20 décembre 2026) : le relevé de sa bourse, sans tuile au hall, ouvert de la bourse de la barre. */
export const ANCRE_STATERES = "stateres";

/**
 * Les parties du jeu : « Ma carte » (21 novembre 2026, l'écran d'accueil du jeu, son hall depuis le 28 novembre 2026), « Le duel » (22
 * novembre 2026, le duel de cartes, visible du seul pilote tant que le serveur le dit fermé), puis les sept
 * d'avant, chacune avec son icône dessinée et le mot de sa tuile du hall. Leurs adresses ne changent pas (`#gaulois`, `#sentier`,
 * `#forge`, `#boutique`, `#pochettes`, `#vitrine`, `#loterie`), ni leurs noms internes : seuls leurs noms à l'écran changent,
 * à la demande du pilote (fiche de projet « Mon Gaulois », 20-21 novembre 2026) : « Les pochettes » devient « Les boosters »,
 * « Le sentier » devient « Le pass ».
 *
 * Avant : « Le sentier » (`#sentier`, 16 novembre 2026, « un peu comme un passe de combat ») vient juste après « Le
 * vestiaire » (« Mon Gaulois » jusqu'au 18 novembre 2026) ; son onglet dit combien d'objets des paliers attendent d'être
 * pris. « La boutique » (la bourse, la pochette surprise, les rayons et le marché des membres) a eu sa page, `/boutique`,
 * le 15 novembre 2026 ; le même jour, le pilote l'a voulue ici (« déplace la boutique »). `/boutique` renvoie à `#boutique` ;
 * `#marche` (l'adresse de l'ancien onglet du marché), `#bannieres` et `#gaulois-uniques` (les liens du vestiaire vers les
 * bannières et les Gaulois uniques) ouvrent la boutique, qui y descend alors. Les adresses du monde du village, retiré le 15
 * novembre 2026 (`#place`, `#chantier`, `#feu`, `#qui`, `#interieur-…`), ne nomment plus de partie : elles ouvrent « Ma
 * carte ». « La vitrine » (`#vitrine`, 16 novembre 2026) montre tous les Gaulois du clan. « Les pochettes » (`#pochettes`,
 * le soir du 16 novembre 2026) ont quitté les rayons de la boutique pour leur partie ; `#familiers` l'ouvre et descend à la
 * pochette des familiers. « La loterie » (`#loterie`, 16 novembre 2026) : le tirage du mardi à 21 h 30.
 *
 * La boutique est retirée depuis le 30 novembre 2026 (maquette validée : « Oui, construis-la ») : sa tuile part, « Le marché »
 * prend sa place dans l'aile ; `#boutique` ouvre le marché, `#bannieres` et `#gaulois-uniques` les boosters.
 */
const ONGLETS: PartieDuJeu[] = [
  { id: ANCRE_MA_CARTE, label: "Ma carte", mot: "Ma carte", dessin: "ma-carte" },
  // « Le duel » : une seule tuile (28 novembre 2026, demande du pilote : « il remplace le jeu DUEL car c'est la nouvelle
  // version de DUEL »). Elle mène au nouveau duel, « La main de Gaulois », pour qui le serveur l'ouvre (`get_main_gaulois` :
  // le seul pilote tant que le jeu est fermé, tout le monde à son « ouvre-le ») ; sinon, à « Coup pour coup » tant qu'il est
  // ouvert (`useAccesAuDuel`). L'ancienne adresse `#main` mène ici. Son icône fine : épées et bouclier (28 novembre 2026).
  { id: ANCRE_DUEL, label: "Le duel", mot: "Duel", or: true, dessin: "duel-fine" },
  { id: "gaulois", label: "Le vestiaire", mot: "Vestiaire", dessin: "vestiaire-fine" },
  { id: ANCRE_SENTIER, label: "Le pass", mot: "Pass", dessin: "sentier-fine" },
  { id: "forge", label: "La forge", mot: "Forge", dessin: "forge-fine" },
  // « Le marché » (maquette du 29 novembre 2026, « séparer le marché de la boutique ») : les échanges entre Gaulois, leur cote
  // et leurs courbes, à part de ce que vend le jeu. `/village#marche` y mène.
  { id: ANCRE_MARCHE, label: "Le marché", mot: "Marché", dessin: "marche-fine" },
  { id: RAYON_POCHETTES, label: "Les boosters", mot: "Boosters", dessin: "pochettes-fine" },
  { id: "vitrine", label: "La vitrine", mot: "Vitrine", dessin: "vitrine" },
  { id: ANCRE_LOTERIE, label: "La loterie", mot: "Loterie", dessin: "loterie-fine" },
  // « Le casino » (22 novembre 2026, direction « Le Palais d'or » validée par le pilote) : sept jeux en statères. Son icône est
  // dans `/village/kit.css` (`casino-pieces.ts`). Il ne paraît que si le serveur répond à `get_casino`, et, tant que
  // `CASINO_POUR_TOUS` (`casino/acces.ts`) est faux, au seul pilote (`useCasinoDuServeur`).
  { id: ANCRE_CASINO, label: "Le casino", mot: "Casino", dessin: "casino-fine" },
  // Les trois parties du clan (28 novembre 2026), venues du QG : « Appel » (les vocaux du clan, l'appel, l'événement), « Pari »
  // (objectif et pronostic misé), « Suggestion » (votes et idées). Elles ne paraissent qu'à un membre validé (`get_qg`).
  // « Appel » (demande du pilote, 28 novembre 2026) : la tuile rouge, écrite en grand, sans icône.
  { id: ANCRE_ENSEMBLE, label: "L'appel du clan", mot: "Appel", rouge: true },
  { id: ANCRE_PARI, label: "Le pari de la semaine", mot: "Pari", dessin: "pari-fine" },
  { id: ANCRE_CONSEIL, label: "Les suggestions", mot: "Suggestion", dessin: "conseil-fine" },
  { id: ANCRE_STATERES, label: "Mes statères", mot: "Statères" },
];
const IDS = ONGLETS.map((onglet) => onglet.id);
// Les adresses des onglets du QG (`/qg#salons`, `#semaine`, `#idees`…), pour les liens déjà envoyés, mènent à leur partie.
const ALIAS: Readonly<Record<string, string>> = {
  [ANCRE_MAIN]: ANCRE_DUEL,
  [ANCRE_FAMILIERS]: RAYON_POCHETTES,
  // La boutique retirée (maquette du 30 novembre 2026) : son adresse mène au marché, celles de ses rayons aux boosters.
  boutique: ANCRE_MARCHE,
  [ANCRE_BANNIERES]: RAYON_POCHETTES,
  [ANCRE_MODELES]: RAYON_POCHETTES,
  salons: ANCRE_ENSEMBLE,
  "ce-soir": ANCRE_ENSEMBLE,
  evenements: ANCRE_ENSEMBLE,
  semaine: ANCRE_PARI,
  decisions: ANCRE_CONSEIL,
  idees: ANCRE_CONSEIL,
};
const PREFIXE = "village";
/** Les tuiles du clan, sous celles où l'on joue. */
const CLAN: readonly string[] = [ANCRE_ENSEMBLE, ANCRE_PARI, ANCRE_CONSEIL];

/** Le hall vivant : les scènes, dans leur ordre, et les parties qui portent la leur en en-tête (les autres sont déjà une scène). */
const SCENES: readonly string[] = [ANCRE_DUEL, ANCRE_LOTERIE, RAYON_POCHETTES, ANCRE_SENTIER, ANCRE_CASINO, ANCRE_MARCHE, "forge", "vitrine", ANCRE_ENSEMBLE, ANCRE_PARI, ANCRE_CONSEIL];
const AVEC_EN_TETE: readonly string[] = ["gaulois"];

/** Un écran du jeu : un cadre en cases autour des parties d'avant, qui gardent leurs couleurs et toutes leurs fonctions. */
function Ecran({ children }: { children: ComponentChildren }) {
  return <div class="jeu-ecran jeu-n9">{children}</div>;
}

/**
 * Le jeu « Mon Gaulois » (`/village`), en plein écran depuis le 21 novembre 2026 (cadre de jeu de Base.astro, kit en pixels
 * de `src/lib/jeu/`, maquette validée par le pilote). Le monde du village en pixels est retiré depuis le 15 novembre 2026
 * (« enlève la partie villages ») : il garde le Gaulois et ses objets, qui paraissent sur les images du clan.
 *
 * Un visiteur voit le Gaulois de départ et la porte. Un compte connecté finit d'abord son inscription
 * (src/lib/compte/arrivee.ts, 15 novembre 2026) : le lien de son profil OpenFront, puis son Gaulois, seul au vestiaire ; le
 * reste attend qu'il soit créé. Ensuite, le hall du jeu, « Ma carte » (HallDuJeu.tsx, 28 novembre 2026), et ses parties : « Le duel », le
 * vestiaire, le pass, la forge, la boutique, les boosters, la vitrine, la loterie et « Le casino » (22 novembre 2026, dès que
 * le serveur répond à `get_casino`). Chaque partie ne lit le serveur qu'à son
 * ouverture ; la forge et la boutique se relisent à chaque retour, et le vestiaire aussi : un objet acheté y paraît
 * aussitôt. Le palier du pass et la bourse sont dans la barre du jeu (RessourcesDuJeu.tsx), avec le bouton « Ma carte » qui
 * ramène au hall depuis toute autre partie.
 */
export default function VillageApp() {
  const { me, refresh } = useMe();
  const { etape } = useArrivee(me);
  const { active, slide, select } = useTabs(IDS, ALIAS);
  // Une partie qui s'ouvre (par une tuile du hall, le bouton « Ma carte », le logo ou un lien) s'ouvre en haut de l'écran :
  // les tuiles sont sous la carte sur téléphone. Pas à l'ouverture de la page, qu'une adresse peut faire descendre.
  const partieAvant = useRef(active);
  // La couleur de la partie ouverte, sur tout l'écran (40-jeu-hall-vivant.css).
  useEffect(() => {
    document.documentElement.dataset.partie = active;
    return () => void delete document.documentElement.dataset.partie;
  }, [active]);
  useEffect(() => {
    if (partieAvant.current !== active && window.scrollY > 0) window.scrollTo(0, 0);
    partieAvant.current = active;
  }, [active]);
  // Ouvrir une partie d'un bouton du hall ou de la barre : la tuile ou le bouton cliqué disparaît avec l'écran qu'il quitte,
  // le focus va donc à la partie ouverte (une région nommée par son titre), que le lecteur d'écran annonce.
  const ouvrir = (id: string): void => {
    select(id);
    requestAnimationFrame(() => document.getElementById(`${PREFIXE}-partie-${id}`)?.focus({ preventScroll: true }));
  };
  // Le pass se lit dès que la page s'ouvre à un compte qui a son Gaulois : la visite du jour est cochée, et la barre dit
  // son palier. Il se relit à chaque retour sur sa partie.
  const sentier = useSentier();
  const lireLeSentier = sentier.lire;
  const gauloisCree = me !== null && me.signed_in && etape !== undefined && etape !== "lien" && etape !== "gaulois";
  const surLeSentier = active === ANCRE_SENTIER;
  useEffect(() => {
    if (gauloisCree) void lireLeSentier();
  }, [gauloisCree, surLeSentier, lireLeSentier]);

  // Le Gaulois vient d'être créé, seul au vestiaire : le membre y reste, au lieu de partir sur « Ma carte », le hall
  // du jeu qui paraît alors.
  const etapeAvant = useRef(etape);
  useEffect(() => {
    if (etapeAvant.current === "gaulois" && etape !== undefined && etape !== "gaulois") select("gaulois");
    etapeAvant.current = etape;
  }, [etape, select]);

  // La carte du joueur : lue à l'ouverture de « Ma carte », et relue à chaque retour (un achat a pu la changer).
  const surMaCarte = active === ANCRE_MA_CARTE;
  const [retours, setRetours] = useState(0);
  useEffect(() => {
    if (surMaCarte) setRetours((n) => n + 1);
  }, [surMaCarte]);
  const carte = useCarteDuJoueur(gauloisCree, retours);
  // La route d'un nouveau, en haut du pass (27 décembre 2026) : le serveur dit qui la voit. Relue en entrant au pass et en le
  // quittant ; ses boosters prêts comptent sur la tuile du pass, au hall.
  const premiersPas = usePremiersPas(gauloisCree, surLeSentier);
  const semaine = useSemaine(gauloisCree, surLeSentier);

  // « Le duel » : le nouveau duel, « La main de Gaulois », pour qui le serveur l'ouvre (`get_main_gaulois` : le seul pilote
  // tant qu'il est fermé) ; sinon « Coup pour coup », s'il est ouvert. Une adresse `#duel` (ou `#main`) qu'on n'a pas le droit
  // d'ouvrir ramène à « Ma carte », sans rien dire du duel. Chaque écran ne se charge qu'à l'ouverture de sa partie.
  const surLeDuel = active === ANCRE_DUEL;
  const acces = useAccesAuDuel(gauloisCree);
  const main = useMainDuServeur(gauloisCree);
  // Tant que `get_main_gaulois` n'a pas répondu, l'ancien duel attend : le nouveau passe d'abord.
  const nouveauDuel = !!main.etat;
  const ancienDuel = main.etat === null && acces.kind === "ouvert";
  const duelVisible = nouveauDuel || ancienDuel;
  const { Ecran: LeDuel, panne: panneDuDuel } = useEcranALaDemande(surLeDuel && ancienDuel, () => import("./duel/LeDuel"));
  const { Ecran: LaMain, panne: panneDeLaMain } = useEcranALaDemande(surLeDuel && nouveauDuel, () => import("./main/LaMain"));
  useEffect(() => {
    if (surLeDuel && main.etat === null && acces.kind === "ferme") select(ANCRE_MA_CARTE);
  }, [surLeDuel, main.etat, acces.kind, select]);

  // « Le casino » : visible quand le serveur répond, et au seul pilote tant que `CASINO_POUR_TOUS` est faux. Son écran (le
  // hall, les jeux, leurs peintures) ne se charge qu'à l'ouverture de sa partie ; le hall relit le serveur à chaque retour
  // d'un jeu. Une adresse `#casino` sans casino ramène à « Ma carte ».
  const surLeCasino = active === ANCRE_CASINO;
  const casinoServeur = useCasinoDuServeur(gauloisCree);
  // Comme le duel : seulement un compte qui peut jouer (validé, avec son Gaulois) ; un compte en attente ou un allié invité ne le voit pas.
  const casinoVisible = !!casinoServeur.etat && casinoServeur.etat.peut_jouer;
  const { Ecran: LeCasino, panne: panneDuCasino } = useEcranALaDemande(surLeCasino && casinoVisible, () => import("./casino/LeCasino"));
  useEffect(() => {
    if (surLeCasino && casinoServeur.etat !== undefined && !casinoVisible) select(ANCRE_MA_CARTE);
  }, [surLeCasino, casinoServeur.etat, casinoVisible, select]);
  // « Nouveau » sur son onglet, tant que le casino n'a pas été ouvert sur cet appareil.
  const [casinoNouveau, setCasinoNouveau] = useState(false);
  useEffect(() => setCasinoNouveau(!casinoDejaVu()), []);
  useEffect(() => {
    if (surLeCasino && casinoVisible) {
      noterCasinoVu();
      setCasinoNouveau(false);
    }
  }, [surLeCasino, casinoVisible]);

  // Le clan (ce qui était au QG) : lu une fois le Gaulois créé, pour les étiquettes du hall, puis à chaque ouverture d'une de
  // ses parties. Le serveur ne répond qu'à un membre validé : sans réponse, ses tuiles ne paraissent pas.
  const surLeClan = CLAN.includes(active);
  const membreValide = me !== null && me.signed_in && me.status === "validated";
  const clan = useLeClan(gauloisCree && membreValide, surLeClan ? active : null);
  const clanVisible = !!clan.qg;
  // Les Gaulois des membres (la vitrine), pour montrer qui appelle, qui a misé, qui propose : lus une fois.
  const gauloisDuClan = useGauloisDuClan(clanVisible);
  // L'appel, depuis la barre : « Ensemble » s'ouvre.
  const ouvrirLAppel = (): void => ouvrir(ANCRE_ENSEMBLE);
  // Les Gaulois qui attendent dans un salon : le relevé des appels, partagé avec le pop-up (`appels.ts`).
  const [appelsEnAttente, setAppelsEnAttente] = useState(0);
  useEffect(() => {
    if (!clanVisible) return;
    const fin = suivreLesAppels((etat) => setAppelsEnAttente(waitingOthers(etat.data?.calls ?? [])));
    releverLesAppels();
    return fin;
  }, [clanVisible]);
  useEffect(() => {
    // Une adresse du clan sans le droit de l'ouvrir (compte pas encore validé, serveur qui refuse) ramène à « Ma carte ».
    if (surLeClan && (clan.qg === null || (me !== null && me.signed_in && etape !== undefined && !membreValide))) select(ANCRE_MA_CARTE);
  }, [surLeClan, clan.qg, me, etape, membreValide, select]);

  // Les boosters gagnés à la loterie qui restent à ouvrir : leur nombre, sur le bouton « Boosters ». Relu quand on quitte
  // cette partie, où ils s'ouvrent ; tant qu'elle est ouverte, l'étiquette ne paraît pas (son nombre y change à chaque
  // ouverture, et la partie le dit elle-même). De l'habillage : une panne n'écrit rien.
  const [aOuvrir, setAOuvrir] = useState(0);
  const surLesPochettes = active === RAYON_POCHETTES;
  useEffect(() => {
    if (!gauloisCree || surLesPochettes) return;
    void appeler<unknown>("get_pochettes_gagnees")
      .then(lirePochettesGagnees, () => null)
      .then((bons) => {
        if (bons) setAOuvrir(Object.values(bons).reduce((somme: number, n) => somme + (n ?? 0), 0));
      });
  }, [gauloisCree, surLesPochettes]);

  // Ce que la page écrit pour les visiteurs (src/pages/village.astro) : la vitrine écrite au build (revue du 18 novembre
  // 2026), les Gaulois déjà créés, et la démonstration du jeu (21 novembre 2026), le booster d'essai et « Rejoins le clan
  // pour jouer ». Pour qui n'est pas connecté seulement : un membre connecté a sa vitrine, dans « La vitrine ».
  useEffect(() => {
    for (const bloc of document.querySelectorAll<HTMLElement>("[data-vitrine-publique], [data-demo-visiteur]")) bloc.hidden = me === null || me.signed_in;
  }, [me]);

  if (me === null) return <Loading label="Lecture de votre compte…" />;

  if (!me.signed_in) {
    return (
      <Ecran>
        <section aria-labelledby="vestiaire-titre" data-testid="village">
          <h2 id="vestiaire-titre" class="section-title-sm">
            Votre Gaulois
          </h2>
          <div class="mt-8">
            <Vestiaire />
          </div>
        </section>
      </Ecran>
    );
  }

  if (etape === undefined) return <Loading label="Lecture de votre compte…" />;
  if (etape === "lien") {
    return (
      <Ecran>
        <div data-testid="village-lien">
          <DemandeLienOpenFront me={me} onSent={refresh} />
        </div>
      </Ecran>
    );
  }

  // Le Gaulois à créer : le vestiaire seul, sous son titre, qui nomme aussi sa partie (`village-onglet-gaulois`, l'onglet
  // qu'il remplace). Il reste à la même place une fois le Gaulois créé : le hall paraît sans qu'il se relise.
  const aCreer = etape === "gaulois";
  const rappel = rappelDeLaSemaine(semaine.semaine);
  const attendent = objetsQuiAttendent(sentier) + boostersAOuvrir(premiersPas.route) + gainsDeLaSemaine(semaine.semaine);
  // La partie du pass ne paraît qu'une fois le pass lu : tant que le serveur ne l'a pas (migration pas encore collée), le
  // hall n'a pas sa tuile. Une adresse `#sentier` l'ouvre quand même, et dit alors que le pass ne répond pas.
  const sentierVisible = sentier.etat.kind === "pret" || active === ANCRE_SENTIER;
  // Le tirage du mardi : les jours qui restent, en mots. Le serveur seul tire ; ceci ne fait que compter jusqu'à mardi.
  const avantLeTirage = motsAvantLeTirage(joursAvantLeTirage(new Date()));
  const tousLesGaulois = gauloisDuClan ? [...gauloisDuClan.values()] : [];
  // Le podium de la vitrine classée : les rangs 1 à 3 seulement, jamais le 4e à la place d'un nom que deux comptes portent.
  const podiumClasse = tousLesGaulois.filter((g) => g.rang !== undefined && g.rang <= 3).sort((x, y) => (x.rang ?? 0) - (y.rang ?? 0)).slice(0, 3).map((g) => g.nom);
  const podium = podiumClasse.length > 0 ? podiumClasse : null;
  const pronostic = clan.outils?.predictions ?? null;
  const pronosticAPoser = pronostic !== null && predictionToDo(pronostic.placed, predictionClosed(pronostic.closesAt, Date.now()));
  const aVoter = clan.qg ? pollsAwaitingVote(clan.qg.polls) : 0;
  const parties = ONGLETS.filter((onglet) => (onglet.id !== ANCRE_SENTIER || sentierVisible) && (onglet.id !== ANCRE_DUEL || duelVisible) && (onglet.id !== ANCRE_CASINO || casinoVisible) && (!CLAN.includes(onglet.id) || clanVisible)).map((onglet): PartieDuJeu => {
    if (onglet.id === ANCRE_ENSEMBLE && appelsEnAttente > 0) return { ...onglet, count: { value: appelsEnAttente, words: `${appelsEnAttente} ${appelsEnAttente > 1 ? "Gaulois attendent" : "Gaulois attend"} dans un salon`, tone: "vif" } };
    if (onglet.id === ANCRE_PARI && pronosticAPoser) return { ...onglet, count: { value: 1, text: "Ouvert", words: "pronostic de la semaine ouvert, pas encore posé" } };
    if (onglet.id === ANCRE_CONSEIL && aVoter > 0) return { ...onglet, count: { value: aVoter, words: `${aVoter} ${aVoter > 1 ? "votes" : "vote"} sans votre voix`, tone: "vif" } };
    if (onglet.id === ANCRE_CASINO && casinoNouveau) return { ...onglet, count: { value: 1, text: "Nouveau", words: "nouveau", tone: "vif" } };
    if (onglet.id === ANCRE_SENTIER && attendent > 0) return { ...onglet, count: { value: attendent, text: `${attendent} ${attendent > 1 ? "cadeaux" : "cadeau"}`, words: `${attendent} ${attendent > 1 ? "objets" : "objet"} à prendre`, tone: "vif" } };
    // Rien à prendre : la tuile du pass rappelle le jour de la semaine du guerrier, tant qu'il n'est pas gagné.
    if (onglet.id === ANCRE_SENTIER && rappel) return { ...onglet, count: { value: 1, text: rappel.court, words: rappel.mots } };
    if (onglet.id === RAYON_POCHETTES && aOuvrir > 0 && !surLesPochettes) return { ...onglet, count: { value: aOuvrir, text: `${aOuvrir} ${aOuvrir > 1 ? "offerts" : "offert"}`, words: `${aOuvrir} ${aOuvrir > 1 ? "boosters offerts" : "booster offert"} à ouvrir`, tone: "vif" } };
    if (onglet.id === "vitrine" && podium) return { ...onglet, count: { value: 1, text: "Top 3", words: `les trois premiers : ${podium.join(", ")}` } };
    if (onglet.id === ANCRE_LOTERIE) return { ...onglet, count: { value: 1, text: avantLeTirage, words: `tirage ${avantLeTirage === "ce soir" || avantLeTirage === "demain" ? avantLeTirage : `dans ${avantLeTirage}`}` } };
    return onglet;
  });
  // Les Gaulois des scènes : le premier de la vitrine d'abord, puis les suivants.
  const tenuesDuHall = [...tousLesGaulois].sort((x, y) => (x.rang ?? 99) - (y.rang ?? 99)).slice(0, 7).map((g) => g.tenue);
  const enTete = AVEC_EN_TETE.includes(active) ? parties.find((p) => p.id === active) : undefined;
  // Les quêtes : ce qui attend le joueur, du plus pressé au moins pressé. L'appel a déjà son bouton dans la barre.
  const quetes: Quete[] = [];
  if (attendent > 0 && sentierVisible) quetes.push({ id: ANCRE_SENTIER, dessin: "sentier-fine", mot: attendent > 1 ? `Prendre ${attendent} cadeaux` : "Prendre mon cadeau" });
  if (aOuvrir > 0) quetes.push({ id: RAYON_POCHETTES, dessin: "pochettes-fine", mot: aOuvrir > 1 ? `Ouvrir ${aOuvrir} boosters` : "Ouvrir mon booster" });
  if (clanVisible && pronosticAPoser) quetes.push({ id: ANCRE_PARI, dessin: "pari-fine", mot: "Poser mon pari" });
  if (clanVisible && aVoter > 0) quetes.push({ id: ANCRE_CONSEIL, dessin: "conseil-fine", mot: "Donner ma voix" });
  const dans = (ids: readonly string[]): PartieDuJeu[] => ids.flatMap((id) => parties.filter((p) => p.id === id));
  return (
    <div class="village" data-testid="village">
      {!aCreer && <VersLeHall visible={!surMaCarte} onSelect={() => ouvrir(ANCRE_MA_CARTE)} />}
      {!aCreer && clanVisible && <AppelDansLaBarre gaulois={gauloisDuClan} ouvrir={ouvrirLAppel} />}
      {!aCreer && <RessourcesDuJeu sentier={sentier.etat.kind === "pret" ? sentier.etat.sentier : null} versLePass={() => select(ANCRE_SENTIER)} versLaBourse={() => select(ANCRE_STATERES)} />}
      {/* Novembre doublé (27 novembre 2026) : le message, une seule fois, à qui a reçu le rattrapage. */}
      {!aCreer && <PointsDoubles actif={gauloisCree} />}
      {!aCreer && <AmbianceDeLaPartie partie={active} />}
      {!aCreer && enTete && <EnTeteDeLaPartie partie={enTete} gens={tenuesDuHall} />}
      <div class="jeu-parties">
        {aCreer && (
          <Ecran>
            <div data-testid="village-gaulois">
              <h2 id={`${PREFIXE}-onglet-gaulois`} class="section-title-sm">
                Votre Gaulois
              </h2>
              {/* Un compte en attente n'ouvre la forge, le marché et le QG qu'une fois validé : le texte ne lui promet rien de plus. */}
              <p class="mt-3 text-muted">
                {me.status === "validated" ? "La forge, le marché, le clan et la carte de l'alliance s'ouvrent dès qu'il est créé." : "Dernière étape de l'inscription : ensuite, un officier valide votre compte."}
              </p>
            </div>
          </Ecran>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_MA_CARTE} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_MA_CARTE}`} class="sr-only">
              Ma carte
            </h2>
            {surMaCarte && (
              <MaCarte
                carte={carte}
                pseudo={me.openfront_username}
                nom={me.openfront_username ?? me.name ?? null}
                insignesDeSaison={sentier.etat.kind === "pret" ? (sentier.etat.sentier.insignes ?? []) : []}
                versLeVestiaire={() => ouvrir("gaulois")}
                quetes={<QuetesDuLobby quetes={quetes} onSelect={ouvrir} />}
                decor={<DecorDuLobby gens={tenuesDuHall.slice(1, 3)} />} scenes={<MenuDuLobby parties={dans(SCENES)} gens={tenuesDuHall} onSelect={ouvrir} />}
              />
            )}
          </Partie>
        )}
        {!aCreer && duelVisible && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_DUEL} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_DUEL}`} class="sr-only">
              Le duel
            </h2>
            {surLeDuel &&
              (nouveauDuel && main.etat ? (
                LaMain ? (
                  <GardeDuDuel>
                    <LaMain etat={main.etat} relire={main.relire} carte={carte} />
                  </GardeDuDuel>
                ) : (
                  <AttenteDeLEcran label="Préparation du duel…" panne={panneDeLaMain} />
                )
              ) : LeDuel ? (
                <LeDuel serveur={acces.kind === "ouvert" ? acces.serveur : null} />
              ) : (
                <AttenteDeLEcran label="Préparation du duel…" panne={panneDuDuel} />
              ))}
          </Partie>
        )}
        <Partie sansOnglets prefix={PREFIXE} id="gaulois" active={aCreer ? "gaulois" : active} slide={aCreer ? null : slide}>
          {/* Le titre caché de la partie, sauf quand « Votre Gaulois », juste au-dessus, la nomme déjà. */}
          {!aCreer && (
            <h2 id={`${PREFIXE}-onglet-gaulois`} class="sr-only">
              Le vestiaire
            </h2>
          )}
          {/* Le vestiaire du jeu (21 novembre 2026) : le Gaulois et ses cartes posés sur le fond du jeu, comme « Ma carte ». */}
          <VestiaireDuJeu actif={aCreer || active === "gaulois"} />
        </Partie>
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_SENTIER} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_SENTIER}`} class="sr-only">
              Le pass
            </h2>
            {/* Le pass et la forge sont habillés en écran de jeu (21 novembre 2026) : leurs propres panneaux, sans le cadre des parties d'avant. */}
            {active === ANCRE_SENTIER && <LeSentier sentier={sentier} enTete={(tenue) => [
              ...(semaine.semaine ? [{ id: "semaine", mot: "La semaine du guerrier", attend: gainsDeLaSemaine(semaine.semaine), contenu: <LaSemaineDuGuerrier semaine={semaine} tenue={tenue} /> }] : []),
              ...(premiersPas.route ? [{ id: "pas", mot: "Les premiers pas", attend: boostersAOuvrir(premiersPas.route), contenu: <LesPremiersPas pas={premiersPas} tenue={tenue} /> }] : []),
            ]} />}
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id="forge" active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-forge`} class="sr-only">
              La forge
            </h2>
            {active === "forge" && <AtelierDeLaForge />}
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_MARCHE} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_MARCHE}`} class="sr-only">
              Le marché
            </h2>
            {active === ANCRE_MARCHE && <LeMarche />}
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={RAYON_POCHETTES} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${RAYON_POCHETTES}`} class="sr-only">
              Les boosters
            </h2>
            {active === RAYON_POCHETTES && (
              <div class="jeu-ecran bo-page">
                <Boutique pochettes />
              </div>
            )}
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id="vitrine" active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-vitrine`} class="sr-only">
              La vitrine
            </h2>
            {/* La vitrine et la loterie sont habillées en écran de jeu (21 novembre 2026) : leurs propres panneaux. */}
            <VitrineDuJeu actif={active === "vitrine"} />
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_STATERES} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_STATERES}`} class="sr-only">
              Mes statères
            </h2>
            <MesStateres actif={active === ANCRE_STATERES} tenue={carte?.tenue ?? null} />
          </Partie>
        )}
        {!aCreer && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_LOTERIE} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_LOTERIE}`} class="sr-only">
              La loterie
            </h2>
            <LoterieDuMardi actif={active === ANCRE_LOTERIE} />
          </Partie>
        )}
        {!aCreer && casinoServeur.etat && (
          <Partie sansOnglets prefix={PREFIXE} id={ANCRE_CASINO} active={active} slide={slide}>
            <h2 id={`${PREFIXE}-onglet-${ANCRE_CASINO}`} class="sr-only">
              Le casino
            </h2>
            {surLeCasino && (LeCasino ? <LeCasino etatDuServeur={casinoServeur.etat} relire={casinoServeur.relire} /> : <AttenteDeLEcran label="Ouverture du casino…" panne={panneDuCasino} />)}
          </Partie>
        )}
        {!aCreer && (clanVisible || surLeClan) && (
          <>
            <Partie sansOnglets prefix={PREFIXE} id={ANCRE_ENSEMBLE} active={active} slide={slide}>
              <h2 id={`${PREFIXE}-onglet-${ANCRE_ENSEMBLE}`} class="sr-only">
                L'appel du clan
              </h2>
              {active === ANCRE_ENSEMBLE && (clan.qg === undefined ? <Loading label="Lecture du clan…" /> : <JouerEnsemble clan={clan} gaulois={gauloisDuClan} maTenue={carte?.tenue ?? null} />)}
            </Partie>
            <Partie sansOnglets prefix={PREFIXE} id={ANCRE_PARI} active={active} slide={slide}>
              <h2 id={`${PREFIXE}-onglet-${ANCRE_PARI}`} class="sr-only">
                Le pari de la semaine
              </h2>
              {active === ANCRE_PARI && (clan.outils === undefined ? <Loading label="Lecture du clan…" /> : <PariDeLaSemaine clan={clan} gaulois={gauloisDuClan} />)}
            </Partie>
            <Partie sansOnglets prefix={PREFIXE} id={ANCRE_CONSEIL} active={active} slide={slide}>
              <h2 id={`${PREFIXE}-onglet-${ANCRE_CONSEIL}`} class="sr-only">
                Les suggestions
              </h2>
              {active === ANCRE_CONSEIL && (clan.qg === undefined ? <Loading label="Lecture du clan…" /> : <LeConseil clan={clan} equipe={(me.rank ?? 0) >= 2} gaulois={gauloisDuClan} />)}
            </Partie>
          </>
        )}
      </div>
    </div>
  );
}
