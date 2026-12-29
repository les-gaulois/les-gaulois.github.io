import { useEffect, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { fmtVotes, pollRows } from "../../../lib/compte/polls";
import { IDEA_MAX, IDEA_MIN, IDEA_NOTE_MAX, IDEA_OPEN_MAX, ideaProblem, openIdeas, type IdeaStatus, type QgIdea, type QgPoll } from "../../../lib/compte/qg";
import { choixEnTete, egaliteEnTete, rangerSondages, tempsRestant } from "../../../lib/compte/qg-decisions";
import { fmtDate, fmtInt } from "../../../lib/format";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { iconeDuConseil, type IconeDuConseil } from "../../../lib/jeu/icones-du-conseil";
import { Etiquette, Px } from "../../jeu/Pixels";
import type { Aussitot, LeClan } from "./donnees";
import { SceneDesSuggestions } from "./ScenesDuClan";
import { Buste, Nom, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Panneau, Retour, SansDonnees } from "./kit";


/**
 * « Conseil » (28 novembre 2026), la troisième partie du clan, venue des onglets « Décisions » et « Idées » du QG, refaite
 * pour se lire d'un coup d'œil : l'en-tête dit ce qui attend le membre ; chaque vote ouvert est une question et ses choix en
 * grandes cases (`vote_poll`) : les parts ne paraissent qu'une fois son vote posé, et on peut changer d'avis tant que le
 * vote est ouvert ; personne ne voit qui a voté quoi. Puis la boîte à idées, en cartes signées par le Gaulois de leur auteur,
 * la plus soutenue d'abord (`save_idea`, `support_idea`, `delete_idea` ; l'équipe tranche, `decide_idea`) ; le site montre
 * combien soutiennent, jamais qui. Enfin les votes passés, chacun réduit à son choix gagnant.
 */
export default function LeConseil({ clan, equipe, gaulois }: { clan: LeClan; equipe: boolean; gaulois: GauloisDuClan }) {
  if (clan.qg === null) {
    return (
      <div class="clan-jeu" data-testid="clan-conseil">
        <Panneau id="clan-conseil-panne" titre="Les suggestions" testid="clan-conseil-panne">
          <SansDonnees quoi="Le serveur" />
        </Panneau>
      </div>
    );
  }
  if (clan.qg === undefined) return null;
  const sondages = rangerSondages(clan.qg.polls);
  const ouverts = sondages.filter((s) => s.is_open);
  const fermes = sondages.filter((s) => !s.is_open);
  return (
    <div class="clan-jeu clan-conseil sug" data-testid="clan-conseil">
      <SceneDesSuggestions gaulois={gaulois} lanternes={openIdeas(clan.qg.ideas).map((i) => i.supports)} aGauche>
        <div class="sug-page">
          <Proposer clan={clan} gaulois={gaulois} miennes={openIdeas(clan.qg.ideas).filter((i) => i.mine).length} />
          <div class="sug-droite">
            {ouverts.map((s) => (
              <Vote key={s.id} s={s} clan={clan} />
            ))}
            <Tableau clan={clan} idees={clan.qg.ideas} equipe={equipe} gaulois={gaulois} fermes={fermes} />
          </div>
        </div>
      </SceneDesSuggestions>
    </div>
  );
}

/** Une petite icône des suggestions, toujours à côté de son mot. */
const Ico = ({ nom }: { nom: IconeDuConseil }) => <i class="sug-ico" aria-hidden="true" style={`--i:${urlDeLaPlanche(`conseil|${nom}`, () => iconeDuConseil(nom))}`} />;

/** Un vote ouvert : le temps qui reste, la question en grand, les choix en grandes cases. */
function Vote({ s, clan }: { s: QgPoll; clan: LeClan }) {
  const { rows, total } = pollRows(s);
  const reste = tempsRestant(s.closes_at, Date.now());
  const vote = s.mine !== null;
  const voter = (i: number): void => {
    if (s.mine === i) return;
    const local: Aussitot = { qg: (q) => ({ ...q, polls: q.polls.map((x) => (x.id === s.id ? { ...x, mine: i, counts: x.counts.map((c, j) => c + (j === i ? 1 : 0) - (j === x.mine ? 1 : 0)) } : x)) }) };
    void clan.agir(`vote-${s.id}`, () => call("vote_poll", { p_poll: s.id, p_choice: i }), "Vote enregistré.", "qg", local);
  };
  return (
    <section class="sug-vote" aria-label={vote ? "Tu as voté" : "À toi de voter"} data-testid="clan-sondage">
      <p class="clan-vote-tete">
        <Px t={vote ? "Tu as voté" : "À toi de voter"} couleur="or" relief="cerne" />
        {reste && <Etiquette t={reste.texte} ton={reste.proche ? "rouge" : "or"} dit={`Ferme dans ${reste.texte}`} />}
        <span class="clan-note tnum">{fmtVotes(total)}</span>
      </p>
      <p class="clan-question">{s.question}</p>
      <ul class="clan-choix">
        {rows.map((r, i) => {
          const mien = s.mine === i;
          return (
            <li key={i}>
              <button type="button" style={vote ? `--part:${(r.share ?? 0) / 100}` : undefined} class={`clan-choix-case ${mien ? "clan-choix-mien" : ""}`} aria-pressed={mien} onClick={() => voter(i)} data-testid="clan-option">
                <span class="sr-only">Voter : </span>
                <Nom nom={r.label} couleur="gris" auPlus={100} classe="clan-choix-nom" />
                {vote && (
                  <>
                    <Px t={`${r.share ?? 0} %`} couleur="gris" classe="clan-choix-part" dit={`${r.share ?? 0} %, ${fmtVotes(r.count)}`} />
                    <Barre part={(r.share ?? 0) / 100} texte="" teinte={mien ? "or" : "bleu"} />
                  </>
                )}
                {mien && <Etiquette t="Ton choix" ton="or" classe="clan-choix-etiquette" />}
              </button>
            </li>
          );
        })}
      </ul>
      <Retour clan={clan} cles={[`vote-${s.id}`]} />
    </section>
  );
}

/** La bulle toujours ouverte : on écrit tout de suite, sans bouton à trouver ni fenêtre à ouvrir. */
function Proposer({ clan, gaulois, miennes }: { clan: LeClan; gaulois: GauloisDuClan; miennes: number }) {
  const moi = clan.outils?.me;
  const [texte, setTexte] = useState("");
  const [probleme, setProbleme] = useState<string | null>(null);
  const plein = miennes >= IDEA_OPEN_MAX;
  const n = texte.trim().length;
  const proposer = (): void => {
    if (clan.occupe === "idee-nouvelle") return;
    const refus = ideaProblem(texte, miennes);
    setProbleme(refus);
    if (refus) return;
    void clan.agir("idee-nouvelle", () => call("save_idea", { p_body: texte.trim() }), "Ton idée est au tableau !").then((ok) => {
      if (ok) setTexte("");
    });
  };
  return (
    <form
      class="sug-bulle idee-panneau"
      data-part={clan.occupe === "idee-nouvelle" ? "" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (clan.occupe !== "idee-nouvelle") proposer();
      }}
      data-testid="clan-idee-form"
    >
      <label for="clan-idee">
        <Px t="Ton idée" couleur="creme" relief="cerne" dit="Ton idée pour le clan ou le site" />
        {/* Une petite carte par idée à l'étude : les places libres restent en pointillés. */}
        <span class="idee-places" title="Tes idées à l'étude">
          {Array.from({ length: IDEA_OPEN_MAX }, (_, i) => (
            <i key={i} data-pris={i < miennes ? "" : undefined} aria-hidden="true" />
          ))}
          <span class="sr-only">
            , {miennes} sur {IDEA_OPEN_MAX} à l'étude
          </span>
        </span>
      </label>
      {plein ? (
        <p class="sug-plein">Tes {IDEA_OPEN_MAX} idées sont à l'étude. Une place se libère dès que l'équipe gauloise répond à l'une d'elles.</p>
      ) : (
        <>
          {/* On écrit sur la carte même qui sera clouée au tableau. */}
          <div class="sug-idee idee-carte">
            <div class="sug-idee-tete">
              <Buste tenue={tenueDe(gaulois, moi?.nom ?? moi?.pseudo ?? "")} echelle={1} classe="clan-buste-tete" />
              <span>
                <b>Toi</b>
                <small class="tnum">{n < IDEA_MIN ? `encore ${IDEA_MIN - n} ${IDEA_MIN - n > 1 ? "caractères" : "caractère"}` : `${n} sur ${IDEA_MAX}`}</small>
              </span>
            </div>
            <textarea
              id="clan-idee"
              rows={5}
              maxLength={IDEA_MAX}
              value={texte}
              placeholder="Écris-la comme elle vient…"
              onInput={(e) => setTexte(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) proposer();
              }}
              data-testid="clan-idee-texte"
            />
          </div>
          <span class="hv-jauge" data-ton="or" style={`--part:${Math.min(1, n / IDEA_MAX)}`} aria-hidden="true">
            <i />
          </span>
          <button type="submit" class="jeu-btn jeu-n9 idee-envoi" disabled={clan.occupe === "idee-nouvelle"} data-testid="clan-idee-proposer">
            <Ico nom="message" />
            <Px t="Proposer" couleur="encre" dit="Proposer mon idée" />
          </button>
        </>
      )}
      {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
      <Retour clan={clan} cles={["idee-nouvelle"]} />
    </form>
  );
}

