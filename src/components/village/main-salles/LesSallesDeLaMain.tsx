import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { sallesDeLaMain } from "../../../lib/compte/api";
import type { Tenue } from "../../../lib/gaulois";
import type { EtatDeLaMain } from "../../../lib/village/contrat-main";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../../lib/village/contrat-main-salles";
import {
  deckEnMots, ecranDesSallesDeLaMain, issueDuMatch, nomDeLaSalle, paquetsPourLesSalles, raisonDeLaSalle, type PaquetPourLesSalles,
} from "../../../lib/village/ecran-main-salles";
import { stateresEnMots } from "../../../lib/village/ecran-salles";
import { Etiquette, Px } from "../../jeu/Pixels";
import { PrixDuJeu } from "../BoutiqueDuJeu";
import { SON } from "../duel/sons-du-duel";
import { tempsEcoule } from "../duel-salles/Attente";
import { emblemeDeSalle, iconeDesSalles, iconeVerrou, type MiseDEmbleme } from "../duel-salles/dessins-salles";
import { BandeauDEssai, Refus } from "../duel-salles/Hall";
import { ImageDesSalles, TeteDesSalles } from "../duel-salles/pieces";
import { useCinematiqueDesSalles } from "./cinematique";
import { MatchEnDirect } from "./Match";
import { useLienDesSallesDeLaMain, type LienDesSallesDeLaMain } from "./serveur";

/** Ce que l'écran de la main (phase 3) donne aux salles. */
export interface ProprietesDesSallesDeLaMain {
  /** Revenir à l'accueil de la main. */
  retour: () => void;
  /** L'état de la main (`get_main_gaulois`) : le paquet de départ, les paquets enregistrés et leurs decks. */
  main: Pick<EtatDeLaMain, "depart" | "paquets" | "decks">;
  /** La tenue de ton Gaulois, pour les cinématiques « Encre et éclats » des matchs. */
  tenue: Tenue;
}

/** L'emblème d'une salle : celui des salles du duel, ou l'icône des salles pour la salle sans mise. */
function Embleme({ mise }: { mise: number }) {
  return mise === 0
    ? <ImageDesSalles cle="icone" planche={iconeDesSalles} classe="ds-embleme" />
    : <ImageDesSalles cle={`embleme-${mise}`} planche={() => emblemeDeSalle(mise as MiseDEmbleme)} classe="ds-embleme" />;
}

/**
 * Le deck du paquet choisi, tel qu'il joue, et la règle de la salle misée (30 novembre 2026) : le sort y tire ton paquet
 * ou celui d'en face, que vous jouez tous les deux avec son deck.
 */
function TonDeck({ paquet }: { paquet: PaquetPourLesSalles }) {
  const d = deckEnMots(paquet);
  return (
    <div class="jeu-panneau jeu-n9 dl-p ms-deck-salle" data-testid="main-salles-deck">
      <div class="dl-p-tete">
        <Px t="Ton deck" couleur="texte" />
      </div>
      <p>{`${d.joue.join(", ")}.`}</p>
      {d.parDefaut && <p class="ms-doux">Pas de deck réglé pour ce paquet.</p>}
      <p class="ms-doux" data-testid="main-salles-tirage">En salle misée, le sort tire ton paquet ou celui d'en face : vous jouez tous les deux celui-là, avec son deck.</p>
    </div>
  );
}

