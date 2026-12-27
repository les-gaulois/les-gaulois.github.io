/**
 * Ce que les écrans des Gaulois uniques déduisent de ce qu'ils ont reçu (15 novembre 2026) : la section « Gaulois
 * uniques » de « La boutique » et le choix du corps dans « Mon Gaulois » (`src/components/village/Modeles.tsx`). Des
 * calculs purs : les lignes des chances de la pochette, les modèles du compte, l'essayage. Rien
 * ne décide d'un droit, d'un prix ni d'un tirage : le serveur le fait, et `modeles.ts` lit ses réponses.
 */
import { RARETES } from "../gaulois";
import { rognerLeDessin, type Album, type ElementDeLAlbum } from "./album-pochette";
import type { MesModeles } from "./contrat";
import type { DessinEnCases } from "./ecran-familiers";
import { MODELES, MODELES_DU_BOOSTER, RARETES_DES_GAULOIS_UNIQUES, chancesDeLaPochetteDesModeles, type RareteDUnique, etatDuModele, modeleNu, modelesParRarete, restantsParRarete, type EtatDuModele, type ModeleRange, type PochetteDesModeles } from "./modeles";

/** Un remboursement de la pochette : la part du prix rendue, en pour cent, et les statères rendus. */
export interface Rendu {
  pourcent: number;
  rendu: number;
}

/**
 * Ce que la pochette rend quand elle ne donne pas de Gaulois unique : la part des pochettes qui remboursent, en pour cent,
 * et chaque palier avec ses statères, du plus petit au plus grand (arrondis comme le serveur, `round(prix × palier / 100)`).
 * La part est celle de ce compte : celle du serveur, plus les chances des raretés où il a déjà tous les modèles
 * (`chancesDeLaPochetteDesModeles`). `null` pour une pochette qui ne rend rien.
 */
export function rendusDeLaPochette(pochette: Pick<PochetteDesModeles, "prix" | "chances" | "remboursement" | "paliers">, possedes: ReadonlySet<string> = new Set(), liste: readonly ModeleRange[] = MODELES_DU_BOOSTER): { chance: number; paliers: Rendu[] } | null {
  const chance = chancesDeLaPochetteDesModeles(pochette, possedes, liste)?.remboursement ?? pochette.remboursement;
  if (!(chance > 0) || pochette.paliers.length === 0) return null;
  const paliers = [...pochette.paliers].sort((a, b) => a - b).map((pourcent) => ({ pourcent, rendu: Math.round((pochette.prix * pourcent) / 100) }));
  return { chance, paliers };
}

/** Une ligne des chances de la pochette des Gaulois uniques, pour ce compte. */
export interface LigneDeChance {
  rarete: RareteDUnique;
  nom: string;
  rang: number;
  /** La chance réelle pour ce compte, en pour cent de toutes les pochettes, remboursements compris : 0 quand il a déjà tous les modèles de cette rareté. */
  chance: number;
  /** Les modèles de cette rareté qu'il lui reste à recevoir, et combien il y en a en tout. */
  reste: number;
  total: number;
}

/**
 * Les chances de la pochette pour ce compte, de la rareté la plus courante à la plus rare, en pour cent de toutes les
 * pochettes : celles du serveur, prises dans la part qui donne un modèle, une rareté où il a tout tombant à 0 au profit des statères rendus
 * (`chancesDeLaPochetteDesModeles`). Avec la part des remboursements (`rendusDeLaPochette`), elles font cent. `null` quand il n'a
 * plus rien à recevoir.
 */
export function lignesDesChances(pochette: Pick<PochetteDesModeles, "chances" | "remboursement">, possedes: ReadonlySet<string>, liste: readonly ModeleRange[] = MODELES_DU_BOOSTER): LigneDeChance[] | null {
  const chances = chancesDeLaPochetteDesModeles(pochette, possedes, liste);
  if (!chances) return null;
  const restants = restantsParRarete(possedes, liste);
  const totaux = modelesParRarete(liste);
  return RARETES_DES_GAULOIS_UNIQUES.map((rarete) => ({ rarete, nom: RARETES[rarete].nom, rang: RARETES[rarete].rang, chance: chances.parRarete[rarete], reste: restants[rarete], total: totaux[rarete] }));
}

/** Combien de Gaulois uniques ce compte n'a pas encore. */
export const resteADecouvrir = (possedes: ReadonlySet<string>, liste: readonly ModeleRange[] = MODELES_DU_BOOSTER): number => liste.filter((modele) => !possedes.has(modele.id)).length;

