import { createContext } from "preact";
import { useContext, useEffect, useMemo, useRef } from "preact/hooks";
import { basePath } from "../../lib/compte/api";
import { motionAllowed } from "../../lib/fx/motion";
import { OBJETS, memeTenue, modeleDuGaulois, objetPorte, vignetteDeLObjet, type Emplacement, type Tenue, type Vignette } from "../../lib/gaulois";
import type { DecorDeBanniere } from "../../lib/village/decor-banniere";
import { decrireLApercu, vignetteDuFamilier } from "../../lib/village/ecran-familiers";
import type { Familier } from "../../lib/village/familiers";
import { NOMS_RAYONS, RAYON_CORPS, echelleEntiere, visageNu } from "../../lib/village/vestiaire-rayons";
import { tabKeyTarget } from "../../lib/onglets";
import {
  BANNIERE,
  CLES_DU_CORPS,
  ChoixDeLaBanniere,
  choixDuFamilier,
  FAMILIER,
  MessagesDuVestiaire,
  PanneDeLInventaire,
  RayonDesObjets,
  RayonDuCorps,
  avantLeGaulois,
  coupeDesTeintes,
  portrait,
  estUnRayon,
  useVestiaire,
  visageDuRayon,
  type LeVestiaire,
  type OngletDuVestiaire,
  type PartieDuCorps,
  type PastilleDuCorps,
} from "../compte/Vestiaire";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import { Icone, Px } from "../jeu/Pixels";
import { Pixels, peindre } from "./BoutiquePixels";
import { KIT_DU_DEFILE } from "./BoutiqueDuJeu";
import { useCarteDuJoueur } from "../jeu/MaCarte";
import { CarteAnimee } from "./CarteAnimee";
import { DefileDesFamiliers } from "./DefileDesFamiliers";
import { emplacementDe, jouerUneFois } from "./Essayage";

/**
 * Le vestiaire du jeu « Mon Gaulois » (`/village#gaulois`, 21 novembre 2026, maquette validée par le pilote) : le Gaulois du
 * membre en grand devant sa bannière, ses huit emplacements autour de lui, et à côté les cartes du rayon ouvert, qui
 * défilent de gauche à droite (29 novembre 2026, partout) : celle qu'un geste amène au milieu passe sur le Gaulois en
 * essai, et son emplacement brille. Le glisser d'une carte sur le Gaulois est parti avec les grilles de cartes.
 *
 * Les emplacements sont les onglets des rayons d'avant (mêmes identifiants, `vestiaire-rayon-<rayon>`), plus le familier et
 * la bannière, qui avaient chacun leur pli au-dessus des rayons. Tout le reste vient du vestiaire d'avant
 * (`useVestiaire` et ses pièces, `src/components/compte/Vestiaire.tsx`), sans rien en retirer : l'essai jusqu'à
 * l'enregistrement, « Au hasard », les couleurs, les Gaulois uniques, « Nouveau », « à vous », « essai », la collection
 * (« 12 sur 62 »), le défilé des bannières, et la création du Gaulois à l'inscription, où seuls ses
 * six premiers emplacements paraissent. La bourse n'y est plus : la barre du jeu la montre toujours.
 *
 * Depuis le 28 novembre 2026 (demande du pilote : le même défilé que les bannières, les cartes et les cadres), les objets
 * de la tête, du haut, du bas, des pieds et de l'arme défilent en grandes cartes (`DefileDesObjets.tsx`) : la carte du
 * milieu est ce que le Gaulois porte à l'écran, et celle qu'un geste y amène s'essaie sur lui, jusqu'à l'enregistrement.
 */

/**
 * Les emplacements autour du Gaulois : à sa gauche, de la tête aux pieds ; à sa droite, son corps, son arme, son familier
 * et sa bannière. C'est aussi l'ordre des onglets au clavier.
 */
