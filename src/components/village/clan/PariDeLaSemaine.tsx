import { useState } from "preact/hooks";
import { clan as leClan } from "../../../../config/clan";
import { call } from "../../../lib/compte/api";
import { clanGap, clanGoalSentence, clanWeekOf, closesLabel, isOfficialClan, predictionProblem, stakeProblem, stakeValue, weekSpan, type Predictions, type WeeklyGoal } from "../../../lib/compte/outils";
import { PREDICTION_CLOSED, closedSummary, closestWords, mineWords, moneyWords, potWords, predictionClosed, winsGoalState } from "../../../lib/compte/qg-semaine";
import { fmtCount, fmtDayAndTime, fmtInt } from "../../../lib/format";
import type { ClanWeekFile } from "../../../lib/semaine-du-clan";
import { Etiquette, Px } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";
import { Barre, Bouton, Panneau, Retour, SansDonnees } from "./kit";

/** Les jetons de mise proposés d'un clic, bornés par la mise la plus haute du serveur et la bourse du membre. */
const JETONS = [0, 10, 50, 100, 250, 500, 1_000] as const;

/**
 * « Pari » (28 novembre 2026), la deuxième partie du clan, venue de « La semaine » du QG : l'objectif fixé par l'équipe
 * gauloise, où en est le clan d'après les données publiques du site, et le pronostic misé en statères de la semaine qui
 * vient (`place_prediction`, une fois, sans retour). Le serveur règle la cagnotte : il ne la redistribue qu'entre les
 * mises ; aucun statère n'est créé.
 */
export default function PariDeLaSemaine({ clan }: { clan: LeClan }) {
  if (clan.outils === null) {
    return (
      <div class="clan-jeu" data-testid="clan-pari">
        <Panneau id="clan-pari-panne" titre="Le pari" testid="clan-pari-panne">
          <SansDonnees quoi="Le serveur" />
        </Panneau>
      </div>
    );
  }
  if (clan.outils === undefined) return null;
  const { goal, predictions } = clan.outils;
  return (
    <div class="clan-jeu" data-testid="clan-pari">
      {goal && <Objectif goal={goal} semaine={clan.semaine} />}
      {predictions && <Pronostic clan={clan} p={predictions} />}
      {predictions && <Cagnotte p={predictions} />}
      {predictions?.closed[0] && <SemainePassee p={predictions} semaine={clan.semaine} />}
    </div>
  );
}

/** L'objectif de la semaine : victoires à atteindre, ou un clan à dépasser au classement relevé. */
function Objectif({ goal, semaine }: { goal: WeeklyGoal; semaine: ClanWeekFile | null | undefined }) {
  if (goal.kind === "wins") {
    const etat = semaine ? winsGoalState(goal.wins, clanWeekOf(semaine.weeks, goal.week)) : null;
    return (
      <Panneau id="clan-objectif" titre="Objectif" testid="clan-objectif">
        <p class="clan-titre-texte">{fmtCount(goal.wins, "victoire")} cette semaine</p>
        {semaine === undefined ? null : etat && semaine?.until ? (
          <>
            <Barre part={etat.share} texte={`${fmtInt(etat.done)} / ${fmtInt(etat.target)}`} teinte={etat.reached ? "vert" : "or"} />
            <p class="clan-phrase tnum" data-testid="clan-objectif-chiffre">
              <strong>{etat.mot}</strong> : {fmtInt(etat.done)} sur {fmtInt(etat.target)}.{etat.missing > 0 && !etat.final && ` Encore ${fmtCount(etat.missing, "victoire")}.`}
            </p>
            <p class="clan-note tnum">{etat.final ? "Semaine entièrement relevée." : `Parties relevées jusqu'au ${fmtDayAndTime(semaine.until)}.`}</p>
          </>
        ) : (
          <p class="clan-note">Pas de données pour cette semaine.</p>
        )}
      </Panneau>
    );
  }
  // Un tag ne s'affiche que s'il est au classement officiel relevé (CLAUDE.md, Données), même choisi par l'équipe gauloise.
  const officiel = isOfficialClan(semaine?.clans, goal.clan);
  const ecart = officiel ? clanGap(semaine?.clans ?? null, leClan.tag, goal.clan) : null;
  return (
    <Panneau id="clan-objectif" titre="Objectif" testid="clan-objectif">
      <p class="clan-titre-texte">{officiel ? `${leClan.tag} face à ${goal.clan}` : "Un clan à dépasser"}</p>
      {semaine === undefined ? null : ecart !== null && semaine?.clans ? (
        <>
          <p class="clan-phrase tnum">{clanGoalSentence(goal.clan, ecart)}</p>
          <p class="clan-note tnum">Classement d'OpenFront arrêté au {fmtDayAndTime(semaine.clans.end)}.</p>
        </>
      ) : (
        <p class="clan-note">Pas de données au classement relevé.</p>
      )}
    </Panneau>
  );
}

