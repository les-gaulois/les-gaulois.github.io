import { useMemo, useState } from "preact/hooks";
import AnimatedNumber from "./AnimatedNumber";
import Montagne, { type Marcheur, type Sommet } from "./progression/Montagne";
import { fmtDate, fmtDay, fmtDec1, fmtInt, fmtPct, fmtRank, fmtScore, NO_DATA } from "../lib/format";
import { barres, bilanDeLaPeriode, type Barre } from "../lib/progression";
import type { HistorySnapshot } from "../lib/schemas";
import { bucketize, type Bucket, type DayStat, type RangeKey } from "../lib/sessions";

type Mesure = "score" | "rang" | "membres";
const MESURES: Readonly<Record<Mesure, { nom: string; lire: (h: HistorySnapshot) => number | null; ecrire: (n: number) => string; unite: string; mot: (n: number) => string }>> = {
  score: { nom: "Score", lire: (h) => h.score, ecrire: (n) => fmtInt(Math.round(n)), unite: " points", mot: (n) => (n > 1 ? "points" : "point") },
  rang: { nom: "Rang", lire: (h) => h.rank, ecrire: fmtRank, unite: " au classement", mot: (n) => (n > 1 ? "places" : "place") },
  membres: { nom: "Membres", lire: (h) => h.membersTotal, ecrire: fmtInt, unite: " membres", mot: (n) => (n > 1 ? "membres" : "membre") },
};
const CLES = ["score", "rang", "membres"] as const;

const jourComplet = (jour: string): string => fmtDate(`${jour}T12:00:00Z`);
const bucketLabel = (b: Bucket) => (b.date === b.endDate ? fmtDay(b.date) : `${fmtDay(b.date)} au ${fmtDay(b.endDate)}`);
const nomDuMois = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "short" });

/** Ce qui a bougé : une flèche, le nombre et le mot. La couleur ne dit rien seule. */
function Ecart({ d, mot, suite = "" }: { d: number; mot: string; suite?: string }) {
  if (d === 0) return <small>inchangé{suite}</small>;
  return (
    <small class={d > 0 ? "pr-plus" : "pr-moins"}>
      <span aria-hidden="true">{d > 0 ? "▲" : "▼"}</span>
      <span class="sr-only">{d > 0 ? "plus" : "moins"}</span> {mot}
      {suite}
    </small>
  );
}

