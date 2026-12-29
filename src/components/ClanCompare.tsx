import { useEffect, useMemo, useState } from "preact/hooks";
import LineChart from "./LineChart";
import { clanFigures, firstRival, gapPoints, type ClanFigures, type ScoreHistory } from "../lib/compare";
import { fmtCount, fmtDay, fmtDec1, fmtGap, fmtInt, fmtPct, fmtRank, fmtScore, NO_DATA } from "../lib/format";
import type { FaceOff } from "../lib/games";
import { findClan, type RankedClan } from "../lib/stats";

/** `poids` : ce que mesure la barre ; plus elle est longue, mieux c'est, sauf les défaites, qui ne disent que leur nombre. */
const ROWS: { label: string; value: (f: ClanFigures) => string; poids: (f: ClanFigures) => number | null; neutre?: boolean }[] = [
  { label: "Rang", value: (f) => fmtRank(f.rank), poids: (f) => 1 / f.rank },
  { label: "Score", value: (f) => fmtScore(f.score), poids: (f) => f.score },
  { label: "Parties", value: (f) => fmtInt(f.games), poids: (f) => f.games },
  { label: "Victoires", value: (f) => fmtInt(f.wins), poids: (f) => f.wins },
  { label: "Défaites", value: (f) => fmtInt(f.losses), poids: (f) => f.losses, neutre: true },
  { label: "Taux de victoire", value: (f) => fmtPct(f.rate), poids: (f) => f.rate },
  { label: "Victoires par défaite, pondérées", value: (f) => fmtScore(f.wlRatio), poids: (f) => f.wlRatio },
  { label: "Joueurs du clan par partie", value: (f) => (f.playersPerGame === null ? NO_DATA : fmtDec1(f.playersPerGame)), poids: (f) => f.playersPerGame },
];


interface Props {
  clans: RankedClan[];
  tag: string;
  /** Les face-à-face publiés sur la page : `[]` s'ils sont suspendus. */
  faceOffs: FaceOff[];
  /** Le fichier des scores relevés chaque jour. */
  src: string;
  /** Les clans dont la course avec nos voisins, plus haut dans la page, écrit déjà l'écart (`tagsInRace`) : le comparateur y renvoie au lieu de le redire. */
  inRace?: string[];
  /** L'ancre de la course dans la page. */
  raceHref?: string;
  /** Le titre du bloc, à côté du choix du clan. */
  titre: string;
}

