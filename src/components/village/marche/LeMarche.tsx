import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { ServerError, call } from "../../../lib/compte/api";
import { fmtInt } from "../../../lib/format";
import { EMPLACEMENTS_OBJETS, NOMS_EMPLACEMENTS, RARETES, vignetteDeLObjet, type Emplacement, type Rarete, type Tenue } from "../../../lib/gaulois";
import { TONS } from "../../../lib/jeu/boosters";
import { PAL } from "../../../lib/jeu/palette";
import { MARCHE_DEMANDES_MAX, MARCHE_OFFRES_MAX } from "../../../lib/village/contrat";
import {
  bandesDeJours,
  colonne,
  finDeLOrdre,
  hauteurDuPrix,
  jourEnMots,
  lireCoursDuMarche,
  lireCroisement,
  lireFicheDuCours,
  lireMesEchanges,
  partDuPrixBoutique,
  placeDuJour,
  pointsDuCours,
  rangee,
  variation,
  variationEnPoints,
  vendeurDeLObjet,
  type CoursDUnObjet,
  type CoursDuMarche,
  type FicheDuCours,
  type MesEchanges,
  type MonOrdre,
  type Sens,
} from "../../../lib/village/cours-du-marche";
import { stateres } from "../../../lib/village/ecran-boutique";
import { lireMarche, messageDuMarche, objetDuMarche, type ObjetDuMarche, type OffreLisible } from "../../../lib/village/ecran-marche";
import { cleDeLObjet } from "../../../lib/village/fonds-objets";
import type { PointDuTrait } from "../../../lib/village/trace-lisse";
import { echelleEntiere } from "../../../lib/village/vestiaire-rayons";
import { Etiquette, Px } from "../../jeu/Pixels";
import { Pixels } from "../BoutiquePixels";
import { BoutonDuJeu, PrixDuJeu, Ruban, SousTitre } from "../BoutiqueDuJeu";
import { messageOf } from "../../compte/common";
import { CarteDeCosmetique } from "../CarteDeCosmetique";
import { Buste, Nom, tenueDe, useGauloisDuClan } from "../clan/gaulois";
import { DefileDeCartes, piedDuDefile, type CarteDuDefile } from "../DefileDeCartes";
import { IconeDeRarete } from "../IconeDeRarete";
import { CaseObjet } from "../MarcheCase";
import { CourbeDuCours, eclaircir, type ProprietesDeLaCourbe } from "./CourbeDuCours";

/**
 * « Le marché » (29 novembre 2026, maquette validée par le pilote : « Construis-le » ; demandes : « séparer le marché de la
 * boutique », « des interfaces graphiques de l'évolution des prix », puis « trop surchargé d'info, on s'y perd ») : l'écran
 * des échanges entre Gaulois, à part de la boutique du jeu. Trois volets : les objets (en cartes, leur prix et leur courbe),
 * les prix (par rareté, et les ventes par jour), mes échanges (privés). Aucune heure de vente : le jour seulement. Le serveur
 * décide de tout (`get_cours_du_marche`, `get_cours_d_un_objet`, `get_mes_echanges`, `get_marche`, `acheter_offre`,
 * `servir_demande`, `demander_au_marche`, `vendre_au_marche`, `retirer_offre`, `retirer_demande`) ; l'écran lit et propose.
 *
 * Le même soir, à la demande du pilote : les cartes défilent comme le reste du jeu (`DefileDeCartes.tsx`), un bandeau
 * au-dessus de chacune montre le Gaulois et le nom du vendeur de l'offre la moins chère, son prix, ses jours, les autres
 * offres. Le nom vient de `get_marche`, qui nomme le vendeur de chaque offre ouverte depuis le 14 novembre 2026 (choix du
 * pilote) ; le Gaulois, de la vitrine, par ce nom (`useGauloisDuClan` : un nom porté deux fois montre une silhouette). Les
 * courbes deviennent des écrans de cours lisses (`CourbeDuCours.tsx`) ; elles et les prix restent sans nom.
 */

/** La couleur d'une rareté sur l'écran marine des courbes : le bord de ses cases (`TONS` des boosters), éclairci. */
const couleurDe = (rarete: Rarete): string => eclaircir(TONS[rarete][2], 0.22);
const ICONE_RAYON = { tete: "rayon-tete", haut: "rayon-haut", bas: "rayon-bas", pieds: "rayon-pieds", arme: "rayon-arme" } as const;
/** Les barres des ventes par jour : le bleu du jeu, éclairci pour l'écran marine ; aujourd'hui, en or. */
const BLEU_DES_VENTES = eclaircir(PAL.B, 0.18);
/** Les colonnes laissées au bord droit de la grande courbe pour le dernier prix, comme l'axe d'un écran de cours. */
const GOUTTIERE = 24;

type Volet = "objets" | "prix" | "miens";
type Lisible = CoursDUnObjet & ObjetDuMarche;
/** Une offre ouverte du marché, nommée par le serveur, et la tenue de son vendeur dans la vitrine (`null` : une silhouette). */
type Vendeur = OffreLisible & { tenue: Tenue | null };
/** Ce que l'écran dit après un geste : une réussite, ou le refus du serveur. */
type Dit = { texte: string; probleme: boolean } | null;

/** Le refus du serveur, dans les mots du marché quand il en a. */
const motsDuRefus = (e: unknown): string => (e instanceof ServerError ? (messageDuMarche(e.code) ?? e.message) : messageOf(e));

const heureEnMots = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
};

/** La flèche d'une tendance, en cases ; décorative : le sens est dit en mots aux lecteurs d'écran. */
function Fleche({ sens }: { sens: Sens }) {
  const haut = ["..k..", ".kyk.", "kyyyk", "kkykk", "..k.."];
  const bas = ["..k..", "kkBkk", "kBBBk", ".kBk.", "..k.."];
  const plat = [".....", "kkkkk", "kSSSk", "kkkkk", "....."];
  const grille = sens === "hausse" ? haut : sens === "baisse" ? bas : plat;
  const couleurs: Record<string, string> = { k: PAL.k, y: PAL.y, B: PAL.B, S: PAL.S };
  return (
    <svg class="marche-fleche" viewBox="0 0 5 5" shape-rendering="crispEdges" aria-hidden="true">
      {grille.flatMap((ligne, y) => [...ligne].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={couleurs[c]} />)))}
    </svg>
  );
}

