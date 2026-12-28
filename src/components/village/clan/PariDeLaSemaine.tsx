import { useState } from "preact/hooks";
import { clan as leClan } from "../../../../config/clan";
import { call } from "../../../lib/compte/api";
import { PREDICTION_MAX, clanGap, clanGoalSentence, clanWeekOf, closesLabel, isOfficialClan, predictionProblem, stakeProblem, stakeValue, weekSpan, type ClosedWeek, type Predictions, type WeeklyGoal } from "../../../lib/compte/outils";
import { PREDICTION_CLOSED, closedSummary, closedWeeks, moneyWords, predictionClosed, winsGoalState } from "../../../lib/compte/qg-semaine";
import { fmtCount, fmtDayAndTime, fmtInt } from "../../../lib/format";
import type { ClanWeekFile } from "../../../lib/semaine-du-clan";
import { Icone, Px } from "../../jeu/Pixels";
import { Piece } from "../BoutiquePixels";
import type { LeClan } from "./donnees";
import { SceneDuPari, placeDuParieur } from "./ScenesDuClan";
import { Buste, CarteDuMembre, ficheDe, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Bouton, Panneau, Retour, SansDonnees } from "./kit";

/** Les jetons de mise proposés d'un clic, bornés par la mise la plus haute du serveur et la bourse du membre. */
const JETONS = [10, 50, 100, 250, 500, 1_000] as const;

/**
 * « Pari » (28 novembre 2026), la deuxième partie du clan, venue de « La semaine » du QG : l'objectif fixé par l'équipe
 * gauloise, où en est le clan d'après les données publiques du site, et le pronostic misé en statères de la semaine qui
 * vient (`place_prediction`, une fois, sans retour). Le serveur règle la cagnotte : il ne la redistribue qu'entre les
 * mises ; aucun statère n'est créé. Les parieurs paraissent par leur Gaulois, les mises en pièces.
 */
export default function PariDeLaSemaine({ clan, gaulois }: { clan: LeClan; gaulois: GauloisDuClan }) {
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
  // Le serveur donne deux semaines closes : celle qui se joue et la précédente. Jusqu'au 30 novembre 2026, l'écran prenait
  // la première pour la « semaine passée » : le lundi, les paris en jeu disparaissaient et le gagnant n'était plus montré.
  const semaines = predictions ? closedWeeks(predictions.week, predictions.closed) : null;
  return (
    <div class="clan-jeu" data-testid="clan-pari">
      {predictions && (
        <SceneDuPari
          gaulois={gaulois}
          pot={predictions.pot}
          parieurs={[...predictions.stakes].sort((a, b) => b.stake - a.stake).slice(0, 4).map((m) => m.name)}
          pose={predictions.placed}
          panneau={<Pronostic clan={clan} p={predictions} passee={semaines?.past ?? null} />}
        >
          <CagnotteEnScene p={predictions} />
        </SceneDuPari>
      )}
      {goal && <Objectif goal={goal} semaine={clan.semaine} />}
      {semaines?.current && semaines.current.guesses.length > 0 && <SemaineEnCours week={semaines.current} semaine={clan.semaine} gaulois={gaulois} />}
      {predictions && predictions.stakes.length > 4 && <Cagnotte p={predictions} gaulois={gaulois} />}
      {semaines?.past && <SemainePassee week={semaines.past} semaine={clan.semaine} gaulois={gaulois} />}
    </div>
  );
}

