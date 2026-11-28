import { useEffect, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { planBand, planSpoken } from "../../../lib/compte/qg-ce-soir";
import { agendaWhen } from "../../../lib/compte/qg-evenements";
import { endingSoon, pingNotice, remainingLabel, saveCallArgs, savedNotice, sortCalls, waitingLabel } from "../../../lib/compte/qg-salons";
import { PING_RULE, callKey, lobbyIdOf, lobbyUrl, pingRefusal, type LobbyCall } from "../../../lib/compte/salons";
import { counted } from "../../../lib/compte/qg";
import { fmtDayAndTime } from "../../../lib/format";
import { messageOf } from "../../compte/common";
import { refreshAfterWrite, setSound, start, subscribe, unlockAudio, type AppelsState } from "../../compte/appels";
import { Etiquette, Px } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";
import { Bouton, Panneau, Retour, SansDonnees } from "./kit";

/**
 * « Ensemble » (28 novembre 2026), la première partie du clan, venue du QG : jouer avec les autres Gaulois. Les appels des
 * salons (l'onglet « Salons » du QG : les mêmes fonctions du serveur, le même relevé toutes les 20 secondes, que le pop-up
 * des appels partage, `appels.ts`), « Ce soir je joue » (`set_play_plan`), le lien du vocal et le prochain événement
 * (`set_attendance`). Le site ne lit rien chez OpenFront : un appel, c'est un membre qui colle le lien de son salon.
 */
export default function JouerEnsemble({ clan }: { clan: LeClan }) {
  return (
    <div class="clan-jeu" data-testid="clan-ensemble">
      <Appels voix={clan.outils?.voice ?? null} />
      <CeSoir clan={clan} />
      <Evenement clan={clan} />
    </div>
  );
}

/** Les appels : ceux qui attendent dans un salon, le sien, et le formulaire pour en lancer un. */
function Appels({ voix }: { voix: string | null }) {
  const [appels, setAppels] = useState<AppelsState | null>(null);
  const [lien, setLien] = useState("");
  const [ping, setPing] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [mauvaisLien, setMauvaisLien] = useState(false);
  const [dit, setDit] = useState<{ texte: string; probleme: boolean } | null>(null);
  const [, setTic] = useState(0);
  useEffect(() => {
    const fin = subscribe(setAppels);
    start();
    const minutes = window.setInterval(() => setTic((n) => n + 1), 30_000);
    return () => {
      fin();
      window.clearInterval(minutes);
    };
  }, []);

  const donnees = appels?.data ?? null;
  const maintenant = Date.now() + (appels?.offset ?? 0);
  const liste = sortCalls(donnees?.calls ?? []);
  const sonActif = appels?.soundOn ?? true;
  const attend = occupe || donnees === null;

  const faire = async (action: () => Promise<string>): Promise<void> => {
    setOccupe(true);
    setDit(null);
    try {
      setDit({ texte: await action(), probleme: false });
    } catch (e) {
      setDit({ texte: messageOf(e), probleme: true });
    } finally {
      setOccupe(false);
    }
  };

  const appeler = (): void => {
    const partie = lobbyIdOf(lien);
    if (partie === null) {
      setMauvaisLien(true);
      setDit({ texte: "Ce lien ne se lit pas : collez le lien du salon que donne OpenFront, ou son code.", probleme: true });
      return;
    }
    setMauvaisLien(false);
    void faire(async () => {
      const reponse = await call<{ discord?: boolean; ping?: unknown }>("save_lobby_call", saveCallArgs(partie, ping && donnees?.pingPossible === true));
      setLien("");
      setPing(false);
      await refreshAfterWrite();
      return pingRefusal(reponse?.ping) ?? savedNotice(reponse);
    });
  };

  return (
    <Panneau id="clan-appels" titre="Un Gaulois attend" testid="clan-appels">
      {appels?.problem && <p class="clan-retour clan-retour-probleme">{appels.problem}</p>}
      {liste.length > 0 && (
        <ul class="clan-appels" data-testid="clan-appels-liste">
          {liste.map((a) => (
            <Appel key={callKey(a)} appel={a} maintenant={maintenant}>
              {a.mine ? (
                <>
                  {donnees?.pingPossible && !a.ping && <Bouton mot="Ping" dit="Ping du rôle sur Discord pour mon appel" disabled={occupe} onClick={() => void faire(async () => pingNotice(await call<{ ping?: unknown }>("ping_lobby_call").then(async (r) => (await refreshAfterWrite(), r))))} testid="clan-appel-ping" />}
                  <Bouton mot="Retirer" dit="Retirer mon appel" disabled={occupe} onClick={() => void faire(async () => (await call("end_lobby_call"), await refreshAfterWrite(), "Votre appel est retiré."))} testid="clan-appel-retirer" />
                </>
              ) : (
                <a class="jeu-btn jeu-n9 clan-btn" href={lobbyUrl(a.game)} target="_blank" rel="noopener" data-testid="clan-appel-rejoindre">
                  <Px t="Rejoindre" couleur="encre" muet />
                  <span class="sr-only">Rejoindre la partie de {a.name} (nouvel onglet)</span>
                </a>
              )}
            </Appel>
          ))}
        </ul>
      )}
      <form
        class="clan-appel-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!attend) appeler();
        }}
        data-testid="clan-appel-form"
      >
        <label for="clan-lien" class="clan-libelle">
          Vous attendez dans un salon ? Collez son lien
        </label>
        <div class="clan-saisie">
          <input id="clan-lien" class="field clan-champ" inputMode="url" autoComplete="off" spellcheck={false} placeholder="https://openfront.io/game/…" value={lien} aria-invalid={mauvaisLien || undefined} onInput={(e) => setLien(e.currentTarget.value)} />
          <Bouton mot="Appeler" dit="Prévenir les Gaulois" or type="submit" disabled={attend} testid="clan-appel-envoyer" />
        </div>
        {donnees?.pingPossible && (
          <label class="clan-case">
            <input type="checkbox" checked={ping} onChange={(e) => setPing(e.currentTarget.checked)} aria-describedby="clan-ping-regle" data-testid="clan-appel-avec-ping" />
            Ping du rôle sur Discord
            <span id="clan-ping-regle" class="sr-only">
              {PING_RULE}
            </span>
          </label>
        )}
        {/* Le site ne peut pas vérifier le mode du salon : cette phrase est le seul garde-fou contre le chacun pour soi public. */}
        <p class="clan-note">
          Salons en équipes ou privés seulement. Les membres verront votre pseudo
          {donnees?.discord ? " ; l'appel part aussi sur le Discord du clan, où le message reste sauf si vous retirez l'appel." : "."}
        </p>
        <p class={`clan-retour ${dit?.probleme ? "clan-retour-probleme" : ""}`} role="status" aria-live="polite">
          {dit?.texte ?? ""}
        </p>
      </form>
      <div class="clan-outils">
        {/* Texte seul, sans logo ni couleur de Discord (CLAUDE.md, Licences). */}
        {voix && (
          <a class="jeu-btn jeu-btn-bleu jeu-n9 clan-btn" href={voix} target="_blank" rel="noopener" data-testid="clan-vocal">
            <Px t="Le vocal" couleur="creme" relief="cerne" muet />
            <span class="sr-only">Rejoindre le vocal du clan (Discord, nouvel onglet)</span>
          </a>
        )}
        <Bouton
          mot={sonActif ? "Son actif" : "Son coupé"}
          dit="Son des appels"
          pressed={sonActif}
          onClick={() => {
            setSound(!sonActif);
            if (!sonActif) void unlockAudio();
          }}
          testid="clan-son"
        />
      </div>
    </Panneau>
  );
}

