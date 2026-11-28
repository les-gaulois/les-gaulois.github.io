import { useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { fmtVotes, pollRows } from "../../../lib/compte/polls";
import { IDEA_MAX, IDEA_MIN, IDEA_OPEN_MAX, IDEA_STATUS_LABELS, decidedIdeas, ideaProblem, openIdeas, pollsAwaitingVote, type IdeaStatus, type QgIdea, type QgPoll } from "../../../lib/compte/qg";
import { choixEnTete, egaliteEnTete, rangerSondages, tempsRestant } from "../../../lib/compte/qg-decisions";
import { fmtDate, fmtInt } from "../../../lib/format";
import { Etiquette, Icone, Px } from "../../jeu/Pixels";
import type { Aussitot, LeClan } from "./donnees";
import { Buste, Nom, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Bouton, Panneau, Retour, SansDonnees } from "./kit";

/** Les votes passés montrés d'emblée ; les autres se déplient. */
const PASSES_MONTRES = 3;
/** Le ton de l'étiquette de chaque état d'une idée. */
const TONS_DES_IDEES: Record<IdeaStatus, "rouge" | "bleu" | "or"> = { open: "bleu", kept: "or", done: "or", declined: "rouge" };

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
        <Panneau id="clan-conseil-panne" titre="Le conseil" testid="clan-conseil-panne">
          <SansDonnees quoi="Le serveur" />
        </Panneau>
      </div>
    );
  }
  if (clan.qg === undefined) return null;
  const sondages = rangerSondages(clan.qg.polls);
  const ouverts = sondages.filter((s) => s.is_open);
  const fermes = sondages.filter((s) => !s.is_open);
  const aVoter = pollsAwaitingVote(clan.qg.polls);
  return (
    <div class="clan-jeu clan-conseil" data-testid="clan-conseil">
      <section class="clan-conseil-tete clan-large" aria-label="Ce qui t'attend au conseil" data-testid="clan-conseil-tete">
        <Icone nom="conseil" classe="clan-conseil-ic" />
        <div class="clan-conseil-tete-mots">
          <Px t={aVoter > 0 ? `${aVoter} ${aVoter > 1 ? "votes t'attendent" : "vote t'attend"}` : ouverts.length > 0 ? "Tu as tout voté" : "Une idée pour le clan ?"} couleur="gris" classe="clan-moyen" />
          <p class="clan-conseil-tete-note">{fmtInt(clan.qg.members)} Gaulois au conseil. Personne ne voit qui a voté quoi.</p>
        </div>
      </section>
      {ouverts.map((s) => (
        <Vote key={s.id} s={s} clan={clan} />
      ))}
      <Idees clan={clan} idees={clan.qg.ideas} equipe={equipe} gaulois={gaulois} />
      {fermes.length > 0 && <VotesPasses fermes={fermes} />}
    </div>
  );
}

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
    <Panneau id={`clan-vote-${s.id}`} titre={vote ? "Tu as voté" : "À toi de voter"} bleu={vote} classe="clan-large" testid="clan-sondage">
      <p class="clan-vote-tete">
        {reste && <Etiquette t={reste.texte} ton={reste.proche ? "rouge" : "or"} dit={`Ferme dans ${reste.texte}`} />}
        <span class="clan-note tnum">{fmtVotes(total)}</span>
      </p>
      <p class="clan-question">{s.question}</p>
      <ul class="clan-choix">
        {rows.map((r, i) => {
          const mien = s.mine === i;
          return (
            <li key={i}>
              <button type="button" class={`clan-choix-case ${mien ? "clan-choix-mien" : ""}`} aria-pressed={mien} onClick={() => voter(i)} data-testid="clan-option">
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
    </Panneau>
  );
}

/** La boîte à idées : un bouton pour proposer, puis les idées à l'étude en cartes, la plus soutenue d'abord. */
function Idees({ clan, idees, equipe, gaulois }: { clan: LeClan; idees: readonly QgIdea[]; equipe: boolean; gaulois: GauloisDuClan }) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const [probleme, setProbleme] = useState<string | null>(null);
  const aLEtude = [...openIdeas(idees)].sort((a, b) => b.supports - a.supports);
  const tranchees = decidedIdeas(idees);
  const miennes = aLEtude.filter((i) => i.mine).length;
  const enTete = aLEtude[0] && aLEtude[0].supports > 0 && (aLEtude[1]?.supports ?? -1) < aLEtude[0].supports ? aLEtude[0].id : null;
  const proposer = (): void => {
    const refus = ideaProblem(texte, miennes);
    setProbleme(refus);
    if (refus) return;
    void clan.agir("idee-nouvelle", () => call("save_idea", { p_body: texte.trim() }), "Idée proposée.").then((ok) => {
      if (ok) {
        setTexte("");
        setOuvert(false);
      }
    });
  };
  return (
    <Panneau id="clan-idees" titre="Boîte à idées" classe="clan-large" testid="clan-idees">
      {ouvert ? (
        <form
          class="clan-idee-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (clan.occupe !== "idee-nouvelle") proposer();
          }}
          data-testid="clan-idee-form"
        >
          <label for="clan-idee" class="clan-titre-texte">
            Ton idée pour le clan ou le site
          </label>
          <textarea id="clan-idee" class="field clan-champ clan-zone" rows={3} maxLength={IDEA_MAX} value={texte} onInput={(e) => setTexte(e.currentTarget.value)} data-testid="clan-idee-texte" />
          <p class="clan-note tnum">
            {texte.trim().length} / {IDEA_MAX} · au moins {IDEA_MIN} caractères, sous ton nom.
          </p>
          {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
          <div class="clan-outils">
            <button type="submit" class="jeu-btn jeu-n9 clan-btn" disabled={clan.occupe === "idee-nouvelle"} data-testid="clan-idee-proposer">
              <Px t="Proposer" couleur="encre" dit="Proposer mon idée" />
            </button>
            <Bouton mot="Annuler" onClick={() => setOuvert(false)} />
          </div>
        </form>
      ) : (
        <div class="clan-outils">
          <button
            type="button"
            class="jeu-btn jeu-n9 clan-btn"
            disabled={miennes >= IDEA_OPEN_MAX}
            onClick={() => {
              setOuvert(true);
              window.setTimeout(() => document.getElementById("clan-idee")?.focus(), 0);
            }}
            data-testid="clan-idee-ouvrir"
          >
            <Px t="Proposer une idée" couleur="encre" />
          </button>
          {miennes >= IDEA_OPEN_MAX && <span class="clan-note">Tu as déjà {IDEA_OPEN_MAX} idées à l'étude : attends qu'une soit tranchée.</span>}
        </div>
      )}
      <Retour clan={clan} cles={["idee-"]} />
      {aLEtude.length > 0 && (
        <ul class="clan-idees" data-testid="clan-idees-a-l-etude">
          {aLEtude.map((i) => (
            <Idee key={i.id} i={i} clan={clan} equipe={equipe} gaulois={gaulois} enTete={i.id === enTete} />
          ))}
        </ul>
      )}
      {tranchees.length > 0 && (
        <details class="fold clan-pli">
          <summary>Les {tranchees.length} idées tranchées</summary>
          <ul class="clan-idees">
            {tranchees.map((i) => (
              <Idee key={i.id} i={i} clan={clan} equipe={false} gaulois={gaulois} enTete={false} />
            ))}
          </ul>
        </details>
      )}
    </Panneau>
  );
}

