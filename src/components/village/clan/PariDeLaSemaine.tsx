import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { clan as leClan } from "../../../../config/clan";
import { call } from "../../../lib/compte/api";
import { PREDICTION_MAX, clanGap, clanGoalSentence, clanWeekOf, closesLabel, isOfficialClan, predictionProblem, stakeProblem, stakeValue, weekSpan, type ClosedWeek, type Predictions, type WeeklyGoal } from "../../../lib/compte/outils";
import { PREDICTION_CLOSED, closedSummary, closedWeeks, moneyWords, predictionClosed, winsGoalState } from "../../../lib/compte/qg-semaine";
import { fmtCount, fmtDayAndTime, fmtInt } from "../../../lib/format";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { jetonDOr } from "../../../lib/jeu/jetons-d-or";
import { COTES, COTES_DE_LA_CAGNOTTE, gainALaCote, gainDuPari, gainPossible, jeuPaie } from "../../../lib/pronostics-cotes";
import type { ClanWeekFile } from "../../../lib/semaine-du-clan";
import { Icone, Px } from "../../jeu/Pixels";
import { Piece } from "../BoutiquePixels";
import type { LeClan } from "./donnees";
import { COFFRE_DU_PARI, SceneDuPari, placeDuParieur } from "./ScenesDuClan";
import { Buste, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Panneau, Retour, SansDonnees } from "./kit";

/** Les jetons de mise proposés d'un clic, bornés par la mise la plus haute du serveur et la bourse du membre. */
const JETONS = [10, 50, 100, 250, 500, 1_000] as const;

/**
 * « Paris » (28 novembre 2026, refaits le 29 décembre comme les suggestions, demande du pilote) : une grande scène sur un seul
 * écran. À gauche, le billet du membre, toujours ouvert (`place_prediction`, une fois, sans retour), au-dessus du coffre où
 * les parieurs jettent leurs mises ; à droite, trois colonnes : les paris ouverts, la semaine qui se joue avec l'objectif de
 * l'équipe gauloise, la semaine passée et son gagnant. Le serveur règle tout : dès la semaine du 11 janvier 2027, le jeu paie
 * chaque mise selon son écart (`COTES`) ; avant, il partageait la cagnotte des mises. Un pronostic ne se montre jamais avant la
 * clôture.
 */
