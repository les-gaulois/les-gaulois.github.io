/**
 * Les affiches des Gaulois sur Discord (20 décembre 2026) : ce qui part, quand, et avec quels mots. Le dessin est dans
 * `affiches-image.ts`.
 *
 * 1. LA FLAMME DE SÉRIE (`flammesPass`, `scripts/envoyer-flammes.ts`, après la collecte) : quand la série de victoires en
 *    équipe sous le tag d'un membre au pseudo public atteint 5 d'affilée (sa flamme s'allume, `FLAMME_DES`), puis chaque
 *    dizaine (10, 20, 30…). Le chiffre écrit est sa série du moment, lue dans les données de l'API (`serie-en-cours.ts`),
 *    jamais un minimum (« au moins ») : une série encore incertaine attend. Le premier passage ne fait que noter où en est
 *    chacun : aucune flamme d'avant ce jour n'est annoncée. Trois affiches au plus par passage.
 * 2. LE PODIUM DE LA LOTERIE et LE BOUT DU PASS (`affichesPass`, `scripts/envoyer-affiches.ts`, toutes les 5 minutes) : lus
 *    au serveur avec la clé de service (`affiches_a_envoyer`), qui ne donne que les 48 dernières heures et ce qui n'est pas
 *    encore noté (`noter_affiches`). Le nom public du membre, sa tenue et sa bannière montrées ; jamais un solde.
 *
 * Aucun statère n'est créé ni pris. Le membre est mentionné (`mentions-discord.ts`).
 */
import { z } from "zod";
import { dateLongue, heureEnMots } from "./achats-discord";
import { imageMessage, postWithImage, textMessage, type LinkButton } from "./discord-post";
import type { Mentions } from "./mentions-discord";
import { DUELS_TIMEOUT_MS, messageSur } from "./duels-discord";
import { fmtInt } from "./format";
import { OBJETS, RARETES_DES_OBJETS, changerObjet, lireTenue, type Tenue } from "./gaulois";
import { escapeDiscord } from "./gazette-discord";
import { parseNoted, siteLink } from "./salon-discord";
import { FLAMME_DES, type SerieEnCours } from "./serie-en-cours";
import type { Affiche, LoterieDeLImage } from "./affiches-image";

export const CHEMIN_DES_AFFICHES = "/village";
const bouton = (site: string, label: string, path: string): LinkButton => ({ label, url: siteLink(site, path) });
const quand = (iso: string): string => `${dateLongue(iso)}, ${heureEnMots(iso)}`;

/** Ce que rend un dessin : un PNG, ou un GIF. */
export interface ImageDAffiche {
  png: Uint8Array;
  alt: string;
  format: "png" | "gif";
}

interface Envoi {
  link: string;
  mentions?: Mentions;
  siteUrl: string;
  fetch: typeof fetch;
  log: (line: string) => void;
}

/** Le message : l'image et son bouton, ou, si le dessin échoue, les mêmes mots en texte. */
function envoyer({ link, mentions, siteUrl, fetch, log }: Envoi, o: { label: string; fichier: string; mots: readonly string[]; bouton: LinkButton; image: () => Promise<ImageDAffiche> }): Promise<boolean> {
  const site = siteUrl.replace(/\/$/, "");
  const [titre, ...reste] = o.mots;
  return postWithImage({
    link,
    label: o.label,
    text: textMessage(site, [`**${escapeDiscord(titre ?? "")}**`, ...reste.map(escapeDiscord), `[${o.bouton.label}](<${o.bouton.url}>)`].join("\n")),
    image: async () => {
      const { png, alt, format } = await o.image();
      const filename = `${o.fichier}.${format}`;
      return { payload: imageMessage(site, { alt, filename }, [o.bouton]), png, filename };
    },
    mentions,
    fetch,
    log,
  });
}

/* ---------- 1. La flamme de série ---------- */

/** Le palier de flamme d'une série : 0 sous 5 victoires, 5 jusqu'à 9, puis la dizaine atteinte. */
export const palierDeFlamme = (victoires: number): number => (victoires < FLAMME_DES ? 0 : victoires < 10 ? FLAMME_DES : Math.floor(victoires / 10) * 10);

