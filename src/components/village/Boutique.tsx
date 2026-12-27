import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, basePath, call } from "../../lib/compte/api";
import { fmtInt } from "../../lib/format";
import { ADRESSE_VILLAGE, OBJETS, ORDRE_RARETES, RARETES, TENUE_DE_DEPART, changerObjet, tenueDuServeur, vignetteDeLObjet, type Emplacement, type Tenue } from "../../lib/gaulois";
import type { MesStateres } from "../../lib/stateres";
import {
  ANCRE_MARCHE,
  IMAGE_DU_RAYON_BANNIERE,
  IMAGE_DU_RAYON_CADRES,
  IMAGE_DU_RAYON_CARTES,
  IMAGE_DU_RAYON_UNIQUES,
  NOMS_RAYONS,
  RAYONS_BOUTIQUE,
  RAYON_BANNIERE,
  RAYON_CADRES,
  RAYON_CARTES,
  RAYON_POCHETTES,
  RAYON_UNIQUES,
  RAYONS_OBJETS,
  demandeLeMarche,
  essaiValide,
  estUnRayonDObjets,
  motsDesOffres,
  offreEssayee,
  offresParRayon,
  raisonDeLEssai,
  rangerLaBoutique,
  rayonDOuverture,
  type Essai,
  type RayonBoutique,
  type RayonOuvert,
  pochetteDemandeeUneFois,
  rayonDemandeUneFois,
} from "../../lib/village/boutique-rayons";
import type { MaBoutique, PochetteFamiliersReponse, PochetteGagnee, PochetteReponse, PochetteStateresReponse, RefDuMarche, RefObjet } from "../../lib/village/contrat";
import { lirePochettesGagnees } from "../../lib/village/loterie";
import { demandeLesBannieres } from "../../lib/village/ecran-bannieres";
import { avecUnExemplaire, lireAchat, lireBoutique, lirePochette, lireStateres, manque, messageDuRefus, objetPayant, prixDeLObjet, quantitePossedee, raisonBoutiqueFermee, stateres } from "../../lib/village/ecran-boutique";
import { ANCRE_FAMILIERS, demandeLesFamiliers, tailleDeLApercu } from "../../lib/village/ecran-familiers";
import { actionDeLEssai, essaiDuModeleValide } from "../../lib/village/ecran-modeles";
import {
  demandesAServir,
  demandesDesAutres,
  finDeLOffre,
  lireBoutique as lireBoutiqueDuMarche,
  lireMarche,
  meilleureDemande,
  mesDemandes,
  mesOffres,
  messageDuMarche,
  objetDuMarche,
  peutServir,
  raisonDeLOffre,
  raisonDeNePasDemander,
  type DemandeLisible,
  type DoubleLisible,
  type MarcheLu,
  type ObjetDuMarche,
  type OffreLisible,
  type PossedeLisible,
} from "../../lib/village/ecran-marche";
import { estEnRayon, lireTournante, motsDeLaCase, raisonHorsRayon, regleDeLaRotation, retourDe, type TournanteLue } from "../../lib/village/boutique-tournante";
import { boostersGagnesEnMots, pochetteDOuverture, type PochetteDeLEtal } from "../../lib/village/etal";
import { familierDe } from "../../lib/village/familiers";
import { cleDeLObjet as fondDeLObjet } from "../../lib/village/fonds-objets";
import { lireMaRevente, lireRevente, messageDeLaRevente, type MaRevente, type ObjetRevendable } from "../../lib/village/revente";
import { demandeLesModeles, messageDuRefusDesModeles, modeleParId, raisonDeLAchat, tenueAvecModele } from "../../lib/village/modeles";
import { TOUT, choisirFiltre, collectionDuRayon, motsDeLaCollection, type Filtre, type Filtres } from "../../lib/village/vestiaire-rayons";
import { Loading, Problem, Success, messageOf, useNow } from "../compte/common";
import { SectionDesBannieres, useDecorDuGaulois } from "./Bannieres";
import { Bourse } from "./Bourse";
import { DialogueAchat, PochetteGagneeIci, type Issue } from "./BoutiqueDialogue";
import { Pixels, Prix } from "./BoutiquePixels";
import { ApercuGaulois, BarreDesRayons, Case, useSceneCollee } from "./Cases";
import { useFamiliers } from "./Familiers";
import { CaseObjet, Prix as PrixDuMarche } from "./MarcheCase";
import { lireCroisement } from "../../lib/village/cours-du-marche";
import { useModeles } from "./Modeles";
import { DialogueAchat as DialogueOffre, DialogueChoixDemande, DialogueDemande, DialogueRevente, DialogueServir, DialogueVente } from "./MarcheDialogues";
import { DefileDesBoosters } from "./Etal";
import { BoutonDesBoosters, PaquetEnImage, StateresEnPixels } from "./KitDesBoosters";
import { DialoguePochette, Pochette } from "./Pochette";
import { DialoguePochetteBannieres, FicheDesBannieres } from "./PochetteBannieres";
import { DialogueFamiliers, PochetteFamiliers } from "./PochetteFamiliers";
import { DialogueCosmetique, FicheDesCosmetiques, useBoostersCosmetiques } from "./PochetteCosmetiques";
import { GENRE_DE_LA_SORTE, type GenreCosmetique } from "../../lib/village/boosters-cosmetiques";
import { DialogueStateres, PochetteStateres, usePochetteStateres } from "./PochetteStateres";
import { DefileDesObjets, type ObjetDuDefile } from "./DefileDesObjets";
import { SectionDesCadres } from "./Cadres";
import { SectionDesCartes } from "./Cartes";
import { DialogueAchatModele, DialogueModeles, EssaiDuModele, SectionDesModeles } from "./SectionModeles";
import { pochetteDeRarete } from "./SentierDessins";
import { CLE_DES_RAYONS_VUS, faireLePointDesRayons, noterLeRayonOuvert } from "../../lib/village/boutique-jeu";
import { BoutonDuJeu, ChoixDeRarete, KIT_DU_DEFILE, Lot, OngletsDesRayons, PrixDuJeu, RangeeDeLots, Ruban, SelectionDeLaSemaine, SousTitre } from "./BoutiqueDuJeu";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import { Icone, Px } from "../jeu/Pixels";
import { IconeDeRarete } from "./IconeDeRarete";

/** Le repère de forme d'une rareté, son icône (21 novembre 2026, à la place des losanges) : la même que sur les cases. */
function RepereDeRarete({ rarete }: { rarete: string }) {
  return (
    <span class="filtre-rang" aria-hidden="true">
      <IconeDeRarete rarete={rarete} />
    </span>
  );
}

/**
 * L'icône du kit de chaque rayon de la boutique (21 novembre 2026, demande du pilote : « dans la boutique il manque des
 * icônes », dessins de Claude Fable 5.2), au-dessus de son nom.
 */
const ICONES_DES_RAYONS: Readonly<Partial<Record<string, NomDeGrandeIcone>>> = {
  tete: "rayon-tete",
  haut: "rayon-haut",
  bas: "rayon-bas",
  pieds: "rayon-pieds",
  arme: "rayon-arme",
  banniere: "rayon-banniere",
  uniques: "rayon-uniques",
  cartes: "rayon-cartes",
  cadres: "rayon-cadres",
};

/** Un choix du filtre d'un rayon : son nom, et le nombre d'objets qu'il montre. Sans objet, il ne se choisit pas. */
function ChoixDeFiltre({ filtre, nom, nombre, choisi, onClick }: { filtre: Filtre; nom: string; nombre: number; choisi: boolean; onClick: () => void }) {
  return (
    <button type="button" class="chip filtre" data-rarete={filtre} aria-pressed={choisi} disabled={nombre === 0} onClick={onClick} data-testid={`filtre-${filtre}`}>
      {filtre !== "tout" && <RepereDeRarete rarete={filtre} />}
      {nom}
      <span class="filtre-nombre tnum">{nombre}</span>
      <span class="sr-only"> {nombre > 1 ? "objets" : "objet"}</span>
    </button>
  );
}

/**
 * L'offre d'un membre : la case de l'objet, qui s'essaie sur le Gaulois comme une case de la boutique, puis son prix, son
 * vendeur, sa fin et « Acheter ».
 */
function Offre({ offre, maintenant, essayee, occupe, onEssai, onAcheter }: { offre: OffreLisible; maintenant: Date; essayee: boolean; occupe: boolean; onEssai: () => void; onAcheter: () => void }) {
  return (
    <li class="marche-offre" data-testid="marche-offre">
      <button type="button" class="marche-offre-essai" aria-pressed={essayee} onClick={onEssai} data-testid="marche-offre-essai">
        <CaseObjet objet={offre} />
        {essayee ? (
          <span class="case-essai">
            <span class="sr-only">, en </span>essai
          </span>
        ) : (
          <span class="sr-only">, à essayer</span>
        )}
      </button>
      <PrixDuMarche valeur={offre.prix} class="marche-offre-prix" />
      <span class="marche-offre-vendeur">Vendu par {offre.vendeur}</span>
      <span class="marche-offre-fin">{finDeLOffre(offre.expire_le, maintenant)}</span>
      <button type="button" class="btn btn-ghost marche-offre-bouton" disabled={occupe} onClick={onAcheter} aria-label={`Acheter « ${offre.nom} », ${fmtInt(offre.prix)} statères`}>
        Acheter
      </button>
    </li>
  );
}

/** Une de ses propres offres : la case, le prix, la fin, et « Retirer ». */
function MonOffre({ offre, maintenant, occupe, onRetirer }: { offre: OffreLisible; maintenant: Date; occupe: boolean; onRetirer: () => void }) {
  return (
    <li class="marche-offre" data-testid="marche-mon-offre">
      <CaseObjet objet={offre} />
      <PrixDuMarche valeur={offre.prix} class="marche-offre-prix" />
      <span class="marche-offre-fin">{finDeLOffre(offre.expire_le, maintenant)}</span>
      <button type="button" class="btn btn-ghost marche-offre-bouton" disabled={occupe} onClick={onRetirer} aria-label={`Retirer « ${offre.nom} », ${fmtInt(offre.prix)} statères`}>
        Retirer
      </button>
    </li>
  );
}

/**
 * La demande d'un autre membre (19 novembre 2026) : la case de l'objet, son prix, qui la pose, sa fin, et « Vendre » si
 * l'inventaire a un exemplaire qui peut partir.
 */
function Demande({ demande, maintenant, servable, occupe, onServir }: { demande: DemandeLisible; maintenant: Date; servable: boolean; occupe: boolean; onServir: () => void }) {
  return (
    <li class="marche-offre" data-testid="marche-demande">
      <CaseObjet objet={demande} />
      <PrixDuMarche valeur={demande.prix} class="marche-offre-prix" />
      <span class="marche-offre-vendeur">Demandé par {demande.acheteur}</span>
      <span class="marche-offre-fin">{finDeLOffre(demande.expire_le, maintenant, "Demande finie")}</span>
      {servable && (
        <button type="button" class="btn btn-ghost marche-offre-bouton" disabled={occupe} onClick={onServir} aria-label={`Vendre « ${demande.nom} » à ${demande.acheteur}, ${fmtInt(demande.prix)} statères`} data-testid="marche-servir">
          Vendre
        </button>
      )}
    </li>
  );
}

/** Une de ses propres demandes : la case, le prix mis de côté, la fin, et « Retirer ». */
function MaDemande({ demande, maintenant, occupe, onRetirer }: { demande: DemandeLisible; maintenant: Date; occupe: boolean; onRetirer: () => void }) {
  return (
    <li class="marche-offre" data-testid="marche-ma-demande">
      <CaseObjet objet={demande} />
      <PrixDuMarche valeur={demande.prix} class="marche-offre-prix" />
      <span class="marche-offre-fin">{finDeLOffre(demande.expire_le, maintenant, "Demande finie")}</span>
      <button type="button" class="btn btn-ghost marche-offre-bouton" disabled={occupe} onClick={onRetirer} aria-label={`Retirer la demande de « ${demande.nom} », ${fmtInt(demande.prix)} statères`}>
        Retirer
      </button>
    </li>
  );
}

/**
 * Le choix à la sortie d'une pochette, pour un double (19 novembre 2026, troisième proposition choisie par le pilote) : le
 * vendre tout de suite à la meilleure demande, le mettre au marché, ou le revendre au jeu, selon ce que le serveur permet. Le
 * garder : « Fermer ».
 */
function ChoixDuDouble({ demande, marcheOuvert, rendu, onServir, onVendre, onRevendre }: { demande: DemandeLisible | null; marcheOuvert: boolean; rendu: number | null; onServir: () => void; onVendre: () => void; onRevendre: () => void }) {
  // Dans la fenêtre du booster (habillée du kit, 21 novembre 2026) : la phrase porte les noms et les montants, les boutons
  // des mots courts, et leur nom entier va aux lecteurs d'écran.
  return (
    <div class="choix-du-double bst-double" data-testid="pochette-double">
      <p class="bst-mot">
        Vous l'aviez déjà.{demande ? ` Un membre en demande un : ${stateres(demande.prix)}.` : ""}
        {rendu !== null ? ` Le jeu le reprend pour ${stateres(rendu)}.` : ""}
        {!demande && !marcheOuvert && rendu === null ? " Ce double se vend au marché." : ""}
      </p>
      <div class="bst-actions">
        {demande && <BoutonDesBoosters t="Le vendre" dit={`Le vendre pour ${stateres(demande.prix)}`} or onClick={onServir} testid="double-servir" apres={<StateresEnPixels n={demande.prix} couleur="encre" signe="+" />} />}
        {marcheOuvert && <BoutonDesBoosters t="Au marché" dit="Le mettre au marché" onClick={onVendre} testid="double-vendre" />}
        {rendu !== null && <BoutonDesBoosters t="Au jeu" dit={`Le revendre au jeu pour ${stateres(rendu)}`} onClick={onRevendre} testid="double-revendre" apres={<StateresEnPixels n={rendu} couleur="creme" relief="cerne" signe="+" />} />}
      </div>
    </div>
  );
}