export default function PariDeLaSemaine({ clan, gaulois }: { clan: LeClan; gaulois: GauloisDuClan }) {
  if (clan.outils === null) {
    return (
      <div class="clan-jeu" data-testid="clan-pari">
        <Panneau id="clan-pari-panne" titre="Les paris" testid="clan-pari-panne">
          <SansDonnees quoi="Le serveur" />
        </Panneau>
      </div>
    );
  }
  if (clan.outils === undefined) return null;
  const { goal, predictions: p } = clan.outils;
  if (!p) return <div class="clan-jeu" data-testid="clan-pari">{goal && <Objectif goal={goal} semaine={clan.semaine} />}</div>;
  // Le serveur donne deux semaines closes : celle qui se joue et la précédente.
  const { current, past } = closedWeeks(p.week, p.closed);
  const mises = [...p.stakes].sort((a, b) => b.stake - a.stake);
  return (
    <div class="clan-jeu sug paris" data-testid="clan-pari">
      <SceneDuPari gaulois={gaulois} pot={p.pot} parieurs={mises.slice(0, EN_FILE).map((m) => m.name)} pose={p.placed}>
        <p class="th-pot" style={`--ou:${COFFRE_DU_PARI}`} data-testid="clan-cagnotte">
          <span>
            <Piece taille={24} echelle={2} />
            <Px t={fmtInt(p.pot)} couleur="or" relief="cerne" dit={`${jeuPaie(p.week) ? "Les mises" : "La cagnotte"} : ${fmtCount(p.pot, "statère")}`} />
          </span>
        </p>
        <ul class="paris-file" style={`--ou:${COFFRE_DU_PARI}`} aria-hidden="true">
          {mises.slice(0, EN_FILE).map((m, i) => (
            <li key={`${m.name}-${m.mine}`} data-moi={m.mine ? "" : undefined} style={`--x:${placeDuParieur(i)}`}>
              <b>{m.mine ? "Toi" : m.name}</b>
              <small class="tnum">{fmtInt(m.stake)}</small>
            </li>
          ))}
        </ul>
        <div class="sug-page">
          <Billet clan={clan} p={p} passee={past} />
          <div class="sug-droite">
            <div class="sug-colonnes">
              <Colonne ton="open" titre="Paris ouverts" n={p.count} testid="clan-mises">
                {p.count === 0 && <li class="sug-vide">Le premier pari sera le tien.</li>}
                {mises.map((m) => (
                  <Ligne key={`${m.name}-${m.mine}`} nom={m.name} moi={m.mine} gaulois={gaulois} mise={m.stake} />
                ))}
                {p.count > mises.length && <li class="paris-total tnum">{mises.length > 0 ? "et " : ""}{p.count - mises.length} pour l'honneur</li>}
              </Colonne>
              <Colonne ton="kept" titre="Cette semaine" n={current?.guesses.length ?? 0} testid="clan-en-cours">
                {goal && <Objectif goal={goal} semaine={clan.semaine} />}
                <SemaineEnCours week={current} semaine={clan.semaine} gaulois={gaulois} avant={past?.result?.outcome === "regle" ? past.result.wins : null} compte={goal?.kind !== "wins"} />
              </Colonne>
              <Colonne ton="done" titre="Semaine passée" n={past?.guesses.length ?? 0} testid="clan-passee">
                {past ? <SemainePassee week={past} semaine={clan.semaine} gaulois={gaulois} /> : <li class="sug-vide">Bientôt.</li>}
              </Colonne>
            </div>
          </div>
        </div>
      </SceneDuPari>
    </div>
  );
}

/** Combien de parieurs font la queue devant le coffre ; tous sont dans la colonne. */
const EN_FILE = 7;

function Colonne({ ton, titre, n, testid, children }: { ton: string; titre: string; n: number; testid: string; children: ComponentChildren }) {
  return (
    <section class="sug-colonne" data-statut={ton} aria-label={titre} data-testid={testid}>
      <h3>
        <Px t={titre} couleur="creme" relief="cerne" />
        {n > 0 && <b class="tnum">{n}</b>}
      </h3>
      <ul>{children}</ul>
    </section>
  );
}

/** Un parieur : son buste, son nom, ce qu'il a dit si les paris sont clos, et sa mise en pièces. */
function Ligne({ nom, moi, gaulois, mise, dit, gain, rendu }: { nom: string; moi: boolean; gaulois: GauloisDuClan; mise: number; dit?: number; gain?: number | null; rendu?: boolean }) {
  return (
    <li class="paris-ligne" data-moi={moi ? "" : undefined}>
      <Buste tenue={tenueDe(gaulois, nom)} echelle={1} classe="clan-buste-tete" />
      <b>{moi ? "Toi" : nom}</b>
      {dit !== undefined && (
        <strong class="tnum">
          <span class="sr-only">a dit </span>
          {fmtInt(dit)}
        </strong>
      )}
      <span class="paris-mise tnum">
        {gain ? (
          <>
            <Piece taille={16} echelle={1} />
            {rendu ? `${fmtInt(gain)} rendu${gain > 1 ? "s" : ""}` : `+${fmtInt(gain)}`}
          </>
        ) : mise > 0 ? (
          <>
            <Piece taille={16} echelle={1} />
            {fmtInt(mise)}
          </>
        ) : (
          "honneur"
        )}
      </span>
    </li>
  );
}

/** L'objectif de la semaine : victoires à atteindre, ou un clan à dépasser au classement relevé. */
function Objectif({ goal, semaine }: { goal: WeeklyGoal; semaine: ClanWeekFile | null | undefined }) {
  if (goal.kind === "wins") {
    const etat = semaine ? winsGoalState(goal.wins, clanWeekOf(semaine.weeks, goal.week)) : null;
    return (
      <li class="paris-fiche paris-objectif" data-testid="clan-objectif">
        <Icone nom="victoire" classe="paris-coupe" />
        <span>
          <small>L'objectif du clan</small>
          <b>{fmtCount(goal.wins, "victoire")}</b>
        </span>
        {semaine === undefined ? null : etat && semaine?.until ? (
          <>
            <Barre part={etat.share} texte={`${fmtInt(etat.done)} / ${fmtInt(etat.target)}`} teinte={etat.reached ? "vert" : "or"} />
            <p class="tnum" data-testid="clan-objectif-chiffre">
              <strong>{etat.mot}</strong>
              {etat.missing > 0 && !etat.final ? `, encore ${fmtCount(etat.missing, "victoire")}` : ""}
              <small>{etat.final ? "Semaine entièrement relevée" : `Relevé le ${fmtDayAndTime(semaine.until)}`}</small>
            </p>
          </>
        ) : (
          <p>Pas de données pour cette semaine.</p>
        )}
      </li>
    );
  }
  // Un tag ne s'affiche que s'il est au classement officiel relevé (CLAUDE.md, Données), même choisi par l'équipe gauloise.
  const officiel = isOfficialClan(semaine?.clans, goal.clan);
  const ecart = officiel ? clanGap(semaine?.clans ?? null, leClan.tag, goal.clan) : null;
  return (
    <li class="paris-fiche paris-objectif" data-testid="clan-objectif">
      <Icone nom="victoire" classe="paris-coupe" />
      <span>
        <small>L'objectif du clan</small>
        <b>{officiel ? `${leClan.tag} face à ${goal.clan}` : "Un clan à dépasser"}</b>
      </span>
      {semaine === undefined ? null : (
        <p class="tnum">
          {ecart !== null && semaine?.clans ? clanGoalSentence(goal.clan, ecart) : "Pas de données au classement relevé."}
          {ecart !== null && semaine?.clans && <small>Classement d'OpenFront arrêté au {fmtDayAndTime(semaine.clans.end)}</small>}
        </p>
      )}
    </li>
  );
}

/**
 * Le billet du membre : le nombre de victoires (au clavier, ou de -10 à +10), sa mise en pièces, et c'est parti. Posé, il ne
 * change plus et le billet le montre en grand. Le résultat de la semaine passée est rappelé, sans être proposé d'office.
 */
function Billet({ clan, p, passee }: { clan: LeClan; p: Predictions; passee: ClosedWeek | null }) {
  const [victoires, setVictoires] = useState("");
  const [mise, setMise] = useState(0);
  const [probleme, setProbleme] = useState<string | null>(null);
  const clos = predictionClosed(p.closesAt, Date.now());
  const derniere = passee?.result?.outcome === "regle" ? passee.result.wins : null;
  const nombre = /^\d+$/.test(victoires.trim()) ? Number(victoires.trim()) : null;
  /** La règle va un peu plus loin que le double de la semaine passée ; au-delà, le nombre s'écrit. */
  const haut = Math.max(100, Math.ceil(((derniere ?? 0) * 2) / 10) * 10);
  const pas = (d: number): void => {
    setVictoires(String(Math.max(0, Math.min(PREDICTION_MAX, (nombre ?? derniere ?? 0) + d))));
  };
  const choisir = (j: number): void => {
    if (j > p.balance) return setProbleme(`Il te manque ${fmtCount(j - p.balance, "statère")} pour miser ${fmtInt(j)}.`);
    setProbleme(null);
    setMise(j);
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
  const pose = p.placed && p.mine !== null;
  /** Dès le 11 janvier 2027, le jeu paie chaque pari à sa cote ; la semaine du 4 janvier se partage encore la cagnotte. */
  const paye = jeuPaie(p.week);
  return (
    <form
      class="sug-bulle paris-billet"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pose && !clos && clan.occupe !== "pronostic") parier();
      }}
      data-testid="clan-pronostic-form"
    >
      <label for={pose || clos ? undefined : "clan-victoires"}>
        <Px t={pose ? "Ton pari" : "Combien de victoires ?"} couleur="encre" />
        <span class="tnum">{weekSpan(p.week)}</span>
      </label>
      {pose ? (
        <div class="paris-pose" data-testid="clan-pronostic-pose">
          <Px t={fmtInt(p.mine!)} couleur="encre" classe="clan-grand" dit={fmtCount(p.mine!, "victoire")} />
          <span>
            <b>{p.mine! > 1 ? "victoires" : "victoire"}</b>
            <span class="paris-mise tnum">
              {p.stake ? (
                <>
                  <Piece taille={24} echelle={1} />
                  {fmtCount(p.stake, "statère")}
                </>
              ) : (
                "pour l'honneur"
              )}
            </span>
          </span>
          {paye ? (
            <p>Posé : il ne change plus.{p.stake ? <> Pile, tu touches <span class="tnum">{fmtInt(gainDuPari(p.stake, 0))}</span>.</> : null}</p>
          ) : (
            <p>Posé : il ne change plus. Cagnotte : <span class="tnum">{fmtInt(p.pot)}</span>.</p>
          )}
        </div>
      ) : clos ? (
        <p class="sug-plein">{PREDICTION_CLOSED}{paye ? null : <> Cagnotte : <span class="tnum">{fmtInt(p.pot)}</span>.</>}</p>
      ) : (
        <>
          <div class="paris-score">
            <button type="button" aria-label="Dix de moins" onClick={() => pas(-10)}>-10</button>
            <button type="button" aria-label="Une de moins" onClick={() => pas(-1)}>-1</button>
            <span class="paris-chiffre">
              <Px t={nombre === null ? "?" : fmtInt(nombre)} couleur="or" relief="cerne" muet />
              <input id="clan-victoires" class="tnum" inputMode="numeric" autoComplete="off" maxLength={5} value={victoires} onInput={(e) => setVictoires((e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "")))} data-testid="clan-pronostic-victoires" />
            </span>
            <button type="button" aria-label="Une de plus" onClick={() => pas(1)}>+1</button>
            <button type="button" aria-label="Dix de plus" onClick={() => pas(10)}>+10</button>
            <div class="paris-regle" style={`--part:${Math.min(1, (nombre ?? 0) / haut)};--avant:${(derniere ?? 0) / haut}`}>
              <input type="range" min={0} max={haut} value={Math.min(haut, nombre ?? derniere ?? 0)} aria-label="Nombre de victoires" onInput={(e) => setVictoires(e.currentTarget.value)} />
              {derniere !== null && (
                <button type="button" onClick={() => setVictoires(String(derniere))}>
                  <span class="tnum">{fmtInt(derniere)} la semaine passée</span>
                </button>
              )}
            </div>
          </div>
          <fieldset class="paris-jetons">
            <legend>
              <Px t="Ta mise" couleur="encre" />
              <span class="paris-solde tnum">
                Tu as <Piece taille={16} echelle={1} />
                {fmtInt(p.balance)}
              </span>
            </legend>
            {/* Tous les jetons restent sur la table ; ceux au-dessus du solde sont ternis, et disent ce qu'il manque. */}
            {[0, ...JETONS.filter((j) => j <= p.stakeMax)].map((j) => (
              <button key={j} type="button" aria-disabled={j > p.balance ? "true" : undefined} aria-pressed={mise === j} aria-label={j === 0 ? "Pour l'honneur, sans mise" : fmtCount(j, "statère")} data-jeton={j} onClick={() => choisir(j)} data-testid={`clan-jeton-${j}`}>
                <i aria-hidden="true" style={`--i:${urlDeLaPlanche(`jeton-d-or|${j}`, () => jetonDOr(j))}`} />
                <span>
                  <Px t={j === 0 ? "0" : fmtInt(j)} couleur="or" relief="cerne" muet />
                </span>
              </button>
            ))}
          </fieldset>
          <ul class="paris-cotes" aria-label={paye ? "Les cotes, selon ton écart au résultat" : "Les cotes, si tu es seul au plus près"} data-testid="clan-cotes">
            {(paye ? COTES : COTES_DE_LA_CAGNOTTE).map((c) => (
              <li key={c.fois} data-fois={c.fois}>
                <b>{c.mot}</b>
                <span class="tnum">{String(c.fois).replace(".", ",")} fois</span>
                {mise > 0 && (
                  <strong class="tnum">
                    <Piece taille={16} echelle={1} />
                    {fmtInt(paye ? gainALaCote(mise, c.fois) : gainPossible(mise, p.pot, c.fois))}
                  </strong>
                )}
              </li>
            ))}
          </ul>
          <p class="paris-dit">{paye ? "Le jeu paie ton pari, sans dépendre des autres." : mise > 0 ? `Si tu es seul au plus près. Cagnotte avec ta mise : ${fmtInt(p.pot + mise)}. Le reste est rendu aux autres.` : `Le plus près gagne sa mise, multipliée par sa cote. Cagnotte : ${fmtInt(p.pot)}. Le reste est rendu aux autres.`}</p>
          <div class="sug-envoi">
            <button type="submit" class="jeu-btn jeu-n9" disabled={clan.occupe === "pronostic"} data-testid="clan-pronostic-poser">
              <Px t={mise > 0 ? `Parier ${fmtInt(mise)}` : "Parier"} couleur="encre" dit={mise > 0 ? `Poser mon pronostic avec ${fmtCount(mise, "statère")}` : "Poser mon pronostic pour l'honneur"} />
            </button>
            <span class="tnum">Ouvert {closesLabel(p.closesAt)}, 7 jours avant le résultat. Un pari posé ne change plus.</span>
          </div>
        </>
      )}
      {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
      <Retour clan={clan} cles={["pronostic"]} />
    </form>
  );
}