export const FLAMMES_PAR_PASSAGE = 3;
export const CHEMIN_DES_FLAMMES = "/membres";

/** Où en est chaque membre : le dernier palier annoncé (ou noté au départ) de sa série, et le début de cette série. */
export const FlammesSendState = z.object({
  flammes: z.record(z.string(), z.object({ palier: z.number().int().min(0), depuis: z.iso.datetime() })),
  /** Ceux dont la série n'était pas sûre au premier passage : leur première lecture sûre est notée sans annonce. */
  attente: z.array(z.string()).optional(),
});
export type FlammesSendState = z.infer<typeof FlammesSendState>;
export const parseFlammesState = (raw: string | null) => parseNoted(FlammesSendState, raw, "les flammes repartent de ce passage, sans annonce");

export interface FlammeAAnnoncer {
  /** L'identifiant public du membre : il a un pseudo public. */
  id: string;
  username: string;
  victoires: number;
  palier: number;
  /** La première affiche de cette série : sa flamme vient de s'allumer. */
  allumage: boolean;
  /** L'heure du relevé de la série. */
  le: string;
  depuis: string;
}

/** Une série lue et sûre : ni absente, ni « au moins », ni sans début. */
const serieSure = (serie: SerieEnCours | undefined): serie is SerieEnCours => serie !== undefined && !serie.auMoins && (serie.victoires === 0 || serie.depuis !== null);

/**
 * Les flammes à annoncer, les plus longues séries d'abord, et l'état de ceux dont rien n'est à dire. Une série « au moins »
 * ou sans données ne change rien : elle attend. Une série retombée sous 5 efface sa ligne.
 */
export function flammesAAnnoncer(stored: FlammesSendState, series: ReadonlyMap<string, SerieEnCours>, noms: ReadonlyMap<string, string>): { annonces: FlammeAAnnoncer[]; state: FlammesSendState } {
  const flammes: FlammesSendState["flammes"] = {};
  const annonces: FlammeAAnnoncer[] = [];
  const enAttente = new Set(stored.attente ?? []);
  const attente: string[] = [];
  for (const [id, username] of noms) {
    const avant = stored.flammes[id];
    const serie = series.get(id);
    if (!serieSure(serie)) {
      if (avant) flammes[id] = avant;
      if (enAttente.has(id)) attente.push(id);
      continue;
    }
    const palier = palierDeFlamme(serie.victoires);
    // Sa première lecture sûre : son point de départ, sans annonce.
    if (enAttente.has(id)) {
      if (palier > 0 && serie.depuis) flammes[id] = { palier, depuis: serie.depuis };
      continue;
    }
    if (palier === 0 || !serie.depuis) continue;
    // Une série recalculée avec un début plus ancien reste la même série.
    const nouvelle = !avant || serie.depuis > avant.depuis;
    if (nouvelle || palier > avant.palier) annonces.push({ id, username, victoires: serie.victoires, palier, allumage: nouvelle, le: serie.releve, depuis: serie.depuis });
    else flammes[id] = avant;
  }
  annonces.sort((a, b) => b.victoires - a.victoires || a.username.localeCompare(b.username, "fr"));
  return { annonces, state: attente.length > 0 ? { flammes, attente } : { flammes } };
}

/** Le point de départ : où en est chacun, sans rien annoncer. */
export function departDesFlammes(series: ReadonlyMap<string, SerieEnCours>, noms: ReadonlyMap<string, string>): FlammesSendState {
  const flammes: FlammesSendState["flammes"] = {};
  const attente: string[] = [];
  for (const id of noms.keys()) {
    const serie = series.get(id);
    if (!serieSure(serie)) attente.push(id);
    else if (serie.depuis && palierDeFlamme(serie.victoires) > 0) flammes[id] = { palier: palierDeFlamme(serie.victoires), depuis: serie.depuis };
  }
  return attente.length > 0 ? { flammes, attente } : { flammes };
}

export function flammeEnMots(f: FlammeAAnnoncer, tag: string): string[] {
  return [`${f.username} : ${fmtInt(f.victoires)} victoires d'affilée`, f.allumage ? "Sa flamme est allumée." : "Sa flamme grandit.", `Victoires en équipe sous le tag [${tag}], relevées le ${quand(f.le)}. La flamme brûle jusqu'à la première défaite.`];
}