function Appel({ appel, maintenant, children }: { appel: LobbyCall; maintenant: number; children: preact.ComponentChildren }) {
  const depuis = waitingLabel(appel.createdAt, maintenant);
  const reste = remainingLabel(appel.expiresAt, maintenant);
  return (
    <li class={`clan-appel jeu-bulle jeu-n9 ${appel.mine ? "clan-appel-moi" : ""}`} data-testid={appel.mine ? "clan-appel-moi" : "clan-appel"}>
      <span class="clan-appel-nom">{appel.mine ? "Votre appel" : appel.name}</span>
      <span class="clan-appel-quand tnum">
        {depuis}
        {reste && <span class={endingSoon(appel.expiresAt, maintenant) ? "clan-bientot" : ""}> · {reste}</span>}
      </span>
      <span class="clan-appel-actions">{children}</span>
    </li>
  );
}

/** « Ce soir je joue » : l'heure en cours et les onze suivantes ; un clic note son heure, un second la retire. */
function CeSoir({ clan }: { clan: LeClan }) {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (clan.outils === null) {
    return (
      <Panneau id="clan-ce-soir" titre="Ce soir je joue" bleu testid="clan-ce-soir">
        <SansDonnees quoi="Le serveur" />
      </Panneau>
    );
  }
  if (clan.outils === undefined) return null;
  const heures = planBand(clan.outils.plans, maintenant).filter((h) => h.proposed);
  const plusDeMonde = heures.find((h) => h.peak) ?? null;
  return (
    <Panneau id="clan-ce-soir" titre="Ce soir je joue" bleu testid="clan-ce-soir">
      {plusDeMonde && (
        <p class="clan-phrase" data-testid="clan-ce-soir-pic">
          Le plus de monde : <strong>{plusDeMonde.current ? "maintenant" : plusDeMonde.label}</strong>, {counted(plusDeMonde.count, "Gaulois", "Gaulois")}.
        </p>
      )}
      <ol class="clan-heures">
        {heures.map((h) => (
          <li key={h.at}>
            <button
              type="button"
              class={`clan-heure jeu-btn ${h.mine ? "" : "jeu-btn-bleu"} jeu-n9`}
              aria-pressed={h.mine}
              disabled={clan.occupe === "plan"}
              aria-label={planSpoken(h)}
              onClick={() => void clan.agir("plan", () => call("set_play_plan", { p_at: h.mine ? null : h.at }), h.mine ? "Votre heure est retirée." : "Votre heure est notée.", "outils")}
              data-testid="clan-heure"
            >
              <Px t={heureEcrite(h.at)} couleur={h.mine ? "encre" : "creme"} relief={h.mine ? "plat" : "cerne"} muet />
              {h.current && <span class="clan-heure-en-cours" aria-hidden="true" />}
              {h.count > 0 && <Etiquette t={String(h.count)} ton={h.peak ? "rouge" : "or"} classe="clan-heure-nombre" />}
            </button>
          </li>
        ))}
      </ol>
      <Retour clan={clan} cles={["plan"]} />
    </Panneau>
  );
}