/** Le pronostic du membre : posé, il ne change plus ; sinon, le nombre de victoires et la mise, avant la clôture. */
function Pronostic({ clan, p }: { clan: LeClan; p: Predictions }) {
  const [victoires, setVictoires] = useState("");
  const [mise, setMise] = useState("0");
  const [probleme, setProbleme] = useState<string | null>(null);
  const clos = predictionClosed(p.closesAt, Date.now());
  const plafond = Math.min(p.stakeMax, p.balance);
  const parier = (): void => {
    const refus = predictionProblem(victoires) ?? stakeProblem(mise, p.balance, p.stakeMax);
    setProbleme(refus);
    if (refus) return;
    void clan.agir("pronostic", () => call("place_prediction", { p_week: p.week, p_wins: Number(victoires.trim()), p_stake: stakeValue(mise) }), "Pronostic posé.", "outils");
  };
  return (
    <Panneau id="clan-pronostic" titre="Mon pronostic" bleu testid="clan-pronostic">
      <p class="clan-titre-texte">Les victoires du clan {weekSpan(p.week)}</p>
      {p.placed && p.mine !== null ? (
        <div class="clan-pose" data-testid="clan-pronostic-pose">
          <Px t={fmtInt(p.mine)} classe="clan-grand" dit={fmtCount(p.mine, "victoire")} />
          <p class="clan-phrase">
            Posé, {p.stake ? `avec ${fmtCount(p.stake, "statère")} misé${p.stake > 1 ? "s" : ""}` : "pour l'honneur"}. Il ne change plus.
          </p>
        </div>
      ) : clos ? (
        <p class="clan-note">{PREDICTION_CLOSED}</p>
      ) : (
        <form
          class="clan-pari-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (clan.occupe !== "pronostic") parier();
          }}
          data-testid="clan-pronostic-form"
        >
          <label for="clan-victoires" class="clan-libelle">
            Combien de victoires ?
          </label>
          <input id="clan-victoires" class="field clan-champ clan-champ-court tnum" inputMode="numeric" autoComplete="off" value={victoires} onInput={(e) => setVictoires(e.currentTarget.value)} data-testid="clan-pronostic-victoires" />
          <fieldset class="clan-jetons">
            <legend class="clan-libelle">Votre mise, en statères</legend>
            {JETONS.filter((j) => j <= plafond).map((j) => (
              <Bouton key={j} mot={j === 0 ? "Honneur" : fmtInt(j)} dit={j === 0 ? "Pour l'honneur, sans mise" : fmtCount(j, "statère")} or={stakeValue(mise) === j} pressed={stakeValue(mise) === j} onClick={() => setMise(String(j))} testid={`clan-jeton-${j}`} />
            ))}
          </fieldset>
          <p class="clan-note tnum">
            Votre bourse : {fmtCount(p.balance, "statère")} · ouvert {closesLabel(p.closesAt)}. Une fois posé, il ne change plus.
          </p>
          {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
          <Bouton mot="Parier" dit="Poser mon pronostic" or type="submit" disabled={clan.occupe === "pronostic"} testid="clan-pronostic-poser" />
        </form>
      )}
      <Retour clan={clan} cles={["pronostic"]} />
    </Panneau>
  );
}

/** La cagnotte de la semaine ouverte : la somme des mises, et qui a misé combien (jamais son pronostic avant la clôture). */
function Cagnotte({ p }: { p: Predictions }) {
  const mises = [...p.stakes].sort((a, b) => b.stake - a.stake);
  return (
    <Panneau id="clan-cagnotte" titre="La cagnotte" testid="clan-cagnotte">
      <div class="clan-pose">
        <Px t={fmtInt(p.pot)} couleur="or" classe="clan-grand" dit={fmtCount(p.pot, "statère")} />
        <Px t={p.pot > 1 ? "statères" : "statère"} couleur="or" muet />
        <p class="clan-phrase tnum">{p.count > 0 ? `${fmtCount(p.count, "pronostic")} pour l'instant.` : "Personne n'a encore parié."}</p>
      </div>
      {mises.length > 0 && (
        <ul class="clan-mises" data-testid="clan-mises">
          {mises.map((m) => (
            <li key={m.name} class={m.mine ? "clan-moi" : ""}>
              <span>{m.mine ? "Vous" : m.name}</span>
              <span class="tnum">{m.stake > 0 ? fmtInt(m.stake) : "honneur"}</span>
            </li>
          ))}
        </ul>
      )}
    </Panneau>
  );
}

/** La dernière semaine close : le résultat relevé, les plus près, la cagnotte et ce qu'a fait le pronostic du membre. */
function SemainePassee({ p, semaine }: { p: Predictions; semaine: ClanWeekFile | null | undefined }) {
  const semaineClose = p.closed[0]!;
  const bilan = closedSummary(semaineClose, semaine ? clanWeekOf(semaine.weeks, semaineClose.week) : null);
  const plusPres = closestWords(bilan.closest);
  const cagnotte = potWords(bilan);
  return (
    <Panneau id="clan-passee" titre="Semaine passée" bleu testid="clan-passee">
      <p class="clan-titre-texte">
        {weekSpan(semaineClose.week)} <Etiquette t={bilan.etat.mot} ton={bilan.etat.ton === "ok" ? "or" : "bleu"} />
      </p>
      <dl class="clan-bilan tnum">
        <dt>Victoires</dt>
        <dd>{bilan.wins === null ? "Pas de données" : fmtInt(bilan.wins)}</dd>
        {plusPres && (
          <>
            <dt>{plusPres.label}</dt>
            <dd>{plusPres.text}</dd>
          </>
        )}
        {cagnotte && (
          <>
            <dt>Cagnotte</dt>
            <dd>{cagnotte}</dd>
          </>
        )}
        {bilan.mine && (
          <>
            <dt>Vous</dt>
            <dd>
              {mineWords(bilan.mine)} · {moneyWords(bilan.mine, bilan.settled)}
            </dd>
          </>
        )}
      </dl>
    </Panneau>
  );
}
