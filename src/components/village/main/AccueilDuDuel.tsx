/**
 * L'accueil de « La main de Gaulois » (le nouveau duel), refait le 28 novembre 2026 à la demande du pilote (« améliore le
 * design de MAIN, c'est moche ») : tout sur un écran, sur le parchemin de la carte du front, avec les pièces de la maquette v21
 * et du kit de Mon Gaulois. À gauche, ton camp : ta carte de membre, ton paquet, ton familier, ton bilan. À droite, les modes
 * en tuiles : la machine (sa carte de membre), le boss du jour (sa carte de Gaulois unique), les salles en direct, les
 * énigmes. Une partie en cours prend la place des tuiles, à reprendre ou abandonner.
 */
import type { ComponentChildren } from "preact";
import { Px } from "../../jeu/Pixels";
import { errorMessage } from "../../../lib/compte/errors";
import { familierDe } from "../../../lib/village/familiers";
import { NIVEAUX_DE_LA_MAIN, type EtatDeLaMain, type NiveauDeLaMain, type NumeroDePaquet } from "../../../lib/village/contrat-main";
import { sansPoint, texteDuCompagnon } from "../../../lib/village/ecran-main";
import { familierDuDuel } from "../../../../supabase/functions/code-discord/duel/main/index";
import { iconeDesSalles } from "../duel-salles/dessins-salles";
import { ImageDesSalles } from "../duel-salles/pieces";
import { CarteDuCompagnon, MaCarteDuDuel, TENUE_DE_LA_MACHINE } from "./CartesDeLaMain";
import type { JoueurDeLaMain } from "./LaPartie";

/** Les machines à l'écran, et ce qui les distingue. */
export const NOMS_DES_NIVEAUX: Readonly<Record<NiveauDeLaMain, string>> = { hasard: "FACILE", glouton: "MOYENNE", econome: "DIFFICILE" };
const DITS_DES_NIVEAUX: Readonly<Record<NiveauDeLaMain, string>> = { hasard: "Elle pose au hasard.", glouton: "Elle pose toujours son plus gros score.", econome: "Elle garde ses meilleures cartes." };

/** Une tuile de l'accueil : un panneau du kit, son ruban, une image (une vraie carte du jeu) et ce qui se fait. */
export function Tuile({ titre, ton = "", image, label, testid, children }: { titre: string; ton?: "" | "jeu-ruban-bleu"; image: ComponentChildren; label: string; testid: string; children: ComponentChildren }) {
  return (
    <section class="jeu-panneau jeu-n9 mg-tuile" aria-label={label} data-testid={testid}>
      <span class={`jeu-ruban jeu-n9 ${ton} mg-tuile-titre`}>
        <Px t={titre} couleur="creme" />
      </span>
      <div class="mg-tuile-image">{image}</div>
      <div class="mg-tuile-corps">{children}</div>
    </section>
  );
}

export interface ProprietesDeLAccueil {
  etat: EtatDeLaMain;
  joueur: JoueurDeLaMain;
  banniereDeLaMachine: string;
  niveau: NiveauDeLaMain;
  numero: 0 | NumeroDePaquet;
  envoi: boolean;
  message: string | null;
  onNiveau: (n: NiveauDeLaMain) => void;
  onNumero: (n: 0 | NumeroDePaquet) => void;
  jouer: () => void;
  reprendre: () => void;
  abandonner: () => void;
  versLesSalles: () => void;
  /** Les tuiles du boss du jour et des énigmes (`BossEtEnigmes.tsx`). */
  boss: ComponentChildren;
  enigmes: ComponentChildren;
  /** Les matchs en cours, à regarder (dans la tuile des salles). */
  direct?: ComponentChildren;
}

