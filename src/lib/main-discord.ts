/**
 * La plus belle combinaison sur Discord (« La main de Gaulois », phase 5, 28 novembre 2026) : après une victoire comptée sur
 * le boss du jour (une par membre et par jour au plus), le robot poste une image, « Jod bat le Dragon rouge », avec la plus
 * belle combinaison de la partie : ses cartes, son nom et son score. Depuis le 30 novembre 2026, cette image est un GIF au
 * style de la cinématique du duel (`main-film.ts`) ; l'image fixe (`main-image.ts`) part quand le film ne se fait pas.
 *
 * - **Ce qui est annoncé** : la file du serveur (`main_annonces_a_envoyer`, réservée à la clé de service, migration
 *   20261129002000_main_de_gaulois_boss). Rien n'y entre tant que le jeu est fermé (`internal.main_ouverte`).
 * - **Ce qui est écrit** : le pseudo public du clan seulement (« Un Gaulois » sans pseudo public), le boss, les manches, la
 *   combinaison et son score. Jamais un solde, ni un gain.
 * - **Où et quand** : comme les victoires en duel (`duels-discord.ts`, dont ce fichier reprend la marche) : toutes les
 *   5 minutes (workflow `victoires.yml`), dans le salon des duels réglé dans Direction > Discord, sinon celui des achats,
 *   sinon celui des nouvelles ; cinq images au plus par passage ; rien de plus vieux que 48 heures ; chaque envoi accepté est
 *   gardé par le robot (`.cache/main-envoi.json`) puis noté au serveur (`noter_annonces_main`).
 *
 * Le message n'a pas de texte : l'image et un bouton vers « Mon Gaulois ». Le texte ne part que si l'image ne se dessine pas.
 * Le GIF : `main-film.ts` ; l'image fixe : `main-image.ts`.
 */
import { z } from "zod";
import { imageMessage, postWithImage, textMessage, type LinkButton } from "./discord-post";
import type { Mentions } from "./mentions-discord";
import { EMPLACEMENTS_OBJETS, NOMS_EMPLACEMENTS, OBJETS, RARETES_DES_OBJETS, lireTenue } from "./gaulois";
import { escapeDiscord, type RenderedImage } from "./gazette-discord";
import { parseNoted, siteLink } from "./salon-discord";
import { dateLongue, heureEnMots, nomDiscord } from "./achats-discord";
import { fmtInt } from "./format";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index";
import { BOSS_DE_LA_MAIN } from "../../supabase/functions/code-discord/duel/main/boss";
import { CARTE_DE_LA_MAIN, COMBINAISONS, EMPLACEMENTS } from "../../supabase/functions/code-discord/duel/main/regles";
import { DUELS_TIMEOUT_MS, SANS_PSEUDO, enManches, messageSur, type GauloisDuDuel } from "./duels-discord";
import { NOMS_DES_COMBINAISONS } from "./village/main-enigmes";

export const MAINS_PAR_PASSAGE = 5;
export const TROP_ANCIEN_MS = 48 * 3_600_000;
export const CHEMIN_DE_LA_MAIN = "/village";
export const BOUTON_DE_LA_MAIN = "Mon Gaulois";
export const FONCTION_DES_MAINS = "main_annonces_a_envoyer";
export const FONCTION_DE_LA_NOTE_DES_MAINS = "noter_annonces_main";

type EmplacementDObjet = (typeof EMPLACEMENTS_OBJETS)[number];

/** Une carte de la combinaison, telle que l'image la montre. */
export interface CarteDeLaCombinaison {
  objet: string;
  emplacement: EmplacementDObjet;
  nom: string;
  /** La rareté de la garde-robe ; `null` : une carte de base (un objet gratuit). */
  rarete: keyof typeof RARETES_DES_OBJETS | null;
}

/** Une victoire sur le boss à annoncer. */
export interface VictoireSurLeBoss {
  id: number;
  le: string;
  manches: number;
  boss: string;
  /** Le titre du boss, tel que le site le connaît (« Le Dragon rouge »). */
  titre: string;
  vainqueur: GauloisDuDuel;
  belle: { manche: number; score: number; combinaison: (typeof COMBINAISONS)[number]; cartes: CarteDeLaCombinaison[] };
}

/* ---------- Les mots ---------- */

