/**
 * Un nouveau grade se fête dans gal-rapport (docs/direction/21-6-les-grades-sur-discord.md). Maquette « Le Discord rangé »
 * validée par le pilote le 1er janvier 2027.
 *
 * Un autre robot donne les rôles de grade quand le joueur tape /register. Le nôtre le lit dans le journal d'audit du serveur,
 * et n'annonce qu'une montée, une seule fois. Le SQL tient les comptes (`grades_prendre`, `grades_noter`, `grades_regler`) :
 * une annonce qui échoue reste à faire, et se refait au passage suivant.
 */
import { grade } from "./atelier/images.ts";
import type { Deps } from "./index.ts";
import { composer, gauloisDUn, lireLesLieux, listeDe, nomDuMembre, poster, record, SNOWFLAKE, type Loose } from "./reponses.ts";

/** Du plus bas au plus haut, tels que l'image les écrit. Le rang d'un grade est sa place dans cette liste, à partir de 1. */
export const GRADES = ["Soldat", "Caporal", "Sergent", "Adjudant", "Major", "Lieutenant", "Capitaine", "Commandant", "Colonel", "Général", "Légende"] as const;
/** L'action « un membre a reçu ou perdu un rôle » du journal d'audit. */
const ROLES_D_UN_MEMBRE = 25;

/** Sans accents, majuscules ni apostrophe courbe : l'équipe peut retoucher un rôle sans que le robot s'y perde. */
const simple = (t: string): string => t.normalize("NFD").replace(/\p{Mn}/gu, "").replace(/’/g, "'").toLowerCase().trim();
const RANGS: ReadonlyMap<string, number> = new Map(GRADES.flatMap((g, i) => [[simple(g), i + 1] as const, [`${simple(g)} d'openfront`, i + 1] as const]));

/** Le rang d'un rôle, reconnu à son nom une fois les emojis, tirets et espaces du début retirés ; 0 : ce n'est pas un grade. */
export const rangDuRole = (nom: unknown): number => (typeof nom === "string" ? (RANGS.get(simple(nom.replace(/^[^\p{L}\p{N}]+/u, ""))) ?? 0) : 0);

export interface GradeVu {
  joueur: string;
  rang: number;
  entree: string;
  gagne: boolean;
}

/** Les grades gagnés et perdus dans une entrée du journal. Une entrée mal formée, ou sans grade, ne donne rien. */
export function gradesDeLEntree(e: Loose): GradeVu[] {
  const [entree, joueur] = [e["id"], e["target_id"]];
  if (typeof entree !== "string" || !SNOWFLAKE.test(entree) || typeof joueur !== "string" || !SNOWFLAKE.test(joueur)) return [];
  return listeDe(e["changes"]).flatMap((c) =>
    c["key"] === "$add" || c["key"] === "$remove"
      ? listeDe(c["new_value"]).flatMap((role) => {
          const rang = rangDuRole(role["name"]);
          return rang > 0 ? [{ joueur, rang, entree, gagne: c["key"] === "$add" }] : [];
        })
      : [],
  );
}

/** Une annonce. `true` : elle est partie ; `false` : rien à fêter ; `null` : à refaire au passage suivant. */
async function annoncer(joueur: string, rang: number, essais: number, rapport: string, rangs: ReadonlyMap<string, number>, deps: Deps): Promise<boolean | null> {
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/members/${joueur}`);
  const membre = record(r?.body);
  if (r?.status === 404) return false;
  if (r?.status !== 200 || !membre || !Array.isArray(membre["roles"])) return null;
  // Le grade le plus haut qu'il porte en ce moment : plus haut, ce n'était pas une montée ; plus bas, il l'a déjà perdu.
  if (Math.max(0, ...membre["roles"].map((id) => rangs.get(String(id)) ?? 0)) !== rang) return false;
  const nom = GRADES[rang - 1]!;
  const texte = `<@${joueur}> passe **${nom}** ! Bravo !`;
  if (essais > 1) {
    // Le message d'avant est peut-être parti sans que Discord ait eu le temps de le dire.
    const derniers = await deps.discord("GET", `/channels/${rapport}/messages?limit=50`);
    if (!derniers || derniers.status >= 500) return null;
    if (listeDe(derniers.body).some((m) => record(m["author"])?.["id"] === deps.botId && JSON.stringify(m["components"] ?? "").includes(texte))) return true;
  }
  const pseudo = nomDuMembre(membre);
  const message = await composer({ blocs: [{ image: grade({ grade: nom, qui: { nom: pseudo, gaulois: await gauloisDUn(joueur, deps) } }), alt: `${pseudo} passe ${nom}, sous des confettis.` }, { texte }], joueurs: [joueur] }, deps);
  return message.files.length > 0 && (await poster(rapport, message, deps)) !== null ? true : null;
}

/** Lit le journal depuis la dernière fois et annonce deux montées au plus. Le SQL réserve le passage, toutes les cinq minutes. */
export async function gradesTic(deps: Deps): Promise<void> {
  const pris = await deps.rpc("grades_prendre", {});
  const depuis = pris?.["depuis"];
  if (pris?.["prendre"] !== true || typeof depuis !== "string") return;
  // Avec `after`, Discord rend les plus anciennes d'abord : s'il y en a plus de cent, la suite vient au passage suivant.
  const journal = await deps.discord("GET", `/guilds/${deps.guildId}/audit-logs?action_type=${ROLES_D_UN_MEMBRE}&limit=100&after=${depuis}`);
  if (journal?.status !== 200) return deps.log(journal?.status === 403 ? "grades : il manque au robot le droit « Voir les logs du serveur »" : "grades : le journal de Discord ne se lit pas");
  const entrees = listeDe(record(journal.body)?.["audit_log_entries"]);
  const derniere = entrees.reduce((max, e) => (typeof e["id"] === "string" && SNOWFLAKE.test(e["id"]) && BigInt(e["id"]) > BigInt(max) ? e["id"] : max), depuis);
  const note = await deps.rpc("grades_noter", { p_derniere: derniere, p_vus: entrees.flatMap(gradesDeLEntree) });
  const annonces = listeDe(note?.["annonces"]);
  if (annonces.length === 0) return;
  const rapport = (await lireLesLieux(deps)).rapport;
  const roles = await deps.discord("GET", `/guilds/${deps.guildId}/roles`);
  if (!rapport || roles?.status !== 200) return;
  const rangs = new Map(listeDe(roles.body).map((role) => [String(role["id"]), rangDuRole(role["name"])]));
  for (const a of annonces) {
    const [joueur, rang] = [String(a["joueur"]), Number(a["rang"])];
    const fait = await annoncer(joueur, rang, Number(a["essais"]), rapport, rangs, deps);
    if (fait !== null) await deps.rpc("grades_regler", { p_joueur: joueur, p_rang: rang, p_etat: fait ? "annonce" : "connu" });
  }
}
