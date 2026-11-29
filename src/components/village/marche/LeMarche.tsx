import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { call } from "../../../lib/compte/api";
import { fmtInt } from "../../../lib/format";
import { EMPLACEMENTS_OBJETS, NOMS_EMPLACEMENTS, RARETES, vignetteDeLObjet, type Emplacement, type Rarete } from "../../../lib/gaulois";
import { PAL } from "../../../lib/jeu/palette";
import { PRIX_PAR_RARETE } from "../../../lib/village/contrat";
import { colonne, jourEnMots, rangee, variation, variationEnPoints, type CaseDeCourbe, type CoursDUnObjet, type CoursDuMarche, type FicheDuCours, type Sens } from "../../../lib/village/cours-du-marche";
import { objetDuMarche, type ObjetDuMarche } from "../../../lib/village/ecran-marche";
import { echelleEntiere } from "../../../lib/village/vestiaire-rayons";
import { Etiquette, Px } from "../../jeu/Pixels";
import { Pixels } from "../BoutiquePixels";
import { BoutonDuJeu, PrixDuJeu, Ruban, SousTitre } from "../BoutiqueDuJeu";
import { IconeDeRarete } from "../IconeDeRarete";
import { CaseObjet } from "../MarcheCase";
import { CourbeEnCases, type ProprietesDeLaCourbe } from "./CourbeEnCases";

/**
 * « Le marché » (maquette du 29 novembre 2026, demande du pilote : « séparer le marché de la boutique », « des interfaces
 * graphiques de l'évolution des prix » ; allégée le même jour : « trop surchargé d'info, on s'y perd ») : l'écran des échanges
 * entre Gaulois, à part de la boutique du jeu. Trois volets : les objets (en cartes, leur prix et leur courbe), les prix (par
 * rareté, et les ventes par jour), mes échanges (privés). Aucun nom de membre, aucune heure de vente : le jour seulement.
 */

const COULEUR_RARETE: Readonly<Record<Rarete, string>> = { commun: "#4aa3ff", "peu-commun": "#3a4fe8", epique: "#9b4dff", mystique: "#ff2e4a", legendaire: "#f2b632" };
const ICONE_RAYON = { tete: "rayon-tete", haut: "rayon-haut", bas: "rayon-bas", pieds: "rayon-pieds", arme: "rayon-arme" } as const;
/** Les cartes montrées d'abord ; la suite sur demande. */
const D_ABORD = 12;

type Volet = "objets" | "prix" | "miens";
type Lisible = CoursDUnObjet & ObjetDuMarche;

/** Mes échanges, privés : ce que le serveur rendrait à son seul titulaire. */
interface MesEchanges {
  solde: number;
  misDeCote: number;
  offres: (ObjetDuMarche & { prix: number; fin: string })[];
  demandes: (ObjetDuMarche & { prix: number; fin: string })[];
  historique: (ObjetDuMarche & { jour: string; prix: number; sens: "achat" | "vente" })[];
}

/** Mes échanges relus : chaque ligne prend le nom et la rareté de son objet au catalogue ; un objet inconnu est sauté. */
function lireMesEchanges(brut: unknown): MesEchanges | null {
  if (brut === null || typeof brut !== "object") return null;
  const b = brut as Record<string, unknown>;
  const lignes = <T extends object>(l: unknown): (T & ObjetDuMarche)[] =>
    (Array.isArray(l) ? l : []).flatMap((x: Record<string, unknown>) => {
      const o = objetDuMarche(x["emplacement"], x["objet"]);
      return o ? [{ ...(x as T), ...o }] : [];
    });
  if (typeof b["solde"] !== "number" || typeof b["misDeCote"] !== "number") return null;
  return { solde: b["solde"], misDeCote: b["misDeCote"], offres: lignes(b["offres"]), demandes: lignes(b["demandes"]), historique: lignes(b["historique"]) };
}

const aujourdHui = (luLe: string): string => luLe.slice(0, 10);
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

/**
 * Les points d'un trait en marches : le dernier prix connu reste le même jusqu'à la vente suivante, puis jusqu'à aujourd'hui.
 * Plusieurs ventes d'un même jour : leur médiane. Rien avant la première vente.
 */
