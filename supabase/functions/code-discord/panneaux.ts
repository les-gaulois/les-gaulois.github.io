/**
 * Les panneaux des salons (docs/direction/21-4-les-panneaux-des-salons.md ; maquette « Le Discord rangé », validée par le
 * pilote le 1er janvier 2027). Chaque panneau est un message du robot, avec son image et ses boutons, posé une fois et remis à
 * jour sur place (`poserPanneau`) :
 *
 * - /ranger les pose tous, chacun dans son salon ; `/panneau` en pose ou en rafraîchit un, dans le salon où on la tape, pour
 *   qui peut gérer le serveur.
 * - `POST …/code-discord/salons/tic` est leur réveil : la base l'appelle chaque minute, et décide seule si ce passage est à
 *   faire (`salons_tic_prendre`). Sans secret : un appel de trop ne fait rien.
 *
 * N'importe d'`index.ts` que des types.
 */
import { composer, direSeul, lireLeClic, optionsDe, poserPanneau, remplacerLaReponse, tropTard, type CleDePanneau, type Loose } from "./reponses.ts";
import { pageDesBoosters } from "./boosters.ts";
import { accueilTic } from "./accueil.ts";
import { classementTic, poserClassement } from "./classement.ts";
import { gradesTic } from "./grades.ts";
import { oplTic, pageDOpl } from "./opl.ts";
import { panelTic, poserPanel } from "./panel.ts";
import { controlerLesRoles, pageDesRoles } from "./roles.ts";
import { PERMISSIONS as P, reprendreLeGuichet } from "./tickets.ts";
import { poserVocaux, vocalTic } from "./vocal.ts";
import type { Deps } from "./index.ts";

export const PANNEAU_COMMAND_NAME = "panneau";
export const PANNEAU_OPTION = "lequel";
export const SALONS_TIC = "/salons/tic";
const REVEIL_PATH = `/functions/v1/code-discord${SALONS_TIC}`;

interface Poseur {
  /** Son nom dans la liste de /panneau. */
  nom: string;
  /** `null` : rien à reprendre dans ce salon. */
  poser: (salon: string, deps: Deps) => Promise<boolean | null>;
}
export const POSEURS: Readonly<Partial<Record<CleDePanneau, Poseur>>> = {
  roles: { nom: "Mes rôles", poser: (salon, deps) => poserPanneau("roles", salon, pageDesRoles(), deps) },
  tickets: { nom: "Tickets", poser: reprendreLeGuichet },
  boosters: { nom: "Boosters", poser: (salon, deps) => poserPanneau("boosters", salon, pageDesBoosters(), deps) },
  opl: { nom: "Tournois OPL", poser: (salon, deps) => poserPanneau("opl", salon, pageDOpl(), deps) },
  classement: { nom: "Classement", poser: poserClassement },
  vocaux: { nom: "Créer ton vocal", poser: poserVocaux },
  panel: { nom: "Panel Staff", poser: poserPanel },
};

const POUR_POSTER: readonly (readonly [bigint, string])[] = [
  [P.VIEW_CHANNEL, "Voir le salon"],
  [P.SEND_MESSAGES, "Envoyer des messages"],
  [P.ATTACH_FILES, "Joindre des fichiers"],
  [P.EMBED_LINKS, "Intégrer des liens"],
];