const A_GAUCHE: readonly OngletDuVestiaire[] = ["tete", "haut", "bas", "pieds"];
const A_DROITE: readonly OngletDuVestiaire[] = [RAYON_CORPS, "arme", FAMILIER, BANNIERE];
const NOMS_ONGLETS: Readonly<Record<OngletDuVestiaire, string>> = { ...NOMS_RAYONS, [FAMILIER]: "Familier", [BANNIERE]: "Bannière" };
/**
 * L'icône de chaque emplacement, pâle, à la place de son nom écrit (29 novembre 2026, demande du pilote : « un petit logo
 * discret, faible opacité, clairement visible ») : elle remplit la case vide et disparaît dès qu'un cosmétique y est posé
 * (« je veux pas deux icônes dans la même case »).
 */
const ICONES_DES_EMPLACEMENTS: Readonly<Record<OngletDuVestiaire, NomDeGrandeIcone>> = {
  tete: "rayon-tete",
  haut: "rayon-haut",
  bas: "rayon-bas",
  pieds: "rayon-pieds",
  [RAYON_CORPS]: "trait-corps",
  arme: "rayon-arme",
  [FAMILIER]: "rayon-familier",
  [BANNIERE]: "rayon-banniere",
};
/** La place, en pixels, du dessin dans un emplacement : il s'y agrandit d'un nombre entier de fois. */
const PLACE_EMPLACEMENT = 72;

/** La tenue à l'écran, pour les têtes des parties du corps. */
const LaTenue = createContext<Tenue | null>(null);

/**
 * La tête du vrai Gaulois du membre, cadrée sur ce que règle la partie (28 décembre 2026, demande du pilote : « la tête d'un
 * vrai Gaulois ») : les cheveux de plus haut, les yeux ou la bouche de tout près.
 */
function teteDeLaPartie(partie: PartieDuCorps, tenue: Tenue): Vignette {
  const nu = visageNu(tenue);
  switch (partie) {
    case "corps":
      return portrait(tenue, 6, 48);
    case "peau":
      return portrait({ ...nu, cheveux: "aucun" }, 6, 28);
    case "cheveux":
      return portrait({ ...tenue, barbe: "aucune" }, 3, 32);
    case "couleur":
      return portrait({ ...tenue, cheveux: coupeDesTeintes(tenue) }, 2, 20);
    case "barbe":
      return portrait(tenue["barbe"] === "aucune" ? { ...tenue, barbe: "moustache" } : tenue, 12, 24);
    case "yeux":
      return portrait(nu, 11, 18);
    case "bouche":
      return portrait(nu, 18, 16);
    case "cicatrice":
      return portrait(tenue["cicatrice"] && tenue["cicatrice"] !== "aucune" ? nu : { ...nu, cicatrice: Object.keys(OBJETS.cicatrice).find((c) => c !== "aucune") ?? "aucune" }, 12, 18);
  }
}

/** Une partie du corps : une tuile avec la tête du Gaulois, son nom dessous, d'or quand elle est ouverte. */
function TuileDePartie({ partie, nom, choisie, choisir }: Parameters<PastilleDuCorps>[0]) {
  const tenue = useContext(LaTenue);
  const tete = useMemo(() => (tenue ? teteDeLaPartie(partie, tenue) : null), [partie, tenue]);
  return (
    <button type="button" class="vj-tete" aria-pressed={choisie} onClick={choisir} data-testid={`vestiaire-partie-${partie}`}>
      <span class="vj-tete-image" aria-hidden="true">
        {tete && <Pixels largeur={tete.largeur} hauteur={tete.hauteur} cases={tete.cases} echelle={Math.max(1, Math.floor(99 / tete.hauteur))} />}
      </span>
      <Px t={nom} couleur="creme" relief="cerne" />
    </button>
  );
}
const PastilleEnTete: PastilleDuCorps = (p) => <TuileDePartie {...p} />;

/** Ce que montre un emplacement : son dessin, la rareté de ce qu'il porte, et ce qu'il dit aux lecteurs d'écran. */
interface VueDEmplacement {
  id: OngletDuVestiaire;
  cote: "gauche" | "droite";
  dessin: Vignette | null;
  /** La bannière : un décor entier, posé en fond de l'emplacement. */
  decor: DecorDeBanniere | null;
  rarete: string | null;
  /** Le nom de ce qu'il porte, pour les lecteurs d'écran et la bulle du survol. */
  porte: string | null;
  /** La collection du rayon, « 12 sur 62 ». */
  mention: string | null;
  nouveau: boolean;
  essai: boolean;
}