/** « 3 sur 11 ». */
export const surCombien = (nombre: number, total: number): string => `${nombre} sur ${total}`;

/** Les modèles du compte, dans l'ordre de la galerie : un modèle inconnu de ce dessin est écarté. */
export function modelesPossedes(mes: Pick<MesModeles, "modeles"> | null, liste: readonly ModeleRange[] = MODELES): ModeleRange[] {
  const ids = new Set((mes?.modeles ?? []).map((ligne) => ligne.modele));
  return liste.filter((modele) => ids.has(modele.id));
}


/** Les silhouettes de la pochette : jusqu'à trois modèles que le compte n'a pas, ou les trois premiers s'il les a tous. */
export function modelesDeLaPochette(possedes: ReadonlySet<string>, liste: readonly ModeleRange[] = MODELES_DU_BOOSTER): ModeleRange[] {
  const restants = liste.filter((modele) => !possedes.has(modele.id));
  return (restants.length > 0 ? restants : liste).slice(0, 3);
}

/** Ce que l'essayage d'un modèle propose : l'acheter, le porter, ou revenir au corps humain. */
export type ActionDeLEssai = "acheter" | "porter" | "enlever";

const ACTIONS: Readonly<Record<EtatDuModele, ActionDeLEssai>> = { "a-obtenir": "acheter", "a-moi": "porter", porte: "enlever" };

export const actionDeLEssai = (id: string, mes: Pick<MesModeles, "modeles" | "porte"> | null): ActionDeLEssai => ACTIONS[etatDuModele(id, mes)];

/** L'essayage tient-il encore ? Un modèle porté ne s'essaie pas : le Gaulois le porte déjà. */
export const essaiDuModeleValide = (id: string | null, mes: Pick<MesModeles, "modeles" | "porte"> | null): string | null => (id !== null && etatDuModele(id, mes) !== "porte" ? id : null);

const NUS_ROGNES = new Map<string, DessinEnCases | null>();
/** Le modèle seul, rogné à son dessin : calculé une fois par modèle de la vraie liste. */
function nuRogne(modele: ModeleRange, liste: readonly ModeleRange[]): DessinEnCases | null {
  if (liste === MODELES_DU_BOOSTER && NUS_ROGNES.has(modele.id)) return NUS_ROGNES.get(modele.id) ?? null;
  const nu = modeleNu(modele.id);
  const dessin = nu && rognerLeDessin(nu);
  if (liste === MODELES_DU_BOOSTER) NUS_ROGNES.set(modele.id, dessin);
  return dessin;
}

/**
 * L'album de la pochette des Gaulois uniques (16 novembre 2026, `AlbumPochette.tsx`) : les modèles famille par famille (montrés par rareté, `casesDuGroupe`),
 * en couleur comme dans la vitrine, avec leur chance dans la prochaine pochette de ce compte, comme le tirage : la part qui
 * donne un modèle, la rareté selon ses chances pour lui (`chancesDeLaPochetteDesModeles`), puis un de ses modèles manquants, à
 * chances égales ; 0 pour un modèle déjà reçu, la pochette ne le redonne jamais. Avec la part des remboursements, que
 * l'écran montre au-dessus des cases (`rendusDeLaPochette`), les chances font cent.
 */
export function albumDesModeles(mes: Pick<MesModeles, "modeles" | "pochette">, liste: readonly ModeleRange[] = MODELES_DU_BOOSTER): Album {
  const possedes = new Set(mes.modeles.map((ligne) => ligne.modele));
  const pourMoi = chancesDeLaPochetteDesModeles(mes.pochette, possedes, liste)?.parRarete;
  const restants = restantsParRarete(possedes, liste);
  const elements = liste.map(
    (modele): ElementDeLAlbum => ({
      id: modele.id,
      nom: modele.nom,
      rarete: modele.rarete,
      groupe: modele.famille,
      detail: modele.famille,
      dessin: nuRogne(modele, liste),
      silhouette: false,
      possede: possedes.has(modele.id),
      montre: false,
      chance: possedes.has(modele.id) || !pourMoi || restants[modele.rarete] === 0 ? 0 : pourMoi[modele.rarete] / restants[modele.rarete],
    }),
  );
  return { titre: "Dans la pochette des Gaulois uniques", sous: `${surCombien(elements.filter((e) => e.possede).length, elements.length)} à vous`, libelleDesGroupes: "Montrer une famille", elements };
}
