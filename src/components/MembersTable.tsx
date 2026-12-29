import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtCount, fmtDate, fmtInt, fmtPct } from "../lib/format";
import { motionAllowed } from "../lib/fx/motion";
import { filterMembers, gamesOf, rateOf, sortMembers, type SortDir, type SortKey } from "../lib/members";
import { accountLabel, accountShort, comptesParPrestige, prestigeIndex, prestigeKey } from "../lib/niveau";
import type { StoredMember, StoredMembers } from "../lib/schemas";
import { ChoisirPseudo } from "./ChoisirPseudo";
import { NiveauEmblem } from "./NiveauEmblem";

/**
 * Les membres montrés d'abord, le reste d'un clic, comme pour le classement. Sur téléphone, les cartes se suivent une à une :
 * dix suffisent, trente en feraient plus de quatre écrans. La longueur est choisie à l'ouverture, puis à chaque tri ou recherche :
 * elle ne suit pas une rotation de l'écran, pour que la liste ne bouge pas sous le doigt. « N affichés » reste toujours vrai.
 */
const PAGE = 30;
const PAGE_PHONE = 10;
/** La largeur sous laquelle les cartes sont sur une seule colonne : `md` de Tailwind, en rem comme lui. */
const PHONE = "(width < 48rem)";
const firstPage = () => (typeof window !== "undefined" && window.matchMedia(PHONE).matches ? PAGE_PHONE : PAGE);
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const ROLE: Record<StoredMember["role"], string | null> = { leader: "Chef", officer: "Officier", member: null };
const PRESTIGES = prestigeKey();
const SORTS: { key: SortKey; label: string }[] = [
  { key: "wins", label: "Victoires" },
  { key: "games", label: "Parties" },
  { key: "rate", label: "Taux" },
  { key: "joinedAt", label: "Arrivée" },
  { key: "level", label: "Prestige" },
];

type State = { status: "loading" } | { status: "error" } | { status: "ready"; data: StoredMembers };

/** Le tri à l'ouverture de la page, celui de l'aperçu. */
const START_SORT: SortKey = "wins";
const START_DIR: SortDir = "desc";

/**
 * La liste telle qu'elle s'ouvre, calculée à la construction du site : les trente premiers du tri d'ouverture et les comptes
 * de la liste entière. Le tableau est ainsi dans la page dès son arrivée, à sa hauteur : le pied de page ne saute plus quand
 * la liste arrive, et elle se lit sans JavaScript. La liste entière (`src`, le même fichier) est lue ensuite pour le tri, la
 * recherche et les membres suivants : à son arrivée, rien ne change à l'écran.
 */
export interface MembersPreview {
  total: number;
  count: number;
  anonymous: number;
  /** Les membres à chaque prestige, dans l'ordre de `prestigeKey`. */
  prestiges: number[];
  first: StoredMember[];
}

export function membersPreview(data: StoredMembers | null): MembersPreview {
  const members = data?.members ?? [];
  return {
    total: data?.total ?? 0,
    count: members.length,
    anonymous: members.filter((m) => !m.username).length,
    prestiges: comptesParPrestige(members),
    first: sortMembers(members, START_SORT, START_DIR).slice(0, PAGE),
  };
}

/**
 * La bannière que le Gaulois du membre montre, en fond de sa ligne (demande du pilote, 16 novembre 2026) : son image,
 * publiée par le site, et le cadre de sa rareté. Un voile marine la tient sous l'écriture (feuille 43-pages-scenes,
 * « .ls-carte »). La page les donne par identifiant public (`fondsDesLignes` de src/lib/bannieres-joueurs.ts).
 * `null` : pas de bannière, la carte reste marine.
 */
export type FondsDesLignes = Readonly<Record<string, { image: string; rarete: string }>>;
/** La rareté dite en toutes lettres à qui ne voit pas le cadre (lecteur d'écran) : à l'œil, elle ne se lit qu'à sa couleur. */
const RARETE_DITE: Readonly<Record<string, string>> = { commun: "commune", "peu-commun": "peu commune", epique: "épique", mystique: "mystique", legendaire: "légendaire" };
function fondDeLigne(m: StoredMember, fonds: FondsDesLignes | undefined): { classe: string; style: Record<string, string>; dit: string } | null {
  const fond = m.username && m.publicId && fonds && Object.hasOwn(fonds, m.publicId) ? fonds[m.publicId] : undefined;
  if (!fond) return null;
  return { classe: ` ligne-banniere ligne-banniere-${fond.rarete}`, dit: `, bannière ${RARETE_DITE[fond.rarete] ?? "du Gaulois"}`, style: { "--banniere": `url("${BASE}${fond.image}")` } };
}