type Etat = { kind: "lecture" } | { kind: "erreur"; message: string } | { kind: "pret"; enregistree: Tenue | null };
/** Le marché des membres : fermé à un compte pas encore validé (la phrase du serveur), en panne, ou lu. */
type EtatDuMarche = { kind: "lecture" } | { kind: "ferme"; message: string } | { kind: "panne"; message: string } | { kind: "pret"; marche: MarcheLu };
type Fenetre = { kind: "achat"; emplacement: Emplacement; id: string; prix: number } | { kind: "pochette" } | { kind: "familiers" } | { kind: "stateres" } | { kind: "modeles" } | { kind: "cosmetique"; genre: GenreCosmetique } | { kind: "modele"; id: string; prix: number } | { kind: "offre"; offre: OffreLisible } | { kind: "vente"; initial?: RefDuMarche } | { kind: "revente"; initial?: RefObjet } | { kind: "demande"; objet: ObjetDuMarche } | { kind: "choix-demande" } | { kind: "servir"; demande: DemandeLisible } | null;
/** Le dernier objet reçu (boutique, pochette ou marché) : il se porte d'un clic. */
type Acquis = RefObjet & { porte: boolean };
/** Le dernier familier sorti de la pochette des familiers : il se montre d'un clic. */
type FamilierRecu = { id: string; montre: boolean };
/** Le dernier Gaulois unique reçu (boutique ou pochette) : il se porte d'un clic. */
type ModeleRecu = { id: string; porte: boolean };

const refusDe = (e: unknown): string => (e instanceof ServerError ? e.code : "network");
/** Le refus du serveur, dans les mots du marché quand il en a. */
const motsDuMarche = (e: unknown): string => (e instanceof ServerError ? (messageDuMarche(e.code) ?? e.message) : messageOf(e));
const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";
const SANS_OFFRE: readonly OffreLisible[] = [];
/** Le dessin de la carte du marché : la bourse en pixels du sentier, déjà dessinée. */
const BOURSE_DU_MARCHE = pochetteDeRarete("peu-commun");
/** Le bloc des rayons (la barre et le rayon ouvert) : l'adresse des bannières y descend. */
const ID_DES_RAYONS = "boutique-rayons-choix";

/**
 * « La boutique », troisième onglet de « Mon Gaulois » (`/village#boutique`, 15 novembre 2026) : les achats en statères
 * (boutique, pochette, marché), au même endroit. Une seule bourse, un seul Gaulois
 * d'essayage : il porte la tenue enregistrée, et essaie un objet de la boutique du clan comme l'offre d'un membre. Chaque
 * rayon d'objets (tête, haut, bas, pieds, arme) montre ce que vendent les membres, puis ce que vend la boutique, réduits
 * ensemble à une rareté. Le sixième onglet, « Bannière », tient les bannières de /gaulois (`Bannieres.tsx`). Jusqu'au 15
 * novembre 2026, elles formaient une section entière de la page ; le pilote trouvait la page trop longue, et elles sont
 * passées dans cet onglet. Le septième, « Uniques », tient les Gaulois uniques (`SectionModeles.tsx`). Ce qui s'ajoutera
 * prendra un onglet à la suite (`RAYONS_BOUTIQUE`). « Vendre un objet » et « Vos offres » sont au-dessus des rayons.
 *
 * Les pochettes ont leur partie de la page depuis le soir du 16 novembre 2026 (`/village#pochettes`, `pochettes` ici) :
 * le même écran, sans le marché ni la barre des rayons. Elle tient les quatre pochettes : la surprise,
 * celle des familiers avec sa ménagerie (`PochetteFamiliers.tsx`), celle des bannières (dans `Bannieres.tsx`) et celle des
 * Gaulois uniques (dans `SectionModeles.tsx`). Jusque-là, les deux premières étaient au-dessus des rayons, les deux autres
 * en tête de leur onglet. Un familier ne s'obtient
 * que là ; `#familiers` ouvre l'onglet. Le familier que le compte montre se tient à côté du Gaulois d'essayage. Leurs fonctions
 * (`get_mes_familiers`, `ouvrir_pochette_familiers`, `choisir_familier`) sont à part : en panne, le reste de la page marche.
 *
 * Les Gaulois uniques (15 novembre 2026, `SectionModeles.tsx`) sont le septième onglet : leur pochette, puis les onze
 * modèles, qui s'essaient sur le Gaulois d'essayage comme un objet (un seul essai à la fois). Un modèle se porte en enregistrant la
 * tenue, comme un objet. Leurs fonctions (`get_mes_modeles`, `acheter_modele`, `ouvrir_pochette_modeles`) sont à part.
 *
 * Le serveur décide de tout (prix, solde, tirage, achat, vente) par les fonctions qui existaient déjà : `get_mon_gaulois`,
 * `get_ma_boutique`, `get_mes_stateres`, `acheter_objet`, `ouvrir_pochette`, `get_marche`, `mettre_en_vente`,
 * `retirer_offre`, `acheter_offre`. L'écran ne fait que proposer et montrer ce qu'il a reçu. Le marché ne s'ouvre qu'aux
 * membres validés : un autre compte voit la boutique, et la phrase du serveur à la place du marché. Une fonction en panne
 * n'emporte pas les autres.
 *
 * « Le porter », après un achat : la tenue enregistrée est relue (`get_mon_gaulois`), l'objet y prend sa place, et le
 * serveur l'enregistre (`enregistrer_mon_gaulois`, qui vérifie la propriété) ; puis `gal:gaulois-enregistre`, comme le
 * vestiaire, pour le Gaulois compagnon et l'inscription.
 */
