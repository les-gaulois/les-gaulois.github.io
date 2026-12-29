/**
 * Les records récents : ceux que le clan vient d'établir. Rien n'est jugé, on compare des dates.
 */
import type { ClanRecords } from "./results";
import { addDays, parisParts } from "./time";

export type RecordKey = keyof ClanRecords;
export const RECORD_KEYS: readonly RecordKey[] = ["streak", "bestDay", "biggestGroup", "mostTeams"];

/** Le jour de Paris où un record a été établi. */
export function recordDate(records: ClanRecords, key: RecordKey): string {
  switch (key) {
    case "streak":
      return parisParts(records.streak.endedAt).date;
    case "bestDay":
      return records.bestDay.date;
    case "biggestGroup":
      return parisParts(records.biggestGroup.at).date;
    case "mostTeams":
      return parisParts(records.mostTeams.at).date;
  }
}

/** Les records établis dans les `days` derniers jours couverts par la collecte, ce jour compris. */
export function recentRecordKeys(records: ClanRecords | null, coveredUntil: string | null, days = 7): Set<RecordKey> {
  const keys = new Set<RecordKey>();
  if (!records || !coveredUntil) return keys;
  const since = addDays(parisParts(coveredUntil).date, -(days - 1));
  for (const key of RECORD_KEYS) if (recordDate(records, key) >= since) keys.add(key);
  return keys;
}