/** La tête d'un Gaulois : l'image de ceux qui ont créé le leur, par identifiant public, et l'ombre grise des autres. */
export interface Tete {
  image: string;
  largeur: number;
  hauteur: number;
}
export type TetesDesMembres = Readonly<Record<string, Tete>>;

const memberKey = (m: StoredMember) => m.publicId ?? `anon-${m.joinedAt}`;
/** Au-delà, on ne fait plus glisser les lignes : le gain visuel ne vaut pas le coût. */
const FLIP_MAX_ROWS = 150;

/** Après un tri, chaque carte glisse de son ancienne place vers la nouvelle. */
function useGlidingRows(container: { current: HTMLElement | null }, change: unknown): void {
  const places = useRef(new Map<string, readonly [number, number]>());

  useLayoutEffect(() => {
    const el = container.current;
    if (!el) {
      places.current.clear();
      return;
    }
    const rows = [...el.children] as HTMLElement[];
    const next = new Map<string, readonly [number, number]>();
    const animate = rows.length <= FLIP_MAX_ROWS && motionAllowed();
    for (const row of rows) {
      const key = row.dataset.key;
      if (!key) continue;
      const [x, y] = [row.offsetLeft, row.offsetTop];
      next.set(key, [x, y]);
      const avant = places.current.get(key);
      if (animate && avant && (avant[0] !== x || avant[1] !== y)) {
        row.animate([{ transform: `translate(${avant[0] - x}px, ${avant[1] - y}px)` }, { transform: "none" }], {
          duration: 480,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        });
      }
    }
    places.current = next;
  }, [change]);
}