const COLONNES: readonly { statut: IdeaStatus; mot: string; vide: string }[] = [
  { statut: "open", mot: "À l'étude", vide: "La prochaine sera la tienne." },
  { statut: "kept", mot: "Retenues", vide: "Bientôt." },
  { statut: "done", mot: "Faites", vide: "Bientôt." },
  { statut: "declined", mot: "Écartées", vide: "Rien ici." },
];
const sansAccent = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Toutes les idées d'un coup d'œil, rangées par réponse ; l'équipe gauloise en change une de colonne quand elle veut. */
function Tableau({ clan, idees, equipe, gaulois, fermes }: { clan: LeClan; idees: readonly QgIdea[]; equipe: boolean; gaulois: GauloisDuClan; fermes: readonly QgPoll[] }) {
  const [tri, setTri] = useState<"soutiens" | "date">("soutiens");
  const [miennes, setMiennes] = useState(false);
  const [cherche, setCherche] = useState("");
  const [tiree, setTiree] = useState<number | null>(null);
  const [sur, setSur] = useState<IdeaStatus | null>(null);
  const mots = sansAccent(cherche.trim());
  const montrees = idees
    .filter((i) => (!miennes || i.mine) && (!mots || sansAccent(`${i.body} ${i.author} ${i.staff_note ?? ""}`).includes(mots)))
    .sort((a, b) => (tri === "soutiens" ? b.supports - a.supports : 0) || b.created_at.localeCompare(a.created_at));
  const deposer = (statut: IdeaStatus): void => {
    const idee = idees.find((i) => i.id === tiree);
    setTiree(null);
    setSur(null);
    if (idee && idee.status !== statut) trancher(clan, idee, statut, idee.staff_note);
  };
  return (
    <section class="sug-tableau" aria-label="Les idées du clan" data-testid="clan-idees">
      <div class="sug-outils">
        <div role="group" aria-label="Ranger les idées" class="sug-tri">
          <button type="button" aria-pressed={tri === "soutiens"} onClick={() => setTri("soutiens")}>
            <Ico nom="coeur" />
            Les plus soutenues
          </button>
          <button type="button" aria-pressed={tri === "date"} onClick={() => setTri("date")}>
            <Ico nom="recent" />
            Les plus récentes
          </button>
        </div>
        <button type="button" class="sug-puce" aria-pressed={miennes} onClick={() => setMiennes(!miennes)}>
          Les miennes
        </button>
        <input type="search" value={cherche} placeholder="Chercher une idée ou un nom" aria-label="Chercher une idée ou un nom" onInput={(e) => setCherche(e.currentTarget.value)} />
        {fermes.length > 0 && <VotesPasses fermes={fermes} />}
      </div>
      <div class="sug-colonnes" tabIndex={0} role="group" aria-label="Les idées par réponse">
        {COLONNES.map(({ statut, mot, vide }) => {
          const ici = montrees.filter((i) => i.status === statut);
          return (
            <section
              key={statut}
              class="sug-colonne"
              data-statut={statut}
              data-sur={sur === statut ? "" : undefined}
              aria-label={mot}
              onDragOver={(e) => {
                if (!tiree) return;
                e.preventDefault();
                if (sur !== statut) setSur(statut);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSur(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                deposer(statut);
              }}
            >
              <h3>
                <span>
                  <Ico nom={statut} />
                  <Px t={mot} couleur="creme" relief="cerne" />
                </span>
                <b class="tnum">{ici.length}</b>
              </h3>
              <ul>
                {ici.map((i) => (
                  <Idee key={i.id} i={i} clan={clan} equipe={equipe} gaulois={gaulois} onTirer={(oui) => setTiree(oui ? i.id : null)} tiree={tiree === i.id} />
                ))}
                {ici.length === 0 && <li class="sug-vide">{mots || miennes ? "Rien ne correspond." : vide}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <Retour clan={clan} cles={["idee-"]} />
    </section>
  );
}

const REPONSES: readonly { statut: IdeaStatus; mot: string }[] = [
  { statut: "open", mot: "À l'étude" },
  { statut: "kept", mot: "Retenir" },
  { statut: "done", mot: "Faite" },
  { statut: "declined", mot: "Écarter" },
];
/** Une réponse se change quand on veut ; le message suit l'idée d'une colonne à l'autre, il n'est effacé que si on le retire. */
const trancher = (clan: LeClan, i: QgIdea, statut: IdeaStatus, note: string | null): void =>
  void clan.agir(`idee-${i.id}`, () => call("decide_idea", { p_idea: i.id, p_status: statut, p_note: note?.trim() || null }), "Réponse enregistrée.", "qg", {
    qg: (q) => ({ ...q, ideas: q.ideas.map((x) => (x.id === i.id ? { ...x, status: statut, staff_note: note?.trim() || null } : x)) }),
  });

/** Une idée, clouée au tableau : son auteur, ses mots, ses soutiens, la réponse de l'équipe ; « Gérer » pour l'équipe. */
function Idee({ i, clan, equipe, gaulois, onTirer, tiree }: { i: QgIdea; clan: LeClan; equipe: boolean; gaulois: GauloisDuClan; onTirer: (oui: boolean) => void; tiree: boolean }) {
  const cle = `idee-${i.id}`;
  const occupe = clan.occupe === cle;
  const [gerer, setGerer] = useState(false);
  const [note, setNote] = useState(i.staff_note ?? "");
  const [sur, setSur] = useState(false);
  useEffect(() => setNote(i.staff_note ?? ""), [i.staff_note]);
  const soutenir = (): void =>
    void clan.agir(cle, () => call("support_idea", { p_idea: i.id, p_on: !i.supported }), i.supported ? "Soutien retiré." : "Soutien noté.", "qg", {
      qg: (q) => ({ ...q, ideas: q.ideas.map((x) => (x.id === i.id ? { ...x, supported: !x.supported, supports: Math.max(0, x.supports + (x.supported ? -1 : 1)) } : x)) }),
    });
  const supprimer = (): void => void clan.agir(cle, () => call("delete_idea", { p_idea: i.id }), i.mine ? "Idée retirée." : "Idée supprimée.");
  const soutiens = `${i.supports} ${i.supports > 1 ? "soutiens" : "soutien"}`;
  const peutSoutenir = i.status === "open" && !i.mine;
  return (
    <li
      class="sug-idee"
      data-mienne={i.mine ? "" : undefined}
      data-tiree={tiree ? "" : undefined}
      draggable={equipe && !gerer}
      onDragStart={(e) => {
        e.dataTransfer?.setData("text/plain", String(i.id));
        onTirer(true);
      }}
      onDragEnd={() => onTirer(false)}
      data-testid="clan-idee"
    >
      <div class="sug-idee-tete">
        <Buste tenue={tenueDe(gaulois, i.author)} echelle={1} classe="clan-buste-tete" />
        <span>
          <b>{i.mine ? "Toi" : i.author}</b>
          <small class="tnum">{fmtDate(i.created_at)}</small>
        </span>
        <button type="button" class="sug-soutien" aria-pressed={i.supported} disabled={!peutSoutenir} aria-label={peutSoutenir ? `${i.supported ? "Retirer mon soutien" : "Soutenir cette idée"}, ${soutiens}` : soutiens} onClick={soutenir} data-testid="clan-idee-soutenir">
          <svg viewBox="0 0 9 8" shape-rendering="crispEdges" aria-hidden="true">
            <path fill="currentColor" d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z" />
          </svg>
          <span class="tnum">{fmtInt(i.supports)}</span>
        </button>
      </div>
      <p>{i.body}</p>
      {i.staff_note && !gerer && (
        <p class="sug-reponse">
          <b>L'équipe gauloise</b> {i.staff_note}
        </p>
      )}
      {gerer && (
        <div class="sug-gerer">
          <div role="group" aria-label="Où ranger cette idée">
            {REPONSES.map(({ statut, mot }) => (
              <button key={statut} type="button" data-statut={statut} aria-pressed={i.status === statut} disabled={occupe} onClick={() => i.status !== statut && trancher(clan, i, statut, note)} data-testid={`clan-idee-${statut}`}>
                <Ico nom={statut} />
                {mot}
              </button>
            ))}
          </div>
          <textarea rows={3} maxLength={IDEA_NOTE_MAX} value={note} aria-label="Le message de l'équipe gauloise" placeholder="Un message de l'équipe gauloise" onInput={(e) => setNote(e.currentTarget.value)} />
          <div class="sug-gerer-pied">
            <button type="button" class="sug-ok" disabled={occupe || note.trim() === (i.staff_note ?? "")} onClick={() => trancher(clan, i, i.status, note)} data-testid="clan-idee-message">
              <Ico nom="message" />
              {i.staff_note ? "Modifier le message" : "Ajouter le message"}
            </button>
            {i.staff_note && (
              <button type="button" disabled={occupe} onClick={() => trancher(clan, i, i.status, null)}>
                <Ico nom="declined" />
                Retirer le message
              </button>
            )}
          </div>
        </div>
      )}
      {(equipe || (i.mine && i.status === "open")) && (
        <div class="sug-idee-pied">
          {equipe && (
            <button type="button" aria-expanded={gerer} onClick={() => (setGerer(!gerer), setSur(false))} data-testid="clan-idee-gerer">
              <Ico nom="gerer" />
              {gerer ? "Fermer" : "Gérer"}
            </button>
          )}
          {(gerer || !equipe) && (
            <button type="button" class="sug-supprimer" data-sur={sur ? "" : undefined} disabled={occupe} onClick={() => (sur ? supprimer() : setSur(true))} onBlur={() => setSur(false)} data-testid="clan-idee-retirer">
              <Ico nom="retirer" />
              {sur ? "Oui, pour toujours" : i.mine ? (equipe ? "Retirer" : "Retirer mon idée") : "Supprimer"}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** Les votes passés, chacun en une ligne : la question, le choix gagnant et sa part (ou « égalité »). */
function VotesPasses({ fermes }: { fermes: readonly QgPoll[] }) {
  const ligne = (s: QgPoll) => {
    const { rows, total } = pollRows(s);
    const tete = choixEnTete(s.counts);
    const egalite = egaliteEnTete(s.counts);
    const gagnant = tete === null ? null : rows[tete];
    return (
      <li key={s.id} class="clan-passe" data-testid="clan-vote-passe">
        <span class="clan-passe-question">{s.question}</span>
        <span class="clan-passe-gagnant">
          {egalite || !gagnant ? (
            <span class="clan-note">{total > 0 ? "Égalité" : "Sans voix"}</span>
          ) : (
            <>
              <Nom nom={gagnant.label} couleur="texte" auPlus={90} />
              <Etiquette t={`${gagnant.share ?? 0} %`} ton="or" />
            </>
          )}
          {s.mine !== null && s.mine === tete && <span class="clan-note">ton choix</span>}
        </span>
        {s.ended_at && <span class="clan-note tnum">{fmtDate(s.ended_at)}</span>}
      </li>
    );
  };
  return (
    <details class="sug-passes" data-testid="clan-votes-fermes">
      <summary>Votes passés</summary>
      <ul class="clan-passes">{fermes.map(ligne)}</ul>
    </details>
  );
}
