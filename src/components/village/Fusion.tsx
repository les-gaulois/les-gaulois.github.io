import type { Tenue } from "../../lib/gaulois";
import { ForgeEnScene } from "./ForgeEnScene";
import { Vignette } from "./Sentier";
import { useEffect, useRef, useState } from "preact/hooks";
import { ServerError, basePath, call } from "../../lib/compte/api";
import { errorMessage } from "../../lib/compte/errors";
import { OBJETS, ORDRE_RARETES, RARETES, vignetteDeLObjet, type Objet, type Rarete } from "../../lib/gaulois";
import { placeDuCreuset, plusDuCreuset } from "../../lib/jeu/pass-forge";
import { arreterLaCoulee, sonDuCreuset } from "../../lib/jeu/sons-de-la-forge";
import type { FusionDeLaForge, FusionReponse, MaForge, ObjetAFondre } from "../../lib/village/contrat";
import { exemplaires } from "../../lib/village/ecran-boutique";
import { cleDeLObjet, nomDeLObjet } from "../../lib/village/ecran-forge";
import { cleDeLObjet as fondDeLObjet } from "../../lib/village/fonds-objets";
import { lireFusionReponse } from "../../lib/village/forge";
import {
  RARETES_A_FONDRE,
  creusetAJour,
  creusetPlein,
  dansLeCreuset,
  demandeDeFusion,
  libresParRarete,
  messageDeLaFusion,
  objetsDeLaRarete,
  poserOuRecommencer,
  rareteDeDepart,
  rareteDuCreuset,
  rareteSuivante,
  regleDeLaRarete,
  recommenceLeCreuset,
  refusDeLaPose,
  reprendre,
  type Creuset,
} from "../../lib/village/fusion";
import { echelleEntiere } from "../../lib/village/vestiaire-rayons";
import { PetiteIcone, Px } from "../jeu/Pixels";
import type { Issue } from "./BoutiqueDialogue";
import { MarqueDeRarete, Pixels } from "./BoutiquePixels";
import { Ruban } from "./BoutiqueDuJeu";
import { preparerLeSon, useSonDuJeu } from "./Carillon";
import { DefileDesObjets, type ObjetDuDefile } from "./DefileDesObjets";
import { imageEnCases } from "./ImageEnCases";
import { BoutonDesBoosters, FenetreDuBooster, RareteEnPixels, RefusDuBooster, ResultatDuBooster } from "./KitDesBoosters";
import { Moule, type DessinDuMoule } from "./Moule";

/**
 * La fusion, premier atelier de « La forge » (demande du pilote, 16 novembre 2026) : le membre pose trois de ses objets
 * d'une même rareté dans le creuset, confirme, et reçoit un objet de la rareté suivante. Le serveur décide de tout
 * (`fusionner_objets`) : ce qui peut se fondre, le nombre d'objets et l'objet reçu viennent de lui. Le moule (`Moule.tsx`,
 * choix du pilote parmi dix animations d'essai) ne fait que montrer ce qu'il a déjà tiré : son creux a la forme de l'objet
 * reçu. Il ne s'anime pas quand les animations sont coupées. Habillée avec le kit du jeu le 21 novembre 2026 (places du
 * creuset et sons de la forge de Claude Fable 5.2, `pass-forge.ts`, `sons-de-la-forge.ts`).
 */

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

/** Le dessin d'un objet, à la taille d'une case. */
function Dessin({ objet, place = 80 }: { objet: ObjetAFondre; place?: number }) {
  const vignette = vignetteDeLObjet(objet.emplacement, objet.objet);
  return vignette ? <Pixels largeur={vignette.largeur} hauteur={vignette.hauteur} cases={vignette.cases} echelle={echelleEntiere(vignette.largeur, vignette.hauteur, place, 3)} class="case-dessin" /> : null;
}

/**
 * La confirmation, puis le moule et le résultat, dans une fenêtre du jeu. Fondre ne se rattrape pas : la fenêtre nomme ce
 * qui part avant de demander au serveur. Après un refus, il ne reste que ses mots et « Fermer ».
 */
