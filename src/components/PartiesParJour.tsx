import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { fmtCount, fmtDay, fmtDayAndTime, fmtEpochTime, fmtInt, fmtMinutes } from "../lib/format";
import { filterJournal, isFiltered, journalChoices, journalCount, journalUnread, NO_FILTER, replayUrl, type JournalClan, type JournalFilter, type JournalRow } from "../lib/journal";
import { mapKey, mapLabel } from "../lib/map-names";
import { partiesParJour, rangDansLaSemaine, type JourDeParties } from "../lib/parties-par-jour";
import { adresseDeLaPartie, choisirAuClic, partieDeLAdresse, suivreLaPartie } from "../lib/rejeu/partie-choisie";
import { formatLabel } from "../lib/results";
import { WEEKDAYS_FR } from "../lib/time";
import { useJournal } from "./GamesJournal";

interface Image {
  image: string;
  largeur: number;
  hauteur: number;
}
/** Ce que le bilan d'une partie à revoir dit de plus : ses membres au pseudo public, et le plus utile. */
export interface PlusDeLaPartie {
  noms: string[];
  utile: { noms: string[]; utilite: number } | null;
}
interface Props {
  src: string;
  /** Les parties du dernier jour, entier : elles se lisent sans JavaScript. */
  initial: JournalRow[];
  sides: boolean;
  base: string;
  /** Les parties qui ont leur replay, la plus récente d'abord ; ce que dit leur bilan, par partie. */
  films: string[];
  plus: Record<string, PlusDeLaPartie>;
  /** Le Gaulois et l'identifiant public des membres nommés, par pseudo ; `ombre` pour qui n'a pas créé le sien. */
  portraits: Record<string, Image>;
  fiches: Record<string, string>;
  ombre: Image;
  /** Les cartes du jeu dont le site a la vignette (`mapKey`). */
  vignettes: string[];
}

const RESULTATS: { cle: JournalFilter["result"] | "replay"; nom: string }[] = [
  { cle: "all", nom: "Toutes" },
  { cle: "won", nom: "Victoires" },
  { cle: "lost", nom: "Défaites" },
  { cle: "replay", nom: "Replay prêt" },
];
/** Les Gaulois debout sur une carte ; tous les pseudos sont écrits dessous. */
const DEBOUT = 6;

const Clans = ({ mot, liste }: { mot: string; liste: JournalClan[] }) =>
  liste.length === 0 ? null : (
    <span>
      {mot}{" "}
      {liste.map(([tag, joueurs]) => (
        <b key={tag}>
          [{tag}] {fmtInt(joueurs)}
        </b>
      ))}
    </span>
  );

/**
 * « Toutes les parties », sous le replay (maquette validée par le pilote le 29 décembre 2026 : le replay et la liste des
 * dernières parties font doublon, une seule page) : jour par jour, une carte par partie, avec les filtres de « Dernières
 * parties ». Celles qui ont leur replay se lisent en haut de la page ; les autres mènent à OpenFront.
 */
