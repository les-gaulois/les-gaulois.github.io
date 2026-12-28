/**
 * Qui est en vocal sur le Discord du clan : ce que rend `get_vocaux` (migration `20261228000100_vocaux_du_clan`), lu et vérifié.
 * Le relevé vient du robot, toutes les deux minutes au plus quand quelqu'un regarde : l'écran dit son âge (`ilYA`).
 */
import { z } from "zod";
import { lireTenue, type Tenue } from "./gaulois";

const membre = z.object({ nom: z.string(), direct: z.boolean(), tenue: z.unknown(), familier: z.string().nullable().catch(null) });
const salon = z.object({ id: z.string().regex(/^[0-9]{17,20}$/), nom: z.string(), places: z.number().int().min(0), afk: z.boolean(), membres: z.array(membre) });
const reponse = z.object({ ok: z.literal(true), il_y_a: z.number().min(0).nullable(), en_ligne: z.number().int().min(0).nullable(), salons: z.array(salon).nullable(), bientot: z.boolean() });

export interface GauloisEnVocal {
  nom: string;
  /** Il partage son écran. */
  direct: boolean;
  /** `null` : pas de Gaulois, une ombre à l'écran. */
  tenue: Tenue | null;
  familier: string | null;
}
export interface SalonDuClan {
  id: string;
  nom: string;
  /** 0 : sans limite de places. */
  places: number;
  /** Le salon des absents : il se montre, mais ne compte pas dans « en vocal ». */
  afk: boolean;
  membres: GauloisEnVocal[];
}
export interface Vocaux {
  /** L'âge du relevé, en secondes. */
  ilYA: number;
  enLigne: number | null;
  salons: SalonDuClan[];
}

/** `vocaux` null : pas de relevé récent (ce n'est pas « personne »). `bientot` : relire dans quelques secondes. */
export function lireVocaux(valeur: unknown): { vocaux: Vocaux | null; bientot: boolean } | null {
  const lu = reponse.safeParse(valeur);
  if (!lu.success) return null;
  const { il_y_a, en_ligne, salons, bientot } = lu.data;
  if (salons === null || il_y_a === null) return { vocaux: null, bientot };
  return {
    bientot,
    vocaux: {
      ilYA: il_y_a,
      enLigne: en_ligne,
      salons: salons.map((s) => ({ ...s, membres: s.membres.map((m) => ({ nom: m.nom, direct: m.direct, tenue: m.tenue == null ? null : lireTenue(m.tenue), familier: m.familier })) })),
    },
  };
}

/** Combien de Gaulois sont en vocal, sans le salon des absents. */
export const nombreEnVocal = (v: Pick<Vocaux, "salons">): number => v.salons.reduce((n, s) => n + (s.afk ? 0 : s.membres.length), 0);
