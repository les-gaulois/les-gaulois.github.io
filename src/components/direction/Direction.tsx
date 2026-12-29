/**
 * La Direction du clan (refonte validée par le pilote le 29 décembre 2026) : le menu, la page ouverte, et ce que toutes partagent.
 * Le rang ne décide que de l'affichage : chaque fonction du serveur revérifie.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { basePath } from "../../lib/compte/api";
import { ROLE_LABELS } from "../../lib/compte/types";
import { setPlayerView } from "../../lib/compte/vue-joueur";
import type { SiteHealthInput } from "../../lib/etat-site";
import { fmtInt } from "../../lib/format";
import { CodeLogin, codeLoginShown, DiscordButton, messageOf, useMe } from "../compte/common";
import { InventaireProvider } from "../compte/inventaire";
import { oublierLAtelier } from "./atelier";
import { Bulle, CadreContexte, MessageDuBas, QuestionPosee, type Cadre, type Message, type Question } from "./cadre";
import { useTenues, oublierTout } from "./donnees";
import { B, Gau, Ic } from "./kit";
import { useAlertes } from "./lectures";
import { famillesPour, familleDe, FOND_D_ACCUEIL, pageDeLAdresse, PAGES, permise, type PageId } from "./pages";
import Paysage from "./Paysage";
import Visite, { doitVisiter } from "./Visite";
import AFaire from "./AFaire";
import { Comptes, Demandes, Journal } from "./Membres";
import { Evenements, Images, Semaine, Sondages } from "./Publier";
import EcrireUnMessage from "./EcrireUnMessage";
import MessagesEnvoyes from "./MessagesEnvoyes";
import SalonsDuRobot from "./SalonsDuRobot";
import TableauDeBord from "./TableauDeBord";
import PrixEtDons from "./PrixEtDons";
import LeSite from "./LeSite";

export type Sante = Omit<SiteHealthInput, "roster">;

const Porte = ({ titre, texte, children }: { titre: string; texte: string; children: ComponentChildren }) => (
  <section class="d-porte d-bloc">
    <Gau tenue={null} k={3} />
    <h1 tabIndex={-1}>{titre}</h1>
    <p>{texte}</p>
    {children}
  </section>
);
const Nombre = ({ n }: { n: number }) =>
  n > 0 ? (
    <span class="d-nb">
      <span class="d-lu">, </span>
      {fmtInt(n)}
      <span class="d-lu"> à traiter</span>
    </span>
  ) : null;

const ETROIT = "(max-width: 56em)";
function useEtroit(): boolean {
  const [e, setE] = useState(() => matchMedia(ETROIT).matches);
  useEffect(() => {
    const m = matchMedia(ETROIT);
    const f = () => setE(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return e;
}

export default function Direction({ sante }: { sante: Sante }) {
  const { me, failed, userId, refresh } = useMe();
  const rang = me?.rank ?? 0;
  const etroit = useEtroit();
  const [lieu, setLieu] = useState(() => ({ ...pageDeLAdresse(location.hash), n: 0 }));
  const [message, setMessage] = useState<Message | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [dit, setDit] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [visite, setVisite] = useState(false);
  const ouvrir = useRef(lieu.ouvrir);
  const bouge = useRef(false);
  const compte = useRef<string | null>(null);
  if (compte.current !== userId) {
    if (compte.current) {
      oublierTout();
      oublierLAtelier();
    }
    compte.current = userId;
  }
  const tenue = useTenues(rang >= 2);
  const alertes = useAlertes(rang);
  const page: PageId = permise(lieu.page, rang) ? lieu.page : "afaire";
  const famille = familleDe(page);

  useEffect(() => {
    const f = () => {
      const l = pageDeLAdresse(location.hash);
      // « aller » a déjà dit quoi ouvrir ; une adresse tapée ou un lien le disent eux-mêmes.
      if (l.ouvrir) ouvrir.current = l.ouvrir;
      bouge.current = true;
      setLieu((x) => ({ ...l, n: x.n + 1 }));
      setQuestion(null);
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  // Une autre page : en haut, et le focus à son titre.
  useLayoutEffect(() => {
    if (rang < 2) return;
    document.title = `${PAGES[page].nom} · Direction · [GAL] Les Gaulois`;
    if (!bouge.current) return;
    scrollTo(0, 0);
    document.querySelector<HTMLElement>(".d-app h1")?.focus({ preventScroll: true });
    document.querySelector(".d-sous .d-ici")?.scrollIntoView({ inline: "center", block: "nearest" });
    if (lieu.page !== page) setMessage({ texte: "Cette page est réservée aux admins." });
  }, [lieu.n, page, rang]);
  useEffect(() => {
    if (rang === 2 && doitVisiter()) setVisite(true);
  }, [rang]);

  const annuler = () => {
    const f = message?.annuler;
    setMessage(null);
    if (f) void f().then(() => setMessage({ texte: "C'est annulé." }), (e: unknown) => setMessage({ texte: messageOf(e), mal: true }));
  };
  // Contrôle et Z : le même « Annuler » que le message du bas, sauf dans un champ ou une fenêtre.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== "z" || !message?.annuler || document.querySelector("dialog[open]")) return;
      if (e.target instanceof HTMLElement && e.target.matches("input:not([type=checkbox]):not([type=radio]), textarea, select")) return;
      e.preventDefault();
      annuler();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });

  const ici = (p: PageId) => (p === page ? { class: "d-ici", "aria-current": "page" as const } : {});
  const corps = (dedans: ComponentChildren) => (
    <div class="d-app" data-testid={rang >= 2 ? "direction" : undefined}>
      <Paysage id={famille?.fond ?? FOND_D_ACCUEIL} />
      {dedans}
    </div>
  );
  if (me === null) return corps(<p class="d-corps d-seul" role="status">Un instant…</p>);
  if (failed)
    return corps(
      <div class="d-corps d-seul">
        <Porte titre="Direction" texte="Le service de connexion ne répond pas pour l'instant. Le reste du site continue de fonctionner.">
          <B sorte="r" onClick={() => void refresh()}>
            Réessayer
          </B>
        </Porte>
      </div>,
    );
  if (rang < 2)
    return corps(
      <div class="d-corps d-seul" data-testid={me.signed_in ? "direction-forbidden" : "direction-signed-out"}>
        {me.signed_in ? (
          <Porte titre="Pas de droit d'entrée" texte="Cette page est réservée à l'équipe gauloise. Un admin peut vous donner un rôle.">
            <div class="d-rang">
              <a class="d-b d-r" href={`${basePath()}/village`}>
                Retour à Mon Gaulois
              </a>
              <a class="d-b" href={`${basePath()}/compte`}>
                Mon compte
              </a>
            </div>
          </Porte>
        ) : (
          <Porte titre="Direction" texte="Cette page est réservée à l'équipe gauloise. Connectez-vous pour entrer.">
            <div class="d-entrees sur-nuit">
              <DiscordButton returnPath="/direction" />
              {codeLoginShown() && <CodeLogin />}
            </div>
          </Porte>
        )}
      </div>,
    );

  const familles = famillesPour(rang);
  const nombre = (p: PageId): number => (p === "demandes" ? (alertes.demandes ?? 0) : p === "salons" ? alertes.salons : 0);
  const cadre: Cadre = {
    me,
    rang,
    tenue,
    page,
    aller: (p, o = "") => {
      ouvrir.current = o;
      if (location.hash === `#${p}`) {
        bouge.current = true;
        setLieu((x) => ({ page: p as PageId, ouvrir: o, n: x.n + 1 }));
      } else location.hash = p;
    },
    prendre: () => {
      const o = ouvrir.current;
      ouvrir.current = "";
      return o;
    },
    dire: setDit,
    mess: (m) => setMessage(typeof m === "string" ? { texte: m } : m),
    demander: setQuestion,
    occupe,
    agir: async (faire, m) => {
      if (occupe) return false;
      setOccupe(true);
      try {
        await faire();
        setMessage(typeof m === "string" ? { texte: m } : m);
        return true;
      } catch (e) {
        setMessage({ texte: messageOf(e), mal: true });
        return false;
      } finally {
        setOccupe(false);
      }
    },
  };
  const VUES: Readonly<Record<PageId, () => ComponentChildren>> = {
    afaire: () => <AFaire onVisite={() => setVisite(true)} />,
    demandes: () => <Demandes />,
    comptes: () => <Comptes />,
    journal: () => <Journal />,
    message: () => <EcrireUnMessage />,
    envoyes: () => <MessagesEnvoyes />,
    evenements: () => <Evenements />,
    sondages: () => <Sondages />,
    semaine: () => <Semaine />,
    images: () => <Images />,
    salons: () => <SalonsDuRobot />,
    village: () => <TableauDeBord />,
    reglages: () => <PrixEtDons />,
    visites: () => <LeSite sante={sante} />,
  };

  return corps(
    <CadreContexte.Provider value={cadre}><InventaireProvider>
      <div class="d-corps">
        <nav class="d-cote" aria-label="La Direction">
          <div class="d-moi" data-testid="direction-me">
            <Gau tenue={tenue(me.name)} k={1} buste />
            <span>
              <b>{me.name}</b>
              <small>{ROLE_LABELS[me.role ?? "member"]}</small>
            </span>
          </div>
          <a href="#afaire" {...ici("afaire")}>
            <Ic n="liste" />
            <span>À faire</span>
          </a>
          {familles.map((f) => {
            const ouverte = f.id === famille?.id;
            const seule = f.pages.length === 1;
            const total = f.pages.reduce((s, p) => s + nombre(p), 0);
            return (
              <div key={f.id} class="d-famille">
                <a
                  href={`#${f.pages[0]}`}
                  id={`d-n-${f.id}`}
                  class={ouverte && (etroit || seule) ? "d-ici" : undefined}
                  aria-current={ouverte && (etroit || seule) ? (seule ? "page" : "true") : undefined}
                  aria-expanded={etroit || seule ? undefined : ouverte}
                >
                  <Ic n={f.icone} />
                  <span>{etroit ? f.court : f.nom}</span>
                  {(!ouverte || etroit) && <Nombre n={total} />}
                </a>
                {ouverte && !seule && !etroit && (
                  <ul>
                    {f.pages.map((p) => (
                      <li key={p}>
                        <a href={`#${p}`} {...ici(p)}>
                          <Ic n={PAGES[p].icone} />
                          <span>{PAGES[p].nom}</span>
                          <Nombre n={nombre(p)} />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          <div class="d-bas">
            <a href={`${basePath()}/village#conseil`} data-testid="direction-conseil">
              Le conseil
            </a>
            <a href={`${basePath()}/compte`}>Mon compte</a>
            {/* Tout le site passe en vue de membre sans grade, jusqu'à « Quitter la vue joueur » en haut de chaque page. */}
            <button type="button" data-player-view-start data-testid="player-view-start" onClick={() => setPlayerView(true)}>
              Voir comme un joueur
            </button>
          </div>
        </nav>
        <div class="d-page">
          {famille && etroit && familles.find((f) => f.id === famille.id)!.pages.length > 1 && (
            <nav class="d-sous" aria-label={famille.nom}>
              {familles
                .find((f) => f.id === famille.id)!
                .pages.map((p) => (
                  <a key={p} href={`#${p}`} {...ici(p)}>
                    <Ic n={PAGES[p].icone} />
                    {PAGES[p].nom}
                    <Nombre n={nombre(p)} />
                  </a>
                ))}
            </nav>
          )}
          <div key={`${page}-${lieu.n}`} data-page={page}>
            {VUES[page]()}
          </div>
        </div>
      </div>
      {question && <QuestionPosee key={question.titre} q={question} onFin={() => setQuestion(null)} />}
      {message && <MessageDuBas m={message} onFin={() => setMessage(null)} onAnnuler={annuler} />}
      {visite && <Visite rang={rang} nom={me.name ?? ""} etroit={etroit} tenue={tenue(me.name)} onFin={() => setVisite(false)} />}
      <Bulle />
      <p class="d-lu" role="status">
        {dit}
      </p>
    </InventaireProvider></CadreContexte.Provider>,
  );
}