/** /panneau : pose ou rafraîchit un panneau dans le salon où elle est tapée. */
export function panneauCommand(interaction: Loose, sentAt: number, deps: Deps): Response {
  const clic = lireLeClic(interaction);
  if (!clic || deps.guildId === "" || clic.guilde !== deps.guildId || !clic.salon) return direSeul("Cette commande ne sert que dans un salon du serveur du clan.");
  if ((clic.droits & (P.MANAGE_GUILD | P.ADMINISTRATOR)) === 0n) return direSeul("Seul qui peut gérer le serveur pose un panneau.");
  if (deps.botId === "" || deps.botId !== clic.application) return direSeul("Le robot n'a pas son jeton, ou c'est celui d'un autre : rien n'est posé.");
  const cle = optionsDe(interaction).find((o) => o["name"] === PANNEAU_OPTION)?.["value"];
  const poseur = typeof cle === "string" && Object.hasOwn(POSEURS, cle) ? POSEURS[cle as CleDePanneau] : undefined;
  if (!poseur) return direSeul("Choisis un panneau dans la liste.");
  const droits = typeof interaction["app_permissions"] === "string" && /^[0-9]{1,30}$/.test(interaction["app_permissions"]) ? BigInt(interaction["app_permissions"]) : 0n;
  const manque = (droits & P.ADMINISTRATOR) !== 0n ? [] : POUR_POSTER.filter(([droit]) => (droits & droit) === 0n).map(([, nom]) => nom);
  if (manque.length > 0) return direSeul(`Dans ce salon, il manque au robot : ${manque.join(", ")}.`);
  if (tropTard(sentAt, deps)) return direSeul("La commande est arrivée trop tard : rien n'est posé. Retape-la.");
  const salon = clic.salon;
  deps.background(
    (async () => {
      const fait = await poseur.poser(salon, deps).catch((e: unknown) => {
        deps.log(`panneau ${String(cle)} : ${e instanceof Error ? e.message : String(e)}`);
        return false;
      });
      const dit = fait === null ? "Aucun panneau de tickets dans ce salon : pose-le d'abord avec /tickets." : fait ? "Le panneau est posé." : "Le panneau n'a pas pu être posé. Réessaie dans un moment.";
      const suite = fait && cle === "roles" ? await controlerLesRoles(deps) : [];
      await remplacerLaReponse(`/webhooks/${clic.application}/${encodeURIComponent(clic.jeton)}`, "/panneau", await composer({ blocs: [{ texte: [dit, ...suite].join("\n") }] }, deps), deps);
    })(),
  );
  return new Response(JSON.stringify({ type: 5, data: { flags: 64 } }), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });
}

/* ---------- Le réveil ---------- */

interface Tache {
  nom: string;
  /** Toutes les combien de minutes, et à laquelle : deux tâches qui dessinent ne tombent jamais ensemble. */
  toutes: number;
  a: number;
  faire: (deps: Deps) => Promise<unknown>;
}
export const TACHES: readonly Tache[] = [
  { nom: "vocaux", toutes: 1, a: 0, faire: vocalTic },
  { nom: "accueil", toutes: 1, a: 0, faire: accueilTic },
  { nom: "classement", toutes: 5, a: 0, faire: classementTic },
  { nom: "panel", toutes: 2, a: 1, faire: panelTic },
  { nom: "opl", toutes: 5, a: 2, faire: oplTic },
  { nom: "grades", toutes: 5, a: 4, faire: gradesTic },
];
export const tachesDeLaMinute = (minute: number, taches: readonly Tache[] = TACHES): Tache[] => taches.filter((t) => minute % t.toutes === t.a);

export async function salonsTic(deps: Deps): Promise<Response> {
  const rendre = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
  if (deps.botId === "" || deps.guildId === "") return rendre({ ok: false, error: "robot" }, 503);
  const pris = await deps.rpc("salons_tic_prendre", { p_reveil: deps.projectUrl ? `${deps.projectUrl.replace(/\/+$/, "")}${REVEIL_PATH}` : null });
  if (pris?.["ok"] !== true) return rendre({ ok: false, error: "serveur" }, 503);
  if (pris["prendre"] !== true) return rendre({ ok: true, fait: false });
  const minute = Math.floor(deps.nowSeconds() / 60);
  // Une tâche qui échoue n'arrête pas les autres. L'une après l'autre : le temps de calcul d'un passage est compté.
  for (const t of tachesDeLaMinute(minute)) {
    try {
      await t.faire(deps);
    } catch (e) {
      deps.log(`réveil, ${t.nom} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return rendre({ ok: true, fait: true });
}