/**
 * La tendance sur 7 jours, en court : la flèche et l'écart (« 12 % », « 8 points ») ; la phrase entière aux lecteurs d'écran.
 * Rien quand il n'y a pas de quoi comparer : pas de zéro inventé.
 */
function Tendance({ avant, apres, points = false }: { avant: number | null; apres: number | null; points?: boolean }) {
  const v = points ? variationEnPoints(avant, apres) : variation(avant, apres);
  if (!v) return null;
  const ecart = points ? null : (variation(avant, apres)?.ecart ?? null);
  const court = v.sens === "stable" ? "stable" : ecart !== null ? `${Math.abs(ecart)} %` : v.mots.replace(/ de (plus|moins)$/, "");
  return (
    <span class="marche-tendance" data-sens={v.sens}>
      <Fleche sens={v.sens} />
      <Px t={court} couleur={v.sens === "hausse" ? "or" : "doux"} dit={`${v.mots} qu'il y a une semaine`} />
    </span>
  );
}

/** La petite image d'un objet, en cases nettes. */
function Vignette({ objet, place = 40 }: { objet: ObjetDuMarche; place?: number }) {
  const v = useMemo(() => vignetteDeLObjet(objet.emplacement, objet.objet), [objet.emplacement, objet.objet]);
  if (!v) return null;
  return <Pixels largeur={v.largeur} hauteur={v.hauteur} cases={v.cases} echelle={echelleEntiere(v.largeur, v.hauteur, place, 6)} class="marche-vignette" />;
}

/** Un mot posé sur une planche, à sa case : centré au-dessus, ou collé à gauche ou à droite de sa case. */
interface MotDePlanche {
  x: number;
  y: number;
  contenu: ComponentChildren;
  aGauche?: boolean;
  aDroite?: boolean;
  /** Un mot de plus, caché sur téléphone où la planche est étroite. */
  secondaire?: boolean;
}

/**
 * Une courbe et ses mots posés dessus, aux bonnes places : plus de légende à lire à part. `gouttiere` : les colonnes du bord
 * droit laissées à l'axe des prix ; « aujourd'hui » s'écrit sous la dernière colonne des jours, pas sous l'axe.
 */