/**
 * La semaine qui se joue : ses paris sont clos depuis son lundi 0 h et ses mises attendent le résultat. Ce que chacun a dit
 * se voit depuis la clôture ; les victoires relevées jusqu'ici sont provisoires, sans plus près avant la fin de la semaine.
 * Elles s'écrivent en grand, avec la semaine passée (`avant`) pour repère, sauf si l'objectif du clan les compte déjà (`compte` faux).
 */
function SemaineEnCours({ week, semaine, gaulois, avant, compte }: { week: ClosedWeek | null; semaine: ClanWeekFile | null | undefined; gaulois: GauloisDuClan; avant: number | null; compte: boolean }) {
  if (!week || week.guesses.length === 0) return <li class="sug-vide">Aucun pari en jeu.</li>;
  const bilan = closedSummary(week, semaine ? clanWeekOf(semaine.weeks, week.week) : null);
  return (
    <>
      {week.pot > 0 && (
        <li class="paris-total tnum">
          <Piece taille={24} echelle={1} />
          <span>{fmtCount(week.pot, "statère")} en jeu</span>
        </li>
      )}
      {compte && bilan.wins !== null && semaine?.until && (
        <li class="paris-fiche paris-direct" data-testid="clan-en-cours-victoires">
          <Px t={fmtInt(bilan.wins)} couleur="or" relief="cerne" classe="clan-grand" dit={fmtInt(bilan.wins)} />
          <span>
            <b>{bilan.wins > 1 ? "victoires" : "victoire"} {bilan.status === "final" ? "en tout" : "pour l'instant"}</b>
            <small class="tnum">{bilan.status === "final" ? "Semaine entièrement relevée" : `Relevé le ${fmtDayAndTime(semaine.until)}`}</small>
          </span>
          {avant !== null && avant > 0 && (
            <>
              <Barre part={bilan.wins / avant} texte="" teinte={bilan.wins >= avant ? "vert" : "or"} />
              <p class="tnum">
                <small>{fmtInt(avant)} la semaine passée</small>
              </p>
            </>
          )}
        </li>
      )}
      {bilan.guesses.map((g, i) => (
        <Ligne key={`${g.name}-${i}`} nom={g.name} moi={g.mine} gaulois={gaulois} mise={g.stake} dit={g.wins} />
      ))}
    </>
  );
}