function DialogueFusion({ creuset, suivante, fondre, onFermer }: { creuset: Creuset; suivante: Rarete; fondre: () => Promise<Issue<FusionReponse>>; onFermer: () => void }) {
  const [etape, setEtape] = useState<"confirmer" | "envoi" | "tourne" | "revele">("confirmer");
  const [refus, setRefus] = useState<string | null>(null);
  const [recu, setRecu] = useState<FusionReponse["recu"] | null>(null);
  const [moule, setMoule] = useState<DessinDuMoule | null>(null);
  const [passer, setPasser] = useState(false);
  const [son, basculerSon] = useSonDuJeu();
  // Ce que la fenêtre montre est ce qu'elle a vu en s'ouvrant : le creuset se vide derrière elle après la fusion.
  const [donnes] = useState(creuset);
  // La coulée se tait quand la fenêtre se ferme, même en plein moule.
  useEffect(() => () => arreterLaCoulee(), []);
  const envoyer = async () => {
    if (son) preparerLeSon();
    setEtape("envoi");
    setRefus(null);
    const issue = await fondre();
    if (issue.ok) {
      const tire = issue.valeur.recu;
      const vignette = vignetteDeLObjet(tire.emplacement, tire.objet);
      setRecu(tire);
      // Le creux du moule est le dessin de l'objet reçu. Sans dessin, pas de moule : le résultat s'écrit tout de suite.
      setMoule(vignette);
      setEtape(vignette ? "tourne" : "revele");
    } else {
      setRefus(issue.message);
      setEtape("confirmer");
    }
  };
  const ouverte = (etape === "tourne" || etape === "revele") && recu !== null;
  const titre = ouverte ? (etape === "revele" ? "Sorti de la forge" : "Le métal coule") : refus ? "Fusion impossible" : `Fondre ces ${donnes.length} objets ?`;
  return (
    <FenetreDuBooster titre={titre} etape={ouverte ? etape : refus ? "refus" : "confirmer"} occupe={etape === "envoi" || etape === "tourne"} scene={ouverte} onFermer={onFermer} testid="dialogue-fusion">
      {ouverte && recu ? (
        <div class="fj-fenetre fj-moule">
          {moule && <Moule dessin={moule} depuis={donnes[0]?.rarete ?? recu.rarete} vers={recu.rarete} passer={passer} son={son} onArrive={() => setEtape((e) => (e === "tourne" ? "revele" : e))} />}
          {etape === "tourne" ? (
            <div class="bst-outils fj-outils">
              <button
                type="button"
                class="jeu-btn jeu-btn-bleu jeu-n9"
                onClick={() => {
                  arreterLaCoulee();
                  setPasser(true);
                  setEtape("revele");
                }}
                data-testid="fusion-passer"
              >
                <Px t="Passer" couleur="creme" relief="cerne" dit="Passer : montrer l'objet tout de suite" />
              </button>
              <button type="button" class="jeu-btn jeu-btn-bleu jeu-btn-ic jeu-n9" aria-pressed={son} aria-label="Son" title={son ? "Couper le son" : "Remettre le son"}
                onClick={() => {
                  // Couper le son tait aussi la coulée déjà lancée.
                  if (son) arreterLaCoulee();
                  basculerSon();
                }}
                data-testid="fusion-son"
              >
                <PetiteIcone nom={son ? "son" : "muet"} />
              </button>
            </div>
          ) : (
            <>
              <ResultatDuBooster nom={nomDeLObjet(recu)} detail={<RareteEnPixels rarete={recu.rarete} />} double={recu.double} testid="fusion-recu">
                <span hidden data-objet={cleDeLObjet(recu)} />
              </ResultatDuBooster>
              {recu.double && (
                <p class="bst-mot" data-testid="fusion-double">
                  Vous l'aviez déjà : ce double se fond à son tour, ou se vend au marché.
                </p>
              )}
              <div class="bst-actions">
                <BoutonDesBoosters t="Fermer" or onClick={onFermer} testid="fusion-fermer" />
              </div>
            </>
          )}
        </div>
      ) : (
        <div class="fj-fenetre">
          {!refus && (
            <>
              <ul class="fusion-donnes fj-donnes" data-testid="fusion-donnes">
                {donnes.map((objet, i) => (
                  <li key={i} class="case fusion-donne" data-rarete={objet.rarete}>
                    <span class="case-image">
                      <Dessin objet={objet} place={64} />
                    </span>
                    <span class="case-nom">{nomDeLObjet(objet)}</span>
                  </li>
                ))}
              </ul>
              <p class="bst-mot">
                Ils sont fondus pour de bon. Vous recevez un objet <strong>{RARETES[suivante].nom}</strong>, tiré au hasard.
              </p>
            </>
          )}
          <RefusDuBooster message={refus} />
          <div class="bst-actions">
            {!refus && <BoutonDesBoosters t={etape === "envoi" ? "Fusion" : "Fondre"} dit={etape === "envoi" ? "Fusion en cours" : "Fondre"} or disabled={etape === "envoi"} onClick={() => void envoyer()} testid="fusion-confirmer" />}
            <BoutonDesBoosters t={refus ? "Fermer" : "Annuler"} disabled={etape === "envoi"} onClick={onFermer} testid="fusion-annuler" />
          </div>
        </div>
      )}
    </FenetreDuBooster>
  );
}