export default function Boutique({ pochettes = false, marcheAPart = false }: { pochettes?: boolean; marcheAPart?: boolean }) {
  const [etat, setEtat] = useState<Etat>({ kind: "lecture" });
  const [tenue, setTenue] = useState<Tenue>(TENUE_DE_DEPART);
  const [bourse, setBourse] = useState<MesStateres | null>(null);
  const [boutique, setBoutique] = useState<MaBoutique | null>(null);
  const [etatMarche, setEtatMarche] = useState<EtatDuMarche>({ kind: "lecture" });
  // Le seul solde de la page : le dernier que le serveur a donné, à la boutique ou au marché.
  const [solde, setSolde] = useState<number | null>(null);
  const [panne, setPanne] = useState(false);
  const [essai, setEssai] = useState<Essai | null>(null);
  // La carte au milieu du défilé du rayon ouvert, quand rien ne s'y essaie (l'essai arrêté, ou pas encore commencé).
  const [vueDuRayon, setVueDuRayon] = useState<string | null>(null);
  const [rayonChoisi, setRayon] = useState<RayonBoutique>(RAYONS_BOUTIQUE[0]);
  // Dans la partie « Pochettes » de la page, l'écran ne montre qu'elles : ni marché, ni barre des rayons.
  const rayon: RayonOuvert = pochettes ? RAYON_POCHETTES : rayonChoisi;
  // Les bannières ne se lisent qu'au premier passage dans leur onglet ou dans celui des pochettes (leurs dessins pèsent
  // lourd) ; elles restent ensuite à la page, cachées dans un autre rayon, pour garder la vitrine et les filtres choisis.
  const [bannieresOuvertes, setBannieresOuvertes] = useState(false);
  // De même pour les Gaulois uniques, le septième onglet.
  const [uniquesOuverts, setUniquesOuverts] = useState(false);
  // Les cartes ne se lisent qu'au premier passage dans leur onglet, puis restent, seulement cachées.
  const [cartesOuvertes, setCartesOuvertes] = useState(false);
  // L'onglet des cartes ne paraît que si le serveur connaît le rayon (migration 20261117001200) : tant qu'elle n'est pas
  // collée, `get_mes_cartes` n'existe pas et rien ne change à la barre. Un refus du serveur (visiteur, compte suspendu)
  // prouve qu'il existe.
  const [cartesInstallees, setCartesInstallees] = useState(false);
  useEffect(() => {
    call<unknown>("get_mes_cartes").then(
      () => setCartesInstallees(true),
      (e: unknown) => setCartesInstallees(e instanceof ServerError && e.code !== "network"),
    );
  }, []);
  // De même pour les cadres : l'onglet ne paraît que si le serveur connaît `get_mes_cadres`.
  const [cadresOuverts, setCadresOuverts] = useState(false);
  const [cadresInstalles, setCadresInstalles] = useState(false);
  useEffect(() => {
    call<unknown>("get_mes_cadres").then(
      () => setCadresInstalles(true),
      (e: unknown) => setCadresInstalles(e instanceof ServerError && e.code !== "network"),
    );
  }, []);
  const rayonsMontres = useMemo(() => RAYONS_BOUTIQUE.filter((r) => (r !== RAYON_CARTES || cartesInstallees) && (r !== RAYON_CADRES || cadresInstalles)), [cartesInstallees, cadresInstalles]);
  const [filtres, setFiltres] = useState<Filtres>({});
  const [fenetre, setFenetre] = useState<Fenetre>(null);
  // Les pochettes gagnées à la loterie du mardi, qui restent à ouvrir : relues à l'ouverture de l'onglet et à chaque
  // fenêtre refermée. Une pochette gagnée s'ouvre sans rien payer : le serveur crédite son prix au moment de le débiter
  // (internal.village_debiter), donc l'écran ne la ferme pas pour un solde trop court.
  const [gagnees, setGagnees] = useState<Partial<Record<PochetteGagnee, number>>>({});
  const relireLesGagnees = () =>
    void call<unknown>("get_pochettes_gagnees")
      .then(lirePochettesGagnees, () => null)
      .then((bons) => {
        if (bons) setGagnees(bons);
      });
  useEffect(() => {
    if (pochettes && fenetre === null) relireLesGagnees();
  }, [pochettes, fenetre]);
  /** Après chaque ouverture, réussie ou refusée : un bon a pu partir, la fenêtre suivante doit le savoir. */
  const puisRelire = <T,>(issue: Promise<Issue<T>>): Promise<Issue<T>> => issue.finally(relireLesGagnees);
  const avecBon = (pochette: PochetteGagnee, solde: number, prix: number): number => (gagnees[pochette] ? Math.max(solde, prix) : solde);
  const gagneesEnMots = boostersGagnesEnMots(gagnees);
  // L'étal : la pochette dont la carte est montrée. À l'arrivée, la première gagnée à la loterie, sinon la surprise. Le
  // choix se fige dès qu'il est fait, par un clic ou par cette arrivée : il ne suit plus les pochettes gagnées, qui
  // changent pendant qu'on en ouvre une (la carte, et la fenêtre des bannières qu'elle porte, disparaîtraient).
  const [pochetteChoisie, setPochetteChoisie] = useState<PochetteDeLEtal | null>(null);
  const pochetteSurLEtal = pochetteChoisie ?? "surprise";
  useEffect(() => {
    if (!pochettes || pochetteChoisie !== null || fenetre !== null) return;
    const gagnee = pochetteDOuverture(gagnees);
    if (gagnee !== "surprise") setPochetteChoisie(gagnee);
  }, [pochettes, gagnees, pochetteChoisie, fenetre]);
  // Le prix de la pochette des bannières, que leur section lit elle-même.
  const [prixDesBannieres, setPrixDesBannieres] = useState<number | null>(null);
  const [acquis, setAcquis] = useState<Acquis | null>(null);
  const familiers = useFamiliers();
  const pochetteStateres = usePochetteStateres();
  // Les boosters des cadres et des effets (29 novembre 2026) : lus à la première ouverture de « Les boosters ».
  const cosmetiques = useBoostersCosmetiques();
  const lireLesCosmetiques = cosmetiques.lire;
  const cosmetiquesLus = cosmetiques.etat.kind !== "lecture";
  useEffect(() => {
    if (pochettes && !cosmetiquesLus) void lireLesCosmetiques();
  }, [pochettes, cosmetiquesLus, lireLesCosmetiques]);
  const genreSurLEtal = pochetteSurLEtal === "cadres" || pochetteSurLEtal === "effets" || pochetteSurLEtal === "fanions" ? GENRE_DE_LA_SORTE[pochetteSurLEtal] : null;
  const [familierRecu, setFamilierRecu] = useState<FamilierRecu | null>(null);
  const modeles = useModeles();
  // Le Gaulois unique que le Gaulois essaie : jamais en même temps qu'un objet.
  const [essaiModele, setEssaiModele] = useState<string | null>(null);
  const [modeleRecu, setModeleRecu] = useState<ModeleRecu | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [probleme, setProbleme] = useState<string | null>(null);
  const [problemeFenetre, setProblemeFenetre] = useState<string | null>(null);
  const [reussite, setReussite] = useState<string | null>(null);
  const [mesOffresOuvertes, setMesOffresOuvertes] = useState(false);
  const [mesDemandesOuvertes, setMesDemandesOuvertes] = useState(false);
  // Augmenté quand l'adresse demande le marché (`#marche`) : la page y descend une fois dessinée.
  const [appelDuMarche, setAppelDuMarche] = useState(0);
  // De même pour les bannières (`#bannieres`, le lien de « Mon Gaulois ») : leur onglet s'ouvre, la page descend aux rayons.
  const [appelDesRayons, setAppelDesRayons] = useState(0);
  // De même pour la pochette des familiers (`#familiers`, qui ouvre la partie « Pochettes ») : la page y descend.
  const [appelDesFamiliers, setAppelDesFamiliers] = useState(0);
  const maintenant = useNow();
  // La bannière qu'il montre sur /gaulois, derrière le Gaulois d'essayage, comme au vestiaire.
  const decor = useDecorDuGaulois();

  /** La boutique et la bourse, relues ensemble : l'une sans l'autre ne bloque rien. */
  const lireLaBoutique = async (): Promise<void> => {
    const [b, s] = await Promise.all([call<unknown>("get_ma_boutique").then(lireBoutique, () => null), call<unknown>("get_mes_stateres").then(lireStateres, () => null)]);
    setBoutique(b);
    setBourse(s);
    if (b) setSolde(b.solde);
    setPanne(!b || !s);
  };

  // La boutique tournante (19 novembre 2026) : ce qui est hors du rayon cette semaine. Un serveur qui ne la connaît pas
  // encore, ou en panne : tout paraît en rayon, et le serveur décide à l'achat (`hors_rayon`).
  const [tournante, setTournante] = useState<TournanteLue | null>(null);
  const lireLaTournante = async (): Promise<void> => {
    setTournante(await call<unknown>("get_boutique_tournante").then(lireTournante, () => null));
  };

  // « Nouveau » (21 novembre 2026, écran de jeu) : les rayons d'objets dont la sélection de la semaine n'a pas encore été
  // ouverte sur cet appareil portent la pastille ; un rayon ouvert pour la première fois depuis le changement montre ses
  // objets en rayon marqués « Nouveau » jusqu'à la prochaine visite. Gardé sur l'appareil, comme au vestiaire : de l'habillage.
  const [rayonsNouveaux, setRayonsNouveaux] = useState<ReadonlySet<string>>(new Set());
  const [rayonsDecouverts, setRayonsDecouverts] = useState<ReadonlySet<string>>(new Set());
  const semaine = tournante?.changeLe ?? null;
  useEffect(() => {
    if (pochettes || !semaine) return;
    try {
      const point = faireLePointDesRayons(localStorage.getItem(CLE_DES_RAYONS_VUS), semaine, RAYONS_OBJETS);
      localStorage.setItem(CLE_DES_RAYONS_VUS, point.aGarder);
      setRayonsNouveaux(point.nouveaux);
    } catch {
      // Stockage refusé : aucune pastille.
    }
  }, [pochettes, semaine]);
  useEffect(() => {
    if (pochettes || !semaine || !rayonsNouveaux.has(rayon)) return;
    setRayonsNouveaux((avant) => new Set([...avant].filter((r) => r !== rayon)));
    setRayonsDecouverts((avant) => new Set([...avant, rayon]));
    try {
      localStorage.setItem(CLE_DES_RAYONS_VUS, noterLeRayonOuvert(localStorage.getItem(CLE_DES_RAYONS_VUS), semaine, rayon));
    } catch {
      // Stockage refusé : la pastille reviendra à la prochaine visite.
    }
  }, [pochettes, semaine, rayon, rayonsNouveaux]);
  // Le compte à rebours arrivé à zéro sur une page restée ouverte : la sélection se relit, une fois par minute au plus
  // (l'horloge de la page), jusqu'à ce que le serveur ait tourné. Rien avant l'heure.
  const echeancePassee = semaine !== null && Date.parse(semaine) <= maintenant.getTime();
  useEffect(() => {
    if (!pochettes && echeancePassee) void lireLaTournante();
  }, [pochettes, echeancePassee, maintenant]);

  // La revente au jeu : ce qui peut partir, et ce que le jeu rend. Un serveur qui ne la connaît pas encore, ou en panne,
  // ne montre pas son bouton.
  const [revente, setRevente] = useState<MaRevente | null>(null);
  const lireLaRevente = async (): Promise<void> => {
    setRevente(await call<unknown>("get_ma_revente").then(lireMaRevente, () => null));
  };
  const revendre = async (objet: ObjetRevendable, nom: string): Promise<void> => {
    setOccupe(true);
    setProblemeFenetre(null);
    setReussite(null);
    try {
      const faite = lireRevente(await call<unknown>("revendre_objet", { p_emplacement: objet.emplacement, p_objet: objet.objet, p_rendu_vu: objet.rendu }));
      if (!faite) throw new ServerError("network");
      setSolde(faite.solde);
      await Promise.all([lireLaBoutique(), lireLaRevente()]);
      setReussite(`« ${nom} » est revendu au jeu : vous recevez ${stateres(faite.rendu)}.`);
      setFenetre(null);
    } catch (e) {
      setProblemeFenetre(e instanceof ServerError ? (messageDeLaRevente(e.code) ?? messageDuMarche(e.code) ?? e.message) : messageOf(e));
      // Ce qui se revend a pu changer : la liste se relit derrière le message.
      void lireLaRevente();
    } finally {
      setOccupe(false);
    }
  };

  const recevoirLeMarche = (reponse: unknown): MarcheLu => {
    const marche = lireMarche(reponse);
    if (!marche) throw new ServerError("network");
    setEtatMarche({ kind: "pret", marche });
    setSolde(marche.solde);
    return marche;
  };

  /** Le marché des membres. `discret` : une relecture, qui ne remplace pas ce qui est à l'écran par une panne. */
  const lireLeMarche = async (discret: boolean): Promise<MarcheLu | null> => {
    try {
      return recevoirLeMarche(await call<unknown>("get_marche"));
    } catch (e) {
      if (e instanceof ServerError && e.code === "not_validated") setEtatMarche({ kind: "ferme", message: motsDuMarche(e) });
      else if (!discret) setEtatMarche({ kind: "panne", message: "Le marché des membres ne répond pas pour l'instant." });
      return null;
    }
  };

  /** Arrivé par l'adresse du marché : le premier rayon où un membre vend s'ouvre, ses offres se déplient, la page y descend. */
  const allerAuMarche = (marche: MarcheLu | null) => {
    if (marche) setRayon(rayonDOuverture(marche.offres, true));
    setMesOffresOuvertes(true);
    setAppelDuMarche((n) => n + 1);
  };

  /** Arrivé par l'adresse des bannières : leur onglet s'ouvre, la page descend aux rayons. */
  const allerAuxBannieres = () => {
    setRayon(RAYON_BANNIERE);
    setAppelDesRayons((n) => n + 1);
  };

  /** Arrivé par l'adresse des Gaulois uniques (`#gaulois-uniques`, le lien de « Mon Gaulois ») : de même. */
  const allerAuxUniques = () => {
    setRayon(RAYON_UNIQUES);
    setAppelDesRayons((n) => n + 1);
  };

  /** Arrivé par l'adresse de la pochette des familiers, dans la partie « Pochettes » : la page y descend. */
  const allerAuxFamiliers = () => {
    if (!pochettes) return;
    setPochetteChoisie("familiers");
    setAppelDesFamiliers((n) => n + 1);
  };

  const lire = async () => {
    setEtat({ kind: "lecture" });
    try {
      const [reponse, , marche] = await Promise.all([call<unknown>("get_mon_gaulois"), lireLaBoutique(), pochettes ? null : lireLeMarche(false), familiers.lire(), pochetteStateres.lire(), pochettes ? null : lireLaRevente(), pochettes ? null : lireLaTournante()]);
      const enregistree = tenueDuServeur(reponse);
      setEtat({ kind: "pret", enregistree });
      if (enregistree) setTenue(enregistree);
      if (demandeLeMarche(location.hash)) allerAuMarche(marche);
      if (demandeLesBannieres(location.hash)) allerAuxBannieres();
      if (demandeLesModeles(location.hash)) allerAuxUniques();
      if (demandeLesFamiliers(location.hash)) allerAuxFamiliers();
      // Venu de la vitrine (« où trouver cet objet ») : le rayon de l'objet s'ouvre, et la page y descend.
      const pochetteVoulue = pochettes ? pochetteDemandeeUneFois() : null;
      if (pochetteVoulue) setPochetteChoisie(pochetteVoulue);
      const demande = pochettes ? null : rayonDemandeUneFois();
      if (demande) {
        setRayon(demande);
        setAppelDesRayons((n) => n + 1);
      }
    } catch (e) {
      setEtat({ kind: "erreur", message: messageOf(e) });
    }
  };

  useEffect(() => {
    void lire();
  }, []);

  const marcheLu = etatMarche.kind === "pret" ? etatMarche.marche : null;
  const offres = marcheLu?.offres ?? SANS_OFFRE;

  // Un lien vers le marché, les bannières ou la pochette des familiers suivi dans la page elle-même.
  useEffect(() => {
    const surAdresse = () => {
      if (demandeLeMarche(location.hash)) allerAuMarche(marcheLu);
      if (demandeLesBannieres(location.hash)) allerAuxBannieres();
      if (demandeLesModeles(location.hash)) allerAuxUniques();
      if (demandeLesFamiliers(location.hash)) allerAuxFamiliers();
    };
    window.addEventListener("hashchange", surAdresse);
    return () => window.removeEventListener("hashchange", surAdresse);
  }, [marcheLu]);

  useEffect(() => {
    if (appelDuMarche > 0) document.getElementById(ANCRE_MARCHE)?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [appelDuMarche]);
  useEffect(() => {
    if (appelDesRayons > 0) document.getElementById(ID_DES_RAYONS)?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [appelDesRayons]);

  // La pochette des familiers, si elle est dessinée ; sinon (sa fonction en panne), le haut des rayons.
  useEffect(() => {
    if (appelDesFamiliers > 0) (document.getElementById(ANCRE_FAMILIERS) ?? document.getElementById(ID_DES_RAYONS))?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [appelDesFamiliers]);

  useEffect(() => {
    if (rayon === RAYON_BANNIERE || rayon === RAYON_POCHETTES) setBannieresOuvertes(true);
    if (rayon === RAYON_CARTES) setCartesOuvertes(true);
    if (rayon === RAYON_CADRES) setCadresOuverts(true);
  }, [rayon]);

  // Les Gaulois uniques ne se lisent qu'au premier passage dans leur onglet, comme les bannières.
  useEffect(() => {
    if ((rayon !== RAYON_UNIQUES && rayon !== RAYON_POCHETTES) || uniquesOuverts) return;
    setUniquesOuverts(true);
    void modeles.lire();
  }, [rayon]);

  // Arrivé par leur adresse : une fois les Gaulois uniques lus, la page a grandi, et redescend aux rayons.
  const uniquesLus = modeles.etat.kind !== "lecture";
  useEffect(() => {
    if (uniquesLus && demandeLesModeles(location.hash)) document.getElementById(ID_DES_RAYONS)?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [uniquesLus]);

  // Le modèle qu'on essayait est maintenant porté : l'essayage s'arrête.
  useEffect(() => {
    setEssaiModele((id) => essaiDuModeleValide(id, modeles.mes));
  }, [modeles.mes]);

  // L'offre qu'on essayait est partie (achetée, retirée, finie) : l'essayage s'arrête.
  useEffect(() => {
    setEssai((e) => essaiValide(e, offres));
  }, [offres]);

  const essayer = (suite: Essai | null) => {
    setEssai(suite);
    setEssaiModele(null);
    setReussite(null);
    setProbleme(null);
    setAcquis(null);
    setFamilierRecu(null);
    setModeleRecu(null);
  };

  /** Essayer un Gaulois unique sur le Gaulois de la page (`null` : ne plus l'essayer). L'objet à l'essai est retiré. */
  const essayerLeModele = (id: string | null) => {
    essayer(null);
    setEssaiModele(id);
  };

  /** Après un refus, la boutique est relue : le message dit ce qui manque d'après le solde du serveur, pas d'après l'écran. */
  const refuser = async (e: unknown, prix: number): Promise<Issue<never>> => {
    const fraiche = await call<unknown>("get_ma_boutique").then(lireBoutique, () => null);
    if (fraiche) {
      setBoutique(fraiche);
      setSolde(fraiche.solde);
    }
    if (refusDe(e) === "hors_rayon") void lireLaTournante();
    return { ok: false, message: messageDuRefus(refusDe(e), { manque: fraiche ? manque(fraiche.solde, prix) : null }) };
  };

  /** Un objet vient d'entrer dans l'inventaire : la page le dit, et propose de le porter. */
  const recevoir = (ref: RefObjet, nom: string) => {
    setEssai(null);
    setEssaiModele(null);
    setProbleme(null);
    setFamilierRecu(null);
    setModeleRecu(null);
    setAcquis({ emplacement: ref.emplacement, objet: ref.objet, porte: tenue[ref.emplacement] === ref.objet });
    setReussite(`« ${nom} » est dans votre inventaire.`);
  };

  const acheter = async (emplacement: Emplacement, id: string, prix: number): Promise<Issue<number>> => {
    try {
      // Le prix affiché dans la fenêtre : s'il a changé entre-temps, le serveur refuse (`prix_change`) sans rien débiter.
      const achat = lireAchat(await call<unknown>("acheter_objet", { p_emplacement: emplacement, p_objet: id, p_prix_vu: prix }));
      if (!achat) return { ok: false, message: ILLISIBLE };
      setBoutique((b) => b && { ...b, solde: achat.solde, inventaire: avecUnExemplaire(b.inventaire, achat.objet, "achat", new Date().toISOString()) });
      setSolde(achat.solde);
      const nom = OBJETS[emplacement][id]?.nom ?? "Objet";
      recevoir(achat.objet, nom);
      return { ok: true, valeur: achat.solde };
    } catch (e) {
      return refuser(e, prix);
    }
  };

  const ouvrirPochette = async (prix: number): Promise<Issue<PochetteReponse>> => {
    try {
      const tirage = lirePochette(await call<unknown>("ouvrir_pochette", { p_prix_vu: prix }));
      if (!tirage) return { ok: false, message: ILLISIBLE };
      setBoutique((b) => b && { ...b, solde: tirage.solde, inventaire: avecUnExemplaire(b.inventaire, tirage.objet, "pochette", new Date().toISOString()) });
      setSolde(tirage.solde);
      recevoir(tirage.objet, OBJETS[tirage.objet.emplacement][tirage.objet.objet]?.nom ?? "Objet");
      // Pendant que le booster s'ouvre : ce que ce double pourrait devenir (une demande, le marché, la revente).
      if (tirage.objet.double) void Promise.all([lireLeMarche(true), lireLaRevente()]);
      return { ok: true, valeur: tirage };
    } catch (e) {
      return refuser(e, prix);
    }
  };

  /**
   * Ouvrir une pochette des familiers : le serveur tire, débite et répond le familier reçu. Le solde de la page suit ;
   * après un refus, la boutique se relit, pour que le solde affiché soit celui du serveur.
   */
  const ouvrirPochetteFamiliers = async (prix: number): Promise<Issue<PochetteFamiliersReponse>> => {
    const issue = await familiers.ouvrir(prix);
    if (!issue.ok) {
      void lireLaBoutique();
      return issue;
    }
    const { solde: reste, familier: recu } = issue.valeur;
    setBoutique((b) => b && { ...b, solde: reste });
    setSolde(reste);
    setProbleme(null);
    setAcquis(null);
    setModeleRecu(null);
    setFamilierRecu({ id: recu.familier, montre: false });
    setReussite(`« ${familierDe(recu.familier)?.nom ?? "Ce familier"} » a rejoint vos familiers.`);
    return issue;
  };

  /**
   * Ouvrir une pochette de statères : le serveur tire, débite le prix, crédite le gain et répond le solde. La bourse de
   * la page suit ; après un refus, la boutique se relit, pour que le solde affiché soit celui du serveur.
   */
  const ouvrirPochetteStateres = async (prix: number): Promise<Issue<PochetteStateresReponse>> => {
    const issue = await pochetteStateres.ouvrir(prix);
    if (!issue.ok) {
      void lireLaBoutique();
      return issue;
    }
    setBoutique((b) => b && { ...b, solde: issue.valeur.solde });
    setSolde(issue.valeur.solde);
    setProbleme(null);
    return issue;
  };

  /** Montrer un familier à côté de son Gaulois : le serveur vérifie qu'il est au compte, et répond celui qu'il montre. */
  const montrerLeFamilier = async (id: string) => {
    setFenetre(null);
    setOccupe(true);
    setProbleme(null);
    const issue = await familiers.choisir(id);
    if (issue.ok) {
      setFamilierRecu((recu) => (recu && recu.id === id ? { ...recu, montre: issue.valeur === id } : recu));
      setReussite(`« ${familierDe(id)?.nom ?? "Ce familier"} » se tient à côté de votre Gaulois.`);
    } else {
      setReussite(null);
      setProbleme(issue.message);
    }
    setOccupe(false);
  };

  /** Un Gaulois unique vient d'entrer au compte (boutique ou pochette) : le solde suit, la page le dit et propose de le porter. */
  const recevoirLeModele = (id: string, reste: number) => {
    setBoutique((b) => b && { ...b, solde: reste });
    setSolde(reste);
    setEssai(null);
    setEssaiModele(null);
    setProbleme(null);
    setAcquis(null);
    setFamilierRecu(null);
    setModeleRecu({ id, porte: false });
    setReussite(`« ${modeleParId(id)?.nom ?? "Ce Gaulois unique"} » est à vous.`);
  };

  /** Acheter un Gaulois unique, ou ouvrir leur pochette : après un refus, la boutique se relit, pour le solde du serveur. */
  const acheterLeModele = async (id: string, prix: number) => {
    const modele = modeleParId(id);
    const issue = modele ? await modeles.acheter(id, modele.rarete, prix) : ({ ok: false, message: messageDuRefusDesModeles("unknown_modele") } as const);
    if (issue.ok) recevoirLeModele(issue.valeur.modele.modele, issue.valeur.solde);
    else void lireLaBoutique();
    return issue;
  };
  const ouvrirPochetteModeles = async (prix: number) => {
    const issue = await modeles.ouvrir(prix);
    if (issue.ok && issue.valeur.modele) recevoirLeModele(issue.valeur.modele.modele, issue.valeur.solde);
    else if (issue.ok) {
      // Un remboursement : rien n'entre au compte, la bourse seule change, et la page le dit.
      const { solde: reste, remboursement } = issue.valeur;
      setBoutique((b) => b && { ...b, solde: reste });
      setSolde(reste);
      setProbleme(null);
      setAcquis(null);
      setFamilierRecu(null);
      setModeleRecu(null);
      setReussite(remboursement ? `La pochette vous a rendu ${stateres(remboursement.rendu)}.` : null);
    } else void lireLaBoutique();
    return issue;
  };

  /**
   * Une action du marché (vendre, retirer, acheter une offre) : le serveur répond le marché à jour, et l'inventaire se
   * relit. `dansFenetre` : le refus s'écrit dans la fenêtre ouverte. Rend la réponse du serveur s'il a accepté, sinon `null`.
   */
  const agir = async (fonction: string, args: Record<string, unknown>, dansFenetre: boolean): Promise<unknown> => {
    setOccupe(true);
    setProbleme(null);
    setProblemeFenetre(null);
    setReussite(null);
    setAcquis(null);
    setFamilierRecu(null);
    setModeleRecu(null);
    try {
      const reponse = await call<unknown>(fonction, args);
      recevoirLeMarche(reponse);
      setFenetre(null);
      void lireLaBoutique();
      return reponse ?? {};
    } catch (e) {
      (dansFenetre ? setProblemeFenetre : setProbleme)(motsDuMarche(e));
      // L'offre a pu partir entre-temps : le marché se relit derrière le message.
      void lireLeMarche(true);
      return null;
    } finally {
      setOccupe(false);
    }
  };

  // Vendre et demander passent par les ordres qui se croisent seuls (29 novembre 2026, « Le marché ») : une demande ou une
  // offre déjà là au bon prix fait la vente aussitôt.
  // Un objet de l'inventaire, ou un double d'un cadre ou d'un effet (29 novembre 2026, migration 20261130000200).
  const vendre = async (objet: Pick<PossedeLisible | DoubleLisible, "emplacement" | "objet" | "nom">, prix: number) => {
    const reponse = await agir("vendre_au_marche", { p_emplacement: objet.emplacement, p_objet: objet.objet, p_prix: prix }, true);
    if (!reponse) return;
    const croise = lireCroisement(reponse);
    if (croise) {
      setReussite(`Un Gaulois le cherchait déjà : « ${objet.nom} » est vendu, vous recevez ${stateres(croise.prix)}.`);
      void lireLaRevente();
    } else {
      setReussite(`« ${objet.nom} » est en vente.`);
      setMesOffresOuvertes(true);
    }
  };
  const retirer = async (offre: OffreLisible) => {
    if (await agir("retirer_offre", { p_id: offre.id }, false)) setReussite(`« ${offre.nom} » est revenu dans votre inventaire.`);
  };
  const acheterOffre = async (offre: OffreLisible) => {
    if (await agir("acheter_offre", { p_id: offre.id }, true)) recevoir(offre, offre.nom);
  };
  const poserDemande = async (objet: ObjetDuMarche, prix: number) => {
    const reponse = await agir("demander_au_marche", { p_emplacement: objet.emplacement, p_objet: objet.objet, p_prix: prix }, true);
    if (!reponse) return;
    const croise = lireCroisement(reponse);
    if (croise) {
      recevoir(objet, objet.nom);
      setReussite(`Un Gaulois le vendait déjà : « ${objet.nom} » est à vous, pour ${stateres(croise.prix)}.`);
    } else {
      setEssai(null);
      setReussite(`Votre demande de « ${objet.nom} » est posée : ${stateres(prix)} mis de côté.`);
      setMesDemandesOuvertes(true);
    }
  };
  const retirerDemande = async (demande: DemandeLisible) => {
    if (await agir("retirer_demande", { p_id: demande.id }, false)) setReussite(`Vous ne demandez plus « ${demande.nom} » : ${stateres(demande.prix)} reviennent dans votre bourse.`);
  };
  const servirDemande = async (demande: DemandeLisible) => {
    if (await agir("servir_demande", { p_id: demande.id }, true)) {
      setReussite(`« ${demande.nom} » est vendu : vous recevez ${stateres(demande.prix)}.`);
      void lireLaRevente();
    }
  };

  /**
   * Porter l'objet qu'on vient de recevoir : la tenue enregistrée est relue, l'objet y prend sa place, le serveur
   * l'enregistre. La page ne porte jamais que ce que le serveur a accepté.
   */
  const enregistrerLaTenue = async (changer: (actuelle: Tenue) => Tenue, fait: () => void) => {
    setFenetre(null);
    setOccupe(true);
    setProbleme(null);
    try {
      const actuelle = tenueDuServeur(await call<unknown>("get_mon_gaulois")) ?? tenue;
      const enregistree = tenueDuServeur(await call<unknown>("enregistrer_mon_gaulois", { p_tenue: changer(actuelle) }));
      if (!enregistree) throw new ServerError("network");
      setTenue(enregistree);
      setEtat({ kind: "pret", enregistree });
      setEssai(null);
      setEssaiModele(null);
      modeles.noterLaTenue(enregistree);
      // Comme le vestiaire : le Gaulois compagnon (src/scripts/compagnon.ts) et l'inscription écoutent cette annonce.
      window.dispatchEvent(new CustomEvent("gal:gaulois-enregistre", { detail: { tenue: enregistree } }));
      fait();
    } catch (e) {
      setReussite(null);
      setProbleme(messageOf(e));
    } finally {
      setOccupe(false);
    }
  };

  const porter = (ref: RefObjet) =>
    enregistrerLaTenue(
      (actuelle) => changerObjet(actuelle, ref.emplacement, ref.objet),
      () => {
        setAcquis({ ...ref, porte: true });
        setReussite(`Votre Gaulois porte « ${OBJETS[ref.emplacement][ref.objet]?.nom ?? "cet objet"} ».`);
      },
    );

  /**
   * Porter un Gaulois unique, ou revenir au corps humain (`null`) : comme un objet, la tenue enregistrée est relue, le
   * modèle y prend la place du corps, et le serveur l'enregistre s'il est au compte.
   */
  const porterLeModele = (id: string | null) =>
    enregistrerLaTenue(
      (actuelle) => tenueAvecModele(actuelle, id),
      () => {
        setAcquis(null);
        setFamilierRecu(null);
        setModeleRecu((recu) => (recu && recu.id === id ? { ...recu, porte: true } : null));
        setReussite(id ? `Votre Gaulois a le corps « ${modeleParId(id)?.nom ?? "de ce Gaulois unique"} ».` : "Votre Gaulois retrouve son corps humain.");
      },
    );

  const { racine, scene, barre, panneau } = useSceneCollee(rayon, etat.kind);
  // Ce que la section des bannières montre : sa galerie dans « Bannière », sa seule pochette dans « Pochettes ». Cachée sous
  // un autre rayon, elle garde sa dernière forme : la galerie ne se dessine pas pour rien.
  const partieDesBannieres = useRef<"bannieres" | "pochette">("bannieres");
  if (rayon === RAYON_BANNIERE) partieDesBannieres.current = "bannieres";
  else if (rayon === RAYON_POCHETTES) partieDesBannieres.current = "pochette";
  // De même pour les Gaulois uniques : leurs modèles dans « Uniques », leur seule pochette dans « Pochettes ».
  const partieDesUniques = useRef<"modeles" | "pochette">("modeles");
  if (rayon === RAYON_UNIQUES) partieDesUniques.current = "modeles";
  else if (rayon === RAYON_POCHETTES) partieDesUniques.current = "pochette";

  if (etat.kind === "lecture") return <Loading label={pochettes ? "Lecture des boosters…" : "Lecture de la boutique…"} />;
  if (etat.kind === "erreur") return <Problem message={etat.message} onRetry={() => void lire()} />;

  const village = `${basePath()}${ADRESSE_VILLAGE}`;
  if (!etat.enregistree) {
    return (
      <div class="vestiaire" data-testid="boutique-sans-gaulois">
        <div class="vestiaire-scene">
          <ApercuGaulois tenue={TENUE_DE_DEPART} />
        </div>
        <div class="vestiaire-porte">
          <p class="text-lg">{messageDuRefus("no_gaulois")}</p>
          <div class="mt-5">
            <a class="btn btn-primary" href={village}>
              Créer mon Gaulois
            </a>
          </div>
        </div>
      </div>
    );
  }

  const miennes = mesOffres(offres);
  const demandes = marcheLu?.demandes ?? null;
  const mesDemandesAMoi = mesDemandes(demandes);
  const inventaireLu = boutique ? (lireBoutiqueDuMarche(boutique)?.inventaire ?? null) : null;
  const aServir = demandesAServir(demandes, inventaireLu);
  const soldeConnu = solde ?? boutique?.solde ?? null;
  const fermee = boutique && !boutique.peut_acheter ? raisonBoutiqueFermee(true) : null;
  // Le rayon d'objets ouvert, s'il en est un (et non celui des bannières ou des pochettes).
  const rayonObjets = estUnRayonDObjets(rayon) ? rayon : null;
  const possede = (id: string): number => (boutique && rayonObjets ? quantitePossedee(boutique.inventaire, rayonObjets, id) : 0);
  const range = rayonObjets ? rangerLaBoutique(rayonObjets, possede, offres, filtres[rayonObjets]) : null;
  const comptesDesOffres = offresParRayon(offres);
  // La boutique du rayon, en deux : ce qui est en rayon cette semaine, et ce qui revient plus tard.
  const enRayon = rayonObjets && range ? range.boutique.filter(([id]) => estEnRayon(tournante, { emplacement: rayonObjets, objet: id })) : [];
  const horsRayon = rayonObjets && range ? range.boutique.filter(([id]) => !estEnRayon(tournante, { emplacement: rayonObjets, objet: id })) : [];
  // Les demandes des autres membres dans ce rayon, à la rareté retenue.
  const demandesDuRayon = rayonObjets && range ? demandesDesAutres(demandes, rayonObjets).filter((d) => range.retenu === TOUT || d.rarete === range.retenu) : [];
  const demandesParRayon = (id: RayonBoutique): number => (estUnRayonDObjets(id) ? demandesDesAutres(demandes, id).length : 0);

  // Ce que le Gaulois essaie : son nom, son prix, qui le vend, et ce qui empêche de l'acheter.
  const offreEnEssai = offreEssayee(essai, offres);
  const ficheEnEssai = essai ? OBJETS[essai.emplacement][essai.objet] : undefined;
  const prixEssai = essai?.source === "boutique" ? prixDeLObjet(boutique?.prix, essai.emplacement, essai.objet) : (offreEnEssai?.prix ?? null);
  // Hors du rayon cette semaine : l'objet ne s'achète pas à la boutique, l'essayage dit quand il revient.
  const retourEssai = essai?.source === "boutique" ? retourDe(tournante, essai) : null;
  const raisonEssai = !essai ? null : retourEssai ? raisonHorsRayon(retourEssai) : essai.source === "boutique" ? raisonDeLEssai(essai, prixEssai, soldeConnu, fermee, miennes) : offreEnEssai && soldeConnu !== null ? raisonDeLOffre(offreEnEssai, soldeConnu, boutique?.inventaire ?? null, miennes) : null;
  // Le demander au marché : un objet de la boutique qu'on n'a pas, si le serveur connaît les demandes.
  const objetEssayeAuMarche = essai?.source === "boutique" ? objetDuMarche(essai.emplacement, essai.objet) : null;
  const peutDemander = objetEssayeAuMarche !== null && demandes !== null && marcheLu !== null && raisonDeNePasDemander(objetEssayeAuMarche, boutique?.inventaire ?? null, miennes, mesDemandesAMoi, marcheLu.demandesMax) === null;
  const acheterLEssai = (): void => {
    if (!essai || prixEssai === null) return;
    setProblemeFenetre(null);
    if (essai.source === "boutique") setFenetre({ kind: "achat", emplacement: essai.emplacement, id: essai.objet, prix: prixEssai });
    else if (offreEnEssai) setFenetre({ kind: "offre", offre: offreEnEssai });
  };
  const essaiAchetable = essai !== null && prixEssai !== null && !raisonEssai && (essai.source === "boutique" ? boutique !== null : offreEnEssai !== null);

  const achat = fenetre?.kind === "achat" ? objetPayant(fenetre.emplacement, fenetre.id) : null;
  // Ce que les fenêtres du marché lisent de la boutique déjà lue (ses prix, l'inventaire avec le nom de chaque objet).
  const pourLeMarche = boutique && lireBoutiqueDuMarche(boutique);
  const pochetteOuverte = fenetre?.kind === "pochette" || fenetre?.kind === "familiers" || fenetre?.kind === "stateres" || fenetre?.kind === "modeles" || fenetre?.kind === "cosmetique";

  // Le Gaulois unique à l'essai : ce qu'on peut en faire, son prix, et ce qui empêche de l'acheter.
  const modeleEnEssai = modeles.mes ? modeleParId(essaiModele) : null;
  const prixDuModeleEssaye = modeleEnEssai && modeles.mes ? modeles.mes.prix[modeleEnEssai.rarete] : 0;
  const modeleAAcheter = fenetre?.kind === "modele" ? modeleParId(fenetre.id) : null;
  const fermerLaFenetre = () => {
    setFenetre(null);
    setProblemeFenetre(null);
  };

  // Les fenêtres (achat, pochettes, marché), communes à la boutique et aux boosters.
  const fenetres = (
    <>
      {fenetre?.kind === "achat" && achat && boutique && (
        <DialogueAchat
          objet={achat.fiche}
          rarete={achat.fiche.rarete}
          vignette={vignetteDeLObjet(achat.emplacement, achat.objet, tenue)}
          fond={fondDeLObjet(achat.emplacement, achat.objet)}
          prix={fenetre.prix}
          solde={soldeConnu ?? boutique.solde}
          acheter={() => acheter(achat.emplacement, achat.objet, fenetre.prix)}
          onPorter={() => void porter({ emplacement: achat.emplacement, objet: achat.objet })}
          onFermer={fermerLaFenetre}
        />
      )}
      {/* Chaque fenêtre d'ouverture sait si sa pochette a été gagnée à la loterie : elle ne promet alors ni prix ni reste. */}
      {fenetre?.kind === "pochette" && boutique && (
        <PochetteGagneeIci.Provider value={Boolean(gagnees.surprise)}>
          <DialoguePochette
            prix={boutique.pochette.prix}
            solde={soldeConnu ?? boutique.solde}
            ouvrir={() => puisRelire(ouvrirPochette(boutique.pochette.prix))}
            objetDe={(tire) => OBJETS[tire.emplacement][tire.objet]}
            vignetteDe={(tire) => vignetteDeLObjet(tire.emplacement, tire.objet, tenue)}
            dejaPorte={(tire) => tenue[tire.emplacement] === tire.objet}
            onPorter={(tire) => void porter({ emplacement: tire.emplacement, objet: tire.objet })}
            suiteDuDouble={(tire) => {
              const ref = { emplacement: tire.emplacement, objet: tire.objet };
              const demande = meilleureDemande(demandes, ref);
              const rendu = revente?.objets.find((o) => o.emplacement === ref.emplacement && o.objet === ref.objet)?.rendu ?? null;
              return (
                <ChoixDuDouble
                  demande={demande}
                  marcheOuvert={marcheLu !== null}
                  rendu={rendu}
                  onServir={() => {
                    if (!demande) return;
                    setProblemeFenetre(null);
                    setFenetre({ kind: "servir", demande });
                  }}
                  onVendre={() => {
                    setProblemeFenetre(null);
                    setFenetre({ kind: "vente", initial: ref });
                  }}
                  onRevendre={() => {
                    setProblemeFenetre(null);
                    setFenetre({ kind: "revente", initial: ref });
                  }}
                />
              );
            }}
            onFermer={fermerLaFenetre}
          />
        </PochetteGagneeIci.Provider>
      )}
      {fenetre?.kind === "familiers" && familiers.mes && (
        <PochetteGagneeIci.Provider value={Boolean(gagnees.familiers)}>
          <DialogueFamiliers
            prix={familiers.mes.pochette.prix}
            solde={soldeConnu ?? familiers.mes.solde}
            village={village}
            ouvrir={() => puisRelire(ouvrirPochetteFamiliers(familiers.mes?.pochette.prix ?? 0))}
            dejaMontre={(id) => familiers.mes?.porte === id}
            onMontrer={(id) => void montrerLeFamilier(id)}
            onFermer={fermerLaFenetre}
          />
        </PochetteGagneeIci.Provider>
      )}
      {fenetre?.kind === "cosmetique" && cosmetiques.mes && (
        <DialogueCosmetique
          genre={fenetre.genre}
          prix={cosmetiques.mes.prix}
          solde={soldeConnu ?? cosmetiques.mes.solde}
          valeurs={cosmetiques.mes.valeurs}
          tenue={tenue}
          ouvrir={async () => {
            const issue = await cosmetiques.ouvrir(fenetre.genre, cosmetiques.mes?.prix ?? 0);
            if (issue.ok) {
              setBoutique((b) => b && { ...b, solde: issue.valeur.solde });
              setSolde(issue.valeur.solde);
            }
            return issue;
          }}
          onVendre={(recu) => {
            // Le double part à la fenêtre de vente du marché, une fois le marché relu : elle trouve le double dans ses `doubles`,
            // que le marché lu avant l'ouverture du booster ne connaît pas encore.
            void lireLeMarche(true).then((lu) => {
              if (!lu) return;
              setProblemeFenetre(null);
              setFenetre({ kind: "vente", initial: { emplacement: recu.genre, objet: recu.chose } });
            });
            void cosmetiques.lire();
          }}
          onFermer={() => {
            fermerLaFenetre();
            void cosmetiques.lire();
          }}
        />
      )}
      {fenetre?.kind === "stateres" && pochetteStateres.ma && (
        <PochetteGagneeIci.Provider value={Boolean(gagnees.stateres)}>
          <DialogueStateres ma={pochetteStateres.ma} solde={soldeConnu ?? pochetteStateres.ma.solde} ouvrir={() => puisRelire(ouvrirPochetteStateres(pochetteStateres.ma?.prix ?? 0))} onFermer={fermerLaFenetre} />
        </PochetteGagneeIci.Provider>
      )}
      {fenetre?.kind === "modeles" && modeles.mes && (
        <PochetteGagneeIci.Provider value={Boolean(gagnees.modeles)}>
          <DialogueModeles mes={modeles.mes} solde={soldeConnu ?? modeles.mes.solde} tenue={tenue} ouvrir={(prixVu) => puisRelire(ouvrirPochetteModeles(prixVu))} onPorter={(id) => void porterLeModele(id)} onFermer={fermerLaFenetre} />
        </PochetteGagneeIci.Provider>
      )}
      {fenetre?.kind === "modele" && modeleAAcheter && modeles.mes && (
        <DialogueAchatModele
          modele={modeleAAcheter}
          prix={fenetre.prix}
          solde={soldeConnu ?? modeles.mes.solde}
          tenue={tenue}
          acheter={() => acheterLeModele(modeleAAcheter.id, fenetre.prix)}
          onPorter={() => void porterLeModele(modeleAAcheter.id)}
          onFermer={fermerLaFenetre}
        />
      )}
      {fenetre?.kind === "offre" && marcheLu && (
        <DialogueOffre
          offre={fenetre.offre}
          solde={soldeConnu ?? marcheLu.solde}
          boutique={pourLeMarche}
          miennes={miennes}
          occupe={occupe}
          probleme={problemeFenetre}
          onAcheter={() => void acheterOffre(fenetre.offre)}
          onFermer={fermerLaFenetre}
        />
      )}
      {fenetre?.kind === "revente" && revente && <DialogueRevente revente={revente} occupe={occupe} probleme={problemeFenetre} initial={fenetre.initial ?? null} onRevendre={(objet, nom) => void revendre(objet, nom)} onFermer={fermerLaFenetre} />}
      {fenetre?.kind === "vente" && marcheLu && (
        <DialogueVente boutique={pourLeMarche} doubles={marcheLu.doubles} offresOuvertes={Math.max(miennes.length, marcheLu.mesOffresOuvertes)} offresMax={marcheLu.offresMax} occupe={occupe} probleme={problemeFenetre} initial={fenetre.initial ?? null} onVendre={(objet, prix) => void vendre(objet, prix)} onFermer={fermerLaFenetre} />
      )}
      {fenetre?.kind === "demande" && marcheLu && pourLeMarche && (
        <DialogueDemande
          objet={fenetre.objet}
          reference={pourLeMarche.prix[fenetre.objet.rarete]}
          solde={soldeConnu ?? marcheLu.solde}
          offre={offres.filter((o) => !o.a_moi && o.emplacement === fenetre.objet.emplacement && o.objet === fenetre.objet.objet).sort((a, b) => a.prix - b.prix)[0] ?? null}
          demandesOuvertes={mesDemandesAMoi.length}
          demandesMax={marcheLu.demandesMax}
          occupe={occupe}
          probleme={problemeFenetre}
          onDemander={(prix) => void poserDemande(fenetre.objet, prix)}
          onFermer={fermerLaFenetre}
        />
      )}
      {fenetre?.kind === "choix-demande" && marcheLu && (
        <DialogueChoixDemande
          inventaire={boutique?.inventaire ?? null}
          miennes={miennes}
          mesDemandes={mesDemandesAMoi}
          demandesMax={marcheLu.demandesMax}
          onChoisir={(objet) => {
            setProblemeFenetre(null);
            setFenetre({ kind: "demande", objet });
          }}
          onFermer={fermerLaFenetre}
        />
      )}
      {fenetre?.kind === "servir" && (
        <DialogueServir
          demande={fenetre.demande}
          rendu={revente?.objets.find((o) => o.emplacement === fenetre.demande.emplacement && o.objet === fenetre.demande.objet)?.rendu ?? null}
          occupe={occupe}
          probleme={problemeFenetre}
          onServir={() => void servirDemande(fenetre.demande)}
          onFermer={fermerLaFenetre}
        />
      )}
    </>
  );

  /*
   * « La boutique » seule, habillée en écran de jeu (21 novembre 2026, maquette validée par le pilote) : son titre, la
   * sélection de la semaine et son compte à rebours, la bourse, le marché en images (« je veux pas de texte mais des images
   * pour le marché » : des cases d'objets et leur prix, jamais le nom d'un membre), puis l'essayage à côté des rayons. Les
   * mêmes fonctions qu'avant, les mêmes fenêtres ; les pièces dessinées sont dans `BoutiqueDuJeu.tsx`, leur feuille dans
   * `19-jeu-boutique.css`. Les boosters gardent le dessin d'avant, plus bas.
   */
  if (!pochettes) {
    const ouvrir = (suite: Fenetre): void => {
      setProblemeFenetre(null);
      setFenetre(suite);
    };
    // Le rayon ouvert pour la première fois depuis le changement de la sélection : ses objets en rayon portent « Nouveau ».
    const rayonNeuf = rayonObjets !== null && rayonsDecouverts.has(rayonObjets);
    const nomEssaye = ficheEnEssai?.nom ?? "";
    return (
      <div ref={racine} class="boutique-jeu" data-testid="boutique">
        <div class="boutique-jeu-haut">
          {tournante && <SelectionDeLaSemaine changeLe={tournante.changeLe} maintenant={maintenant} regle={regleDeLaRotation(tournante.changeLe)} />}
          {bourse && (
            <div class="boutique-jeu-bourse">
              <h3 class="sr-only">Vos statères</h3>
              <Bourse bourse={bourse} solde={soldeConnu} />
            </div>
          )}
        </div>
        {panne && (
          <div data-testid="boutique-panne">
            <Problem message={bourse || boutique ? "Une partie de la boutique ne répond pas pour l'instant." : "La bourse et la boutique ne répondent pas pour l'instant."} onRetry={() => void lireLaBoutique()} />
          </div>
        )}

        {/* Le marché à part (maquette du 29 novembre 2026) : la boutique ne vend plus que ce que vend le jeu, et mène au marché. */}
        {marcheAPart && (
          <section class="boutique-jeu-vers-marche jeu-panneau jeu-n9" aria-labelledby="boutique-vers-marche-titre">
            <Icone nom="action-marche" classe="boutique-jeu-sous-titre-ic" />
            <h3 id="boutique-vers-marche-titre" class="boutique-jeu-vers-marche-titre">
              <Px t="Les échanges entre Gaulois ont leur écran" plie />
            </h3>
            <BoutonDuJeu t="Aller au marché" icone="action-marche" onClick={() => (location.hash = ANCRE_MARCHE)} />
          </section>
        )}
        {!marcheAPart && (
        <section id={ANCRE_MARCHE} class="boutique-jeu-marche jeu-panneau jeu-n9" aria-labelledby="boutique-membres-titre" data-testid="marche" data-etat={etatMarche.kind}>
          <div class="boutique-jeu-marche-tete">
            <Ruban t="Le marché" niveau={3} bleu id="boutique-membres-titre" icone="action-marche" />
            {marcheLu && (
              <div class="boutique-jeu-marche-actions">
                <BoutonDuJeu t="Vendre un objet" icone="action-vendre" onClick={() => ouvrir({ kind: "vente" })} testid="marche-vendre" />
                {/* Demander un objet qu'on n'a pas : seulement si le serveur connaît les demandes. */}
                {demandes !== null && pourLeMarche && <BoutonDuJeu t="Demander" bleu icone="action-demander" onClick={() => ouvrir({ kind: "choix-demande" })} testid="marche-demander" />}
                {/* Rendre un objet au jeu contre des statères : seulement si le serveur connaît la revente. */}
                {revente && (
                  <BoutonDuJeu
                    t="Revendre au jeu"
                    bleu
                    icone="action-revendre"
                    onClick={() => {
                      ouvrir({ kind: "revente" });
                      void lireLaRevente();
                    }}
                    testid="revente-ouvrir"
                  />
                )}
              </div>
            )}
          </div>
          {etatMarche.kind === "ferme" && (
            <p class="marche-mot place-mot-fort" data-testid="marche-ferme">
              {etatMarche.message}
            </p>
          )}
          {etatMarche.kind === "panne" && (
            <div data-testid="marche-panne">
              <Problem message={etatMarche.message} onRetry={() => void lireLeMarche(false)} />
            </div>
          )}
          {marcheLu && miennes.length > 0 && (
            <RangeeDeLots id="marche-vos-offres" titre="Vos offres" icone="action-vendre" compte={`${fmtInt(miennes.length)} sur ${fmtInt(marcheLu.offresMax)}`} testid="marche-mes-offres">
              {miennes.map((offre) => (
                <Lot
                  key={offre.id}
                  objet={offre}
                  sorte="mon-offre"
                  prix={offre.prix}
                  fin={finDeLOffre(offre.expire_le, maintenant)}
                  action={{ t: "Retirer", bleu: true, dit: `Retirer « ${offre.nom} », ${fmtInt(offre.prix)} statères`, disabled: occupe, onClick: () => void retirer(offre) }}
                  testid="marche-mon-offre"
                />
              ))}
            </RangeeDeLots>
          )}
          {/* Les demandes d'achat (19 novembre 2026) : ce que d'autres membres cherchent et qu'on a, puis ses propres demandes. */}
          {marcheLu && aServir.length > 0 && (
            <RangeeDeLots id="marche-a-servir-titre" titre="On cherche vos objets" icone="action-demander" compte={aServir.length > 1 ? `${fmtInt(aServir.length)} demandes` : "1 demande"} testid="marche-a-servir">
              {aServir.map((demande) => (
                <Lot
                  key={demande.id}
                  objet={demande}
                  sorte="a-servir"
                  prix={demande.prix}
                  fin={finDeLOffre(demande.expire_le, maintenant, "Demande finie")}
                  action={{ t: "Vendre", icone: "action-vendre", dit: `Vendre « ${demande.nom} », ${fmtInt(demande.prix)} statères`, disabled: occupe, onClick: () => ouvrir({ kind: "servir", demande }), testid: "marche-servir" }}
                  testid="marche-demande"
                />
              ))}
            </RangeeDeLots>
          )}
          {marcheLu && mesDemandesAMoi.length > 0 && (
            <RangeeDeLots id="marche-vos-demandes" titre="Vos demandes" icone="action-demander" compte={`${fmtInt(mesDemandesAMoi.length)} sur ${fmtInt(marcheLu.demandesMax)}, ${stateres(marcheLu.misDeCote)} mis de côté`} testid="marche-mes-demandes">
              {mesDemandesAMoi.map((demande) => (
                <Lot
                  key={demande.id}
                  objet={demande}
                  sorte="ma-demande"
                  prix={demande.prix}
                  fin={finDeLOffre(demande.expire_le, maintenant, "Demande finie")}
                  action={{ t: "Retirer", bleu: true, dit: `Retirer la demande de « ${demande.nom} », ${fmtInt(demande.prix)} statères`, disabled: occupe, onClick: () => void retirerDemande(demande) }}
                  testid="marche-ma-demande"
                />
              ))}
            </RangeeDeLots>
          )}
        </section>
        )}

        <div class="vestiaire boutique-page boutique-jeu-corps">
          <div ref={scene} class="vestiaire-scene boutique-jeu-essayage" data-familier={tailleDeLApercu(familiers.montre) ?? undefined}>
            <Ruban t="Essayage" niveau={3} bleu icone="action-essayage" />
            <ApercuGaulois tenue={modeleEnEssai ? tenueAvecModele(tenue, modeleEnEssai.id) : essai ? changerObjet(tenue, essai.emplacement, essai.objet) : tenue} familier={familiers.montre} decor={decor} />
            <div class="vestiaire-scene-actions">
              <div class="vestiaire-essai boutique-jeu-essai" role="status" data-testid="boutique-essai">
                {essai && ficheEnEssai && (
                  <>
                    <Px t={nomEssaye} plie classe="boutique-jeu-essai-nom" dit={`Essayage : ${nomEssaye}`} />
                    {prixEssai !== null && <PrixDuJeu valeur={prixEssai} classe="vestiaire-essai-prix" />}
                    {raisonEssai && (
                      <span class="vestiaire-essai-raison" data-testid="boutique-raison">
                        {raisonEssai}
                      </span>
                    )}
                    <span class="vestiaire-essai-actions boutique-jeu-essai-actions">
                      {essaiAchetable && prixEssai !== null && <BoutonDuJeu t="Acheter" icone="action-acheter" dit={`Acheter « ${nomEssaye} » pour ${stateres(prixEssai)}`} onClick={acheterLEssai} testid="boutique-acheter" />}
                      {peutDemander && objetEssayeAuMarche && <BoutonDuJeu t="Le demander" icone="action-demander" bleu={!retourEssai} dit="Le demander au marché" onClick={() => ouvrir({ kind: "demande", objet: objetEssayeAuMarche })} testid="boutique-demander" />}
                      {/* « Retirer » est le mot des offres qu'on retire du marché : ici, on arrête un essai. */}
                      <BoutonDuJeu t="Arrêter" bleu dit="Arrêter l'essai" onClick={() => essayer(null)} testid="boutique-fin-essai" />
                    </span>
                  </>
                )}
                {modeleEnEssai && modeles.mes && (
                  <EssaiDuModele
                    modele={modeleEnEssai}
                    action={actionDeLEssai(modeleEnEssai.id, modeles.mes)}
                    prix={prixDuModeleEssaye}
                    raison={raisonDeLAchat(modeles.mes, modeleEnEssai.id, soldeConnu ?? modeles.mes.solde, prixDuModeleEssaye)}
                    occupe={occupe}
                    onAcheter={() => setFenetre({ kind: "modele", id: modeleEnEssai.id, prix: prixDuModeleEssaye })}
                    onPorter={() => void porterLeModele(modeleEnEssai.id)}
                    onFin={() => essayerLeModele(null)}
                  />
                )}
                {!essai && !modeleEnEssai && <Px t="Touchez un objet pour l'essayer" couleur="doux" plie classe="boutique-jeu-invite" />}
              </div>
              {/* Ce qui vient de se passer, près du Gaulois : l'objet reçu se porte d'ici. Pendant qu'une fenêtre d'ouverture
                  tourne, elle se tait (voir plus bas, dans le dessin des boosters). */}
              <div class="boutique-avis" data-testid="boutique-avis">
                <Success message={pochetteOuverte ? null : reussite} />
                <Problem message={probleme} />
                {acquis && !pochetteOuverte && (
                  <p class="boutique-avis-suite">
                    {!acquis.porte && <BoutonDuJeu t="Le porter" icone="action-porter" disabled={occupe} onClick={() => void porter(acquis)} testid="boutique-porter" />}
                    <a href={`${village}#gaulois`} data-testid="boutique-vers-village">
                      Voir au vestiaire
                    </a>
                  </p>
                )}
                {modeleRecu && !pochetteOuverte && (
                  <p class="boutique-avis-suite">
                    {!modeleRecu.porte && <BoutonDuJeu t="Le porter" icone="action-porter" disabled={occupe} onClick={() => void porterLeModele(modeleRecu.id)} testid="uniques-porter-ici" />}
                    <a href={`${village}#gaulois`} data-testid="uniques-avis-village">
                      Voir au vestiaire
                    </a>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div id={ID_DES_RAYONS} class="vestiaire-colonne vestiaire-choix boutique-choix boutique-jeu-rayons">
            <h3 class="sr-only">Les rayons</h3>
            <OngletsDesRayons
              rayons={rayonsMontres}
              noms={NOMS_RAYONS}
              rayon={rayonChoisi}
              barre={barre}
              nouveaux={rayonsNouveaux}
              icone={(id) => ICONES_DES_RAYONS[id] ?? null}
              vignette={(id) => (estUnRayonDObjets(id) ? vignetteDeLObjet(id, tenue[id] ?? "", tenue) : id === RAYON_UNIQUES ? IMAGE_DU_RAYON_UNIQUES : id === RAYON_CARTES ? IMAGE_DU_RAYON_CARTES : id === RAYON_CADRES ? IMAGE_DU_RAYON_CADRES : IMAGE_DU_RAYON_BANNIERE)}
              // Les offres des membres d'abord, puis leurs demandes ; sinon la collection du rayon, ce qu'il possède sur ce qui existe.
              mention={(id) =>
                !estUnRayonDObjets(id)
                  ? null
                  : comptesDesOffres[id] > 0
                    ? motsDesOffres(comptesDesOffres[id])
                    : demandesParRayon(id) > 0
                      ? demandesParRayon(id) > 1
                        ? `${demandesParRayon(id)} demandes`
                        : "1 demande"
                      : boutique
                        ? motsDeLaCollection(collectionDuRayon(id, (objet) => quantitePossedee(boutique.inventaire, id, objet)))
                        : null
              }
              onChoisir={setRayon}
            />
            <div ref={panneau} id="boutique-panneau" class="vestiaire-panneau boutique-jeu-panneau" role="tabpanel" aria-labelledby={`boutique-rayon-${rayon}`} data-testid={`boutique-rayon-${rayon}`}>
              {rayonObjets && range && range.total > 0 && (
                <div class="boutique-jeu-filtres" role="group" aria-label="Montrer une rareté" data-testid="boutique-filtre">
                  <ChoixDeRarete filtre={TOUT} nombre={range.total} choisi={range.retenu === TOUT} onClick={() => setFiltres((f) => choisirFiltre(f, rayonObjets, TOUT))} />
                  {ORDRE_RARETES.map((rarete) => (
                    <ChoixDeRarete key={rarete} filtre={rarete} nombre={range.comptes[rarete]} choisi={range.retenu === rarete} onClick={() => setFiltres((f) => choisirFiltre(f, rayonObjets, rarete))} />
                  ))}
                </div>
              )}
              {!marcheAPart && range && range.offres.length > 0 && (
                <RangeeDeLots id="boutique-des-membres" titre="À vendre au marché" icone="action-vendre" testid="marche-offres">
                  {range.offres.map((offre) => {
                    const essayee = essai?.source === "marche" && essai.offre === offre.id;
                    return (
                      <Lot
                        key={offre.id}
                        objet={offre}
                        sorte="offre"
                        prix={offre.prix}
                        fin={finDeLOffre(offre.expire_le, maintenant)}
                        essai={{ essayee, testid: "marche-offre-essai", onEssai: () => essayer(essayee ? null : { source: "marche", offre: offre.id, emplacement: offre.emplacement, objet: offre.objet }) }}
                        action={{ t: "Acheter", icone: "action-acheter", dit: `Acheter « ${offre.nom} », ${fmtInt(offre.prix)} statères`, disabled: occupe, onClick: () => ouvrir({ kind: "offre", offre }) }}
                        testid="marche-offre"
                      />
                    );
                  })}
                </RangeeDeLots>
              )}
              {!marcheAPart && demandesDuRayon.length > 0 && (
                <RangeeDeLots id="boutique-demandes" titre="Demandé au marché" icone="action-demander" testid="marche-demandes">
                  {demandesDuRayon.map((demande) => (
                    <Lot
                      key={demande.id}
                      objet={demande}
                      sorte="demande"
                      prix={demande.prix}
                      fin={finDeLOffre(demande.expire_le, maintenant, "Demande finie")}
                      action={peutServir(demande, inventaireLu) ? { t: "Vendre", dit: `Vendre « ${demande.nom} », ${fmtInt(demande.prix)} statères`, disabled: occupe, onClick: () => ouvrir({ kind: "servir", demande }), testid: "marche-servir" } : undefined}
                      testid="marche-demande"
                    />
                  ))}
                </RangeeDeLots>
              )}
              {/* Les objets du rayon en grandes cartes qui défilent (28 novembre 2026, demande du pilote : le même défilé que les
                  bannières, les cartes et les cadres) : ceux de la sélection de la semaine d'abord, puis ceux qui reviennent plus
                  tard. La carte qu'un geste amène au milieu s'essaie sur le Gaulois ; un appui sur la carte du milieu l'essaie
                  ou arrête l'essai, comme le clic sur une case d'avant. */}
              {rayonObjets && enRayon.length + horsRayon.length > 0 && (
                <div class="vestiaire-rayon">
                  <SousTitre t="Boutique du clan" id="boutique-du-clan" icone={tournante ? "action-selection" : "boutique"}>
                    {tournante && (
                      <span class="boutique-jeu-compte tnum">
                        <span class="sr-only">, </span>
                        {enRayon.length} en rayon cette semaine
                      </span>
                    )}
                  </SousTitre>
                  <DefileDesObjets
                    key={rayonObjets}
                    objets={[...enRayon.map((e) => [e, false] as const), ...horsRayon.map((e) => [e, true] as const)].map(([[id, objet], hors]): ObjetDuDefile => {
                      const essayee = essai?.source === "boutique" && essai.emplacement === rayonObjets && essai.objet === id;
                      const retour = hors ? retourDe(tournante, { emplacement: rayonObjets, objet: id }) : null;
                      return {
                        id,
                        objet,
                        vignette: vignetteDeLObjet(rayonObjets, id, tenue),
                        fond: fondDeLObjet(rayonObjets, id),
                        prix: hors ? null : prixDeLObjet(boutique?.prix, rayonObjets, id),
                        mot: hors ? (retour ? motsDeLaCase(retour) : "Pas en rayon") : null,
                        marque: essayee ? "Essai" : null,
                        nouveau: rayonNeuf && !hors,
                        enVente: miennes.some((offre) => offre.emplacement === rayonObjets && offre.objet === id),
                        essai: essayee,
                      };
                    })}
                    choisie={essai?.source === "boutique" && essai.emplacement === rayonObjets ? essai.objet : vueDuRayon}
                    onChoisir={setVueDuRayon}
                    onGeste={(id) => essayer({ source: "boutique", emplacement: rayonObjets, objet: id })}
                    onActiver={(id) => {
                      const essayee = essai?.source === "boutique" && essai.emplacement === rayonObjets && essai.objet === id;
                      essayer(essayee ? null : { source: "boutique", emplacement: rayonObjets, objet: id });
                    }}
                    label={NOMS_RAYONS[rayonObjets]}
                    testid="boutique-cases"
                  />
                </div>
              )}
              {/* Les bannières de /gaulois, les cartes, les cadres et les Gaulois uniques : leurs sections et leurs défilés,
                  comme avant. Lues à la première ouverture de leur onglet, puis seulement cachées quand un autre rayon s'ouvre.
                  Après un achat, la bourse de la page prend le solde du serveur ; après un refus, elle se relit. */}
              {(bannieresOuvertes || rayon === RAYON_BANNIERE) && (
                <div hidden={rayon !== RAYON_BANNIERE}>
                  <SectionDesBannieres
                    kit={KIT_DU_DEFILE}
                    onPrixDeLaPochette={setPrixDesBannieres}
                    partie="bannieres"
                    tenue={etat.enregistree}
                    familier={familiers.montre}
                    solde={soldeConnu}
                    pochetteGagnee={Boolean(gagnees.bannieres)}
                    onSolde={(reste) => {
                      setBoutique((b) => b && { ...b, solde: reste });
                      setSolde(reste);
                    }}
                    onRefus={() => void lireLaBoutique()}
                  />
                </div>
              )}
              {(cartesOuvertes || rayon === RAYON_CARTES) && (
                <div hidden={rayon !== RAYON_CARTES}>
                  <SectionDesCartes
                    tenue={etat.enregistree}
                    familier={familiers.montre}
                    onSolde={(reste) => {
                      setBoutique((b) => b && { ...b, solde: reste });
                      setSolde(reste);
                    }}
                    onRefus={() => void lireLaBoutique()}
                  />
                </div>
              )}
              {(cadresOuverts || rayon === RAYON_CADRES) && (
                <div hidden={rayon !== RAYON_CADRES}>
                  <SectionDesCadres
                    tenue={etat.enregistree}
                    familier={familiers.montre}
                    onSolde={(reste) => {
                      setBoutique((b) => b && { ...b, solde: reste });
                      setSolde(reste);
                    }}
                    onRefus={() => void lireLaBoutique()}
                  />
                </div>
              )}
              {(uniquesOuverts || rayon === RAYON_UNIQUES) && (
                <div hidden={rayon !== RAYON_UNIQUES}>
                  <SectionDesModeles
                    partie="modeles"
                    etat={modeles.etat}
                    solde={soldeConnu}
                    pochetteGagnee={Boolean(gagnees.modeles)}
                    essaye={modeleEnEssai?.id ?? null}
                    occupe={occupe}
                    onEssayer={essayerLeModele}
                    onOuvrir={() => setFenetre({ kind: "modeles" })}
                    onHumain={() => void porterLeModele(null)}
                    onRelire={() => void modeles.lire()}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        {fenetres}
      </div>
    );
  }


  return (
    <div ref={racine} class="vestiaire boutique-page" data-testid="boutique">
      <div ref={scene} class="vestiaire-scene" data-familier={tailleDeLApercu(familiers.montre) ?? undefined}>
        <ApercuGaulois tenue={modeleEnEssai ? tenueAvecModele(tenue, modeleEnEssai.id) : essai ? changerObjet(tenue, essai.emplacement, essai.objet) : tenue} familier={familiers.montre} decor={decor} />
        <div class="vestiaire-scene-actions">
          <div class="vestiaire-essai" role="status" data-testid="boutique-essai">
            {essai && ficheEnEssai && (
              <>
                <span>
                  Essayage : <strong>{ficheEnEssai.nom}</strong>
                </span>
                {prixEssai !== null && <Prix montant={prixEssai} class="vestiaire-essai-prix" />}
                {offreEnEssai && <span class="boutique-essai-vendeur">Vendu par {offreEnEssai.vendeur}</span>}
                {raisonEssai && (
                  <span class="vestiaire-essai-raison" data-testid="boutique-raison">
                    {raisonEssai}
                  </span>
                )}
                <span class="vestiaire-essai-actions">
                  {essaiAchetable && (
                    <button type="button" class="chip chip-fort" onClick={acheterLEssai} data-testid="boutique-acheter">
                      Acheter
                    </button>
                  )}
                  {peutDemander && objetEssayeAuMarche && (
                    <button
                      type="button"
                      class={retourEssai ? "chip chip-fort" : "chip"}
                      onClick={() => {
                        setProblemeFenetre(null);
                        setFenetre({ kind: "demande", objet: objetEssayeAuMarche });
                      }}
                      data-testid="boutique-demander"
                    >
                      Le demander au marché
                    </button>
                  )}
                  {/* « Retirer » est le mot des offres qu'on retire du marché : ici, on arrête un essai. */}
                  <button type="button" class="chip" onClick={() => essayer(null)} data-testid="boutique-fin-essai">
                    Ne plus essayer
                  </button>
                </span>
              </>
            )}
            {modeleEnEssai && modeles.mes && (
              <EssaiDuModele
                modele={modeleEnEssai}
                action={actionDeLEssai(modeleEnEssai.id, modeles.mes)}
                prix={prixDuModeleEssaye}
                raison={raisonDeLAchat(modeles.mes, modeleEnEssai.id, soldeConnu ?? modeles.mes.solde, prixDuModeleEssaye)}
                occupe={occupe}
                onAcheter={() => setFenetre({ kind: "modele", id: modeleEnEssai.id, prix: prixDuModeleEssaye })}
                onPorter={() => void porterLeModele(modeleEnEssai.id)}
                onFin={() => essayerLeModele(null)}
              />
            )}
          </div>
          {/* Ce qui vient de se passer, près du Gaulois, qui reste en vue : l'objet reçu se porte d'ici. La seule zone de
              la page qui annonce un achat aux lecteurs d'écran ; le solde qui reste est dit dans la fenêtre. Pendant qu'une
              booster est ouvert, elle se tait : la carte n'est pas encore retournée, et la page, visible derrière la fenêtre, ne
              dirait pas avant lui ce qui est sorti. Elle parle quand la fenêtre se ferme. */}
          <div class="boutique-avis" data-testid="boutique-avis">
            <Success message={pochetteOuverte ? null : reussite} />
            <Problem message={probleme} />
            {acquis && !pochetteOuverte && (
              <p class="boutique-avis-suite">
                {!acquis.porte && (
                  <button type="button" class="chip chip-fort" disabled={occupe} onClick={() => void porter(acquis)} data-testid="boutique-porter">
                    {occupe ? "Enregistrement…" : "Le porter"}
                  </button>
                )}
                <a href={`${village}#gaulois`} data-testid="boutique-vers-village">
                  Voir au vestiaire
                </a>
              </p>
            )}
            {modeleRecu && !pochetteOuverte && (
              <p class="boutique-avis-suite">
                {!modeleRecu.porte && (
                  <button type="button" class="chip chip-fort" disabled={occupe} onClick={() => void porterLeModele(modeleRecu.id)} data-testid="uniques-porter-ici">
                    {occupe ? "Enregistrement…" : "Le porter"}
                  </button>
                )}
                <a href={`${village}#gaulois`} data-testid="uniques-avis-village">
                  Voir au vestiaire
                </a>
              </p>
            )}
            {familierRecu && !pochetteOuverte && (
              <p class="boutique-avis-suite">
                {!familierRecu.montre && (
                  <button type="button" class="chip chip-fort" disabled={occupe} onClick={() => void montrerLeFamilier(familierRecu.id)} data-testid="familiers-montrer-ici">
                    {occupe ? "Enregistrement…" : "Le montrer"}
                  </button>
                )}
                <a href={`${village}#gaulois`} data-testid="familiers-avis-village">
                  Voir au vestiaire
                </a>
              </p>
            )}
          </div>
        </div>
      </div>

      <div class="vestiaire-colonne">
        <h3 class="sr-only">Vos statères</h3>
        {bourse && (
          <div class="boutique-tete">
            <Bourse bourse={bourse} solde={soldeConnu} />
          </div>
        )}
        {panne && (
          <div data-testid="boutique-panne">
            <Problem message={bourse || boutique ? "Une partie de la boutique ne répond pas pour l'instant." : "La bourse et la boutique ne répondent pas pour l'instant."} onRetry={() => void lireLaBoutique()} />
          </div>
        )}

        {!pochettes && (
        <section id={ANCRE_MARCHE} class="boutique-membres sentier-carte" data-ton="bleu" aria-labelledby="boutique-membres-titre" data-testid="marche" data-etat={etatMarche.kind}>
          <div class="boutique-membres-tete sentier-carte-tete">
            {/* La même carte que celles du sentier (17 novembre 2026) : une bourse de marchand pour dessin. */}
            <span class="sentier-carte-dessin" aria-hidden="true">
              <Pixels largeur={BOURSE_DU_MARCHE.largeur} hauteur={BOURSE_DU_MARCHE.hauteur} cases={BOURSE_DU_MARCHE.cases} echelle={2} />
            </span>
            <h3 id="boutique-membres-titre">
              Le marché des membres
            </h3>
            {marcheLu && (
              <div class="boutique-membres-actions">
                <button
                  type="button"
                  class="btn btn-secondary"
                  onClick={() => {
                    setProblemeFenetre(null);
                    setFenetre({ kind: "vente" });
                  }}
                  data-testid="marche-vendre"
                >
                  Vendre un objet
                </button>
                {/* Rendre un objet au jeu contre des statères : seulement si le serveur connaît la revente. */}
                {revente && (
                  <button
                    type="button"
                    class="btn btn-ghost"
                    onClick={() => {
                      setProblemeFenetre(null);
                      setFenetre({ kind: "revente" });
                      void lireLaRevente();
                    }}
                    data-testid="revente-ouvrir"
                  >
                    Revendre au jeu
                  </button>
                )}
              </div>
            )}
          </div>
          {etatMarche.kind === "ferme" && (
            <p class="marche-mot place-mot-fort" data-testid="marche-ferme">
              {etatMarche.message}
            </p>
          )}
          {etatMarche.kind === "panne" && (
            <div data-testid="marche-panne">
              <Problem message={etatMarche.message} onRetry={() => void lireLeMarche(false)} />
            </div>
          )}
          {marcheLu && miennes.length > 0 && (
            <details class="fold boutique-mes-offres" open={mesOffresOuvertes} onToggle={(e) => setMesOffresOuvertes(e.currentTarget.open)} data-testid="marche-mes-offres">
              <summary>
                Vos offres{" "}
                <span class="info-discrete">
                  {fmtInt(miennes.length)} sur {fmtInt(marcheLu.offresMax)}
                </span>
              </summary>
              <ul class="marche-offres">
                {miennes.map((offre) => (
                  <MonOffre key={offre.id} offre={offre} maintenant={maintenant} occupe={occupe} onRetirer={() => void retirer(offre)} />
                ))}
              </ul>
            </details>
          )}
          {/* Les demandes d'achat (19 novembre 2026) : ce que d'autres membres cherchent et qu'on a, ouvert d'abord, puis ses
              propres demandes et ce qu'elles mettent de côté. */}
          {marcheLu && aServir.length > 0 && (
            <details class="fold boutique-mes-offres" open data-testid="marche-a-servir">
              <summary>
                Des membres cherchent vos objets{" "}
                <span class="info-discrete">{aServir.length > 1 ? `${fmtInt(aServir.length)} demandes` : "1 demande"}</span>
              </summary>
              <ul class="marche-offres">
                {aServir.map((demande) => (
                  <Demande
                    key={demande.id}
                    demande={demande}
                    maintenant={maintenant}
                    servable
                    occupe={occupe}
                    onServir={() => {
                      setProblemeFenetre(null);
                      setFenetre({ kind: "servir", demande });
                    }}
                  />
                ))}
              </ul>
            </details>
          )}
          {marcheLu && mesDemandesAMoi.length > 0 && (
            <details class="fold boutique-mes-offres" open={mesDemandesOuvertes} onToggle={(e) => setMesDemandesOuvertes(e.currentTarget.open)} data-testid="marche-mes-demandes">
              <summary>
                Vos demandes{" "}
                <span class="info-discrete">
                  {fmtInt(mesDemandesAMoi.length)} sur {fmtInt(marcheLu.demandesMax)}, {stateres(marcheLu.misDeCote)} mis de côté
                </span>
              </summary>
              <ul class="marche-offres">
                {mesDemandesAMoi.map((demande) => (
                  <MaDemande key={demande.id} demande={demande} maintenant={maintenant} occupe={occupe} onRetirer={() => void retirerDemande(demande)} />
                ))}
              </ul>
            </details>
          )}
        </section>
        )}

        <div id={ID_DES_RAYONS} class="vestiaire-choix boutique-choix">
          {!pochettes && <h3 class="sr-only">Les rayons</h3>}
          {!pochettes && (
          <div ref={barre} class="vestiaire-barre">
            <BarreDesRayons
              prefixe="boutique"
              label="Les rayons de la boutique"
              rayons={rayonsMontres}
              noms={NOMS_RAYONS}
              rayon={rayonChoisi}
              vignette={(id) => (estUnRayonDObjets(id) ? vignetteDeLObjet(id, tenue[id] ?? "", tenue) : id === RAYON_UNIQUES ? IMAGE_DU_RAYON_UNIQUES : id === RAYON_CARTES ? IMAGE_DU_RAYON_CARTES : id === RAYON_CADRES ? IMAGE_DU_RAYON_CADRES : IMAGE_DU_RAYON_BANNIERE)}
              // Les offres des membres d'abord ; sinon la collection du rayon, ce qu'il possède sur ce qui existe.
              mention={(id) =>
                !estUnRayonDObjets(id)
                  ? null
                  : comptesDesOffres[id] > 0
                    ? motsDesOffres(comptesDesOffres[id])
                    : demandesParRayon(id) > 0
                      ? demandesParRayon(id) > 1
                        ? `${demandesParRayon(id)} demandes`
                        : "1 demande"
                      : boutique
                        ? motsDeLaCollection(collectionDuRayon(id, (objet) => quantitePossedee(boutique.inventaire, id, objet)))
                        : null
              }
              onChoisir={setRayon}
            />
          </div>
          )}
          <div ref={panneau} id="boutique-panneau" class="vestiaire-panneau" role={pochettes ? undefined : "tabpanel"} aria-labelledby={pochettes ? undefined : `boutique-rayon-${rayon}`} data-testid={`boutique-rayon-${rayon}`}>
            {rayonObjets && range && range.total > 0 && (
              <div class="vestiaire-filtre" role="group" aria-label="Montrer une rareté" data-testid="boutique-filtre">
                <ChoixDeFiltre filtre={TOUT} nom="Tout" nombre={range.total} choisi={range.retenu === TOUT} onClick={() => setFiltres((f) => choisirFiltre(f, rayonObjets, TOUT))} />
                {ORDRE_RARETES.map((rarete) => (
                  <ChoixDeFiltre key={rarete} filtre={rarete} nom={RARETES[rarete].nom} nombre={range.comptes[rarete]} choisi={range.retenu === rarete} onClick={() => setFiltres((f) => choisirFiltre(f, rayonObjets, rarete))} />
                ))}
              </div>
            )}
            {rayonObjets && tournante && (
              <p class="boutique-rotation" data-testid="boutique-rotation">
                {regleDeLaRotation(tournante.changeLe)}
              </p>
            )}
            {range && range.offres.length > 0 && (
              <div class="vestiaire-rayon">
                <h4 id="boutique-des-membres" class="vestiaire-boutique">
                  Vendu par des membres
                </h4>
                <ul class="marche-offres" aria-labelledby={`boutique-rayon-${rayon} boutique-des-membres`} data-testid="marche-offres">
                  {range.offres.map((offre) => (
                    <Offre
                      key={offre.id}
                      offre={offre}
                      maintenant={maintenant}
                      essayee={essai?.source === "marche" && essai.offre === offre.id}
                      occupe={occupe}
                      onEssai={() => essayer(essai?.source === "marche" && essai.offre === offre.id ? null : { source: "marche", offre: offre.id, emplacement: offre.emplacement, objet: offre.objet })}
                      onAcheter={() => {
                        setProblemeFenetre(null);
                        setFenetre({ kind: "offre", offre });
                      }}
                    />
                  ))}
                </ul>
              </div>
            )}
            {demandesDuRayon.length > 0 && (
              <div class="vestiaire-rayon">
                <h4 id="boutique-demandes" class="vestiaire-boutique">
                  Demandé par des membres
                </h4>
                <ul class="marche-offres" aria-labelledby={`boutique-rayon-${rayon} boutique-demandes`} data-testid="marche-demandes">
                  {demandesDuRayon.map((demande) => (
                    <Demande
                      key={demande.id}
                      demande={demande}
                      maintenant={maintenant}
                      servable={peutServir(demande, inventaireLu)}
                      occupe={occupe}
                      onServir={() => {
                        setProblemeFenetre(null);
                        setFenetre({ kind: "servir", demande });
                      }}
                    />
                  ))}
                </ul>
              </div>
            )}
            {rayonObjets && enRayon.length > 0 && (
              <div class="vestiaire-rayon">
                <h4 id="boutique-du-clan" class="vestiaire-boutique">
                  {tournante ? "En rayon cette semaine" : "Boutique du clan"}
                </h4>
                <div class="cases cc-grille" role="group" aria-labelledby={`boutique-rayon-${rayon} boutique-du-clan`} data-testid="boutique-cases">
                  {enRayon.map(([id, objet]) => {
                    const essayee = essai?.source === "boutique" && essai.emplacement === rayonObjets && essai.objet === id;
                    return (
                      <Case
                        key={id}
                        objet={objet}
                        vignette={vignetteDeLObjet(rayonObjets, id, tenue)}
                        fond={fondDeLObjet(rayonObjets, id)}
                        portee={false}
                        essayee={essayee}
                        vente={{ prix: prixDeLObjet(boutique?.prix, rayonObjets, id) }}
                        enVente={miennes.some((offre) => offre.emplacement === rayonObjets && offre.objet === id)}
                        onClick={() => essayer(essayee ? null : { source: "boutique", emplacement: rayonObjets, objet: id })}
                      />
                    );
                  })}
                </div>
              </div>
            )}
            {rayonObjets && horsRayon.length > 0 && (
              <div class="vestiaire-rayon">
                <h4 id="boutique-hors-rayon" class="vestiaire-boutique">
                  Pas en rayon cette semaine
                </h4>
                <div class="cases cc-grille" role="group" aria-labelledby={`boutique-rayon-${rayon} boutique-hors-rayon`} data-testid="boutique-hors-rayon">
                  {horsRayon.map(([id, objet]) => {
                    const essayee = essai?.source === "boutique" && essai.emplacement === rayonObjets && essai.objet === id;
                    const retour = retourDe(tournante, { emplacement: rayonObjets, objet: id });
                    return (
                      <Case
                        key={id}
                        objet={objet}
                        vignette={vignetteDeLObjet(rayonObjets, id, tenue)}
                        fond={fondDeLObjet(rayonObjets, id)}
                        portee={false}
                        essayee={essayee}
                        vente={{ prix: prixDeLObjet(boutique?.prix, rayonObjets, id), revient: retour ? motsDeLaCase(retour) : null }}
                        enVente={miennes.some((offre) => offre.emplacement === rayonObjets && offre.objet === id)}
                        onClick={() => essayer(essayee ? null : { source: "boutique", emplacement: rayonObjets, objet: id })}
                      />
                    );
                  })}
                </div>
              </div>
            )}
            {/* Les pochettes : les boosters qui défilent, puis la carte de celui du milieu ; celles des bannières et des Gaulois
                uniques viennent de leurs sections, juste dessous. Une fonction en panne n'emporte pas les autres pochettes. */}
            {rayon === RAYON_POCHETTES && (
              <>
                {gagneesEnMots.length > 0 && (
                  <p class="pochettes-gagnees bst-gagnes" data-testid="pochettes-gagnees">
                    <Icone nom="loterie" />
                    <span>Offerts ou gagnés à la loterie, à ouvrir sans rien payer : {gagneesEnMots.join(", ")}.</span>
                  </p>
                )}
                {/* Les huit boosters en cartes qui défilent (29 novembre 2026, à la place de l'étal) : celui du milieu montre sa
                    carte dessous, seule. */}
                <DefileDesBoosters
                  choisie={pochetteSurLEtal}
                  gagnees={gagnees}
                  prix={{
                    surprise: boutique?.pochette.prix ?? null,
                    stateres: pochetteStateres.ma?.prix ?? null,
                    familiers: familiers.mes?.pochette.prix ?? null,
                    fanions: cosmetiques.mes?.prix ?? null,
                    bannieres: prixDesBannieres,
                    cadres: cosmetiques.mes?.prix ?? null,
                    effets: cosmetiques.mes?.prix ?? null,
                    modeles: modeles.etat.kind === "pret" ? modeles.etat.mes.pochette.prix : null,
                  }}
                  dessins={{
                    surprise: <PaquetEnImage sorte="surprise" classe="bst-defile-paquet" />,
                    stateres: <PaquetEnImage sorte="stateres" classe="bst-defile-paquet" />,
                    familiers: <PaquetEnImage sorte="familiers" classe="bst-defile-paquet" />,
                    fanions: <PaquetEnImage sorte="fanions" classe="bst-defile-paquet" />,
                    bannieres: <PaquetEnImage sorte="bannieres" classe="bst-defile-paquet" />,
                    cadres: <PaquetEnImage sorte="cadres" classe="bst-defile-paquet" />,
                    effets: <PaquetEnImage sorte="effets" classe="bst-defile-paquet" />,
                    modeles: <PaquetEnImage sorte="modeles" classe="bst-defile-paquet" />,
                  }}
                  onChoisir={setPochetteChoisie}
                />
                {((pochetteSurLEtal === "surprise" && boutique) || (pochetteSurLEtal === "stateres" && pochetteStateres.ma)) && (
                  <div class="pochettes-tiers" data-seule="" data-testid="pochettes-tiers">
                    {pochetteSurLEtal === "surprise" && boutique && <Pochette boutique={boutique} solde={avecBon("surprise", soldeConnu ?? boutique.solde, boutique.pochette.prix)} fermee={fermee} gagnees={gagnees.surprise ?? 0} onOuvrir={() => setFenetre({ kind: "pochette" })} />}
                    {pochetteSurLEtal === "stateres" && pochetteStateres.ma && (
                      <PochetteStateres ma={pochetteStateres.ma} solde={avecBon("stateres", soldeConnu ?? pochetteStateres.ma.solde, pochetteStateres.ma.prix)} gagnees={gagnees.stateres ?? 0} onOuvrir={() => setFenetre({ kind: "stateres" })} />
                    )}
                  </div>
                )}
                {pochetteSurLEtal === "familiers" && familiers.mes && <PochetteFamiliers mes={familiers.mes} solde={avecBon("familiers", soldeConnu ?? familiers.mes.solde, familiers.mes.pochette.prix)} gagnees={gagnees.familiers ?? 0} onOuvrir={() => setFenetre({ kind: "familiers" })} />}
                {pochetteSurLEtal === "stateres" && pochetteStateres.etat.kind === "panne" && (
                  <div data-testid="pochette-stateres-panne">
                    <Problem message="Le booster de statères ne répond pas pour l'instant." onRetry={() => void pochetteStateres.lire()} />
                  </div>
                )}
                {genreSurLEtal && cosmetiques.mes && cosmetiques.mes[genreSurLEtal] && (
                  <div class="pochettes-tiers" data-seule="" data-testid="pochettes-tiers">
                    <FicheDesCosmetiques key={genreSurLEtal} genre={genreSurLEtal} mes={cosmetiques.mes} solde={soldeConnu ?? cosmetiques.mes.solde} onOuvrir={() => setFenetre({ kind: "cosmetique", genre: genreSurLEtal })} />
                  </div>
                )}
                {genreSurLEtal && (cosmetiques.etat.kind === "panne" || (cosmetiques.mes !== null && cosmetiques.mes[genreSurLEtal] === null)) && (
                  <div data-testid="boosters-cosmetiques-panne">
                    <Problem message="Ce booster ne répond pas pour l'instant." onRetry={() => void cosmetiques.lire()} />
                  </div>
                )}
                {pochetteSurLEtal === "familiers" && familiers.etat.kind === "panne" && (
                  <div data-testid="familiers-panne">
                    <Problem message="Le booster des familiers ne répond pas pour l'instant." onRetry={() => void familiers.lire()} />
                  </div>
                )}
              </>
            )}
            {/* Les bannières de /gaulois : derrière la tenue enregistrée, jamais derrière un essayage. Après un achat, la
                bourse de la page prend le solde que le serveur a répondu ; après un refus, elle se relit. Lues à la
                première ouverture de leur onglet ou de celui des pochettes, puis seulement cachées quand un autre rayon
                s'ouvre. Une seule section pour les deux onglets : dans « Pochettes », elle ne montre que sa pochette. */}
            {(bannieresOuvertes || rayon === RAYON_BANNIERE || rayon === RAYON_POCHETTES) && (
              <div hidden={rayon !== RAYON_BANNIERE && !(rayon === RAYON_POCHETTES && pochetteSurLEtal === "bannieres")}>
                <SectionDesBannieres
                  kit={KIT_DU_DEFILE}
                  FenetreDuBooster={DialoguePochetteBannieres}
                  FicheDuBooster={FicheDesBannieres}
                  boostersGagnes={gagnees.bannieres ?? 0}
                  onPrixDeLaPochette={setPrixDesBannieres}
                  partie={partieDesBannieres.current}
                  tenue={etat.enregistree}
                  familier={familiers.montre}
                  solde={soldeConnu}
                  pochetteGagnee={Boolean(gagnees.bannieres)}
                  onSolde={(reste) => {
                    setBoutique((b) => b && { ...b, solde: reste });
                    setSolde(reste);
                    // Une pochette des bannières vient peut-être de s'ouvrir avec un bon de la loterie.
                    if (pochettes) relireLesGagnees();
                  }}
                  onRefus={() => void lireLaBoutique()}
                />
              </div>
            )}
            {/* Les cartes : les finitions de la carte du podium, essayées sur le Gaulois enregistré. Après un achat, la bourse
                de la page prend le solde que le serveur a répondu ; après un refus, elle se relit. */}
            {(cartesOuvertes || rayon === RAYON_CARTES) && (
              <div hidden={rayon !== RAYON_CARTES}>
                <SectionDesCartes
                  tenue={etat.enregistree}
                  familier={familiers.montre}
                  onSolde={(reste) => {
                    setBoutique((b) => b && { ...b, solde: reste });
                    setSolde(reste);
                  }}
                  onRefus={() => void lireLaBoutique()}
                />
              </div>
            )}
            {/* Les cadres animés de la carte, essayés sur le Gaulois enregistré : mêmes règles que les cartes. */}
            {(cadresOuverts || rayon === RAYON_CADRES) && (
              <div hidden={rayon !== RAYON_CADRES}>
                <SectionDesCadres
                  tenue={etat.enregistree}
                  familier={familiers.montre}
                  onSolde={(reste) => {
                    setBoutique((b) => b && { ...b, solde: reste });
                    setSolde(reste);
                  }}
                  onRefus={() => void lireLaBoutique()}
                />
              </div>
            )}
            {/* Les Gaulois uniques : leur pochette et les onze modèles, qui s'essaient sur le Gaulois de la page. Lus à la
                première ouverture de leur onglet ou de celui des pochettes, puis seulement cachés quand un autre rayon
                s'ouvre. Dans « Pochettes », la section ne montre que leur pochette. */}
            {(uniquesOuverts || rayon === RAYON_UNIQUES || rayon === RAYON_POCHETTES) && (
              <div hidden={rayon !== RAYON_UNIQUES && !(rayon === RAYON_POCHETTES && pochetteSurLEtal === "modeles")}>
                <SectionDesModeles
                  partie={partieDesUniques.current}
                  etat={modeles.etat}
                  solde={soldeConnu}
                  pochetteGagnee={Boolean(gagnees.modeles)}
                  boostersGagnes={gagnees.modeles ?? 0}
                  essaye={modeleEnEssai?.id ?? null}
                  occupe={occupe}
                  onEssayer={essayerLeModele}
                  onOuvrir={() => setFenetre({ kind: "modeles" })}
                  onHumain={() => void porterLeModele(null)}
                  onRelire={() => void modeles.lire()}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {fenetres}
    </div>
  );
}
