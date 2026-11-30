/**
 * Le boss du jour et les énigmes de « La main de Gaulois » (phase 5 du chantier, 28 novembre 2026) : deux tuiles de
 * l'accueil (`AccueilDuDuel.tsx`, refait le même jour), à côté de la machine et des salles.
 * - Le boss du jour : un des onze Gaulois uniques, le même pour tous aujourd'hui, avec son paquet à thème, son familier et
 *   son territoire en plus (`mainDeGauloisBoss`, `contrat-main-boss.ts`) ; « Affronter » commence la partie, qui se joue sur
 *   le plateau comme contre la machine (`onPartie`, avec le boss que le serveur a joué : le film et la planche le
 *   montrent). Ce qu'une victoire peut encore rapporter est dit avant de jouer.
 * - Les énigmes : trente situations de vrais duels (`main-enigmes.ts`), de la facile à la rusée. Une énigme s'ouvre par-dessus
 *   l'écran : la pose de la machine face visible, ta main ; trouve la pose qui gagne le duel tout de suite. Le moteur juge,
 *   dans le navigateur, sans serveur ni gain ; les énigmes réussies se gardent dans ce navigateur.
 */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, mainDeGauloisBoss } from "../../../lib/compte/api";
import { errorMessage } from "../../../lib/compte/errors";
import type { NumeroDePaquet, PartieDeLaMain } from "../../../lib/village/contrat-main";
import { ceQuIlResteAGagner, type GainsDeLaMain } from "../../../lib/village/contrat-main-boss";
import type { BossDuDuel } from "../../../lib/village/cinematique-du-duel";
import { CAUSES, FRONTS_EN_MOTS, nomDeLaFamille, sansPoint } from "../../../lib/village/ecran-main";
import {
  ENIGMES, NIVEAUX_DES_ENIGMES, indiceDe, jouerLEnigme, lireLesEnigmesReussies, nomDeLaCombinaison, noterLEnigmeReussie,
  refusDeLaPoseDEnigme, scoreDeLEnigme, scoreDeLaMachine, type CampDEnigme, type EnigmeDeLaMain,
} from "../../../lib/village/main-enigmes";
import { FAMILLES, REGLES } from "../../../../supabase/functions/code-discord/duel/main/index";
import type { Rapport } from "../../../../supabase/functions/code-discord/duel/main/index";
import { familierDe } from "../../../../supabase/functions/code-discord/familiers/index";
import { CarteDeCosmetique } from "../CarteDeCosmetique";
import { carteDuModele } from "../cartes-des-choses";
import { iconeDeMot } from "../duel/dessins-des-cartes";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { modeleParId } from "../../../lib/village/modeles";
import { Tuile } from "./AccueilDuDuel";
import { CarteDuDuel } from "./CartesDeLaMain";

/** Ce qui compte de la situation d'un camp, en mots : seulement ce qui n'est pas nul. */
function situation(c: CampDEnigme, a: CampDEnigme): string[] {
  const l: string[] = [];
  if (c.issue > 0) l.push("A gagné la manche d'avant");
  if (c.issue < 0) l.push("A perdu la manche d'avant");
  if (c.vie <= REGLES.dosAuMur && c.vie < a.vie) l.push("Dos au mur : le score compte fois 1,5");
  if (c.elan) l.push(`Force d'avance : ${c.elan}`);
  if (c.coupBonus) l.push(`Fusée : ${c.coupBonus} de force`);
  if (c.moins) l.push(`Embargo : ${c.moins} de force en moins`);
  if (c.saign) l.push("Encerclé : perd 1 à la fin de la manche");
  if (c.comp === 1) l.push(`Familier de la forêt : ${c.compN} de force à un assaut groupé`);
  if (c.comp === 3) l.push(`Familier des légendes : fois ${(c.compN / 100).toFixed(2).replace(".", ",").replace(/0$/, "")} quand on est derrière`);
  return l;
}

/** Les mouvements de territoire d'un camp, en mots (« Le coup 36, Retombées 1 »). */
const mouvements = (r: Rapport, camp: number): string =>
  r.mouvements.filter((m) => m.camp === camp).map((m) => `${CAUSES[m.cause] ?? m.cause}${m.n > 0 ? ` plus ${m.n}` : m.n < 0 ? ` moins ${-m.n}` : ""}`).join(", ");

