/**
 * Les panneaux des salons (docs/direction/21-4-les-panneaux-des-salons.md ; maquette « Le Discord rangé », validée par le
 * pilote le 1er janvier 2027). Chaque panneau est un message du robot, avec son image et ses boutons, posé une fois et remis à
 * jour sur place (`poserPanneau`) :
 *
 * - /ranger note où va chacun (`salons_lieux`), et le réveil les pose, un par minute : dessiner une image coûte trop pour les
 *   poser d'un coup. `/panneau` en pose ou en rafraîchit un, dans le salon où on la tape, pour qui peut gérer le serveur : c'est
 *   alors là qu'il habite.
 * - `POST …/code-discord/salons/tic` est leur réveil : la base l'appelle chaque minute, et décide seule si ce passage est à
 *   faire (`salons_tic_prendre`). Elle se fait reconnaître par un jeton ; un autre appel ne fait rien.
 *
 * N'importe d'`index.ts` que des types.
 */
import { composer, direSeul, lireLeClic, lireLesLieux, lirePanneau, listeDe, optionsDe, poserPanneau, record, remplacerLaReponse, SNOWFLAKE, tropTard, type CleDePanneau, type Lieu, type Loose } from "./reponses.ts";
import { pageDesBoosters } from "./boosters.ts";
import { accueilTic } from "./accueil.ts";
import { classementTic, poserClassement } from "./classement.ts";
import { eventTic } from "./event.ts";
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
  /** Le salon où /ranger le met. */
  lieu: Lieu;
  /** `null` : rien à reprendre dans ce salon. */
  poser: (salon: string, deps: Deps, enBas?: boolean) => Promise<boolean | null>;
}
export const POSEURS: Readonly<Partial<Record<CleDePanneau, Poseur>>> = {
  roles: { nom: "Mes rôles", lieu: "roles", poser: (salon, deps) => poserPanneau("roles", salon, pageDesRoles(), deps) },
  tickets: { nom: "Tickets", lieu: "tickets", poser: reprendreLeGuichet },
  boosters: { nom: "Boosters", lieu: "boosters", poser: async (salon, deps, enBas) => poserPanneau("boosters", salon, pageDesBoosters((await deps.commandes())?.boosters), deps, enBas) },
  opl: { nom: "Tournois OPL", lieu: "opl", poser: (salon, deps, enBas) => poserPanneau("opl", salon, pageDOpl(), deps, enBas) },
  classement: { nom: "Classement", lieu: "classement", poser: poserClassement },
  vocaux: { nom: "Créer ton vocal", lieu: "creer", poser: poserVocaux },
  panel: { nom: "Panel Staff", lieu: "panel", poser: poserPanel },
};

/** Un clic sur « Ranger » remet aussi les panneaux effacés à la main : ceux dont Discord dit que le message n'existe plus s'oublient. */
export async function oublierLesEffaces(deps: Deps): Promise<void> {
  await Promise.all(
    (Object.keys(POSEURS) as CleDePanneau[]).map(async (cle) => {
      const pose = await lirePanneau(cle, deps);
      if (pose && (await deps.discord("GET", `/channels/${pose.salon}/messages/${pose.message}`))?.status === 404) await deps.rpc("salons_panneau_oublier", { p_cle: cle, p_message: pose.message });
    }),
  );
}

const POUR_POSTER: readonly (readonly [bigint, string])[] = [
  [P.VIEW_CHANNEL, "Voir le salon"],
  [P.SEND_MESSAGES, "Envoyer des messages"],
  [P.ATTACH_FILES, "Joindre des fichiers"],
  [P.EMBED_LINKS, "Intégrer des liens"],
];

/**
 * Pose un des panneaux qui ne sont pas encore dans leur salon, un par passage. Chacun son tour : celui que Discord refuse
 * n'empêche pas les autres. Un panneau effacé à la main ne revient pas (`salons_panneaux` le garde). Celui d'opl, que le pilote a
 * effacé en séparant annonces et discussion, ne se pose qu'avec /panneau. `true` : il en a posé un.
 */
export async function poserUnPanneau(deps: Deps): Promise<boolean> {
  const lieux = await lireLesLieux(deps);
  if (Object.keys(lieux).length === 0) return false;
  const cles = (Object.keys(POSEURS) as CleDePanneau[]).filter((cle) => cle !== "opl" && lieux[POSEURS[cle]!.lieu] !== undefined);
  const poses = await Promise.all(cles.map((cle) => lirePanneau(cle, deps)));
  const aPoser = cles.filter((cle, i) => poses[i]?.salon !== lieux[POSEURS[cle]!.lieu]);
  const cle = aPoser[Math.floor(deps.nowSeconds() / 60) % Math.max(aPoser.length, 1)];
  return cle !== undefined && (await POSEURS[cle]!.poser(lieux[POSEURS[cle]!.lieu]!, deps)) === true;
}

