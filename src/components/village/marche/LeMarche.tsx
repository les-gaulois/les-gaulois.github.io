import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { ServerError, call } from "../../../lib/compte/api";
import { fmtInt } from "../../../lib/format";
import { EMPLACEMENTS_OBJETS, NOMS_EMPLACEMENTS, RARETES, vignetteDeLObjet, type Emplacement, type Rarete } from "../../../lib/gaulois";
import { TONS } from "../../../lib/jeu/boosters";
import { PAL } from "../../../lib/jeu/palette";
import { MARCHE_DEMANDES_MAX, MARCHE_OFFRES_MAX } from "../../../lib/village/contrat";
import {
  bandesDeJours,
  colonne,
  jourEnMots,
  lireCoursDuMarche,
  lireCroisement,
  lireFicheDuCours,
  lireMesEchanges,
  marches,
  rangee,
  variation,
  variationEnPoints,
  type CaseDeCourbe,
  type CoursDUnObjet,
  type CoursDuMarche,
  type FicheDuCours,
  type MesEchanges,
  type MonOrdre,
  type Sens,
} from "../../../lib/village/cours-du-marche";
import { stateres } from "../../../lib/village/ecran-boutique";
import { messageDuMarche, objetDuMarche, type ObjetDuMarche } from "../../../lib/village/ecran-marche";
import { echelleEntiere } from "../../../lib/village/vestiaire-rayons";
import { Etiquette, Px } from "../../jeu/Pixels";
import { Pixels } from "../BoutiquePixels";
import { BoutonDuJeu, PrixDuJeu, Ruban, SousTitre } from "../BoutiqueDuJeu";
import { messageOf } from "../../compte/common";
import { IconeDeRarete } from "../IconeDeRarete";
import { CaseObjet } from "../MarcheCase";
import { CourbeEnCases, type ProprietesDeLaCourbe } from "./CourbeEnCases";

/**
 * « Le marché » (29 novembre 2026, maquette validée par le pilote : « Construis-le » ; demandes : « séparer le marché de la
 * boutique », « des interfaces graphiques de l'évolution des prix », puis « trop surchargé d'info, on s'y perd ») : l'écran
 * des échanges entre Gaulois, à part de la boutique du jeu. Trois volets : les objets (en cartes, leur prix et leur courbe),
 * les prix (par rareté, et les ventes par jour), mes échanges (privés). Aucun nom de membre, aucune heure de vente : le jour
 * seulement. Le serveur décide de tout (`get_cours_du_marche`, `get_cours_d_un_objet`, `get_mes_echanges`, `acheter_offre`,
 * `servir_demande`, `demander_au_marche`, `vendre_au_marche`, `retirer_offre`, `retirer_demande`) ; l'écran lit et propose.
 */

/** La couleur d'une rareté : le bord de ses cases (`TONS` des boosters), celle des traits de ses courbes. */
const couleurDe = (rarete: Rarete): string => TONS[rarete][2];
const ICONE_RAYON = { tete: "rayon-tete", haut: "rayon-haut", bas: "rayon-bas", pieds: "rayon-pieds", arme: "rayon-arme" } as const;
/** Les cartes montrées d'abord ; la suite sur demande. */
const D_ABORD = 12;

type Volet = "objets" | "prix" | "miens";
type Lisible = CoursDUnObjet & ObjetDuMarche;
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

/** Une courbe et ses mots posés dessus, aux bonnes cases : plus de légende à lire à part. */
function Planche({ courbe, mots, jours }: { courbe: ProprietesDeLaCourbe; mots: readonly MotDePlanche[]; jours?: readonly string[] }) {
  return (
    <div class="marche-planche">
      <div class="marche-planche-dessin">
        <CourbeEnCases {...courbe} />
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
        <div class="marche-planche-jours" aria-hidden="true">
          {jours.map((j) => (
            <Px key={j} t={j} couleur="doux" />
          ))}
        </div>
      )}
    </div>
  );
}

/** Le haut de l'échelle d'une courbe : le prix de la boutique que le serveur a dit ; à défaut, ses prix la bornent. */
const prixMaxDe = (cours: Lisible): number => cours.prixBoutique ?? Math.max(1, ...cours.ventes.map((v) => v.prix), cours.meilleureOffre ?? 0, cours.meilleureDemande ?? 0);

/** La petite courbe d'une carte : le dernier prix connu, jour après jour, son aire, et la dernière vente en grande pièce. */
function PetiteCourbe({ cours, de, a, max }: { cours: Lisible; de: string; a: string; max: number }) {
  const L = 56;
  const H = 20;
  const points = useMemo(() => marches(cours.ventes, de, a, L, H, max, 4), [cours, de, a, max]);
  if (points.length === 0) return <span class="marche-carte-courbe marche-carte-courbe-vide" aria-hidden="true" />;
  return <CourbeEnCases largeur={L} hauteur={H} titre="" traits={[{ points, couleur: couleurDe(cours.rarete), aire: true }]} grandePiece={points[points.length - 2] ?? null} class="marche-carte-courbe" />;
}