const L = 1200;
const H = 320;
function Barres({ liste, parMois }: { liste: Barre[]; parMois: boolean }) {
  const [vise, setVise] = useState<number | null>(null);
  const max = Math.max(1, ...liste.map((b) => Math.max(b.wins, b.losses)));
  const pas = (L - 40) / Math.max(1, liste.length);
  const large = Math.min(46, pas * 0.38);
  const sol = H - 28;
  const haut = (n: number): number => Math.max(4, (n * (sol - 26)) / max);
  const nom = (b: Barre): string => (parMois ? nomDuMois.format(new Date(`${b.date}T00:00:00Z`)) : fmtDay(b.date));
  const barre = (x: number, n: number, couleur: string) => (n > 0 ? <path d={`M${x} ${sol}v${4 - haut(n)}q0-4 4-4h${large - 8}q4 0 4 4V${sol}z`} fill={couleur} /> : null);
  const lue = vise === null ? null : liste[vise];
  return (
    <figure class="ps-verre ps-graphe" data-graphique>
      <figcaption>
        <span class="ps-graphe-cle" style={{ "--c": "#3987e5" }}>Victoires</span>
        <span class="ps-graphe-cle" style={{ "--c": "#e8415a" }}>Défaites</span>
      </figcaption>
      <div class="ps-graphe-defile" tabIndex={0} role="group" aria-label="Le graphique, à faire défiler sur un petit écran" onPointerLeave={() => setVise(null)}>
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Victoires et défaites ${parMois ? "par mois" : "par jour"}`}>
          <path d={`M20 ${sol}H${L - 20}`} stroke="#33437f" />
          {liste.map((b, i) => {
            const x = 20 + pas * (i + 0.5);
            return (
              <g key={b.cle} data-testid="barre" class="pr-barre" style={{ "--i": i }} onPointerEnter={() => setVise(i)} onPointerDown={() => setVise(i)}>
                <rect x={x - pas / 2} y={0} width={pas} height={H} fill={vise === i ? "#ffffff14" : "transparent"} />
                {barre(x - large - 1, b.wins, "#3987e5")}
                {barre(x + 1, b.losses, "#e8415a")}
                {liste.length < 13 && (
                  <>
                    <text x={x - large / 2 - 1} y={sol - haut(b.wins) - 7} text-anchor="middle">{fmtInt(b.wins)}</text>
                    <text x={x + large / 2 + 1} y={sol - haut(b.losses) - 7} text-anchor="middle">{fmtInt(b.losses)}</text>
                  </>
                )}
                {i % Math.ceil(liste.length / 10) === 0 && <text x={x} y={H - 6} text-anchor="middle">{nom(b)}</text>}
              </g>
            );
          })}
        </svg>
        {lue && vise !== null && (
          <p class="ps-bulle" data-testid="chart-label" style={{ left: `${((20 + pas * (vise + 0.5)) / L) * 100}%` }} aria-hidden="true">
            <b>{nom(lue)}</b>
            <span>{fmtInt(lue.wins)} {lue.wins > 1 ? "victoires" : "victoire"}</span>
            <span>{fmtInt(lue.losses)} {lue.losses > 1 ? "défaites" : "défaite"}</span>
          </p>
        )}
      </div>
    </figure>
  );
}

interface Props {
  days: DayStat[];
  history: HistorySnapshot[];
  /** « Depuis avril » : le mois de création du clan. */
  depuis: string;
  marcheur: Marcheur;
}

export default function ProgressCharts({ days, history, depuis, marcheur }: Props) {
  const [range, setRange] = useState<RangeKey>("30");
  const [mesure, setMesure] = useState<Mesure>("score");
  const toute = range === "all";
  const bilan = useMemo(() => bilanDeLaPeriode(days, range), [days, range]);
  const liste = useMemo(() => barres(bilan.jours, range), [bilan, range]);
  const buckets = useMemo(() => bucketize(bilan.jours, toute ? 7 : 1), [bilan, toute]);
  const snaps = useMemo(() => (toute ? history : history.slice(-Number(range))), [history, range, toute]);
  const { lire, ecrire, unite } = MESURES[mesure];
  // Le premier au classement est en haut de la montagne.
  const sommets = useMemo<Sommet[]>(() => snaps.map((h) => ({ date: h.date, altitude: lire(h) === null ? null : mesure === "rang" ? -lire(h)! : lire(h) })), [snaps, lire, mesure]);

  if (days.length === 0) {
    return <p class="card p-6 text-center text-muted">Pas de données : aucune session n'a encore été collectée.</p>;
  }
  const premier = snaps[0];
  const dernier = snaps.at(-1);
  const dit = (i: number) => {
    const h = snaps[i];
    const v = h ? lire(h) : null;
    return { jour: h ? jourComplet(h.date) : "", valeur: v === null ? (mesure === "rang" ? "Hors classement" : NO_DATA) : `${ecrire(v)}${unite}` };
  };
  const { avant } = bilan;
  const suite = ` sur les ${range} jours d'avant`;
  const debut = bilan.jours[0];
  const bout = bilan.jours.at(-1);

  return (
    <div>
      <div class="ps-choix pr-periode" role="group" aria-label="Période affichée">
        {([["7", "7 jours"], ["30", "30 jours"], ["all", `Depuis ${depuis}`]] as const).map(([cle, nom]) => (
          <button key={cle} type="button" aria-pressed={range === cle} onClick={() => setRange(cle)}>{nom}</button>
        ))}
      </div>

      {snaps.length > 1 && premier && dernier ? (
        <>
          <Montagne sommets={sommets} dit={dit} etiquette={`${MESURES[mesure].nom} du clan, jour après jour`} marcheur={marcheur} />
          <div class="pr-bornes" aria-hidden="true">
            <span>{fmtDay(premier.date)}{toute ? ", premier relevé" : ""}</span>
            <span>{fmtDay(dernier.date)}</span>
          </div>
        </>
      ) : (
        <p class="card p-5 text-muted">La montagne se dessine à partir de deux relevés.</p>
      )}
      {premier && dernier && (
        <div class="pr-mesures" role="group" aria-label="Mesure de la montagne">
          {CLES.map((cle) => {
            const m = MESURES[cle];
            const a = m.lire(premier);
            const b = m.lire(dernier);
            // Un rang qui baisse est une place gagnée.
            const d = a === null || b === null ? null : cle === "rang" ? a - b : Math.round(b) - Math.round(a);
            return (
              <button key={cle} type="button" class="ps-verre" aria-pressed={mesure === cle} onClick={() => setMesure(cle)}>
                <span>{m.nom}</span>
                <strong>{b === null ? (cle === "rang" ? "Hors classement" : NO_DATA) : m.ecrire(b)}</strong>
                {d !== null && <Ecart d={d} mot={`${fmtInt(Math.abs(d))} ${m.mot(Math.abs(d))}`} />}
              </button>
            );
          })}
        </div>
      )}

      <section class="mt-section" aria-labelledby="parties-titre">
        <div class="ps-tete">
          <h2 id="parties-titre" class="section-title">Les parties du clan</h2>
          {debut && bout && <p>Du {jourComplet(debut.date)} au {jourComplet(bout.date)}</p>}
        </div>
        <dl class="ps-verre pr-chiffres" aria-live="polite">
          <div>
            <dt>Parties</dt>
            <dd><AnimatedNumber value={bilan.parties} format={fmtInt} testId="summary-Parties" /></dd>
            {avant && <dd><Ecart d={bilan.parties - avant.parties} mot={fmtInt(Math.abs(bilan.parties - avant.parties))} suite={suite} /></dd>}
          </div>
          <div>
            <dt>Victoires</dt>
            <dd><AnimatedNumber value={bilan.victoires} format={fmtInt} testId="summary-Victoires" /></dd>
            {avant && <dd><Ecart d={bilan.victoires - avant.victoires} mot={fmtInt(Math.abs(bilan.victoires - avant.victoires))} suite={suite} /></dd>}
          </div>
          <div>
            <dt>Taux de victoire</dt>
            <dd><AnimatedNumber value={bilan.taux} format={fmtPct} testId="summary-Taux de victoire" /></dd>
            {avant && avant.taux !== null && bilan.taux !== null && <dd><Ecart d={Math.round((bilan.taux - avant.taux) * 10) / 10} mot={`${fmtDec1(Math.abs(bilan.taux - avant.taux))} ${Math.abs(bilan.taux - avant.taux) >= 2 ? "points" : "point"}`} suite={suite} /></dd>}
          </div>
          {bilan.meilleur && (
            <div>
              <dt>Le meilleur jour, le {fmtDay(bilan.meilleur.date)}</dt>
              <dd><AnimatedNumber value={bilan.meilleur.wins} format={fmtInt} /></dd>
              <dd><small>{bilan.meilleur.wins > 1 ? "victoires" : "victoire"}</small></dd>
            </div>
          )}
        </dl>
        {/* La clé relance la pousse des barres à chaque changement de période. */}
        <Barres key={range} liste={liste} parMois={toute} />
      </section>

      <div class="mt-section">
        <details class="fold">
          <summary>Voir le tableau des parties</summary>
          <div class="mt-3 max-h-96 overflow-auto" tabIndex={0} role="region" aria-label="Tableau des parties, zone défilante">
            <table class="data-table tnum w-full text-sm">
              <caption class="sr-only">Parties, victoires, défaites et taux par période</caption>
              <thead>
                <tr>
                  <th scope="col">Période</th>
                  <th scope="col" class="num">Parties</th>
                  <th scope="col" class="num">Victoires</th>
                  <th scope="col" class="num">Défaites</th>
                  <th scope="col" class="num">Taux</th>
                </tr>
              </thead>
              <tbody>
                {[...buckets].reverse().map((b) => (
                  <tr key={b.date}>
                    <td>{bucketLabel(b)}</td>
                    <td class="num">{fmtInt(b.games)}</td>
                    <td class="num">{fmtInt(b.wins)}</td>
                    <td class="num">{fmtInt(b.losses)}</td>
                    <td class="num">{fmtPct(b.winRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        {snaps.length > 0 && (
          <details class="fold">
            <summary>Voir le tableau des relevés</summary>
            <div class="mt-3 max-h-96 overflow-auto" tabIndex={0} role="region" aria-label="Tableau des relevés, zone défilante">
              <table class="data-table tnum w-full text-sm">
                <caption class="sr-only">Rang, score et nombre de membres relevés chaque jour</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col" class="num">Rang</th>
                    <th scope="col" class="num">Score</th>
                    <th scope="col" class="num">Membres</th>
                  </tr>
                </thead>
                <tbody>
                  {[...snaps].reverse().map((h) => (
                    <tr key={h.date}>
                      <td>{fmtDay(h.date)}</td>
                      <td class="num">{h.rank === null ? "Hors classement" : h.rank}</td>
                      <td class="num">{fmtScore(h.score)}</td>
                      <td class="num">{fmtInt(h.membersTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