function Planche({ courbe, mots, jours, gouttiere = 0 }: { courbe: ProprietesDeLaCourbe; mots: readonly MotDePlanche[]; jours?: readonly string[]; gouttiere?: number }) {
  return (
    <div class="marche-planche">
      <div class="marche-planche-dessin">
        <CourbeDuCours {...courbe} />
        {mots.map((m, i) => (
          <span
            key={i}
            class={`marche-planche-mot ${m.aGauche ? "marche-planche-mot-gauche" : ""} ${m.aDroite ? "marche-planche-mot-droite" : ""} ${m.secondaire ? "marche-planche-mot-secondaire" : ""}`}
            style={`left:${((m.x + 0.5) / courbe.largeur) * 100}%;top:${((m.y + 0.5) / courbe.hauteur) * 100}%`}
          >
            {m.contenu}
          </span>
        ))}
      </div>
      {jours && (
        <div class="marche-planche-jours" aria-hidden="true" style={gouttiere > 0 ? `padding-inline-end:${((gouttiere / courbe.largeur) * 100).toFixed(2)}%` : undefined}>
          {jours.map((j) => (
            <span key={j} class="ec-axe">
              {j}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Le haut de l'échelle d'une courbe : le prix de la boutique que le serveur a dit ; à défaut, ses prix la bornent. */
const prixMaxDe = (cours: Lisible): number => cours.prixBoutique ?? Math.max(1, ...cours.ventes.map((v) => v.prix), cours.meilleureOffre ?? 0, cours.meilleureDemande ?? 0);

/** Sous une carte : le prix qu'elle montre, en part du prix de la boutique ; rien quand l'un des deux manque. */
function PartDuPrix({ prix, prixBoutique }: { prix: number | null; prixBoutique: number | null }) {
  const part = partDuPrixBoutique(prix, prixBoutique);
  if (part === null) return null;
  return (
    <span class="marche-carte-part">
      <Px t={`${part} %`} relief="ombre" dit={`${part} % du prix de la boutique`} />
      <Px t="du prix boutique" couleur="doux" taille="petite" plie muet classe="marche-carte-part-mots" />
    </span>
  );
}

/** La dernière vente d'un objet, ou `null`. */
const derniereVente = (cours: Lisible) => (cours.ventes.length > 0 ? cours.ventes[cours.ventes.length - 1]! : null);

/**
 * Le bandeau au-dessus d'une carte (29 novembre 2026, demande du pilote : « un petit rectangle au-dessus de la carte avec le
 * petit personnage et le nom du vendeur avec les infos nécessaires ») : le Gaulois et le nom du vendeur de l'offre la moins
 * chère, son prix, les jours qui lui restent, et les autres offres. « Vous » quand c'est la sienne. Personne ne le vend : une
 * silhouette, et combien le cherchent. Décoratif pour les lecteurs d'écran : la carte dit tout cela (`motsDeLaCarte`).
 */
function BandeauDuVendeur({ cours, vendeurs, maintenant }: { cours: Lisible; vendeurs: readonly Vendeur[]; maintenant: number }) {
  const v = vendeurDeLObjet(vendeurs, cours);
  if (!v)
    return (
      <div class="marche-vendeur marche-vendeur-personne" aria-hidden="true" data-testid="marche-vendeur">
        <Buste tenue={null} echelle={1} classe="marche-vendeur-buste" />
        <span class="marche-vendeur-mots">
          <Px t="Personne ne le vend" couleur="doux" plie />
          {cours.demandes > 0 && <Px t={cours.demandes > 1 ? `${cours.demandes} le cherchent` : "1 le cherche"} couleur="or" taille="petite" />}
        </span>
      </div>
    );
  const { offre: vendeur, autres } = v;
  return (
    <div class="marche-vendeur" data-moi={vendeur.a_moi ? "oui" : undefined} aria-hidden="true" data-testid="marche-vendeur">
      <Buste tenue={vendeur.tenue} echelle={1} classe="marche-vendeur-buste" />
      <span class="marche-vendeur-mots">
        {vendeur.a_moi ? <Px t="Votre offre" couleur="or" /> : <Nom nom={vendeur.vendeur} auPlus={84} classe="marche-vendeur-nom" />}
        <span class="marche-vendeur-infos">
          <PrixDuJeu valeur={vendeur.prix} classe="marche-vendeur-prix" />
          <Px t={finDeLOrdre(vendeur.expire_le, maintenant)} couleur="doux" taille="petite" />
        </span>
        {autres > 0 && <Px t={autres > 1 ? `et ${autres} autres` : "et 1 autre"} couleur="doux" taille="petite" plie />}
      </span>
    </div>
  );
}

/**
 * Ce que dit une carte du défilé aux lecteurs d'écran : d'abord ce qu'elle écrit, dans son ordre (le nom, l'emplacement, la
 * rareté, « hors rayon », le prix ou son mot), puis sa dernière vente et son vendeur.
 */
function motsDeLaCarte(cours: Lisible, carte: CarteDuDefile, vendeurs: readonly Vendeur[] | null, maintenant: number, aujourdhui: string): string {
  const dernier = derniereVente(cours);
  const pied = carte.prix !== null ? stateres(carte.prix) : (carte.mot ?? "").toLowerCase();
  const mots = [cours.nom, NOMS_EMPLACEMENTS[cours.emplacement].toLowerCase(), RARETES[cours.rarete].nom.toLowerCase(), cours.enRayon ? null : "hors rayon", pied, dernier ? `dernière vente ${jourEnMots(dernier.jour, aujourdhui)}` : "pas de vente ces 30 jours"];
  if (vendeurs) {
    const v = vendeurDeLObjet(vendeurs, cours);
    if (v) mots.push(`${v.offre.a_moi ? "votre offre" : `vendu par ${v.offre.vendeur}`} à ${stateres(v.offre.prix)}, encore ${finDeLOrdre(v.offre.expire_le, maintenant).toLowerCase()}`, v.autres > 0 ? `et ${v.autres} ${v.autres > 1 ? "autres offres" : "autre offre"}` : null);
    else mots.push("personne ne le vend", cours.demandes > 0 ? `${cours.demandes} le ${cours.demandes > 1 ? "cherchent" : "cherche"}` : null);
  } else if (cours.meilleureOffre !== null) mots.push(`en vente à ${stateres(cours.meilleureOffre)}`);
  return mots.filter(Boolean).join(", ");
}

/** Sous la bande, pour la carte du milieu : sa dernière vente et sa tendance, sa part du prix de la boutique, et son cours. */
function SousLaCarte({ cours, vendeurs, onOuvrir }: { cours: Lisible; vendeurs: readonly Vendeur[] | null; onOuvrir: () => void }) {
  const dernier = derniereVente(cours);
  return (
    <div class="marche-milieu" data-testid="marche-milieu">
      <span class="marche-carte-prix">
        {dernier ? (
          <>
            <Px t="Dernière vente" couleur="doux" />
            <PrixDuJeu valeur={dernier.prix} />
          </>
        ) : vendeurs === null && cours.meilleureOffre !== null ? (
          <Px t={`En vente ${fmtInt(cours.meilleureOffre)}`} couleur="doux" />
        ) : (
          <Px t="Pas de vente ces 30 jours" couleur="doux" plie />
        )}
        <Tendance avant={cours.prixAvant} apres={cours.prix7} />
      </span>
      <PartDuPrix prix={dernier?.prix ?? cours.meilleureOffre} prixBoutique={cours.prixBoutique} />
      <BoutonDuJeu t="Voir son cours" icone="action-marche" dit={`Voir le cours de « ${cours.nom} », pour l'acheter ou le vendre`} onClick={onOuvrir} testid="marche-carte" />
    </div>
  );
}

/**
 * Le volet « Les objets » : les rayons, puis les cartes qui défilent (29 novembre 2026, demande du pilote : « que les cartes
 * du marché défilent comme le reste du jeu »), les plus échangées d'abord, chacune sous le bandeau de son vendeur. Un appui
 * sur la carte du milieu, ou « Voir son cours », ouvre sa fiche.
 */
function LesObjets({ cours, vendeurs, onOuvrir }: { cours: CoursDuMarche; vendeurs: readonly Vendeur[] | null; onOuvrir: (o: Lisible) => void }) {
  const [rayon, setRayon] = useState<Emplacement | null>(null);
  const [vue, setVue] = useState<string | null>(null);
  const maintenant = Date.now();
  const lisibles = useMemo(
    () =>
      cours.objets
        .flatMap((o) => {
          const fiche = objetDuMarche(o.emplacement, o.objet);
          return fiche ? [{ ...o, ...fiche }] : [];
        })
        .sort((p, q) => q.ventes.length + q.offres + q.demandes - (p.ventes.length + p.offres + p.demandes)),
    [cours],
  );
  const montres = lisibles.filter((o) => !rayon || o.emplacement === rayon);
  const parId = new Map<string, Lisible>(montres.map((o) => [`${o.emplacement}/${o.objet}`, o]));
  const cartes = montres.map((o): CarteDuDefile => {
    const dernier = derniereVente(o);
    const carte: CarteDuDefile = {
      id: `${o.emplacement}/${o.objet}`,
      nom: o.nom,
      rarete: o.rarete,
      prix: dernier?.prix ?? (vendeurs === null ? o.meilleureOffre : null),
      mot: dernier ? null : o.offres > 0 ? "En vente" : "Cherché",
      marque: o.enRayon ? null : "Hors rayon",
    };
    return { ...carte, dit: motsDeLaCarte(o, carte, vendeurs, maintenant, cours.aujourdhui) };
  });
  const milieu = (vue !== null ? parId.get(vue) : undefined) ?? montres[0];
  const carte = (c: CarteDuDefile) => {
    const o = parId.get(c.id);
    if (!o) return null;
    return (
      <div class="marche-dc">
        {vendeurs && <BandeauDuVendeur cours={o} vendeurs={vendeurs} maintenant={maintenant} />}
        <CarteDeCosmetique nom={o.nom} rarete={o.rarete} cle={cleDeLObjet(o.emplacement, o.objet)} dessin={vignetteDeLObjet(o.emplacement, o.objet)} pied={piedDuDefile(c)} sansBoite />
      </div>
    );
  };
  return (
    <section class="marche-objets jeu-panneau jeu-n9" aria-label="Les objets du marché" data-testid="marche-objets">
      <div class="marche-filtre" role="group" aria-label="Montrer un rayon">
        <BoutonDuJeu t="Tout" bleu={rayon !== null} presse={rayon === null} onClick={() => setRayon(null)} />
        {EMPLACEMENTS_OBJETS.map((e) => (
          <BoutonDuJeu key={e} t={NOMS_EMPLACEMENTS[e]} bleu={rayon !== e} presse={rayon === e} icone={ICONE_RAYON[e]} onClick={() => setRayon(rayon === e ? null : e)} />
        ))}
      </div>
      {montres.length > 0 ? (
        <div class="dc-vitrine dc-objets marche-defile">
          {/* Les bandeaux arrivent après les cartes : la bande se remesure alors, à la hauteur de la carte et de son bandeau. */}
          <DefileDeCartes
            key={`${rayon ?? "tout"}-${vendeurs ? "vendeurs" : "seules"}`}
            cartes={cartes}
            choisie={vue}
            onChoisir={setVue}
            onActiver={(id) => {
              const o = parId.get(id);
              if (o) onOuvrir(o);
            }}
            forme="objet"
            label={rayon ? `Le marché, ${NOMS_EMPLACEMENTS[rayon].toLowerCase()}` : "Le marché"}
            carte={carte}
            testid="marche-cartes"
          >
            {milieu && <SousLaCarte cours={milieu} vendeurs={vendeurs} onOuvrir={() => onOuvrir(milieu)} />}
          </DefileDeCartes>
        </div>
      ) : (
        <Px t={rayon ? "Rien de ce rayon au marché pour l'instant" : "Rien au marché pour l'instant"} couleur="doux" plie classe="marche-vide" />
      )}
    </section>
  );
}

/** Un des deux gestes de la fiche : acheter au moins cher, ou vendre au plus offrant. */
function Geste({ titre, prix, nombre, vendeur = null, children }: { titre: string; prix: number | null; nombre: string; vendeur?: Vendeur | null; children: ComponentChildren }) {
  return (
    <div class="marche-geste jeu-panneau jeu-n9">
      <Px t={titre} relief="ombre" />
      {prix !== null ? <PrixDuJeu valeur={prix} classe="marche-geste-prix" /> : <Px t="Personne" couleur="doux" classe="marche-geste-prix" />}
      {vendeur && (
        <span class="marche-geste-vendeur">
          <Buste tenue={vendeur.tenue} echelle={1} classe="marche-vendeur-buste" />
          <Px t="chez" couleur="doux" />
          <Nom nom={vendeur.vendeur} auPlus={110} />
        </span>
      )}
      <Px t={nombre} couleur="doux" plie />
      <div class="marche-geste-boutons">{children}</div>
    </div>
  );
}

/** Le prix qu'on propose : un champ de 1 au prix de la boutique, et ce qui se passe s'il croise un ordre déjà là. */
function SaisieDuPrix({ sens, nom, plafond, depart, occupe, onValider, onAnnuler }: { sens: "demande" | "vente"; nom: string; plafond: number; depart: number; occupe: boolean; onValider: (prix: number) => void; onAnnuler: () => void }) {
  const [texte, setTexte] = useState(String(depart));
  const prix = Number(texte);
  const valide = Number.isInteger(prix) && prix >= 1 && prix <= plafond;
  return (
    <form
      class="marche-saisie"
      onSubmit={(e) => {
        e.preventDefault();
        if (valide) onValider(prix);
      }}
    >
      <label for="marche-prix-propose" class="marche-saisie-titre">
        <Px t={sens === "demande" ? "Je l'achète jusqu'à" : "Je le vends à partir de"} dit={`${sens === "demande" ? "Prix que vous payez au plus" : "Prix que vous voulez au moins"} pour « ${nom} », de 1 à ${plafond} statères`} />
      </label>
      <input id="marche-prix-propose" class="marche-saisie-champ" type="number" inputMode="numeric" min={1} max={plafond} step={1} value={texte} onInput={(e) => setTexte(e.currentTarget.value)} required />
      <Px t={sens === "demande" ? "Pris tout seul dès qu'un Gaulois le vend à ce prix ou moins. Vos statères sont mis de côté." : "Vendu tout seul dès qu'un Gaulois paie ce prix ou plus."} couleur="doux" plie />
      {!valide && <Px t={`De 1 à ${fmtInt(plafond)}, le prix de la boutique`} couleur="or" plie />}
      <div class="marche-geste-boutons">
        <button type="submit" class="jeu-btn jeu-n9" disabled={occupe || !valide}>
          <Px t="Valider" couleur="encre" muet />
          <span class="sr-only">{sens === "demande" ? "Poser la demande" : "Mettre en vente"}</span>
        </button>
        <BoutonDuJeu t="Annuler" bleu onClick={onAnnuler} />
      </div>
    </form>
  );
}

/** La fiche d'un objet : sa carte, sa courbe annotée, les deux gestes et le prix qu'on propose. */
function FicheDeLObjet({
  cours,
  fiche,
  vendeurs,
  depuis,
  aujourdhui,
  occupe,
  onFermer,
  onPrendre,
  onProposer,
}: {
  cours: Lisible;
  fiche: FicheDuCours | null;
  vendeurs: readonly Vendeur[] | null;
  depuis: string;
  aujourdhui: string;
  occupe: boolean;
  onFermer: () => void;
  onPrendre: (sens: "achat" | "vente", id: number, prix: number) => void;
  onProposer: (sens: "demande" | "vente", prix: number) => void;
}) {
  const a = aujourdhui;
  const L = 160;
  const H = 52;
  const [confirme, setConfirme] = useState<"achat" | "vente" | null>(null);
  const [saisie, setSaisie] = useState<"demande" | "vente" | null>(null);
  const prixBoutique = fiche?.prixBoutique ?? prixMaxDe(cours);
  // Après chaque geste, la fiche se relit : la confirmation et le prix en cours d'écriture s'effacent avec l'ancienne.
  useEffect(() => {
    setConfirme(null);
    setSaisie(null);
  }, [fiche]);
  const max = Math.round(prixBoutique * 1.18);
  const neon = couleurDe(cours.rarete);
  const dessin = useMemo(() => {
    const plafond = hauteurDuPrix(prixBoutique, max, H);
    const bandes = bandesDeJours((fiche?.joursEnRayon ?? []).filter((j) => j >= depuis)).map((b) => ({ de: colonne(b.de, depuis, a, L), a: colonne(b.a, depuis, a, L) }));
    const pieces: PointDuTrait[] = cours.ventes.map((v) => [placeDuJour(v.jour, depuis, a, L), hauteurDuPrix(v.prix, max, H)]);
    const jours = pointsDuCours(cours.ventes, depuis, a, L, H, max);
    return { plafond, bandes, pieces, jours, derniere: jours[jours.length - 1] ?? null };
  }, [fiche, cours, depuis, a, max, prixBoutique]);
  const dernier = cours.ventes[cours.ventes.length - 1] ?? null;
  const mots: MotDePlanche[] = [
    { x: 3, y: dessin.plafond - 4, aGauche: true, contenu: <span class="ec-mot ec-mot-boutique">Boutique {fmtInt(prixBoutique)}</span> },
    ...dessin.bandes.filter((b) => b.a - b.de >= 24).map((b) => ({ x: Math.round((b.de + b.a) / 2), y: H - 5, secondaire: true, contenu: <span class="ec-mot">En rayon</span> })),
  ];
  const offre = fiche?.offre ?? null;
  // Le vendeur de l'offre que « Acheter » prend : celui que le serveur dit pour ce numéro-là.
  const vendeurDeLOffre = offre ? (vendeurs?.find((v) => v.id === offre.id) ?? null) : null;
  const demande = fiche?.demande ?? null;
  const possede = (fiche?.possede ?? 0) > 0;
  const vendable = (fiche?.vendables ?? 0) > 0;
  const nombreOffres = fiche ? fiche.carnet.offres.reduce((s, l) => s + l.nombre, 0) : cours.offres;
  const nombreDemandes = fiche ? fiche.carnet.demandes.reduce((s, l) => s + l.nombre, 0) : cours.demandes;
  const depart = saisie === "demande" ? (offre?.prix ?? dernier?.prix ?? prixBoutique) : (demande?.prix ?? dernier?.prix ?? prixBoutique);
  return (
    <section class="marche-fiche jeu-panneau jeu-n9" aria-labelledby="marche-fiche-titre" data-testid="marche-fiche">
      <div class="marche-fiche-tete">
        <BoutonDuJeu t="Tous les objets" bleu onClick={onFermer} classe="marche-fiche-retour" />
        <h3 id="marche-fiche-titre" class="marche-fiche-titre" tabIndex={-1}>
          <Px t={cours.nom} plie relief="ombre" />
        </h3>
      </div>
      <div class="marche-fiche-corps">
        <div class="marche-fiche-carte">
          <span class="marche-case">
            <CaseObjet objet={cours} mention={`${fmtInt(cours.exemplaires)} dans le clan`} />
          </span>
          {!cours.enRayon && <Etiquette t="Hors rayon" ton="or" dit={cours.revientLe ? `pas à la boutique avant ${jourEnMots(cours.revientLe.slice(0, 10), a)}` : "pas à la boutique cette semaine"} />}
        </div>
        <Planche
          courbe={{
            largeur: L + GOUTTIERE,
            hauteur: H,
            titre: cours.ventes.length > 0 ? `Prix de « ${cours.nom} » depuis ${jourEnMots(depuis, a)} : ${cours.ventes.map((v) => `${fmtInt(v.prix)} ${jourEnMots(v.jour, a)}`).join(", ")}.` : `« ${cours.nom} » ne s'est pas encore vendu au marché.`,
            bandes: dessin.bandes,
            lignes: [{ rangee: dessin.plafond, couleur: PAL.O, pointille: true }],
            traits: [{ points: dessin.jours.map((p) => [p.x, p.y] as const), couleur: neon, epais: true, aire: true, jusqua: placeDuJour(a, depuis, a, L) }],
            pieces: dessin.pieces,
            grandePiece: dessin.derniere ? [dessin.derniere.x, dessin.derniere.y] : null,
            etiquettes: dessin.derniere ? [{ y: dessin.derniere.y, texte: fmtInt(dessin.derniere.prix), ton: "prix", couleur: neon }] : [],
            viseur: dessin.jours.map((p) => ({ x: p.x, y: p.y, mots: `${jourEnMots(p.jour, a)} : ${fmtInt(p.prix)}` })),
            class: "marche-grande-courbe",
          }}
          mots={mots}
          jours={[jourEnMots(depuis, a), "aujourd'hui"]}
          gouttiere={GOUTTIERE}
        />
      </div>
      {saisie ? (
        <SaisieDuPrix sens={saisie} nom={cours.nom} plafond={prixBoutique} depart={Math.min(depart, prixBoutique)} occupe={occupe} onAnnuler={() => setSaisie(null)} onValider={(prix) => onProposer(saisie, prix)} />
      ) : (
        <div class="marche-gestes">
          <Geste titre="Acheter" prix={offre?.prix ?? null} vendeur={vendeurDeLOffre} nombre={nombreOffres > 1 ? `${nombreOffres} en vente` : nombreOffres === 1 ? "1 en vente" : "Personne ne le vend"}>
            {possede ? (
              <Px t="Vous l'avez déjà" couleur="doux" />
            ) : confirme === "achat" && offre ? (
              <>
                <BoutonDuJeu t={`Payer ${fmtInt(offre.prix)}`} icone="action-acheter" disabled={occupe} dit={`Confirmer : acheter « ${cours.nom} » pour ${stateres(offre.prix)}`} onClick={() => onPrendre("achat", offre.id, offre.prix)} />
                <BoutonDuJeu t="Non" bleu onClick={() => setConfirme(null)} />
              </>
            ) : (
              <>
                {offre && <BoutonDuJeu t="Acheter" icone="action-acheter" disabled={occupe || !fiche} dit={`Acheter « ${cours.nom} » au moins cher, ${stateres(offre.prix)}`} onClick={() => setConfirme("achat")} />}
                <BoutonDuJeu t={offre ? "Mon prix" : "Le demander"} bleu icone="action-demander" disabled={occupe || !fiche} dit={`Demander « ${cours.nom} » à votre prix`} onClick={() => setSaisie("demande")} />
              </>
            )}
          </Geste>
          <Geste titre="Vendre" prix={demande?.prix ?? null} nombre={nombreDemandes > 1 ? `${nombreDemandes} le cherchent` : nombreDemandes === 1 ? "1 le cherche" : "Personne ne le cherche"}>
            {!possede ? (
              <Px t="Vous ne l'avez pas" couleur="doux" plie />
            ) : !vendable ? (
              <Px t="Le vôtre ne peut pas partir" couleur="doux" plie dit="Le vôtre ne peut pas partir : porté seul, gravé à la forge, ou acheté au marché" />
            ) : confirme === "vente" && demande ? (
              <>
                <BoutonDuJeu t={`Recevoir ${fmtInt(demande.prix)}`} icone="action-vendre" disabled={occupe} dit={`Confirmer : vendre le vôtre pour ${stateres(demande.prix)}`} onClick={() => onPrendre("vente", demande.id, demande.prix)} />
                <BoutonDuJeu t="Non" bleu onClick={() => setConfirme(null)} />
              </>
            ) : (
              <>
                {demande && <BoutonDuJeu t="Vendre" icone="action-vendre" disabled={occupe} dit={`Vendre le vôtre au plus offrant, ${stateres(demande.prix)}`} onClick={() => setConfirme("vente")} />}
                <BoutonDuJeu t="Mon prix" bleu icone="action-vendre" disabled={occupe} dit="Mettre le vôtre en vente à votre prix" onClick={() => setSaisie("vente")} />
              </>
            )}
          </Geste>
        </div>
      )}
    </section>
  );
}

/** Le volet « Les prix » : ce qu'on paie par rareté, en part du prix de la boutique, puis les ventes par jour. */
function LesPrix({ cours }: { cours: CoursDuMarche }) {
  const a = cours.aujourdhui;
  const L = 64;
  const H = 28;
  const plusVentes = Math.max(1, ...cours.parJour.map((j) => j.ventes));
  const PAS = 8;
  const LB = cours.parJour.length * PAS + 2;
  const HB = 30;
  const haut = plusVentes * 1.3;
  const dernierJour = cours.parJour[cours.parJour.length - 1];
  return (
    <>
      <section class="marche-parts jeu-panneau jeu-n9" aria-labelledby="marche-raretes-titre">
        <SousTitre t="Ce qu'on paie, en part du prix boutique" id="marche-raretes-titre" icone="action-marche" />
        <ul class="marche-parts-liste">
          {cours.parRarete.map((r) => {
            const jours = r.jours.filter((j) => j.part !== null && j.jour >= cours.depuis);
            const points: PointDuTrait[] = jours.map((j) => [placeDuJour(j.jour, cours.depuis, a, L, 4), hauteurDuPrix(j.part!, 112, H, 4)]);
            return (
              <li key={r.rarete} class="marche-rarete" data-rarete={r.rarete}>
                <span class="marche-rarete-tete">
                  <IconeDeRarete rarete={r.rarete} echelle={2} />
                  <Px t={RARETES[r.rarete].nom} couleur={r.rarete} />
                </span>
                <span class="marche-rarete-chiffre">
                  <Px t={r.part7 !== null ? `${r.part7} %` : "Pas de vente"} relief={r.part7 !== null ? "ombre" : "plat"} couleur={r.part7 !== null ? "texte" : "doux"} classe={r.part7 !== null ? "marche-rarete-part" : ""} dit={r.part7 !== null ? `${r.part7} % du prix de la boutique cette semaine` : "Pas de vente cette semaine"} />
                  <Tendance avant={r.partAvant} apres={r.part7} points />
                </span>
                <CourbeDuCours
                  largeur={L}
                  hauteur={H}
                  titre=""
                  grille={3}
                  lignes={[{ rangee: hauteurDuPrix(100, 112, H, 4), couleur: PAL.O, pointille: true }]}
                  traits={points.length > 0 ? [{ points, couleur: couleurDe(r.rarete), aire: true, jusqua: placeDuJour(a, cours.depuis, a, L, 4) }] : []}
                  grandePiece={points[points.length - 1] ?? null}
                  viseur={jours.map((j, i) => ({ x: points[i]![0], y: points[i]![1], mots: `${jourEnMots(j.jour, a)} : ${j.part} %` }))}
                  class="marche-rarete-courbe"
                />
              </li>
            );
          })}
        </ul>
      </section>
      <section class="marche-volume jeu-panneau jeu-n9" aria-labelledby="marche-volume-titre">
        <SousTitre t="Ventes par jour" id="marche-volume-titre" icone="action-acheter">
          <span class="boutique-jeu-compte tnum">{fmtInt(cours.semaine.ventes)} en 7 jours</span>
        </SousTitre>
        <Planche
          courbe={{
            largeur: LB,
            hauteur: HB,
            titre: `Ventes par jour : ${cours.parJour.map((j) => `${jourEnMots(j.jour, a)}, ${j.ventes}`).join(" ; ")}.`,
            barres: cours.parJour.filter((j) => j.ventes > 0).map((j) => {
              const i = cours.parJour.indexOf(j);
              return { colonne: 3 + i * PAS, rangee: hauteurDuPrix(j.ventes, haut, HB, 1), couleur: j.jour === a ? PAL.y : BLEU_DES_VENTES, large: 4 };
            }),
            viseur: cours.parJour.map((j, i) => ({ x: 3 + i * PAS + 1.5, y: hauteurDuPrix(j.ventes, haut, HB, 1), mots: `${jourEnMots(j.jour, a)} : ${j.ventes > 1 ? `${j.ventes} ventes` : j.ventes === 1 ? "1 vente" : "pas de vente"}` })),
            class: "marche-volume-courbe",
          }}
          mots={dernierJour ? [{ x: 3 + (cours.parJour.length - 1) * PAS + 1, y: rangee(dernierJour.ventes, haut, HB, 1) - 4, contenu: <span class="ec-mot ec-mot-or">{fmtInt(dernierJour.ventes)}</span> }] : []}
          jours={[jourEnMots(cours.depuis, a), "aujourd'hui"]}
        />
      </section>
    </>
  );
}

/** Le volet « Mes échanges », à son seul titulaire : ses offres, ses demandes, ce qu'il a acheté ou vendu. */
function Miens({ miens, aujourdhui, occupe, onRetirer }: { miens: MesEchanges; aujourdhui: string; occupe: boolean; onRetirer: (sorte: "offre" | "demande", o: MonOrdre) => void }) {
  const maintenant = Date.now();
  const Ordre = ({ o, sorte }: { o: MonOrdre; sorte: "offre" | "demande" }) => (
    <li class="marche-ordre">
      <span class="marche-case">
        <CaseObjet objet={o} />
      </span>
      <PrixDuJeu valeur={o.prix} />
      <Px t={finDeLOrdre(o.expireLe, maintenant)} couleur="doux" />
      <BoutonDuJeu t="Retirer" bleu disabled={occupe} dit={`Retirer ${sorte === "offre" ? "l'offre" : "la demande"} de « ${o.nom} »`} onClick={() => onRetirer(sorte, o)} />
    </li>
  );
  const rien = miens.offres.length === 0 && miens.demandes.length === 0 && miens.historique.length === 0;
  return (
    <section class="marche-miens jeu-panneau jeu-n9" aria-label="Mes échanges" data-testid="marche-miens">
      {rien && <Px t="Rien d'échangé ces 30 derniers jours" couleur="doux" plie classe="marche-vide" />}
      {miens.offres.length > 0 && (
        <>
          <SousTitre t="Je vends" icone="action-vendre">
            <span class="boutique-jeu-compte tnum">{fmtInt(miens.offres.length)} sur {fmtInt(MARCHE_OFFRES_MAX)}</span>
          </SousTitre>
          <ul class="marche-ordres">
            {miens.offres.map((o) => (
              <Ordre key={o.id} o={o} sorte="offre" />
            ))}
          </ul>
        </>
      )}
      {miens.demandes.length > 0 && (
        <>
          <SousTitre t="Je cherche" icone="action-demander">
            <span class="boutique-jeu-compte tnum">{fmtInt(miens.demandes.length)} sur {fmtInt(MARCHE_DEMANDES_MAX)}</span>
          </SousTitre>
          <ul class="marche-ordres">
            {miens.demandes.map((o) => (
              <Ordre key={o.id} o={o} sorte="demande" />
            ))}
          </ul>
        </>
      )}
      {miens.historique.length > 0 && (
        <>
          <SousTitre t="Mes derniers échanges" icone="action-marche" />
          <ul class="marche-historique">
            {miens.historique.map((h, i) => (
              <li key={i} class="marche-historique-ligne" data-sens={h.sens}>
                <Vignette objet={h} place={32} />
                <Px t={h.nom} plie />
                <Px t={h.sens === "vente" ? "Vendu" : "Acheté"} couleur={h.sens === "vente" ? "or" : "texte"} />
                <PrixDuJeu valeur={h.prix} />
                <Px t={jourEnMots(h.jour, aujourdhui)} couleur="doux" />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

type EtatDuMarche = { kind: "lecture" } | { kind: "ferme"; message: string } | { kind: "pret"; cours: CoursDuMarche };

/** L'écran du marché : la tête (bourse et volets), puis le volet ouvert ou la fiche de l'objet choisi. */
export function LeMarche() {
  const [etat, setEtat] = useState<EtatDuMarche>({ kind: "lecture" });
  const [miens, setMiens] = useState<MesEchanges | null>(null);
  const [miensEnPanne, setMiensEnPanne] = useState<string | null>(null);
  const [volet, setVolet] = useState<Volet>("objets");
  const [ouvert, setOuvert] = useState<Lisible | null>(null);
  const [fiche, setFiche] = useState<FicheDuCours | null>(null);
  const [dit, setDit] = useState<Dit>(null);
  const [occupe, setOccupe] = useState(false);
  const [offres, setOffres] = useState<OffreLisible[] | null>(null);
  // Le Gaulois de chaque vendeur, retrouvé dans la vitrine par son nom (lue une fois par page).
  const gaulois = useGauloisDuClan();
  const vendeurs = useMemo<Vendeur[] | null>(() => offres?.map((o) => ({ ...o, tenue: tenueDe(gaulois, o.vendeur) })) ?? null, [offres, gaulois]);

  const lireLeCours = useCallback(async () => {
    try {
      const cours = lireCoursDuMarche(await call<unknown>("get_cours_du_marche"));
      setEtat(cours ? { kind: "pret", cours } : { kind: "ferme", message: "Le marché ne répond pas pour l'instant." });
      return cours;
    } catch (e) {
      setEtat({ kind: "ferme", message: motsDuRefus(e) });
      return null;
    }
  }, []);
  const lireMiens = useCallback(async () => {
    try {
      const lus = lireMesEchanges(await call<unknown>("get_mes_echanges"));
      setMiens(lus);
      setMiensEnPanne(lus ? null : "Vos échanges ne répondent pas pour l'instant.");
    } catch (e) {
      setMiensEnPanne(motsDuRefus(e));
    }
  }, []);
  // Les offres et leurs vendeurs, pour le bandeau de chaque carte (`get_marche`). Sans réponse (un refus, une panne), les cartes
  // restent sans bandeau : rien n'est inventé à la place, et le reste de l'écran ne change pas.
  const lireVendeurs = useCallback(async () => {
    try {
      const lu = lireMarche(await call<unknown>("get_marche"));
      if (lu) setOffres(lu.offres);
    } catch {
      // Le bandeau attend la prochaine lecture ; les dernières offres lues restent.
    }
  }, []);
  // Une fiche qui ne répond pas le dit : ses boutons restent gris, et la raison s'écrit en haut.
  const lireLaFiche = useCallback(async (o: Lisible) => {
    try {
      const lue = lireFicheDuCours(await call<unknown>("get_cours_d_un_objet", { p_emplacement: o.emplacement, p_objet: o.objet }));
      setFiche(lue);
      if (!lue) setDit({ texte: "La fiche de cet objet ne répond pas pour l'instant.", probleme: true });
    } catch (e) {
      setDit({ texte: motsDuRefus(e), probleme: true });
    }
  }, []);

  useEffect(() => {
    void lireLeCours();
    void lireMiens();
    void lireVendeurs();
  }, [lireLeCours, lireMiens, lireVendeurs]);
  useEffect(() => {
    setFiche(null);
    if (ouvert) void lireLaFiche(ouvert);
  }, [ouvert, lireLaFiche]);

  /** Après un geste : tout se relit, et la fiche ouverte suit le nouveau cours de son objet. */
  const relire = async () => {
    const cours = await lireLeCours();
    void lireMiens();
    void lireVendeurs();
    if (ouvert && cours) {
      const suite = cours.objets.find((o) => o.emplacement === ouvert.emplacement && o.objet === ouvert.objet);
      const nouveau = suite ? { ...ouvert, ...suite } : ouvert;
      setOuvert(nouveau);
      void lireLaFiche(nouveau);
    }
  };

  const agir = async (fonction: string, args: Record<string, unknown>, reussite: (reponse: unknown) => string) => {
    setOccupe(true);
    setDit(null);
    try {
      const reponse = await call<unknown>(fonction, args);
      setDit({ texte: reussite(reponse), probleme: false });
    } catch (e) {
      setDit({ texte: motsDuRefus(e), probleme: true });
    } finally {
      setOccupe(false);
      await relire();
    }
  };

  const prendre = (sens: "achat" | "vente", id: number, prix: number) => {
    if (!ouvert) return;
    const nom = ouvert.nom;
    void (sens === "achat"
      ? agir("acheter_offre", { p_id: id }, () => `« ${nom} » est à vous, pour ${stateres(prix)}. Il vous attend au vestiaire.`)
      : agir("servir_demande", { p_id: id }, () => `« ${nom} » est vendu : vous recevez ${stateres(prix)}.`));
  };
  const proposer = (sens: "demande" | "vente", prix: number) => {
    if (!ouvert) return;
    const { nom, emplacement, objet } = ouvert;
    const args = { p_emplacement: emplacement, p_objet: objet, p_prix: prix };
    void (sens === "demande"
      ? agir("demander_au_marche", args, (r) => {
          const c = lireCroisement(r);
          return c ? `Un Gaulois le vendait déjà : « ${nom} » est à vous, pour ${stateres(c.prix)}.` : `Demande posée : ${stateres(prix)} mis de côté. « ${nom} » sera à vous dès qu'un Gaulois le vend à ce prix ou moins.`;
        })
      : agir("vendre_au_marche", args, (r) => {
          const c = lireCroisement(r);
          return c ? `Un Gaulois le cherchait déjà : « ${nom} » est vendu, vous recevez ${stateres(c.prix)}.` : `« ${nom} » est en vente à ${stateres(prix)}. Il part tout seul dès qu'un Gaulois paie ce prix.`;
        }));
  };
  const retirer = (sorte: "offre" | "demande", o: MonOrdre) => {
    void (sorte === "offre"
      ? agir("retirer_offre", { p_id: o.id }, () => `« ${o.nom} » est revenu dans votre inventaire.`)
      : agir("retirer_demande", { p_id: o.id }, () => `Vous ne demandez plus « ${o.nom} » : ${stateres(o.prix)} reviennent dans votre bourse.`));
  };

  if (etat.kind !== "pret")
    return (
      <div class="marche-jeu boutique-jeu" data-testid="marche-jeu">
        <section class="marche-tete jeu-panneau jeu-n9" aria-labelledby="marche-titre" data-testid={etat.kind === "ferme" ? "marche-ferme" : "marche-lecture"}>
          <Ruban t="Le marché" niveau={3} id="marche-titre" icone="action-marche" />
          <p class="marche-dit" role="status">
            <Px t={etat.kind === "ferme" ? etat.message : "Lecture du marché"} plie couleur={etat.kind === "ferme" ? "texte" : "doux"} />
          </p>
        </section>
      </div>
    );
  const cours = etat.cours;
  const ouvrir = (o: Lisible) => {
    setDit(null);
    setOuvert(o);
    requestAnimationFrame(() => {
      const titre = document.getElementById("marche-fiche-titre");
      titre?.scrollIntoView({ block: "center" });
      titre?.focus({ preventScroll: true });
    });
  };
  return (
    <div class="marche-jeu boutique-jeu" data-testid="marche-jeu">
      <section class="marche-tete jeu-panneau jeu-n9" aria-labelledby="marche-titre">
        <Ruban t="Le marché" niveau={3} id="marche-titre" icone="action-marche" />
        {miens && (
          <p class="marche-bourse">
            <PrixDuJeu valeur={miens.solde} classe="marche-bourse-solde" />
            {miens.misDeCote > 0 && <Px t={`dont ${fmtInt(miens.misDeCote)} mis de côté`} couleur="doux" />}
          </p>
        )}
        <nav class="marche-volets" aria-label="Le marché">
          {(
            [
              ["objets", "Les objets", "action-marche"],
              ["prix", "Les prix", "action-selection"],
              ["miens", "Mes échanges", "action-vendre"],
            ] as const
          ).map(([v, t, icone]) => (
            <BoutonDuJeu
              key={v}
              t={t}
              bleu={volet !== v}
              presse={volet === v}
              icone={icone}
              testid={`marche-volet-${v}`}
              onClick={() => {
                setVolet(v);
                setOuvert(null);
                setDit(null);
              }}
            />
          ))}
        </nav>
        {/* Ce que le dernier geste a fait, ou son refus, dans le panneau : jamais posé sur le paysage. */}
        <p class="marche-dit" role="status" data-testid="marche-dit">
          {dit?.probleme && <Etiquette t="Refusé" ton="rouge" dit="Refusé :" />}
          {dit && <Px t={dit.texte} plie dit={dit.texte} />}
        </p>
        <Px t={`Relu à ${heureEnMots(cours.luLe)}`} couleur="doux" classe="marche-lu" />
      </section>
      {volet === "objets" &&
        (ouvert ? (
          <FicheDeLObjet key={`${ouvert.emplacement}/${ouvert.objet}`} cours={ouvert} fiche={fiche} vendeurs={vendeurs} depuis={cours.depuis} aujourdhui={cours.aujourdhui} occupe={occupe} onFermer={() => setOuvert(null)} onPrendre={prendre} onProposer={proposer} />
        ) : (
          <LesObjets cours={cours} vendeurs={vendeurs} onOuvrir={ouvrir} />
        ))}
      {volet === "prix" && <LesPrix cours={cours} />}
      {volet === "miens" &&
        (miens ? (
          <Miens miens={miens} aujourdhui={cours.aujourdhui} occupe={occupe} onRetirer={retirer} />
        ) : (
          <section class="marche-miens jeu-panneau jeu-n9" aria-label="Mes échanges">
            <Px t={miensEnPanne ?? "Lecture de vos échanges"} couleur={miensEnPanne ? "texte" : "doux"} plie classe="marche-vide" />
          </section>
        ))}
    </div>
  );
}