/** Deux clans de la liste officielle, côte à côte. Rien n'est noté : le rang et le score sont ceux de la liste, et le reste se calcule à partir de ses chiffres. */
export default function ClanCompare({ clans, tag, faceOffs, src, inRace = [], raceHref, titre }: Props) {
  const me = useMemo(() => findClan(clans, tag), [clans, tag]);
  const [selected, setSelected] = useState(firstRival(clans, tag)?.clanTag ?? "");
  const [history, setHistory] = useState<ScoreHistory | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((json: ScoreHistory) => {
        if (!cancelled) setHistory(json);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  const other = useMemo(() => clans.find((c) => c.clanTag === selected) ?? null, [clans, selected]);
  if (!me || !other) return null;
  const mine = clanFigures(me);
  const theirs = clanFigures(other);
  const faceOff = faceOffs.find((row) => row.tag === theirs.tag) ?? null;
  const points = history ? gapPoints(history, mine.tag, theirs.tag) : [];
  // Un clan qui a sa courbe dans la course : son écart et sa courbe y sont déjà, le comparateur ne les redit pas.
  const raced = raceHref !== undefined && inRace.includes(theirs.tag.toUpperCase());

  return (
    <div>
      <div class="ps-tete">
        <h2 id="compare-title" class="section-title scroll-mt-24">{titre}</h2>
        <label htmlFor="compare-clan">
          <span class="sr-only">Clan à comparer</span>
          <select id="compare-clan" class="field" value={selected} onChange={(e) => setSelected(e.currentTarget.value)}>
            {clans
              .filter((c) => c.clanTag !== me.clanTag)
              .map((c) => (
                <option key={c.clanTag} value={c.clanTag}>{fmtRank(c.rank)}, [{c.clanTag}]</option>
              ))}
          </select>
        </label>
      </div>

      <div class="ps-verre rv-compa">
        <table class="tnum" data-testid="compare-table">
          <caption class="sr-only">Les chiffres de [{mine.tag}] et de [{theirs.tag}] dans la liste officielle, sur 90 jours</caption>
          <thead>
            <tr>
              <th scope="col">[{mine.tag}]</th>
              <th scope="col"><span class="sr-only">Mesure</span></th>
              <th scope="col">[{theirs.tag}]</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const a = row.poids(mine);
              const b = row.poids(theirs);
              const plus = Math.max(a ?? 0, b ?? 0) || 1;
              const mieux = row.neutre || a === null || b === null || a === b ? null : a > b ? "nous" : "eux";
              return (
                <tr key={row.label} data-testid="compare-row" data-mieux={mieux}>
                  <td style={{ "--w": `${((a ?? 0) / plus) * 100}%` }}><div><strong>{row.value(mine)}</strong><i aria-hidden="true" /></div></td>
                  <th scope="row">{row.label}</th>
                  <td style={{ "--w": `${((b ?? 0) / plus) * 100}%` }}><div><i aria-hidden="true" /><strong>{row.value(theirs)}</strong></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div class="space-y-4 pt-5">
          {/* Une seule annonce, qui reste en place quand on change de clan : l'écart, ou le renvoi à la course qui l'écrit déjà. */}
          <div role="status">
            {raced ? (
              <p class="text-muted" data-testid="compare-gap-race">
                L'écart avec [{theirs.tag}] est plus haut, dans <a href={raceHref}>nos voisins au classement</a>.
              </p>
            ) : (
              <p class="tnum font-display text-xl font-bold" data-testid="compare-gap">
                {fmtGap(mine.score - theirs.score)} pour [{mine.tag}]
              </p>
            )}
          </div>
          {/* L'écart du jour est écrit juste au-dessus : la courbe ne le répète ni en grand ni sous son titre, qui ne garde que la date. */}
          {!raced && points.length > 0 && <LineChart key={theirs.tag} title={`Écart de score avec [${theirs.tag}], jour après jour`} points={points} format={fmtGap} showValue={false} valueInLine={false} />}
          {!raced && points.length > 1 && (
            <details class="fold" data-testid="compare-gap-table">
              <summary>Voir le tableau de l'écart</summary>
              <div class="mt-3 max-h-96 overflow-auto" tabIndex={0} aria-label="Tableau de l'écart, zone défilante">
                <table class="data-table tnum w-full text-sm">
                  <caption class="sr-only">Écart de score entre [{mine.tag}] et [{theirs.tag}], relevé chaque jour. Positif : [{mine.tag}] est devant.</caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col" class="num">Écart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...points].reverse().map((p) => (
                      <tr key={p.date}>
                        <td>{fmtDay(p.date)}</td>
                        <td class="num">{p.value === null ? NO_DATA : `${p.value >= 0 ? "+" : "−"}${fmtScore(Math.abs(p.value))}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {!raced && failed && <p class="text-sm text-muted" role="status">La courbe de l'écart n'a pas pu être chargée. Les chiffres du tableau restent valables.</p>}
          <p class="tnum text-sm text-muted" data-testid="compare-face-off">
            {faceOff
              ? `Face-à-face, sur les parties dont le détail est lu : ${fmtCount(faceOff.meetings, "partie")}. L'équipe de [${mine.tag}] gagne ${fmtInt(faceOff.ours)} fois, celle de [${theirs.tag}] ${fmtInt(faceOff.theirs)} fois, une autre équipe ${fmtInt(faceOff.others)} fois.`
              : `Pas de face-à-face à afficher avec [${theirs.tag}].`}
          </p>

        </div>
      </div>
    </div>
  );
}
