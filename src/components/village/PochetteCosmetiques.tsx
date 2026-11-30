import { useCallback, useEffect, useState } from "preact/hooks";
import { ServerError, basePath, call } from "../../lib/compte/api";
import { TENUE_DE_DEPART, type Tenue } from "../../lib/gaulois";
import { carteDeRarete, type CarteDeScene } from "../../lib/jeu/boosters";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import {
  NOMBRE_DE_BANNIERES_DU_BOOSTER,
  NOMS_DU_GENRE,
  RARETES_COSMETIQUES,
  SORTE_DU_GENRE,
  choseDuCatalogue,
  lireBoostersCosmetiques,
  lireOuvertureCosmetique,
  refusDuBoosterCosmetique,
  type GenreCosmetique,
  type MesBoostersCosmetiques,
  type OuvertureCosmetique,
} from "../../lib/village/boosters-cosmetiques";
import { CADRES, cadreParId } from "../../lib/village/cadres";
import { CARTES, finitionParId } from "../../lib/village/cartes";
import { manque, pourcent, stateres } from "../../lib/village/ecran-boutique";
import type { Issue } from "./BoutiqueDialogue";
import { CarteAnimee } from "./CarteAnimee";
import { CarteDeBanniereCouchee, charger as chargerLesBannieres } from "./Bannieres";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { BoutonDesBoosters, ConfirmerLeBooster, FenetreDuBooster, FicheDuBooster, ResteEnPixels, StateresEnPixels } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";

/**
 * Les boosters des cadres et des effets (29 novembre 2026, maquette validée par le pilote : « Oui, construis-les ») : sous
 * l'étal, la fiche du booster choisi ; dans sa fenêtre, l'ouverture validée le 21 novembre 2026, qui retourne la carte du
 * cadre ou de l'effet que le serveur a déjà tiré, portée par la carte animée du Gaulois. Un exemplaire déjà à soi est un
 * double, qui se vend au marché. Le serveur décide de tout (`boosters-cosmetiques.ts`).
 */

type Etat = { kind: "lecture" } | { kind: "panne" } | { kind: "pret"; mes: MesBoostersCosmetiques };

/** Les deux boosters du compte : lus à la première ouverture de « Les boosters », puis relus à la fermeture de chaque fenêtre. */
export function useBoostersCosmetiques() {
  const [etat, setEtat] = useState<Etat>({ kind: "lecture" });
  const lire = useCallback(async (): Promise<MesBoostersCosmetiques | null> => {
    const mes = lireBoostersCosmetiques(await call<unknown>("get_boosters_cosmetiques").catch(() => null));
    setEtat(mes ? { kind: "pret", mes } : { kind: "panne" });
    return mes;
  }, []);
  const ouvrir = useCallback(async (genre: GenreCosmetique, prix: number): Promise<Issue<OuvertureCosmetique>> => {
    try {
      const recu = lireOuvertureCosmetique(await call<unknown>("ouvrir_booster_cosmetique", { p_genre: genre, p_prix_vu: prix }));
      if (!recu) {
        void lire();
        return { ok: false, message: "La réponse du serveur est illisible. Rechargez la page." };
      }
      // La collection de la fiche ne change qu'à la fermeture de la fenêtre (`lire`) : derrière la fenêtre, elle dirait ce
      // qui est sorti avant que la carte soit retournée.
      return { ok: true, valeur: recu };
    } catch (e) {
      // Un refus (prix changé, solde trop court…) : la page relit les boosters, la fenêtre dit pourquoi.
      void lire();
      return { ok: false, message: refusDuBoosterCosmetique(e instanceof ServerError ? e.code : "network") };
    }
  }, [lire]);
  return { etat, mes: etat.kind === "pret" ? etat.mes : null, lire, ouvrir };
}

/** Pourquoi le compte ne peut pas ouvrir ce booster, en mots ; `null` s'il le peut. */
function raisonFermee(mes: MesBoostersCosmetiques, solde: number): string | null {
  if (!mes.peutAcheter) return "Ce booster s'ouvre une fois votre compte validé et votre Gaulois créé.";
  if (mes.god) return "Pendant un essai du mode GOD, ce booster ne s'ouvre pas.";
  const il_manque = manque(solde, mes.prix);
  return il_manque > 0 ? `Il vous manque ${stateres(il_manque)}.` : null;
}

