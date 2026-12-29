import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { canRedoRequest, inFilter, listMayBeCut, matchesSearch, MEMBERS_LIMIT, redoRequestDone, redoRequestQuestion, ROLE_RANK, rosterCell, type MemberFilter, type OpenRequests } from "../../lib/compte/admin-members";
import { categoryOf, fmtLogDay, groupByDay, LOG_CATEGORIES, LOG_LIMIT, LOG_PAGE, logCounts, logEntry, matchesLogSearch, type LogCategory, type LogTone } from "../../lib/compte/admin-log";
import { call } from "../../lib/compte/api";
import { announcePendingChange } from "../../lib/compte/pending";
import { gameRoleLabel, READY_REASONS, requestProfile, REQUESTS_LIMIT, requestWait, requestWho, rosterDetail, rosterLine } from "../../lib/compte/requests";
import { ROLE_LABELS, type LogRow, type MemberRow, type RequestRow, type Role } from "../../lib/compte/types";
import { fmtDate, fmtDateTime, fmtInt } from "../../lib/format";
import { messageOf, useNow } from "../compte/common";
import { useCadre, Volet } from "./cadre";
import { lignes, useLu } from "./donnees";
import { B, c, Case, Champ, Choix, Eti, Gau, Ic, Lot, pl, tailleNom, TexteLong, useMorceau, Vide, Zone, type Icone, type Ton } from "./kit";
import { ouvertes, useDemandes, useMembres, useVivant } from "./lectures";
import Page, { Lue } from "./Page";

/* ---------- Les demandes ---------- */

/** Le nom montré : le pseudo de la liste officielle, sinon celui de Discord. */
const nomDe = (r: RequestRow): string => r.roster_username ?? requestWho(r);

