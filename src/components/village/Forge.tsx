import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { AUTH_ENABLED, ServerError, basePath, call } from "../../lib/compte/api";
import { errorMessage } from "../../lib/compte/errors";
import { RETOUR_VILLAGE_KEY, tenueDuServeur, type Tenue } from "../../lib/gaulois";
import type { MaForge } from "../../lib/village/contrat";
import { MESSAGES_DE_LA_FORGE, lireMaForge, messageDeLaForge } from "../../lib/village/forge";
import { CodeLogin, DiscordButton, Loading, Problem, codeLoginShown, useMe } from "../compte/common";
import { useDecorDuGaulois } from "./Bannieres";
import { ApercuGaulois } from "./Cases";
import { Fusion } from "./Fusion";

/**
 * La forge, partie « La forge » de « Mon Gaulois » (`#forge`) : la fusion (`Fusion.tsx`, demande du pilote du 16 novembre
 * 2026), trois objets d'une rareté en donnent un de la suivante. « Graver » n'y est plus depuis le 29 décembre 2026, à la
 * demande du pilote : le serveur garde ses fonctions (`graver_objet`, `effacer_gravure`) et les plaques déjà gravées restent
 * sur leurs objets, au vestiaire et sur la carte. Ne pas remettre cet atelier sans sa demande.
 */

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

const refusDe = (e: unknown): string => {
  const code = e instanceof ServerError ? e.code : "network";
  return messageDeLaForge(code) ?? errorMessage(code);
};

/** Un message de la forge fermée, et où aller. */
function Ferme({ testid, children }: { testid: string; children: ComponentChildren }) {
  return (
    <p class="forge-phrase forge-ferme fj-ferme jeu-bulle jeu-n9" data-testid={testid}>
      {children}
    </p>
  );
}

type Lecture = { kind: "attente" } | { kind: "lecture" } | { kind: "erreur"; message: string } | { kind: "prete"; forge: MaForge };

/** L'atelier, pour un site dont la connexion est ouverte. */
function Atelier() {
  const { me, refresh } = useMe();
  const [lecture, setLecture] = useState<Lecture>({ kind: "attente" });
  const lire = async (discret: boolean) => {
    if (!discret) setLecture({ kind: "lecture" });
    try {
      const forge = lireMaForge(await call<unknown>("get_ma_forge"));
      if (forge) setLecture({ kind: "prete", forge });
      else if (!discret) setLecture({ kind: "erreur", message: ILLISIBLE });
    } catch (e) {
      // Une relecture discrète qui échoue garde la forge affichée : le serveur refusera ce qui ne vaut plus.
      if (!discret) setLecture({ kind: "erreur", message: refusDe(e) });
    }
  };

  // La forge se lit quand sa partie s'ouvre, et se relit à chaque retour : la bourse, la tenue et l'inventaire ont pu
  // changer au vestiaire ou à la boutique (les parties voisines).
  const connecte = me?.signed_in === true;
  useEffect(() => {
    if (connecte) void lire(lecture.kind === "prete");
  }, [connecte]);

  // Le Gaulois à sa forge (17 novembre 2026) : sa tenue enregistrée, devant la bannière qu'il montre sur /gaulois, comme
  // au vestiaire. De l'habillage : sans réponse, la forge reste comme avant, sans lui.
  const decor = useDecorDuGaulois(connecte);
  const [tenue, setTenue] = useState<Tenue | null>(null);
  useEffect(() => {
    if (!connecte) return;
    void call<unknown>("get_mon_gaulois").then(
      (reponse) => setTenue(tenueDuServeur(reponse)),
      () => undefined,
    );
    const change = (e: Event): void => {
      const nouvelle = (e as CustomEvent<{ tenue?: Tenue }>).detail?.tenue;
      if (nouvelle) setTenue(nouvelle);
    };
    window.addEventListener("gal:gaulois-enregistre", change);
    return () => window.removeEventListener("gal:gaulois-enregistre", change);
  }, [connecte]);

  let corps: ComponentChildren;
  if (me === null) corps = <Loading label="Lecture de votre compte…" />;
  else if (!me.signed_in) {
    corps = (
      <div class="forge-porte fj-porte jeu-panneau jeu-n9" data-testid="forge-porte">
        <p class="forge-phrase">Connectez-vous pour fondre vos objets.</p>
        <div>
          <DiscordButton
            returnPath="/compte"
            avant={() => {
              try {
                sessionStorage.setItem(RETOUR_VILLAGE_KEY, String(Date.now()));
              } catch {
                // Stockage refusé : la connexion se fait quand même, le joueur revient au village par le menu.
              }
            }}
          />
        </div>
        {codeLoginShown() && <CodeLogin connecte={() => void refresh()} />}
      </div>
    );
  } else if (lecture.kind === "attente" || lecture.kind === "lecture") corps = <Loading label="Lecture de la forge…" />;
  else if (lecture.kind === "erreur") corps = <Problem message={lecture.message} onRetry={() => void lire(false)} />;
  else {
    const forge = lecture.forge;
    if (!forge.peut_graver) {
      corps =
        me.status === "validated" ? (
          <Ferme testid="forge-sans-gaulois">
            La forge fond les objets de votre Gaulois.{" "}
            <a class="forge-lien" href="#gaulois">
              Créez votre Gaulois
            </a>
          </Ferme>
        ) : (
          <Ferme testid="forge-attente">
            {MESSAGES_DE_LA_FORGE.not_validated}{" "}
            <a class="forge-lien" href={`${basePath()}/compte`}>
              Voir mon compte
            </a>
          </Ferme>
        );
    } else if (forge.fusion) {
      corps = <Fusion tenue={tenue} fusion={forge.fusion} onForge={(suite) => setLecture({ kind: "prete", forge: suite })} onRelire={() => lire(true)} />;
    } else corps = <Problem message={ILLISIBLE} onRetry={() => void lire(false)} />;
  }
  const forgeOuverte = lecture.kind === "prete" && lecture.forge.peut_graver;

  return (
    <div class="forge-jeu" data-testid="forge">
      <div class="fj-corps">
        {tenue && lecture.kind === "prete" && !forgeOuverte && (
          <div class="forge-scene fj-scene jeu-panneau jeu-n9" data-testid="forge-scene">
            <ApercuGaulois tenue={tenue} decor={decor} />
          </div>
        )}
        <div class="forge-colonne fj-colonne">{corps}</div>
      </div>
    </div>
  );
}

/**
 * La forge, partie de « Mon Gaulois » (`VillageApp.tsx`) depuis le retrait du monde du village (15 novembre 2026). Sans
 * connexion ouverte sur le site (`AUTH_ENABLED`), elle le dit : la forge demande un compte.
 */
export default function AtelierDeLaForge() {
  if (AUTH_ENABLED) return <Atelier />;
  return (
    <div class="forge-jeu" data-testid="forge">
      <p class="forge-phrase fj-ferme jeu-bulle jeu-n9">La forge fond les objets des membres : la connexion au site n'est pas ouverte.</p>
    </div>
  );
}
