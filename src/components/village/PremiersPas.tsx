import { useCallback, useEffect, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import { OBJETS, changerObjet, tenueDuServeur, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, type CarteDeScene } from "../../lib/jeu/boosters";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import type { PalierReponse, RefObjet } from "../../lib/village/contrat";
import { cleDeLObjet as fondDeLObjet } from "../../lib/village/fonds-objets";
import { ETAPES, apresLEtape, lireEtapeOuverte, lirePremiersPas, type PremiersPas } from "../../lib/village/premiers-pas";
import { messageDuRefusDuSentier } from "../../lib/village/sentier";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { RouteDesPremiersPas } from "./RouteDesPremiersPas";
import { planche } from "./Sentier";

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

/** Le refus d'une étape, dans les mots de la route. */
const messageDuRefus = (code: string): string =>
  code === "palier_pas_atteint" ? "Cette étape n'est pas encore atteinte." : code === "deja_pris" ? "Ce booster est déjà ouvert." : code === "mode_god" ? "Le mode GOD est allumé : ce booster s'ouvre une fois l'essai fini." : messageDuRefusDuSentier(code);

/** La route du nouveau : lue quand `actif`, relue en entrant au pass et en le quittant. Panne ou serveur d'avant : pas de route. */
export function usePremiersPas(actif: boolean, surLePass: boolean) {
  const [route, setRoute] = useState<PremiersPas | null>(null);
  const lire = useCallback(async (): Promise<void> => {
    await call<unknown>("get_premiers_pas").then((r) => setRoute(lirePremiersPas(r)), () => undefined);
  }, []);
  useEffect(() => {
    if (actif) void lire();
  }, [actif, surLePass, lire]);
  return { route, setRoute, lire };
}

type Ouverture = { recu: PalierReponse; carte: CarteDeScene; revele: boolean };

/**
 * « Les premiers pas » (27 décembre 2026) : en haut du pass, sa route en cinq étapes, avec le Gaulois du nouveau sur la
 * sienne. Une étape atteinte s'ouvre par l'animation des boosters, le serveur ayant tiré d'abord. La scène :
 * `RouteDesPremiersPas.tsx`, habillage `43-jeu-une-page.css`.
 */
export default function LesPremiersPas({ pas, tenue }: { pas: ReturnType<typeof usePremiersPas>; tenue: Tenue | null }) {
  const { route, setRoute, lire } = pas;
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ texte: string; bon: boolean } | null>(null);

  const ouvrir = async (etape: number): Promise<void> => {
    // Dans le clic : sinon certains navigateurs gardent la scène du booster muette.
    reveillerLeSon();
    setOccupe(true);
    setMessage(null);
    try {
      const recu = lireEtapeOuverte(await call<unknown>("ouvrir_premier_pas", { p_etape: etape }));
      if (!recu) {
        setMessage({ texte: ILLISIBLE, bon: false });
        void lire();
        return;
      }
      const { emplacement, objet } = recu.objet;
      setOuverture({ recu, carte: carteDeRarete(OBJETS[emplacement][objet]?.nom ?? "Objet", recu.objet.rarete, vignetteDeLObjet(emplacement, objet), { cle: fondDeLObjet(emplacement, objet) }), revele: false });
    } catch (e) {
      setMessage({ texte: messageDuRefus(e instanceof ServerError ? e.code : "network"), bon: false });
      void lire();
    } finally {
      setOccupe(false);
    }
  };

  /** La fenêtre se ferme : l'étape montre son objet, et la route disparaît si c'était la dernière. */
  const fermer = (): void => {
    const fermee = ouverture;
    setOuverture(null);
    if (fermee && route) setRoute(apresLEtape(route, fermee.recu));
  };

  const porter = async (ref: RefObjet): Promise<void> => {
    fermer();
    try {
      const actuelle = tenueDuServeur(await call<unknown>("get_mon_gaulois"));
      if (!actuelle) throw new ServerError("network");
      const enregistree = tenueDuServeur(await call<unknown>("enregistrer_mon_gaulois", { p_tenue: changerObjet(actuelle, ref.emplacement, ref.objet) }));
      if (!enregistree) throw new ServerError("network");
      window.dispatchEvent(new CustomEvent("gal:gaulois-enregistre", { detail: { tenue: enregistree } }));
      setMessage({ texte: `Votre Gaulois porte « ${OBJETS[ref.emplacement][ref.objet]?.nom ?? "cet objet"} ».`, bon: true });
    } catch (e) {
      setMessage({ texte: e instanceof ServerError ? e.message : "Le serveur ne répond pas. Réessayez.", bon: false });
    }
  };

  const recu = ouverture?.recu ?? null;
  const nomDuPas = recu ? (ETAPES.find((e) => e.etape === recu.palier)?.nom ?? "Booster") : "";

  return (
    <>
      {/* Hors de la route : le message reste quand elle vient de disparaître. */}
      <p class={message ? `pj-message ${message.bon ? "form-success" : "form-problem"}` : "sr-only"} role="status" data-testid="premiers-pas-message">
        {message?.texte}
      </p>
      {route && <RouteDesPremiersPas route={route} tenue={tenue} occupe={occupe} onOuvrir={(etape) => void ouvrir(etape)} />}
      {ouverture && recu && (
        <FenetreDuBooster titre={ouverture.revele ? (recu.objet.double ? "Un double" : nomDuPas) : `Booster : ${nomDuPas.toLocaleLowerCase("fr")}`} etape={ouverture.revele ? "revele" : "ouvre"} occupe={!ouverture.revele} scene onFermer={fermer} testid="dialogue-premier-pas">
          <OuvertureDuBooster
            sorte="surprise"
            autre={{ paquet: planche(recu.objet.rarete), nom: `Booster : ${nomDuPas}` }}
            carte={ouverture.carte}
            revelee={ouverture.revele}
            onRevelee={() => setOuverture((o) => (o ? { ...o, revele: true } : o))}
            carteFinale={
              <CarteDeCosmetique
                nom={OBJETS[recu.objet.emplacement][recu.objet.objet]?.nom ?? "Objet"}
                rarete={recu.objet.rarete}
                dessin={vignetteDeLObjet(recu.objet.emplacement, recu.objet.objet)}
                cle={fondDeLObjet(recu.objet.emplacement, recu.objet.objet)}
                grande
                testid="premier-pas-recu"
              />
            }
          >
            {recu.objet.double && <p class="bst-mot">Un double : vous l'aviez déjà. Il se fond à la forge ou se vend au marché.</p>}
            <div class="bst-actions">
              <BoutonDesBoosters t="Le porter" or onClick={() => void porter(recu.objet)} testid="premier-pas-porter" />
              <BoutonDesBoosters t="Fermer" onClick={fermer} testid="premier-pas-fermer" />
            </div>
          </OuvertureDuBooster>
        </FenetreDuBooster>
      )}
    </>
  );
}