/** Les images du creuset, une par thème : la feuille montre la bonne (`20-jeu-pass-forge.css`). */
function imagesDuCreuset(): string {
  const place = (theme: "clair" | "sombre") => imageEnCases(`forge-place|${theme}`, () => placeDuCreuset(theme)).url;
  const plus = (theme: "clair" | "sombre") => imageEnCases(`forge-plus|${theme}`, () => plusDuCreuset(theme)).url;
  return `--fj-place:${place("clair")};--fj-place-sombre:${place("sombre")};--fj-plus:${plus("clair")};--fj-plus-sombre:${plus("sombre")}`;
}

/** Les mots d'un objet posé dans le creuset, sur sa carte : « Posé », « 2 posés ». */
const motDesPoses = (poses: number): string | null => (poses > 1 ? `${poses} posés` : poses === 1 ? "Posé" : null);

/** La carte d'un objet à fondre, dans le défilé : sa rareté, combien il en est posé, combien le membre en a. */
function carteAFondre(objet: ObjetAFondre, creuset: Creuset): ObjetDuDefile {
  const fiche: Objet = OBJETS[objet.emplacement][objet.objet] ?? { nom: nomDeLObjet(objet), dessin: null, couleurs: {}, rarete: objet.rarete, gratuit: false };
  return {
    id: cleDeLObjet(objet),
    objet: { ...fiche, nom: nomDeLObjet(objet), rarete: objet.rarete },
    vignette: vignetteDeLObjet(objet.emplacement, objet.objet),
    fond: fondDeLObjet(objet.emplacement, objet.objet),
    prix: null,
    // Un exemplaire porté ou gravé reste au membre : la carte dit combien se donnent.
    mot: objet.libres < objet.quantite ? `${objet.libres} libre${objet.libres > 1 ? "s" : ""} sur ${objet.quantite}` : exemplaires(objet.quantite),
    marque: motDesPoses(dansLeCreuset(creuset, objet)),
  };
}

/**
 * L'atelier de fusion : le creuset, puis tous les objets qui se fondent, en cartes qui défilent de gauche à droite (29
 * novembre 2026, demande du pilote : « je veux que les cosmétiques ressemblent à des cartes et qu'il y ait un défilement
 * de gauche à droite », sans les onglets des raretés). La rareté fondue est celle du creuset, ou, creuset vide, celle de la
 * carte du milieu ; poser un objet d'une autre rareté recommence le creuset, et l'écran le dit avant l'appui.
 */