type Reglees = Record<number, { r: RequestRow; ok: boolean }>;
function File({ rows, roster, reglees, envoi, onValider, onRefuser }: { rows: RequestRow[]; roster: string; reglees: Reglees; envoi: number | null; onValider: (r: RequestRow) => void; onRefuser: (r: RequestRow) => void }) {
  const now = useNow();
  // Une demande réglée que la relecture ne donne plus garde sa carte le temps de s'en aller.
  const tout = [...rows, ...Object.values(reglees).map((x) => x.r).filter((r) => !rows.some((o) => o.id === r.id))].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const [l, plus] = useMorceau(tout, 12);
  if (tout.length === 0) return <Vide titre="Personne n'attend" texte="Chaque nouvelle demande s'annonce dans le salon de l'équipe gauloise." />;
  return (
    <>
      <p class="d-petit d-sur" data-testid="requests-roster">
        La plus ancienne d'abord{rows.length >= REQUESTS_LIMIT ? `, ${REQUESTS_LIMIT} au plus à l'écran` : ""}. {roster}
      </p>
      <div class="d-file">
        {l.map((r) => {
          const fait = reglees[r.id];
          const attente = requestWait(r.created_at, now);
          const profil = requestProfile(r);
          const role = gameRoleLabel(r.game_role);
          const nom = nomDe(r);
          return (
            <article key={r.id} class={c("bloc dem", fait && "fait")} data-testid="membership-request">
              <div class="d-haut">
                <Gau tenue={null} k={2} gris={!fait?.ok} />
                <div>
                  <h2 id={`d-q${r.id}`} tabIndex={-1} class={tailleNom(nom)}>
                    {nom}
                  </h2>
                  <p class="d-doux">{r.discord_name ? `Discord : ${r.discord_name}` : r.name}</p>
                </div>
              </div>
              <ul class="d-verif">
                <li class={r.in_roster ? "d-ok" : "d-warn"}>
                  <Ic n="parchemin" />
                  <span>{r.in_roster ? "Dans la liste officielle du clan" : `Absent de la liste officielle du clan${profil ? "" : ` : ${rosterDetail(r)}`}`}</span>
                </li>
                {role && (
                  <li>
                    <Ic n="casque" />
                    <span>{role}</span>
                  </li>
                )}
                <li class={attente.late ? "d-warn" : undefined}>
                  <Ic n="sablier" />
                  <span>Attend depuis {attente.short}</span>
                </li>
                {profil && (
                  <li>
                    <Ic n="oeil" />
                    <a href={profil.href} target="_blank" rel="noopener noreferrer">
                      Voir son profil OpenFront
                    </a>
                  </li>
                )}
              </ul>
              {r.note && (
                <div class="d-mot">
                  <TexteLong>{r.note}</TexteLong>
                </div>
              )}
              <div class="d-rang">
                {fait ? (
                  <Eti ton={fait.ok ? "ok" : "bad"}>{fait.ok ? "Validé" : "Refusé"}</Eti>
                ) : (
                  <>
                    <B sorte="r" disabled={envoi !== null} aria-describedby={`d-q${r.id}`} onClick={() => onValider(r)}>
                      {envoi === r.id ? "Un instant…" : "Valider"}
                    </B>
                    <B disabled={envoi !== null} aria-describedby={`d-q${r.id}`} onClick={() => onRefuser(r)}>
                      Refuser
                    </B>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {plus}
    </>
  );
}
export function Demandes() {
  const { mess, demander } = useCadre();
  const lu = useDemandes();
  const [reglees, setReglees] = useState<Reglees>({});
  const [envoi, setEnvoi] = useState<number | null>(null);
  const [refus, setRefus] = useState<RequestRow | null>(null);
  const relire = async () => {
    await lu.relire();
    announcePendingChange();
  };
  useVivant(lu.relire);

  /** La demande est réglée par le serveur, puis sa carte reste un instant avant de s'en aller. */
  const decider = async (r: RequestRow, ok: boolean, raison: string | null) => {
    await call("review_membership", { p_request: r.id, p_approve: ok, p_reason: raison });
    setReglees((x) => ({ ...x, [r.id]: { r, ok } }));
    mess(`${nomDe(r)} : ${ok ? "validé" : "refusé"}.`);
    // Le focus passe au nom du joueur suivant, jamais sur un bouton : une touche gardée enfoncée ne valide rien d'autre.
    const suivant = [...document.querySelectorAll<HTMLElement>(".d-dem:not(.d-fait) h2")].find((h) => h.id !== `d-q${r.id}`);
    (suivant ?? document.querySelector<HTMLElement>(".d-app h1"))?.focus({ preventScroll: true });
    setTimeout(() => {
      void relire().then(() => setReglees((avant) => Object.fromEntries(Object.entries(avant).filter(([id]) => Number(id) !== r.id))));
    }, 1900);
  };
  const valider = (r: RequestRow) => {
    if (envoi !== null) return;
    if (!r.in_roster) return demander({ titre: "Valider quand même ?", texte: `${nomDe(r)} n'est pas dans la liste officielle du clan. Vérifiez sur Discord que c'est la bonne personne.`, oui: "Valider quand même", faire: () => decider(r, true, null) });
    setEnvoi(r.id);
    decider(r, true, null)
      .catch((e: unknown) => {
        mess({ texte: messageOf(e), mal: true });
        void relire();
      })
      .finally(() => setEnvoi(null));
  };
  return (
    <Page
      id="demandes"
      aide={[
        "Valider relie le compte Discord au joueur : il voit la partie réservée aux membres.",
        "Le contrôle à faire est toujours le même : est-ce la bonne personne ? Demandez-lui sur Discord en cas de doute, un pseudo se copie.",
        "Refuser n'est pas définitif. Le joueur lit votre raison et peut recommencer.",
        "L'attente se colore après 48 heures.",
      ]}
    >
      <Lue lu={lu}>
        {({ rows, roster }) => <File rows={rows} roster={rosterLine(roster)?.text ?? ""} reglees={reglees} envoi={envoi} onValider={valider} onRefuser={setRefus} />}
      </Lue>
      {refus && (
        <Refuser
          r={refus}
          onFermer={() => setRefus(null)}
          onRefuser={async (raison) => {
            await decider(refus, false, raison);
            setRefus(null);
          }}
        />
      )}
    </Page>
  );
}

function Refuser({ r, onFermer, onRefuser }: { r: RequestRow; onFermer: () => void; onRefuser: (raison: string | null) => Promise<void> }) {
  const [raison, setRaison] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <Volet
      titre={`Refuser ${nomDe(r)}`}
      onFermer={onFermer}
      pied={
        <B
          sorte="r"
          disabled={occupe}
          onClick={() => {
            setOccupe(true);
            onRefuser(raison.trim() || null).catch((e: unknown) => {
              setErreur(messageOf(e));
              setOccupe(false);
            });
          }}
        >
          {occupe ? "Un instant…" : "Refuser la demande"}
        </B>
      }
    >
      <Lot nom="Raison toute prête">
        <div class="d-choix">
          {READY_REASONS.map((t) => (
            <button key={t} type="button" aria-pressed={raison === t} onClick={() => setRaison(t)}>
              {t}
            </button>
          ))}
        </div>
      </Lot>
      <Zone nom="Votre raison, facultative" aide="Le joueur la lira." maxLength={300} value={raison} erreur={erreur} onValeur={setRaison} />
    </Volet>
  );
}

/* ---------- Les comptes ---------- */

const FILTRES: readonly (readonly [Exclude<MemberFilter, "ally">, string])[] = [
  ["all", "Tous"],
  ["validated", "Validés"],
  ["pending", "En attente"],
  ["suspended", "Suspendus"],
  ["staff", "Équipe gauloise"],
  ["check", "À vérifier"],
];
/** « À vérifier » : seulement les comptes hors de la liste officielle. Une demande en cours a déjà sa page. */
const garde = (m: MemberRow, f: MemberFilter, ouv: OpenRequests | null): boolean => (f === "check" ? horsListe(m, ouv) : inFilter(m, f, ouv, undefined));
const horsListe = (m: MemberRow, ouv: OpenRequests | null): boolean => m.status !== "pending" && ["left", "not_found"].includes(rosterCell(m, ouv));

function etatDuCompte(m: MemberRow, ouv: OpenRequests | null): [Ton, string] {
  if (m.status === "suspended") return ["bad", "Suspendu"];
  if (m.status === "validated") return ["ok", "Validé"];
  const liste = rosterCell(m, ouv);
  return ["warn", liste === "request" ? "Demande envoyée" : liste === "no_request" ? "Sans demande" : "En attente"];
}

export function Comptes() {
  const { prendre, tenue, dire, aller } = useCadre();
  const membres = useMembres();
  const demandes = useDemandes();
  const ouv = ouvertes(demandes.e ? undefined : demandes.d);
  const [depart] = useState(prendre);
  const [filtre, setFiltre] = useState<MemberFilter>(() => {
    const f = depart.startsWith("filtre:") ? depart.slice(7) : "all";
    return FILTRES.find(([id]) => id === f)?.[0] ?? "all";
  });
  const [q, setQ] = useState("");
  const [partout, setPartout] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(depart.startsWith("compte:") ? depart.slice(7) : null);
  // Le serveur coupe la liste à 500 : au-delà, c'est lui qui cherche.
  const [plus, setPlus] = useState<{ q: string; rows: MemberRow[] } | null>(null);
  const relire = () => Promise.all([membres.relire(), demandes.relire()]);
  useVivant(relire);
  const coupee = listMayBeCut(membres.d?.length ?? 0, "");
  useEffect(() => {
    if (!coupee || q.trim() === "") return setPlus(null);
    const t = setTimeout(() => {
      lignes<MemberRow>("list_members", { p_search: q.trim(), p_limit: MEMBERS_LIMIT }).then(
        (rows) => setPlus(rows && { q, rows }),
        () => setPlus(null),
      );
    }, 350);
    return () => clearTimeout(t);
  }, [q, coupee]);
  const tous = plus?.q === q ? plus.rows : (membres.d ?? []);
  const trouves = tous.filter((m) => ((q && partout) || garde(m, filtre, ouv)) && matchesSearch(m, q));
  const [l, suite] = useMorceau(trouves, 40, `${filtre}|${q}|${partout}`);
  const compte = tous.find((m) => m.user_id === ouvert);
  return (
    <Page
      id="comptes"
      aide={[
        "Un compte paraît ici après sa première connexion. « Gaulois n° » : il n'a pas encore de pseudo validé.",
        "Membre : ses pages. Officier : demandes, messages sur l'accueil, événements, sondages. Admin : aussi les suspensions, les rôles, Discord et le journal.",
        "Suspendre ferme tout le site au compte, sans rien effacer. Rétablir annule la suspension.",
        "Refaire la demande délie le compte du joueur, quand la liste officielle ne le retrouve pas.",
        "À vérifier : le joueur n'est pas, ou plus, dans la liste officielle du clan.",
      ]}
    >
      <Lue lu={membres}>
        {(rows) => (
          <section class="d-bloc d-pile">
            <Champ nom="Chercher un membre" type="search" placeholder="Pseudo ou nom Discord" value={q} onValeur={setQ} />
            {filtre !== "all" && q !== "" && (
              <Case value={partout} onValeur={setPartout}>
                Chercher dans tous les comptes
              </Case>
            )}
            <Choix
              nom="Quels comptes"
              liste={FILTRES.map(([id, nom]) => [id, nom, rows.filter((m) => garde(m, id, ouv)).length] as const)}
              actif={filtre as Exclude<MemberFilter, "ally">}
              onChoix={(f) => {
                setFiltre(f);
                dire(pl(rows.filter((m) => garde(m, f, ouv) && matchesSearch(m, q)).length, "compte"));
              }}
            />
            {coupee && <p class="d-doux d-petit">Les {fmtInt(MEMBERS_LIMIT)} comptes les plus récents. La recherche trouve aussi les autres.</p>}
            <div class="d-res">
              {trouves.length === 0 ? (
                <p>{q ? `Personne à ce nom${filtre !== "all" && !partout ? " dans cette partie. Cherchez dans tous les comptes." : "."}` : rows.length ? "Personne ici." : "Un compte paraît ici après sa première connexion."}</p>
              ) : (
                <>
                  <p class="d-doux d-petit" role="status">
                    {pl(trouves.length, "compte")}
                  </p>
                  <div class="d-gens">
                    {l.map((m) => (
                      <button key={m.user_id} type="button" data-testid="member-row" onClick={() => setOuvert(m.user_id)}>
                        <Gau tenue={tenue(m.name)} k={1} buste gris={m.status !== "validated"} />
                        <span>
                          <b>{m.name}</b>
                          <small>{m.discord_name ?? "Sans Discord"}</small>
                        </span>
                        <span class="d-c3">{m.role === "member" ? <span class="d-doux">Membre</span> : <b>{ROLE_LABELS[m.role]}</b>}</span>
                        <span class="d-c4">
                          <EtatDe m={m} ouv={ouv} />
                        </span>
                        <span class="d-c5 d-doux">Ouvrir</span>
                      </button>
                    ))}
                  </div>
                  {suite}
                </>
              )}
            </div>
          </section>
        )}
      </Lue>
      {compte && <Compte m={compte} ouv={ouv} relire={relire} onFermer={() => setOuvert(null)} onDemande={() => aller("demandes")} />}
    </Page>
  );
}
function EtatDe({ m, ouv }: { m: MemberRow; ouv: OpenRequests | null }) {
  const [ton, mot] = horsListe(m, ouv) && m.status === "validated" ? (["warn", "À vérifier"] as const) : etatDuCompte(m, ouv);
  return <Eti ton={ton}>{mot}</Eti>;
}

const DROITS: readonly (readonly [Role, string])[] = [
  ["member", "Ses pages et Mon Gaulois."],
  ["officer", "Répond aux demandes et publie sur l'accueil."],
  ["admin", "Tout, sauf nommer des admins."],
];

function Compte({ m, ouv, relire, onFermer, onDemande }: { m: MemberRow; ouv: OpenRequests | null; relire: () => Promise<unknown>; onFermer: () => void; onDemande: () => void }) {
  const { me, rang, tenue, demander, mess } = useCadre();
  const [role, setRole] = useState<Role>(m.role);
  const [raison, setRaison] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLDivElement>(null);
  const soi = m.number === me.number;
  const chef = m.role === "founder";
  const touche = !soi && !chef && rang >= 3 && ROLE_RANK[m.role] < rang;
  const pourquoi = chef ? "Le fondateur ne peut être ni changé ni suspendu." : soi ? "Vous ne pouvez pas changer votre propre compte." : rang < 3 ? "Seul un admin change les rôles et suspend." : "Seul le fondateur touche au compte d'un admin.";
  const [ton, mot] = etatDuCompte(m, ouv);
  const liste = rosterCell(m, ouv);
  /** Fait, relu, puis dit. `retour` : ce qui le défait pour de vrai. */
  const fait = async (texte: string, retour?: () => Promise<unknown>) => {
    onFermer();
    await relire();
    mess({
      texte,
      ...(retour && {
        annuler: async () => {
          await retour();
          await relire();
        },
      }),
    });
  };
  const changer = () => {
    if (role === m.role) return mess("C'est déjà son rôle.");
    const avant = m.role;
    demander({
      titre: `${m.name} devient ${ROLE_LABELS[role].toLowerCase()} ?`,
      texte: role === "member" ? "Ce compte perd l'accès à la Direction." : "Le changement prend effet tout de suite.",
      oui: "Changer le rôle",
      faire: async () => {
        await call("set_member_role", { p_user: m.user_id, p_role: role });
        await fait(`${m.name} est maintenant ${ROLE_LABELS[role].toLowerCase()}.`, () => call("set_member_role", { p_user: m.user_id, p_role: avant }));
      },
    });
  };
  const suspendre = () => {
    const r = raison.trim();
    if (!r) {
      setErreur("Écrivez la raison : le membre la lira.");
      champ.current?.querySelector("input")?.focus();
      return;
    }
    demander({
      titre: `Suspendre ${m.name} ?`,
      texte: "Le site lui sera fermé aussitôt. Rien n'est effacé, vous pourrez rétablir le compte.",
      oui: "Suspendre",
      faire: async () => {
        await call("suspend_member", { p_user: m.user_id, p_reason: r });
        await fait(`${m.name} est suspendu.`, () => call("reinstate_member", { p_user: m.user_id }));
      },
    });
  };
  const retablir = () =>
    demander({
      titre: `Rétablir ${m.name} ?`,
      texte: "Ce compte retrouve le site.",
      oui: "Rétablir",
      faire: async () => {
        await call("reinstate_member", { p_user: m.user_id });
        await fait(`${m.name} peut revenir.`);
      },
    });
  const refaire = () => {
    const [titre, ...texte] = redoRequestQuestion(m.name, m.role).split("\n\n");
    demander({
      titre: titre!,
      texte: texte.join(" "),
      oui: "Refaire la demande",
      faire: async () => {
        await call("reset_member_link", { p_user: m.user_id });
        await fait(redoRequestDone(m.name, m.discord_name));
      },
    });
  };
  return (
    <Volet titre={m.name} onFermer={onFermer}>
      <div class="d-rang d-serre">
        <Gau tenue={tenue(m.name)} k={2} gris={m.status !== "validated"} />
        <div class="d-pile d-serres">
          <Eti ton={ton}>{mot}</Eti>
          <span>{ROLE_LABELS[m.role]}</span>
          <span class="d-doux">{m.discord_name ? `Discord : ${m.discord_name}` : "Sans compte Discord"}</span>
          <span class="d-doux">
            Gaulois n° {fmtInt(m.number)}, arrivé le {fmtDate(m.created_at)}
          </span>
          {horsListe(m, ouv) && <Eti ton="warn">{liste === "left" ? "N'est plus dans la liste officielle" : "Pas trouvé dans la liste officielle"}</Eti>}
          {m.status_reason && <span>Raison : {m.status_reason}</span>}
        </div>
      </div>
      {liste === "request" && <B onClick={onDemande}>Voir sa demande</B>}
      {!touche && <p class="d-mot">{pourquoi}</p>}
      {touche && m.status === "validated" && (
        <fieldset class="d-pile">
          <legend>Son rôle</legend>
          {DROITS.map(([r, t]) => {
            const ferme = r === "admin" && rang < 4;
            return (
              <label key={r} class="d-case">
                <input type="radio" name="role" value={r} checked={role === r} disabled={ferme} onChange={() => setRole(r)} />
                <span>
                  <b>{ROLE_LABELS[r]}</b>
                  <br />
                  <span class="d-doux d-petit">{ferme ? "Donné par le fondateur seulement." : t}</span>
                </span>
              </label>
            );
          })}
          <B sorte="r" onClick={changer}>
            Changer le rôle
          </B>
        </fieldset>
      )}
      {touche && canRedoRequest(m, rang) && (
        <div class="d-pile d-serres">
          <hr class="d-sep" />
          <h3>La liste officielle ne le retrouve pas</h3>
          <B onClick={refaire}>Lui faire refaire sa demande</B>
        </div>
      )}
      {touche && m.status === "suspended" && (
        <B sorte="r" onClick={retablir}>
          Rétablir le compte
        </B>
      )}
      {touche && m.status === "validated" && (
        <div class="d-pile d-serres" ref={champ}>
          <hr class="d-sep" />
          <h3>Suspendre</h3>
          <Champ
            nom="Raison"
            aide="Le membre la lira."
            maxLength={300}
            value={raison}
            erreur={erreur}
            onValeur={(v) => {
              setRaison(v);
              setErreur(null);
            }}
          />
          <B sorte="x" onClick={suspendre}>
            Suspendre ce compte
          </B>
        </div>
      )}
    </Volet>
  );
}

/* ---------- Le journal ---------- */

const ICONES_DU_JOURNAL: Record<LogCategory, Icone> = { requests: "roles", roles: "bouclier", suspensions: "porte", news: "affiche", settings: "etiquette", alliance: "parchemin", other: "parchemin" };
const TONS: Record<LogTone, string> = { ok: "d-ok", warn: "d-warn", danger: "d-bad", ally: "d-info", muted: "" };
const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

export function Journal() {
  const { dire } = useCadre();
  const lu = useLu("journal", () => lignes<LogRow>("list_admin_log", { p_limit: LOG_LIMIT }));
  useVivant(lu.relire);
  const [genre, setGenre] = useState<LogCategory | "all">("all");
  const [q, setQ] = useState("");
  // L'alliance n'a plus d'écran à la Direction : ses anciennes lignes ne se montrent plus.
  const entrees = useMemo(() => (lu.d ?? []).filter((r) => categoryOf(r.action) !== "alliance").map((r) => logEntry(r, fmtDateTime)), [lu.d]);
  const nombres = logCounts(entrees);
  const vues = entrees.filter((e) => (genre === "all" || e.category === genre) && matchesLogSearch(e, q));
  const [l, plus] = useMorceau(vues, LOG_PAGE, `${genre}|${q}`);
  return (
    <Page id="journal" aide={["Chaque action de l'équipe gauloise s'écrit ici toute seule. Personne ne peut la modifier ni l'effacer.", `L'écran montre les ${fmtInt(LOG_LIMIT)} dernières lignes, ${LOG_PAGE} à la fois.`]}>
      <Lue lu={lu}>
        {() => (
          <section class="d-bloc d-pile">
            <Champ nom="Chercher" type="search" placeholder="Un nom ou un mot" value={q} onValeur={setQ} />
            <Choix
              nom="Quelles actions"
              liste={[["all", "Tout", entrees.length] as const, ...LOG_CATEGORIES.filter((x) => x.id !== "alliance").map((x) => [x.id, x.label, nombres[x.id]] as const)]}
              actif={genre}
              onChoix={(g) => {
                setGenre(g);
                dire(pl(g === "all" ? entrees.length : nombres[g], "ligne"));
              }}
            />
            <div class="d-res" data-testid="admin-log">
              {vues.length === 0 && <p>{entrees.length === 0 ? "Chaque geste de l'équipe gauloise s'écrira ici." : q ? "Rien ne correspond à cette recherche." : "Rien de ce genre."}</p>}
              {groupByDay(l).map(({ day, rows }) => (
                <section key={day} class="d-jour">
                  <h2>{fmtLogDay(day)}</h2>
                  <ul>
                    {rows.map((e) => (
                      <li key={e.row.id}>
                        <time dateTime={e.row.at}>{heure.format(new Date(e.row.at))}</time>
                        <span class={TONS[e.tone]}>
                          <Ic n={ICONES_DU_JOURNAL[e.category]} />
                        </span>
                        <span>
                          <b>{e.line.who}</b> {e.line.what}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {plus}
            </div>
          </section>
        )}
      </Lue>
    </Page>
  );
}