/** `preview` : l'ouverture de la liste, rendue dans la page à sa construction (voir `membersPreview`). */
export default function MembersTable({ src, preview, fonds, tetes, ombre }: { src: string; preview?: MembersPreview; fonds?: FondsDesLignes; tetes?: TetesDesMembres; ombre?: Tete }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [prestige, setPrestige] = useState("");
  const [sort, setSort] = useState<SortKey>(START_SORT);
  const [dir, setDir] = useState<SortDir>(START_DIR);
  // Trente au départ, comme dans la page construite, que le navigateur reprend telle quelle ; dix sur téléphone dès l'effet
  // de la longueur, plus bas, hors de l'écran.
  const [limit, setLimit] = useState(PAGE);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((json: StoredMembers) => {
        // Le fichier a déjà été validé par Zod à la collecte et au build.
        if (cancelled) return;
        setState(Array.isArray(json?.members) ? { status: "ready", data: json } : { status: "error" });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [src, attempt]);

  const members = state.status === "ready" ? state.data.members : [];
  const rows = useMemo(
    () => sortMembers(filterMembers(members, query).filter((m) => prestige === "" || prestigeIndex(m.account) === Number(prestige)), sort, dir),
    [members, query, prestige, sort, dir],
  );
  const parPrestige = useMemo(() => comptesParPrestige(members), [members]);

  useEffect(() => setLimit(firstPage()), [query, prestige, sort, dir]);

  // Ce que montre la liste : la liste entière une fois lue ; avant elle, l'aperçu de la construction, mêmes lignes et mêmes
  // comptes. Les réglages attendent la liste entière (`waiting`) : trier ou chercher dans trente membres serait faux.
  const view =
    state.status === "ready"
      ? { list: rows, found: rows.length, count: members.length, total: state.data.total, anonymous: members.filter((m) => !m.username).length, prestiges: parPrestige }
      : preview
        ? // En attendant la liste entière, et si elle ne se charge pas : les premiers membres restent à l'écran.
          { list: preview.first, found: preview.count, count: preview.count, total: preview.total, anonymous: preview.anonymous, prestiges: preview.prestiges }
        : null;
  const waiting = state.status !== "ready";
  const visible = (view?.list ?? []).slice(0, limit);

  const cartes = useRef<HTMLUListElement>(null);
  const outils = useRef<HTMLDivElement>(null);
  const choixDuPrestige = useRef<HTMLSelectElement>(null);
  useGlidingRows(cartes, visible);

  const trier = (key: SortKey) => {
    if (key === sort) setDir(dir === "desc" ? "asc" : "desc");
    else {
      setSort(key);
      setDir("desc");
    }
  };
  /** Un emblème de la clé montre ses membres : on remonte à la liste, et le choix fait est celui du menu. */
  const montrer = (rang: number) => {
    setPrestige(String(rang));
    outils.current?.scrollIntoView({ block: "start", behavior: motionAllowed() ? "smooth" : "auto" });
    choixDuPrestige.current?.focus({ preventScroll: true });
  };

  if (state.status === "loading" && !view) {
    return (
      <div class="card flex items-center justify-center gap-3 p-10 text-muted" role="status">
        <svg class="loader" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke-width="4">
          <path d="M6 28A16 16 0 0 1 12 6" stroke="#0B5FFF" />
          {/* L'arc du milieu, blanc sur le drapeau : de la couleur de l'écriture, pour se voir sur la carte claire. */}
          <path d="M15 4.700A16 16 0 0 1 25 4.700" style="stroke: var(--ecriture)" />
          <path d="M28 6A16 16 0 0 1 34 28" stroke="#FF1A2E" />
        </svg>
        Chargement de la liste des membres…
      </div>
    );
  }
  if (state.status === "error" && !view) {
    return (
      <div class="card p-6 text-center" role="alert">
        <p class="font-semibold">La liste des membres n'a pas pu être chargée.</p>
        <button type="button" class="btn btn-ghost mt-3" onClick={() => setAttempt(attempt + 1)}>Réessayer</button>
      </div>
    );
  }
  if (!view || view.count === 0) {
    return <p class="card p-6 text-center text-muted">Pas de données : aucune liste de membres n'a encore été collectée.</p>;
  }

  return (
    <div>
      {/* La liste entière n'est pas arrivée : les premiers membres restent, la page ne saute pas, et on peut réessayer. */}
      {state.status === "error" && (
        <div class="card mb-4 flex flex-wrap items-center gap-3 p-4" role="alert">
          <p class="font-semibold">La liste des membres n'a pas pu être chargée.</p>
          <button type="button" class="btn btn-ghost" onClick={() => setAttempt(attempt + 1)}>Réessayer</button>
        </div>
      )}
      <p class="ls-compte tnum">
        {fmtInt(view.total)} membres, dont {fmtInt(view.total - view.anonymous)} avec un pseudo public.
      </p>
      <div class="ls-outils" ref={outils}>
        <div class="ps-choix" role="group" aria-label="Trier par">
          {SORTS.map((s) => (
            <button key={s.key} type="button" aria-pressed={sort === s.key} disabled={waiting} onClick={() => trier(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        <div class="ps-choix">
          <button type="button" disabled={waiting} onClick={() => setDir(dir === "desc" ? "asc" : "desc")}>
            {sort === "joinedAt" ? (dir === "desc" ? "Récents d'abord" : "Anciens d'abord") : dir === "desc" ? "Du plus grand" : "Du plus petit"}
          </button>
          <select class="field" aria-label="Prestige" ref={choixDuPrestige} value={prestige} disabled={waiting} onChange={(e) => setPrestige(e.currentTarget.value)}>
            <option value="">Tous les prestiges</option>
            {PRESTIGES.map((k, rang) => ({ ...k, rang })).reverse().filter((k) => view.prestiges[k.rang]).map((k) => <option key={k.rang} value={k.rang}>{k.label}</option>)}
          </select>
          <input id="member-search" class="field" type="search" aria-label="Rechercher par pseudo" placeholder="Chercher un pseudo" value={query} disabled={waiting} onInput={(e) => setQuery(e.currentTarget.value)} />
        </div>
      </div>
      <p class="info-discrete tnum" role="status" data-testid="member-count">
        {fmtInt(view.found)} résultat{view.found > 1 ? "s" : ""}, {fmtInt(visible.length)} affiché{visible.length > 1 ? "s" : ""}
      </p>

      {view.found === 0 ? (
        <p class="card mt-4 p-5 text-muted">{query.trim() ? `Aucun pseudo ne correspond à « ${query.trim()} ». Les membres anonymes ne peuvent pas être recherchés.` : "Personne avec ce prestige."}</p>
      ) : (
        <ul class="ls-liste tnum" ref={cartes}>
          {visible.map((m) => <Carte key={memberKey(m)} m={m} sort={sort} fond={fondDeLigne(m, fonds)} tete={m.publicId && tetes && Object.hasOwn(tetes, m.publicId) ? tetes[m.publicId] : undefined} ombre={ombre} />)}
        </ul>
      )}
      {visible.length < view.found && (
        <p class="mt-6 text-center">
          <button type="button" class="ps-bouton ps-bouton-sobre" data-testid="members-more" disabled={waiting} onClick={() => setLimit(view.found)}>
            {view.found - visible.length > 1 ? `Voir les ${fmtInt(view.found - visible.length)} autres membres` : "Voir le dernier membre"}
          </button>
        </p>
      )}
      <p class="ls-pseudo"><ChoisirPseudo /></p>

      <section class="mt-section" aria-labelledby="prestiges">
        <h2 id="prestiges" class="section-title">Les prestiges</h2>
        <p class="mb-sous" data-testid="members-level-scope">Le compte OpenFront, tout le jeu confondu. Le chiffre du milieu est le niveau, un trait de couleur vaut un prestige.</p>
        <ul class="ls-cles" data-testid="prestige-colors">
          {PRESTIGES.map((k, rang) => (
            <li key={rang}>
              <button type="button" disabled={waiting || !view.prestiges[rang]} onClick={() => montrer(rang)}>
                <NiveauEmblem account={k.account} size="md" muet />
                <b>{k.label}</b>
                <small>{fmtCount(view.prestiges[rang] ?? 0, "membre")}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * Un membre : la tête de son Gaulois, son pseudo, son arrivée, l'emblème de son compte et ses trois nombres sous le tag, celui
 * du tri en grand. Toute la carte mène à sa fiche. « — » : pas de stats reçues, ou pas de taux sans partie jouée. « non visible » :
 * la liste du clan ne donne pas ce compte. Vérifié sur deux membres le 13 novembre 2026 : leur profil non plus (404), le réglage
 * « Montrer mon niveau aux autres joueurs » étant éteint, ou faute de niveau ; aussi quand le site écarte une valeur abîmée ou un
 * niveau sans son prestige (src/lib/members.ts).
 */
function Carte({ m, sort, fond, tete, ombre }: { m: StoredMember; sort: SortKey; fond: ReturnType<typeof fondDeLigne>; tete: Tete | undefined; ombre: Tete | undefined }) {
  const court = m.account ? accountShort(m.account) : null;
  const image = tete ?? ombre;
  const nombres = [
    ["wins", m.team ? fmtInt(m.team.wins) : "—", "victoires"],
    ["games", fmtInt(gamesOf(m)), "parties"],
    ["rate", fmtPct(rateOf(m)), "de victoires"],
  ] as const;
  return (
    <li class={`ls-carte${fond?.classe ?? ""}`} style={fond?.style} data-key={memberKey(m)} data-testid="member-card">
      <span class="ps-tete-g" aria-hidden="true">
        {image && <img class={tete ? undefined : "ps-sans"} src={image.image} width={image.largeur} height={image.hauteur} alt="" loading="lazy" decoding="async" />}
      </span>
      <p class="ls-qui">
        {m.username ? <a class="pseudo" href={`${BASE}/membres/${encodeURIComponent(m.publicId ?? "")}`}>{m.username}</a> : <i>Membre anonyme</i>}
        {fond && <span class="sr-only">{fond.dit}</span>}
        <small>{ROLE[m.role] ? <><span class="role-badge">{ROLE[m.role]}</span>, le {fmtDate(m.joinedAt)}</> : `Depuis le ${fmtDate(m.joinedAt)}`}</small>
      </p>
      <p class="ls-compte-jeu" data-testid="member-card-level">
        <NiveauEmblem account={m.account ?? null} size="md" />
        <small aria-hidden={m.account ? "true" : undefined}>{court ? (court.prestige ?? "légende") : "non visible"}</small>
        {m.account && <span class="sr-only">{accountLabel(m.account)}</span>}
      </p>
      <dl>
        {nombres.map(([cle, valeur, mot]) => (
          <div key={cle} data-tri={sort === cle ? "" : undefined}>
            <dt>{mot}</dt>
            <dd>{valeur}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
