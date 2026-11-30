import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import {
  CARTE_DE_LA_MAIN, COMBINAISONS, NOMS_DES_SORTES, cartesDuPaquet, effetEnBref, enFois, refusDeLaDefausse, refusDeLaPose, scoreDe,
} from "../../../../supabase/functions/code-discord/duel/main/index";
import { FRONTS_EN_MOTS, NOMS_DES_EMPLACEMENTS } from "../../../lib/village/ecran-main";
import { campDeSalleDuMoteur } from "../../../lib/village/contrat-main-salles";
import type { MatchDeLaMain } from "../../../lib/village/contrat-main-salles";
import { cartesDeMonCote, nomDeLaCarte, nomDeLaSalle, rapportDeMonCote } from "../../../lib/village/ecran-main-salles";
import { tempsDeLaManche } from "../../../lib/village/ecran-salles";
import { Etiquette, Px } from "../../jeu/Pixels";
import { SON } from "../duel/sons-du-duel";
import { Refus } from "../duel-salles/Hall";
import { TeteDesSalles } from "../duel-salles/pieces";
import type { LienDesSallesDeLaMain } from "./serveur";

const RARETES_EN_MOTS = ["De base", "Commune", "Peu commune", "Épique", "Mystique", "Légendaire", "De saison", "Divine"] as const;
/** Le nom des combinaisons, dans l'ordre de `COMBINAISONS`. */
const NOMS_DES_COMBINAISONS: Readonly<Record<(typeof COMBINAISONS)[number], string>> = {
  rien: "Sans combinaison", assaut2: "Assaut groupé", assaut3: "Assaut groupé de trois", alliance: "Alliance", armee: "Armée complète", bombeH: "Bombe H",
};
const nomDeLaCombinaison = (n: number): string => NOMS_DES_COMBINAISONS[COMBINAISONS[n] ?? "rien"];

/** Une carte de ta main : son nom, son emplacement et son effet en bref (version 2), sa rareté en mots ; un clic la choisit. */
function CarteDeTaMain({ id, choisie, gele, onClick }: { id: string; choisie: boolean; gele: boolean; onClick: () => void }) {
  const c = CARTE_DE_LA_MAIN.get(id);
  return (
    <button
      type="button"
      class="jeu-panneau jeu-n9 ms-carte"
      data-r={c?.rar ?? 0}
      aria-pressed={choisie}
      disabled={gele}
      onClick={() => {
        SON.clic();
        onClick();
      }}
    >
      <span class="ms-carte-nom">{nomDeLaCarte(id)}</span>
      <span class="ms-carte-role">{c ? `${NOMS_DES_EMPLACEMENTS[c.slot]}, ${effetEnBref(c).toLowerCase()}` : ""}</span>
      <span class="ms-carte-rarete">{c ? RARETES_EN_MOTS[c.rar] : ""}</span>
    </button>
  );
}

/** Une bande de territoire : le nombre en mots, la bande pour l'œil. */
function Territoire({ qui, vie, max }: { qui: string; vie: number; max: number }) {
  return (
    <div class="ms-territoire">
      <span class="ms-territoire-mot">
        <b>{qui}</b> {`${Math.max(0, vie)} de territoire sur ${max}`}
      </span>
      <span class="jeu-tube jeu-n9 ms-territoire-tube" aria-hidden="true">
        <span class="jeu-plein jeu-n9 jeu-plein-bleu" style={{ "--part": Math.max(0, Math.min(1, vie / Math.max(1, max))) } as JSX.CSSProperties} />
      </span>
    </div>
  );
}

/**
 * Un match en direct de « La main de Gaulois » : les deux territoires, le temps de la manche, ta main (un clic choisit une
 * carte), ce que l'autre a jeté et posé (seulement combien), le score que fera ta pose (calculé par le moteur, comme le
 * serveur le calculera avant ses tirages), puis Jeter et Poser. La manche jouée se lit dessous, de ton côté.
 */
