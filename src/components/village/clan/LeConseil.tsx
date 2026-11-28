import { useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { fmtVotes, pollRows } from "../../../lib/compte/polls";
import { IDEA_MAX, IDEA_MIN, IDEA_STATUS_LABELS, decidedIdeas, ideaProblem, openIdeas, supportLabel, type IdeaStatus, type QgIdea, type QgPoll } from "../../../lib/compte/qg";
import { choixEnTete, egaliteEnTete, etatSondage, partEcrite, rangerSondages, tempsRestant } from "../../../lib/compte/qg-decisions";
import { fmtDate } from "../../../lib/format";
import { Etiquette } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";
import { Buste, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Bouton, Panneau, Retour, SansDonnees } from "./kit";

/** Les votes fermés montrés d'emblée ; les autres se déplient. */
const FERMES_MONTRES = 2;
/** Le mot et le ton de l'étiquette de chaque état d'une idée. */
const TONS_DES_IDEES: Record<IdeaStatus, "rouge" | "bleu" | "or"> = { open: "bleu", kept: "or", done: "or", declined: "rouge" };

/**
 * « Conseil » (28 novembre 2026), la troisième partie du clan, venue des onglets « Décisions » et « Idées » du QG : les
 * votes ouverts par l'équipe gauloise (`vote_poll`, on peut changer son choix tant que le vote est ouvert ; personne ne voit
 * qui a voté quoi), puis la boîte à idées (`save_idea`, `support_idea`, `delete_idea` ; l'équipe tranche, `decide_idea`).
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
  return (
    <div class="clan-jeu" data-testid="clan-conseil">
      {ouverts.length > 0 && (
        <Panneau id="clan-votes" titre="Les votes" testid="clan-votes">
          <ul class="clan-sondages">
            {ouverts.map((s) => (
              <Sondage key={s.id} s={s} clan={clan} />
            ))}
          </ul>
          <Retour clan={clan} cles={["vote-"]} />
        </Panneau>
      )}
      <Idees clan={clan} idees={clan.qg.ideas} equipe={equipe} gaulois={gaulois} />
      {fermes.length > 0 && (
        <Panneau id="clan-votes-fermes" titre="Votes passés" bleu testid="clan-votes-fermes">
          <ul class="clan-sondages">
            {fermes.slice(0, FERMES_MONTRES).map((s) => (
              <Sondage key={s.id} s={s} clan={clan} />
            ))}
          </ul>
          {fermes.length > FERMES_MONTRES && (
            <details class="fold clan-pli">
              <summary>Les {fermes.length - FERMES_MONTRES} votes d'avant</summary>
              <ul class="clan-sondages">
                {fermes.slice(FERMES_MONTRES).map((s) => (
                  <Sondage key={s.id} s={s} clan={clan} />
                ))}
              </ul>
            </details>
          )}
        </Panneau>
      )}
    </div>
  );
}

/** Un vote : la question, puis un choix par ligne, avec ses voix et sa part ; ouvert, la ligne est le bouton du vote. */
function Sondage({ s, clan }: { s: QgPoll; clan: LeClan }) {
  const { rows, total } = pollRows(s);
  const etat = etatSondage(s);
  const reste = s.is_open ? tempsRestant(s.closes_at, Date.now()) : null;
  const tete = s.is_open ? null : choixEnTete(s.counts);
  return (
    <li class="clan-sondage" data-testid="clan-sondage">
      <p class="clan-sondage-tete">
        <Etiquette t={etat === "a-voter" ? "À voter" : etat === "vote" ? "Voté" : "Fermé"} ton={etat === "a-voter" ? "rouge" : etat === "vote" ? "or" : "bleu"} dit={etat === "a-voter" ? "À voter" : etat === "vote" ? "Vous avez voté" : "Fermé"} />
        <span class="clan-note tnum">
          {reste ? `Ferme dans ${reste.texte}` : s.ended_at ? `Fermé le ${fmtDate(s.ended_at)}` : ""}
          {` · ${fmtVotes(total)}`}
          {!s.is_open && egaliteEnTete(s.counts) ? " · égalité" : ""}
        </span>
      </p>
      <p class="clan-titre-texte">{s.question}</p>
      <ul class="clan-options">
        {rows.map((r, i) => {
          const mien = s.mine === i;
          const part = partEcrite(r, total);
          const contenu = (
            <>
              <span class="clan-option-nom">
                {s.is_open && <span class="sr-only">Voter </span>}
                {r.label}
                {mien && <span class="clan-option-mien"> · votre choix</span>}
                {tete === i && <span class="clan-option-mien"> · en tête</span>}
              </span>
              <Barre part={(r.share ?? 0) / 100} texte={part ?? "0 %"} teinte={mien ? "or" : "bleu"} />
              <span class="sr-only">
                {fmtVotes(r.count)}
                {part ? `, ${part}` : ""}
              </span>
            </>
          );
          return (
            <li key={i}>
              {s.is_open ? (
                <button type="button" class={`clan-option jeu-bulle jeu-n9 ${mien ? "clan-option-or" : ""}`} aria-pressed={mien} onClick={() =>
                    !mien &&
                    void clan.agir(`vote-${s.id}`, () => call("vote_poll", { p_poll: s.id, p_choice: i }), "Vote enregistré.", "qg", {
                      qg: (q) => ({ ...q, polls: q.polls.map((x) => (x.id === s.id ? { ...x, mine: i, counts: x.counts.map((c, j) => c + (j === i ? 1 : 0) - (j === x.mine ? 1 : 0)) } : x)) }),
                    })
                  } data-testid="clan-option">
                  {contenu}
                </button>
              ) : (
                <div class={`clan-option jeu-bulle jeu-n9 ${tete === i ? "clan-option-or" : ""}`}>{contenu}</div>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

/** La boîte à idées : proposer (trois à l'étude au plus), soutenir celles des autres, retirer la sienne ; l'équipe tranche. */
function Idees({ clan, idees, equipe, gaulois }: { clan: LeClan; idees: readonly QgIdea[]; equipe: boolean; gaulois: GauloisDuClan }) {
  const [texte, setTexte] = useState("");
  const [probleme, setProbleme] = useState<string | null>(null);
  const aLEtude = openIdeas(idees);
  const tranchees = decidedIdeas(idees);
  const miennes = aLEtude.filter((i) => i.mine).length;
  const proposer = (): void => {
    const refus = ideaProblem(texte, miennes);
    setProbleme(refus);
    if (refus) return;
    void clan.agir("idee-nouvelle", () => call("save_idea", { p_body: texte.trim() }), "Idée proposée.").then((ok) => ok && setTexte(""));
  };
  return (
    <Panneau id="clan-idees" titre="Boîte à idées" testid="clan-idees">
      <form
        class="clan-idee-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (clan.occupe !== "idee-nouvelle") proposer();
        }}
        data-testid="clan-idee-form"
      >
        <label for="clan-idee" class="clan-libelle">
          Une idée pour le clan ou le site ?
        </label>
        <textarea id="clan-idee" class="field clan-champ clan-zone" rows={3} maxLength={IDEA_MAX} value={texte} onInput={(e) => setTexte(e.currentTarget.value)} data-testid="clan-idee-texte" />
        <p class="clan-note tnum">
          De {IDEA_MIN} à {IDEA_MAX} caractères, sous votre nom. Le site montre combien la soutiennent, jamais qui.
        </p>
        {probleme && <p class="clan-retour clan-retour-probleme">{probleme}</p>}
        <Bouton mot="Proposer" dit="Proposer mon idée" or type="submit" disabled={clan.occupe === "idee-nouvelle"} testid="clan-idee-proposer" />
      </form>
      <Retour clan={clan} cles={["idee-"]} />
      {aLEtude.length > 0 && (
        <ul class="clan-idees" data-testid="clan-idees-a-l-etude">
          {aLEtude.map((i) => (
            <Idee key={i.id} i={i} clan={clan} equipe={equipe} gaulois={gaulois} />
          ))}
        </ul>
      )}
      {tranchees.length > 0 && (
        <details class="fold clan-pli">
          <summary>Les {tranchees.length} idées tranchées</summary>
          <ul class="clan-idees">
            {tranchees.map((i) => (
              <Idee key={i.id} i={i} clan={clan} equipe={false} gaulois={gaulois} />
            ))}
          </ul>
        </details>
      )}
    </Panneau>
  );
}

function Idee({ i, clan, equipe, gaulois }: { i: QgIdea; clan: LeClan; equipe: boolean; gaulois: GauloisDuClan }) {
  const cle = `idee-${i.id}`;
  const occupe = clan.occupe === cle;
  return (
    <li class={`clan-idee jeu-bulle jeu-n9 ${i.mine ? "clan-idee-mienne" : ""}`} data-testid="clan-idee">
      <Buste tenue={tenueDe(gaulois, i.author)} echelle={2} classe="clan-idee-auteur" />
      <p class="clan-sondage-tete">
        <Etiquette t={IDEA_STATUS_LABELS[i.status]} ton={TONS_DES_IDEES[i.status]} dit={IDEA_STATUS_LABELS[i.status]} />
        <span class="clan-note">
          {i.mine ? "Votre idée" : i.author} · {fmtDate(i.created_at)} · {supportLabel(i.supports)}
        </span>
      </p>
      <p class="clan-idee-texte">{i.body}</p>
      {i.staff_note && <p class="clan-note">L'équipe gauloise : {i.staff_note}</p>}
      {i.status === "open" && (
        <div class="clan-outils">
          {!i.mine && <Bouton mot={i.supported ? "Soutenue" : "Soutenir"} dit={i.supported ? "Retirer mon soutien" : "Soutenir cette idée"} or={!i.supported} pressed={i.supported} onClick={() =>
                void clan.agir(cle, () => call("support_idea", { p_idea: i.id, p_on: !i.supported }), i.supported ? "Soutien retiré." : "Soutien noté.", "qg", {
                  qg: (q) => ({ ...q, ideas: q.ideas.map((x) => (x.id === i.id ? { ...x, supported: !x.supported, supports: Math.max(0, x.supports + (x.supported ? -1 : 1)) } : x)) }),
                })
              } testid="clan-idee-soutenir" />}
          {i.mine && <Bouton mot="Retirer" dit="Retirer mon idée" disabled={occupe} onClick={() => void clan.agir(cle, () => call("delete_idea", { p_idea: i.id }), "Idée retirée.")} testid="clan-idee-retirer" />}
          {equipe &&
            (["kept", "done", "declined"] as const).map((statut) => (
              <Bouton key={statut} mot={statut === "kept" ? "Retenir" : statut === "done" ? "Faite" : "Écarter"} dit={`${statut === "kept" ? "Retenir" : statut === "done" ? "Marquer faite" : "Écarter"} cette idée`} disabled={occupe} onClick={() => void clan.agir(cle, () => call("decide_idea", { p_idea: i.id, p_status: statut, p_note: null }), `Décision enregistrée : ${IDEA_STATUS_LABELS[statut].toLowerCase()}.`)} testid={`clan-idee-${statut}`} />
            ))}
        </div>
      )}
    </li>
  );
}