export default function AccueilDuDuel(p: ProprietesDeLAccueil) {
  const { etat } = p;
  const b = etat.bilan;
  const parties = b.victoires + b.defaites + b.egalites + b.abandons;
  const choisi = p.numero ? etat.paquets.find((x) => x.numero === p.numero) : null;
  const numero = p.numero && !choisi ? 0 : p.numero;
  const refus = choisi?.refus ? sansPoint(errorMessage(choisi.refus)) : null;
  const idDuFamilier = numero ? (choisi?.familier ?? null) : etat.depart.familier;
  const familier = idDuFamilier ? familierDe(idDuFamilier) : null;
  const cote = idDuFamilier ? familierDuDuel(idDuFamilier) : null;
  const texte = cote ? texteDuCompagnon(cote[0], cote[1]) : null;
  const enCours = etat.partie;
  const carteDeLaMachine = <MaCarteDuDuel tenue={TENUE_DE_LA_MACHINE} banniere={p.banniereDeLaMachine} finition={null} nom="MACHINE" classe="mg-macarte-carte mg-tuile-macarte" />;

  return (
    <div class="mg-camp" data-testid="main-accueil">
      {/* Ton camp : ta carte, ton paquet, ton familier. */}
      <aside class="jeu-panneau jeu-n9 mg-camp-moi" aria-label="Ton camp">
        <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-tuile-titre">
          <Px t="TON CAMP" couleur="creme" />
        </span>
        <div class="mg-camp-carte">
          <MaCarteDuDuel tenue={p.joueur.tenue} banniere={p.joueur.banniere} finition={p.joueur.finition} nom="TOI" classe="mg-macarte-carte mg-camp-macarte" />
        </div>
        <div class="mg-camp-reste">
          <div class="mg-choix" role="group" aria-label="Ton paquet">
            <Px t="TON PAQUET" couleur="doux" />
            <div class="mg-paquets">
              <button type="button" class={`jeu-btn jeu-n9 ${numero === 0 ? "" : "jeu-btn-bleu"}`} aria-pressed={numero === 0 ? "true" : "false"} title="Le paquet de départ" onClick={() => p.onNumero(0)} data-testid="main-paquet-0">
                <Px t="LA TROUPE" couleur={numero === 0 ? "encre" : "creme"} />
              </button>
              {etat.paquets.map((x) => (
                <button
                  key={x.numero}
                  type="button"
                  class={`jeu-btn jeu-n9 mg-paquet-n ${numero === x.numero ? "" : "jeu-btn-bleu"}`}
                  aria-pressed={numero === x.numero ? "true" : "false"}
                  aria-label={`Paquet ${x.numero}${x.defense ? ", paquet de défense" : ""}`}
                  title={`Paquet ${x.numero} : ${x.cartes.length} cartes`}
                  onClick={() => p.onNumero(x.numero)}
                  data-testid={`main-paquet-${x.numero}`}
                >
                  <Px t={String(x.numero)} couleur={numero === x.numero ? "encre" : "creme"} muet />
                </button>
              ))}
            </div>
          </div>
          {familier && texte ? (
            <div class="mg-camp-familier" role="group" aria-label={`Ton familier : ${familier.nom}. ${texte}`}>
              <div class="mg-carte mg-cc mg-camp-familier-carte">
                <CarteDuCompagnon familier={familier} texte={texte} />
              </div>
              <span class="mg-camp-familier-texte">
                <b>{familier.nom}</b>
                {texte}
              </span>
            </div>
          ) : (
            <p class="mg-note">Sans familier</p>
          )}
          {refus && (
            <span class="mg-px mg-dit" role="status">
              <Px t={refus.toUpperCase()} couleur="or" plie />
            </span>
          )}
          {parties > 0 && (
            <span class="mg-px">
              <Px
                t={[`${b.victoires} ${b.victoires > 1 ? "GAGNÉES" : "GAGNÉE"}`, `${b.defaites} ${b.defaites > 1 ? "PERDUES" : "PERDUE"}`, b.egalites ? `${b.egalites} ${b.egalites > 1 ? "ÉGALITÉS" : "ÉGALITÉ"}` : null].filter(Boolean).join(", ")}
                couleur="doux"
                plie
              />
            </span>
          )}
        </div>
      </aside>

      {enCours ? (
        <div class="mg-modes mg-modes-seul">
          <Tuile titre="UNE PARTIE T'ATTEND" image={carteDeLaMachine} label="Ta partie en cours" testid="main-en-cours">
            <Px t={`MANCHE ${enCours.manche}, MACHINE ${NOMS_DES_NIVEAUX[enCours.niveau]}`} couleur="texte" plie />
            <p class="mg-note mg-avis">Laissée 24 heures sans jouer, elle est perdue.</p>
            {p.message && (
              <span class="mg-px mg-dit" role="status">
                <Px t={p.message.toUpperCase()} couleur="or" plie />
              </span>
            )}
            <div class="mg-fin-boutons">
              <button type="button" class="jeu-btn jeu-n9" onClick={p.reprendre} data-testid="main-reprendre">
                <Px t="REPRENDRE" couleur="encre" />
              </button>
              <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" aria-disabled={p.envoi ? "true" : "false"} onClick={p.abandonner} data-testid="main-abandonner">
                <Px t="ABANDONNER" couleur="creme" />
              </button>
            </div>
          </Tuile>
        </div>
      ) : (
        <div class="mg-modes">
          <Tuile titre="CONTRE LA MACHINE" ton="jeu-ruban-bleu" image={carteDeLaMachine} label="Contre la machine" testid="main-machine">
            <div class="mg-niveaux" role="group" aria-label="La machine">
              {NIVEAUX_DE_LA_MAIN.map((n) => (
                <button key={n} type="button" class={`jeu-btn jeu-n9 ${p.niveau === n ? "" : "jeu-btn-bleu"}`} aria-pressed={p.niveau === n ? "true" : "false"} title={DITS_DES_NIVEAUX[n]} onClick={() => p.onNiveau(n)} data-testid={`main-niveau-${n}`}>
                  <Px t={NOMS_DES_NIVEAUX[n]} couleur={p.niveau === n ? "encre" : "creme"} />
                </button>
              ))}
            </div>
            <p class="mg-note mg-avis">{DITS_DES_NIVEAUX[p.niveau]}</p>
            {p.message && (
              <span class="mg-px mg-dit" role="status">
                <Px t={p.message.toUpperCase()} couleur="or" plie />
              </span>
            )}
            <button type="button" class="jeu-btn jeu-n9 mg-jouer" aria-disabled={p.envoi || refus ? "true" : "false"} title={refus ?? undefined} onClick={p.jouer} data-testid="main-jouer">
              <Px t="JOUER" couleur="encre" />
            </button>
          </Tuile>
          {p.boss}
          <Tuile titre="CONTRE UN MEMBRE" ton="jeu-ruban-bleu" image={<ImageDesSalles cle="icone" planche={iconeDesSalles} classe="mg-tuile-embleme" />} label="Contre un membre" testid="main-entree-salles">
            <Px t="EN DIRECT, AVEC OU SANS MISE" couleur="texte" plie />
            {!etat.ouvert && <p class="mg-note mg-avis">Fermé : la machine joue en face, rien n'est misé.</p>}
            <button type="button" class="jeu-btn jeu-n9" onClick={p.versLesSalles} data-testid="main-vers-salles">
              <Px t="LES SALLES" couleur="encre" />
            </button>
            {p.direct}
          </Tuile>
          {p.enigmes}
        </div>
      )}
    </div>
  );
}
