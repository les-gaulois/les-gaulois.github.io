/** Les lectures que plusieurs pages partagent : chacune ne part qu'une fois, et se garde d'une page à l'autre. */
import { useEffect, useRef } from "preact/hooks";
import { openRequests, MEMBERS_LIMIT } from "../../lib/compte/admin-members";
import { call } from "../../lib/compte/api";
import { lireSalons, salonsEnPanne, type SalonsDeDiscord } from "../../lib/compte/direction-salons";
import type { RosterRead } from "../../lib/compte/requests";
import type { MemberRow, RequestRow } from "../../lib/compte/types";
import { useAutoReload, usePendingCount } from "../compte/common";
import type { Overview } from "../compte/direction-overview";
import { lignes, useLu, type Lu } from "./donnees";

export const useVue = (): Lu<Overview> => useLu("vue", () => call<Overview>("get_direction_overview"));

/** Qui vient, événement par événement. */
export const useVenues = (): Lu<Map<number, string[]>> =>
  useLu("venues", async () => {
    const l = await lignes<{ event_id: number; names: string[] }>("list_event_attendance");
    return l && new Map(l.map((r) => [r.event_id, r.names]));
  });

export const useMembres = (): Lu<MemberRow[]> => useLu("membres", () => lignes<MemberRow>("list_members", { p_search: null, p_limit: MEMBERS_LIMIT }));

export interface LesDemandes {
  rows: RequestRow[];
  roster: RosterRead | null | undefined;
}
export const useDemandes = (): Lu<LesDemandes> =>
  useLu("demandes", async () => {
    const r = await call<{ rows?: RequestRow[]; roster?: RosterRead | null }>("list_membership_requests");
    return Array.isArray(r.rows) ? { rows: r.rows, roster: r.roster } : null;
  });
export const ouvertes = (d: LesDemandes | undefined) => openRequests(d?.rows ?? null);

/**
 * Les salons que le robot voit, et ceux où il écrit. `bientot` : le serveur vient de lui demander un relevé, on relit dans un
 * instant, dix fois au plus.
 */
export function useSalons(actif = true): Lu<SalonsDeDiscord> {
  const lu = useLu("salons", async () => lireSalons(await call<unknown>("get_direction_salons")), actif);
  const fois = useRef(0);
  const attend = lu.d?.bientot || Object.values(lu.d?.branchements ?? {}).some((b) => b?.attend);
  useEffect(() => {
    if (!attend) {
      fois.current = 0;
      return;
    }
    if (!actif || fois.current >= 10) return;
    const t = setTimeout(() => {
      fois.current += 1;
      void lu.relire();
    }, 2500);
    return () => clearTimeout(t);
  }, [lu.d, attend, actif]);
  return lu;
}

/** Ce que le menu signale : les demandes en attente, et les salons du robot en panne (pour les admins). */
export function useAlertes(rang: number): { demandes: number | null; salons: number } {
  const demandes = usePendingCount(rang >= 2);
  const salons = useSalons(rang >= 3);
  return { demandes, salons: salons.d ? salonsEnPanne(salons.d).length : 0 };
}

/** Relit une page restée ouverte : au retour dessus, et chaque minute. */
export const useVivant = (relire: () => Promise<unknown>): void => useAutoReload(relire, true);