/** Une idée : le Gaulois et le nom de son auteur, son texte, la réponse de l'équipe, le compteur de soutiens et son bouton. */
function Idee({ i, clan, equipe, gaulois, enTete }: { i: QgIdea; clan: LeClan; equipe: boolean; gaulois: GauloisDuClan; enTete: boolean }) {
  const cle = `idee-${i.id}`;
  const occupe = clan.occupe === cle;
  const soutenir = (): void =>
    void clan.agir(cle, () => call("support_idea", { p_idea: i.id, p_on: !i.supported }), i.supported ? "Soutien retiré." : "Soutien noté.", "qg", {
      qg: (q) => ({ ...q, ideas: q.ideas.map((x) => (x.id === i.id ? { ...x, supported: !x.supported, supports: Math.max(0, x.supports + (x.supported ? -1 : 1)) } : x)) }),
    });
  return (
    <li class={`clan-idee-carte ${i.mine ? "clan-idee-mienne" : ""} ${enTete ? "clan-idee-en-tete" : ""}`} data-testid="clan-idee">
      <div class="clan-idee-auteur">
        <Buste tenue={tenueDe(gaulois, i.author)} echelle={2} classe="clan-buste-tete" />
        <span class="clan-idee-qui">
          <Nom nom={i.mine ? "Toi" : i.author} couleur="gris" auPlus={80} />
          <span class="clan-note tnum">{fmtDate(i.created_at)}</span>
        </span>
        {enTete ? <Etiquette t="En tête" ton="rouge" /> : <Etiquette t={IDEA_STATUS_LABELS[i.status]} ton={TONS_DES_IDEES[i.status]} />}
      </div>
      <p class="clan-idee-texte">{i.body}</p>
      {i.staff_note && (
        <p class="clan-idee-reponse">
          <strong>L'équipe gauloise :</strong> {i.staff_note}
        </p>
      )}
      <div class="clan-idee-pied">
        <span class="clan-soutiens" aria-label={`${i.supports} ${i.supports > 1 ? "soutiens" : "soutien"}`}>
          <Px t={fmtInt(i.supports)} couleur="gris" classe="clan-soutiens-n" muet />
          <span class="clan-note" aria-hidden="true">
            {i.supports > 1 ? "soutiens" : "soutien"}
          </span>
        </span>
        {i.status === "open" && !i.mine && <Bouton mot={i.supported ? "Soutenue" : "Soutenir"} dit={i.supported ? "Retirer mon soutien" : "Soutenir cette idée"} or={!i.supported} pressed={i.supported} onClick={soutenir} testid="clan-idee-soutenir" />}
        {i.status === "open" && i.mine && <Bouton mot="Retirer" dit="Retirer mon idée" disabled={occupe} onClick={() => void clan.agir(cle, () => call("delete_idea", { p_idea: i.id }), "Idée retirée.")} testid="clan-idee-retirer" />}
      </div>
      {equipe && i.status === "open" && (
        <div class="clan-outils clan-idee-equipe">
          {(["kept", "done", "declined"] as const).map((statut) => (
            <Bouton key={statut} mot={statut === "kept" ? "Retenir" : statut === "done" ? "Faite" : "Écarter"} dit={`${statut === "kept" ? "Retenir" : statut === "done" ? "Marquer faite" : "Écarter"} cette idée`} disabled={occupe} onClick={() => void clan.agir(cle, () => call("decide_idea", { p_idea: i.id, p_status: statut, p_note: null }), `Décision enregistrée : ${IDEA_STATUS_LABELS[statut].toLowerCase()}.`)} testid={`clan-idee-${statut}`} />
          ))}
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
    <Panneau id="clan-votes-passes" titre="Votes passés" bleu classe="clan-large" testid="clan-votes-fermes">
      <ul class="clan-passes">{fermes.slice(0, PASSES_MONTRES).map(ligne)}</ul>
      {fermes.length > PASSES_MONTRES && (
        <details class="fold clan-pli">
          <summary>Les {fermes.length - PASSES_MONTRES} votes d'avant</summary>
          <ul class="clan-passes">{fermes.slice(PASSES_MONTRES).map(ligne)}</ul>
        </details>
      )}
    </Panneau>
  );
}