/** L'affiche de la flamme, à dessiner. */
export function afficheDeLaFlamme(f: FlammeAAnnoncer, tag: string, tenue: Tenue | null, banniere: string | null, titre: string = f.username): Affiche {
  return {
    titre,
    kicker: f.allumage ? "Sa flamme est allumée" : "Sa flamme grandit",
    period: quand(f.le),
    libelle: "Série en cours",
    chiffre: String(f.victoires),
    suite: "victoires d'affilée",
    detail: `en équipe, sous le tag [${tag}]`,
    teinte: "#FF9A3C",
    tenue,
    banniere,
    flamme: true,
    path: CHEMIN_DES_FLAMMES,
  };
}

export interface FlammesPassDeps {
  stored: FlammesSendState | null;
  series: ReadonlyMap<string, SerieEnCours>;
  /** Les membres au pseudo public : identifiant public et pseudo. */
  noms: ReadonlyMap<string, string>;
  send: (flamme: FlammeAAnnoncer) => Promise<boolean>;
  /** Écrit l'état après chaque affiche acceptée : un passage coupé ne renvoie rien. */
  note?: (state: FlammesSendState) => void;
  log: (line: string) => void;
}

/** Un passage : `state` est à écrire s'il n'est pas `null`. Une affiche refusée n'est pas notée : elle repart au passage suivant. */
export async function flammesPass({ stored, series, noms, send, note, log }: FlammesPassDeps): Promise<{ state: FlammesSendState | null; failed: boolean; envoyees: number }> {
  if (series.size === 0) {
    log("Flammes : pas de série lue ce passage-ci (sessions illisibles ou jamais relevées), rien n'est envoyé ni noté.");
    return { state: null, failed: false, envoyees: 0 };
  }
  if (!stored) {
    const state = departDesFlammes(series, noms);
    log(`Flammes : premier passage, ${Object.keys(state.flammes).length} flamme(s) déjà allumée(s) notée(s), aucune annonce.`);
    return { state, failed: false, envoyees: 0 };
  }
  const { annonces, state } = flammesAAnnoncer(stored, series, noms);
  let failed = false;
  let envoyees = 0;
  // Tant qu'une affiche n'est pas partie, sa ligne d'avant reste : elle repart au passage suivant.
  for (const f of annonces) {
    const avant = stored.flammes[f.id];
    if (avant) state.flammes[f.id] = avant;
  }
  for (const f of annonces.slice(0, FLAMMES_PAR_PASSAGE)) {
    if (failed || !(await send(f))) {
      failed = true;
      continue;
    }
    state.flammes[f.id] = { palier: f.palier, depuis: f.depuis };
    envoyees++;
    note?.(state);
  }
  if (annonces.length > FLAMMES_PAR_PASSAGE) log(`Flammes : ${annonces.length - FLAMMES_PAR_PASSAGE} affiche(s) de plus au passage suivant.`);
  log(envoyees > 0 ? `Flammes : ${envoyees} affiche(s) envoyée(s).` : "Flammes : rien à annoncer.");
  return { state: JSON.stringify(state) === JSON.stringify(stored) ? null : state, failed, envoyees };
}

export function sendFlamme(envoi: Envoi, f: FlammeAAnnoncer, tag: string, renderImage: (f: FlammeAAnnoncer) => Promise<ImageDAffiche>): Promise<boolean> {
  return envoyer(envoi, {
    label: "Flammes",
    fichier: "flamme",
    mots: flammeEnMots(f, tag),
    bouton: bouton(envoi.siteUrl.replace(/\/$/, ""), "Les membres", CHEMIN_DES_FLAMMES),
    image: () => renderImage(f),
  });
}

/* ---------- 2. La loterie et le pass, lus au serveur ---------- */

export const FONCTION_DES_AFFICHES = "affiches_a_envoyer";
export const FONCTION_DE_LA_NOTE_DES_AFFICHES = "noter_affiches";
export const SANS_NOM = "Un Gaulois";