/** La carte d'un objet : son image, « Hors rayon » s'il n'est pas à la boutique, son dernier prix, sa tendance, sa courbe. */
function CarteDuMarche({ cours, de, a, max, onOuvrir }: { cours: Lisible; de: string; a: string; max: number; onOuvrir: () => void }) {
  const dernier = cours.ventes.length > 0 ? cours.ventes[cours.ventes.length - 1]! : null;
  return (
    <li class="marche-carte">
      <span class="marche-carte-image">
        <button type="button" class="marche-carte-case" onClick={onOuvrir} aria-label={`${cours.nom} : voir son prix`} data-testid="marche-carte">
          <CaseObjet objet={cours} />
        </button>
        {!cours.enRayon && <Etiquette t="Hors rayon" ton="or" dit="pas à la boutique cette semaine" classe="marche-carte-etiquette" />}
      </span>
      <span class="marche-carte-prix">
        {dernier ? <PrixDuJeu valeur={dernier.prix} /> : cours.meilleureOffre !== null ? <Px t={`En vente ${fmtInt(cours.meilleureOffre)}`} couleur="doux" /> : <Px t="Cherché" couleur="doux" />}
        <Tendance avant={cours.prixAvant} apres={cours.prix7} />
      </span>
      <PetiteCourbe cours={cours} de={de} a={a} max={max} />
    </li>
  );
}

/** Le volet « Les objets » : les rayons, puis les cartes, les plus échangés d'abord. */
function LesObjets({ cours, onOuvrir }: { cours: CoursDuMarche; onOuvrir: (o: Lisible) => void }) {
  const [rayon, setRayon] = useState<Emplacement | null>(null);
  const [tout, setTout] = useState(false);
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
  return (
    <section class="marche-objets jeu-panneau jeu-n9" aria-label="Les objets du marché" data-testid="marche-objets">
      <div class="marche-filtre" role="group" aria-label="Montrer un rayon">
        <BoutonDuJeu t="Tout" bleu={rayon !== null} presse={rayon === null} onClick={() => setRayon(null)} />
        {EMPLACEMENTS_OBJETS.map((e) => (
          <BoutonDuJeu key={e} t={NOMS_EMPLACEMENTS[e]} bleu={rayon !== e} presse={rayon === e} icone={ICONE_RAYON[e]} onClick={() => setRayon(rayon === e ? null : e)} />
        ))}
      </div>
      {montres.length > 0 ? (
        <ul class="marche-cartes">
          {(tout ? montres : montres.slice(0, D_ABORD)).map((o) => (
            <CarteDuMarche key={`${o.emplacement}/${o.objet}`} cours={o} de={cours.depuis} a={cours.aujourdhui} max={prixMaxDe(o)} onOuvrir={() => onOuvrir(o)} />
          ))}
        </ul>
      ) : (
        <Px t={rayon ? "Rien de ce rayon au marché pour l'instant" : "Rien au marché pour l'instant"} couleur="doux" plie classe="marche-vide" />
      )}
      {!tout && montres.length > D_ABORD && (
        <div class="marche-suite">
          <BoutonDuJeu t={`Voir les ${montres.length - D_ABORD} autres`} bleu onClick={() => setTout(true)} />
        </div>
      )}
    </section>
  );
}

