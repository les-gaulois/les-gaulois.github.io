import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR, OBJETS, TENUE_DE_DEPART, casesDuGaulois, changerObjet, tenueDuServeur, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, paquet, type CarteDeScene } from "../../lib/jeu/boosters";
import { cocheDeMission, dalleDuPalier, paveDeLaRoute, sceauDuPalier } from "../../lib/jeu/pass-forge";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import { rognerLeDessin } from "../../lib/village/album-pochette";
import type { PalierReponse } from "../../lib/village/contrat";
import { sansCadre } from "../../lib/village/decor-banniere";
import { cleDeLObjet } from "../../lib/village/fonds-objets";
import { COULEUR_SILHOUETTE, apercuDuModele, modeleParId, tenueAvecModele, type DessinDuModele } from "../../lib/village/modeles";
import { CASES_A_BOOSTER, CREATURES, JOKERS, JOURS, JOURS_DE_LA_SAISON, boosterDeLaCase, boostersDAvant, lireBoosterDeLaSemaine, lireSemaine, messageDeLaSemaine, motDeLaSemaine, type BoosterDeLaSemaine, type Semaine } from "../../lib/village/semaine";
import { Etiquette, Icone, Px } from "../jeu/Pixels";
import { useBannieres } from "./Bannieres";
import { BoutonDuJeu, Ruban } from "./BoutiqueDuJeu";
import { Pixels } from "./BoutiquePixels";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { ImageEnCases, imageEnCases } from "./ImageEnCases";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { Decor, Moi, teinteDuVoile } from "./Sentier";
import { carteDuModele } from "./cartes-des-choses";

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";
const JOURS_DE_LA_PISTE = Array.from({ length: JOURS }, (_, i) => i + 1);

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
 * jours gagnants dans la saison. Le serveur compte, tire et donne (`semaine.ts`). Dessins et classes du pass (`Sentier.tsx`),
 * habillage `39-jeu-semaine.css`.
 */
