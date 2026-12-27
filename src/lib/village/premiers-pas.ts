/**
 * « Les premiers pas du Gaulois » (27 décembre 2026, maquette validée par le pilote) : la petite route d'un joueur, en haut du
 * pass, ouverte à tous le jour même. Cinq étapes, un booster chacune, puis elle disparaît. Le serveur décide de tout (migrations
 * `20261227000200_premiers_pas.sql` et `20261227000300_premiers_pas_pour_tous.sql`) : où il en est, et l'objet tiré. Ici, la
 * lecture et les mots.
 */
import type { RareteDePalier, RefObjet } from "./contrat";
import { objetPayant } from "./ecran-boutique";
import { lirePalierPris } from "./sentier";
import type { PalierReponse } from "./contrat";

export type CodeDePas = "partie" | "victoire" | "ensemble" | "parties_5" | "parties_20";

/** Les étapes : les mêmes que `internal.premiers_pas_etapes()`, un test compare. `parties` : le nombre à atteindre, s'il se compte. */
export const ETAPES: readonly { etape: number; code: CodeDePas; rarete: RareteDePalier; nom: string; parties: number | null }[] = [
  { etape: 1, code: "partie", rarete: "commun", nom: "Première partie", parties: null },
  { etape: 2, code: "victoire", rarete: "peu-commun", nom: "Première victoire", parties: null },
  { etape: 3, code: "ensemble", rarete: "peu-commun", nom: "Première partie à plusieurs", parties: null },
  { etape: 4, code: "parties_5", rarete: "epique", nom: "5 parties", parties: 5 },
  { etape: 5, code: "parties_20", rarete: "mystique", nom: "20 parties", parties: 20 },
];

/** `get_premiers_pas()` : la route du compte connecté. `ouverte` sans `pris` : ouverte depuis un compte d'avant. */
export interface EtapeDuNouveau {
  etape: number;
  atteinte: boolean;
  ouverte: boolean;
  pris: RefObjet | null;
}
export interface PremiersPas {
  parties: number;
  etapes: EtapeDuNouveau[];
}

const objet = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** La route lue ; `null` s'il n'y en a pas, ou si la réponse n'a pas la forme attendue : le pass s'affiche alors comme avant. */
export function lirePremiersPas(reponse: unknown): PremiersPas | null {
  const route = objet(objet(reponse)?.["route"]);
  const parties = route?.["parties"];
  const lignes = route?.["etapes"];
  if (typeof parties !== "number" || !Number.isInteger(parties) || parties < 0 || !Array.isArray(lignes) || lignes.length !== ETAPES.length) return null;
  const etapes: EtapeDuNouveau[] = [];
  for (const [i, brute] of lignes.entries()) {
    const l = objet(brute);
    if (!l || l["etape"] !== ETAPES[i]!.etape || l["code"] !== ETAPES[i]!.code || l["rarete"] !== ETAPES[i]!.rarete) return null;
    const p = objet(l["pris"]);
    const ref = p ? objetPayant(p["emplacement"], p["objet"]) : null;
    etapes.push({ etape: ETAPES[i]!.etape, atteinte: l["atteinte"] === true, ouverte: l["ouverte"] === true, pris: ref ? { emplacement: ref.emplacement, objet: ref.objet } : null });
  }
  return { parties, etapes };
}

/** `ouvrir_premier_pas()` lue : la même réponse qu'un palier du pass, sous un autre numéro. */
export function lireEtapeOuverte(reponse: unknown): PalierReponse | null {
  const r = objet(reponse);
  return r ? lirePalierPris({ ...r, palier: r["etape"] }) : null;
}

/** La route une fois cette étape ouverte ; `null` quand les cinq le sont : elle disparaît. */
export function apresLEtape(route: PremiersPas, recu: PalierReponse): PremiersPas | null {
  const etapes = route.etapes.map((e) => (e.etape === recu.palier ? { ...e, atteinte: true, ouverte: true, pris: { emplacement: recu.objet.emplacement, objet: recu.objet.objet } } : e));
  return etapes.every((e) => e.ouverte) ? null : { ...route, etapes };
}

/** Combien d'étapes sont atteintes. */
export const etapesAtteintes = (route: PremiersPas): number => route.etapes.filter((e) => e.atteinte).length;

/** Où se tient le Gaulois : la dernière étape atteinte sans en sauter une ; 0 au départ. */
export function placeDuNouveau(route: PremiersPas): number {
  const manque = route.etapes.findIndex((e) => !e.atteinte);
  return manque < 0 ? route.etapes.length : manque;
}

/** Ce qu'il reste à faire, sous un booster fermé : « 3 / 5 », ou « À faire ». */
export function seuilDeLEtape(etape: number, parties: number): string {
  const cible = ETAPES.find((e) => e.etape === etape)?.parties ?? null;
  return cible === null ? "À faire" : `${Math.min(parties, cible)} / ${cible}`;
}

/** Les boosters prêts à ouvrir : ils comptent avec ceux du pass, sur sa tuile du hall. */
export const boostersAOuvrir = (route: PremiersPas | null): number => route?.etapes.filter((e) => e.atteinte && !e.ouverte).length ?? 0;
