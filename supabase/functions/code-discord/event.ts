/**
 * « Vocal EVENT » ne se montre que les soirs d'événement (maquette « Le Discord rangé », validée par le pilote le 1er janvier
 * 2027) : une heure avant un événement de Discord prévu dans ce vocal, et jusqu'à sa fin. Le reste du temps, seule l'équipe le
 * voit. Le robot ne touche qu'au droit « Voir le salon » de tout le monde ; rien n'est noté : le salon dit lui-même où il en est.
 * N'importe d'`index.ts` que des types.
 */
import type { Deps } from "./index.ts";
import { lireLesLieux, listeDe, record } from "./reponses.ts";
import { parseOverwrites, PERMISSIONS as P } from "./tickets.ts";

const AVANT = 3600;
/** Prévu mais jamais lancé : l'équipe l'a oublié. */
const OUBLI = 3 * 3600;
const PREVU = 1;
const EN_COURS = 2;

/** Un événement de ce salon a-t-il lieu maintenant, ou dans l'heure ? */
export function soirDEvent(evenements: unknown, salon: string, maintenant: number): boolean {
  return listeDe(evenements).some((e) => {
    if (e["channel_id"] !== salon) return false;
    const debut = Date.parse(String(e["scheduled_start_time"])) / 1000;
    return e["status"] === EN_COURS || (e["status"] === PREVU && debut - AVANT <= maintenant && maintenant < debut + OUBLI);
  });
}

export async function eventTic(deps: Deps): Promise<void> {
  const { event } = await lireLesLieux(deps);
  if (!event) return;
  const [evenements, salon] = await Promise.all([deps.discord("GET", `/guilds/${deps.guildId}/scheduled-events`), deps.discord("GET", `/channels/${event}`)]);
  // Discord n'a pas répondu : rien ne s'ouvre ni ne se ferme au hasard.
  if (evenements?.status !== 200 || !Array.isArray(evenements.body) || salon?.status !== 200) return;
  const tous = parseOverwrites(record(salon.body)?.["permission_overwrites"]).find((o) => o.type === 0 && o.id === deps.guildId) ?? { allow: 0n, deny: 0n };
  const ouvert = (tous.deny & P.VIEW_CHANNEL) === 0n;
  const ouvrir = soirDEvent(evenements.body, event, deps.nowSeconds());
  if (ouvrir === ouvert) return;
  const body = { type: 0, allow: String(tous.allow & ~P.VIEW_CHANNEL), deny: String(ouvrir ? tous.deny & ~P.VIEW_CHANNEL : tous.deny | P.VIEW_CHANNEL) };
  await deps.discord("PUT", `/channels/${event}/permissions/${deps.guildId}`, { body, reason: ouvrir ? "Soir d'événement" : "L'événement est fini" });
}