/** Le hall : le paquet à emporter (et son deck), les sept salles, les matchs misés du jour, les règles. */
export function Hall({ e, paquets, numero, setNumero, lien, retour }: {
  e: EtatDesSallesDeLaMain;
  paquets: readonly PaquetPourLesSalles[];
  numero: number;
  setNumero: (n: 0 | 1 | 2 | 3) => void;
  lien: LienDesSallesDeLaMain;
  retour: () => void;
}) {
  const paquet = paquets.find((p) => p.numero === numero) ?? paquets[0]!;
  const raisons = e.salles.map((s) => raisonDeLaSalle(e, s.mise, paquet));
  const raisonMisee = raisons.slice(1).find((r) => r !== null) ?? null;
  return (
    <section class="dl-ecran ds-hall ms-hall" aria-label="Les salles de la main" data-testid="main-salles-hall">
      <TeteDesSalles titre="Les salles" retour={retour} dit="Retour à la main de Gaulois" />
      {!e.ouvert && <BandeauDEssai />}
      <div class="jeu-panneau jeu-n9 dl-p ms-paquets" role="radiogroup" aria-label="Le paquet à emporter">
        <div class="dl-p-tete">
          <Px t="Ton paquet" couleur="texte" />
        </div>
        {paquets.map((p) => (
          <button
            key={p.numero}
            type="button"
            role="radio"
            aria-checked={p.numero === paquet.numero}
            class="ms-paquet"
            data-testid={`main-salles-paquet-${p.numero}`}
            onClick={() => {
              SON.clic();
              lien.effacerErreur();
              setNumero(p.numero);
            }}
          >
            <b>{p.nom}</b>
            <span>{`${p.cartes.length} cartes`}</span>
            {p.refus && <span class="ms-raison">{p.refus}</span>}
          </button>
        ))}
      </div>
      <TonDeck paquet={paquet} />
      {e.ouvert && (
        <p class="ms-jour" data-testid="main-salles-jour">
          {`Matchs misés aujourd'hui : ${e.jour.joues} sur ${e.jour.au_plus}. Jetons gagnés : ${e.jetons.gagnes} sur ${e.jetons.au_plus}.`}
          {e.jetons.en_attente > 0 && ` ${e.jetons.en_attente} en attente de ta partie du jour avec le clan.`}
        </p>
      )}
      <div class="ds-salles" role="group" aria-label="Choisir une salle" data-testid="main-salles-liste">
        {e.salles.map((s, i) => {
          const ferme = raisons[i] !== null;
          const etat = ferme ? "ferme" : s.attente ? "attend" : "libre";
          return (
            <button
              key={s.mise}
              type="button"
              class="jeu-panneau jeu-n9 ds-salle"
              data-etat={etat}
              data-testid={`main-salle-${s.mise}`}
              disabled={ferme || lien.envoi}
              style={{ "--ds-retard": `${i}s` } as JSX.CSSProperties}
              onClick={() => {
                SON.clic();
                lien.effacerErreur();
                void lien.entrer(s.mise, paquet.numero);
              }}
            >
              <span class="sr-only">{`${nomDeLaSalle(s.mise)}${ferme ? `, fermée : ${raisons[i]}` : s.attente ? ", un Gaulois y attend" : ""}`}</span>
              {etat === "attend" && <Etiquette t="Attend" ton="or" classe="ds-salle-attend" />}
              {etat === "ferme" && <ImageDesSalles cle="verrou" planche={iconeVerrou} classe="ds-verrou" />}
              <Embleme mise={s.mise} />
              <span class="ds-prix" aria-hidden="true">
                {s.mise === 0 ? <Px t="Sans mise" couleur="texte" muet /> : <PrixDuJeu valeur={s.mise} />}
              </span>
            </button>
          );
        })}
      </div>
      {raisonMisee && (
        <p class="ds-refus ds-raison" role="status" data-testid="main-salles-raison">
          <ImageDesSalles cle="verrou" planche={iconeVerrou} />
          <span>{raisonMisee}</span>
        </p>
      )}
      <Refus message={lien.erreur} />
      <details class="fold ds-regles">
        <summary>Les règles</summary>
        <ul>
          <li>Le premier Gaulois qui attend dans la salle est ton adversaire. Ton paquet est fixé en entrant.</li>
          <li>Chaque manche, chacun peut jeter puis pose de une à cinq cartes face cachée (trois au plus à la petite troupe, six à la mobilisation). De l'autre, tu ne vois que combien il a jeté et posé.</li>
          <li>{`${e.regles.secondes} secondes par manche. Qui ne pose pas à temps, ou qui quitte, perd le match.`}</li>
          <li>Ton deck joue : sa doctrine, sa fétiche, et avant de poser, ton chef et ta réserve, une fois chacun par match. De l'autre, tu vois sa doctrine et son chef, pas quand il le prépare.</li>
          <li>{`En salle misée : chacun entre avec son paquet, sans familier ; le sort en tire un des deux, et vous le jouez tous les deux avec son deck. Le gagnant reçoit les deux mises, moins ${e.regles.part_cagnotte} pour cent pour la cagnotte de la saison ; égalité, chacun reprend sa mise. ${e.regles.par_jour} matchs misés par jour.`}</li>
          <li>Sans mise : ta collection et ton familier comptent pleinement.</li>
          <li>{`Une victoire au combat sur un autre membre donne un jeton du casino de ${stateresEnMots(e.jetons.stateres)} : ${e.jetons.au_plus} par jour au plus, un par adversaire, seulement un jour où tu as joué avec le clan.`}</li>
          <li>L'écran relit le serveur chaque seconde : ce n'est pas du temps réel à la seconde près.</li>
          {!e.ouvert && <li>Tant que les salles sont fermées, la machine joue en face, et rien n'est misé.</li>}
        </ul>
      </details>
    </section>
  );
}

/** L'attente dans une salle : le temps qui passe, « Quitter la salle ». */
function Attente({ e, lien }: { e: EtatDesSallesDeLaMain; lien: LienDesSallesDeLaMain }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const a = e.attente!;
  return (
    <section class="dl-ecran ds-hall ms-attente" aria-label="L'attente" data-testid="main-salles-attente">
      <TeteDesSalles titre={nomDeLaSalle(a.mise)} retour={() => void lien.quitter()} dit="Quitter la salle" mot="Quitter" />
      {!e.ouvert && <BandeauDEssai />}
      <p class="dl-attente">
        {`On attend un adversaire depuis ${tempsEcoule(a.depuis, maintenant + lien.ecart)}.`}
      </p>
      <Refus message={lien.erreur} />
      <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" disabled={lien.envoi} data-testid="main-salles-sortir" onClick={() => void lien.quitter()}>
        <Px t="Quitter la salle" couleur="creme" relief="cerne" />
      </button>
    </section>
  );
}

/** La fin d'un match : gagné, perdu ou égalité, l'argent, la raison ; puis le hall. */
function Fin({ m, onRetour }: { m: MatchDeLaMain; onRetour: () => void }) {
  const issue = issueDuMatch(m);
  return (
    <section class="dl-ecran ds-hall ms-fin" aria-label="La fin du match" data-testid="main-salles-fin">
      <TeteDesSalles titre={nomDeLaSalle(m.mise)} retour={onRetour} dit="Retour au hall" />
      <div class="jeu-panneau jeu-n9 dl-p">
        <div class="dl-p-tete">
          <Px t={issue.titre} couleur="texte" />
        </div>
        {issue.raison && <p>{issue.raison}</p>}
        {issue.argent && <p>{issue.argent}</p>}
        {m.cagnotte ? <p>{`${stateresEnMots(m.cagnotte)} vont à la cagnotte de la saison.`}</p> : null}
        {m.jeton && (
          <p data-testid="main-salles-jeton">
            {m.jeton.verse
              ? `Un jeton du casino : ${stateresEnMots(m.jeton.stateres)} dans ton solde.`
              : `Un jeton du casino : ${stateresEnMots(m.jeton.stateres)}, versés dès que ta partie du jour avec le clan est comptée.`}
          </p>
        )}
        <p>{`${m.manches.length} ${m.manches.length > 1 ? "manches jouées" : "manche jouée"}.`}</p>
      </div>
      <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" data-testid="main-salles-retour-hall" onClick={onRetour}>
        <Px t="Les salles" couleur="creme" relief="cerne" />
      </button>
    </section>
  );
}

/**
 * « Les salles » de La main de Gaulois (phase 4, 28 novembre 2026) : sept salles, sans mise ou de 25 à 1 000 statères, où
 * deux membres jouent en direct. Le serveur fait foi (`src/lib/village/contrat-main-salles.ts`) ; l'écran le relit chaque
 * seconde (`serveur.ts`) et montre l'écran qui va : le hall, l'attente, le match, la fin. Un match en cours s'ouvre tout
 * seul, même après un rechargement. L'habillage est celui des salles du duel (`../duel-salles/`).
 */
export default function LesSallesDeLaMain({ retour, main, tenue }: ProprietesDesSallesDeLaMain) {
  const lien = useLienDesSallesDeLaMain();
  const [numero, setNumero] = useState<0 | 1 | 2 | 3>(0);
  const [vus, setVus] = useState<ReadonlySet<number>>(() => new Set());
  const paquets = paquetsPourLesSalles(main);
  const e = lien.etat;
  // Les cinématiques des matchs (30 novembre 2026), jamais sur le temps de poser.
  useCinematiqueDesSalles(e, tenue, lien.ecart);

  // Fermer l'écran pendant une attente quitte la salle (sans rien perdre, et sans toucher un match qui viendrait de commencer).
  const enAttente = useRef(false);
  enAttente.current = !!e?.attente && !e.match;
  useEffect(
    () => () => {
      if (enAttente.current) void sallesDeLaMain.quitter().catch(() => undefined);
    },
    [],
  );

  if (!e) {
    return (
      <div class="duel-jeu ms-salles">
        <section class="dl-ecran ds-hall" aria-label="Les salles de la main">
          <TeteDesSalles titre="Les salles" retour={retour} dit="Retour à la main de Gaulois" />
          <p class="dl-attente">{lien.panne ? "Le serveur ne répond pas pour l'instant : les salles reviennent dès qu'il répond." : "Ouverture des salles…"}</p>
          <Refus message={lien.erreur} />
        </section>
      </div>
    );
  }
  const ecran = ecranDesSallesDeLaMain(e, vus);
  const voir = (id: number): void => {
    setVus((v) => new Set([...v, id]));
    lien.effacerErreur();
  };
  return (
    <div class="duel-jeu ms-salles" data-testid="main-salles">
      {ecran.kind === "hall" && <Hall e={e} paquets={paquets} numero={numero} setNumero={setNumero} lien={lien} retour={retour} />}
      {ecran.kind === "attente" && <Attente e={e} lien={lien} />}
      {ecran.kind === "match" && <MatchEnDirect key={ecran.match.match} match={ecran.match} lien={lien} retour={retour} />}
      {ecran.kind === "fin" && <Fin m={ecran.match} onRetour={() => voir(ecran.match.match)} />}
    </div>
  );
}