export default function PartiesParJour({ src, initial, sides, base, films, plus, portraits, fiches, ombre, vignettes }: Props) {
  const { state, all, retry } = useJournal(src, initial);
  const avecReplay = useMemo(() => new Set(films), [films]);
  const [filter, setFilter] = useState<JournalFilter>(NO_FILTER);
  const [replay, setReplay] = useState(false);
  const [jours, setJours] = useState(1);
  const [ouverts, setOuverts] = useState<string[]>([]);
  // Combien de cartes par jour d'emblée : deux rangées, quelle que soit la largeur.
  const [parJour, setParJour] = useState(6);
  const [choisie, setChoisie] = useState<string | null>(films[0] ?? null);
  const premier = useRef<HTMLButtonElement>(null);
  const compte = useRef<HTMLParagraphElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (innerWidth < 700) setParJour(4);
    else if (innerWidth > 2000) setParJour(8);
    setChoisie(partieDeLAdresse() ?? films[0] ?? null);
    return suivreLaPartie((partie) => setChoisie(partie ?? films[0] ?? null));
  }, []);
  // Le bouton qui vient de servir peut disparaître : le clavier reprend à la première carte ajoutée.
  const [reprise, setReprise] = useState<string | null>(null);
  useEffect(() => {
    if (reprise === null) return;
    liste.current?.querySelector<HTMLElement>(`[data-revoir-partie="${reprise}"] .ps-bouton`)?.focus();
    setReprise(null);
  }, [reprise]);

  const pret = state === "ready";
  const choix = useMemo(() => journalChoices(all), [all]);
  const cartes = useMemo(() => choix.maps.map((cle) => ({ cle, nom: mapLabel(cle) })).sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [choix]);
  const rows = useMemo(() => filterJournal(all, filter).filter((r) => !replay || avecReplay.has(r.id)), [all, filter, replay, avecReplay]);
  const parDate = useMemo(() => partiesParJour(rows), [rows]);
  const filtre = isFiltered(filter) || replay;
  const changer = (f: Partial<JournalFilter>, seulementReplay = replay) => {
    const suite = { ...filter, ...f };
    setFilter(suite);
    setReplay(seulementReplay);
    // Une carte, un format ou un clan n'a que quelques parties par jour : plus de jours d'emblée.
    setJours(suite.format || suite.map || suite.rival ? 4 : 1);
  };
  const manque = pret ? journalUnread({ total: all.length, read: all.filter((r) => r.map !== null).length }, filter) : null;

  // Le taux ne s'écrit que sans aucun filtre (`journalCount`), « Replay prêt » compris.
  const decompte = replay ? `${fmtCount(rows.length, "partie")}, ${fmtCount(rows.filter((r) => r.won).length, "victoire")}.` : journalCount(rows, filter);

  const partieEnCarte = (r: JournalRow) => {
    const aReplay = avecReplay.has(r.id);
    const p = aReplay ? plus[r.id] : undefined;
    const cle = r.map === null ? null : mapKey(r.map);
    const ici = aReplay && r.id === choisie;
    const quoi = `la partie du ${fmtDayAndTime(r.at)}`;
    return (
      <article key={r.id} class="re-partie" data-resultat={r.won ? "victoire" : "defaite"} data-ici={ici ? "" : undefined} data-revoir-partie={r.id} data-testid="revoir-partie">
        <div class="re-vignette" style={cle !== null && vignettes.includes(cle) ? { "--im": `url("${base}/openfront/vignettes/${cle}.webp")` } : undefined}>
          <span class="re-ruban" data-resultat={r.won ? "victoire" : "defaite"}>
            {r.won ? "Victoire" : "Défaite"}
          </span>
          <time dateTime={r.at}>{fmtEpochTime(Date.parse(r.at) / 1000)}</time>
          {ici && <em>En haut de la page</em>}
          <div class="re-debout" aria-hidden="true">
            {(p?.noms ?? []).slice(0, DEBOUT).map((nom) => {
              const g = Object.hasOwn(portraits, nom) ? portraits[nom]! : null;
              return <img key={nom} class={g ? "ps-gaulois" : "ps-gaulois ps-sans"} src={(g ?? ombre).image} style={{ "--l": (g ?? ombre).largeur }} alt="" loading="lazy" decoding="async" />;
            })}
          </div>
        </div>
        <div class="re-texte">
          <h4>{r.map === null ? "Carte pas encore lue" : mapLabel(r.map)}</h4>
          <p class="tnum">{[r.format !== null && formatLabel(r.format), r.seconds !== null && fmtMinutes(r.seconds), `${fmtInt(r.gaulois)} Gaulois sur ${fmtCount(r.players, "joueur")}`].filter(Boolean).join(", ")}</p>
          {p && p.noms.length > 0 && (
            <p class="re-noms">
              {p.noms.map((nom, i) => (
                <span key={nom}>
                  {Object.hasOwn(fiches, nom) ? <a href={`${base}/membres/${encodeURIComponent(fiches[nom]!)}`}>{nom}</a> : nom}
                  {i < p.noms.length - 1 && ","}
                </span>
              ))}
            </p>
          )}
          {(r.rivals.length > 0 || r.allies.length > 0) && (
            <p class="re-clans tnum">
              <Clans mot="Contre" liste={r.rivals} />
              <Clans mot="Avec" liste={r.allies} />
            </p>
          )}
          {p?.utile && (
            <p class="re-utile">
              {p.utile.noms.length > 1 ? "Les plus utiles" : "Le plus utile"} : <b>{p.utile.noms.join(", ")}</b> <em class="tnum">{fmtInt(p.utile.utilite)}</em>
            </p>
          )}
          {aReplay ? (
            <a class="ps-bouton ps-bouton-sobre" href={adresseDeLaPartie(base, r.id)} aria-label={`Revoir ${quoi}`} aria-current={ici ? "true" : undefined} onClick={choisirAuClic}>
              Revoir
            </a>
          ) : (
            <a class="ps-bouton ps-bouton-sobre" href={replayUrl(r.id)} rel="noopener" aria-label={`Voir sur OpenFront ${quoi}`}>
              Voir sur OpenFront
            </a>
          )}
        </div>
      </article>
    );
  };

  const unJour = ({ jour, parties, victoires }: JourDeParties) => {
    const tout = ouverts.includes(jour);
    const montrees = tout ? parties : parties.slice(0, parJour);
    const reste = parties.length - montrees.length;
    const defaites = parties.length - victoires;
    return (
      <section key={jour} class="re-jour" aria-labelledby={`jour-${jour}`}>
        <header>
          <h3 id={`jour-${jour}`}>
            {WEEKDAYS_FR[rangDansLaSemaine(jour)]} {fmtDay(jour)}
          </h3>
          <p class="tnum">
            {victoires > 0 && <b data-resultat="victoire">{fmtCount(victoires, "victoire")}</b>}
            {defaites > 0 && <b data-resultat="defaite">{fmtCount(defaites, "défaite")}</b>}
          </p>
          {/* La journée du matin au soir, une case par partie : le compte est écrit à côté. */}
          <div class="re-journee" aria-hidden="true">
            {[...parties].reverse().map((r) => (
              <i key={r.id} data-resultat={r.won ? "victoire" : "defaite"} />
            ))}
          </div>
        </header>
        <div class="re-parties">{montrees.map(partieEnCarte)}</div>
        {reste > 0 && (
          <p class="re-suite">
            <button
              type="button"
              class="ps-bouton ps-bouton-sobre"
              onClick={() => {
                setOuverts([...ouverts, jour]);
                setReprise(parties[montrees.length]!.id);
              }}
            >
              {reste > 1 ? `Voir les ${fmtInt(reste)} autres parties du jour` : "Voir l'autre partie du jour"}
            </button>
          </p>
        )}
      </section>
    );
  };

  return (
    <div data-testid="revoir-parties">
      <div class="re-outils">
        <div class="ps-choix" role="group" aria-label="Parties montrées">
          {RESULTATS.map(({ cle, nom }, i) => (
            <button key={cle} ref={i === 0 ? premier : undefined} type="button" aria-pressed={cle === "replay" ? replay : !replay && filter.result === cle} disabled={!pret} onClick={() => changer({ result: cle === "replay" ? "all" : cle }, cle === "replay")}>
              {nom}
            </button>
          ))}
        </div>
        <div class="re-listes">
          <select class="field" aria-label="Format" value={filter.format} disabled={!pret} onChange={(e) => changer({ format: e.currentTarget.value })}>
            <option value="">Tous les formats</option>
            {choix.formats.map((cle) => <option key={cle} value={cle}>{formatLabel(cle)}</option>)}
          </select>
          <select class="field" aria-label="Carte" value={filter.map} disabled={!pret} onChange={(e) => changer({ map: e.currentTarget.value })}>
            <option value="">Toutes les cartes</option>
            {cartes.map((c) => <option key={c.cle} value={c.cle}>{c.nom}</option>)}
          </select>
          {sides && (
            <select class="field" aria-label="Contre le clan" value={filter.rival} disabled={!pret} onChange={(e) => changer({ rival: e.currentTarget.value })}>
              <option value="">Contre tous les clans</option>
              {choix.rivals.map((tag) => <option key={tag} value={tag}>[{tag}]</option>)}
            </select>
          )}
        </div>
      </div>
      <div class="re-compte">
        <p class="tnum" role="status" tabIndex={-1} ref={compte} data-testid="revoir-compte">
          {pret ? decompte : `${fmtCount(rows.length, "partie")} le dernier jour.`}
          {manque && ` ${manque}`}
        </p>
        {filtre && (
          <button
            type="button"
            class="ps-bouton ps-bouton-sobre"
            onClick={() => {
              changer(NO_FILTER, false);
              premier.current?.focus();
            }}
          >
            Retirer les filtres
          </button>
        )}
      </div>
      {state === "error" && (
        <div class="re-seul ps-verre" role="alert">
          <p>Le reste des parties n'a pas pu être chargé : seul le dernier jour s'affiche, sans les filtres.</p>
          <button
            type="button"
            class="ps-bouton ps-bouton-sobre"
            onClick={() => {
              retry();
              compte.current?.focus();
            }}
          >
            Réessayer
          </button>
        </div>
      )}
      <div ref={liste}>
        {parDate.length === 0 && <p class="re-seul ps-verre" data-testid="revoir-parties-vide">Aucune partie avec ces choix.</p>}
        {parDate.slice(0, jours).map(unJour)}
      </div>
      {pret && parDate.length > jours && (
        <p class="re-suite">
          <button
            type="button"
            class="ps-bouton ps-bouton-sobre"
            onClick={() => {
              setReprise(parDate[jours]!.parties[0]!.id);
              setJours(jours + 1);
            }}
          >
            Voir le jour d'avant
          </button>
        </p>
      )}
    </div>
  );
}