/** « le Dragon rouge », « l'Axolotl du lagon » : le titre après le verbe. */
export const titreApresLeVerbe = (titre: string): string => titre.charAt(0).toLocaleLowerCase("fr") + titre.slice(1);
export const nomDuVainqueur = (g: Pick<GauloisDuDuel, "pseudo">): string => g.pseudo ?? SANS_PSEUDO;
/** « Jod bat le Dragon rouge en 9 manches ». */
export const titreDeLaVictoire = (v: Pick<VictoireSurLeBoss, "vainqueur" | "titre" | "manches">): string =>
  `${nomDuVainqueur(v.vainqueur)} bat ${titreApresLeVerbe(v.titre)} ${enManches(v.manches)}`;
export const nomDeLaCombinaisonDe = (v: Pick<VictoireSurLeBoss, "belle">): string => NOMS_DES_COMBINAISONS[v.belle.combinaison];
export const rareteEnMots = (c: CarteDeLaCombinaison): string => (c.rarete ? RARETES_DES_OBJETS[c.rarete].nom : "De base");

const quand = (le: string) => `le ${dateLongue(le)} à ${heureEnMots(le)}`;

/** Ce que dit l'image, phrase par phrase : pour un lecteur d'écran, et pour le texte de secours. */
export function victoireEnMots(v: VictoireSurLeBoss): string[] {
  const familier = v.vainqueur.familier ? familierDe(v.vainqueur.familier)?.nom.toLocaleLowerCase("fr") : null;
  return [
    `${titreDeLaVictoire(v)}, boss du jour de la main de Gaulois, ${quand(v.le)}${familier ? `, avec son familier (${familier})` : ""}.`,
    `Sa plus belle combinaison, à la manche ${fmtInt(v.belle.manche)} : ${titreApresLeVerbe(nomDeLaCombinaisonDe(v))}, ${fmtInt(v.belle.score)} de score.`,
    `Ses cartes : ${v.belle.cartes.map((c) => `${c.nom} (${rareteEnMots(c).toLocaleLowerCase("fr")}, ${NOMS_EMPLACEMENTS[c.emplacement].toLocaleLowerCase("fr")})`).join(", ")}.`,
    "Pseudos publics du clan seulement.",
  ];
}
export const victoireImageAlt = (v: VictoireSurLeBoss): string => victoireEnMots(v).join(" ").slice(0, 1024);

const bouton = (site: string): LinkButton => ({ label: BOUTON_DE_LA_MAIN, url: siteLink(site, CHEMIN_DE_LA_MAIN) });

export function mainPayload(v: VictoireSurLeBoss, siteUrl: string, image: { alt: string; filename: string } | null): Record<string, unknown> {
  const site = siteUrl.replace(/\/$/, "");
  if (image) return imageMessage(site, image, [bouton(site)]);
  const [titre, ...reste] = victoireEnMots(v);
  return textMessage(site, [`**${escapeDiscord(titre ?? "")}**`, ...reste.map(escapeDiscord), `[Jouer sur le site](<${siteLink(site, CHEMIN_DE_LA_MAIN)}>)`].join("\n"));
}

/** L'image d'une victoire : le GIF du film, ou l'image fixe (PNG) quand le film ne se fait pas. */
export interface ImageDeLaVictoire extends RenderedImage {
  format?: "png" | "gif";
}
export interface MainSendDeps {
  link: string;
  victoire: VictoireSurLeBoss;
  renderImage: (victoire: VictoireSurLeBoss) => Promise<ImageDeLaVictoire>;
  siteUrl: string;
  mentions?: Mentions;
  fetch: typeof fetch;
  log: (line: string) => void;
}
export function sendMain({ link, victoire, renderImage, siteUrl, mentions, fetch, log }: MainSendDeps): Promise<boolean> {
  return postWithImage({
    link,
    label: "Main de Gaulois",
    text: mainPayload(victoire, siteUrl, null),
    image: async () => {
      const { png, alt, format } = await renderImage(victoire);
      const filename = `main-${victoire.id}.${format ?? "png"}`;
      return { payload: mainPayload(victoire, siteUrl, { alt, filename }), png, filename };
    },
    mentions,
    fetch,
    log,
  });
}

/* ---------- La lecture au serveur ---------- */

export type LectureDesMains =
  | { etat: "lu"; victoires: VictoireSurLeBoss[]; illisibles: number[] }
  | { etat: "sans-reglage" | "fonction-absente" | "panne"; warning: string };

const NumeroDePartie = z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER), z.string().regex(/^[1-9][0-9]{0,15}$/).transform(Number)]);
const LigneDuServeur = z.object({
  partie: NumeroDePartie,
  le: z.string().refine((s) => !Number.isNaN(Date.parse(s))),
  boss: z.string(),
  manches: z.number().int().min(1).max(100),
  belle: z.object({ manche: z.number().int().min(1).max(100), score: z.number().int().min(0).max(1_000_000), combinaison: z.number().int().min(0).max(5), cartes: z.array(z.string()).min(1).max(8) }),
  vainqueur: z.object({ pseudo: z.string().nullish(), tenue: z.unknown(), familier: z.string().nullish() }),
});
const ReponseDuServeur = z.object({ ok: z.literal(true), annonces: z.array(z.unknown()) });

