import type { Ref } from "preact";
import { useEffect, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { counted } from "../../../lib/compte/qg";
import { planBand, planSpoken } from "../../../lib/compte/qg-ce-soir";
import { agendaWhen } from "../../../lib/compte/qg-evenements";
import { endingSoon, pingNotice, remainingLabel, remainingMinutes, saveCallArgs, savedNotice, sortCalls, waitingLabel } from "../../../lib/compte/qg-salons";
import { PING_RULE, callKey, lobbyIdOf, lobbyUrl, pingRefusal, vocalUrl, type LobbyCall } from "../../../lib/compte/salons";
import type { Tenue } from "../../../lib/gaulois";
import { fmtDayAndTime } from "../../../lib/format";
import { basculerMaVenue, deplacerMonHeure, monVisage, nomsEnPhrase } from "../../../lib/village/clan";
import { messageOf } from "../../compte/common";
import { refreshAfterWrite, setSound, start, subscribe, unlockAudio, type AppelsState } from "../../compte/appels";
import { Etiquette, Icone, Px } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";
import { Buste, Foule, Nom, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Bouton, Panneau, Retour, SansDonnees } from "./kit";

/** La durée d'un appel au serveur (`save_lobby_call`) : 15 minutes. La barre d'un appel se vide en 15 minutes. */
const DUREE_D_UN_APPEL = 15;

/**
 * « Ensemble » (28 novembre 2026), la première partie du clan, venue du QG : jouer avec les autres Gaulois, l'appel d'abord
 * (« met en avant le call »). Ceux qui attendent dans un salon, chacun par son Gaulois, avec « Rejoindre » ; puis l'appel du
 * membre, son Gaulois et le cor ; puis « Ce soir je joue » en piles de têtes ; le prochain événement. Les mêmes fonctions du
 * serveur que le QG (`save_lobby_call`, `set_play_plan`, `set_attendance`) et le même relevé des appels que le pop-up
 * (`appels.ts`). Le site ne lit rien chez OpenFront : un appel, c'est un membre qui colle le lien de son salon, ou qui dit
 * dans quel salon vocal du Discord il attend (29 novembre 2026, idée d'un membre : « choisis le voc dans lequel tu attends »).
 */
export default function JouerEnsemble({ clan, gaulois, maTenue, champ }: { clan: LeClan; gaulois: GauloisDuClan; maTenue: Tenue | null; champ?: Ref<HTMLInputElement> }) {
  const [appels, setAppels] = useState<AppelsState | null>(null);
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
  const maintenant = Date.now() + (appels?.offset ?? 0);
  const liste = sortCalls(appels?.data?.calls ?? []);
  const autres = liste.filter((a) => !a.mine);
  const mien = liste.find((a) => a.mine) ?? null;
  return (
    <div class="clan-jeu" data-testid="clan-ensemble">
      {autres.length > 0 && (
        <Panneau id="clan-attendent" titre={autres.length > 1 ? "Ils t'attendent" : "Un Gaulois t'attend"} classe="clan-large" testid="clan-appels">
          <ul class="clan-cartes-appel" data-testid="clan-appels-liste">
            {autres.map((a) => (
              <CarteDAppel key={callKey(a)} appel={a} tenue={tenueDe(gaulois, a.name)} maintenant={maintenant} />
            ))}
          </ul>
        </Panneau>
      )}
      <Appeler appels={appels} mien={mien} maTenue={maTenue} maintenant={maintenant} voix={clan.outils?.voice ?? null} champ={champ} />
      <CeSoir clan={clan} gaulois={gaulois} />
      <Evenement clan={clan} gaulois={gaulois} />
    </div>
  );
}

/**
 * Un Gaulois qui attend : son Gaulois en grand, son nom, depuis quand, son vocal, le temps qui reste en barre, et
 * « Rejoindre » vers son vocal ou son salon ; s'il a donné les deux, « Le vocal » et « La partie ».
 */
function CarteDAppel({ appel, tenue, maintenant }: { appel: LobbyCall; tenue: Tenue | null; maintenant: number }) {
  const reste = remainingMinutes(appel.expiresAt, maintenant);
  return (
    <li class="clan-carte-appel jeu-bulle jeu-n9" data-testid="clan-appel">
      <Buste tenue={tenue} echelle={3} />
      <div class="clan-carte-appel-corps">
        <Nom nom={appel.name} couleur="marine" auPlus={120} classe="clan-carte-appel-nom" />
        <p class="clan-note tnum">{waitingLabel(appel.createdAt, maintenant)}</p>
        {appel.vocal && (
          <p class="clan-carte-appel-vocal">
            <span class="clan-note">En vocal</span> <Nom nom={appel.vocal.nom} couleur="marine" auPlus={100} />
          </p>
        )}
        {reste !== null && <Barre part={reste / DUREE_D_UN_APPEL} texte={`${reste} min`} teinte={endingSoon(appel.expiresAt, maintenant) ? "violet" : "vert"} />}
        <div class="clan-outils">
          {appel.vocal && (
            <a class="jeu-btn jeu-n9 clan-btn clan-btn-grand" href={vocalUrl(appel.vocal)} target="_blank" rel="noopener" data-testid="clan-appel-rejoindre-vocal">
              <Px t={appel.game !== null ? "Le vocal" : "Rejoindre"} couleur="encre" muet />
              <span class="sr-only">
                Rejoindre {appel.name} dans le vocal {appel.vocal.nom} (Discord, nouvel onglet)
              </span>
            </a>
          )}
          {appel.game !== null && (
            <a class={`jeu-btn ${appel.vocal ? "jeu-btn-clair" : ""} jeu-n9 clan-btn clan-btn-grand`} href={lobbyUrl(appel.game)} target="_blank" rel="noopener" data-testid="clan-appel-rejoindre">
              <Px t={appel.vocal ? "La partie" : "Rejoindre"} couleur={appel.vocal ? "gris" : "encre"} muet />
              <span class="sr-only">Rejoindre la partie de {appel.name} (nouvel onglet)</span>
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

/** L'appel du membre : son Gaulois et le cor ; le lien à coller et « Appeler le clan », ou son appel en cours. */
function Appeler({ appels, mien, maTenue, maintenant, voix, champ }: { appels: AppelsState | null; mien: LobbyCall | null; maTenue: Tenue | null; maintenant: number; voix: string | null; champ?: Ref<HTMLInputElement> }) {
  const [lien, setLien] = useState("");
  const [vocal, setVocal] = useState<string | null>(null);
  const [ping, setPing] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [mauvaisLien, setMauvaisLien] = useState(false);
  const [dit, setDit] = useState<{ texte: string; probleme: boolean } | null>(null);
  const donnees = appels?.data ?? null;
  const vocaux = donnees?.vocaux ?? [];
  // Un vocal choisi qui n'est plus dans la liste du robot ne part pas.
  const vocalChoisi = vocaux.find((v) => v.id === vocal) ?? null;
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
    const sansLien = lien.trim() === "";
    const partie = sansLien ? null : lobbyIdOf(lien);
    if (!sansLien && partie === null) {
      setMauvaisLien(true);
      setDit({ texte: "Ce lien ne se lit pas : collez le lien du salon que donne OpenFront, ou son code.", probleme: true });
      return;
    }
    setMauvaisLien(false);
    if (partie === null && vocalChoisi === null) {
      setDit({ texte: vocaux.length > 0 ? "Choisissez votre vocal, ou collez le lien de votre salon." : "Collez le lien de votre salon.", probleme: true });
      return;
    }
    void faire(async () => {
      const reponse = await call<{ discord?: boolean; ping?: unknown }>("save_lobby_call", saveCallArgs(partie, ping && donnees?.pingPossible === true, vocalChoisi?.id ?? null));
      setLien("");
      setVocal(null);
      setPing(false);
      await refreshAfterWrite();
      return pingRefusal(reponse?.ping) ?? savedNotice(reponse);
    });
  };
  // Un lien qui se lit, ou un vocal choisi, allume le bouton d'or : il attend le clic, rien ne part tout seul.
  const lisible = lobbyIdOf(lien) !== null || vocalChoisi !== null;
  const reste = mien ? remainingMinutes(mien.expiresAt, maintenant) : null;
  const resteEcrit = mien ? remainingLabel(mien.expiresAt, maintenant) : null;

  return (
    <Panneau id="clan-appel" titre={mien ? "Ton appel est lancé" : "Appeler le clan"} classe="clan-large clan-heros" testid="clan-appel-heros">
      {appels?.problem && <p class="clan-retour clan-retour-probleme">{appels.problem}</p>}
      <div class="clan-heros-corps">
        <div class={`clan-heros-gaulois ${mien ? "clan-sonne" : ""}`}>
          <Buste tenue={maTenue} echelle={4} entier />
          <Icone nom="cor" classe="clan-heros-cor" />
        </div>
        {mien ? (
          <div class="clan-heros-action" data-testid="clan-appel-moi">
            <p class="clan-titre-texte">Les Gaulois sont prévenus.</p>
            {mien.vocal && (
              <p class="clan-carte-appel-vocal">
                <span class="clan-note">Tu attends en vocal</span> <Nom nom={mien.vocal.nom} couleur="texte" auPlus={100} />
              </p>
            )}
            <p class="clan-note tnum">
              Lancé {waitingLabel(mien.createdAt, maintenant)}
              {resteEcrit ? ` · ${resteEcrit}` : ""}
              {mien.discord ? (mien.ping ? " · parti sur Discord avec le ping du rôle" : " · parti sur Discord") : ""}
            </p>
            {reste !== null && <Barre part={reste / DUREE_D_UN_APPEL} texte={`${reste} min`} teinte="vert" />}
            <div class="clan-outils">
              {donnees?.pingPossible && !mien.ping && <Bouton mot="Ping du rôle" dit="Ping du rôle sur Discord pour mon appel" disabled={occupe} onClick={() => void faire(async () => pingNotice(await call<{ ping?: unknown }>("ping_lobby_call").then(async (r) => (await refreshAfterWrite(), r))))} testid="clan-appel-ping" />}
              <Bouton mot="Retirer mon appel" disabled={occupe} onClick={() => void faire(async () => (await call("end_lobby_call"), await refreshAfterWrite(), "Votre appel est retiré."))} testid="clan-appel-retirer" />
            </div>
          </div>
        ) : (
          <form
            class="clan-heros-action"
            onSubmit={(e) => {
              e.preventDefault();
              if (!attend) appeler();
            }}
            data-testid="clan-appel-form"
          >
            {vocaux.length > 0 && (
              <fieldset class="clan-vocaux" data-testid="clan-appel-vocaux">
                <legend class="clan-titre-texte">Tu es en vocal ? Choisis lequel</legend>
                <div class="clan-vocaux-liste">
                  {vocaux.map((v) => {
                    const choisi = v.id === vocal;
                    return (
                      <button key={v.id} type="button" class={`jeu-btn ${choisi ? "" : "jeu-btn-clair"} jeu-n9 clan-btn clan-vocal`} aria-pressed={choisi} onClick={() => setVocal(choisi ? null : v.id)} data-testid="clan-appel-vocal">
                        <Nom nom={v.nom} couleur={choisi ? "encre" : "gris"} auPlus={90} />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <label for="clan-lien" class="clan-titre-texte">
              {vocaux.length > 0 ? "Dans un salon ? Colle son lien" : "Tu attends dans un salon ? Colle son lien"}
            </label>
            <div class="clan-saisie">
              <input ref={champ} id="clan-lien" class="field clan-champ clan-champ-grand" inputMode="url" autoComplete="off" spellcheck={false} placeholder="https://openfront.io/game/…" value={lien} aria-invalid={mauvaisLien || undefined} onInput={(e) => setLien(e.currentTarget.value)} />
              <button type="submit" class={`jeu-btn jeu-n9 clan-btn clan-btn-grand ${lisible ? "clan-pret" : ""}`} disabled={attend} data-testid="clan-appel-envoyer">
                <Px t={occupe ? "Appel…" : "Appeler le clan"} couleur="encre" dit="Prévenir les Gaulois" />
              </button>
            </div>
            {donnees?.pingPossible && (
              <label class="clan-coche">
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
          </form>
        )}
      </div>
      <p class={`clan-retour ${dit?.probleme ? "clan-retour-probleme" : ""}`} role="status" aria-live="polite">
        {dit?.texte ?? ""}
      </p>
      <div class="clan-outils clan-heros-pied">
        {/* Texte seul, sans logo ni couleur de Discord (CLAUDE.md, Licences). */}
        {voix && (
          <a class="jeu-btn jeu-btn-clair jeu-n9 clan-btn" href={voix} target="_blank" rel="noopener" data-testid="clan-vocal">
            <Px t="Le vocal du clan" couleur="gris" muet />
            <span class="sr-only">Rejoindre le vocal du clan (Discord, nouvel onglet)</span>
          </a>
        )}
        <Bouton
          mot={sonActif ? "Son des appels" : "Son coupé"}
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

/** L'heure pile à Paris, écrite sur son créneau : « 21H ». */
const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" });
const heureEcrite = (iso: string): string => `${HEURE_PARIS.format(new Date(iso)).replace(/\D/g, "")}H`;

/**
 * « Ce soir je joue » : l'heure en cours et les onze suivantes. Sur chaque heure, les Gaulois de ceux qui l'ont annoncée,
 * debout sur son bouton (trois au plus, puis « +n ») ; un clic note son heure, un second la retire. L'écran change aussitôt,
 * le serveur confirme ensuite.
 */
function CeSoir({ clan, gaulois }: { clan: LeClan; gaulois: GauloisDuClan }) {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setMaintenant(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (clan.outils === null) {
    return (
      <Panneau id="clan-ce-soir" titre="Ce soir je joue" bleu classe="clan-large" testid="clan-ce-soir">
        <SansDonnees quoi="Le serveur" />
      </Panneau>
    );
  }
  if (clan.outils === undefined) return null;
  const heures = planBand(clan.outils.plans, maintenant).filter((h) => h.proposed);
  const plusDeMonde = heures.find((h) => h.peak) ?? null;
  return (
    <Panneau id="clan-ce-soir" titre="Ce soir je joue" bleu classe="clan-large" testid="clan-ce-soir">
      <p class="clan-phrase">
        {plusDeMonde ? (
          <>
            Le plus de monde : <strong>{plusDeMonde.current ? "maintenant" : plusDeMonde.label}</strong>, {counted(plusDeMonde.count, "Gaulois", "Gaulois")}. Touche ton heure.
          </>
        ) : (
          "Touche l'heure où tu joues."
        )}{" "}
        <span class="clan-note">Ton Gaulois y paraîtra pour les autres membres.</span>
      </p>
      <ol class="clan-soiree">
        {heures.map((h) => (
          <li key={h.at}>
            <button
              type="button"
              class={`clan-creneau ${h.mine ? "clan-creneau-mien" : ""}`}
              aria-pressed={h.mine}
              aria-label={h.faces.length > 0 ? `${planSpoken(h)} : ${nomsEnPhrase(h.faces.map((f) => f.name), h.count)}` : planSpoken(h)}
              onClick={() => {
                const avant = clan.outils?.plans.mine ?? null;
                const vers = h.mine ? null : h.at;
                const moi = monVisage(clan.outils ? (clan.outils.me.nom ?? clan.outils.me.pseudo) : null);
                void clan.agir("plan", () => call("set_play_plan", { p_at: vers }), h.mine ? "Votre heure est retirée." : "Votre heure est notée.", "outils", {
                  outils: (o) => ({ ...o, plans: { mine: vers, hours: deplacerMonHeure(o.plans.hours, avant, vers, moi) } }),
                });
              }}
              data-testid="clan-heure"
            >
              {h.peak && <Etiquette t="Le plus" ton="or" classe="clan-creneau-pic" />}
              <span class="clan-creneau-foule">
                <Foule noms={h.faces.map((f) => f.name)} n={h.count} gaulois={gaulois} echelle={2} />
              </span>
              <span class={`jeu-btn ${h.mine ? "" : "jeu-btn-clair"} jeu-n9 clan-creneau-heure`}>
                <Px t={heureEcrite(h.at)} couleur={h.mine ? "encre" : "gris"} muet />
              </span>
              {h.current && <span class="clan-heure-en-cours" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
      <Retour clan={clan} cles={["plan"]} />
    </Panneau>
  );
}

/** Le prochain événement, s'il y en a un : sa date, ceux qui viennent par leur Gaulois, et « Je viens ». */
function Evenement({ clan, gaulois }: { clan: LeClan; gaulois: GauloisDuClan }) {
  const maintenant = Date.now();
  const prochain = clan.qg?.events.find((e) => Date.parse(e.starts_at) > maintenant - 3 * 3_600_000) ?? null;
  if (!prochain) return null;
  const quand = agendaWhen(prochain.starts_at, maintenant);
  return (
    <Panneau id="clan-evenement" titre="Prochain événement" classe="clan-large" testid="clan-evenement">
      <div class="clan-evenement">
        <div class="clan-evenement-date">
          {quand && <Px t={quand.label} couleur="or" dit={quand.label} />}
          <p class="clan-note tnum">{fmtDayAndTime(prochain.starts_at)}</p>
        </div>
        <div class="clan-evenement-corps">
          <p class="clan-titre-texte">{prochain.title}</p>
          {prochain.description && <p class="clan-note">{prochain.description}</p>}
          {prochain.going > 0 && <Foule noms={prochain.faces.map((f) => f.name)} n={prochain.going} gaulois={gaulois} auPlus={8} echelle={2} entier={false} />}
          <p class="clan-phrase tnum">
            {prochain.going > 0 ? `${nomsEnPhrase(prochain.faces.map((f) => f.name), prochain.going)} ${prochain.going > 1 ? "viennent" : "vient"}.` : "Personne encore."}
            <span class="clan-note"> Ton Gaulois paraîtra parmi ceux qui viennent.</span>
          </p>
        </div>
        <div class="clan-outils">
          <Bouton
            mot={prochain.mine ? "Je viens" : "Je viens !"}
            dit={prochain.mine ? "Je viens (cliquer pour retirer ma présence)" : "Je viens"}
            or={!prochain.mine}
            pressed={prochain.mine}
            onClick={() =>
              void clan.agir(`evenement-${prochain.id}`, () => call("set_attendance", { p_event: prochain.id, p_going: !prochain.mine }), prochain.mine ? "Votre présence est retirée." : "Votre présence est notée.", "qg", {
                qg: (q) => {
                  const moi = monVisage(clan.outils ? (clan.outils.me.nom ?? clan.outils.me.pseudo) : null);
                  return { ...q, events: q.events.map((e) => (e.id === prochain.id ? basculerMaVenue(e, moi) : e)) };
                },
              })
            }
            testid="clan-evenement-je-viens"
          />
          {prochain.url && (
            <a class="jeu-btn jeu-btn-clair jeu-n9 clan-btn" href={prochain.url} target="_blank" rel="noopener">
              <Px t="Le lien" couleur="gris" muet />
              <span class="sr-only">Le lien de l'événement (nouvel onglet)</span>
            </a>
          )}
        </div>
      </div>
      <Retour clan={clan} cles={["evenement-"]} />
    </Panneau>
  );
}
