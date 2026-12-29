import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { inFilter } from "../../lib/compte/admin-members";
import { call } from "../../lib/compte/api";
import { fileSize, IMAGE_NAME_MAX, imageNameProblem, INVENTORY_MAX, INVENTORY_MAX_BYTES, inventoryRoomProblem, inventoryWeight, suggestedName, type SavedImage } from "../../lib/compte/discord-images";
import { IMAGE_TYPES, imageFileProblem, isImageType } from "../../lib/compte/discord-message";
import { jourEtHeure, proximite, viennentLabel } from "../../lib/compte/direction-evenements";
import { findChoice, pickChoices, readMembersList, searchChoices, shownOnHome } from "../../lib/compte/direction-semaine";
import { openPollCount, pollEndBounds, pollResult, POLLS_OPEN_MAX, pollWhen, type DirectionPoll, type PollResult } from "../../lib/compte/direction-sondages";
import { currentPickWeek, pickWeekLabel, safeUrl, toLocalInput, WEEKLY_PICK_NOTE_MAX } from "../../lib/compte/news";
import { cleanOptions, POLL_MAX_OPTIONS, POLL_MIN_OPTIONS, POLL_OPTION_MAX, POLL_QUESTION_MAX } from "../../lib/compte/polls";
import { fmtInt } from "../../lib/format";
import { messageOf, useNow } from "../compte/common";
import type { EventRow } from "../compte/direction-overview";
import { useInventaire } from "../compte/inventaire";
import { useGauloisDeLaSemaine } from "./AFaire";
import { useCadre, Volet } from "./cadre";
import { lignes, useLu } from "./donnees";
import { adresse, Anneau, B, c, Case, Champ, contient, Eti, Gau, Ic, Lien, Lot, pl, simple, SUITE, tailleNom, tailleTitre, TexteLong, useMorceau, Vide, Zone } from "./kit";
import { useMembres, useVenues, useVivant, useVue } from "./lectures";
import Page, { Lue, Panne } from "./Page";

/** Un formulaire de volet : ce qui l'empêche de partir se dit sous le bon champ, où va le curseur. */
function useEnvoi() {
  const [occupe, setOccupe] = useState(false);
  const [err, setErr] = useState<{ ou: string; dit: string } | null>(null);
  const rate = (ou: string, dit: string) => {
    setErr({ ou, dit });
    requestAnimationFrame(() => document.getElementById(ou)?.focus());
  };
  const envoyer = (faire: () => Promise<unknown>) => {
    if (occupe) return;
    setErr(null);
    setOccupe(true);
    faire()
      .catch((e: unknown) => setErr({ ou: "", dit: messageOf(e) }))
      .finally(() => setOccupe(false));
  };
  return { occupe, rate, envoyer, sous: (ou: string) => (err?.ou === ou ? err.dit : null), refus: err?.ou === "" ? err.dit : null, efface: () => setErr(null) };
}
const Refus = ({ dit }: { dit: string | null }) =>
  dit ? (
    <p class="d-err" role="alert">
      {dit}
    </p>
  ) : null;

/* ---------- Les événements ---------- */

const FUSEAU = "Europe/Paris";
const coin = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, ...o }).format(new Date(iso));

