import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { call, SUPABASE_URL } from "../../lib/compte/api";
import { imageUrl } from "../../lib/compte/discord-images";
import { draftOfMessage } from "../../lib/compte/discord-message";
import { cherchable, enAttente, etatSurDiscord, lireMessages, reprendre, sortDe, titreDe, type MessageParti, type Sort } from "../../lib/compte/direction-messages";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { lireTenue } from "../../lib/gaulois";
import { atelier } from "./atelier";
import { useCadre, Volet } from "./cadre";
import { CommeAccueil, CommeDiscord } from "./Discord";
import { useLu } from "./donnees";
import { B, c, Champ, Choix, contient, Eti, Gau, pl, useMorceau, Vide } from "./kit";
import { useSalons, useVivant } from "./lectures";
import Page, { Lue } from "./Page";

const SORTES: readonly (readonly [Sort, string])[] = [
  ["tous", "Tous"],
  ["discord", "Sur Discord"],
  ["site", "Sur l'accueil"],
  ["bad", "Refusés"],
  ["retire", "Retirés"],
];
const adresseImage = (chemin: string) => imageUrl(SUPABASE_URL, chemin);

/** Le message tel qu'il est parti. */
function Corps({ m, now }: { m: MessageParti; now: number }) {
  if (!m.discord) return <CommeAccueil a={m.annonce!} image={m.annonce!.image && adresseImage(m.annonce!.image)} quand={fmtDate(m.le)} />;
  const vocal = m.discord.message["vocal"] as { nom?: unknown } | undefined;
  return <CommeDiscord d={draftOfMessage(m.discord.message, "")} quand={fmtDateTime(m.le)} now={now} vocal={typeof vocal?.nom === "string" ? vocal.nom : null} />;
}

export default function MessagesEnvoyes() {
  const { rang, aller, dire } = useCadre();
  const lu = useLu("messages", async () => lireMessages(await call<unknown>("get_direction_messages")));
  useVivant(lu.relire);
  const [sorte, setSorte] = useState<Sort>("tous");
  const [q, setQ] = useState("");
  const [ouvert, setOuvert] = useState<MessageParti | null>(null);
  const now = lu.d?.now ?? 0;
  const tous = lu.d?.messages ?? [];
  // Tant qu'une réponse de Discord se fait attendre, on relit dans un instant ; dix fois au plus.
  const fois = useRef(0);
  const attend = enAttente(tous, now);
  useEffect(() => {
    if (!attend) fois.current = 0;
    if (!attend || fois.current >= 10) return;
    const t = setTimeout(() => {
      fois.current += 1;
      void lu.relire();
    }, 2500);
    return () => clearTimeout(t);
  }, [lu.d]);
  const vus = tous.filter((m) => (sorte === "tous" || sortDe(m, now).includes(sorte)) && contient(cherchable(m), q));
  const [l, plus] = useMorceau(vus, 8, `${sorte}|${q}`);
  return (
    <Page
      id="envoyes"
      outils={
        <B sorte="r" onClick={() => aller("message")}>
          Écrire un message
        </B>
      }
      aide={[
        "Tout ce qui est parti de « Écrire un message », sur Discord ou sur l'accueil. Ce que le robot envoie tout seul n'y est pas.",
        "« Modifier » corrige le message là où il se trouve. On peut aussi l'ajouter à l'accueil ou l'en retirer.",
        "« Reprendre » s'en sert pour écrire un nouveau message.",
        "« Retirer » l'enlève de partout. Il reste ici, pour mémoire.",
      ]}
    >
      <Lue lu={lu}>
        {() =>
          tous.length === 0 ? (
            <Vide titre="Rien d'envoyé" texte={rang > 2 ? "Vos messages pour l'accueil et pour Discord se rangeront ici." : "Vos messages pour l'accueil se rangeront ici."} />
          ) : (
            <>
              <section class="d-bloc d-outilsm">
                <div>
                  <Champ
                    nom="Chercher un message"
                    type="search"
                    placeholder="Salon, auteur ou mot"
                    value={q}
                    onValeur={setQ}
                  />
                </div>
                <Choix
                  nom="Quels messages"
                  liste={SORTES.map(([id, nom]) => [id, nom, id === "tous" ? tous.length : tous.filter((m) => sortDe(m, now).includes(id)).length] as const).filter(([id, , n]) => id === "tous" || n > 0)}
                  actif={sorte}
                  onChoix={(s) => {
                    setSorte(s);
                    dire(pl(tous.filter((m) => s === "tous" || sortDe(m, now).includes(s)).length, "message"));
                  }}
                />
              </section>
              {l.length === 0 ? (
                <p class="d-bloc">Pas de message qui corresponde.</p>
              ) : (
                <div class="d-partis">
                  {l.map((m) => (
                    <Parti key={m.cle} m={m} now={now} relire={lu.relire} onVoir={() => setOuvert(m)} />
                  ))}
                </div>
              )}
              {plus}
            </>
          )
        }
      </Lue>
      {ouvert && (
        <Volet titre="Le message en entier" onFermer={() => setOuvert(null)}>
          <div class={ouvert.discord ? "d-fenetre" : "d-fenetreS"}>
            <div class="d-ftete">
              <b>{ouvert.discord?.nom ?? "Accueil du site"}</b>
            </div>
            <Corps m={ouvert} now={now} />
          </div>
        </Volet>
      )}
    </Page>
  );
}

