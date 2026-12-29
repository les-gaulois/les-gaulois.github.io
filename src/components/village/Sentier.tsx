import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, basePath, call } from "../../lib/compte/api";
import { Loading, Problem } from "../compte/common";
import { OBJETS, changerObjet, tenueDuServeur, vignetteDeLObjet, type RareteDObjet, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, type CarteDeScene } from "../../lib/jeu/boosters";
import { boosterDuPass, jourDuCalendrier, paveDeLaRoute, type RareteDuPass } from "../../lib/jeu/pass-forge";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import { objetsDeLaPochette } from "../../lib/village/boutique";
import type { MonSentier, ObjetPossede, PalierDuSentier, PalierReponse, PassDAvant, RareteDePalier, RefObjet } from "../../lib/village/contrat";
import { instant, lireAchat, lireBoutique, manque, objetPayant, points } from "../../lib/village/ecran-boutique";
import { etatsDuCalendrier, motDuJour, partDeLaBarre } from "../../lib/village/ecran-pass";
import {
  NOMS_DES_MISSIONS,
  apresLEtal,
  apresLePalier,
  apresLePalierDAvant,
  avancee,
  avantLeCadeau,
  casesDuCalendrier,
  jourEnMots,
  lireMonSentier,
  lirePalierPris,
  lirePassDAvant,
  messageDuRefusDuSentier,
  motPas,
  paliersAPrendre,
  partDuDefi,
  pasDeLaMission,
  raisonEtalFerme,
} from "../../lib/village/sentier";
import { sansCadre } from "../../lib/village/decor-banniere";
import { cleDeLObjet as fondDeLObjet } from "../../lib/village/fonds-objets";
import { Etiquette, Px } from "../jeu/Pixels";
import { useBannieres } from "./Bannieres";
import { DialogueAchat, type Issue } from "./BoutiqueDialogue";
import { BoutonDuJeu, PrixDuJeu } from "./BoutiqueDuJeu";
import { Pixels, peindre } from "./BoutiquePixels";
import { feterLObjet, useJoie } from "./Cases";
import { DessinSurFond } from "./DessinSurFond";
import { ImageEnCases, imageEnCases } from "./ImageEnCases";
import InsigneDeSaison from "./InsigneDeSaison";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { RouteDuPass } from "./RouteDuPass";
import { DESSINS_DES_MISSIONS, type DessinDuSentier } from "./SentierDessins";

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

type EtatDuSentier = { kind: "lecture" } | { kind: "panne" } | { kind: "pret"; sentier: MonSentier };

/**
 * Le sentier du compte : sa lecture (`get_mon_sentier`, qui coche le jour de visite et valide les missions), un palier
 * pris (`prendre_palier`) et l'achat à l'étal (`acheter_a_l_etal`). `VillageApp` le lit dès que la page s'ouvre, et à
 * chaque retour sur son onglet : l'onglet dit ainsi combien d'objets attendent. Après un refus, il se relit.
 */