export interface GagnantDeLoterie {
  rang: 1 | 2 | 3;
  gain: number;
  boosters: number;
  nom: string;
  tenue: Tenue | null;
  banniere: string | null;
}
export interface LoterieAAnnoncer {
  ref: string;
  tireLe: string;
  gagnants: GagnantDeLoterie[];
}
export interface PassAAnnoncer {
  ref: string;
  le: string;
  /** Le nom de la saison : « Saison 1 ». */
  saison: string;
  paliers: number;
  emplacement: string;
  objet: string;
  nom: string;
  tenue: Tenue | null;
  banniere: string | null;
}
/** La première victoire d'un nouveau avec le clan (27 décembre 2026), au pseudo public. Sans compte sur le site : ni tenue ni bannière. */
export interface PremiereVictoire {
  ref: string;
  le: string;
  nom: string;
  tenue: Tenue | null;
  banniere: string | null;
}
export type LectureDesAffiches = { etat: "lu"; loteries: LoterieAAnnoncer[]; pass: PassAAnnoncer[]; premieres: PremiereVictoire[] } | { etat: "sans-reglage" | "fonction-absente" | "panne"; warning: string };

const texte = (x: unknown): string | null => (typeof x === "string" && x.trim() !== "" ? x.trim() : null);
const entier = (x: unknown): number | null => (typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : null);
const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const instant = (x: unknown): string | null => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? new Date(x).toISOString() : null);
const REF = /^(loterie|pass|victoire)\/[a-z0-9/-]{1,60}$/;
/** Le nom sur Discord s'il y en a un, précédé de « @ », sinon le nom public. */
const nomDe = (x: Record<string, unknown>): string => {
  const discord = texte(x["discord"]);
  return discord ? `@${discord}` : (texte(x["nom"]) ?? SANS_NOM);
};

/** La réponse de `affiches_a_envoyer` lue ; `null` si elle n'a pas la forme attendue. Une ligne mal formée est écartée. */
export function lireReponseDesAffiches(data: unknown): Extract<LectureDesAffiches, { etat: "lu" }> | null {
  if (!estObjet(data) || data["ok"] !== true || !Array.isArray(data["loteries"]) || !Array.isArray(data["pass"])) return null;
  const loteries: LoterieAAnnoncer[] = [];
  for (const l of data["loteries"]) {
    if (!estObjet(l) || !Array.isArray(l["gagnants"])) continue;
    const ref = texte(l["ref"]);
    const tireLe = instant(l["tire_le"]);
    if (!ref || !REF.test(ref) || !tireLe) continue;
    const gagnants: GagnantDeLoterie[] = [];
    for (const g of l["gagnants"]) {
      if (!estObjet(g)) continue;
      const rang = entier(g["rang"]);
      const gain = entier(g["gain"]);
      if ((rang !== 1 && rang !== 2 && rang !== 3) || gain === null || gagnants.some((x) => x.rang === rang)) continue;
      gagnants.push({ rang, gain, boosters: entier(g["boosters"]) ?? 0, nom: nomDe(g), tenue: lireTenue(g["tenue"]), banniere: texte(g["banniere"]) });
    }
    if (gagnants.length > 0) loteries.push({ ref, tireLe, gagnants: gagnants.sort((a, b) => a.rang - b.rang) });
  }
  const pass: PassAAnnoncer[] = [];
  for (const p of data["pass"]) {
    if (!estObjet(p)) continue;
    const ref = texte(p["ref"]);
    const le = instant(p["le"]);
    const saison = texte(p["saison"]);
    const paliers = entier(p["paliers"]);
    const emplacement = texte(p["emplacement"]);
    const objet = texte(p["objet"]);
    if (!ref || !REF.test(ref) || !le || !saison || !paliers || !emplacement || !objet || !objetDuPass({ emplacement, objet })) continue;
    pass.push({ ref, le, saison, paliers, emplacement, objet, nom: nomDe(p), tenue: lireTenue(p["tenue"]), banniere: texte(p["banniere"]) });
  }
  // Absente d'un serveur d'avant la migration 20261227000200.
  const premieres: PremiereVictoire[] = [];
  for (const v of Array.isArray(data["premieres"]) ? data["premieres"] : []) {
    if (!estObjet(v)) continue;
    const ref = texte(v["ref"]);
    const le = instant(v["le"]);
    const nom = texte(v["nom"]);
    if (!ref || !REF.test(ref) || !le || !nom) continue;
    premieres.push({ ref, le, nom: nom.slice(0, 80), tenue: lireTenue(v["tenue"]), banniere: texte(v["banniere"]) });
  }
  return { etat: "lu", loteries, pass, premieres };
}