/** Une carte que ce code connaît : un objet de la garde-robe dessiné, et une carte du duel. */
function carteDe(id: string): CarteDeLaCombinaison | null {
  const c = CARTE_DE_LA_MAIN.get(id);
  if (!c) return null;
  // les emplacements du duel portent les mêmes noms que ceux de la garde-robe, dans un autre ordre
  const emplacement = EMPLACEMENTS_OBJETS.find((e) => e === EMPLACEMENTS[c.slot]);
  const objet = emplacement ? OBJETS[emplacement]?.[id] : undefined;
  if (!emplacement || !objet?.dessin) return null;
  return { objet: id, emplacement, nom: objet.nom, rarete: objet.gratuit ? null : objet.rarete };
}

/** La réponse du serveur, relue. `null` : illisible. Une ligne qui ne se lit pas est laissée (notée sans être postée). */
export function lireReponseDesMains(data: unknown): Extract<LectureDesMains, { etat: "lu" }> | null {
  const reponse = ReponseDuServeur.safeParse(data);
  if (!reponse.success) return null;
  const victoires: VictoireSurLeBoss[] = [], illisibles: number[] = [];
  for (const brut of reponse.data.annonces) {
    const l = LigneDuServeur.safeParse(brut);
    const boss = l.success ? BOSS_DE_LA_MAIN.find((b) => b.id === l.data.boss) : undefined;
    const tenue = l.success ? lireTenue(l.data.vainqueur.tenue) : null;
    const cartes = l.success ? l.data.belle.cartes.map(carteDe) : [];
    if (!l.success || !boss || !tenue || cartes.some((c) => !c)) {
      const id = z.object({ partie: NumeroDePartie }).safeParse(brut);
      if (id.success) illisibles.push(id.data.partie);
      continue;
    }
    const familier = l.data.vainqueur.familier && familierDe(l.data.vainqueur.familier) ? l.data.vainqueur.familier : null;
    victoires.push({
      id: l.data.partie, le: new Date(l.data.le).toISOString(), manches: l.data.manches, boss: boss.id, titre: boss.titre,
      vainqueur: { pseudo: nomDiscord(l.data.vainqueur.pseudo), tenue, familier },
      belle: { manche: l.data.belle.manche, score: l.data.belle.score, combinaison: COMBINAISONS[l.data.belle.combinaison]!, cartes: cartes as CarteDeLaCombinaison[] },
    });
  }
  victoires.sort((a, b) => Date.parse(a.le) - Date.parse(b.le) || a.id - b.id);
  return { etat: "lu", victoires, illisibles };
}