/** Un des deux gestes de la fiche : acheter au moins cher, ou vendre au plus offrant. */
function Geste({ titre, prix, nombre, children }: { titre: string; prix: number | null; nombre: string; children: ComponentChildren }) {
  return (
    <div class="marche-geste jeu-panneau jeu-n9">
      <Px t={titre} relief="ombre" />
      {prix !== null ? <PrixDuJeu valeur={prix} classe="marche-geste-prix" /> : <Px t="Personne" couleur="doux" classe="marche-geste-prix" />}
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
  depuis,
  aujourdhui,
  occupe,
  onFermer,
  onPrendre,
  onProposer,
}: {
  cours: Lisible;
  fiche: FicheDuCours | null;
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
  const dessin = useMemo(() => {
    const plafond = rangee(prixBoutique, max, H);
    const bandes = bandesDeJours((fiche?.joursEnRayon ?? []).filter((j) => j >= depuis)).map((b) => ({ de: colonne(b.de, depuis, a, L), a: colonne(b.a, depuis, a, L) }));
    const pieces: CaseDeCourbe[] = cours.ventes.map((v) => [colonne(v.jour, depuis, a, L), rangee(v.prix, max, H)]);
    return { plafond, bandes, pieces, traitPoints: marches(cours.ventes, depuis, a, L, H, max), derniere: pieces[pieces.length - 1] ?? null };
  }, [fiche, cours, depuis, a, max, prixBoutique]);
  const dernier = cours.ventes[cours.ventes.length - 1] ?? null;
  const mots: MotDePlanche[] = [
    { x: 3, y: dessin.plafond - 4, aGauche: true, contenu: <Px t={`Boutique ${fmtInt(prixBoutique)}`} couleur="encre" dit={`Prix de la boutique, le plus haut permis : ${fmtInt(prixBoutique)} statères`} /> },
    ...dessin.bandes.filter((b) => b.a - b.de >= 24).map((b) => ({ x: Math.round((b.de + b.a) / 2), y: H - 5, secondaire: true, contenu: <Px t="En rayon" couleur="marine" muet /> })),
  ];
  if (dessin.derniere && dernier) {
    const [x, y] = dessin.derniere;
    mots.push({ x: x > L * 0.8 ? x - 3 : x + 3, y: y - 6, aDroite: x > L * 0.8, aGauche: x <= L * 0.8, contenu: <Etiquette t={fmtInt(dernier.prix)} ton="or" dit={`Dernière vente : ${fmtInt(dernier.prix)} statères, ${jourEnMots(dernier.jour, a)}`} /> });
  }
  const offre = fiche?.offre ?? null;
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
            largeur: L,
            hauteur: H,
            titre: cours.ventes.length > 0 ? `Prix de « ${cours.nom} » depuis ${jourEnMots(depuis, a)} : ${cours.ventes.map((v) => `${fmtInt(v.prix)} ${jourEnMots(v.jour, a)}`).join(", ")}.` : `« ${cours.nom} » ne s'est pas encore vendu au marché.`,
            bandes: dessin.bandes,
            lignes: [{ rangee: dessin.plafond, couleur: PAL.O, pointille: true }],
            traits: [{ points: dessin.traitPoints, couleur: couleurDe(cours.rarete), epais: true, aire: true }],
            pieces: dessin.pieces.slice(0, -1),
            grandePiece: dessin.derniere,
            class: "marche-grande-courbe",
          }}
          mots={mots}
          jours={[jourEnMots(depuis, a), "aujourd'hui"]}
        />
      </div>
      {saisie ? (
        <SaisieDuPrix sens={saisie} nom={cours.nom} plafond={prixBoutique} depart={Math.min(depart, prixBoutique)} occupe={occupe} onAnnuler={() => setSaisie(null)} onValider={(prix) => onProposer(saisie, prix)} />
      ) : (
        <div class="marche-gestes">
          <Geste titre="Acheter" prix={offre?.prix ?? null} nombre={nombreOffres > 1 ? `${nombreOffres} en vente` : nombreOffres === 1 ? "1 en vente" : "Personne ne le vend"}>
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
            const points: CaseDeCourbe[] = r.jours.filter((j) => j.part !== null && j.jour >= cours.depuis).map((j) => [colonne(j.jour, cours.depuis, a, L, 4), rangee(j.part!, 112, H, 4)]);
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
                <CourbeEnCases
                  largeur={L}
                  hauteur={H}
                  titre=""
                  lignes={[{ rangee: rangee(100, 112, H, 4), couleur: PAL.O, pointille: true }]}
                  traits={points.length > 1 ? [{ points, couleur: couleurDe(r.rarete), aire: true }] : []}
                  grandePiece={points[points.length - 1] ?? null}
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
            barres: cours.parJour.map((j, i) => ({ colonne: 3 + i * PAS, rangee: rangee(j.ventes, haut, HB, 1) + (j.ventes === 0 ? 1 : 0), couleur: j.jour === a ? PAL.y : PAL.B, large: 4 })),
            class: "marche-volume-courbe",
          }}
          mots={dernierJour ? [{ x: 3 + (cours.parJour.length - 1) * PAS + 1, y: rangee(dernierJour.ventes, haut, HB, 1) - 5, contenu: <Etiquette t={fmtInt(dernierJour.ventes)} ton="or" dit={`${dernierJour.ventes} ventes ${jourEnMots(dernierJour.jour, a)}`} /> }] : []}
          jours={[jourEnMots(cours.depuis, a), "aujourd'hui"]}
        />
      </section>
    </>
  );
}

/** Les jours qui restent à un ordre, en mots courts. */
function finEnMots(expireLe: string, maintenant: number): string {
  const jours = Math.ceil((Date.parse(expireLe) - maintenant) / 86_400_000);
  return jours > 1 ? `${jours} jours` : "Dernier jour";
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
      <Px t={finEnMots(o.expireLe, maintenant)} couleur="doux" />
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
  }, [lireLeCours, lireMiens]);
  useEffect(() => {
    setFiche(null);
    if (ouvert) void lireLaFiche(ouvert);
  }, [ouvert, lireLaFiche]);

  /** Après un geste : tout se relit, et la fiche ouverte suit le nouveau cours de son objet. */
  const relire = async () => {
    const cours = await lireLeCours();
    void lireMiens();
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
          <FicheDeLObjet key={`${ouvert.emplacement}/${ouvert.objet}`} cours={ouvert} fiche={fiche} depuis={cours.depuis} aujourdhui={cours.aujourdhui} occupe={occupe} onFermer={() => setOuvert(null)} onPrendre={prendre} onProposer={proposer} />
        ) : (
          <LesObjets cours={cours} onOuvrir={ouvrir} />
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