export function useSentier() {
  const [etat, setEtat] = useState<EtatDuSentier>({ kind: "lecture" });
  // La saison d'avant, tant que ses paliers se prennent encore (26 décembre 2026). Une panne, ou un serveur d'avant : rien.
  const [avant, setAvant] = useState<PassDAvant | null>(null);

  const lire = useCallback(async (discret = false): Promise<MonSentier | null> => {
    const sentier = await call<unknown>("get_mon_sentier").then(lireMonSentier, () => null);
    // Une relecture qui échoue garde ce qui est à l'écran : la panne ne se dit que si rien n'a encore été lu.
    if (sentier) setEtat({ kind: "pret", sentier });
    else if (!discret) setEtat((e) => (e.kind === "pret" ? e : { kind: "panne" }));
    if (sentier) void call<unknown>("get_pass_d_avant").then((r) => setAvant(lirePassDAvant(r)), () => undefined);
    return sentier;
  }, []);

  const prendre = useCallback(
    async (palier: number, dAvant = false): Promise<Issue<PalierReponse>> => {
      try {
        const recu = lirePalierPris(await call<unknown>(dAvant ? "prendre_palier_d_avant" : "prendre_palier", { p_palier: palier }));
        if (!recu) {
          void lire(true);
          return { ok: false, message: ILLISIBLE };
        }
        if (dAvant) setAvant((a) => apresLePalierDAvant(a, recu.palier));
        else setEtat((e) => (e.kind === "pret" ? { kind: "pret", sentier: apresLePalier(e.sentier, recu) } : e));
        return { ok: true, valeur: recu };
      } catch (e) {
        void lire(true);
        return { ok: false, message: messageDuRefusDuSentier(e instanceof ServerError ? e.code : "network") };
      }
    },
    [lire],
  );

  const acheter = useCallback(
    async (ref: RefObjet, prix: number): Promise<Issue<number>> => {
      try {
        const achat = lireAchat(await call<unknown>("acheter_a_l_etal", { p_emplacement: ref.emplacement, p_objet: ref.objet, p_prix_vu: prix }));
        if (!achat) {
          void lire(true);
          return { ok: false, message: ILLISIBLE };
        }
        setEtat((e) => (e.kind === "pret" ? { kind: "pret", sentier: apresLEtal(e.sentier, achat.solde) } : e));
        return { ok: true, valeur: achat.solde };
      } catch (e) {
        const fraiche = await lire(true);
        return { ok: false, message: messageDuRefusDuSentier(e instanceof ServerError ? e.code : "network", { manque: fraiche ? manque(fraiche.solde, prix) : null }) };
      }
    },
    [lire],
  );

  return { etat, avant, lire, prendre, acheter };
}

export type Sentier = ReturnType<typeof useSentier>;

/** Ce que l'onglet annonce : les objets des paliers atteints qui attendent d'être pris. */
export function objetsQuiAttendent(sentier: Sentier): number {
  return sentier.etat.kind === "pret" ? paliersAPrendre(sentier.etat.sentier) + (sentier.avant?.a_prendre.length ?? 0) : 0;
}

/** Un dessin du sentier, à un nombre entier de pixels par case. */
function Dessin({ dessin, echelle, class: classe = "" }: { dessin: DessinDuSentier; echelle: number; class?: string }) {
  return <Pixels largeur={dessin.largeur} hauteur={dessin.hauteur} cases={dessin.cases} echelle={echelle} class={classe} />;
}

/** Le booster d'un palier, en image (dessin de Claude Fable 5.2) : gardé une fois par rareté. */
const planchesDesBoosters = new Map<RareteDuPass, ReturnType<typeof boosterDuPass>>();
export function planche(rarete: RareteDuPass): ReturnType<typeof boosterDuPass> {
  let p = planchesDesBoosters.get(rarete);
  if (!p) planchesDesBoosters.set(rarete, (p = boosterDuPass(rarete)));
  return p;
}
export function BoosterDuPalier({ rarete, classe = "" }: { rarete: RareteDuPass; classe?: string }) {
  return <ImageEnCases cle={`pass-booster|${rarete}`} dessin={() => planche(rarete)} classe={`pj-booster ${classe}`} />;
}


/**
 * Le décor de la piste : la bannière que le membre montre sur /gaulois, sans son cadre, étirée derrière la route. Décorative :
 * son nom est écrit dans la bulle. Le voile qui porte la route prend la teinte sombre de la bannière.
 */
export function Decor({ decor }: { decor: DessinDuSentier }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => peindre(toile.current, decor.largeur, decor.hauteur, decor.cases), [decor]);
  return (
    <>
      <canvas ref={toile} width={decor.largeur} height={decor.hauteur} class="pixels pj-fond" aria-hidden="true" data-testid="sentier-fond" />
      <span class="pj-voile" aria-hidden="true" />
    </>
  );
}