function Parti({ m, now, relire, onVoir }: { m: MessageParti; now: number; relire: () => Promise<unknown>; onVoir: () => void }) {
  const { rang, aller, demander, mess } = useCadre();
  const salons = useSalons(rang > 2);
  const corps = useRef<HTMLDivElement>(null);
  const [coupe, setCoupe] = useState(false);
  // « Voir en entier » ne paraît que sur un message coupé ; les images arrivent après le dessin et l'allongent.
  useLayoutEffect(() => {
    const e = corps.current;
    if (!e) return;
    const mesurer = () => setCoupe(e.scrollHeight > e.clientHeight + 4);
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(e);
    if (e.firstElementChild) o.observe(e.firstElementChild);
    return () => o.disconnect();
  }, [m]);
  const etat = etatSurDiscord(m, now);
  const attend = m.discord?.attend === true;
  const vu = m.discord?.pose === true || attend || m.annonce?.visible === true;
  // Un officier ne touche qu'à ses messages de l'accueil : ce qui est sur Discord est l'affaire des admins.
  const peut = rang > 2 || (m.aMoi && !m.discord?.pose && !attend);
  const quel = `${titreDe(m)}, ${fmtDateTime(m.le)}`;
  const brouillon = () => reprendre(m, adresseImage, salons.d?.canaux.map((x) => x.id) ?? []);
  const retirer = () =>
    demander({
      titre: "Retirer ce message ?",
      texte: `${attend ? "Il ne partira pas sur Discord. " : ""}${m.discord?.pose || m.annonce?.visible ? `Il disparaît ${[m.discord?.pose && "du salon Discord", m.annonce?.visible && "de l'accueil du site"].filter(Boolean).join(" et ")}. ` : ""}Il reste ici, pour mémoire.`,
      oui: "Retirer",
      faire: async () => {
        await call("retirer_message", { p_cle: m.cle });
        await relire();
        mess(m.discord?.pose ? "Retrait demandé à Discord." : "Message retiré.");
      },
    });
  return (
    <article class="d-bloc d-parti" data-testid="message-parti">
      <div class="d-ftete">
        <h2>{m.discord?.nom ?? (m.discord ? "Salon Discord" : "Accueil du site")}</h2>
        <span class="d-etatsm">
          {etat && <Eti ton={etat.ton}>{etat.mot}</Eti>}
          {m.annonce?.visible && <Eti ton="ok">Sur l'accueil</Eti>}
          {!m.discord && !m.annonce?.visible && <Eti ton="">Retiré</Eti>}
        </span>
      </div>
      <div ref={corps} class={c("corpsm", coupe && "coupem")}>
        <Corps m={m} now={now} />
      </div>
      {coupe && (
        <button type="button" class="d-b d-s d-entier" aria-label={`Voir en entier, ${quel}`} onClick={onVoir}>
          Voir en entier
        </button>
      )}
      {etat?.pourquoi && <p class="d-refus">{etat.pourquoi}</p>}
      <div class="d-piedm">
        <div class="d-auteur">
          <Gau tenue={m.tenue == null ? null : lireTenue(m.tenue)} k={1} buste />
          <span>
            <b>{m.par ?? "Compte supprimé"}</b>
            <small>l'a écrit</small>
          </span>
        </div>
        <div class="d-rang">
          {vu && peut && (
            <B
              petit
              aria-label={`Modifier, ${quel}`}
              onClick={() => {
                atelier.modifier(m, { ...brouillon(), discord: m.discord?.pose === true });
                aller("message");
              }}
            >
              Modifier
            </B>
          )}
          <B
            petit
            aria-label={`Reprendre, ${quel}`}
            onClick={() => {
              const retour = atelier.reprendre(brouillon());
              aller("message");
              mess({ texte: "Message repris. Relisez, puis envoyez.", annuler: async () => retour() });
            }}
          >
            Reprendre
          </B>
          {vu && peut && (
            <B petit sorte="x" aria-label={`Retirer, ${quel}`} onClick={retirer}>
              Retirer
            </B>
          )}
        </div>
      </div>
    </article>
  );
}
