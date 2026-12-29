/**
 * Ce que la Direction lit du serveur, gardé d'une page à l'autre : revenir sur une page montre aussitôt ce qu'on y avait lu,
 * pendant qu'une nouvelle lecture part. Une lecture qui échoue laisse ce qu'on avait, et dit pourquoi.
 */
import { useEffect, useState } from "preact/hooks";
import { call } from "../../lib/compte/api";
import type { Tenue } from "../../lib/gaulois";
import { cleDuNom, parNomSansDouble } from "../../lib/village/clan";
import { lireVitrine } from "../../lib/village/vitrine";
import { messageOf } from "../compte/common";

interface Garde {
  d: unknown;
  e: string | null;
  /** Le numéro de la dernière lecture partie : une réponse dépassée est écartée. */
  n: number;
  /** Une lecture est en route : plusieurs pièces qui lisent la même chose n'en lancent qu'une. */
  vol: boolean;
  suivi: Set<() => void>;
}
const gardes = new Map<string, Garde>();
const garde = (cle: string): Garde => {
  let g = gardes.get(cle);
  if (!g) gardes.set(cle, (g = { d: undefined, e: null, n: 0, vol: false, suivi: new Set() }));
  return g;
};
/** Un autre compte sur la même page : plus rien de ce que l'ancien a lu. */
export function oublierTout(): void {
  for (const g of gardes.values()) Object.assign(g, { d: undefined, e: null, n: g.n + 1, vol: false });
}

export const ILLISIBLE = "La réponse du serveur est illisible.";

export interface Lu<X> {
  /** `undefined` : pas encore lu. */
  d: X | undefined;
  e: string | null;
  relire: () => Promise<X | undefined>;
}

/** Lit au premier affichage, puis à chaque `relire`. `lire` rend `null` quand la réponse est illisible. `actif` faux : rien. */
export function useLu<X>(cle: string, lire: () => Promise<X | null>, actif = true): Lu<X> {
  const [, redessiner] = useState(0);
  const g = garde(cle);
  const relire = async (): Promise<X | undefined> => {
    const n = ++g.n;
    g.vol = true;
    try {
      const d = await lire();
      if (n !== g.n) return g.d as X | undefined;
      if (d === null) g.e = ILLISIBLE;
      else Object.assign(g, { d, e: null });
    } catch (e) {
      if (n === g.n) g.e = messageOf(e);
    }
    if (n === g.n) g.vol = false;
    for (const f of g.suivi) f();
    return g.d as X | undefined;
  };
  useEffect(() => {
    const f = () => redessiner((x) => x + 1);
    g.suivi.add(f);
    if (actif && !g.vol) void relire();
    return () => void g.suivi.delete(f);
  }, [cle, actif]);
  return { d: g.d as X | undefined, e: g.e, relire };
}

/** Une liste du serveur (`rows`). Une liste absente n'est pas une liste vide. */
export async function lignes<X>(fonction: string, args: Record<string, unknown> = {}): Promise<X[] | null> {
  const { rows } = await call<{ rows?: X[] }>(fonction, args);
  return Array.isArray(rows) ? rows : null;
}

/** Les Gaulois du clan, par nom (la vitrine). Un nom inconnu, ou porté par deux comptes, montre une silhouette. */
export function useTenues(actif = true): (nom: string | null | undefined) => Tenue | null {
  const { d } = useLu("gaulois", async () => parNomSansDouble(lireVitrine(await call<unknown>("get_village")) ?? []), actif);
  return (nom) => (nom ? (d?.get(cleDuNom(nom))?.tenue ?? null) : null);
}