/** Ce que montre chaque emplacement, d'après la tenue à l'écran, l'enregistrée, le familier et la bannière. */
function vueDe(v: LeVestiaire, id: OngletDuVestiaire): VueDEmplacement {
  const cote = A_GAUCHE.includes(id) ? "gauche" : "droite";
  const vide: VueDEmplacement = { id, cote, dessin: null, decor: null, rarete: null, porte: null, mention: null, nouveau: false, essai: false };
  const { tenue, enregistree } = v;
  if (id === RAYON_CORPS) {
    const modele = modeleDuGaulois(tenue);
    const essai = enregistree !== null && CLES_DU_CORPS.some((cle) => (tenue[cle] ?? "") !== (enregistree[cle] ?? ""));
    return { ...vide, dessin: visageDuRayon(tenue), rarete: modele?.rarete ?? null, porte: modele ? modele.nom : null, essai };
  }
  if (id === FAMILIER) {
    const montre = v.familiers.montre;
    return { ...vide, dessin: montre ? vignetteDuFamilier(montre) : null, rarete: montre?.rarete ?? null, porte: montre ? montre.nom : "aucun" };
  }
  if (id === BANNIERE) return { ...vide, decor: v.decor, porte: v.decor ? null : "le décor de son lieu" };
  if (!estUnRayon(id)) return vide;
  const objet = OBJETS[id][tenue[id] ?? ""];
  return {
    ...vide,
    dessin: vignetteDeLObjet(id, tenue[id] ?? "", tenue),
    rarete: objet?.rarete ?? null,
    porte: objet?.nom ?? null,
    mention: v.collection(id),
    nouveau: v.nouveauDans(id),
    essai: enregistree !== null && objetPorte(tenue, id) !== objetPorte(enregistree, id),
  };
}

/** Une bannière entière dans le petit cadre d'un emplacement : décorative, l'emplacement se nomme à côté. */
function FondDEmplacement({ decor }: { decor: DecorDeBanniere }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => peindre(toile.current, decor.largeur, decor.hauteur, decor.cases), [decor]);
  return <canvas ref={toile} width={decor.largeur} height={decor.hauteur} class="pixels vj-emplacement-fond" aria-hidden="true" />;
}

/**
 * Un emplacement à côté du Gaulois : ce qu'il y porte, en image, dans un cadre de la couleur de sa rareté. C'est l'onglet de
 * son rayon : il ouvre, sous le Gaulois, les cartes à lui mettre. Il dit « Nouveau » quand un objet du rayon vient
 * d'arriver, et son essai quand la tenue à l'écran y diffère de l'enregistrée. Les cartes lâchées sur le Gaulois volent
 * jusqu'à lui (`emplacementDe` d'Essayage.tsx, par son identifiant).
 */
function Emplacement({ vue, ouvert, onChoisir, onClavier }: { vue: VueDEmplacement; ouvert: boolean; onChoisir: () => void; onClavier: (e: KeyboardEvent) => void }) {
  const nom = NOMS_ONGLETS[vue.id];
  const mots = [vue.porte, vue.mention, vue.essai ? "en essai" : null].filter(Boolean).join(", ");
  return (
    <button
      type="button"
      role="tab"
      id={`vestiaire-rayon-${vue.id}`}
      class="vj-emplacement"
      data-emplacement={vue.id}
      data-cote={vue.cote}
      data-rarete={vue.rarete ?? "aucune"}
      data-essai={vue.essai ? "" : undefined}
      data-vide={vue.decor || vue.dessin ? undefined : ""}
      aria-selected={ouvert}
      aria-controls="vestiaire-panneau"
      tabIndex={ouvert ? 0 : -1}
      title={vue.porte ? `${nom} : ${vue.porte}` : nom}
      onClick={onChoisir}
      onKeyDown={onClavier}
      data-testid={`rayon-${vue.id}`}
    >
      <span class="vj-emplacement-image" aria-hidden="true">
        {vue.decor ? (
          <FondDEmplacement decor={vue.decor} />
        ) : vue.dessin ? (
          <Pixels largeur={vue.dessin.largeur} hauteur={vue.dessin.hauteur} cases={vue.dessin.cases} echelle={echelleEntiere(vue.dessin.largeur, vue.dessin.hauteur, PLACE_EMPLACEMENT, 4)} class="vj-emplacement-dessin" />
        ) : (
          <span class="case-rien" />
        )}
      </span>
      {/* Une seule image par case : l'icône pâle de l'emplacement, tant qu'il ne porte rien. */}
      {!vue.decor && !vue.dessin && <Icone nom={ICONES_DES_EMPLACEMENTS[vue.id]} classe="vj-emplacement-icone" />}
      <span class="sr-only">
        {nom}
        {mots ? ` : ${mots}` : ""}
      </span>
      {vue.nouveau && (
        <span class="vestiaire-rayon-marque" data-testid={`rayon-marque-${vue.id}`}>
          <span class="sr-only">, </span>Nouveau
        </span>
      )}
    </button>
  );
}