/** L'objectif de la semaine : victoires à atteindre, ou un clan à dépasser au classement relevé. */
function Objectif({ goal, semaine }: { goal: WeeklyGoal; semaine: ClanWeekFile | null | undefined }) {
  if (goal.kind === "wins") {
    const etat = semaine ? winsGoalState(goal.wins, clanWeekOf(semaine.weeks, goal.week)) : null;
    return (
      <Panneau id="clan-objectif" titre="Objectif" testid="clan-objectif">
        <div class="clan-objectif">
          <Icone nom="victoire" classe="clan-objectif-ic" />
          <div class="clan-objectif-corps">
            <p class="clan-titre-texte">{fmtCount(goal.wins, "victoire")} cette semaine</p>
            {semaine === undefined ? null : etat && semaine?.until ? (
              <>
                <Barre part={etat.share} texte={`${fmtInt(etat.done)} / ${fmtInt(etat.target)}`} teinte={etat.reached ? "vert" : "or"} />
                <p class="clan-phrase tnum" data-testid="clan-objectif-chiffre">
                  <strong>{etat.mot}</strong>
                  {etat.missing > 0 && !etat.final ? ` : encore ${fmtCount(etat.missing, "victoire")}.` : "."}
                </p>
              </>
            ) : (
              <p class="clan-note">Pas de données pour cette semaine.</p>
            )}
          </div>
        </div>
        {etat && semaine?.until && <p class="clan-note tnum">{etat.final ? "Semaine entièrement relevée." : `Parties relevées jusqu'au ${fmtDayAndTime(semaine.until)}.`}</p>}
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

/**
 * Le pronostic du membre : posé, il ne change plus ; sinon, le nombre de victoires (au clavier, ou de -5 à +5) et la mise,
 * en pièces, avant la clôture. Le résultat relevé de la semaine passée est rappelé à côté, sans être proposé d'office.
 */
function Pronostic({ clan, p, passee }: { clan: LeClan; p: Predictions; passee: ClosedWeek | null }) {
  const [victoires, setVictoires] = useState("");
  const [mise, setMise] = useState(0);
  const [probleme, setProbleme] = useState<string | null>(null);
  const clos = predictionClosed(p.closesAt, Date.now());
  const plafond = Math.min(p.stakeMax, p.balance);
  const derniere = passee?.result?.outcome === "regle" ? passee.result.wins : null;
  const pas = (d: number): void => {
    const n = /^\d+$/.test(victoires.trim()) ? Number(victoires.trim()) : (derniere ?? 0);
    setVictoires(String(Math.max(0, Math.min(PREDICTION_MAX, n + d))));
  };
  const parier = (): void => {
    const refus = predictionProblem(victoires) ?? stakeProblem(String(mise), p.balance, p.stakeMax);
    setProbleme(refus);
    if (refus) return;
    const n = Number(victoires.trim());
    void clan.agir("pronostic", () => call("place_prediction", { p_week: p.week, p_wins: n, p_stake: stakeValue(String(mise)) }), "Pronostic posé.", "outils", {
      outils: (o) => (o.predictions ? { ...o, predictions: { ...o.predictions, mine: n, stake: mise, placed: true, count: o.predictions.count + 1, pot: o.predictions.pot + mise, balance: o.predictions.balance - mise, stakes: mise > 0 ? [...o.predictions.stakes, { name: o.me.nom ?? o.me.pseudo ?? "Vous", stake: mise, mine: true }] : o.predictions.stakes } } : o),
    });
  };
  return (
    <Panneau id="clan-pronostic" titre="Mon pronostic" bleu testid="clan-pronostic">
      <p class="clan-titre-texte">Les victoires du clan {weekSpan(p.week)}</p>
      {p.placed && p.mine !== null ? (
        <div class="clan-pose" data-testid="clan-pronostic-pose">
          <Px t={fmtInt(p.mine)} classe="clan-grand" dit={fmtCount(p.mine, "victoire")} />
          <p class="clan-pose-mise">
            {p.stake ? (
              <>
                <Piece taille={24} echelle={1} />
                <span class="tnum">{fmtCount(p.stake, "statère")} misé{p.stake > 1 ? "s" : ""}</span>
              </>
            ) : (
              "Pour l'honneur"
            )}
          </p>
          <p class="clan-note">Posé : il ne change plus.</p>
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
            Combien de victoires ?{derniere !== null && <span class="clan-note"> La semaine passée : {fmtInt(derniere)}.</span>}
          </label>
          <div class="clan-pas">
            <Bouton mot="-5" dit="Cinq de moins" onClick={() => pas(-5)} classe="clan-pas-5" />
            <Bouton mot="-1" dit="Une de moins" onClick={() => pas(-1)} />
            <input id="clan-victoires" class="field clan-champ clan-champ-nombre tnum" inputMode="numeric" autoComplete="off" placeholder="?" value={victoires} onInput={(e) => setVictoires(e.currentTarget.value)} data-testid="clan-pronostic-victoires" />
            <Bouton mot="+1" dit="Une de plus" onClick={() => pas(1)} />
            <Bouton mot="+5" dit="Cinq de plus" onClick={() => pas(5)} classe="clan-pas-5" />
          </div>
          <fieldset class="clan-jetons">
            <legend class="clan-libelle">Ta mise</legend>
            <button type="button" class={`clan-jeton ${mise === 0 ? "clan-jeton-choisi" : ""}`} aria-pressed={mise === 0} onClick={() => setMise(0)} data-testid="clan-jeton-0">
              <span class="clan-jeton-honneur" aria-hidden="true">
                <Icone nom="victoire" />
              </span>
              <Px t="Honneur" couleur="texte" dit="Pour l'honneur, sans mise" />
            </button>
            {JETONS.filter((j) => j <= plafond).map((j) => (
              <button key={j} type="button" class={`clan-jeton ${mise === j ? "clan-jeton-choisi" : ""}`} aria-pressed={mise === j} onClick={() => setMise(j)} data-testid={`clan-jeton-${j}`}>
                <Piece taille={24} echelle={2} />
                <Px t={fmtInt(j)} couleur="texte" dit={fmtCount(j, "statère")} />
              </button>
            ))}
          </fieldset>
          <p class="clan-note tnum">
            Ta bourse : {fmtCount(p.balance, "statère")} · ouvert {closesLabel(p.closesAt)}. Une fois posé, il ne change plus.
          </p>
          {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
          <button type="submit" class="jeu-btn jeu-n9 clan-btn clan-btn-grand" disabled={clan.occupe === "pronostic"} data-testid="clan-pronostic-poser">
            <Px t={mise > 0 ? `Parier ${fmtInt(mise)}` : "Parier"} couleur="encre" dit={mise > 0 ? `Poser mon pronostic avec ${fmtCount(mise, "statère")}` : "Poser mon pronostic pour l'honneur"} />
          </button>
        </form>
      )}
      <Retour clan={clan} cles={["pronostic"]} />
    </Panneau>
  );
}

/** La cagnotte écrite au-dessus de son tas, et chaque parieur sous son nom (jamais son pronostic). */
function CagnotteEnScene({ p }: { p: Predictions }) {
  const mises = [...p.stakes].sort((a, b) => b.stake - a.stake).slice(0, 4);
  return (
    <>
      <p class="th-pot" data-testid="clan-cagnotte">
        <span>
          <Piece taille={24} echelle={2} />
          <Px t={fmtInt(p.pot)} couleur="or" relief="cerne" dit={`La cagnotte : ${fmtCount(p.pot, "statère")}`} />
        </span>
        <small class="tnum">{p.count > 0 ? fmtCount(p.count, "pronostic") : "Personne n'a encore parié"}</small>
      </p>
      <ul class="th-parieurs" data-testid="clan-mises">
        {mises.map((m, i) => (
          <li key={`${m.name}-${m.mine}`} data-moi={m.mine ? "" : undefined} style={`--x:${placeDuParieur(i, mises.length)}`}>
            <b>{m.mine ? "Vous" : m.name}</b>
            <small class="tnum">{fmtInt(m.stake)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

/** La cagnotte de la semaine ouverte : la somme des mises en pièces, et qui a misé combien (jamais son pronostic). */
function Cagnotte({ p, gaulois }: { p: Predictions; gaulois: GauloisDuClan }) {
  const mises = [...p.stakes].sort((a, b) => b.stake - a.stake);
  // Une pile de pièces qui monte avec la cagnotte : une pièce par tranche de 100 statères, huit au plus. Décorative.
  const pieces = Math.max(1, Math.min(8, Math.ceil(p.pot / 100)));
  return (
    <Panneau id="clan-cagnotte" titre="La cagnotte" testid="clan-cagnotte">
      <div class="clan-pose">
        <span class="clan-tas" aria-hidden="true">
          {Array.from({ length: pieces }, (_, i) => (
            <Piece key={i} taille={24} echelle={2} />
          ))}
        </span>
        <span class="clan-cagnotte-chiffre">
          <Px t={fmtInt(p.pot)} couleur="or" classe="clan-grand" dit={fmtCount(p.pot, "statère")} />
          <Px t={p.pot > 1 ? "statères" : "statère"} couleur="or" muet />
        </span>
        <p class="clan-phrase tnum">{p.count > 0 ? `${fmtCount(p.count, "pronostic")} pour l'instant.` : "Personne n'a encore parié."}</p>
      </div>
      {mises.length > 0 && (
        <ul class="clan-mises" data-testid="clan-mises">
          {mises.map((m) => (
            <li key={`${m.name}-${m.mine}`} class={m.mine ? "clan-moi" : ""}>
              <Buste tenue={tenueDe(gaulois, m.name)} echelle={1} classe="clan-buste-tete" />
              <span class="clan-mises-nom">{m.mine ? "Vous" : m.name}</span>
              <span class="clan-mises-somme tnum">
                <Piece taille={12} echelle={1} />
                {fmtInt(m.stake)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panneau>
  );
}

/**
 * La semaine qui se joue : ses paris sont clos depuis son lundi 0 h et sa cagnotte attend le résultat. Ce que chacun a dit
 * se voit depuis la clôture ; les victoires relevées jusqu'ici sont provisoires, sans plus près avant la fin de la semaine.
 */
function SemaineEnCours({ week, semaine, gaulois }: { week: ClosedWeek; semaine: ClanWeekFile | null | undefined; gaulois: GauloisDuClan }) {
  const bilan = closedSummary(week, semaine ? clanWeekOf(semaine.weeks, week.week) : null);
  const pieces = Math.max(1, Math.min(8, Math.ceil(week.pot / 100)));
  return (
    <Panneau id="clan-en-cours" titre="Cette semaine" testid="clan-en-cours">
      <div class="clan-pose">
        {week.pot > 0 && (
          <>
            <span class="clan-tas" aria-hidden="true">
              {Array.from({ length: pieces }, (_, i) => (
                <Piece key={i} taille={24} echelle={2} />
              ))}
            </span>
            <span class="clan-cagnotte-chiffre">
              <Px t={fmtInt(week.pot)} couleur="or" classe="clan-grand" dit={fmtCount(week.pot, "statère")} />
              <Px t="en jeu" couleur="or" muet />
            </span>
          </>
        )}
        <p class="clan-phrase">Paris clos : la cagnotte attend la fin de la semaine.</p>
        {bilan.wins !== null && semaine?.until && (
          <p class="clan-note tnum" data-testid="clan-en-cours-victoires">
            {bilan.status === "final"
              ? `Semaine entièrement relevée : ${fmtCount(bilan.wins, "victoire")}.`
              : `Pour l'instant : ${fmtCount(bilan.wins, "victoire")} (parties relevées jusqu'au ${fmtDayAndTime(semaine.until)}).`}
          </p>
        )}
        <p class="clan-note tnum">{weekSpan(week.week)}</p>
      </div>
      <ul class="clan-mises" data-testid="clan-en-cours-paris">
        {bilan.guesses.map((g, i) => (
          <li key={`${g.name}-${i}`} class={g.mine ? "clan-moi" : ""}>
            <Buste tenue={tenueDe(gaulois, g.name)} echelle={1} classe="clan-buste-tete" />
            <span class="clan-mises-nom">
              {g.mine ? "Vous" : g.name}
              <span class="clan-note tnum">
                {" "}
                {g.mine ? "avez dit" : "a dit"} {fmtInt(g.wins)}
              </span>
            </span>
            <span class="clan-mises-somme tnum">
              {g.stake > 0 ? (
                <>
                  <Piece taille={12} echelle={1} />
                  {fmtInt(g.stake)}
                </>
              ) : (
                <span class="clan-note">honneur</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </Panneau>
  );
}

/**
 * La dernière semaine finie, d'un coup d'œil : les victoires du clan, puis le plus près du résultat mis en valeur par sa
 * carte (tous, à égalité), avec ce qu'il a gagné ; enfin, en une ligne, ce qu'a fait le pronostic du membre.
 */
function SemainePassee({ week: semaineClose, semaine, gaulois }: { week: ClosedWeek; semaine: ClanWeekFile | null | undefined; gaulois: GauloisDuClan }) {
  const bilan = closedSummary(semaineClose, semaine ? clanWeekOf(semaine.weeks, semaineClose.week) : null);
  const plusPres = bilan.closest.slice(0, 3);
  return (
    <Panneau id="clan-passee" titre="Semaine passée" bleu testid="clan-passee">
      <div class="clan-passee-tete">
        <span class="clan-passee-chiffre">
          <Px t={bilan.wins === null ? "?" : fmtInt(bilan.wins)} classe="clan-grand" dit={bilan.wins === null ? "Pas de données" : fmtCount(bilan.wins, "victoire")} />
          <span class="clan-note">{bilan.wins === null ? "pas de données" : "victoires du clan"}</span>
        </span>
        <span class="clan-note tnum">{weekSpan(semaineClose.week)}</span>
      </div>
      {plusPres.length > 0 && (
        <div class="clan-podium" data-testid="clan-passee-gagnants">
          <Px t={plusPres.length > 1 ? "Les plus près" : "Le plus près"} couleur="or" classe="clan-podium-titre" />
          <div class="clan-podium-cartes">
            {plusPres.map((g) => (
              <figure key={g.name} class="clan-podium-un">
                <CarteDuMembre fiche={ficheDe(gaulois, g.name)} nom={g.name} />
                <figcaption class="clan-podium-legende tnum">
                  <span>a dit {fmtInt(g.wins)}</span>
                  {(g.gain ?? 0) > 0 && (
                    <span class="clan-gain">
                      <Piece taille={16} echelle={1} />
                      <Px t={`+${fmtInt(g.gain ?? 0)}`} couleur="or" dit={`${fmtCount(g.gain ?? 0, "statère")} gagnés`} />
                    </span>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
      {bilan.mine && (
        <p class="clan-toi tnum">
          <strong>Toi :</strong> {fmtInt(bilan.mine.wins)} · {moneyWords(bilan.mine, bilan.settled)}
        </p>
      )}
    </Panneau>
  );
}
