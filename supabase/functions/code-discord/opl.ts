/**
 * Le panneau des tournois OPL (docs/direction/21-9-le-panneau-opl.md ; maquette « Le Discord rangé », validée le 1er janvier
 * 2027), posé avec /panneau dans annonce-opl, que l'équipe garde caché : « Dernière annonce » y mène, « Me prévenir » envoie un message
 * privé à chaque annonce. Une annonce : un message d'un webhook, ou qui mentionne un rôle ou tout le monde. Le robot ne lit
 * jamais ce qu'elle dit (« Message Content Intent » reste coupé) : seulement qui l'a postée, et quand.
 */
import { etat, panneau } from "./atelier/images.ts";
import { FIGURANTS, gaulois } from "./atelier/gens.ts";
import { bouton, composer, direSeul, ecrireEnPrive, gauloisDUn, lien, lienDuSalon, lireLesLieux, listeDe, repondre, SNOWFLAKE, tropTard, type Bloc, type Clic, type Loose, type Page } from "./reponses.ts";
import type { NomDePaysage } from "./atelier/paysage.ts";
import type { Dessin } from "./atelier/toile.ts";
import type { Deps } from "./index.ts";

export const OPL_PREFIX = "opl:";
const BOUTONS = { annonce: `${OPL_PREFIX}annonce`, prevenir: `${OPL_PREFIX}prevenir`, remettre: `${OPL_PREFIX}remettre`, enlever: `${OPL_PREFIX}enlever` } as const;

export const pageDOpl = (): Page => ({
  blocs: [
    { image: panneau({ titre: "Tournois OPL", paysage: "p4n", gaulois: gaulois(FIGURANTS.chef), teinte: "bleu" }), alt: "Tournois OPL. Des sommets enneigés sous une aurore boréale, et un Gaulois couronné." },
    { boutons: [bouton("bleu", "Dernière annonce", BOUTONS.annonce), bouton("gris", "Me prévenir", BOUTONS.prevenir)], egaux: true },
  ],
});

const image = (titre: string, mot: string, paysage: NomDePaysage, teinte: "jaune" | "vert" | "gris", mien: Dessin | null): Bloc => ({
  image: etat({ titre, etat: mot, paysage, gaulois: mien, teinte, ruban: "bleu", fete: teinte === "vert" }),
  alt: `${titre} : ${mot.toLowerCase()}`,
});

/** La dernière annonce parmi les messages d'un salon, du plus récent au plus ancien : jamais un message de notre robot. */
export function derniereAnnonce(messages: unknown, robot: string): string | null {
  const annonce = listeDe(messages).find((m) => {
    const auteur = (m["author"] as Loose | undefined)?.["id"];
    const roles = m["mention_roles"];
    return auteur !== robot && (typeof m["webhook_id"] === "string" || m["mention_everyone"] === true || (Array.isArray(roles) && roles.length > 0));
  });
  const id = annonce?.["id"];
  return typeof id === "string" && SNOWFLAKE.test(id) ? id : null;
}
async function lireLAnnonce(salon: string, deps: Deps): Promise<{ lu: boolean; id: string | null }> {
  const r = await deps.discord("GET", `/channels/${salon}/messages?limit=50`);
  return r?.status === 200 ? { lu: true, id: derniereAnnonce(r.body, deps.botId) } : { lu: false, id: null };
}
const quand = (message: string): number => Number(((BigInt(message) >> 22n) + 1_420_070_400_000n) / 1000n);

async function montrer(clic: Clic, deps: Deps): Promise<Page> {
  const salon = (await lireLesLieux(deps)).opl ?? clic.salon;
  const [annonce, mien] = await Promise.all([salon ? lireLAnnonce(salon, deps) : { lu: false, id: null }, gauloisDUn(clic.joueur, deps)]);
  if (!annonce.lu || !salon) return { blocs: [{ texte: "Discord ne répond pas pour l'instant. Réessaie dans un moment." }] };
  if (!annonce.id) return { blocs: [image("Annonce", "Aucune", "p4n", "gris", mien), { texte: "Pas d'annonce récente dans ce salon." }] };
  return {
    blocs: [image("Annonce", "À lire", "p4n", "jaune", mien), { texte: `Postée <t:${quand(annonce.id)}:R>.` }, { boutons: [lien("Aller à l'annonce", `${lienDuSalon(deps.guildId, salon)}/${annonce.id}`)] }],
  };
}

async function prevenir(clic: Clic, actif: boolean, deps: Deps): Promise<Page> {
  const [fait, mien] = await Promise.all([deps.rpc("opl_prevenir", { p_discord: clic.joueur, p_actif: actif }), gauloisDUn(clic.joueur, deps)]);
  if (fait?.["ok"] !== true) return { blocs: [{ texte: "Le site ne répond pas pour l'instant : rien n'a changé. Réessaie dans un moment." }] };
  return actif
    ? { blocs: [image("Me prévenir", "Activé", "p4j", "vert", mien), { texte: "Tu reçois un message privé à chaque annonce, même si ce salon est caché." }, { boutons: [bouton("gris", "Enlever", BOUTONS.enlever)] }] }
    : { blocs: [image("Me prévenir", "Enlevé", "p4n", "gris", mien), { texte: "Tu ne recevras plus de message." }, { boutons: [bouton("vert", "Remettre", BOUTONS.remettre)] }] };
}

export function oplInteraction(clic: Clic | null, sentAt: number, deps: Deps): Response {
  if (!clic || clic.guilde !== deps.guildId) return direSeul("Ces boutons ne servent que sur le serveur Discord du clan.");
  if (tropTard(sentAt, deps)) return direSeul("Le clic est arrivé trop tard : rien n'a changé. Reclique.");
  if (clic.id === BOUTONS.annonce) return repondre(clic, "seul", () => montrer(clic, deps), deps);
  if (clic.id === BOUTONS.prevenir) return repondre(clic, "seul", () => prevenir(clic, true, deps), deps);
  if (clic.id === BOUTONS.remettre || clic.id === BOUTONS.enlever) return repondre(clic, "place", () => prevenir(clic, clic.id === BOUTONS.remettre, deps), deps);
  return direSeul("Ce bouton ne sert plus.");
}

/** Une annonce neuve : ceux qui l'ont demandé reçoivent un message, un seul par annonce (la base la réserve). */
export async function oplTic(deps: Deps): Promise<void> {
  const salon = (await lireLesLieux(deps)).opl;
  if (!salon || (await deps.rpc("opl_attendus", {}))?.["attendus"] !== true) return;
  const { id } = await lireLAnnonce(salon, deps);
  if (!id) return;
  const pris = await deps.rpc("opl_annonce_prendre", { p_message: id });
  const joueurs = Array.isArray(pris?.["joueurs"]) ? pris["joueurs"].filter((j): j is string => typeof j === "string" && SNOWFLAKE.test(j)) : [];
  if (joueurs.length === 0) return;
  const message = await composer({ blocs: [image("Annonce", "À lire", "p4n", "jaune", gaulois(FIGURANTS.chef)), { texte: "Nouvelle annonce des tournois OPL." }, { boutons: [lien("Aller à l'annonce", `${lienDuSalon(deps.guildId, salon)}/${id}`)] }] }, deps);
  let partis = 0;
  for (const j of joueurs) if (await ecrireEnPrive(j, message, deps)) partis++;
  deps.log(`annonce opl : ${partis} prévenus sur ${joueurs.length}`);
}
