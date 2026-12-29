import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtCount, fmtDayAndTime, fmtInt, fmtMinutes, NO_DATA } from "../lib/format";
import type { GauloisDuJournal } from "../lib/gaulois-site";
import { filterJournal, isFiltered, JOURNAL_FIRST_ROWS, journalChoices, journalCount, journalUnread, NO_FILTER, replayUrl, type JournalClan, type JournalFilter, type JournalRow } from "../lib/journal";
import { mapLabel } from "../lib/map-names";
import { formatLabel } from "../lib/results";

const PAGE = JOURNAL_FIRST_ROWS;
const RESULTS: { key: JournalFilter["result"]; label: string }[] = [
  { key: "all", label: "Toutes" },
  { key: "won", label: "Victoires" },
  { key: "lost", label: "Défaites" },
];

const clanList = (clans: JournalClan[]) => clans.map(([tag, players]) => `[${tag}] (${fmtInt(players)})`).join(", ");
const mapOf = (r: JournalRow) => (r.map === null ? NO_DATA : mapLabel(r.map));
const formatOf = (r: JournalRow) => (r.format === null ? NO_DATA : formatLabel(r.format));
const durationOf = (r: JournalRow) => (r.seconds === null ? NO_DATA : fmtMinutes(r.seconds));

function Result({ won }: { won: boolean }) {
  return (
    <span class="re-ruban" data-resultat={won ? "victoire" : "defaite"}>
      {won ? "Victoire" : "Défaite"}
    </span>
  );
}

/**
 * Une cible pour le doigt : 44 px de haut sur les cartes du téléphone, la seule commande de chacune ; 24 px dans le tableau
 * de l'ordinateur. La marge négative rend la place gagnée : le texte, la ligne du tableau et la carte gardent leur hauteur.
 * `link` garde l'allure d'un lien, et le lien reste un vrai lien (clic droit, nouvel onglet).
 */
function Replay({ row }: { row: JournalRow }) {
  return (
    <a
      href={replayUrl(row.id)}
      rel="noopener"
      class="link inline-flex min-h-11 min-w-11 items-center my-[calc((1lh_-_2.75rem)/2)] lg:min-h-6 lg:my-[calc((1lh_-_1.5rem)/2)]"
      aria-label={`Ouvrir sur OpenFront la partie du ${fmtDayAndTime(row.at)}`}
      data-testid="journal-replay"
    >
      Sur OpenFront
    </a>
  );
}

/** Le replay de la partie sur le site (« Revoir une partie »), s'il existe. Une cible de la même taille que « Sur OpenFront ». */
function Film({ row, base }: { row: JournalRow; base: string }) {
  return (
    <a
      href={`${base}/revoir?partie=${encodeURIComponent(row.id)}`}
      class="link inline-flex min-h-11 min-w-11 items-center my-[calc((1lh_-_2.75rem)/2)] lg:min-h-6 lg:my-[calc((1lh_-_1.5rem)/2)]"
      aria-label={`Revoir sur le site la partie du ${fmtDayAndTime(row.at)}`}
      data-testid="journal-film"
    >
      {/* Le triangle de la lecture : ce lien-là reste sur le site, et montre le replay. */}
      <svg class="mr-1.5 flex-none" viewBox="0 0 14 14" width="10" height="10" fill="currentColor" aria-hidden="true">
        <path d="M2 1l11 6-11 6z" />
      </svg>
      Revoir
    </a>
  );
}

/**
 * Le lien d'une partie, un seul : son replay sur le site s'il existe, sinon la partie sur OpenFront. La page « Revoir une
 * partie » donne elle-même le lien vers OpenFront : deux liens par ligne demandaient une phrase pour les distinguer (revue
 * du 18 novembre 2026).
 */
function Liens({ row, base, films }: { row: JournalRow; base: string; films: ReadonlySet<string> }) {
  return films.has(row.id) ? <Film row={row} base={base} /> : <Replay row={row} />;
}

/** Les Gaulois montrés sous une partie ; les autres sont comptés à la suite. */
const GAULOIS_PAR_PARTIE = 6;

/**
 * Les Gaulois d'une partie à revoir : le buste de chaque membre au pseudo public qui l'a jouée et qui a créé le sien, et
 * son pseudo, qui mène à sa fiche. Rien si personne n'est à montrer. Le dessin est décoratif : le pseudo est écrit à côté.
 */
function Gaulois({ row, base, gaulois }: { row: JournalRow; base: string; gaulois: GauloisDuJournal | undefined }) {
  const ids = gaulois?.parties[row.id] ?? [];
  if (!gaulois || ids.length === 0) return null;
  return (
    <span class="journal-gaulois" data-testid="journal-gaulois">
      {ids.slice(0, GAULOIS_PAR_PARTIE).map((id) => {
        const g = gaulois.portraits[id];
        if (!g) return null;
        return (
          <a key={id} class="pseudo" href={`${base}/membres/${encodeURIComponent(id)}`}>
            <span class="gaulois-portrait" aria-hidden="true" style={{ width: `${g.largeur}px`, height: `${g.buste}px` }}>
              <img src={`${base}${g.image}`} width={g.largeur} height={g.hauteur} alt="" loading="lazy" decoding="async" />
            </span>
            {g.username}
          </a>
        );
      })}
      {ids.length > GAULOIS_PAR_PARTIE && <span class="text-muted">et {fmtInt(ids.length - GAULOIS_PAR_PARTIE)} de plus</span>}
    </span>
  );
}