/** La teinte du voile : la couleur moyenne de la bannière, très assombrie, en « r, g, b ». */
export function teinteDuVoile(cases: readonly (string | null)[]): string {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const couleur of cases) {
    if (!couleur || !/^#[0-9a-f]{6}$/i.test(couleur)) continue;
    r += parseInt(couleur.slice(1, 3), 16);
    g += parseInt(couleur.slice(3, 5), 16);
    b += parseInt(couleur.slice(5, 7), 16);
    n++;
  }
  if (n === 0) return "10, 18, 48";
  return `${Math.round((r / n) * 0.22)}, ${Math.round((g / n) * 0.22)}, ${Math.round((b / n) * 0.3 + 14)}`;
}

/** Les missions du jour : une ligne par mission, son image, ses mots, où elle en est, ses XP. */
function Missions({ sentier }: { sentier: MonSentier }) {
  const faites = sentier.missions.filter((m) => m.gagnee).length;
  return (
    <section class="pp-bloc" aria-labelledby="sentier-missions-titre" data-testid="sentier-missions">
      <h4 id="sentier-missions-titre">
        <Px t="Missions du jour" couleur="creme" relief="cerne" />
        <span class="tnum">
          {faites} sur {sentier.missions.length}
        </span>
      </h4>
      <ul class="pp-missions">
        {sentier.missions.map((mission) => {
          const ou = avancee(mission);
          const gain = motPas(pasDeLaMission(mission.code, sentier.regles.mission));
          const image = DESSINS_DES_MISSIONS[mission.code];
          const part = mission.gagnee ? 1 : partDeLaBarre(mission.fait, mission.cible);
          return (
            <li key={mission.code} data-faite={mission.gagnee ? "" : undefined} style={`--part:${part}`} data-testid={`mission-${mission.code}`}>
              <span class="pp-mission-image" aria-hidden="true">
                <Dessin dessin={image} echelle={image.largeur > 20 ? 1 : 2} />
              </span>
              <b>{NOMS_DES_MISSIONS[mission.code]}</b>
              <span class="tnum">{mission.gagnee ? "Faite" : (ou ?? "À faire")}</span>
              <em>+{gain}</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Le défi du clan : la carte de France et l'étendard qui se remplissent d'or avec les points d'aujourd'hui. */
function Defi({ sentier }: { sentier: MonSentier }) {
  const defi = sentier.defi;
  if (!defi) return null;
  const rempli = defi.points >= defi.cible;
  const fait = partDuDefi(defi.points, defi.cible);
  const gain = motPas(sentier.regles.defi);
  const carte = `${basePath()}/openfront/france.webp`;
  return (
    <section class="pp-bloc pp-defi" aria-labelledby="sentier-defi-titre" data-testid="sentier-defi" data-rempli={rempli ? "" : undefined}>
      <h4 id="sentier-defi-titre">
        <Px t="Défi du clan" couleur="creme" relief="cerne" />
        <em>+{gain}</em>
      </h4>
      <div class="pp-defi-corps">
        {/* La carte de France du jeu (OpenFront, CC BY-SA 4.0) se colore à la part faite du défi : décorative. */}
        <div class="sentier-gaule pp-gaule" style={`--part:${fait}%;--carte:url(${carte})`} aria-hidden="true">
          <img src={carte} alt="" width="606" height="606" loading="lazy" decoding="async" />
          <span class="sentier-gaule-prise" />
        </div>
        <div>
          <p class="pp-chiffre">
            <Px t={points(defi.points)} couleur="or" relief="cerne" dit={`${points(defi.points)} sur ${defi.cible} points rapportés au clan aujourd'hui`} />
            <span aria-hidden="true">sur {defi.cible} points</span>
          </p>
          <span class="pp-barre" style={`--part:${fait / 100}`} aria-hidden="true" />
          <p data-testid="sentier-defi-regle">{defi.gagne ? "Gagné, bravo à tous." : rempli ? "Rempli. Joue une partie du clan pour le recevoir." : defi.joue ? "Tu en es : chaque point compte." : "Joue une partie du clan pour en être."}</p>
        </div>
      </div>
    </section>
  );
}

/** La présence : une petite page de calendrier par jour de visite, la dernière porte le cadeau. */
function Calendrier({ sentier }: { sentier: MonSentier }) {
  const { cochees, cases } = casesDuCalendrier(sentier.visites, sentier.regles.tous_les);
  const avant = avantLeCadeau(sentier.visites, sentier.regles.tous_les);
  const cadeau = motPas(sentier.regles.semaine);
  const etats = etatsDuCalendrier(cochees, cases);
  const resume = `${cochees} ${cochees > 1 ? "jours" : "jour"} de visite sur ${cases}`;
  return (
    <section class="pp-bloc" aria-labelledby="sentier-calendrier-titre" data-testid="sentier-calendrier">
      <h4 id="sentier-calendrier-titre">
        <Px t="Présence" couleur="creme" relief="cerne" />
        <em>+{motPas(sentier.regles.visite)} par jour</em>
      </h4>
      <ol class="pp-jours" aria-label={resume}>
        {etats.map((etat, i) => (
          <li key={i} data-etat={etat}>
            <ImageEnCases cle={`pass-jour|${i + 1}|${etat}`} dessin={() => jourDuCalendrier(i + 1, etat)} echelle={2} classe="pj-jour" />
            <span class="sr-only">{motDuJour(i + 1, etat, cadeau)}</span>
          </li>
        ))}
      </ol>
      <p data-testid="sentier-prochain">{avant > 0 ? `Encore ${avant} ${avant > 1 ? "jours" : "jour"} avant le cadeau : ${cadeau}. Un jour manqué ne retire rien.` : `Le cadeau de ${cadeau} est gagné.`}</p>
    </section>
  );
}

/** L'étal du jour : un objet moins cher aujourd'hui, sur sa vraie carte. */
function Etal({ sentier, onAcheter }: { sentier: MonSentier; onAcheter: () => void }) {
  const etal = sentier.etal;
  const ref = etal ? objetPayant(etal.emplacement, etal.objet) : null;
  if (!etal || !ref) return null;
  const raison = raisonEtalFerme(sentier, etal);
  return (
    <section class="pp-bloc pp-etal" aria-labelledby="sentier-etal-titre" data-testid="sentier-etal">
      <CarteDeCosmetique nom={ref.fiche.nom} rarete={ref.fiche.rarete} cle={fondDeLObjet(ref.emplacement, ref.objet)} dessin={vignetteDeLObjet(ref.emplacement, ref.objet)} sansBoite />
      <div>
        <h4 id="sentier-etal-titre">
          <Px t="Étal du jour" couleur="creme" relief="cerne" />
        </h4>
        <Etiquette t={`-${sentier.regles.remise} %`} ton="rouge" dit={`${sentier.regles.remise} % moins cher`} />
        <PrixDuJeu valeur={etal.prix} classe="pj-prix" />
        {raison ? (
          <p data-testid="sentier-etal-raison">{raison}</p>
        ) : (
          <BoutonDuJeu t="Acheter" dit={`Acheter ${ref.fiche.nom}`} onClick={onAcheter} testid="sentier-etal-acheter" />
        )}
      </div>
    </section>
  );
}

/** Le Gaulois du membre, debout sur la route à son palier. Décoratif : le palier atteint est écrit dans la saison. */
export function Moi({ gaulois }: { gaulois: DessinDuSentier | null }) {
  // Il saute de joie quand un palier vient d'être pris (la fenêtre du booster se ferme).
  const moi = useRef<HTMLSpanElement>(null);
  useJoie(moi, moi);
  return (
    <span ref={moi} class="pj-moi sentier-moi" aria-hidden="true">
      <Etiquette t="Vous" ton="rouge" classe="pj-moi-mot" />
      {gaulois && <Dessin dessin={gaulois} echelle={2} />}
    </span>
  );
}

/**
 * Une vignette d'objet, à un nombre entier de pixels par case pour tenir dans `place` pixels. `surSonFond` : posée sur son
 * fond d'objet, qui remplit la place de l'image de la case.
 */
export function Vignette({ refObjet, place, surSonFond = false }: { refObjet: RefObjet; place: number; surSonFond?: boolean }) {
  const vignette = vignetteDeLObjet(refObjet.emplacement, refObjet.objet);
  if (!vignette) return null;
  const fond = surSonFond ? fondDeLObjet(refObjet.emplacement, refObjet.objet) : null;
  return <DessinSurFond dessin={vignette} fond={fond} rarete={OBJETS[refObjet.emplacement][refObjet.objet]?.rarete ?? null} place={place} maximum={2} class="case-dessin" />;
}


const NOMBRES = new Map<RareteDePalier, number>();
/** Combien d'objets payants compte une rareté : ce que dit le bouton de l'album. Compté une fois par rareté. */
export function nombreDObjets(rarete: RareteDePalier): number {
  let n = NOMBRES.get(rarete);
  if (n === undefined) NOMBRES.set(rarete, (n = objetsDeLaPochette(rarete).length));
  return n;
}


/** Le palier qui vient d'être pris, et son booster qui s'ouvre. */
type Ouverture = { recu: PalierReponse; carte: CarteDeScene; revele: boolean };

/**
 * « Le pass » de « Mon Gaulois » (`#sentier`) : le sentier du 16 novembre 2026 (« un peu comme un passe de combat »), dont
 * le pilote a choisi le dessin sur maquettes (la bannière du membre pour seul décor, une route de pavés en pixels, une
 * pochette à album par palier, devenue un booster, la piste repliée sur dix paliers), habillé avec le kit du jeu le
 * 21 novembre 2026 (dessins de Claude Fable 5.2, `src/lib/jeu/pass-forge.ts`, feuille `20-jeu-pass-forge.css`).
 *
 * En haut, la saison et ses XP, à côté de la récompense de fin de saison (l'objet légendaire de saison et l'insigne). Puis la
 * route : une dalle numérotée par palier, le Gaulois du membre debout sur la sienne, et sous chaque dalle la récompense en
 * case claire à la couleur de sa rareté : un booster dont l'album s'ouvre au survol, l'objet de la saison au dernier palier,
 * l'objet reçu une fois pris. Un palier atteint s'ouvre par l'animation des boosters, le serveur ayant tiré d'abord. Puis
 * « Aujourd'hui » : les missions en cartes à icône, la présence en petit calendrier dessiné, le défi du clan en étendard qui
 * se remplit, l'étal du jour. Tout vient du serveur : l'écran ne compte aucun XP. Rien n'est du temps réel : l'heure du
 * dernier relevé des parties est écrite.
 */
export default function LeSentier({ sentier: s, enTete }: { sentier: Sentier; enTete?: (tenue: Tenue | null) => readonly { id: string; mot: string; /** Les gains qui attendent là. */ attend: number; contenu: ComponentChildren }[] }) {
  const [etal, setEtal] = useState(false);
  // La route, ou un des chemins d'à côté (la semaine du guerrier, les premiers pas) : un seul à l'écran.
  const [vue, setVue] = useState("route");
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [probleme, setProbleme] = useState<string | null>(null);
  const [reussite, setReussite] = useState<string | null>(null);
  const [tenue, setTenue] = useState<Tenue | null>(null);
  const [inventaire, setInventaire] = useState<ObjetPossede[] | null>(null);
  // La bannière du membre, son Gaulois et ce qu'il possède ne sont que de l'habillage : une panne les laisse de côté, le
  // pass se lit quand même.
  const bannieres = useBannieres({ leger: true });
  const lireLesBannieres = bannieres.lire;
  const lireLInventaire = useCallback(async (): Promise<void> => {
    const boutique = await call<unknown>("get_ma_boutique").then(lireBoutique, () => null);
    if (boutique) setInventaire(boutique.inventaire);
  }, []);
  useEffect(() => {
    void lireLesBannieres();
    void lireLInventaire();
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
  }, [lireLesBannieres, lireLInventaire]);

  const lib = bannieres.etat.kind === "pret" ? bannieres.etat.lib : null;
  const portee = bannieres.etat.kind === "pret" ? bannieres.etat.mes.porte : null;
  const banniere = lib && portee ? lib.banniereParId(portee) : null;
  const decor = useMemo(() => {
    const scene = lib && portee ? lib.vignetteDeLaBanniere(portee) : null;
    return scene ? sansCadre(scene) : null;
  }, [lib, portee]);

  if (s.etat.kind === "lecture") return <Loading label="Lecture du pass…" />;
  if (s.etat.kind === "panne") return <Problem message="Le pass ne répond pas pour l'instant." onRetry={() => void s.lire()} />;
  const sentier = s.etat.sentier;
  const saison = sentier.saison;
  // Le Gaulois se tient sur le dernier palier atteint ; avant le premier, au bord de la route.
  const insigneObtenu = saison ? sentier.insignes?.find((i) => i.saison === saison.id) : undefined;
  // La route en pixels : ses deux motifs, gris et doré, posés en fond par la feuille de style.
  const paveGris = imageEnCases("pass-pave|gris", () => paveDeLaRoute(false));
  const paveOr = imageEnCases("pass-pave|or", () => paveDeLaRoute(true));
  const route = `--pj-pave-gris:${paveGris.url};--pj-pave-or:${paveOr.url};--pj-pave-w:${paveGris.largeur};--pj-pave-h:${paveGris.hauteur}`;

  const prendre = async (palier: Pick<PalierDuSentier, "palier">, dAvant = false) => {
    // Dans le clic : sinon certains navigateurs gardent la scène du booster muette.
    reveillerLeSon();
    setOccupe(true);
    setProbleme(null);
    setReussite(null);
    const issue = await s.prendre(palier.palier, dAvant);
    setOccupe(false);
    if (issue.ok) {
      const recu = issue.valeur;
      const fiche = objetPayant(recu.objet.emplacement, recu.objet.objet);
      setOuverture({ recu, carte: carteDeRarete(fiche?.fiche.nom ?? "Objet", recu.objet.rarete, vignetteDeLObjet(recu.objet.emplacement, recu.objet.objet), { cle: fondDeLObjet(recu.objet.emplacement, recu.objet.objet) }), revele: false });
      void lireLInventaire();
    } else setProbleme(issue.message);
  };

  const fermerLOuverture = () => {
    const vue = ouverture;
    setOuverture(null);
    // Le Gaulois de la route saute de joie, une fois la fenêtre fermée, pour chaque palier.
    if (vue?.revele) feterLObjet(vue.recu.objet.rarete as RareteDObjet, true);
  };

  /** Comme à la boutique : la tenue enregistrée est relue, l'objet y prend sa place, et le serveur vérifie qu'il est au compte. */
  const porter = async (ref: RefObjet) => {
    fermerLOuverture();
    setEtal(false);
    setProbleme(null);
    try {
      const actuelle = tenueDuServeur(await call<unknown>("get_mon_gaulois"));
      if (!actuelle) throw new ServerError("network");
      const enregistree = tenueDuServeur(await call<unknown>("enregistrer_mon_gaulois", { p_tenue: changerObjet(actuelle, ref.emplacement, ref.objet) }));
      if (!enregistree) throw new ServerError("network");
      window.dispatchEvent(new CustomEvent("gal:gaulois-enregistre", { detail: { tenue: enregistree } }));
      setReussite(`Votre Gaulois porte « ${OBJETS[ref.emplacement][ref.objet]?.nom ?? "cet objet"} ».`);
    } catch (e) {
      setProbleme(e instanceof ServerError ? e.message : "Le serveur ne répond pas. Réessayez.");
    }
  };

  const recu = ouverture ? objetPayant(ouverture.recu.objet.emplacement, ouverture.recu.objet.objet) : null;
  const objetDeLEtal = sentier.etal ? objetPayant(sentier.etal.emplacement, sentier.etal.objet) : null;
  const rareteRecue = ouverture?.recu.objet.rarete;

  const chemins = enTete?.(tenue) ?? [];
  const ouvertAuSentier = chemins.find((c) => c.id === vue);
  const onglets = chemins.length > 0 && (
    <nav class="pp-onglets" aria-label="Le pass">
      {[{ id: "route", mot: "La route", attend: 0 }, ...chemins].map((c) => (
        <button key={c.id} type="button" aria-pressed={c.id === (ouvertAuSentier?.id ?? "route")} onClick={() => setVue(c.id)} data-testid={`pass-onglet-${c.id}`}>
          <Px t={c.mot} couleur={c.id === (ouvertAuSentier?.id ?? "route") ? "encre" : "creme"} />
          {c.attend > 0 && (
            <b class="tnum">
              {c.attend}
              <span class="sr-only"> à prendre</span>
            </b>
          )}
        </button>
      ))}
    </nav>
  );
  const pied = (
    <>
      <div class="pp-dock">
        {saison && sentier.missions.length > 0 && <Missions sentier={sentier} />}
        {saison && !saison.finie && <Calendrier sentier={sentier} />}
        {saison && <Defi sentier={sentier} />}
        <Etal sentier={sentier} onAcheter={() => setEtal(true)} />
      </div>
      <p class="pp-credit">
        {saison && !saison.finie && (
          <span data-testid="sentier-releve">Parties relevées toutes les 5 minutes environ{sentier.releve ? `, la dernière fois le ${instant(sentier.releve)}` : ""}.</span>
        )}
        {saison && sentier.defi && (
          <span>
            Carte de France : © OpenFront and Contributors,{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" rel="license noopener">
              CC BY-SA 4.0
            </a>{" "}
            (<a href={`${basePath()}/openfront/LISEZ-MOI.txt`}>source</a>).
          </span>
        )}
      </p>
    </>
  );
  return (
    <div class="pass-jeu" style={route} data-testid="sentier">
      {probleme && (
        <p class="form-problem pj-message" role="alert" data-testid="sentier-probleme">
          {probleme}
        </p>
      )}
      <p class="form-success pj-message" role="status" data-testid="sentier-reussite">
        {reussite}
      </p>

      {s.avant && (
        <section class="pj-avant jeu-panneau jeu-n9" aria-label={`Les boosters de la ${s.avant.nom.toLowerCase()}`} data-testid="pass-d-avant">
          <BoosterDuPalier rarete={s.avant.a_prendre[0]!.rarete} classe="pj-booster-mini" />
          <p class="pj-note">
            {s.avant.nom} : {s.avant.a_prendre.length} {s.avant.a_prendre.length > 1 ? "boosters" : "booster"} à ouvrir jusqu'au {jourEnMots(s.avant.prendre_jusqu_au)}.
          </p>
          <BoutonDuJeu
            t="Ouvrir"
            dit={`Ouvrir le booster du palier ${s.avant.a_prendre[0]!.palier} de la ${s.avant.nom.toLowerCase()}`}
            disabled={occupe}
            onClick={() => void prendre(s.avant!.a_prendre[0]!, true)}
            testid="pass-d-avant-ouvrir"
          />
        </section>
      )}

      {ouvertAuSentier ? (
        <section class="rp-cadre pp-cadre pp-autre" aria-label={ouvertAuSentier.mot} data-chemin={ouvertAuSentier.id}>
          {onglets}
          <div class="pp-chemin">{ouvertAuSentier.contenu}</div>
          {/* Les cartes des premiers pas prennent toute la hauteur : le pied les couperait. */}
          {ouvertAuSentier.id !== "pas" && pied}
        </section>
      ) : saison ? (
        <RouteDuPass onglets={onglets} sentier={sentier} tenue={tenue} decor={decor} banniere={banniere?.nom ?? null} occupe={occupe} inventaire={inventaire} insigne={!!insigneObtenu} onPrendre={(p) => void prendre(p)}>
          {pied}
        </RouteDuPass>
      ) : (
        <>
          {onglets}
          <p class="pj-note pj-hors-saison jeu-bulle jeu-n9" data-testid="sentier-hors-saison">
            Entre deux saisons : la prochaine n'a pas encore de date.
          </p>
          {pied}
        </>
      )}

      {ouverture && recu && rareteRecue && (
        <FenetreDuBooster
          titre={ouverture.revele ? (ouverture.recu.objet.double ? "Un double" : `Palier ${ouverture.recu.palier}`) : `Booster du palier ${ouverture.recu.palier}`}
          etape={ouverture.revele ? "revele" : "ouvre"}
          occupe={!ouverture.revele}
          scene
          onFermer={fermerLOuverture}
          testid="dialogue-palier"
        >
          <OuvertureDuBooster
            sorte="surprise"
            autre={{ paquet: planche(rareteRecue), nom: `Booster du palier ${ouverture.recu.palier}` }}
            carte={ouverture.carte}
            revelee={ouverture.revele}
            onRevelee={() => setOuverture((o) => (o ? { ...o, revele: true } : o))}
            carteFinale={
              <CarteDeCosmetique
                nom={recu.fiche.nom}
                rarete={rareteRecue}
                dessin={vignetteDeLObjet(ouverture.recu.objet.emplacement, ouverture.recu.objet.objet)}
                cle={fondDeLObjet(ouverture.recu.objet.emplacement, ouverture.recu.objet.objet)}
                grande
                testid="palier-recu"
              />
            }
          >
            {/* La carte dit tout (nom, rareté, effets) : dessous, l'insigne s'il y en a un et les boutons. */}
            <span hidden data-objet={`${ouverture.recu.objet.emplacement}/${ouverture.recu.objet.objet}`} />
            {ouverture.recu.insigne && (
              <p class="bst-mot pj-insigne-recu" data-testid="palier-insigne">
                <InsigneDeSaison saison={ouverture.recu.insigne.saison} echelle={2} />
                Et l'insigne de la {ouverture.recu.insigne.nom.toLowerCase()}.
              </p>
            )}
            {ouverture.recu.objet.double && <p class="bst-mot">Un double : vous l'aviez déjà. Il se fond à la forge ou se vend au marché.</p>}
            <div class="bst-actions">
              <BoutonDesBoosters t="Le porter" or onClick={() => void porter(ouverture.recu.objet)} testid="palier-porter" />
              <BoutonDesBoosters t="Fermer" onClick={fermerLOuverture} testid="palier-fermer" />
            </div>
          </OuvertureDuBooster>
        </FenetreDuBooster>
      )}
      {etal && sentier.etal && objetDeLEtal && (
        <DialogueAchat
          objet={objetDeLEtal.fiche}
          rarete={objetDeLEtal.fiche.rarete}
          vignette={vignetteDeLObjet(objetDeLEtal.emplacement, objetDeLEtal.objet)}
          fond={fondDeLObjet(objetDeLEtal.emplacement, objetDeLEtal.objet)}
          prix={sentier.etal.prix}
          solde={sentier.solde}
          acheter={async () => {
            const issue = await s.acheter({ emplacement: objetDeLEtal.emplacement, objet: objetDeLEtal.objet }, sentier.etal?.prix ?? 0);
            if (issue.ok) void lireLInventaire();
            return issue;
          }}
          onPorter={() => void porter({ emplacement: objetDeLEtal.emplacement, objet: objetDeLEtal.objet })}
          onFermer={() => setEtal(false)}
        />
      )}
    </div>
  );
}