export function Evenements() {
  const { rang, prendre, demander, mess } = useCadre();
  const now = useNow();
  const vue = useVue();
  const venues = useVenues();
  const relire = () => Promise.all([vue.relire(), venues.relire()]);
  useVivant(relire);
  const [ouvert, setOuvert] = useState<EventRow | "nouveau" | null>(() => (prendre() ? "nouveau" : null));
  const [l, plus] = useMorceau(vue.d?.events ?? [], 10);
  const supprimer = (v: EventRow) =>
    demander({
      titre: "Supprimer cet événement ?",
      texte: `« ${v.title} » et les réponses des membres seront perdus.`,
      oui: "Supprimer",
      faire: async () => {
        await call("delete_event", { p_id: v.id });
        await relire();
        mess("Événement supprimé.");
      },
    });
  return (
    <Page
      id="evenements"
      outils={
        <B sorte="r" onClick={() => setOuvert("nouveau")}>
          Nouvel événement
        </B>
      }
      aide={["L'événement paraît sur l'accueil du site et dans Mon Gaulois.", "Les membres validés disent s'ils viennent. Leurs noms ne se voient qu'entre membres.", "L'heure s'affiche dans le fuseau de chaque joueur dans Mon Gaulois, et à l'heure de Paris ici.", "Une soirée qui revient se crée en une fois, de 2 à 12 semaines de suite."]}
    >
      <Lue lu={vue}>
        {(o) =>
          o.events.length === 0 ? (
            <Vide titre="Rien de prévu" texte="Annoncez une soirée : les membres diront s'ils viennent." />
          ) : (
            <>
              <div class="d-pile">
                {l.map((v) => {
                  const pres = proximite(v.starts_at, now);
                  const noms = venues.d?.get(v.id) ?? [];
                  return (
                    <article key={v.id} class="d-bloc d-eve" data-testid="direction-event">
                      <div class="d-date">
                        <span>{coin(v.starts_at, { weekday: "short" })}</span>
                        <b>{coin(v.starts_at, { day: "numeric" }).replace(/\D/g, "")}</b>
                        <span>{coin(v.starts_at, { month: "short" })}</span>
                      </div>
                      <div class="d-pub">
                        <h2 id={`v${v.id}`} class={tailleTitre(v.title)}>
                          {v.title}
                        </h2>
                        <p>
                          {jourEtHeure(v.starts_at, now).heure}
                          {pres && (
                            <>
                              , <b class={pres.mot === "Aujourd'hui" ? "d-warn" : undefined}>{pres.mot.toLowerCase()}</b>
                            </>
                          )}
                        </p>
                        {v.description && <TexteLong>{v.description}</TexteLong>}
                        {safeUrl(v.url) && <Lien href={v.url!} />}
                        {noms.length > 0 && <Presents noms={noms} />}
                        <div class="d-pied">
                          <span class="d-doux">
                            {venues.d ? (noms.length ? viennentLabel(noms.length) : "Personne n'a encore répondu") : venues.e ? "Réponses non lues" : "Un instant…"}
                            {v.author ? `. Proposé par ${v.author}` : ""}
                          </span>
                          {(v.editable || rang > 2) && (
                            <>
                              <B petit aria-describedby={`v${v.id}`} onClick={() => setOuvert(v)}>
                                Modifier
                              </B>
                              <B petit sorte="x" aria-describedby={`v${v.id}`} onClick={() => supprimer(v)}>
                                Supprimer
                              </B>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {plus}
            </>
          )
        }
      </Lue>
      {ouvert && (
        <Evenement
          v={ouvert === "nouveau" ? null : ouvert}
          onFermer={() => setOuvert(null)}
          onFait={async (m) => {
            setOuvert(null);
            await relire();
            mess(m);
          }}
        />
      )}
    </Page>
  );
}
/** Douze présents se voient d'un coup d'œil ; les autres sur demande. */
function Presents({ noms }: { noms: readonly string[] }) {
  const { tenue } = useCadre();
  const [tous, setTous] = useState(false);
  const n = noms.length > 14 && !tous ? 12 : noms.length;
  return (
    <div class="d-rangee">
      {noms.slice(0, n).map((nom) => (
        <figure key={nom} title={nom}>
          <Gau tenue={tenue(nom)} k={1} />
          <figcaption>{nom}</figcaption>
        </figure>
      ))}
      {n < noms.length && (
        <B petit onClick={() => setTous(true)}>
          Voir les {fmtInt(noms.length - n)} autres
        </B>
      )}
    </div>
  );
}
function Evenement({ v, onFermer, onFait }: { v: EventRow | null; onFermer: () => void; onFait: (m: string) => Promise<void> }) {
  const local = v ? toLocalInput(v.starts_at) : "";
  const [titre, setTitre] = useState(v?.title ?? "");
  const [jour, setJour] = useState(local.slice(0, 10));
  const [heure, setHeure] = useState(local.slice(11, 16) || "21:00");
  const [texte, setTexte] = useState(v?.description ?? "");
  const [lien, setLien] = useState(v?.url ?? "");
  const [serie, setSerie] = useState(false);
  const [semaines, setSemaines] = useState(4);
  const { occupe, rate, envoyer, sous, refus } = useEnvoi();
  const publier = () => {
    if (!titre.trim()) return rate("ev-titre", "Il manque le nom.");
    if (!jour) return rate("ev-jour", "Il manque le jour.");
    if (!heure) return rate("ev-heure", "Il manque l'heure.");
    const debut = new Date(`${jour}T${heure}`);
    if (Number.isNaN(debut.getTime())) return rate("ev-jour", "Ce jour n'existe pas.");
    if (!v && debut.getTime() <= Date.now()) return rate("ev-jour", "Ce moment est déjà passé.");
    if (lien.trim() && !safeUrl(lien.trim())) return rate("ev-lien", "Le lien doit commencer par https://");
    const args = { p_title: titre.trim(), p_description: texte.trim() || null, p_url: lien.trim() || null, p_starts_at: debut.toISOString() };
    envoyer(async () => {
      if (serie) await call("save_event_series", { ...args, p_weeks: semaines });
      else await call("save_event", { p_id: v?.id ?? null, ...args });
      await onFait(serie ? `${semaines} soirées publiées.` : v ? "Événement modifié." : "Événement publié.");
    });
  };
  return (
    <Volet
      titre={v ? "Modifier l'événement" : "Nouvel événement"}
      onFermer={onFermer}
      pied={
        <B sorte="r" disabled={occupe} onClick={publier}>
          {occupe ? "Un instant…" : v ? "Enregistrer" : "Publier"}
        </B>
      }
    >
      <Champ id="ev-titre" nom="Nom" maxLength={120} placeholder="Soirée victoires" value={titre} onValeur={setTitre} erreur={sous("ev-titre")} />
      <div class="d-deux">
        <Champ id="ev-jour" nom="Jour" type="date" value={jour} onValeur={setJour} erreur={sous("ev-jour")} />
        <Champ id="ev-heure" nom="Heure" type="time" value={heure} onValeur={setHeure} erreur={sous("ev-heure")} aide="À l'heure de votre appareil." />
      </div>
      <Zone nom="Description, facultative" maxLength={2000} value={texte} onValeur={setTexte} />
      <Champ id="ev-lien" nom="Lien, facultatif" type="url" placeholder="https://" value={lien} onValeur={setLien} erreur={sous("ev-lien")} />
      {!v && (
        <>
          <Case value={serie} onValeur={setSerie}>
            La même soirée chaque semaine
          </Case>
          {serie && (
            <div class="d-champ">
              <label for="ev-semaines">Pendant combien de semaines</label>
              <select id="ev-semaines" value={semaines} onChange={(e) => setSemaines(Number(e.currentTarget.value))}>
                {Array.from({ length: 11 }, (_, i) => (
                  <option key={i} value={i + 2}>
                    {i + 2}
                  </option>
                ))}
              </select>
            </div>
          )}
        </>
      )}
      <Refus dit={refus} />
    </Volet>
  );
}

/* ---------- Les sondages ---------- */

/** Chaque réponse est une grande bande qui se remplit. */
const Bandes = ({ r }: { r: PollResult }) => (
  <ul class="d-bandes">
    {r.rows.map((x, k) => {
      const seul = x.lead && !r.tie;
      return (
        <li key={k} class={seul ? "d-gagne" : undefined} style={`--c:${SUITE[k % SUITE.length]};--p:${x.bar}%`}>
          <i />
          <span>{x.label}</span>
          {seul && <Ic n="coupe" />}
          <small>{pl(x.count, "vote")}</small>
          <b>{x.shareText || "0 %"}</b>
        </li>
      );
    })}
  </ul>
);
const resultat = (r: PollResult): string => {
  if (r.total === 0) return "Personne n'a voté";
  const chef = r.rows.find((x) => x.lead);
  return r.tie || !chef ? "Égalité" : `${chef.label}, ${chef.shareText}`;
};
const ILLISIBLES = <p class="d-warn">Les votes n'ont pas pu être lus.</p>;

export function Sondages() {
  const { prendre, demander, mess } = useCadre();
  const lu = useLu("sondages", () => lignes<DirectionPoll>("list_polls"));
  const membres = useMembres();
  useVivant(lu.relire);
  const [neuf, setNeuf] = useState(() => prendre() !== "");
  const ouverts = (lu.d ?? []).filter((s) => s.is_open);
  const [finis, plus] = useMorceau((lu.d ?? []).filter((s) => !s.is_open), 10);
  const plein = (lu.d ? openPollCount(lu.d) : null) ?? 0;
  const bloque = plein >= POLLS_OPEN_MAX;
  const valides = membres.d?.filter((m) => inFilter(m, "validated", null, undefined)).length ?? 0;
  const fermer = (s: DirectionPoll) =>
    demander({
      titre: "Fermer le vote ?",
      texte: "Plus personne ne pourra voter. Le résultat reste affiché.",
      oui: "Fermer le vote",
      faire: async () => {
        await call("close_poll", { p_id: s.id });
        await lu.relire();
        mess("Le vote est fermé.");
      },
    });
  const supprimer = (s: DirectionPoll) =>
    demander({
      titre: "Supprimer ce sondage ?",
      texte: "La question et tous ses votes seront perdus.",
      oui: "Supprimer",
      faire: async () => {
        await call("delete_poll", { p_id: s.id });
        await lu.relire();
        mess("Sondage supprimé.");
      },
    });
  const pied = (s: DirectionPoll) => (
    <div class="d-pied">
      <span class="d-doux">{s.author ? `Posé par ${s.author}` : ""}</span>
      {s.editable !== false && (
        <>
          {s.is_open && (
            <B petit aria-describedby={`s${s.id}`} onClick={() => fermer(s)}>
              Fermer le vote
            </B>
          )}
          <B petit sorte="x" aria-describedby={`s${s.id}`} onClick={() => supprimer(s)}>
            Supprimer
          </B>
        </>
      )}
    </div>
  );
  return (
    <Page
      id="sondages"
      outils={
        <>
          {bloque && (
            <span class="d-warn d-sur d-trois-ouverts" id="d-trois">
              Trois sondages sont ouverts : fermez-en un d'abord.
            </span>
          )}
          <B sorte={bloque ? "" : "r"} disabled={bloque} aria-describedby={bloque ? "d-trois" : undefined} onClick={() => setNeuf(true)}>
            Nouveau sondage
          </B>
        </>
      }
      aide={["Le vote est secret, même pour vous.", "Trois sondages ouverts à la fois, pas plus.", "Les membres votent depuis le Conseil, dans Mon Gaulois.", "Le rond compte les votes parmi les membres validés."]}
    >
      <Lue lu={lu}>
        {(tous) => (
          <>
            {ouverts.length === 0 ? (
              <Vide titre={tous.length ? "Pas de vote en cours" : "Pas encore de sondage"} texte="Posez une question : les membres votent depuis le Conseil." />
            ) : (
              <div class="d-votes">
                {ouverts.map((s) => {
                  const r = pollResult(s);
                  return (
                    <article key={s.id} class="d-bloc d-vote" data-testid="direction-poll">
                      <header>
                        <div>
                          <Eti ton="ok">Ouvert</Eti> <span class="d-doux">{pollWhen(s)}</span>
                          <h2 id={`s${s.id}`} class={tailleTitre(s.question)}>
                            {s.question}
                          </h2>
                        </div>
                        {r && valides > 0 && (
                          <Anneau part={(r.total / valides) * 100}>
                            <b>{fmtInt(r.total)}</b>
                            <small>sur {fmtInt(valides)}</small>
                          </Anneau>
                        )}
                      </header>
                      {r ? <Bandes r={r} /> : ILLISIBLES}
                      {pied(s)}
                    </article>
                  );
                })}
              </div>
            )}
            {finis.length > 0 && (
              <section class="d-bloc">
                <h2>Votes terminés</h2>
                <div class="d-finis">
                  {finis.map((s) => {
                    const r = pollResult(s);
                    return (
                      <details key={s.id}>
                        <summary>
                          <Ic n="coupe" />
                          <span>
                            <b id={`s${s.id}`}>{s.question}</b>
                            <small>
                              {r ? pl(r.total, "vote") : "Votes non lus"}
                              {pollWhen(s) ? `, fermé ${pollWhen(s)}` : ""}
                            </small>
                          </span>
                          <strong>{r ? resultat(r) : ""}</strong>
                        </summary>
                        <div>
                          {r ? <Bandes r={r} /> : ILLISIBLES}
                          {pied(s)}
                        </div>
                      </details>
                    );
                  })}
                </div>
                {plus}
              </section>
            )}
          </>
        )}
      </Lue>
      {neuf && !bloque && (
        <NouveauSondage
          onFermer={() => setNeuf(false)}
          onFait={async () => {
            setNeuf(false);
            await lu.relire();
            mess("Le sondage est ouvert.");
          }}
        />
      )}
    </Page>
  );
}

const IDEES: readonly { nom: string; question: string; reponses: readonly string[] }[] = [
  { nom: "Oui ou non", question: "", reponses: ["Oui", "Non"] },
  { nom: "Quelle carte", question: "Quelle carte pour samedi ?", reponses: ["Europe", "Monde", "Asie"] },
  { nom: "Quelle heure", question: "Quelle heure pour la soirée ?", reponses: ["20 h", "21 h", "22 h"] },
  { nom: "Quel jour", question: "Quel soir pour jouer ensemble ?", reponses: ["Vendredi", "Samedi", "Dimanche"] },
];
function NouveauSondage({ onFermer, onFait }: { onFermer: () => void; onFait: () => Promise<void> }) {
  const [q, setQ] = useState("");
  const [rep, setRep] = useState<string[]>(["", ""]);
  const [fin, setFin] = useState("");
  const { occupe, rate, envoyer, sous, refus } = useEnvoi();
  const [bornes] = useState(() => pollEndBounds(Date.now()));
  const lancer = () => {
    if (!q.trim()) return rate("so-q", "Il manque la question.");
    if (cleanOptions(rep).length < POLL_MIN_OPTIONS) return rate(`so-${Math.max(0, rep.findIndex((x) => !x.trim()))}`, "Il faut au moins deux réponses.");
    const double = rep.findIndex((x, i) => x.trim() !== "" && rep.slice(0, i).some((y) => simple(y) === simple(x)));
    if (double > 0) return rate(`so-${double}`, "Cette réponse y est déjà.");
    // Le vote court jusqu'au bout du jour choisi ; au dernier jour permis, jusqu'à la dernière minute permise.
    const bout = `${fin}T23:59` > bornes.max ? bornes.max : `${fin}T23:59`;
    envoyer(async () => {
      await call("save_poll", { p_question: q.trim(), p_options: cleanOptions(rep), p_closes_at: fin ? new Date(bout).toISOString() : null });
      await onFait();
    });
  };
  return (
    <Volet
      titre="Nouveau sondage"
      onFermer={onFermer}
      pied={
        <B sorte="r" disabled={occupe} onClick={lancer}>
          {occupe ? "Un instant…" : "Lancer le sondage"}
        </B>
      }
    >
      <Lot nom="Partir d'une idée">
        <div class="d-choix">
          {IDEES.map((x) => (
            <button
              key={x.nom}
              type="button"
              onClick={() => {
                if (x.question || !q) setQ(x.question);
                setRep([...x.reponses]);
                document.getElementById("so-q")?.focus();
              }}
            >
              {x.nom}
            </button>
          ))}
        </div>
      </Lot>
      <Champ id="so-q" nom="Votre question" maxLength={POLL_QUESTION_MAX} placeholder="Quelle carte pour samedi ?" value={q} onValeur={setQ} erreur={sous("so-q")} />
      <div class="d-pile d-serres">
        <h3>Les réponses, de 2 à 6</h3>
        {rep.map((v, i) => (
          <div key={i} class="d-repli" style={`--c:${SUITE[i % SUITE.length]}`}>
            <input
              id={`so-${i}`}
              aria-label={`Réponse ${i + 1}`}
              aria-invalid={sous(`so-${i}`) ? true : undefined}
              maxLength={POLL_OPTION_MAX}
              placeholder={`Réponse ${i + 1}`}
              value={v}
              onInput={(e) => {
                const t = e.currentTarget.value;
                setRep((l) => l.map((x, k) => (k === i ? t : x)));
              }}
            />
            {sous(`so-${i}`) && (
              <small class="d-err" role="alert">
                {sous(`so-${i}`)}
              </small>
            )}
          </div>
        ))}
        {rep.length < POLL_MAX_OPTIONS && (
          <B
            onClick={() => {
              setRep((l) => [...l, ""]);
              requestAnimationFrame(() => document.getElementById(`so-${rep.length}`)?.focus());
            }}
          >
            Ajouter une réponse
          </B>
        )}
      </div>
      <Champ nom="Fin du vote, facultative" type="date" min={bornes.min.slice(0, 10)} max={bornes.max.slice(0, 10)} value={fin} onValeur={setFin} aide="Dans 90 jours au plus. Sans date, vous le fermez vous-même." />
      <div class="d-pile d-serres">
        <h3>Ce que verra le clan</h3>
        <div class="d-bloc d-vote">
          <p class="d-grand">{q.trim() || "Votre question"}</p>
          <ul class="d-bandes">
            {rep.map((x, k) => (
              <li key={k} style={`--c:${SUITE[k % SUITE.length]};--p:0%`}>
                <i />
                <span>{x.trim() || `Réponse ${k + 1}`}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Refus dit={refus} />
    </Volet>
  );
}

/* ---------- Le Gaulois de la semaine ---------- */

/** Les membres que le serveur accepte : ceux de la liste publique. */
const usePseudos = () => useLu("pseudos", async () => {
  const brut = await readMembersList(adresse("/data/members.json"));
  return { brut, choix: pickChoices(brut) };
});

export function Semaine() {
  const { prendre, tenue, demander, mess } = useCadre();
  const now = useNow();
  const lu = useGauloisDeLaSemaine();
  const pseudos = usePseudos();
  const [volet, setVolet] = useState<"non" | "membre" | "mot">(() => (prendre() ? "membre" : "non"));
  const choix = lu.d?.choix ?? null;
  const passe = !choix || choix.week < currentPickWeek(now);
  const retirer = () =>
    demander({
      titre: "Retirer ce choix ?",
      texte: "Le Gaulois et votre mot disparaissent de la page Membres.",
      oui: "Retirer",
      faire: async () => {
        await call("delete_weekly_pick");
        await lu.relire();
        mess("Choix retiré.");
      },
    });
  return (
    <Page
      id="semaine"
      outils={
        <B sorte="r" onClick={() => setVolet("membre")}>
          Choisir un Gaulois
        </B>
      }
      aide={["Votre choix paraît sur la page Membres du site, avec votre mot. Tout le monde le lit.", "Il y reste jusqu'au choix suivant."]}
    >
      <Lue lu={lu}>
        {() =>
          !choix ? (
            <Vide titre="Personne pour l'instant" texte="Choisissez un membre et dites pourquoi : la page Membres le montrera." />
          ) : (
            <section class="d-bloc d-socle" data-testid="direction-semaine">
              <div class="d-plinthe">
                <Gau tenue={tenue(choix.player)} k={4} />
              </div>
              <div class="d-pile">
                <Eti ton={passe ? "" : "ok"}>{passe ? "Semaine passée" : "Sur la page Membres"}</Eti>
                <h2 class={tailleNom(choix.player)}>{choix.player}</h2>
                <p class="d-doux">Pour {pickWeekLabel(choix.week)}.</p>
                {choix.note && <blockquote>« {choix.note} »</blockquote>}
                {pseudos.d && !shownOnHome(pseudos.d.brut, choix.player) && <p class="d-warn">Ce pseudo n'est plus dans la liste du clan : la page Membres ne le montre plus.</p>}
                <div class="d-rang">
                  {!passe && <B onClick={() => setVolet("mot")}>Changer le mot</B>}
                  <B sorte="x" onClick={retirer}>
                    Retirer ce choix
                  </B>
                </div>
              </div>
            </section>
          )
        }
      </Lue>
      {volet !== "non" && (
        <ChoisirUnGaulois
          depart={volet === "mot" && choix ? { nom: choix.player, mot: choix.note ?? "" } : null}
          onFermer={() => setVolet("non")}
          onFait={async (nom) => {
            setVolet("non");
            await lu.relire();
            mess(`${nom} est le Gaulois de la semaine.`);
          }}
        />
      )}
    </Page>
  );
}
function ChoisirUnGaulois({ depart, onFermer, onFait }: { depart: { nom: string; mot: string } | null; onFermer: () => void; onFait: (nom: string) => Promise<void> }) {
  const { tenue } = useCadre();
  const pseudos = usePseudos();
  const [nom, setNom] = useState<string | null>(depart?.nom ?? null);
  const [mot, setMot] = useState(depart?.mot ?? "");
  const [q, setQ] = useState("");
  const { occupe, rate, envoyer, sous, refus } = useEnvoi();
  const trouves = searchChoices(pseudos.d?.choix ?? [], q).filter((x) => !x.twin);
  const [l, plus] = useMorceau(trouves, 40, q);
  // Sans la liste publique, le pseudo se tape : le serveur le vérifie.
  const libre = pseudos.d !== undefined && pseudos.d.choix === null;
  const enregistrer = () => {
    if (!nom) return;
    if (!mot.trim()) return rate("se-mot", "Écrivez un mot pour ce Gaulois.");
    envoyer(async () => {
      await call("save_weekly_pick", { p_player: findChoice(pseudos.d?.choix ?? [], nom)?.name ?? nom, p_note: mot.trim() });
      await onFait(nom);
    });
  };
  return (
    <Volet
      titre="Gaulois de la semaine"
      onFermer={onFermer}
      pied={
        nom ? (
          <B sorte="r" disabled={occupe} onClick={enregistrer}>
            {occupe ? "Un instant…" : "Enregistrer"}
          </B>
        ) : undefined
      }
    >
      {nom ? (
        <>
          <div class="d-rang d-serre">
            <Gau tenue={tenue(nom)} k={2} />
            <div class="d-pile d-serres">
              <h3 class="d-grand">{nom}</h3>
              <B petit onClick={() => setNom(null)}>
                Choisir un autre membre
              </B>
            </div>
          </div>
          <Zone id="se-mot" nom="Le mot de l'équipe gauloise" aide={`${WEEKLY_PICK_NOTE_MAX} caractères au plus.`} maxLength={WEEKLY_PICK_NOTE_MAX} placeholder="Pourquoi ce Gaulois ?" value={mot} onValeur={setMot} erreur={sous("se-mot")} />
          <Refus dit={refus} />
        </>
      ) : (
        <>
          <Champ nom={libre ? "Son pseudo OpenFront" : "Chercher un membre"} type="search" value={q} onValeur={setQ} aide={libre ? "La liste du clan n'a pas pu être lue : le serveur vérifiera." : undefined} />
          {libre ? (
            <B disabled={!q.trim()} onClick={() => setNom(q.trim())}>
              Choisir
            </B>
          ) : trouves.length === 0 ? (
            <p>{pseudos.d ? "Personne à ce nom." : "Un instant…"}</p>
          ) : (
            <>
              <div class="d-gens d-trois">
                {l.map((x) => (
                  <button key={x.name} type="button" onClick={() => setNom(x.name)}>
                    <Gau tenue={tenue(x.name)} k={1} buste />
                    <b>{x.name}</b>
                    <span class="d-doux">Choisir</span>
                  </button>
                ))}
              </div>
              {plus}
            </>
          )}
        </>
      )}
    </Volet>
  );
}

/* ---------- Les images ---------- */

export function Images() {
  const { demander, mess } = useCadre();
  const inv = useInventaire()!;
  useEffect(() => inv.ensure(), []);
  const [q, setQ] = useState("");
  const [volet, setVolet] = useState<SavedImage | "neuve" | null>(null);
  const trouvees = (inv.images ?? []).filter((x) => contient(x.name, q));
  const [l, plus] = useMorceau(trouvees, 24, q);
  const retirer = (x: SavedImage) =>
    demander({
      titre: "Retirer cette image ?",
      texte: "Vous ne pourrez plus la choisir. Les messages déjà envoyés sur Discord la gardent, ceux de l'accueil la perdent.",
      oui: "Retirer",
      faire: async () => {
        await inv.remove(x.id);
        mess("Image retirée.");
      },
    });
  return (
    <Page
      id="images"
      outils={
        <B sorte="r" onClick={() => setVolet("neuve")}>
          Ajouter une image
        </B>
      }
      aide={["Les images que vous pouvez mettre dans un message. 200 au plus, 500 Mo en tout.", "Retirer une image ne change pas les messages déjà envoyés."]}
    >
      <Panne e={inv.problem} relire={inv.reload} garde={inv.images !== null} />
      {inv.images === null ? (
        !inv.problem && <p class="d-bloc d-doux">Un instant…</p>
      ) : inv.images.length === 0 ? (
        <Vide titre="Pas encore d'image" texte="Ajoutez-en une pour la mettre dans vos messages." />
      ) : (
        <section class="d-bloc d-pile">
          <Champ nom="Chercher une image" type="search" value={q} onValeur={setQ} />
          <p class="d-doux">
            {pl(inv.images.length, "image")} sur {INVENTORY_MAX}, {fileSize(inventoryWeight(inv.images))} sur {fileSize(INVENTORY_MAX_BYTES)}
          </p>
          <div class="d-res">
            {trouvees.length === 0 && <p>Pas d'image à ce nom.</p>}
            <div class="d-photos">
              {l.map((x) => (
                <figure key={x.id} data-testid="direction-image">
                  <div class="d-v">{x.missing ? <span class="d-doux">Fichier perdu</span> : <img src={x.url} alt="" loading="lazy" />}</div>
                  <figcaption>
                    <b id={`i${x.id}`}>{x.name}</b>
                    <span class="d-doux d-petit">{x.size === null ? "Poids inconnu" : fileSize(x.size)}</span>
                    <div class="d-rang">
                      <B petit aria-describedby={`i${x.id}`} onClick={() => setVolet(x)}>
                        Renommer
                      </B>
                      <B petit sorte="x" aria-describedby={`i${x.id}`} onClick={() => retirer(x)}>
                        Retirer
                      </B>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
            {plus}
          </div>
        </section>
      )}
      {volet && (
        <UneImage
          x={volet === "neuve" ? null : volet}
          onFermer={() => setVolet(null)}
          onFait={(m) => {
            setVolet(null);
            mess(m);
          }}
        />
      )}
    </Page>
  );
}
/** Ajouter une image (`x` nul), ou la renommer. */
export function UneImage({ x, onFermer, onFait }: { x: SavedImage | null; onFermer: () => void; onFait: (m: string, image?: SavedImage) => void }): ComponentChildren {
  const inv = useInventaire()!;
  const [nom, setNom] = useState(x?.name ?? "");
  const fichier = useRef<File | null>(null);
  const [vue, setVue] = useState<string | null>(null);
  useEffect(() => () => void (vue && URL.revokeObjectURL(vue)), [vue]);
  const { occupe, rate, envoyer, sous, refus, efface } = useEnvoi();
  const garder = () => {
    const f = fichier.current;
    if (!x && !f) return rate("im-f", "Choisissez une image.");
    const mal = imageNameProblem(nom, inv.images ?? [], x?.id ?? null);
    if (mal) return rate("im-n", mal);
    if (!x && f) {
      const plein = inventoryRoomProblem(inv.images ?? [], f.size);
      if (plein) return rate("im-f", plein);
    }
    envoyer(async () => {
      if (x) {
        await inv.rename(x.id, nom.trim());
        onFait("Image renommée.");
      } else if (f && isImageType(f.type)) onFait("Image ajoutée.", await inv.keep(await inv.upload(f, IMAGE_TYPES[f.type]), nom.trim()));
    });
  };
  return (
    <Volet
      titre={x ? "Renommer l'image" : "Ajouter une image"}
      onFermer={onFermer}
      pied={
        <B sorte="r" disabled={occupe} onClick={garder}>
          {occupe ? "Un instant…" : x ? "Enregistrer" : "Ajouter"}
        </B>
      }
    >
      {!x && (
        <div class="d-champ">
          <label for="im-f">Votre image</label>
          <input
            id="im-f"
            type="file"
            accept={Object.keys(IMAGE_TYPES).join(",")}
            aria-invalid={sous("im-f") ? true : undefined}
            aria-describedby="im-aide"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0] ?? null;
              const mal = f && imageFileProblem(f);
              fichier.current = mal ? null : f;
              setVue(f && !mal ? URL.createObjectURL(f) : null);
              if (mal) return rate("im-f", mal);
              efface();
              if (f && !nom.trim()) setNom(suggestedName(f.name));
            }}
          />
          {sous("im-f") && (
            <small class="d-err" role="alert">
              {sous("im-f")}
            </small>
          )}
          <small id="im-aide">PNG, JPEG, GIF ou WebP, 8 Mo au plus.</small>
        </div>
      )}
      {(vue || x) && <img class={c("vueimg")} src={vue ?? x!.url} alt="" />}
      <Champ id="im-n" nom="Son nom" maxLength={IMAGE_NAME_MAX} placeholder="Affiche du tournoi" value={nom} onValeur={setNom} erreur={sous("im-n")} />
      <Refus dit={refus} />
    </Volet>
  );
}