/** L'heure pile à Paris, écrite sur son bouton : « 21H ». L'heure en cours y est marquée d'un trait. */
const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" });
const heureEcrite = (iso: string): string => `${HEURE_PARIS.format(new Date(iso)).replace(/\D/g, "")}H`;

/** Le prochain événement, s'il y en a un : sa date, qui vient (en nombre) et « Je viens ». */
function Evenement({ clan }: { clan: LeClan }) {
  const maintenant = Date.now();
  const prochain = clan.qg?.events.find((e) => Date.parse(e.starts_at) > maintenant - 3 * 3_600_000) ?? null;
  if (!prochain) return null;
  const quand = agendaWhen(prochain.starts_at, maintenant);
  return (
    <Panneau id="clan-evenement" titre="Prochain événement" testid="clan-evenement">
      <p class="clan-titre-texte">{prochain.title}</p>
      <p class="clan-phrase tnum">
        {quand && <strong>{quand.label}</strong>}
        {quand && " · "}
        {fmtDayAndTime(prochain.starts_at)}
      </p>
      {prochain.description && <p class="clan-note">{prochain.description}</p>}
      <p class="clan-phrase tnum">{prochain.going > 0 ? `${counted(prochain.going, "Gaulois vient", "Gaulois viennent")}.` : "Soyez le premier à venir."}</p>
      <div class="clan-outils">
        <Bouton
          mot={prochain.mine ? "Je viens" : "Je viens ?"}
          dit={prochain.mine ? "Je viens (cliquer pour retirer ma présence)" : "Je viens"}
          or={!prochain.mine}
          pressed={prochain.mine}
          disabled={clan.occupe === `evenement-${prochain.id}`}
          onClick={() => void clan.agir(`evenement-${prochain.id}`, () => call("set_attendance", { p_event: prochain.id, p_going: !prochain.mine }), prochain.mine ? "Votre présence est retirée." : "Votre présence est notée.")}
          testid="clan-evenement-je-viens"
        />
        {prochain.url && (
          <a class="jeu-btn jeu-btn-bleu jeu-n9 clan-btn" href={prochain.url} target="_blank" rel="noopener">
            <Px t="Le lien" couleur="creme" relief="cerne" muet />
            <span class="sr-only">Le lien de l'événement (nouvel onglet)</span>
          </a>
        )}
      </div>
      <Retour clan={clan} cles={["evenement-"]} />
    </Panneau>
  );
}