/**
 * L'image du vestiaire (29 novembre 2026, demande du pilote : « je veux que l'image applique le cadre et effets ») : la
 * vraie carte du membre, celle de « Ma carte », avec sa bannière, son cadre et sa finition, et le Gaulois et le familier en
 * essai. Elle remplace le Gaulois en grandes cases devant sa bannière, jugé trop pixélisé : la carte est dessinée plus fin.
 * Il saute une fois quand on l'habille, comme avant ; rien quand les animations sont coupées.
 */
function CarteDuVestiaire({ tenue, familier, actif }: { tenue: Tenue; familier: Familier | null; actif: boolean }) {
  const carte = useCarteDuJoueur(actif, 0);
  // Le contenu de la tenue, pas son objet : un essai qui la recompose sans rien changer ne redessine rien.
  const signature = Object.keys(tenue)
    .sort()
    .map((cle) => `${cle}=${tenue[cle] ?? ""}`)
    .join("|");
  const tenueVue = useMemo(() => tenue, [signature]);
  const fond = carte?.banniere ? `--banniere:url("${basePath()}/bannieres/${carte.banniere}.png")` : undefined;
  const racine = useRef<HTMLDivElement>(null);
  const dessine = useRef<string | null>(null);
  useEffect(() => {
    const avant = dessine.current;
    dessine.current = signature;
    if (avant === null || avant === signature || !motionAllowed()) return;
    const el = racine.current?.querySelector<HTMLElement>(".podium-carte-gaulois > canvas");
    if (!el) return;
    el.classList.remove("vj-saut");
    // Relire la mise en page relance le saut s'il tournait encore.
    void el.offsetWidth;
    el.classList.add("vj-saut");
    const fini = (): void => el.classList.remove("vj-saut");
    el.addEventListener("animationend", fini, { once: true });
    return () => el.removeEventListener("animationend", fini);
  }, [signature]);
  return (
    <div ref={racine} class="vj-image" role="img" aria-label={decrireLApercu(tenueVue, familier)} data-testid="vestiaire-carte">
      <CarteAnimee tenue={tenueVue} fond={fond} finition={carte?.finition ?? null} familier={familier} classe="vj-pleine" />
    </div>
  );
}