/** L'objet du dernier palier dans le catalogue : son nom et sa rareté en mots ; `null` si ce code ne le connaît pas. */
export function objetDuPass(p: Pick<PassAAnnoncer, "emplacement" | "objet">): { nom: string; rarete: string } | null {
  const objet = (OBJETS as Readonly<Record<string, Readonly<Record<string, { nom: string; rarete: keyof typeof RARETES_DES_OBJETS }>>>>)[p.emplacement]?.[p.objet];
  return objet ? { nom: objet.nom, rarete: RARETES_DES_OBJETS[objet.rarete].nom } : null;
}

/** « et 6 boosters offerts », « et 1 booster offert », ou rien. */
export const boostersEnMots = (n: number): string => (n <= 0 ? "" : n === 1 ? "et 1 booster offert" : `et ${fmtInt(n)} boosters offerts`);
const RANGS = { 1: "Or", 2: "Argent", 3: "Bronze" } as const;

export function loterieEnMots(l: LoterieAAnnoncer): string[] {
  return [`Loterie du mardi : le tirage du ${quand(l.tireLe)}`, ...l.gagnants.map((g) => `${RANGS[g.rang]} : ${g.nom}, ${fmtInt(g.gain)} statères ${boostersEnMots(g.boosters)}`.trim() + ".")];
}
export const loterieDeLImage = (l: LoterieAAnnoncer): LoterieDeLImage => ({
  period: quand(l.tireLe).replace(/^./, (c) => c.toLocaleUpperCase("fr")),
  gagnants: l.gagnants.map((g) => ({ rang: g.rang, nom: g.nom, lot: `${fmtInt(g.gain)} statères`, boosters: boostersEnMots(g.boosters), tenue: g.tenue, banniere: g.banniere })),
  path: CHEMIN_DES_AFFICHES,
});

export function passEnMots(p: PassAAnnoncer): string[] {
  const objet = objetDuPass(p);
  return [`${p.nom} est au bout du pass`, `Palier ${fmtInt(p.paliers)} sur ${fmtInt(p.paliers)}, ${p.saison}, le ${quand(p.le)}.`, ...(objet ? [`Son objet de saison : ${objet.nom} (${objet.rarete}). Il ne s'achète pas.`] : [])];
}
/** L'affiche du pass : le membre porte l'objet qu'il vient de gagner. */
export function afficheDuPass(p: PassAAnnoncer, titre: string = p.nom): Affiche {
  const objet = objetDuPass(p);
  return {
    titre,
    kicker: `Au bout du pass, ${p.saison.charAt(0).toLocaleLowerCase("fr")}${p.saison.slice(1)}`,
    period: quand(p.le),
    libelle: "Palier",
    chiffre: String(p.paliers),
    suite: objet?.nom ?? "Objet de saison",
    detail: objet ? `${objet.rarete} : il ne s'achète pas` : "Il ne s'achète pas",
    teinte: "#F2C24B",
    tenue: p.tenue ? changerObjet(p.tenue, p.emplacement as Parameters<typeof changerObjet>[1], p.objet) : null,
    banniere: p.banniere,
    path: CHEMIN_DES_AFFICHES,
  };
}

