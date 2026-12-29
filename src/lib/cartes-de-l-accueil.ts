/**
 * Toutes les cartes à collectionner que montre l'accueil (29 décembre 2026) : les objets à rareté, les familiers et les Gaulois
 * uniques du catalogue. Une ligne par carte ; son dessin n'est fait qu'au moment de la montrer (`dessinDeLaCarte`).
 */
import { carteDuFamilier, carteDuModele } from "../components/village/cartes-des-choses";
import { OBJETS, vignetteDeLObjet } from "./gaulois";
import { FAMILIERS } from "./village/familiers";
import { cleDeLObjet } from "./village/fonds-objets";
import { MODELES } from "./village/modeles";

export interface CarteDeLAccueil {
  /** `emplacement/objet`, `familier/id` ou `unique/id`. */
  cle: string;
  nom: string;
  rarete: string;
}

type Emplacement = keyof typeof OBJETS;

export function cartesACollectionner(): CarteDeLAccueil[] {
  const objets = (Object.keys(OBJETS) as Emplacement[]).flatMap((e) =>
    Object.entries(OBJETS[e] as Record<string, { nom: string; rarete?: string | null }>).flatMap(([id, o]) => (o.rarete ? [{ cle: `${e}/${id}`, nom: o.nom, rarete: o.rarete }] : [])),
  );
  return [...objets, ...FAMILIERS.map((f) => ({ cle: `familier/${f.id}`, nom: f.nom, rarete: f.rarete })), ...MODELES.map((m) => ({ cle: `unique/${m.id}`, nom: m.nom, rarete: m.rarete }))];
}

/** Ce que `CarteDeCosmetique` attend pour cette carte : la même que dans le jeu. */
export function dessinDeLaCarte(c: CarteDeLAccueil) {
  const [sorte = "", id = ""] = c.cle.split("/");
  const familier = sorte === "familier" ? FAMILIERS.find((f) => f.id === id) : undefined;
  if (familier) return carteDuFamilier(familier);
  const modele = sorte === "unique" ? MODELES.find((m) => m.id === id) : undefined;
  if (modele) return { ...carteDuModele(modele), sous: null };
  return { nom: c.nom, rarete: c.rarete, cle: cleDeLObjet(sorte as Emplacement, id), dessin: vignetteDeLObjet(sorte as never, id as never) };
}

/** Le moins de cartes dans un rang du défilé : de quoi couvrir un grand écran avant que la file recommence. */
export const PAR_RANG = 12;

/**
 * Les deux rangs du défilé. Peu de cartes : chaque rang les a toutes, dans un autre ordre, et les répète. `copie` : la carte a déjà
 * paru, elle n'est là que pour le défilé et ne se dit pas deux fois.
 */
export function rangsDuDefile<T>(liste: readonly T[]): { c: T; copie: boolean }[][] {
  if (liste.length === 0) return [];
  const moitie = Math.ceil(liste.length / 2);
  const rangs = liste.length < PAR_RANG ? [liste, [...liste].reverse()] : [liste.slice(0, moitie), liste.slice(moitie)];
  const vues = new Set<T>();
  return rangs.map((rang) =>
    Array.from({ length: rang.length * Math.ceil(PAR_RANG / rang.length) }, (_, i) => {
      const c = rang[i % rang.length]!;
      const copie = vues.has(c);
      vues.add(c);
      return { c, copie };
    }),
  );
}

/** Un ordre qui mêle les raretés, toujours le même : la page dite par le serveur et celle du navigateur se ressemblent. */
export function melanger<T>(liste: readonly T[]): T[] {
  let s = 11;
  return liste
    .map((v) => ({ v, rang: (s = (s * 16807) % 2147483647) }))
    .sort((a, b) => a.rang - b.rang)
    .map(({ v }) => v);
}