export default function VestiaireDuJeu({ actif }: { actif: boolean }) {
  const v = useVestiaire(actif);
  // Le familier et la bannière ne se montrent qu'à côté d'un Gaulois qui existe : rien pendant l'inscription.
  const ordre = [...A_GAUCHE, ...A_DROITE].filter((id) => v.existait || (id !== FAMILIER && id !== BANNIERE));
  const ouvert: OngletDuVestiaire = ordre.includes(v.rayon) ? v.rayon : RAYON_CORPS;

  const attente = avantLeGaulois(v);
  if (attente) return attente;

  const { enregistree, familiers } = v;
  // Un appui sur la carte du milieu enregistre la tenue qu'elle donne ; un geste ne fait qu'essayer. Rien à envoyer si elle
  // est déjà l'enregistrée, ni pendant un enregistrement, ni à la création du Gaulois, qui garde son bouton.
  const activer = (suite: Tenue): void => {
    if (!enregistree || v.occupe || memeTenue(suite, enregistree)) return;
    void v.enregistrer(suite);
  };
  const auClavier = (e: KeyboardEvent, index: number): void => {
    // Deux colonnes d'emplacements : les quatre flèches passent de l'un à l'autre, dans l'ordre des onglets.
    const suivant = ordre[tabKeyTarget(e.key, index, ordre.length, true) ?? tabKeyTarget(e.key, index, ordre.length, false) ?? -1];
    if (!suivant) return;
    e.preventDefault();
    v.setRayon(suivant);
    document.getElementById(`vestiaire-rayon-${suivant}`)?.focus();
  };
  const mention = estUnRayon(ouvert) ? v.collection(ouvert) : null;
  return (
    <LaTenue.Provider value={v.tenue}>
    <div class="vestiaire-jeu" data-testid="vestiaire">
      <div class="vj-haut">
        {/* La scène : la carte du membre, son Gaulois en essai, ses emplacements autour. */}
        <div class="vj-scene" data-testid="vestiaire-scene">
          <div class="vj-gaulois">
            <span class="vj-lueur" aria-hidden="true" />
            <CarteDuVestiaire tenue={v.tenue} familier={familiers.montre} actif={actif} />
            <span class="vj-socle" aria-hidden="true" />
          </div>
          <div class="vj-emplacements" role="tablist" aria-label="Les emplacements de votre Gaulois" data-testid="vestiaire-rayons">
            {ordre.map((id, index) => (
              <Emplacement key={id} vue={vueDe(v, id)} ouvert={id === ouvert} onChoisir={() => v.setRayon(id)} onClavier={(e) => auClavier(e, index)} />
            ))}
          </div>
        </div>
        {/* Plus de « Au hasard » ni d'« Enregistrer » (29 novembre 2026, demande du pilote) : un appui sur la carte du milieu
            enregistre. Seule la création du Gaulois garde son bouton. */}
        {!enregistree && (
          <div class="vj-actions">
            <button type="button" class="jeu-btn jeu-n9" disabled={v.occupe || !v.change} onClick={() => void v.enregistrer()} data-testid="vestiaire-enregistrer">
              <Px t={v.occupe ? "Enregistrement" : "Créer mon Gaulois"} couleur="encre" dit={v.occupe ? "Enregistrement…" : "Créer mon Gaulois"} />
            </button>
          </div>
        )}
        <div class="vj-messages">
          <MessagesDuVestiaire v={v} />
        </div>
      </div>
      <div id="vestiaire-panneau" class="vj-panneau" role="tabpanel" aria-labelledby={`vestiaire-rayon-${ouvert}`} data-onglet={ouvert}>
        {/* Le nom du rayon n'est plus redit en ruban (28 novembre 2026, demande du pilote) : l'onglet le dit déjà. */}
        {mention && (
          <div class="vj-entete">
            <Px t={mention} couleur="doux" classe="vj-mention" />
          </div>
        )}
        <PanneDeLInventaire v={v} />
        {/* Les cartes du rayon ouvert, qui défilent. */}
        <div class="vj-cartes">
          {ouvert === RAYON_CORPS && <RayonDuCorps v={v} pastille={PastilleEnTete} apresLEssai={() => jouerUneFois(emplacementDe(RAYON_CORPS), "vj-recoit", 700)} activer={activer} />}
          {ouvert === FAMILIER && v.existait && <DefileDesFamiliers {...choixDuFamilier(v)} />}
          {ouvert === BANNIERE && <ChoixDeLaBanniere v={v} actif={actif} kit={KIT_DU_DEFILE} />}
          {estUnRayon(ouvert) && ouvert !== RAYON_CORPS && <RayonDesObjets key={ouvert} v={v} emplacement={ouvert} apresLEssai={() => jouerUneFois(emplacementDe(ouvert), "vj-recoit", 700)} activer={activer} />}
        </div>
      </div>
    </div>
    </LaTenue.Provider>
  );
}