export interface MainsCalls {
  lire: (url: string, key: string) => Promise<unknown>;
  noter: (url: string, key: string, parties: readonly number[]) => Promise<unknown>;
}
async function client(url: string, key: string) {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const appelsSupabase: MainsCalls = {
  lire: async (url, key) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DES_MAINS).abortSignal(AbortSignal.timeout(DUELS_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
  },
  noter: async (url, key, parties) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DE_LA_NOTE_DES_MAINS, { p_parties: parties }).abortSignal(AbortSignal.timeout(DUELS_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    if ((data as { ok?: unknown } | null)?.ok !== true) throw new Error("le serveur a refusé la note");
    return data;
  },
};
function fonctionAbsente(e: unknown): boolean {
  const code = typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined;
  if (code === "PGRST202" || code === "42883") return true;
  return e instanceof Error && /could not find the function|function [\w.]*(main_annonces_a_envoyer|noter_annonces_main)\b.* does not exist/i.test(e.message);
}

export interface ServeurDesMains {
  lire: () => Promise<LectureDesMains>;
  noter: (parties: readonly number[]) => Promise<void>;
}
export function serveurDesMains(env: Record<string, string | undefined> = process.env, calls: MainsCalls = appelsSupabase): ServeurDesMains {
  const url = env["SUPABASE_URL"]?.trim();
  const key = env["SUPABASE_SECRET_KEY"]?.trim();
  return {
    lire: async () => {
      if (!url || !key) return { etat: "sans-reglage", warning: "pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY, rien de lu" };
      try {
        return lireReponseDesMains(await calls.lire(url, key)) ?? { etat: "panne", warning: "réponse du serveur illisible, rien de lu" };
      } catch (e) {
        if (fonctionAbsente(e)) return { etat: "fonction-absente", warning: "la phase 5 de la main de Gaulois n'est pas encore collée dans Supabase, rien de lu" };
        return { etat: "panne", warning: `lecture impossible (${messageSur(e, [url, key])}), rien de lu` };
      }
    },
    noter: async (parties) => {
      if (!url || !key) throw new Error("pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY");
      try {
        await calls.noter(url, key, parties);
      } catch (e) {
        throw new Error(messageSur(e, [url, key]));
      }
    },
  };
}

/* ---------- Le passage du robot ---------- */

export const MainsSendState = z.object({ envoyees: z.array(z.object({ id: z.number().int().positive(), le: z.iso.datetime() })) });
export type MainsSendState = z.infer<typeof MainsSendState>;
export const parseMainsState = (raw: string | null) => parseNoted(MainsSendState, raw, "les victoires que le serveur n'a pas notées pourraient repartir une fois");

export interface MainsPassDeps {
  serveur: ServeurDesMains;
  stored: MainsSendState | null;
  now: Date;
  send: (victoire: VictoireSurLeBoss) => Promise<boolean>;
  note: (state: MainsSendState) => void;
  log: (line: string) => void;
}

/**
 * Un passage du robot : lit la file, note ce qui ne part pas (illisible, trop vieux, déjà envoyé), envoie au besoin, note
 * chaque envoi, au robot puis au serveur. Un refus de Discord n'est pas noté : la victoire repart au passage suivant.
 */
export async function mainsPass({ serveur, stored, now, send, note, log }: MainsPassDeps): Promise<{ failed: boolean; envoyees: number }> {
  const lecture = await serveur.lire();
  if (lecture.etat !== "lu") {
    log(`${lecture.etat === "panne" ? "::warning::" : "::notice::"}Main de Gaulois : ${lecture.warning}.`);
    return { failed: lecture.etat === "panne", envoyees: 0 };
  }
  let state: MainsSendState = { envoyees: (stored?.envoyees ?? []).filter((e) => Date.parse(e.le) >= now.getTime() - 2 * TROP_ANCIEN_MS) };
  const deja = new Set(state.envoyees.map((e) => e.id));
  let failed = false;
  const noter = async (parties: readonly number[], quoi: string): Promise<boolean> => {
    if (!parties.length) return true;
    try {
      await serveur.noter(parties);
      return true;
    } catch (e) {
      log(`::warning::Main de Gaulois : ${quoi} non noté${parties.length > 1 ? "s" : ""} au serveur (n° ${parties.join(", ")} ; ${e instanceof Error ? e.message : String(e)}).`);
      failed = true;
      return false;
    }
  };
  const limite = now.getTime() - TROP_ANCIEN_MS;
  const vieilles = lecture.victoires.filter((v) => !deja.has(v.id) && Date.parse(v.le) < limite).map((v) => v.id);
  const dejaEnvoyees = lecture.victoires.filter((v) => deja.has(v.id)).map((v) => v.id);
  if (!(await noter([...lecture.illisibles, ...vieilles, ...dejaEnvoyees], "annonces laissées"))) return { failed, envoyees: 0 };
  if (lecture.illisibles.length) log(`::warning::Main de Gaulois : ${lecture.illisibles.length} annonce(s) que ce code ne sait pas lire, notée(s) sans être postée(s).`);
  if (vieilles.length) log(`Main de Gaulois : ${vieilles.length} victoire(s) de plus de 48 heures, notée(s) sans être postée(s).`);
  const laissees = new Set([...vieilles, ...dejaEnvoyees]);
  const aEnvoyer = lecture.victoires.filter((v) => !laissees.has(v.id));
  let envoyees = 0;
  for (const victoire of aEnvoyer) {
    if (envoyees >= MAINS_PAR_PASSAGE) break;
    if (!(await send(victoire))) {
      failed = true;
      break;
    }
    envoyees++;
    state = { envoyees: [...state.envoyees, { id: victoire.id, le: victoire.le }] };
    note(state);
    log(`::notice::Main de Gaulois : victoire n° ${victoire.id} sur ${titreApresLeVerbe(victoire.titre)}, annonce acceptée par Discord.`);
    if (!(await noter([victoire.id], "envoi"))) return { failed, envoyees };
  }
  if (aEnvoyer.length > envoyees && !failed) log("Main de Gaulois : la suite partira au prochain passage.");
  if (!lecture.victoires.length && !lecture.illisibles.length) log("Main de Gaulois : rien à envoyer.");
  return { failed, envoyees };
}
