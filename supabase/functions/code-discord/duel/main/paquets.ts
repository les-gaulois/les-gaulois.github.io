/**
 * Les paquets tout faits de « La main de Gaulois » : le paquet de départ et celui de la machine, avec son familier. Le
 * serveur tire celui de la machine avec la même graine (`internal.main_paquet_modeste`, `internal.main_familier_de_la_machine`).
 */
import { CARTES_DE_LA_MAIN, cartesDuPaquet, entier, melanger, refusDuPaquet } from "./regles.ts";
import type { CarteDeLaMain, Hasard } from "./regles.ts";

/**
 * Le paquet de départ : 20 cartes, 4 par emplacement, de base, communes et peu communes. Choisi de nouveau pour la version 2
 * des règles (29 novembre 2026) parmi 250 paquets « modestes » (`paquetModeste`, graines 50 000 à 50 249 éparpillées, celui
 * de 50 191) : la machine économe qui le joue gagne 53 fois sur 100 contre la machine économe et un paquet modeste (3 000
 * duels, une graine neuve à chaque manche). Celui de la maquette v21 n'en gagnait plus que 45.
 */
export const PAQUET_DE_DEPART: readonly string[] = [
  "epee-courte", "bouclier-bois", "bouclier-rond-peint", "parapluie", "bonnet", "casque-nasal", "bonnet", "chapeau-paille",
  "gilet-sauvetage", "tunique", "cape-capuche", "gambison", "bottes-neige", "bottes-pluie", "bottes-fourrees", "bottes",
  "braies-courtes", "kilt-carreaux", "braies-lacees", "braies-rayees",
];
const refus = refusDuPaquet(PAQUET_DE_DEPART);
if (refus) throw new Error("paquet de départ refusé : " + refus);

/** Par emplacement, les cartes d'un paquet modeste : chaque carte de base trois fois, puis les communes et peu communes. */
export const RESERVE_MODESTE: readonly (readonly CarteDeLaMain[])[] = [0, 1, 2, 3, 4].map((s) => [
  ...CARTES_DE_LA_MAIN.filter((c) => c.rar === 0 && c.slot === s).flatMap((c) => [c, c, c]),
  ...CARTES_DE_LA_MAIN.filter((c) => c.rar > 0 && c.rar <= 2 && c.slot === s),
]);

/** Le paquet modeste de la machine : les cinq réserves mélangées dans l'ordre, puis les 4 dernières de chacune. */
export function paquetModeste(h: Hasard): CarteDeLaMain[] {
  const dispo = RESERVE_MODESTE.map((r) => melanger(r.slice(), h));
  const res: CarteDeLaMain[] = [];
  for (const d of dispo) for (let k = 0; k < 4; k++) res.push(d.pop()!);
  return res;
}

/** Le familier de la machine : une famille au hasard, commun ou peu commun. */
export const familierDeLaMachine = (h: Hasard): [number, number] => [entier(h, 5), entier(h, 2)];

export const cartesDuPaquetDeDepart = (): CarteDeLaMain[] => cartesDuPaquet(PAQUET_DE_DEPART);