/**
 * Les salons où d'autres messages arrivent : les annonces sous opl, les demandes sous le panel, et ce que le staff écrit ou relie
 * à boosters. Chaque message pousserait le panneau vers le haut (remarque du pilote, 2 janvier 2027) : il redescend.
 */
const EN_BAS: readonly CleDePanneau[] = ["boosters", "opl", "panel"];
/** Après un message écrit par quelqu'un, dix minutes de calme : un panneau ne coupe pas une conversation. */
const CALME = 600;
const secondesDe = (numero: string): number => Number(BigInt(numero) >> 22n) / 1000 + 1_420_070_400;

/** Redescend un panneau au plus par passage, chacun son tour, là où /ranger l'a mis seulement. Effacé à la main, il ne revient pas. */
export async function redescendreUnPanneau(deps: Deps): Promise<void> {
  const lieux = await lireLesLieux(deps);
  const tour = Math.floor(deps.nowSeconds() / 600);
  for (const i of EN_BAS.keys()) {
    const cle = EN_BAS[(tour + i) % EN_BAS.length]!;
    const pose = await lirePanneau(cle, deps);
    // Après « Tout remettre », aucun lieu n'est noté : le robot laisse ses panneaux où ils sont.
    if (!pose || pose.salon !== lieux[POSEURS[cle]!.lieu]) continue;
    const lus = await deps.discord("GET", `/channels/${pose.salon}/messages?limit=20`);
    const dessous = listeDe(lus?.status === 200 ? lus.body : null).filter((m) => typeof m["id"] === "string" && SNOWFLAKE.test(m["id"]) && BigInt(m["id"]) > BigInt(pose.message));
    if (dessous.length === 0) continue;
    const dUnRobot = (m: Loose): boolean => record(m["author"])?.["bot"] === true || typeof m["webhook_id"] === "string";
    if (dessous.some((m) => !dUnRobot(m) && deps.nowSeconds() - secondesDe(String(m["id"])) < CALME)) continue;
    if ((await deps.discord("GET", `/channels/${pose.salon}/messages/${pose.message}`))?.status !== 200) continue;
    if (await POSEURS[cle]!.poser(pose.salon, deps, true)) return;
  }
}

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
      // Il habite ici maintenant : sans cela, le réveil le remettrait là où /ranger l'avait noté.
      const lieux = fait ? await lireLesLieux(deps) : {};
      if (Object.keys(lieux).length > 0 && lieux[poseur.lieu] !== salon) await deps.rpc("salons_lieux_noter", { p_lieux: { ...lieux, [poseur.lieu]: salon } });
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
  { nom: "en bas", toutes: 10, a: 6, faire: redescendreUnPanneau },
  { nom: "opl", toutes: 5, a: 2, faire: oplTic },
  { nom: "event", toutes: 5, a: 3, faire: eventTic },
  { nom: "grades", toutes: 5, a: 4, faire: gradesTic },
];
export const tachesDeLaMinute = (minute: number, taches: readonly Tache[] = TACHES): Tache[] => taches.filter((t) => minute % t.toutes === t.a);

export async function salonsTic(req: Request, deps: Deps): Promise<Response> {
  const rendre = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
  if (deps.botId === "" || deps.guildId === "") return rendre({ ok: false, error: "robot" }, 503);
  const pris = await deps.rpc("salons_tic_prendre", { p_reveil: deps.projectUrl ? `${deps.projectUrl.replace(/\/+$/, "")}${REVEIL_PATH}` : null, p_jeton: req.headers.get("x-reveil") ?? "" });
  if (pris?.["ok"] !== true) return rendre({ ok: false, error: "serveur" }, 503);
  if (pris["prendre"] !== true) return rendre({ ok: true, fait: false });
  const minute = Math.floor(deps.nowSeconds() / 60);
  const pose = await poserUnPanneau(deps).catch((e: unknown) => {
    deps.log(`réveil, panneaux : ${e instanceof Error ? e.message : String(e)}`);
    return false;
  });
  // Une tâche qui échoue n'arrête pas les autres. L'une après l'autre : le temps de calcul d'un passage est compté, et celui
  // qui vient de dessiner un panneau ne garde que les vocaux.
  for (const t of tachesDeLaMinute(minute).filter((x) => !pose || x.nom === "vocaux")) {
    try {
      await t.faire(deps);
    } catch (e) {
      deps.log(`réveil, ${t.nom} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return rendre({ ok: true, fait: true });
}