export default function LaSemaineDuGuerrier({ semaine: { semaine: s, lire }, tenue: donnee }: { semaine: ReturnType<typeof useSemaine>; tenue: Tenue | null }) {
  const [recu, setRecu] = useState<{ recu: PalierReponse; carte: CarteDeScene; revele: boolean } | null>(null);
  const [choix, setChoix] = useState<{ id: string; fait: boolean } | null>(null);
  const [message, setMessage] = useState<{ texte: string; bon: boolean } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const bannieres = useBannieres({ leger: true });
  const lireLesBannieres = bannieres.lire;
  const montree = s !== null;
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
  const tenue = donnee ?? TENUE_DE_DEPART;
  const gaulois = useMemo(() => rognerLeDessin({ largeur: GAULOIS_LARGEUR, hauteur: GAULOIS_HAUTEUR, cases: casesDuGaulois(tenue) }), [tenue]);
  const fait = s?.fait ?? null;
  const piste = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Sur téléphone, la route défile de côté : elle suit le Gaulois.
    const liste = piste.current;
    const case_ = liste?.children[Math.max(fait ?? 1, 1) - 1] as HTMLElement | undefined;
    if (liste && case_) liste.scrollTo({ left: case_.offsetLeft - (liste.clientWidth - case_.offsetWidth) / 2 });
  }, [fait]);
  if (!s) return null;

  const part = s.a_choisir ? 1 : Math.max(s.fait / JOURS, s.total / JOURS_DE_LA_SAISON);
  const ici = Math.max(s.fait, 1);
  const gris = imageEnCases("pass-pave|gris", () => paveDeLaRoute(false));
  const or = imageEnCases("pass-pave|or", () => paveDeLaRoute(true));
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
  const mot = motDeLaSemaine(s);
  const [avant] = boostersDAvant(s);

  return (
    <>
      <p class={message ? (message.bon ? "form-success" : "form-problem") : "sr-only"} role="status" data-testid="semaine-message">
        {message?.texte}
      </p>
      <div class="pass-jeu sg" style={`--pj-pave-gris:${gris.url};--pj-pave-or:${or.url};--pj-pave-w:${gris.largeur};--pj-pave-h:${gris.hauteur}`} data-testid="semaine">
        <section class="pj-scene jeu-panneau jeu-n9" data-banniere={decor ? "" : undefined} style={decor ? `--voile:${teinteDuVoile(decor.cases)}` : undefined} aria-labelledby="semaine-titre">
          <div class="pj-scene-dedans">
            {decor && <Decor decor={decor} />}
            <div class="sg-tete">
              <Ruban t="La semaine du guerrier" niveau={3} id="semaine-titre" />
              <Etiquette t={`${s.fait} sur ${JOURS}`} ton="or" dit={`${s.fait} ${s.fait > 1 ? "jours gagnants" : "jour gagnant"} sur ${JOURS}`} />
              <Etiquette t={`${s.jokers} ${s.jokers > 1 ? "jokers" : "joker"}`} ton={s.jokers > 0 ? "bleu" : "rouge"} dit={`${s.jokers} ${s.jokers > 1 ? "jokers" : "joker"} sur ${JOKERS}`} />
            </div>
            <ol class="pj-piste" aria-label="Les jours gagnants" ref={piste} tabIndex={0}>
              {JOURS_DE_LA_PISTE.map((n) => {
                const booster = CASES_A_BOOSTER.includes(n) || (n === JOURS && s.sept === "booster");
                const mien = booster ? boosterDeLaCase(s, n) : null;
                const atteint = n <= s.fait;
                const attend = atteint && (mien !== null || (n === JOURS && !booster && s.a_choisir));
                const etat = !atteint ? "a-venir" : attend ? "a-prendre" : "pris";
                return (
                  <li key={n} class="pj-pas" data-etat={etat} data-avec-moi="" style={`--fait:${n < s.fait ? 100 : n === s.fait ? 50 : 0}%`} data-testid={`semaine-${n}`}>
                    <span class="pj-dalle">
                      <ImageEnCases cle={`semaine-dalle|${n}|${etat}`} dessin={() => dalleDuPalier(n, etat === "a-venir" ? "gris" : etat === "pris" ? "dore" : "a-prendre", n === JOURS)} echelle={2} />
                      <span class="sr-only">Jour {n}</span>
                    </span>
                    {n === ici && (
                      <span class="pj-moi-place" data-depart={s.fait === 0 ? "" : undefined}>
                        <Moi gaulois={gaulois} />
                      </span>
                    )}
                    {/* Jours simples : la victoire à gagner. Cases 3 et 5 : le booster. Case 7 : la créature. */}
                    <div class="case pj-case" data-rarete={n === JOURS ? "commun" : undefined}>
                      <span class="case-image">
                        {booster ? (
                          <ImageEnCases cle="semaine-booster" dessin={() => paquet("surprise")} classe="pj-booster pj-sac" />
                        ) : n === JOURS ? (
                          <Creature dessin={devoiler(tenue, s.creature ?? "renard", s.creature ? 1 : part)} echelle={1} />
                        ) : (
                          <Icone nom="victoire" classe="sg-victoire" />
                        )}
                      </span>
                      <span class="sg-mot">
                        <Px t={booster ? "Booster" : n === JOURS ? "Créature" : "Victoire"} couleur="marine" dit={booster ? "Un booster surprise" : n === JOURS ? "Une créature au choix" : "Un jour gagnant"} />
                      </span>
                      {etat === "pris" ? (
                        <ImageEnCases cle={booster || n === JOURS ? "pass-sceau" : "pass-coche|true"} dessin={booster || n === JOURS ? sceauDuPalier : () => cocheDeMission(true)} echelle={2} classe={booster || n === JOURS ? "pj-sceau" : "sg-coche"} />
                      ) : mien ? (
                        <BoutonDuJeu t="Ouvrir" dit={`Ouvrir le booster du jour ${n}`} disabled={occupe} onClick={() => void ouvrir(mien)} classe="pj-prendre" testid={`semaine-ouvrir-${n}`} />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            <p class="sg-jour jeu-bulle jeu-n9" data-testid="semaine-mot">
              <Px t={mot} couleur="marine" plie dit={mot} />
            </p>
            {avant && (
              <div class="sg-avant jeu-bulle jeu-n9">
                <Px t="Un booster vous attend" couleur="marine" plie dit="Un booster gagné dans une série d'avant vous attend" />
                <BoutonDuJeu t="Ouvrir" dit="Ouvrir le booster d'une série d'avant" disabled={occupe} onClick={() => void ouvrir(avant)} testid="semaine-ouvrir-avant" />
              </div>
            )}

            {s.a_choisir || s.creature === null ? (
              <div class="sg-creatures">
                <h4 class="sg-sous-titre">
                  <Px t={s.a_choisir ? "Choisissez votre créature" : "Une des cinq au bout"} relief="ombre" dit={s.a_choisir ? "Choisissez votre créature" : "Une des cinq au bout"} />
                </h4>
                <ul>
                  {CREATURES.map((id) => {
                    const m = modeleParId(id)!;
                    return (
                      <li key={id} class="sg-creature jeu-bulle jeu-n9" data-prete={s.a_choisir ? "" : undefined}>
                        <Creature dessin={devoiler(tenue, id, part)} echelle={2} />
                        <Px t={id === "loup" ? "Loup-garou" : m.nom} couleur="marine" dit={m.nom} />
                        {s.possedes.includes(id) ? <Px t="À vous" couleur="doux" dit="À vous" /> : s.a_choisir && <BoutonDuJeu t="Choisir" dit={`Choisir : ${m.nom}`} onClick={() => setChoix({ id, fait: false })} testid={`semaine-choisir-${id}`} />}
                      </li>
                    );
                  })}
                </ul>
                {!s.a_choisir && (
                  <div class="sg-lent jeu-bulle jeu-n9">
                    <Px t={`Ou ${JOURS_DE_LA_SAISON} jours gagnants dans la saison`} couleur="marine" plie dit={`Ou ${JOURS_DE_LA_SAISON} jours gagnants dans la saison : ${s.total} sur ${JOURS_DE_LA_SAISON}`} />
                    <span class="jeu-tube jeu-n9 pj-tube" aria-hidden="true">
                      <span class={`jeu-plein jeu-n9 jeu-plein-or ${s.total === 0 ? "jeu-plein-vide" : ""}`} style={`--part:${Math.min(1, s.total / JOURS_DE_LA_SAISON)}`} />
                      <span class="jeu-crans" />
                      <Px t={`${s.total} / ${JOURS_DE_LA_SAISON}`} couleur="creme" relief="cerne" taille="petite" muet />
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p class="sg-jour jeu-bulle jeu-n9">
                <Px t="Créature de la saison choisie" couleur="marine" plie dit={`Créature de la saison : ${modeleParId(s.creature)?.nom ?? ""}`} />
              </p>
            )}
          </div>
        </section>
      </div>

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