/** La fiche d'un des deux boosters, sous l'étal : son paquet, son prix, la collection du compte, ses chances et sa règle. */
export function FicheDesCosmetiques({ genre, mes, solde, onOuvrir }: { genre: GenreCosmetique; mes: MesBoostersCosmetiques; solde: number; onOuvrir: () => void }) {
  const noms = NOMS_DU_GENRE[genre];
  const total = genre === "cadre" ? CADRES.length : genre === "carte" ? CARTES.length : NOMBRE_DE_BANNIERES_DU_BOOSTER;
  const collection = mes[genre] ?? { possedes: [], doubles: {} };
  const doubles = Object.values(collection.doubles).reduce((s, n) => s + n, 0);
  const compte = `${collection.possedes.length} sur ${total} à vous${doubles > 0 ? `, ${doubles} ${doubles > 1 ? "doubles" : "double"}` : ""}`;
  return (
    <FicheDuBooster
      sorte={SORTE_DU_GENRE[genre]}
      nom={noms.booster}
      testid={`booster-${genre}`}
      album={null}
      contenu={`${total} ${noms.des}`}
      prix={mes.prix}
      compte={compte}
      raison={raisonFermee(mes, solde)}
      onOuvrir={onOuvrir}
      lignes={RARETES_COSMETIQUES.map((rarete) => ({ kind: "rarete" as const, rarete, chance: pourcent(mes.chances[rarete]) }))}
      regle={
        <p>
          {genre === "cadre" ? "Un cadre" : genre === "carte" ? "Un effet" : "Une bannière"} déjà à vous peut ressortir : ce double se vend au marché, de {stateres(mes.valeurs.commun)} à {stateres(mes.valeurs.legendaire)} au plus selon
          sa rareté.{genre === "banniere" ? " Les trésors restent au booster des trésors, jamais au marché." : ""}
        </p>
      }
    />
  );
}

/** La bannière que le membre montre, pour poser sa carte dessus ; `undefined` tant qu'elle n'est pas lue ou s'il n'en a pas. */
function useFondDeBanniere(): string | undefined {
  const [fond, setFond] = useState<string | undefined>(undefined);
  useEffect(() => {
    void call<unknown>("get_mes_bannieres").then(
      (reponse) => {
        const porte = typeof reponse === "object" && reponse !== null ? (reponse as { porte?: unknown }).porte : null;
        if (typeof porte === "string" && /^[a-z]+(-[a-z]+)*$/.test(porte)) setFond(`--banniere:url("${basePath()}/bannieres/${porte}.png")`);
      },
      () => undefined,
    );
  }, []);
  return fond;
}

type LibDesBannieres = Awaited<ReturnType<typeof chargerLesBannieres>>;

/**
 * La carte de ce qui est reçu : pour un cadre ou un effet, la carte des cosmétiques dont l'image est la carte animée du
 * Gaulois qui le porte ; pour une bannière, la carte couchée du rayon des bannières (`CarteDeBanniereCouchee`).
 */
function CarteDeLaChose({ recu, tenue, fond, lib }: { recu: OuvertureCosmetique; tenue: Tenue; fond: string | undefined; lib: LibDesBannieres | null }) {
  if (recu.genre === "banniere") {
    const b = lib?.banniereParId(recu.chose);
    return b && lib ? <CarteDeBanniereCouchee lib={lib} carte={{ id: b.id, nom: b.nom, rarete: b.rarete, prix: null, mot: null, marque: null }} grande testid="booster-banniere-tirage" /> : null;
  }
  const chose = choseDuCatalogue(recu.genre, recu.chose);
  if (!chose) return null;
  const image = (
    <span class="bst-cosmetique" style={fond}>
      <CarteAnimee finition={recu.genre === "carte" ? finitionParId(recu.chose) : null} cadre={recu.genre === "cadre" ? (cadreParId(recu.chose)?.id ?? null) : null} tenue={tenue} fond={fond} classe="dc-membre" />
    </span>
  );
  return <CarteDeCosmetique nom={chose.nom} rarete={chose.rarete} cle={`${recu.genre === "cadre" ? "cadre" : "finition"}/${recu.chose}`} dessin={null} effets={null} type={NOMS_DU_GENRE[recu.genre].type} imagePleine image={image} grande testid={`booster-${recu.genre}-tirage`} />;
}

/**
 * Ouvrir un booster des cadres ou des effets : la fenêtre dit le prix et ce qu'il restera, demande au serveur, puis le joueur
 * ouvre le paquet et retourne la carte de ce que le serveur a tiré. Dessous : la bourse, puis « Sur ma carte » pour un
 * nouveau cadre ou effet, ou pour un double, son prix le plus haut au marché et le bouton qui l'y mène. Si le serveur refuse,
 * il ne reste que les mots du refus et « Fermer ».
 */