export function Fusion({ fusion, tenue, onForge, onRelire }: { tenue: Tenue | null; fusion: FusionDeLaForge; onForge: (forge: MaForge) => void; onRelire: () => Promise<void> }) {
  const [milieu, setMilieu] = useState<string | null>(null);
  const [creuset, setCreuset] = useState<Creuset>([]);
  const [dialogue, setDialogue] = useState<Creuset | null>(null);
  const [annonce, setAnnonce] = useState("");

  const bouton = useRef<HTMLButtonElement>(null);
  // Le creuset vient de se remplir : le focus va au bouton plutôt que de se perdre.
  const rempli = creuset.length >= fusion.nombre;
  useEffect(() => {
    if (rempli && (document.activeElement === document.body || (document.activeElement instanceof HTMLButtonElement && document.activeElement.disabled))) bouton.current?.focus({ preventScroll: true });
  }, [rempli]);

  // La forge vient d'être relue : ce qui est posé doit encore valoir.
  useEffect(() => setCreuset((actuel) => creusetAJour(actuel, fusion)), [fusion]);

  // Tous les objets qui se fondent, rareté après rareté ; la bande s'ouvre sur la première rareté qui peut se fondre.
  const tous = RARETES_A_FONDRE.flatMap((r) => objetsDeLaRarete(fusion, r));
  const depart = rareteDeDepart(fusion);
  const auMilieu = tous.find((o) => cleDeLObjet(o) === milieu) ?? tous.find((o) => o.rarete === depart) ?? tous[0] ?? null;
  const rarete = rareteDuCreuset(creuset) ?? auMilieu?.rarete ?? null;
  const libres = libresParRarete(fusion);

  if (rarete === null) {
    return (
      <section class="fusion fj-panneau jeu-panneau jeu-n9" aria-labelledby="fusion-titre" data-testid="fusion">
        <Ruban t="La fusion" bleu id="fusion-titre" />
        <p class="forge-mot" data-testid="fusion-sans-objet">
          {regleDeLaRarete(ORDRE_RARETES[0]!, fusion.nombre)} Les objets des{" "}
          <a class="forge-lien" href={`${basePath()}/village#pochettes`}>
            boosters
          </a>{" "}
          et du marché se fondent ici.
        </p>
      </section>
    );
  }

  const suivante = rareteSuivante(rarete);
  const plein = creusetPlein(creuset, fusion);
  const manque = fusion.nombre - creuset.length;
  // Ce qui manque au creuset ; une rareté sans assez d'objets, le refus de la carte du milieu le dit, en la nommant.
  const raison = plein || libres[rarete] < fusion.nombre ? null : `Posez encore ${manque} ${manque > 1 ? "objets" : "objet"}.`;
  const refus = auMilieu ? refusDeLaPose(creuset, auMilieu, fusion) : null;
  const recommence = auMilieu !== null && refus === null && recommenceLeCreuset(creuset, auMilieu);

  const poserDansLeCreuset = (objet: ObjetAFondre): void => {
    if (refusDeLaPose(creuset, objet, fusion) !== null) return;
    if (recommenceLeCreuset(creuset, objet)) setAnnonce(`Le creuset recommence avec ${nomDeLObjet(objet)} : les objets posés sont repris.`);
    sonDuCreuset();
    setCreuset(poserOuRecommencer(creuset, objet, fusion));
  };

  const fondre = async (donnes: Creuset): Promise<Issue<FusionReponse>> => {
    try {
      const lue = lireFusionReponse(await call<unknown>("fusionner_objets", { p_objets: demandeDeFusion(donnes) }));
      if (!lue) return { ok: false, message: ILLISIBLE };
      onForge(lue.forge);
      setAnnonce(`Fusion faite : vous recevez ${nomDeLObjet(lue.recu)}, ${RARETES[lue.recu.rarete].nom}.`);
      return { ok: true, valeur: lue };
    } catch (e) {
      const code = e instanceof ServerError ? e.code : "network";
      // Après un refus, la forge est relue : ce qui se fond est ce que dit le serveur.
      await onRelire();
      return { ok: false, message: messageDeLaFusion(code) ?? errorMessage(code) };
    }
  };

  return (
    <section class="fusion" style={imagesDuCreuset()} aria-label="La fusion" data-testid="fusion">
      <ForgeEnScene tenue={tenue} objets={creuset} places={fusion.nombre} suivante={suivante}>
        <ol class="th-places" aria-label="Le creuset" data-testid="fusion-creuset">
          {Array.from({ length: fusion.nombre }, (_, place) => {
            const pose = creuset[place];
            return (
              <li key={place}>
                {pose ? (
                  <button
                    type="button"
                    title={`Reprendre ${nomDeLObjet(pose)}`}
                    aria-label={`${nomDeLObjet(pose)}, le reprendre`}
                    onClick={() => {
                      sonDuCreuset(true);
                      setCreuset(reprendre(creuset, place));
                    }}
                    data-testid="fusion-place"
                  />
                ) : (
                  <span class="sr-only" data-testid="fusion-place-vide">
                    Place vide
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {suivante && (
          <p class="th-donne" data-rarete={suivante} data-testid="fusion-suivante">
            <Px t={`${fusion.nombre} pour 1`} couleur="creme" relief="cerne" />
            <MarqueDeRarete rarete={suivante} />
            <span class="sr-only">objet au hasard</span>
          </p>
        )}
        <div class="th-action">
          <button ref={bouton} type="button" class="jeu-btn jeu-n9" disabled={!plein} aria-describedby={raison ? "fusion-raison" : undefined} onClick={() => setDialogue(creuset)} data-testid="fusion-fondre">
            <Px t={`Fondre ces ${fusion.nombre} objets`} couleur="encre" dit={`Fondre ces ${fusion.nombre} objets`} />
          </button>
          {raison && (
            <p id="fusion-raison" class="th-raison" data-testid="fusion-raison">
              {raison}
            </p>
          )}
        </div>
      </ForgeEnScene>

      {tous.length > 0 && auMilieu && (
        <DefileDesObjets
          objets={tous.map((o) => carteAFondre(o, creuset))}
          choisie={cleDeLObjet(auMilieu)}
          onChoisir={setMilieu}
          activerAuClic
          onActiver={(id) => {
            const objet = tous.find((o) => cleDeLObjet(o) === id);
            if (objet) poserDansLeCreuset(objet);
          }}
          label="Vos objets à fondre"
          testid="fusion-objets"
        >
          {/* Combien d'objets restent à fondre dans chaque rareté, et celle du creuset : d'un coup d'œil, sans tout faire défiler. */}
          <ul class="fj-regles" aria-label="Vos objets à fondre, par rareté">
            {RARETES_A_FONDRE.filter((r) => libres[r] > 0).map((r) => {
              const premier = tous.find((o) => o.rarete === r)!;
              return (
                <li key={r}>
                  <button type="button" data-rarete={r} data-prete={libres[r] >= fusion.nombre ? "" : undefined} aria-pressed={r === auMilieu.rarete} onClick={() => setMilieu(cleDeLObjet(premier))} data-testid={`fusion-rarete-${r}`}>
                    <span class="fj-gemme" aria-hidden="true">
                      <Vignette refObjet={premier} place={48} />
                    </span>
                    <Px t={RARETES[r].nom} couleur="creme" relief="cerne" />
                    <b class="tnum">
                      {libres[r]}
                      <span class="sr-only"> {libres[r] > 1 ? "objets" : "objet"} à fondre</span>
                    </b>
                  </button>
                </li>
              );
            })}
          </ul>
          {(refus ?? recommence) && (
            <p id="fusion-refus" class="forge-raison fj-raison fj-poser" data-testid="fusion-refus">
              {refus ?? `Poser celui-ci reprend les objets «${String.fromCharCode(0xa0)}${RARETES[rarete].nom}${String.fromCharCode(0xa0)}» du creuset.`}
            </p>
          )}
        </DefileDesObjets>
      )}

      {dialogue && suivante && <DialogueFusion creuset={dialogue} suivante={suivante} fondre={() => fondre(dialogue)} onFermer={() => setDialogue(null)} />}
      <p class="sr-only" role="status" data-testid="fusion-annonce">
        {annonce}
      </p>
    </section>
  );
}