function marches(ventes: readonly { jour: string; prix: number }[], de: string, a: string, L: number, H: number, max: number, marge = 2): CaseDeCourbe[] {
  const parJour = new Map<string, number[]>();
  for (const v of ventes) if (v.jour >= de && v.jour <= a) parJour.set(v.jour, [...(parJour.get(v.jour) ?? []), v.prix]);
  const points: CaseDeCourbe[] = [];
  let y: number | null = null;
  for (const jour of [...parJour.keys()].sort()) {
    const prix = [...parJour.get(jour)!].sort((p, q) => p - q);
    const x = colonne(jour, de, a, L, marge);
    const ny = rangee(prix[Math.floor(prix.length / 2)]!, max, H, marge);
    if (y !== null) points.push([x, y]);
    points.push([x, ny]);
    y = ny;
  }
  if (y !== null) points.push([L - 1 - marge, y]);
  return points;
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
          <span key={i} class={`marche-planche-mot ${m.aGauche ? "marche-planche-mot-gauche" : ""} ${m.aDroite ? "marche-planche-mot-droite" : ""} ${m.secondaire ? "marche-planche-mot-secondaire" : ""}`} style={`left:${((m.x + 0.5) / courbe.largeur) * 100}%;top:${((m.y + 0.5) / courbe.hauteur) * 100}%`}>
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

/** La petite courbe d'une carte : le dernier prix connu, jour après jour, son aire, et la dernière vente en grande pièce. */
function PetiteCourbe({ cours, de, a }: { cours: Lisible; de: string; a: string }) {
  const L = 56;
  const H = 20;
  const points = useMemo(() => marches(cours.ventes, de, a, L, H, PRIX_PAR_RARETE[cours.rarete], 4), [cours, de, a]);
  if (points.length === 0) return <span class="marche-carte-courbe marche-carte-courbe-vide" aria-hidden="true" />;
  return <CourbeEnCases largeur={L} hauteur={H} titre="" traits={[{ points, couleur: COULEUR_RARETE[cours.rarete], aire: true }]} grandePiece={points[points.length - 2] ?? null} class="marche-carte-courbe" />;
}

/** La carte d'un objet : son image, « Hors rayon » s'il n'est pas à la boutique, son dernier prix, sa tendance, sa courbe. */
function CarteDuMarche({ cours, de, a, onOuvrir }: { cours: Lisible; de: string; a: string; onOuvrir: () => void }) {
  const dernier = cours.ventes.length > 0 ? cours.ventes[cours.ventes.length - 1]! : null;
  return (
    <li class="marche-carte">
      <span class="marche-carte-image">
        <button type="button" class="marche-carte-case" onClick={onOuvrir} aria-label={`${cours.nom} : voir son prix`} data-testid="marche-ligne">
          <CaseObjet objet={cours} />
        </button>
        {!cours.enRayon && <Etiquette t="Hors rayon" ton="or" dit="pas à la boutique cette semaine" classe="marche-carte-etiquette" />}
      </span>
      <span class="marche-carte-prix">
        {dernier ? <PrixDuJeu valeur={dernier.prix} /> : <Px t="Pas encore vendu" couleur="doux" />}
        <Tendance avant={cours.prixAvant} apres={cours.prix7} />
      </span>
      <PetiteCourbe cours={cours} de={de} a={a} />
    </li>
  );
}

/** Le volet « Les objets » : les rayons, puis les cartes, les plus échangés d'abord. */
function LesObjets({ cours, onOuvrir }: { cours: CoursDuMarche; onOuvrir: (o: Lisible) => void }) {
  const [rayon, setRayon] = useState<Emplacement | null>(null);
  const [tout, setTout] = useState(false);
  const a = aujourdHui(cours.luLe);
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
    <section class="marche-objets jeu-panneau jeu-n9" aria-label="Les objets du marché" data-testid="marche-cote">
      <div class="marche-filtre" role="group" aria-label="Montrer un rayon">
        <BoutonDuJeu t="Tout" bleu={rayon !== null} presse={rayon === null} onClick={() => setRayon(null)} />
        {EMPLACEMENTS_OBJETS.map((e) => (
          <BoutonDuJeu key={e} t={NOMS_EMPLACEMENTS[e]} bleu={rayon !== e} presse={rayon === e} icone={ICONE_RAYON[e]} onClick={() => setRayon(rayon === e ? null : e)} />
        ))}
      </div>
      <ul class="marche-cartes">
        {(tout ? montres : montres.slice(0, D_ABORD)).map((o) => (
          <CarteDuMarche key={`${o.emplacement}/${o.objet}`} cours={o} de={cours.depuis} a={a} onOuvrir={() => onOuvrir(o)} />
        ))}
      </ul>
      {!tout && montres.length > D_ABORD && (
        <div class="marche-suite">
          <BoutonDuJeu t={`Voir les ${montres.length - D_ABORD} autres`} bleu onClick={() => setTout(true)} />
        </div>
      )}
    </section>
  );
}