/** La dernière semaine finie : les victoires du clan en grand, le plus près sur son or (tous, à égalité), puis les autres. */
function SemainePassee({ week, semaine, gaulois }: { week: ClosedWeek; semaine: ClanWeekFile | null | undefined; gaulois: GauloisDuClan }) {
  const bilan = closedSummary(week, semaine ? clanWeekOf(semaine.weeks, week.week) : null);
  const pres = bilan.closest.slice(0, 3);
  return (
    <>
      <li class="paris-fiche paris-resultat">
        <Px t={bilan.wins === null ? "?" : fmtInt(bilan.wins)} couleur="encre" classe="clan-grand" dit={bilan.wins === null ? "Pas de données" : fmtCount(bilan.wins, "victoire")} />
        <span>
          <b>{bilan.wins === null ? "Pas de données" : "victoires du clan"}</b>
          <small class="tnum">{weekSpan(week.week)}</small>
        </span>
      </li>
      {pres.length > 0 && (
        <li class="paris-gagnants" data-testid="clan-passee-gagnants">
          <Px t={pres.length > 1 ? "Les plus près" : "Le plus près"} couleur="encre" />
          {pres.map((g) => (
            <div key={g.name}>
              <Buste tenue={tenueDe(gaulois, g.name)} echelle={2} classe="clan-buste-tete" />
              <span>
                <b>{g.mine ? "Toi" : g.name}</b>
                <small class="tnum">a dit {fmtInt(g.wins)}</small>
              </span>
              {(g.gain ?? 0) > 0 && (
                <span class="paris-mise tnum">
                  <Piece taille={24} echelle={1} />
                  {g.rendu ? `${fmtInt(g.gain ?? 0)} rendu${(g.gain ?? 0) > 1 ? "s" : ""}` : `+${fmtInt(g.gain ?? 0)}`}
                </span>
              )}
            </div>
          ))}
        </li>
      )}
      {bilan.guesses
        .filter((g) => !pres.some((q) => q.name === g.name))
        .map((g, i) => (
          <Ligne key={`${g.name}-${i}`} nom={g.name} moi={g.mine} gaulois={gaulois} mise={g.stake} dit={g.wins} gain={g.gain} rendu={g.rendu ?? false} />
        ))}
      {bilan.mine && (
        <li class="paris-moi tnum">
          <b>Toi :</b> {fmtInt(bilan.mine.wins)}, {moneyWords(bilan.mine, bilan.settled)}
        </li>
      )}
    </>
  );
}
