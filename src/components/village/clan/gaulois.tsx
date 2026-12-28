import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { basePath, call } from "../../../lib/compte/api";
import { casesDuGaulois, GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, type Tenue } from "../../../lib/gaulois";
import type { CouleurDEcriture } from "../../../lib/jeu/dans-la-page";
import { enCapitales, largeurFrappee, signesInconnus } from "../../../lib/jeu/ecriture";
import { finitionParId } from "../../../lib/village/cartes";
import { cleDuNom, parNomSansDouble } from "../../../lib/village/clan";
import { familierDe } from "../../../lib/village/familiers";
import { lireVitrine, type GauloisVitrine } from "../../../lib/village/vitrine";
import { Px } from "../../jeu/Pixels";
import { peindre } from "../BoutiquePixels";
import { CarteAnimee } from "../CarteAnimee";

/**
 * Les Gaulois des membres, pour les parties du clan (28 novembre 2026) : celui qui appelle, ceux qui ont misé, l'auteur
 * d'une idée paraissent par leur Gaulois en pixels, retrouvé dans la vitrine (`get_village`, lue une seule fois par page)
 * par leur nom. Un nom qu'elle ne connaît pas, ou que deux comptes portent, montre une silhouette, jamais le Gaulois d'un autre.
 */
let lecture: Promise<ReadonlyMap<string, GauloisVitrine>> | null = null;

function lireLesGaulois(): Promise<ReadonlyMap<string, GauloisVitrine>> {
  lecture ??= call<unknown>("get_village").then(
    (reponse) => parNomSansDouble(lireVitrine(reponse) ?? []),
    () => {
      lecture = null;
      return new Map<string, GauloisVitrine>();
    },
  );
  return lecture;
}

/** Les Gaulois de la vitrine, par nom : tenue, bannière, finition de carte, familier. */
export type GauloisDuClan = ReadonlyMap<string, GauloisVitrine> | null;

/** La tenue de chaque Gaulois du clan, par nom ; `null` tant que la vitrine n'est pas lue. */
export function useGauloisDuClan(actif = true): GauloisDuClan {
  const [gaulois, setGaulois] = useState<GauloisDuClan>(null);
  useEffect(() => {
    if (actif) void lireLesGaulois().then(setGaulois);
  }, [actif]);
  return gaulois;
}

export const ficheDe = (gaulois: GauloisDuClan, nom: string): GauloisVitrine | null => gaulois?.get(cleDuNom(nom)) ?? null;
export const tenueDe = (gaulois: GauloisDuClan, nom: string): Tenue | null => ficheDe(gaulois, nom)?.tenue ?? null;

/**
 * La carte d'un membre, la même que « Ma carte » : son Gaulois devant sa bannière, sa finition, son familier, son nom sur
 * la plaque. Pour mettre un membre en valeur (le plus près du pronostic). Sans fiche dans la vitrine : son buste en
 * silhouette, jamais la carte d'un autre.
 */
export function CarteDuMembre({ fiche, nom, classe = "clan-carte-membre" }: { fiche: GauloisVitrine | null; nom: string; classe?: string }) {
  if (!fiche) return <Buste tenue={null} echelle={3} />;
  const fond = fiche.banniere ? `--banniere:url("${basePath()}/bannieres/${fiche.banniere}.png")` : undefined;
  return <CarteAnimee tenue={fiche.tenue} fond={fond} finition={finitionParId(fiche.carte ?? null)} familier={familierDe(fiche.familier)} classe={classe} nom={nom} />;
}

/**
 * Le buste d'un Gaulois (le haut de son dessin, coupé sous les épaules), agrandi d'un nombre entier, sans lissage.
 * Décoratif : son nom est toujours écrit à côté. Sans tenue connue, une silhouette.
 */
export function Buste({ tenue, echelle = 2, entier = false, classe = "" }: { tenue: Tenue | null; echelle?: number; entier?: boolean; classe?: string }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const cases = useMemo(() => casesDuGaulois(tenue ?? TENUE_DE_DEPART), [tenue]);
  useEffect(() => peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, cases), [cases]);
  return (
    <span class={`clan-buste ${entier ? "clan-buste-entier" : ""} ${tenue ? "" : "clan-buste-inconnu"} ${classe}`} style={`--e:${echelle}`} aria-hidden="true">
      <canvas ref={toile} width={GAULOIS_LARGEUR} height={GAULOIS_HAUTEUR} />
    </span>
  );
}

/** La tête d'un Gaulois dans un rond (les vocaux du clan) ; sans tenue connue, une silhouette. Décorative. */
export function TeteDuGaulois({ tenue }: { tenue: Tenue | null }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const cases = useMemo(() => casesDuGaulois(tenue ?? TENUE_DE_DEPART), [tenue]);
  useEffect(() => peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, cases), [cases]);
  return <canvas ref={toile} width={GAULOIS_LARGEUR} height={GAULOIS_HAUTEUR} aria-hidden="true" data-inconnu={tenue ? undefined : ""} />;
}

/** Un nom de membre : en pixels s'il s'y écrit et tient dans `auPlus` cases, sinon en lettres du site. */
export function Nom({ nom, couleur = "texte", auPlus = 110, classe = "" }: { nom: string; couleur?: CouleurDEcriture; auPlus?: number; classe?: string }) {
  const capitales = enCapitales(nom);
  if (signesInconnus(capitales).length === 0 && largeurFrappee(capitales) <= auPlus) return <Px t={nom} couleur={couleur} dit={nom} classe={classe} />;
  return <span class={`clan-nom-texte ${classe}`}>{nom}</span>;
}

/**
 * Ceux qui viennent, par leur vrai Gaulois, côte à côte, le premier devant ; au-delà de `auPlus`, « +n ». Ceux que le
 * serveur compte sans les nommer ne sont que dans « +n » : jamais un Gaulois de remplacement. Décorative : les noms et
 * le nombre sont dits à côté.
 */
export function Foule({ noms, n, gaulois, auPlus = 3, echelle = 1, entier = true }: { noms: readonly string[]; n: number; gaulois: GauloisDuClan; auPlus?: number; echelle?: number; entier?: boolean }) {
  if (n < 1) return null;
  const montres = noms.slice(0, auPlus);
  const reste = n - montres.length;
  return (
    <span class={`clan-foule ${entier ? "" : "clan-foule-bustes"}`} style={`--e:${echelle}`} aria-hidden="true">
      {montres.map((nom, i) => (
        <span key={nom} class="clan-foule-un" style={`z-index:${auPlus - i}`} title={nom}>
          <Buste tenue={tenueDe(gaulois, nom)} echelle={echelle} entier={entier} />
        </span>
      ))}
      {reste > 0 && <Px t={`+${reste}`} couleur="texte" muet classe="clan-foule-plus" />}
    </span>
  );
}