export function DialogueCosmetique({
  genre,
  prix,
  solde,
  valeurs,
  tenue,
  ouvrir,
  onVendre,
  onFermer,
}: {
  genre: GenreCosmetique;
  prix: number;
  solde: number;
  valeurs: MesBoostersCosmetiques["valeurs"];
  tenue: Tenue | null;
  ouvrir: () => Promise<Issue<OuvertureCosmetique>>;
  /** Mettre le double au marché ; sans elle, une phrase. */
  onVendre: ((recu: OuvertureCosmetique) => void) | null;
  onFermer: () => void;
}) {
  const [etape, setEtape] = useState<"confirmer" | "envoi" | "ouvre" | "revele">("confirmer");
  const [refus, setRefus] = useState<string | null>(null);
  const [recu, setRecu] = useState<OuvertureCosmetique | null>(null);
  const [carte, setCarte] = useState<CarteDeScene | null>(null);
  const [surLaCarte, setSurLaCarte] = useState<"non" | "envoi" | "oui" | "refus">("non");
  const [lib, setLib] = useState<LibDesBannieres | null>(null);
  // Le compte montré est celui du moment où la fenêtre s'ouvre : il ne bouge pas quand le solde change derrière.
  const [depart] = useState(solde);
  const fond = useFondDeBanniere();
  const noms = NOMS_DU_GENRE[genre];
  const envoyer = async () => {
    // Dans le clic : sinon certains navigateurs gardent la scène muette.
    reveillerLeSon();
    setEtape("envoi");
    setRefus(null);
    const issue = await ouvrir();
    const chose = issue.ok ? choseDuCatalogue(issue.valeur.genre, issue.valeur.chose) : null;
    // Une bannière : son dessin vient de la bibliothèque des bannières, chargée une fois pour la page, avant l'animation.
    if (issue.ok && chose && issue.valeur.genre === "banniere") setLib(await chargerLesBannieres().catch(() => null));
    if (issue.ok && chose) {
      setCarte(carteDeRarete(chose.nom, chose.rarete, null));
      setRecu(issue.valeur);
      setEtape("ouvre");
    } else {
      setRefus(issue.ok ? "Ce booster a donné une chose inconnue de cette page. Rechargez la page." : issue.message);
      setEtape("confirmer");
    }
  };
  const mettreSurLaCarte = async (r: OuvertureCosmetique) => {
    setSurLaCarte("envoi");
    try {
      await (r.genre === "cadre" ? call("choisir_cadre", { p_cadre: r.chose }) : r.genre === "carte" ? call("choisir_carte", { p_finition: r.chose }) : call("choisir_banniere", { p_banniere: r.chose }));
      setSurLaCarte("oui");
    } catch {
      setSurLaCarte("refus");
    }
  };
  const ouverte = (etape === "ouvre" || etape === "revele") && recu !== null && carte !== null;
  const titre = ouverte && etape === "revele" && recu ? (recu.double ? "Un double" : noms.nouveau) : refus ? "Le booster reste fermé" : noms.booster;
  return (
    <FenetreDuBooster titre={titre} etape={ouverte ? "ouvre" : "confirmer"} occupe={etape === "envoi" || etape === "ouvre"} scene={ouverte} onFermer={onFermer} testid={`dialogue-booster-${genre}`}>
      {ouverte && recu && carte ? (
        <OuvertureDuBooster sorte={SORTE_DU_GENRE[genre]} carte={carte} revelee={etape === "revele"} onRevelee={() => setEtape((e) => (e === "ouvre" ? "revele" : e))} carteFinale={<CarteDeLaChose recu={recu} tenue={tenue ?? TENUE_DE_DEPART} fond={fond} lib={lib} />}>
          <span hidden data-chose={`${recu.genre}/${recu.chose}`} />
          <ResteEnPixels solde={recu.solde} />
          {recu.double ? (
            <div class="choix-du-double bst-double" data-testid={`booster-${genre}-double`}>
              <p class="bst-mot">
                Vous l'aviez déjà. Ce double se vend au marché, jusqu'à {stateres(valeurs[recu.rarete])}, le prix d'aujourd'hui.
                {recu.doubles > 1 ? ` Vous en avez ${recu.doubles} en double.` : ""}
              </p>
              {onVendre && (
                <div class="bst-actions">
                  <BoutonDesBoosters t="Au marché" dit="Le mettre au marché" or onClick={() => onVendre(recu)} testid={`booster-${genre}-vendre`} apres={<StateresEnPixels n={valeurs[recu.rarete]} couleur="encre" />} />
                </div>
              )}
            </div>
          ) : (
            <>
              {surLaCarte === "oui" && <p class="bst-mot">{recu.genre === "banniere" ? "Elle est derrière votre Gaulois." : "Il est sur votre carte."}</p>}
              {surLaCarte === "refus" && <p class="bst-mot">{recu.genre === "banniere" ? "La bannière" : "La carte"} n'a pas pu changer. Réessayez depuis le vestiaire.</p>}
            </>
          )}
          <div class="bst-actions">
            {!recu.double && surLaCarte !== "oui" && <BoutonDesBoosters t={recu.genre === "banniere" ? "La montrer" : "Sur ma carte"} dit={recu.genre === "banniere" ? "La montrer derrière mon Gaulois" : "Le mettre sur ma carte"} or disabled={surLaCarte === "envoi"} onClick={() => void mettreSurLaCarte(recu)} testid={`booster-${genre}-porter`} />}
            <BoutonDesBoosters t={recu.double ? "Le garder" : "Fermer"} dit={recu.double ? "Le garder et fermer" : "Fermer"} onClick={onFermer} testid={`booster-${genre}-fermer`} />
          </div>
        </OuvertureDuBooster>
      ) : (
        <ConfirmerLeBooster sorte={SORTE_DU_GENRE[genre]} prix={prix} solde={depart} refus={refus} envoi={etape === "envoi"} onOuvrir={() => void envoyer()} onFermer={onFermer} testid={`booster-${genre}`} />
      )}
    </FenetreDuBooster>
  );
}
