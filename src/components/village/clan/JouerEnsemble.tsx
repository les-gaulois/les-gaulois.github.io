import { useEffect, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { agendaWhen } from "../../../lib/compte/qg-evenements";
import { endingSoon, pingNotice, remainingLabel, remainingMinutes, saveCallArgs, savedNotice, sortCalls, waitingLabel } from "../../../lib/compte/qg-salons";
import { PING_RULE, callKey, joinUrl, pingRefusal, type LobbyCall } from "../../../lib/compte/salons";
import type { Tenue } from "../../../lib/gaulois";
import { fmtDayAndTime } from "../../../lib/format";
import { basculerMaVenue, monVisage, nomsEnPhrase } from "../../../lib/village/clan";
import { messageOf } from "../../compte/common";
import { refreshAfterWrite, setSound, start, subscribe, unlockAudio, type AppelsState } from "../../compte/appels";
import { Px } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";
import { SalonsDuServeur, useVocaux } from "./SalonsDuServeur";
import { SceneDeLAppel } from "./ScenesDuClan";
import type { Vocaux } from "../../../lib/vocaux";
import { Buste, Foule, Nom, tenueDe, type GauloisDuClan } from "./gaulois";
import { Barre, Bouton, Panneau, Retour } from "./kit";

/** La durée d'un appel au serveur (`save_lobby_call`) : 15 minutes. La barre d'un appel se vide en 15 minutes. */
const DUREE_D_UN_APPEL = 15;

/**
 * « Ensemble » (28 novembre 2026), la première partie du clan, venue du QG : jouer avec les autres Gaulois, l'appel d'abord
 * (« met en avant le call »). Ceux qui attendent dans un salon, chacun par son Gaulois, avec « Rejoindre » ; puis l'appel du
 * membre et les vocaux du clan ; le prochain événement. « Ce soir je joue » est retiré de l'écran le 29 décembre 2026. Les mêmes fonctions du
 * serveur que le QG (`save_lobby_call`, `set_attendance`) et le même relevé des appels que le pop-up
 * (`appels.ts`). Le site ne lit rien chez OpenFront ni sur Discord : un appel, c'est un membre qui dit dans quel vocal du
 * clan il attend (29 novembre 2026, idée d'un membre : « choisis le voc dans lequel tu attends » ; le pilote : « je veux
 * plus qu'on puisse coller le lien openfront »). La liste des vocaux vient du serveur (`internal.appel_vocaux`).
 */
export default function JouerEnsemble({ clan, gaulois, maTenue }: { clan: LeClan; gaulois: GauloisDuClan; maTenue: Tenue | null }) {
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
  const vocaux = useVocaux();
  // Sans relevé récent, on ne sait pas : `null`, jamais « personne ».
  const enVocal = vocaux ? vocaux.salons.filter((v) => !v.afk).flatMap((v) => v.membres) : null;
  const salonsMontres = new Set([...(vocaux?.salons ?? []), ...(vocaux ? [] : (appels?.data?.vocaux ?? []))].map((v) => v.id));
  const horsSalon = autres.filter((a) => !a.vocal || !salonsMontres.has(a.vocal.id));
  return (
    <div class="clan-jeu" data-testid="clan-ensemble">
      <SceneDeLAppel
        gaulois={gaulois}
        moi={maTenue}
        sonne={mien !== null}
        enVocal={enVocal}
        panneau={<Appeler appels={appels} mien={mien} maintenant={maintenant} vocaux={vocaux} autres={autres} voix={clan.outils?.voice ?? null} />}
      />
      {horsSalon.length > 0 && (
        <Panneau id="clan-attendent" titre="Ils t'attendent" classe="clan-large" testid="clan-appels">
          <ul class="clan-cartes-appel">
            {horsSalon.map((a) => (
              <CarteDAppel key={callKey(a)} appel={a} tenue={tenueDe(gaulois, a.name)} maintenant={maintenant} />
            ))}
          </ul>
        </Panneau>
      )}
      <Evenement clan={clan} gaulois={gaulois} />
    </div>
  );
}

/**
 * Un Gaulois qui attend : son Gaulois en grand, son nom, depuis quand, son vocal, le temps qui reste en barre, et
 * « Rejoindre », qui ouvre son vocal dans Discord (ou son salon, pour un appel lancé avant le 29 novembre 2026).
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
        <a class="jeu-btn jeu-n9 clan-btn clan-btn-grand" href={joinUrl(appel)} target="_blank" rel="noopener" data-testid="clan-appel-rejoindre">
          <Px t="Rejoindre" couleur="encre" muet />
          <span class="sr-only">{appel.vocal ? `Rejoindre ${appel.name} dans le vocal ${appel.vocal.nom} (Discord, nouvel onglet)` : `Rejoindre la partie de ${appel.name} (nouvel onglet)`}</span>
        </a>
      </div>
    </li>
  );
}

/** L'appel du membre : son Gaulois et le cor ; le choix de son vocal et « Appeler le clan », ou son appel en cours. */
function Appeler({ appels, mien, maintenant, vocaux: releve, autres, voix }: { appels: AppelsState | null; mien: LobbyCall | null; maintenant: number; vocaux: Vocaux | null; autres: readonly LobbyCall[]; voix: string | null }) {
  const [vocal, setVocal] = useState<string | null>(null);
  const [ping, setPing] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [dit, setDit] = useState<{ texte: string; probleme: boolean } | null>(null);
  const donnees = appels?.data ?? null;
  const vocaux = donnees?.vocaux ?? [];
  // Un vocal choisi qui n'est plus dans la liste du serveur ne part pas.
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
    if (vocalChoisi === null) {
      setDit({ texte: "Touche d'abord ton vocal dans la liste.", probleme: true });
      return;
    }
    void faire(async () => {
      const reponse = await call<{ discord?: boolean; ping?: unknown }>("save_lobby_call", saveCallArgs(vocalChoisi.id, ping && donnees?.pingPossible === true));
      setVocal(null);
      setPing(false);
      await refreshAfterWrite();
      return pingRefusal(reponse?.ping) ?? savedNotice(reponse);
    });
  };
  // Un vocal choisi allume le bouton d'or : il attend le clic, rien ne part tout seul.
  const pret = vocalChoisi !== null;
  const reste = mien ? remainingMinutes(mien.expiresAt, maintenant) : null;
  const resteEcrit = mien ? remainingLabel(mien.expiresAt, maintenant) : null;

  return (
    <section class="dsc-cadre" aria-label={mien ? "Ton appel est lancé" : "Appeler le clan"} data-testid="clan-appel-heros">
      <SalonsDuServeur vocaux={releve} liste={vocaux} choisi={mien?.vocal?.id ?? vocal} choisir={mien ? null : setVocal} appels={autres} />
      {/* Texte seul, sans logo ni couleur de Discord (CLAUDE.md, Licences). */}
      {voix && (
        <a class="dsc-vocal" href={voix} target="_blank" rel="noopener" data-testid="clan-vocal">
          Ouvrir le vocal du clan<span class="sr-only"> (Discord, nouvel onglet)</span>
        </a>
      )}
      {appels?.problem && <p class="clan-retour clan-retour-probleme">{appels.problem}</p>}
      <div class="clan-heros-corps">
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
            <button type="submit" class={`jeu-btn jeu-n9 clan-btn clan-btn-grand ${pret ? "clan-pret" : ""}`} disabled={attend || vocaux.length === 0} data-testid="clan-appel-envoyer">
              <Px t={occupe ? "Appel…" : "Appeler le clan"} couleur="encre" dit="Prévenir les Gaulois" />
            </button>
            {donnees?.pingPossible && (
              <label class="clan-coche">
                <input type="checkbox" checked={ping} onChange={(e) => setPing(e.currentTarget.checked)} aria-describedby="clan-ping-regle" data-testid="clan-appel-avec-ping" />
                Ping du rôle sur Discord
                <span id="clan-ping-regle" class="sr-only">
                  {PING_RULE}
                </span>
              </label>
            )}
            {/* Le site ne voit pas le mode de la partie : cette phrase est le seul garde-fou contre l'entente en chacun pour soi (conditions d'OpenFront, 6.2). */}
            <p class="clan-note">
              Parties en équipes ou privées seulement. Les membres verront votre pseudo
              {donnees?.discord ? " ; sur le Discord du clan, le message nomme votre compte Discord et reste, sauf si vous retirez l'appel." : "."}
            </p>
          </form>
        )}
      </div>
      <p class={`clan-retour ${dit?.probleme ? "clan-retour-probleme" : ""}`} role="status" aria-live="polite">
        {dit?.texte ?? ""}
      </p>
      <div class="clan-outils clan-heros-pied">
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
    </section>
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
