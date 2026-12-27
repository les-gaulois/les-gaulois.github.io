import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR, OBJETS, casesDuGaulois, changerObjet, tenueDuServeur, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, type CarteDeScene } from "../../lib/jeu/boosters";
import { dalleDuPalier, paveDeLaRoute, sceauDuPalier } from "../../lib/jeu/pass-forge";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import { rognerLeDessin } from "../../lib/village/album-pochette";
import type { PalierReponse, RefObjet } from "../../lib/village/contrat";
import { sansCadre } from "../../lib/village/decor-banniere";
import { cleDeLObjet as fondDeLObjet } from "../../lib/village/fonds-objets";
import { ETAPES, apresLEtape, etapesAtteintes, lireEtapeOuverte, lirePremiersPas, placeDuNouveau, seuilDeLEtape, type PremiersPas } from "../../lib/village/premiers-pas";
import { messageDuRefusDuSentier } from "../../lib/village/sentier";
import { Etiquette, Px } from "../jeu/Pixels";
import { useBannieres } from "./Bannieres";
import { BoutonDuJeu, Ruban } from "./BoutiqueDuJeu";
import { MarqueDeRarete } from "./BoutiquePixels";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { ImageEnCases, imageEnCases } from "./ImageEnCases";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { BoosterDuPalier, Decor, Moi, Vignette, planche, teinteDuVoile } from "./Sentier";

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
 * sienne. Une étape atteinte s'ouvre par l'animation des boosters, le serveur ayant tiré d'abord. Les dessins sont ceux du pass
 * (`Sentier.tsx`, feuille `20-jeu-pass-forge.css`) ; l'habillage de la route courte, `38-jeu-premiers-pas.css`.
 */
