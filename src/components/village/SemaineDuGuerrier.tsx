import { useCallback, useEffect, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import { OBJETS, TENUE_DE_DEPART, changerObjet, tenueDuServeur, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, type CarteDeScene } from "../../lib/jeu/boosters";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import { rognerLeDessin } from "../../lib/village/album-pochette";
import type { PalierReponse } from "../../lib/village/contrat";
import { cleDeLObjet } from "../../lib/village/fonds-objets";
import { COULEUR_SILHOUETTE, apercuDuModele, modeleParId, tenueAvecModele, type DessinDuModele } from "../../lib/village/modeles";
import { boostersDAvant, lireBoosterDeLaSemaine, lireSemaine, messageDeLaSemaine, type BoosterDeLaSemaine, type Semaine } from "../../lib/village/semaine";
import { Pixels } from "./BoutiquePixels";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { RouteDeLaSemaine } from "./RouteDeLaSemaine";
import { carteDuModele } from "./cartes-des-choses";

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

/** Le message d'un échec : celui de la semaine, sinon le message ordinaire du site. */
const messageDuRefus = (e: unknown): string => (e instanceof ServerError ? (messageDeLaSemaine(e.code) ?? e.message) : "Le serveur ne répond pas. Réessayez.");

/** La semaine du membre : lue quand `actif`, relue en entrant au pass et en le quittant. Panne ou serveur d'avant : rien. */
export function useSemaine(actif: boolean, surLePass: boolean) {
  const [semaine, setSemaine] = useState<Semaine | null>(null);
  const lire = useCallback(async (): Promise<void> => {
    await call<unknown>("get_semaine").then((r) => setSemaine(lireSemaine(r)), () => undefined);
  }, []);
  useEffect(() => {
    if (actif) void lire();
  }, [actif, surLePass, lire]);
  return { semaine, lire };
}

/** La créature sur le Gaulois du membre : en couleurs des pieds jusqu'à `part`, en silhouette au-dessus. */
export function devoiler(tenue: Tenue, id: string, part: number): DessinDuModele {
  const d = rognerLeDessin(apercuDuModele(tenue, id)) ?? apercuDuModele(tenue, id);
  const limite = Math.round(d.hauteur * (1 - part));
  return { largeur: d.largeur, hauteur: d.hauteur, cases: d.cases.map((c, i) => (c && Math.floor(i / d.largeur) < limite ? COULEUR_SILHOUETTE : c)) };
}

/**
 * « La semaine du guerrier » (27 décembre 2026, maquette validée par le pilote), en haut du pass : sept jours gagnants, deux
 * jokers ; un booster surprise aux cases 3 et 5, une créature commune au choix à la case 7, une par saison, ou au bout de dix
 * jours gagnants dans la saison. Le serveur compte, tire et donne (`semaine.ts`). La scène : `RouteDeLaSemaine.tsx` ;
 * habillage `39-jeu-semaine.css` et `43-jeu-une-page.css`.
 */
export default function LaSemaineDuGuerrier({ semaine: { semaine: s, lire }, tenue: donnee }: { semaine: ReturnType<typeof useSemaine>; tenue: Tenue | null }) {
  const [recu, setRecu] = useState<{ recu: PalierReponse; carte: CarteDeScene; revele: boolean } | null>(null);
  const [choix, setChoix] = useState<{ id: string; fait: boolean } | null>(null);
  const [message, setMessage] = useState<{ texte: string; bon: boolean } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const tenue = donnee ?? TENUE_DE_DEPART;
  if (!s) return null;

  const ouvrir = async (booster: BoosterDeLaSemaine): Promise<void> => {
    // Dans le clic : sinon certains navigateurs gardent la scène du booster muette.
    reveillerLeSon();
    setOccupe(true);
    setMessage(null);
    try {
      const r = lireBoosterDeLaSemaine(await call<unknown>("ouvrir_semaine", { p_serie: booster.serie, p_cas: booster.cas }));
      if (!r) {
        setMessage({ texte: ILLISIBLE, bon: false });
        void lire();
        return;
      }
      const { emplacement, objet, rarete } = r.objet;
      setRecu({ recu: r, carte: carteDeRarete(OBJETS[emplacement][objet]?.nom ?? "Objet", rarete, vignetteDeLObjet(emplacement, objet), { cle: cleDeLObjet(emplacement, objet) }), revele: false });
    } catch (e) {
      setMessage({ texte: messageDuRefus(e), bon: false });
      void lire();
    } finally {
      setOccupe(false);
    }
  };
  const choisir = async (id: string): Promise<void> => {
    setOccupe(true);
    setMessage(null);
    try {
      await call<unknown>("choisir_creature", { p_modele: id });
      setChoix({ id, fait: true });
    } catch (e) {
      setChoix(null);
      setMessage({ texte: messageDuRefus(e), bon: false });
    } finally {
      setOccupe(false);
      void lire();
    }
  };
  const fermer = (): void => {
    setRecu(null);
    setChoix(null);
    void lire();
  };
  /** Porte la créature ou l'objet, sur la tenue d'aujourd'hui, relue au serveur. */
  const porter = async (nom: string, avec: (actuelle: Tenue) => Tenue): Promise<void> => {
    fermer();
    try {
      const actuelle = tenueDuServeur(await call<unknown>("get_mon_gaulois"));
      const enregistree = actuelle && tenueDuServeur(await call<unknown>("enregistrer_mon_gaulois", { p_tenue: avec(actuelle) }));
      if (!enregistree) throw new ServerError("network");
      window.dispatchEvent(new CustomEvent("gal:gaulois-enregistre", { detail: { tenue: enregistree } }));
      setMessage({ texte: `Votre Gaulois porte « ${nom} ».`, bon: true });
    } catch (e) {
      setMessage({ texte: messageDuRefus(e), bon: false });
    }
  };
  const objet = recu?.recu.objet ?? null;
  const nomDeLObjet = objet ? (OBJETS[objet.emplacement][objet.objet]?.nom ?? "Objet") : "";
  const choisi = choix ? modeleParId(choix.id) : null;
  const [avant] = boostersDAvant(s);

  return (
    <>
      <p class={message ? `pj-message ${message.bon ? "form-success" : "form-problem"}` : "sr-only"} role="status" data-testid="semaine-message">
        {message?.texte}
      </p>
      <RouteDeLaSemaine s={s} tenue={tenue} devoiler={devoiler} occupe={occupe} avant={avant} onOuvrir={(b) => void ouvrir(b)} onChoisir={(id) => setChoix({ id, fait: false })} />

      {recu && objet && (
        <FenetreDuBooster titre={recu.revele ? (objet.double ? "Un double" : nomDeLObjet) : "Booster surprise"} etape={recu.revele ? "revele" : "ouvre"} occupe={!recu.revele} scene onFermer={fermer} testid="semaine-booster">
          <OuvertureDuBooster
            sorte="surprise"
            carte={recu.carte}
            revelee={recu.revele}
            onRevelee={() => setRecu((r) => (r ? { ...r, revele: true } : r))}
            carteFinale={<CarteDeCosmetique nom={nomDeLObjet} rarete={objet.rarete} dessin={vignetteDeLObjet(objet.emplacement, objet.objet)} cle={cleDeLObjet(objet.emplacement, objet.objet)} grande testid="semaine-recu" />}
          >
            {objet.double && <p class="bst-mot">Un double : vous l'aviez déjà. Il se fond à la forge ou se vend au marché.</p>}
            <div class="bst-actions">
              <BoutonDesBoosters t="Le porter" or onClick={() => void porter(nomDeLObjet, (t) => changerObjet(t, objet.emplacement, objet.objet))} testid="semaine-porter-objet" />
              <BoutonDesBoosters t="Fermer" onClick={fermer} testid="semaine-fermer" />
            </div>
          </OuvertureDuBooster>
        </FenetreDuBooster>
      )}
      {choix && choisi && (
        <FenetreDuBooster titre={choix.fait ? "Elle est à vous" : "Votre créature"} etape={choix.fait ? "fait" : "choix"} occupe={occupe} onFermer={choix.fait ? fermer : () => setChoix(null)} testid="semaine-choix">
          <div class="sg-choix">
            <CarteDeCosmetique {...carteDuModele(choisi)} grande testid="semaine-carte" />
            <Creature dessin={devoiler(tenue, choix.id, 1)} echelle={3} />
          </div>
          {!choix.fait && <p class="bst-mot">Une seule par saison, pour toujours.</p>}
          <div class="bst-actions">
            {choix.fait ? (
              <>
                <BoutonDesBoosters t="Le porter" or onClick={() => void porter(choisi.nom, (t) => tenueAvecModele(t, choix.id))} testid="semaine-porter" />
                <BoutonDesBoosters t="Plus tard" onClick={fermer} />
              </>
            ) : (
              <>
                <BoutonDesBoosters t="Choisir" or disabled={occupe} onClick={() => void choisir(choix.id)} testid="semaine-confirmer" />
                <BoutonDesBoosters t="Revenir" onClick={() => setChoix(null)} />
              </>
            )}
          </div>
        </FenetreDuBooster>
      )}
    </>
  );
}

function Creature({ dessin, echelle }: { dessin: DessinDuModele; echelle: number }) {
  return <Pixels largeur={dessin.largeur} hauteur={dessin.hauteur} cases={dessin.cases} echelle={echelle} class="sg-dessin" />;
}