/** Sans Gaulois sur le site, le booster ne s'ouvre pas encore : l'affiche le dit. */
const boosterDuNouveau = (v: PremiereVictoire): string => (v.tenue ? "Un booster l'attend dans Mon Gaulois" : "Un booster à ouvrir en créant son Gaulois");
export const premiereEnMots = (v: PremiereVictoire): string[] => [`Première victoire de ${v.nom} avec le clan. GG !`, `${boosterDuNouveau(v)}.`];
export function afficheDeLaPremiere(v: PremiereVictoire, titre: string = v.nom): Affiche {
  return {
    titre,
    kicker: "Première victoire avec le clan",
    period: quand(v.le),
    libelle: "Victoire",
    chiffre: "1re",
    suite: "Bienvenue parmi les Gaulois",
    detail: boosterDuNouveau(v),
    teinte: "#F2C24B",
    tenue: v.tenue,
    banniere: v.banniere,
    path: CHEMIN_DES_AFFICHES,
  };
}

export interface AffichesCalls {
  lire: (url: string, key: string) => Promise<unknown>;
  noter: (url: string, key: string, refs: readonly string[]) => Promise<unknown>;
}
async function client(url: string, key: string) {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const appelsSupabase: AffichesCalls = {
  lire: async (url, key) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DES_AFFICHES).abortSignal(AbortSignal.timeout(DUELS_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
  },
  noter: async (url, key, refs) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DE_LA_NOTE_DES_AFFICHES, { p_refs: refs }).abortSignal(AbortSignal.timeout(DUELS_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    if ((data as { ok?: unknown } | null)?.ok !== true) throw new Error("le serveur a refusé la note");
    return data;
  },
};
function fonctionAbsente(e: unknown): boolean {
  const code = typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined;
  if (code === "PGRST202" || code === "42883") return true;
  return e instanceof Error && /could not find the function|function [\w.]*(affiches_a_envoyer|noter_affiches)\b.* does not exist/i.test(e.message);
}

export interface ServeurDesAffiches {
  lire: () => Promise<LectureDesAffiches>;
  noter: (refs: readonly string[]) => Promise<void>;
}
export function serveurDesAffiches(env: Record<string, string | undefined> = process.env, calls: AffichesCalls = appelsSupabase): ServeurDesAffiches {
  const url = env["SUPABASE_URL"]?.trim();
  const key = env["SUPABASE_SECRET_KEY"]?.trim();
  return {
    lire: async () => {
      if (!url || !key) return { etat: "sans-reglage", warning: "pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY, rien de lu" };
      try {
        return lireReponseDesAffiches(await calls.lire(url, key)) ?? { etat: "panne", warning: "réponse du serveur illisible, rien de lu" };
      } catch (e) {
        if (fonctionAbsente(e)) return { etat: "fonction-absente", warning: "la migration des affiches n'est pas encore collée dans Supabase, rien de lu" };
        return { etat: "panne", warning: `lecture impossible (${messageSur(e, [url, key])}), rien de lu` };
      }
    },
    noter: async (refs) => {
      if (!url || !key) throw new Error("pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY");
      try {
        await calls.noter(url, key, refs);
      } catch (e) {
        throw new Error(messageSur(e, [url, key]));
      }
    },
  };
}

/** Ce que le robot a envoyé et que le serveur n'a pas pu noter : gardé dans le cache du workflow, pour ne rien renvoyer. */
export const AffichesSendState = z.object({ envoyees: z.array(z.object({ ref: z.string().regex(REF), le: z.iso.datetime() })) });
export type AffichesSendState = z.infer<typeof AffichesSendState>;
export const parseAffichesState = (raw: string | null) => parseNoted(AffichesSendState, raw, "les affiches que le serveur n'a pas notées pourraient repartir une fois");
/** Le serveur ne donne que 48 heures : au-delà, une ligne du cache ne sert plus. */
const GARDE_MS = 72 * 3_600_000;
export const AFFICHES_PAR_PASSAGE = 4;

export interface AffichesPassDeps {
  serveur: ServeurDesAffiches;
  stored: AffichesSendState | null;
  now: Date;
  sendLoterie: (l: LoterieAAnnoncer) => Promise<boolean>;
  sendPass: (p: PassAAnnoncer) => Promise<boolean>;
  sendPremiere: (v: PremiereVictoire) => Promise<boolean>;
  /** Écrit l'état après chaque envoi accepté. */
  note: (state: AffichesSendState) => void;
  log: (line: string) => void;
}

/** Un passage : lit, envoie quatre affiches au plus, note chaque envoi au serveur et dans le cache. */
export async function affichesPass({ serveur, stored, now, sendLoterie, sendPass, sendPremiere, note, log }: AffichesPassDeps): Promise<{ failed: boolean; envoyees: number }> {
  const lecture = await serveur.lire();
  if (lecture.etat !== "lu") {
    log(`${lecture.etat === "panne" ? "::warning::" : ""}Affiches : ${lecture.warning}.`);
    return { failed: lecture.etat === "panne", envoyees: 0 };
  }
  const envoyees = (stored?.envoyees ?? []).filter((e) => now.getTime() - Date.parse(e.le) < GARDE_MS);
  const deja = new Set(envoyees.map((e) => e.ref));
  const file: { ref: string; send: () => Promise<boolean> }[] = [...lecture.loteries.map((l) => ({ ref: l.ref, send: () => sendLoterie(l) })), ...lecture.pass.map((p) => ({ ref: p.ref, send: () => sendPass(p) })), ...lecture.premieres.map((v) => ({ ref: v.ref, send: () => sendPremiere(v) }))];
  // Ce que le cache dit envoyé mais que le serveur redonne : seulement à noter de nouveau.
  const aNoter = file.filter((a) => deja.has(a.ref)).map((a) => a.ref);
  let failed = false;
  let n = 0;
  for (const a of file.filter((x) => !deja.has(x.ref)).slice(0, AFFICHES_PAR_PASSAGE)) {
    // Un refus n'arrête pas les suivantes : une affiche que Discord refuse toujours ne retient pas la file.
    if (!(await a.send())) {
      failed = true;
      continue;
    }
    n++;
    envoyees.push({ ref: a.ref, le: now.toISOString() });
    note({ envoyees });
    aNoter.push(a.ref);
  }
  if (aNoter.length > 0) {
    try {
      await serveur.noter(aNoter);
    } catch (e) {
      failed = true;
      log(`::warning::Affiches : envois non notés au serveur (${e instanceof Error ? e.message : String(e)}) ; le cache du robot évite de les renvoyer.`);
    }
  }
  note({ envoyees });
  log(n > 0 ? `Affiches : ${n} envoyée(s).` : "Affiches : rien à annoncer.");
  return { failed, envoyees: n };
}

export const sendLoterie = (envoi: Envoi, l: LoterieAAnnoncer, renderImage: (l: LoterieAAnnoncer) => Promise<ImageDAffiche>): Promise<boolean> =>
  envoyer(envoi, { label: "Loterie", fichier: "loterie", mots: loterieEnMots(l), bouton: bouton(envoi.siteUrl.replace(/\/$/, ""), "Mon Gaulois", CHEMIN_DES_AFFICHES), image: () => renderImage(l) });

export const sendPass = (envoi: Envoi, p: PassAAnnoncer, renderImage: (p: PassAAnnoncer) => Promise<ImageDAffiche>): Promise<boolean> =>
  envoyer(envoi, { label: "Pass", fichier: "pass", mots: passEnMots(p), bouton: bouton(envoi.siteUrl.replace(/\/$/, ""), "Mon Gaulois", CHEMIN_DES_AFFICHES), image: () => renderImage(p) });

export const sendPremiere = (envoi: Envoi, v: PremiereVictoire, renderImage: (v: PremiereVictoire) => Promise<ImageDAffiche>): Promise<boolean> =>
  envoyer(envoi, { label: "Première victoire", fichier: "premiere-victoire", mots: premiereEnMots(v), bouton: bouton(envoi.siteUrl.replace(/\/$/, ""), "Mon Gaulois", CHEMIN_DES_AFFICHES), image: () => renderImage(v) });

export const premiereImageAlt = (v: PremiereVictoire): string => premiereEnMots(v).join(" ").slice(0, 1024);
export const loterieImageAlt = (l: LoterieAAnnoncer): string => loterieEnMots(l).join(" ").slice(0, 1024);
export const passImageAlt = (p: PassAAnnoncer): string => passEnMots(p).join(" ").slice(0, 1024);
export const flammeImageAlt = (f: FlammeAAnnoncer, tag: string): string => flammeEnMots(f, tag).join(" ").slice(0, 1024);