export function MatchEnDirect({ match: m, lien, retour }: { match: MatchDeLaMain; lien: LienDesSallesDeLaMain; retour: () => void }) {
  const [choix, setChoix] = useState<ReadonlySet<number>>(() => new Set());
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [quitter, setQuitter] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  // Une nouvelle manche, ou une main changée par la défausse : le choix repart de rien.
  const cleDeLaMain = `${m.manche}|${m.moi.main.join(",")}`;
  useEffect(() => setChoix(new Set()), [cleDeLaMain]);

  const moi = useMemo(() => campDeSalleDuMoteur(m.moi), [m]);
  const lui = useMemo(() => campDeSalleDuMoteur(m.autre), [m]);
  const paquet = useMemo(() => cartesDuPaquet(m.moi.paquet), [m.moi.paquet]);
  const masque = m.moi.main.reduce((x, p, i) => (choix.has(p) ? x | (1 << i) : x), 0);
  const choisies = m.moi.main.filter((p) => choix.has(p));
  const pose = m.moi.pose;
  const temps = tempsDeLaManche(m, maintenant, lien.ecart);
  const [score, combinaison] = choisies.length ? scoreDe(choisies.map((p) => paquet[p]!), moi, lui) : [0, 0];
  const refusDePose = pose ? null : choisies.length ? refusDeLaPose(moi, masque) : "Choisis de une à cinq cartes de ta main.";
  const refusDeJet = pose ? "Tes cartes sont posées." : choisies.length ? refusDeLaDefausse(moi, masque) : m.moi.defausses > 0 ? "Choisis de une à trois cartes à jeter." : "Plus de défausse cette manche.";
  const nomDeLAutre = m.adversaire?.nom ?? "La machine";
  const derniere = m.manches.at(-1);
  const rapport = derniere ? rapportDeMonCote(derniere.rapport, m.cote) : null;
  const revelees = derniere ? cartesDeMonCote(m, derniere.cartes) : null;

  const basculer = (p: number): void => setChoix((s) => {
    const n = new Set(s);
    if (n.has(p)) n.delete(p);
    else n.add(p);
    return n;
  });

  return (
    <section class="dl-ecran ms-match" aria-label="Le match en direct" data-testid="main-salles-match">
      <TeteDesSalles
        titre={nomDeLaSalle(m.mise)}
        retour={retour}
        dit="Retour à la main de Gaulois (le match continue)"
        droite={m.essai ? <Etiquette t="Essai" ton="bleu" /> : undefined}
      />
      <div class="ms-front">
        <Territoire qui="Toi" vie={m.moi.vie} max={m.moi.vie_max} />
        <Territoire qui={nomDeLAutre} vie={m.autre.vie} max={m.autre.vie_max} />
      </div>
      <p class="ms-temps" role="status" data-testid="main-salles-temps">
        <Px t={`Manche ${m.manche}`} couleur="texte" />
        {FRONTS_EN_MOTS[m.moi.front] && <span>{`Front : ${FRONTS_EN_MOTS[m.moi.front]!.nom.toLowerCase()}, ${FRONTS_EN_MOTS[m.moi.front]!.texte.toLowerCase()}`}</span>}
        <span>
          {temps.phase === "revelation" ? "La manche s'ouvre…" : temps.phase === "echu" ? "Temps écoulé." : `${temps.secondes} secondes pour poser.`}
        </span>
      </p>
      <p class="ms-autre" data-testid="main-salles-autre">
        <b>{nomDeLAutre}</b>
        {m.autre.jetees > 0 && <span>{` a jeté ${m.autre.jetees} ${m.autre.jetees > 1 ? "cartes" : "carte"}`}</span>}
        <span>{m.autre.posees > 0 ? ` a posé ${m.autre.posees} ${m.autre.posees > 1 ? "cartes" : "carte"} face cachée.` : " n'a pas encore posé."}</span>
      </p>
      <div class="ms-main" role="group" aria-label="Ta main" data-testid="main-salles-main">
        {m.moi.main.map((p) => (
          <CarteDeTaMain key={p} id={m.moi.paquet[p]!} choisie={pose ? pose.includes(p) : choix.has(p)} gele={!!pose || lien.envoi} onClick={() => basculer(p)} />
        ))}
      </div>
      {pose ? (
        <p class="ms-prevu" data-testid="main-salles-posee">
          {`Tes ${pose.length > 1 ? `${pose.length} cartes sont posées` : "carte est posée"} : on attend ${nomDeLAutre}.`}
        </p>
      ) : (
        <p class="ms-prevu" data-testid="main-salles-prevu">
          {choisies.length ? `${nomDeLaCombinaison(combinaison)} : ${score} de score avant les pièges.` : "Choisis tes cartes."}
        </p>
      )}
      <div class="ms-gestes">
        <button
          type="button"
          class="jeu-btn jeu-n9"
          disabled={!!refusDeJet || lien.envoi}
          data-testid="main-salles-jeter"
          onClick={() => {
            SON.clic();
            void lien.defausser(m.match, m.manche, choisies);
          }}
        >
          <Px t={`Jeter ${choisies.length || ""}`.trim()} couleur="encre" />
        </button>
        <button
          type="button"
          class="jeu-btn jeu-btn-bleu jeu-n9"
          disabled={!!refusDePose || lien.envoi}
          data-testid="main-salles-poser"
          onClick={() => {
            SON.clic();
            void lien.poser(m.match, m.manche, choisies);
          }}
        >
          <Px t={`Poser ${choisies.length || ""}`.trim()} couleur="creme" relief="cerne" />
        </button>
      </div>
      {!pose && (refusDePose ?? refusDeJet) && <p class="ms-raison">{refusDePose ?? refusDeJet}</p>}
      <Refus message={lien.erreur} />
      {rapport && revelees && (
        <div class="jeu-panneau jeu-n9 dl-p ms-revele" data-testid="main-salles-revele">
          <div class="dl-p-tete">
            <Px t={`Manche ${rapport.num}`} couleur="texte" />
          </div>
          <p>{`Toi : ${rapport.scores[0]} (${nomDeLaCombinaison(rapport.combinaisons[0])}) avec ${revelees[0].map(nomDeLaCarte).join(", ")}.`}</p>
          <p>{`${nomDeLAutre} : ${rapport.scores[1]} (${nomDeLaCombinaison(rapport.combinaisons[1])}) avec ${revelees[1].map(nomDeLaCarte).join(", ")}.`}</p>
          {[0, 1].map((camp) => {
            // version 3 : chaque piège qui a pris dit sa sorte et le multiplicateur visé
            const vols = (rapport.pieges ?? []).filter((p) => p.camp === camp && p.issue === "prend" && p.carte >= 0)
              .map((p) => `${(NOMS_DES_SORTES[p.sorte] ?? "piège").toLowerCase()} (fois ${enFois(p.fois)})`);
            return vols.length ? <p key={camp}>{camp === 0 ? `Tes pièges : ${vols.join(", ")}.` : `Les pièges de ${nomDeLAutre} : ${vols.join(", ")}.`}</p> : null;
          })}
          <p>
            {rapport.gagnant < 0
              ? rapport.melee
                ? "Mêlée : les scores sont trop proches, chacun perd du territoire."
                : "Égalité : personne ne frappe."
              : `${rapport.gagnant === 0 ? "Tu frappes" : `${nomDeLAutre} frappe`} : ${rapport.degats} de territoire en moins.`}
          </p>
        </div>
      )}
      <div class="ms-quitter">
        {!quitter ? (
          <button type="button" class="jeu-btn jeu-n9" data-testid="main-salles-quitter" onClick={() => setQuitter(true)}>
            <Px t="Quitter le match" couleur="encre" />
          </button>
        ) : (
          <p class="ms-avertir">
            <span>{m.mise > 0 && !m.essai ? "Quitter, c'est perdre le match et ta mise." : "Quitter, c'est perdre le match."}</span>
            <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" data-testid="main-salles-quitter-oui" disabled={lien.envoi} onClick={() => void lien.quitter(m.match)}>
              <Px t="Perdre et quitter" couleur="creme" relief="cerne" />
            </button>
            <button type="button" class="jeu-btn jeu-n9" onClick={() => setQuitter(false)}>
              <Px t="Rester" couleur="encre" />
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