export default function LesPremiersPas({ pas, tenue }: { pas: ReturnType<typeof usePremiersPas>; tenue: Tenue | null }) {
  const { route, setRoute, lire } = pas;
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ texte: string; bon: boolean } | null>(null);
  const bannieres = useBannieres({ leger: true });
  const lireLesBannieres = bannieres.lire;
  const montree = route !== null;
  useEffect(() => {
    if (montree) void lireLesBannieres();
  }, [montree, lireLesBannieres]);
  const pret = bannieres.etat.kind === "pret" ? bannieres.etat : null;
  const lib = pret?.lib ?? null;
  const portee = pret?.mes.porte ?? null;
  const decor = useMemo(() => {
    const scene = lib && portee ? lib.vignetteDeLaBanniere(portee) : null;
    return scene ? sansCadre(scene) : null;
  }, [lib, portee]);
  const gaulois = useMemo(() => (tenue ? rognerLeDessin({ largeur: GAULOIS_LARGEUR, hauteur: GAULOIS_HAUTEUR, cases: casesDuGaulois(tenue) }) : null), [tenue]);

  const place = route ? placeDuNouveau(route) : 0;
  const ici = Math.max(place, 1);
  const vue = route?.etapes.find((e) => e.atteinte && !e.ouverte)?.etape ?? ici;
  const piste = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Sur téléphone, la route défile de côté : elle s'ouvre sur le premier booster prêt, sinon sur l'étape du membre.
    const liste = piste.current;
    const case_ = liste?.children[vue - 1] as HTMLElement | undefined;
    if (liste && case_) liste.scrollTo({ left: case_.offsetLeft - (liste.clientWidth - case_.offsetWidth) / 2 });
  }, [vue, montree]);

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

  const gris = imageEnCases("pass-pave|gris", () => paveDeLaRoute(false));
  const or = imageEnCases("pass-pave|or", () => paveDeLaRoute(true));
  const faites = route ? etapesAtteintes(route) : 0;
  const recu = ouverture?.recu ?? null;
  const nomDuPas = recu ? (ETAPES.find((e) => e.etape === recu.palier)?.nom ?? "Booster") : "";

  return (
    <>
      {/* Hors de la route : le message reste quand elle vient de disparaître. */}
      <p class={message ? (message.bon ? "form-success" : "form-problem") : "sr-only"} role="status" data-testid="premiers-pas-message">
        {message?.texte}
      </p>
      {route && (
        <div class="pass-jeu pp" style={`--pj-pave-gris:${gris.url};--pj-pave-or:${or.url};--pj-pave-w:${gris.largeur};--pj-pave-h:${gris.hauteur}`} data-testid="premiers-pas">
          <section class="pj-scene jeu-panneau jeu-n9" data-banniere={decor ? "" : undefined} style={decor ? `--voile:${teinteDuVoile(decor.cases)}` : undefined} aria-labelledby="premiers-pas-titre">
            <div class="pj-scene-dedans">
              {decor && <Decor decor={decor} />}
              <div class="pp-tete">
                <Ruban t="Les premiers pas" niveau={3} id="premiers-pas-titre" />
                <Etiquette t={`${faites} sur ${ETAPES.length}`} ton="or" dit={`${faites} étapes sur ${ETAPES.length}`} />
              </div>
              {/* Défile de côté sur téléphone : le clavier doit pouvoir l'atteindre. */}
              <ol class="pj-piste" aria-label="Les étapes" ref={piste} tabIndex={0}>
                {ETAPES.map((e, i) => {
                  const mien = route.etapes[i]!;
                  const etat = mien.ouverte ? "pris" : mien.atteinte ? "a-prendre" : "a-venir";
                  const seuil = seuilDeLEtape(e.etape, route.parties);
                  const objet = mien.pris ? OBJETS[mien.pris.emplacement][mien.pris.objet] : null;
                  return (
                    <li key={e.etape} class="pj-pas" data-etat={etat} data-rarete={e.rarete} data-avec-moi="" style={`--fait:${e.etape < place ? 100 : e.etape === place ? 50 : 0}%`} data-testid={`premier-pas-${e.etape}`}>
                      <span class="pj-dalle">
                        <ImageEnCases cle={`premiers-pas-dalle|${e.etape}|${etat}`} dessin={() => dalleDuPalier(e.etape, etat === "a-venir" ? "gris" : etat === "pris" ? "dore" : "a-prendre", e.etape === ETAPES.length)} echelle={2} />
                        <span class="sr-only">Étape {e.etape}</span>
                      </span>
                      {e.etape === ici && (
                        <span class="pj-moi-place" data-depart={place === 0 ? "" : undefined}>
                          <Moi gaulois={gaulois} />
                        </span>
                      )}
                      <div class="case pj-case" data-rarete={e.rarete} title={objet?.nom}>
                        <span class="pp-nom">
                          <Px t={e.nom} couleur="marine" plie dit={e.nom} />
                        </span>
                        <span class="case-image" data-fond={mien.pris ? "" : undefined}>
                          {mien.pris ? <Vignette refObjet={mien.pris} place={64} surSonFond /> : <BoosterDuPalier rarete={e.rarete} classe="pj-sac" />}
                        </span>
                        <MarqueDeRarete rarete={e.rarete} />
                        {etat === "pris" ? (
                          <>
                            <ImageEnCases cle="pass-sceau" dessin={sceauDuPalier} echelle={2} classe="pj-sceau" />
                            <span class="sr-only">{objet ? `${objet.nom}, reçu` : "ouvert"}</span>
                          </>
                        ) : etat === "a-prendre" ? (
                          <BoutonDuJeu t="Ouvrir" dit={`Ouvrir le booster : ${e.nom}`} disabled={occupe} onClick={() => void ouvrir(e.etape)} testid={`premier-pas-ouvrir-${e.etape}`} classe="pj-prendre" />
                        ) : (
                          <span class="pj-seuil">
                            <Px t={seuil} couleur="doux" dit={seuil} />
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </div>
      )}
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