/** Les clans d'une partie. Une partie sans clan cité n'écrit rien : ce n'est pas la preuve qu'il n'y en avait aucun. */
function Clans({ row }: { row: JournalRow }) {
  if (row.rivals.length === 0 && row.allies.length === 0) return null;
  return (
    <>
      {row.rivals.length > 0 && <span class="block">Contre {clanList(row.rivals)}</span>}
      {row.allies.length > 0 && <span class="block">Avec {clanList(row.allies)}</span>}
    </>
  );
}

interface Props {
  /** Le fichier du journal entier. */
  src: string;
  initial: JournalRow[];
  /** Faux : les équipes des clans ne sont plus affichées, comme les face-à-face. */
  sides: boolean;
  /** Le chemin du site, pour les liens vers « Revoir une partie ». */
  base?: string;
  /** Les parties qui ont leur replay sur le site. */
  films?: string[];
  /** Les Gaulois des membres qui ont joué ces parties-là (src/lib/gaulois-site.ts). */
  gaulois?: GauloisDuJournal;
}

/**
 * Le journal entier : les premières lignes viennent de la page, le reste d'un fichier statique. Partagé avec la liste jour par
 * jour de « Revoir une partie » (PartiesParJour.tsx).
 */
export function useJournal(src: string, initial: JournalRow[]) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [all, setAll] = useState<JournalRow[]>(initial);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((json: JournalRow[]) => {
        // Le fichier est écrit au build à partir de données déjà validées par Zod.
        if (cancelled) return;
        if (!Array.isArray(json)) throw new Error("format");
        setAll(json);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [src, attempt]);
  return { state, all, retry: () => setAttempt((n) => n + 1) };
}

/**
 * Le journal des parties. Les premières lignes viennent de la page, donc se lisent sans JavaScript.
 * Le reste, et avec lui les filtres, arrive d'un fichier statique : le navigateur n'appelle jamais l'API d'OpenFront.
 */
