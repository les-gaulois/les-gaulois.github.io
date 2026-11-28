import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { basePath, call } from "../../../lib/compte/api";
import { parseQgTools, type QgTools } from "../../../lib/compte/outils";
import { parseQg, type QgData } from "../../../lib/compte/qg";
import type { ClanWeekFile } from "../../../lib/semaine-du-clan";
import { messageOf } from "../../compte/common";

/** Les adresses des trois parties du clan, venues du QG (28 novembre 2026). */
export const ANCRE_ENSEMBLE = "ensemble";
export const ANCRE_PARI = "pari";
export const ANCRE_CONSEIL = "conseil";

/** Ce qu'une action relit après coup : la lecture du QG (`get_qg`), ses outils (`get_qg_tools`), ou les deux. */
export type Relecture = "qg" | "outils" | "tout";

/**
 * Ce que les parties du clan lisent au serveur : les mêmes fonctions que le QG (`get_qg`, `get_qg_tools`), qui ne
 * répondent qu'à un membre validé, et le fichier public de la semaine du clan. `undefined` : pas encore lu ; `null` : le
 * serveur refuse ou la réponse est illisible (rien n'est deviné).
 */
export interface LeClan {
  qg: QgData | null | undefined;
  outils: QgTools | null | undefined;
  semaine: ClanWeekFile | null | undefined;
  /** L'action en cours (sa clé), pour griser son bouton. */
  occupe: string | null;
  /** Ce que la dernière action a fait, dit aux lecteurs d'écran et sous le bouton. */
  dit: { cle: string; texte: string; probleme: boolean } | null;
  relire: (quoi?: Relecture) => Promise<void>;
  /**
   * Une action : `local` change l'écran tout de suite (le vote compté, l'heure notée), puis le serveur décide et l'écran se
   * relit. Un refus relit aussi : ce qui avait changé revient comme le serveur le garde.
   */
  agir: (cle: string, action: () => Promise<unknown>, fait: string, quoi?: Relecture, local?: Aussitot) => Promise<boolean>;
}

/** Ce qu'une action change à l'écran avant la réponse du serveur. */
export interface Aussitot {
  qg?: (qg: QgData) => QgData;
  outils?: (outils: QgTools) => QgTools;
}

/**
 * Lit le clan une fois le Gaulois créé (les tuiles du hall en ont besoin pour leurs étiquettes), puis à chaque ouverture
 * d'une partie du clan (`ouverte` change). Une action relit ce qu'elle change.
 */
export function useLeClan(actif: boolean, ouverte: string | null): LeClan {
  const [qg, setQg] = useState<QgData | null | undefined>(undefined);
  const [outils, setOutils] = useState<QgTools | null | undefined>(undefined);
  const [semaine, setSemaine] = useState<ClanWeekFile | null | undefined>(undefined);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [dit, setDit] = useState<LeClan["dit"]>(null);
  const vivant = useRef(true);
  useEffect(
    () => () => {
      vivant.current = false;
    },
    [],
  );

  const relire = useCallback(async (quoi: Relecture = "tout"): Promise<void> => {
    const lectures: Promise<void>[] = [];
    if (quoi !== "outils")
      lectures.push(
        call<unknown>("get_qg").then(
          (brut) => void (vivant.current && setQg(parseQg(brut))),
          () => void (vivant.current && setQg(null)),
        ),
      );
    if (quoi !== "qg")
      lectures.push(
        call<unknown>("get_qg_tools").then(
          (brut) => void (vivant.current && setOutils(parseQgTools(brut))),
          () => void (vivant.current && setOutils(null)),
        ),
      );
    await Promise.all(lectures);
  }, []);

  useEffect(() => {
    if (actif) void relire();
  }, [actif, ouverte, relire]);

  // Le fichier public de la semaine : les victoires du clan, le classement relevé. Lu une fois, à l'ouverture du pari.
  const surLePari = ouverte === ANCRE_PARI;
  useEffect(() => {
    if (!actif || !surLePari || semaine !== undefined) return;
    void fetch(`${basePath()}/semaine-du-clan.json`)
      .then((res) => (res.ok ? (res.json() as Promise<ClanWeekFile>) : null))
      .then(
        (fichier) => setSemaine(fichier && Array.isArray(fichier.weeks) ? fichier : null),
        () => setSemaine(null),
      );
  }, [actif, surLePari, semaine]);

  const agir = useCallback(
    async (cle: string, action: () => Promise<unknown>, fait: string, quoi: Relecture = "qg", local?: Aussitot): Promise<boolean> => {
      setOccupe(cle);
      setDit(null);
      if (local?.qg) setQg((q) => (q ? local.qg!(q) : q));
      if (local?.outils) setOutils((o) => (o ? local.outils!(o) : o));
      try {
        await action();
        await relire(quoi);
        setDit({ cle, texte: fait, probleme: false });
        return true;
      } catch (e) {
        setDit({ cle, texte: messageOf(e), probleme: true });
        if (local) await relire(quoi);
        return false;
      } finally {
        setOccupe(null);
      }
    },
    [relire],
  );

  return { qg, outils, semaine, occupe, dit, relire, agir };
}
