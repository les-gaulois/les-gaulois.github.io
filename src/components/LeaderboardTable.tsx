import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtInt, fmtPct, fmtScore } from "../lib/format";
import { motionAllowed } from "../lib/fx/motion";
import { searchClans, winRate, type RankedClan } from "../lib/stats";

interface Props {
  clans: RankedClan[];
  tag: string;
}

/** Sur téléphone, les 105 clans faisaient plus de 20 écrans : les suivants restent dans la page, repliés. */
const FIRST_ROWS = 25;

/** Les colonnes qu'on peut trier. Le rang écrit reste toujours celui de la liste officielle. */
const COLONNES = [
  { cle: "games", nom: "Parties", large: true },
  { cle: "wins", nom: "Victoires", large: true },
  { cle: "losses", nom: "Défaites", large: true },
  { cle: "taux", nom: "Taux", large: true },
  { cle: "weightedWins", nom: "Points gagnés", large: false },
  { cle: "weightedLosses", nom: "Points perdus", large: true },
  { cle: "weightedWLRatio", nom: "Ratio", large: false },
] as const;
type Cle = (typeof COLONNES)[number]["cle"];
const valeur = (c: RankedClan, cle: Cle): number => (cle === "taux" ? (winRate(c.wins, c.games) ?? -1) : c[cle]);

function Rows({ clans, tag, best, caption, tri, onTri }: { clans: RankedClan[]; tag: string; best: number; caption: string; tri: Cle; onTri?: (cle: Cle) => void }) {
  return (
    <div class="ac-tableau cl-tableau">
      <table>
        <caption class="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Rang</th>
            <th scope="col">Clan</th>
            {COLONNES.map((c) => (
              <th key={c.cle} scope="col" class={c.large ? "ac-large-seul" : undefined} aria-sort={onTri && tri === c.cle ? "descending" : undefined}>
                {onTri ? <button type="button" onClick={() => onTri(c.cle)}>{c.nom}</button> : c.nom}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {clans.map((c) => (
            <tr key={c.clanTag} data-clan={c.clanTag} data-nous={c.clanTag === tag ? "" : undefined} class={c.clanTag === tag ? "row-highlight" : undefined} data-testid="leaderboard-row">
              <td>{c.rank}</td>
              <th scope="row">
                [{c.clanTag}]
                <small class="cl-petit"><span>{fmtInt(c.games)} parties, {fmtPct(winRate(c.wins, c.games))}</span> <span>{fmtInt(c.wins)} victoires</span></small>
              </th>
              <td class="ac-large-seul">{fmtInt(c.games)}</td>
              <td class="ac-large-seul">{fmtInt(c.wins)}</td>
              <td class="ac-large-seul">{fmtInt(c.losses)}</td>
              <td class="ac-large-seul">{fmtPct(winRate(c.wins, c.games))}</td>
              <td class="ac-points" style={{ "--w": `${Math.max(0, (c.weightedWins / best) * 100).toFixed(1)}%` }}>
                <span>
                  <i class="ac-piste" aria-hidden="true"><i /></i>
                  {fmtScore(c.weightedWins)}
                </span>
              </td>
              <td class="ac-large-seul">{fmtScore(c.weightedLosses)}</td>
              <td>{fmtScore(c.weightedWLRatio)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LeaderboardTable({ clans, tag }: Props) {
  const [query, setQuery] = useState("");
  const [tri, setTri] = useState<Cle>("weightedWins");
  const searchField = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const avant = useRef<Map<string, number> | null>(null);
  // Le visiteur a pu taper avant que la page devienne interactive.
  useEffect(() => {
    if (searchField.current?.value) setQuery(searchField.current.value);
  }, []);
  const ranges = useMemo(() => (tri === "weightedWins" ? clans : [...clans].sort((a, b) => valeur(b, tri) - valeur(a, tri) || a.rank - b.rank)), [clans, tri]);
  const rows = useMemo(() => searchClans(ranges, query), [ranges, query]);
  const best = useMemo(() => Math.max(1, ...clans.map((c) => c.weightedWins)), [clans]);
  // Une recherche montre tout ce qu'elle trouve. Sinon, le clan reste toujours dans la première liste.
  const searching = query.trim() !== "";
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (searching) setMoreOpen(false);
  }, [searching]);
  const first = searching ? rows : rows.filter((c, i) => i < FIRST_ROWS || c.clanTag === tag);
  const rest = searching ? [] : rows.filter((c, i) => i >= FIRST_ROWS && c.clanTag !== tag);

  const lignes = (): HTMLElement[] => [...(liste.current?.querySelectorAll<HTMLElement>("tr[data-clan]") ?? [])];
  const trier = (cle: Cle): void => {
    avant.current = new Map(lignes().map((l) => [l.dataset["clan"] ?? "", l.getBoundingClientRect().top]));
    setTri(cle);
  };
  // Chaque ligne glisse de son ancienne place à la nouvelle.
  useLayoutEffect(() => {
    const places = avant.current;
    avant.current = null;
    if (!places || !motionAllowed()) return;
    for (const l of lignes()) {
      const de = places.get(l.dataset["clan"] ?? "");
      const ecart = de === undefined ? 0 : de - l.getBoundingClientRect().top;
      if (ecart) l.animate([{ transform: `translateY(${ecart}px)` }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.2,.9,.2,1)" });
    }
  }, [tri]);

  return (
    <div ref={liste}>
      <div class="cl-outils">
        <label htmlFor="clan-search">
          <span class="sr-only">Rechercher un clan</span>
          <input ref={searchField} id="clan-search" class="field" type="search" placeholder="Chercher un clan" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        {/* Sans recherche, « 108 clans sur 108 » disait deux fois le même nombre : seulement le nombre de clans listés. */}
        <p class="tnum" role="status">
          {searching ? `${rows.length} clan${rows.length > 1 ? "s" : ""} sur ${clans.length}` : `${clans.length} clan${clans.length > 1 ? "s" : ""} dans la liste`}
        </p>
      </div>

      {rows.length === 0 ? (
        <p class="card mt-4 p-5 text-muted">Aucun clan ne correspond à « {query.trim()} » dans la liste officielle.</p>
      ) : (
        <>
          <Rows clans={first} tag={tag} best={best} tri={tri} onTri={trier} caption="Classement officiel des clans OpenFront" />
          {rest.length > 0 && (
            <details class="cl-suite" data-testid="leaderboard-more" onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
              <summary class="ps-bouton">{moreOpen ? "Masquer" : "Voir"} les {rest.length} autres clans</summary>
              <Rows clans={rest} tag={tag} best={best} tri={tri} caption="Classement officiel, clans suivants" />
            </details>
          )}
        </>
      )}
    </div>
  );
}