function Enigme({ e, rang, fermer, reussie }: { e: EnigmeDeLaMain; rang: number; fermer: () => void; reussie: (id: string) => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const [choix, setChoix] = useState<number[]>([]);
  const [essais, setEssais] = useState(0);
  const [indice, setIndice] = useState(false);
  const [resultat, setResultat] = useState<{ gagne: boolean; rapport: Rapport } | null>(null);
  useEffect(() => {
    const d = boite.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  const refus = choix.length ? refusDeLaPoseDEnigme(e, choix) : "Choisis au moins une carte de ta main.";
  const score = useMemo(() => (choix.length && !refus ? scoreDeLEnigme(e, choix) : null), [e, choix, refus]);
  const machine = useMemo(() => scoreDeLaMachine(e), [e]);
  const basculer = (i: number): void => {
    setResultat(null);
    setChoix((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i].sort((a, b) => a - b)));
  };
  const poser = (): void => {
    if (refus) return;
    const r = jouerLEnigme(e, choix);
    setResultat(r);
    setEssais((n) => n + 1);
    if (r.gagne) reussie(e.id);
  };
  const montrer = (): void => {
    setChoix([...e.solution]);
    setResultat(null);
  };
  const usure = e.manche >= REGLES.usureDebut;
  // Deux cartes par rangée sur un téléphone, plus grandes au bureau.
  const largeur = typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches ? 128 : 150;
  const titre = `ÉNIGME ${NIVEAUX_DES_ENIGMES[e.niveau - 1]!.toUpperCase()} ${rang}`;
  return (
    <dialog ref={boite} class="mgb-enigme duel-jeu mg-jeu" aria-label={titre.toLowerCase()} onClose={fermer} onCancel={fermer} data-testid="main-enigme">
      <div class="jeu-panneau jeu-n9 mgb-enigme-panneau">
        <div class="mgb-haut">
          <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-fin-titre">
            <Px t={titre} couleur="creme" />
          </span>
          <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={() => boite.current?.close()} data-testid="main-enigme-fermer">
            <Px t="FERMER" couleur="creme" />
          </button>
        </div>
        <p class="mgb-but">
          Manche {e.manche}
          {usure ? ", l'usure frappe" : ""}. Trouve la pose qui fait tomber la machine cette manche, sans tomber toi-même.
          {e.front > 0 && FRONTS_EN_MOTS[e.front] ? ` Front : ${FRONTS_EN_MOTS[e.front]!.nom.toLowerCase()}, ${FRONTS_EN_MOTS[e.front]!.texte.toLowerCase()}` : ""}
        </p>
        <section class="mgb-camp" aria-label="La machine">
          <h3 class="mgb-tete">
            La machine : {e.machine.vie} de territoire. Elle pose {e.machine.cartes.length} carte{e.machine.cartes.length > 1 ? "s" : ""}, {machine[0]} de score
            {machine[1] ? ` (${nomDeLaCombinaison(machine[1]).toLowerCase()})` : ""}.
          </h3>
          {situation(e.machine, e.toi).length > 0 && <p class="mgb-situation">{situation(e.machine, e.toi).join(". ")}.</p>}
          <div class="mgb-cartes">
            {e.machine.cartes.map((id, i) => (
              <div key={i} class="mgb-carte">
                <CarteDuDuel id={id} largeur={largeur} />
              </div>
            ))}
          </div>
        </section>
        <section class="mgb-camp" aria-label="Toi">
          <h3 class="mgb-tete">
            Toi : {e.toi.vie} de territoire, {e.toi.limite} places au plus.
          </h3>
          {situation(e.toi, e.machine).length > 0 && <p class="mgb-situation">{situation(e.toi, e.machine).join(". ")}.</p>}
          <div class="mgb-cartes">
            {e.toi.cartes.map((id, i) => (
              <div key={i} class={`mgb-carte ${choix.includes(i) ? "mgb-choisie" : ""}`}>
                <CarteDuDuel id={id} largeur={largeur} bouton={{ onClick: () => basculer(i), "aria-pressed": choix.includes(i) ? "true" : "false" }} />
              </div>
            ))}
          </div>
        </section>
        <p class="mgb-pose" role="status">
          {score ? `Ta pose : ${score[0]} de score${score[1] ? `, ${nomDeLaCombinaison(score[1]).toLowerCase()}` : ""}.` : refus}
        </p>
        {resultat && (
          <p class={`mgb-resultat ${resultat.gagne ? "mgb-gagne" : ""}`} role="alert">
            {resultat.gagne
              ? `Gagné : la machine tombe (${mouvements(resultat.rapport, 1)}).`
              : resultat.rapport.vieApres[0] <= 0
                ? `Perdu : tu tombes aussi (${mouvements(resultat.rapport, 0)}).`
                : `Pas encore : il reste ${resultat.rapport.vieApres[1]} de territoire à la machine${mouvements(resultat.rapport, 1) ? ` (${mouvements(resultat.rapport, 1)})` : ""}.`}
          </p>
        )}
        {indice && <p class="mg-note mg-avis">{indiceDe(e)}</p>}
        <div class="mg-fin-boutons">
          <button type="button" class="jeu-btn jeu-n9" aria-disabled={refus ? "true" : "false"} title={refus ?? undefined} onClick={poser} data-testid="main-enigme-poser">
            <Px t="POSER" couleur="encre" />
          </button>
          {!indice && (
            <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={() => setIndice(true)}>
              <Px t="INDICE" couleur="creme" />
            </button>
          )}
          {essais > 0 && !resultat?.gagne && (
            <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={montrer} data-testid="main-enigme-solution">
              <Px t="LA SOLUTION" couleur="creme" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

const NOMS_DES_MACHINES = { hasard: "facile", glouton: "moyenne", econome: "difficile" } as const;

/**
 * Le boss du jour, en tuile de l'accueil (refaite le 28 novembre 2026 avec l'accueil, « c'est moche ») : sa carte de Gaulois
 * unique (le modèle unique des cartes), son nom, son paquet, son familier et son territoire, puis « Affronter ».
 */
export function TuileDuBoss({ numero, ouvert, enCours, onPartie }: { numero: 0 | NumeroDePaquet; ouvert: boolean; enCours: boolean; onPartie: (p: PartieDeLaMain, boss: BossDuDuel) => void }) {
  const [gains, setGains] = useState<GainsDeLaMain | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    mainDeGauloisBoss.gains().then(setGains, () => setGains(null));
  }, []);

  const affronter = async (): Promise<void> => {
    if (envoi || enCours) return;
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await mainDeGauloisBoss.commencer(numero);
      const connu = gains?.boss?.boss === r.boss ? gains.boss : null;
      onPartie(r.partie, { id: r.boss, titre: connu?.titre ?? "Le boss du jour", familier: connu?.familier ?? null });
    } catch (e) {
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
    } finally {
      setEnvoi(false);
    }
  };

  const boss = gains?.boss ?? null;
  const modele = useMemo(() => modeleParId(boss?.boss), [boss?.boss]);
  if (!boss) return null;
  // Fermé, rien n'est compté : la partie est un essai (le serveur le dit aussi par `compte`).
  const reste = !ouvert ? "Essai : rien ne se gagne." : gains ? ceQuIlResteAGagner(gains, { boss: true }) : null;
  const familier = familierDe(boss.familier);
  const theme = FAMILLES.findIndex((f) => f.id === boss.theme);
  const raison = enCours ? "Finis d'abord ta partie" : null;
  return (
    <Tuile titre="LE BOSS DU JOUR" image={modele ? <CarteDeCosmetique {...carteDuModele(modele)} largeur={104} /> : null} label="Le boss du jour" testid="main-boss">
      <Px t={boss.titre.toUpperCase()} couleur="or" plie />
      <ul class="mgb-faits">
        <li>
          {nomDeLaFamille(theme)}, {boss.paquet.length} cartes
        </li>
        {familier && <li>Familier : {familier.nom}</li>}
        <li>
          Territoire {REGLES.territoire + boss.territoire}, machine {NOMS_DES_MACHINES[boss.niveau]}
        </li>
      </ul>
      {reste && <p class="mg-note mg-avis">{reste}</p>}
      {(message || raison) && (
        <span class="mg-px mg-dit" role="status">
          <Px t={(message ?? raison ?? "").toUpperCase()} couleur="or" plie />
        </span>
      )}
      <button type="button" class="jeu-btn jeu-n9" aria-disabled={envoi || enCours ? "true" : "false"} title={raison ?? undefined} onClick={() => void affronter()} data-testid="main-boss-affronter">
        <Px t="AFFRONTER" couleur="encre" />
      </button>
    </Tuile>
  );
}

/**
 * Les énigmes, en tuile de l'accueil : où tu en es à chaque niveau (une barre du kit), et « Les énigmes », qui ouvre leur
 * liste par-dessus l'écran ; une énigme s'ouvre ensuite par-dessus la liste.
 */
export function TuileDesEnigmes() {
  const [liste, setListe] = useState(false);
  const [ouverte, setOuverte] = useState<EnigmeDeLaMain | null>(null);
  const [reussies, setReussies] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setReussies(lireLesEnigmesReussies()), []);
  const niveaux = ([1, 2, 3] as const).map((niveau) => {
    const l = ENIGMES.filter((e) => e.niveau === niveau);
    return { niveau, l, faites: l.filter((e) => reussies.has(e.id)).length, nom: NIVEAUX_DES_ENIGMES[niveau - 1]! };
  });
  const image = <i class="mg-tuile-icone" style={{ backgroundImage: urlDeLaPlanche("duel-mot|unique|true", () => iconeDeMot("unique", true)) }} aria-hidden="true" />;
  return (
    <>
      <Tuile titre="LES ÉNIGMES" ton="jeu-ruban-bleu" image={image} label="Les énigmes" testid="main-enigmes">
        <p class="mg-note mg-avis">Trouve la pose qui gagne tout de suite.</p>
        <div class="mgb-progres">
          {niveaux.map((n) => (
            <div key={n.niveau} class="mgb-niveau">
              <Px t={`${n.nom.toUpperCase()}S`} couleur="doux" />
              <span class="jeu-tube jeu-n9 mgb-tube" role="meter" aria-label={`Énigmes ${n.nom}s réussies`} aria-valuemin={0} aria-valuemax={n.l.length} aria-valuenow={n.faites}>
                <span class="mgb-tube-plein" style={{ width: `${(100 * n.faites) / Math.max(1, n.l.length)}%` }} />
              </span>
              <Px t={`${n.faites} SUR ${n.l.length}`} couleur="texte" muet />
            </div>
          ))}
        </div>
        <button type="button" class="jeu-btn jeu-n9" onClick={() => setListe(true)} data-testid="main-enigmes-ouvrir">
          <Px t="LES ÉNIGMES" couleur="encre" />
        </button>
      </Tuile>
      {liste && <ListeDesEnigmes niveaux={niveaux} reussies={reussies} ouvrir={setOuverte} fermer={() => setListe(false)} />}
      {ouverte && <Enigme e={ouverte} rang={ENIGMES.filter((x) => x.niveau === ouverte.niveau).indexOf(ouverte) + 1} fermer={() => setOuverte(null)} reussie={(id) => setReussies(noterLEnigmeReussie(id))} />}
    </>
  );
}

/** La liste des trente énigmes, par niveau, par-dessus l'écran. Échap ou « Fermer » la referme. */
function ListeDesEnigmes({ niveaux, reussies, ouvrir, fermer }: { niveaux: readonly { niveau: 1 | 2 | 3; l: readonly EnigmeDeLaMain[]; faites: number; nom: string }[]; reussies: ReadonlySet<string>; ouvrir: (e: EnigmeDeLaMain) => void; fermer: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = boite.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  return (
    <dialog ref={boite} class="mgb-enigme mgb-liste duel-jeu mg-jeu" aria-label="Les énigmes" onClose={fermer} onCancel={fermer} data-testid="main-enigmes-liste">
      <div class="jeu-panneau jeu-n9 mgb-enigme-panneau">
        <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-fin-titre">
          <Px t="LES ÉNIGMES" couleur="creme" />
        </span>
        <p class="mg-note mg-avis">Trouve la pose qui gagne le duel tout de suite. Pour t'entraîner : rien ne se gagne.</p>
        {niveaux.map(({ niveau, l, faites, nom }) => (
          <div key={niveau} class="mg-choix" role="group" aria-label={`Énigmes ${nom}s`}>
            <Px t={`${nom.toUpperCase()}S, ${faites} SUR ${l.length}`} couleur="doux" />
            <div class="mgb-numeros">
              {l.map((e, i) => (
                <button key={e.id} type="button" class={`jeu-btn jeu-n9 ${reussies.has(e.id) ? "" : "jeu-btn-bleu"}`} aria-label={`Énigme ${nom} ${i + 1}${reussies.has(e.id) ? ", réussie" : ""}`} onClick={() => ouvrir(e)} data-testid={`main-enigme-${e.id}`}>
                  <Px t={String(i + 1)} couleur={reussies.has(e.id) ? "encre" : "creme"} />
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={fermer} data-testid="main-enigmes-fermer">
          <Px t="FERMER" couleur="creme" />
        </button>
      </div>
    </dialog>
  );
}