export default function GamesJournal({ src, initial, sides, base = "", films: avecFilm = [], gaulois }: Props) {
  const films = useMemo(() => new Set(avecFilm), [avecFilm]);
  const { state, all, retry } = useJournal(src, initial);
  const [filter, setFilter] = useState<JournalFilter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const [focusRow, setFocusRow] = useState<number | null>(null);
  const firstChip = useRef<HTMLButtonElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const lines = useRef<HTMLDivElement>(null);

  const choices = useMemo(() => journalChoices(all), [all]);
  const maps = useMemo(() => choices.maps.map((key) => ({ key, label: mapLabel(key) })).sort((a, b) => a.label.localeCompare(b.label, "fr")), [choices]);
  const rows = useMemo(() => filterJournal(all, filter), [all, filter]);
  useEffect(() => setLimit(PAGE), [filter]);

  // Le bouton qui vient de servir peut disparaître : le clavier reprend à la première ligne ajoutée. Le tableau et les cartes coexistent, seul l'un des deux est visible.
  useEffect(() => {
    if (focusRow === null) return;
    const links = [...(lines.current?.querySelectorAll<HTMLElement>('[data-testid="journal-replay"], [data-testid="journal-film"]') ?? [])].filter((a) => a.offsetParent !== null);
    links[focusRow]?.focus();
    setFocusRow(null);
  }, [focusRow]);

  const ready = state === "ready";
  const visible = rows.slice(0, limit);
  const set = (change: Partial<JournalFilter>) => setFilter({ ...filter, ...change });
  const unread = ready ? journalUnread({ total: all.length, read: all.filter((r) => r.map !== null).length }, filter) : null;

  return (
    <div>
      <div class="re-outils flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Résultat" class="flex flex-wrap gap-2">
          {RESULTS.map((r, i) => (
            <button key={r.key} ref={i === 0 ? firstChip : undefined} type="button" class="chip" aria-pressed={filter.result === r.key} disabled={!ready} onClick={() => set({ result: r.key })}>
              {r.label}
            </button>
          ))}
        </div>
        <label class="block basis-full sm:max-w-52 sm:flex-1 sm:basis-40" htmlFor="journal-format">
          <span class="mb-1 block text-sm font-semibold">Format</span>
          <select id="journal-format" class="field" value={filter.format} disabled={!ready} onChange={(e) => set({ format: e.currentTarget.value })}>
            <option value="">Tous les formats</option>
            {choices.formats.map((key) => (
              <option key={key} value={key}>{formatLabel(key)}</option>
            ))}
          </select>
        </label>
        <label class="block basis-full sm:max-w-64 sm:flex-1 sm:basis-40" htmlFor="journal-map">
          <span class="mb-1 block text-sm font-semibold">Carte</span>
          <select id="journal-map" class="field" value={filter.map} disabled={!ready} onChange={(e) => set({ map: e.currentTarget.value })}>
            <option value="">Toutes les cartes</option>
            {maps.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </label>
        {sides && (
          <label class="block basis-full sm:max-w-52 sm:flex-1 sm:basis-40" htmlFor="journal-rival">
            <span class="mb-1 block text-sm font-semibold">Contre le clan</span>
            <select id="journal-rival" class="field" value={filter.rival} disabled={!ready} onChange={(e) => set({ rival: e.currentTarget.value })}>
              <option value="">Tous les clans</option>
              {choices.rivals.map((tag) => (
                <option key={tag} value={tag}>[{tag}]</option>
              ))}
            </select>
          </label>
        )}
        {isFiltered(filter) && (
          <button
            type="button"
            class="btn btn-ghost"
            onClick={() => {
              setFilter(NO_FILTER);
              firstChip.current?.focus();
            }}
          >
            Retirer les filtres
          </button>
        )}
      </div>

      <p class="tnum mt-3 text-sm text-muted" role="status" tabIndex={-1} ref={status} data-testid="journal-count">
        {ready ? `${journalCount(rows, filter)} ${fmtInt(visible.length)} ${visible.length > 1 ? "affichées" : "affichée"}.` : `Les ${fmtInt(initial.length)} dernières parties.`}
      </p>
      {unread && <p class="tnum mt-1 text-sm text-muted" data-testid="journal-unread">{unread}</p>}
      <p class="mt-1 max-w-3xl text-sm text-muted" data-testid="journal-link-note">
        Ouverte sur OpenFront, une partie ancienne peut s'arrêter sur « Rejoindre un salon privé ».
      </p>
      {state === "error" && (
        <div class="card mt-3 p-4" role="alert">
          <p class="font-semibold">Le reste du journal n'a pas pu être chargé : seules les dernières parties s'affichent, sans les filtres.</p>
          <button
            type="button"
            class="btn btn-ghost mt-3"
            onClick={() => {
              retry();
              status.current?.focus();
            }}
          >
            Réessayer
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <p class="card mt-4 p-5 text-muted" data-testid="journal-empty">Aucune partie ne correspond à ces filtres sur cette période.</p>
      ) : (
        <div ref={lines}>
          <div class="re-tableau ps-verre fx-block mt-4 hidden overflow-hidden lg:block">
            <table class="data-table tnum w-full text-sm [overflow-wrap:break-word]">
              <caption class="sr-only">Les parties du clan, de la plus récente à la plus ancienne</caption>
              <thead>
                <tr>
                  <th scope="col">Quand</th>
                  <th scope="col">Carte</th>
                  <th scope="col">Format</th>
                  <th scope="col" class="whitespace-nowrap">Gaulois</th>
                  {sides && <th scope="col">Autres clans</th>}
                  <th scope="col" class="num">Durée</th>
                  <th scope="col">Résultat</th>
                  <th scope="col"><span class="sr-only">Liens</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} data-testid="journal-row">
                    <td class="whitespace-nowrap">{fmtDayAndTime(r.at)}</td>
                    <td>{mapOf(r)}</td>
                    <td class="whitespace-nowrap">{formatOf(r)}</td>
                    <td>
                      <span class="whitespace-nowrap">{fmtInt(r.gaulois)} sur {fmtInt(r.players)}</span>
                      <Gaulois row={r} base={base} gaulois={gaulois} />
                    </td>
                    {sides && <td class="text-muted"><Clans row={r} /></td>}
                    <td class="num whitespace-nowrap">{durationOf(r)}</td>
                    <td><Result won={r.won} /></td>
                    <td class="whitespace-nowrap"><Liens row={r} base={base} films={films} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul class="mt-4 space-y-2 lg:hidden">
            {visible.map((r) => (
              <li key={r.id} class="re-ligne card tnum p-3 text-sm" data-resultat={r.won ? "victoire" : "defaite"} data-testid="journal-card">
                <div class="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span class="font-semibold">{fmtDayAndTime(r.at)}</span>
                  <Result won={r.won} />
                </div>
                <p class="mt-1">{mapOf(r)} · {formatOf(r)}</p>
                <p class="mt-1 text-muted">{fmtInt(r.gaulois)} Gaulois sur {fmtCount(r.players, "joueur")} · {durationOf(r)}</p>
                <Gaulois row={r} base={base} gaulois={gaulois} />
                {(r.rivals.length > 0 || r.allies.length > 0) && <p class="mt-1 text-muted"><Clans row={r} /></p>}
                {/* 12 px au-dessus du lien : sa cible de 44 px ne déborde pas sur la ligne d'avant. */}
                <p class="mt-3"><Liens row={r} base={base} films={films} /></p>
              </li>
            ))}
          </ul>

          {visible.length < rows.length && (
            <div class="mt-4 text-center">
              <button
                type="button"
                class="btn btn-ghost"
                onClick={() => {
                  setFocusRow(visible.length);
                  setLimit(limit + PAGE);
                }}
              >
                Afficher {fmtInt(Math.min(PAGE, rows.length - visible.length))} de plus
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