/** Un des deux gestes de la fiche : acheter au moins cher, ou vendre au plus offrant. */
function Geste({ titre, prix, nombre, bouton }: { titre: string; prix: number | null; nombre: string; bouton: ComponentChildren }) {
  return (
    <div class="marche-geste jeu-panneau jeu-n9">
      <Px t={titre} relief="ombre" />
      {prix !== null ? <PrixDuJeu valeur={prix} classe="marche-geste-prix" /> : <Px t="Personne" couleur="doux" classe="marche-geste-prix" />}
      <Px t={nombre} couleur="doux" plie />
      {bouton}
    </div>
  );
}

/** La fiche d'un objet : sa carte, sa courbe annotée, et les deux gestes. */
function FicheDeLObjet({ cours, fiche, depuis, luLe, onFermer, onAction }: { cours: Lisible; fiche: FicheDuCours | null; depuis: string; luLe: string; onFermer: () => void; onAction: (mots: string) => void }) {
  const a = aujourdHui(luLe);
  const L = 160;
  const H = 52;
  const prixBoutique = PRIX_PAR_RARETE[cours.rarete];
  const max = Math.round(prixBoutique * 1.18);
  const dessin = useMemo(() => {
    const plafond = rangee(prixBoutique, max, H);
    const bandes = (fiche?.enRayon ?? []).map((b) => ({ de: colonne(b.de < depuis ? depuis : b.de, depuis, a, L), a: colonne(b.a > a ? a : b.a, depuis, a, L) }));
    const pieces: CaseDeCourbe[] = cours.ventes.map((v) => [colonne(v.jour, depuis, a, L), rangee(v.prix, max, H)]);
    return { plafond, bandes, pieces, traitPoints: marches(cours.ventes, depuis, a, L, H, max), derniere: pieces[pieces.length - 1] ?? null };
  }, [fiche, cours, depuis, a, max, prixBoutique]);
  const dernier = cours.ventes[cours.ventes.length - 1] ?? null;
  const vendable = (fiche?.aMoi.vendables ?? 0) > 0;
  const maquette = " (maquette : rien n'est envoyé)";
  const mots: MotDePlanche[] = [
    { x: 3, y: dessin.plafond - 4, aGauche: true, contenu: <Px t={`Boutique ${fmtInt(prixBoutique)}`} couleur="encre" dit={`Prix de la boutique, le plus haut permis : ${fmtInt(prixBoutique)} statères`} /> },
    ...dessin.bandes.filter((b) => b.a - b.de >= 24).map((b) => ({ x: Math.round((b.de + b.a) / 2), y: H - 5, secondaire: true, contenu: <Px t="En rayon" couleur="marine" muet /> })),
  ];
  if (dessin.derniere && dernier) {
    const [x, y] = dessin.derniere;
    mots.push({ x: x > L * 0.8 ? x - 3 : x + 3, y: y - 6, aDroite: x > L * 0.8, aGauche: x <= L * 0.8, contenu: <Etiquette t={fmtInt(dernier.prix)} ton="or" dit={`Dernière vente : ${fmtInt(dernier.prix)} statères, ${jourEnMots(dernier.jour, a)}`} /> });
  }
  return (
    <section class="marche-fiche jeu-panneau jeu-n9" aria-labelledby="marche-fiche-titre" data-testid="marche-fiche">
      <div class="marche-fiche-tete">
        <BoutonDuJeu t="Tous les objets" bleu onClick={onFermer} classe="marche-fiche-retour" />
        <h3 id="marche-fiche-titre" class="marche-fiche-titre">
          <Px t={cours.nom} plie relief="ombre" />
        </h3>
      </div>
      <div class="marche-fiche-corps">
        <div class="marche-fiche-carte">
          <span class="marche-case">
            <CaseObjet objet={cours} mention={`${fmtInt(cours.exemplaires)} dans le clan`} />
          </span>
          {!cours.enRayon && <Etiquette t="Hors rayon" ton="or" dit={`pas à la boutique avant ${jourEnMots(cours.revientLe ?? a, a)}`} />}
        </div>
        <Planche
          courbe={{
            largeur: L,
            hauteur: H,
            titre: `Prix de « ${cours.nom} » depuis ${jourEnMots(depuis, a)} : ${cours.ventes.map((v) => `${fmtInt(v.prix)} ${jourEnMots(v.jour, a)}`).join(", ")}.`,
            bandes: dessin.bandes,
            lignes: [{ rangee: dessin.plafond, couleur: PAL.O, pointille: true }],
            traits: [{ points: dessin.traitPoints, couleur: COULEUR_RARETE[cours.rarete], epais: true, aire: true }],
            pieces: dessin.pieces.slice(0, -1),
            grandePiece: dessin.derniere,
            class: "marche-grande-courbe",
          }}
          mots={mots}
          jours={[jourEnMots(depuis, a), "aujourd'hui"]}
        />
      </div>
      <div class="marche-gestes">
        <Geste
          titre="Acheter"
          prix={cours.meilleureOffre}
          nombre={cours.offres > 1 ? `${cours.offres} en vente` : cours.offres === 1 ? "1 en vente" : "Aucun en vente"}
          bouton={
            cours.meilleureOffre !== null ? (
              <BoutonDuJeu t="Acheter" icone="action-acheter" dit={`Acheter « ${cours.nom} » au moins cher, ${fmtInt(cours.meilleureOffre)} statères`} onClick={() => onAction(`Acheté à ${fmtInt(cours.meilleureOffre!)}${maquette}`)} />
            ) : (
              <BoutonDuJeu t="Le demander" bleu icone="action-demander" dit={`Demander « ${cours.nom} » à votre prix`} onClick={() => onAction(`Demande posée : achat tout seul dès qu'un Gaulois vend à votre prix${maquette}`)} />
            )
          }
        />
        <Geste
          titre="Vendre"
          prix={cours.meilleureDemande}
          nombre={cours.demandes > 1 ? `${cours.demandes} le cherchent` : cours.demandes === 1 ? "1 le cherche" : "Personne ne le cherche"}
          bouton={
            vendable ? (
              cours.meilleureDemande !== null ? (
                <BoutonDuJeu t="Vendre" icone="action-vendre" dit={`Vendre le vôtre au plus offrant, ${fmtInt(cours.meilleureDemande)} statères`} onClick={() => onAction(`Vendu à ${fmtInt(cours.meilleureDemande!)}${maquette}`)} />
              ) : (
                <BoutonDuJeu t="Le mettre en vente" bleu icone="action-vendre" dit="Mettre le vôtre en vente à votre prix" onClick={() => onAction(`En vente : vendu tout seul dès qu'un Gaulois paie votre prix${maquette}`)} />
              )
            ) : (
              <Px t="Vous ne l'avez pas" couleur="doux" plie />
            )
          }
        />
      </div>
      {cours.meilleureOffre !== null && (
        <div class="marche-autre-prix">
          <BoutonDuJeu t="Proposer mon prix" bleu dit={`Demander « ${cours.nom} » à votre prix`} onClick={() => onAction(`Demande posée : achat tout seul dès qu'un Gaulois vend à votre prix${maquette}`)} />
        </div>
      )}
    </section>
  );
}

/** Le volet « Les prix » : ce qu'on paie par rareté, en part du prix de la boutique, puis les ventes par jour. */
function LesPrix({ cours }: { cours: CoursDuMarche }) {
  const a = aujourdHui(cours.luLe);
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
      <section class="marche-raretes jeu-panneau jeu-n9" aria-labelledby="marche-raretes-titre">
        <SousTitre t="Ce qu'on paie, en part du prix boutique" id="marche-raretes-titre" icone="action-marche" />
        <ul class="marche-raretes-liste">
          {cours.parRarete.map((r) => {
            const points: CaseDeCourbe[] = r.jours.filter((j) => j.part !== null).map((j) => [colonne(j.jour, cours.depuis, a, L, 4), rangee(j.part!, 112, H, 4)]);
            return (
              <li key={r.rarete} class="marche-rarete" data-rarete={r.rarete}>
                <span class="marche-rarete-tete">
                  <IconeDeRarete rarete={r.rarete} echelle={2} />
                  <Px t={RARETES[r.rarete].nom} couleur={r.rarete} />
                </span>
                <span class="marche-rarete-chiffre">
                  <Px t={r.part7 !== null ? `${r.part7} %` : "Pas de vente"} relief="ombre" classe="marche-rarete-part" dit={r.part7 !== null ? `${r.part7} % du prix de la boutique cette semaine` : "Pas de vente cette semaine"} />
                  <Tendance avant={r.partAvant} apres={r.part7} points />
                </span>
                <CourbeEnCases
                  largeur={L}
                  hauteur={H}
                  titre=""
                  lignes={[{ rangee: rangee(100, 112, H, 4), couleur: PAL.O, pointille: true }]}
                  traits={points.length > 1 ? [{ points, couleur: COULEUR_RARETE[r.rarete], aire: true }] : []}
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
          <span class="boutique-jeu-compte tnum">{fmtInt(cours.semaine.ventes)} cette semaine</span>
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

/** Le volet « Mes échanges », à son seul titulaire : ses offres, ses demandes, ce qu'il a acheté ou vendu. */
function Miens({ miens, a }: { miens: MesEchanges; a: string }) {
  const Ordre = ({ o, sorte }: { o: ObjetDuMarche & { prix: number; fin: string }; sorte: string }) => (
    <li class="marche-ordre">
      <span class="marche-case">
        <CaseObjet objet={o} />
      </span>
      <PrixDuJeu valeur={o.prix} />
      <Px t={o.fin.replace(/^Encore /, "")} couleur="doux" />
      <BoutonDuJeu t="Retirer" bleu dit={`Retirer ${sorte} « ${o.nom} »`} onClick={() => undefined} />
    </li>
  );
  return (
    <section class="marche-miens jeu-panneau jeu-n9" aria-label="Mes échanges">
      {miens.offres.length > 0 && (
        <>
          <SousTitre t="Je vends" icone="action-vendre">
            <span class="boutique-jeu-compte tnum">{fmtInt(miens.offres.length)} sur 5</span>
          </SousTitre>
          <ul class="marche-ordres">
            {miens.offres.map((o) => (
              <Ordre key={o.objet} o={o} sorte="l'offre de" />
            ))}
          </ul>
        </>
      )}
      {miens.demandes.length > 0 && (
        <>
          <SousTitre t="Je cherche" icone="action-demander">
            <span class="boutique-jeu-compte tnum">{fmtInt(miens.demandes.length)} sur 5</span>
          </SousTitre>
          <ul class="marche-ordres">
            {miens.demandes.map((o) => (
              <Ordre key={o.objet} o={o} sorte="la demande de" />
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
                <Px t={jourEnMots(h.jour, a)} couleur="doux" />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** L'écran du marché : la tête (bourse et volets), puis le volet ouvert ou la fiche de l'objet choisi. */
export function LeMarche() {
  const [cours, setCours] = useState<CoursDuMarche | null | "panne">(null);
  const [miens, setMiens] = useState<MesEchanges | null>(null);
  const [volet, setVolet] = useState<Volet>("objets");
  const [ouvert, setOuvert] = useState<Lisible | null>(null);
  const [fiche, setFiche] = useState<FicheDuCours | null>(null);
  const [dit, setDit] = useState<string | null>(null);
  useEffect(() => {
    call<CoursDuMarche>("get_cours_du_marche").then(setCours, () => setCours("panne"));
    call<unknown>("get_mes_echanges").then((m) => setMiens(lireMesEchanges(m)), () => setMiens(null));
  }, []);
  useEffect(() => {
    setFiche(null);
    setDit(null);
    if (ouvert) void call<FicheDuCours>("get_cours_d_un_objet", { p_emplacement: ouvert.emplacement, p_objet: ouvert.objet }).then(setFiche, () => setFiche(null));
  }, [ouvert]);
  if (cours === null) return <Px t="Lecture du marché" couleur="doux" classe="marche-lecture" />;
  if (cours === "panne") return <Px t="Le marché ne répond pas pour l'instant." couleur="doux" plie />;
  const a = aujourdHui(cours.luLe);
  const ouvrir = (o: Lisible) => {
    setOuvert(o);
    requestAnimationFrame(() => document.getElementById("marche-fiche-titre")?.scrollIntoView({ block: "center" }));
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
              onClick={() => {
                setVolet(v);
                setOuvert(null);
              }}
            />
          ))}
        </nav>
      </section>
      {dit && (
        <p class="marche-dit" role="status">
          <Px t={dit} plie />
        </p>
      )}
      {volet === "objets" && (ouvert ? <FicheDeLObjet cours={ouvert} fiche={fiche} depuis={cours.depuis} luLe={cours.luLe} onFermer={() => setOuvert(null)} onAction={setDit} /> : <LesObjets cours={cours} onOuvrir={ouvrir} />)}
      {volet === "prix" && <LesPrix cours={cours} />}
      {volet === "miens" && miens && <Miens miens={miens} a={a} />}
      <Px t={`Relu à ${heureEnMots(cours.luLe)}`} couleur="doux" classe="marche-lu" />
    </div>
  );
}
