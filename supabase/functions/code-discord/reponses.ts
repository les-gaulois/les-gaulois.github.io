/**
 * Les messages des salons refaits (maquette « Le Discord rangé », validée par le pilote le 1er janvier 2027) : une image que
 * le robot dessine lui-même (`atelier/`), une phrase, des boutons. Rôles, tickets, boosters, opl, vocaux, classement, parrain
 * et panneau de l'équipe s'en servent tous.
 *
 * Une `Page` dit ce qu'un message montre ; `composer` la dessine et l'écrit pour Discord. Une image qui échoue (le site ne
 * donne pas le paysage) ne retient jamais le message : il part sans elle. N'importe d'`index.ts` que des types.
 */
import { animer, type ImageAnimee } from "./atelier/gif.ts";
import { gaulois } from "./atelier/gens.ts";
import { lireTenue } from "./gaulois.ts";
import type { Dessin } from "./atelier/toile.ts";
import type { Deps, DiscordFile, DiscordReply } from "./index.ts";

export type Loose = Record<string, unknown>;
export const record = (v: unknown): Loose | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : null);
export const listeDe = (v: unknown): Loose[] => (Array.isArray(v) ? v.map(record).filter((x) => x !== null) : []);
export const SNOWFLAKE = /^[0-9]{17,20}$/;
const EPHEMERE = 1 << 6;
const SANS_NOTIFICATION = 1 << 12;
const COMPONENTS_V2 = 1 << 15;
/** Une image de quelques centaines de kilo-octets : Discord a le temps de la recevoir. */
const DELAI_D_ENVOI_MS = 20_000;

/* ---------- Les boutons ---------- */

/** Les couleurs de Discord : bleu, gris, vert, rouge. */
export const TEINTE = { bleu: 1, gris: 2, vert: 3, rouge: 4 } as const;
export type Teinte = keyof typeof TEINTE;

export const bouton = (teinte: Teinte, label: string, id: string, plus: { gris?: boolean; emoji?: Loose } = {}): Loose => ({
  type: 2,
  style: TEINTE[teinte],
  label,
  custom_id: id,
  ...(plus.gris ? { disabled: true } : {}),
  ...(plus.emoji ? { emoji: plus.emoji } : {}),
});
export const lien = (label: string, url: string): Loose => ({ type: 2, style: 5, label, url });
export const lienDuSalon = (guilde: string, salon: string): string => `https://discord.com/channels/${guilde}/${salon}`;

/** La largeur d'un texte de bouton chez Discord (gg sans, 14 px, demi-gras), calée sur des boutons mesurés le 2 janvier 2027. */
const LETTRES: Readonly<Record<string, number>> = {
  a: 7, c: 7.1, e: 7.4, f: 4.8, h: 7.9, i: 3.6, j: 3.6, k: 7.2, l: 3.6, m: 11.6, n: 7.7, r: 5.1, s: 6.4, t: 5.3, v: 7, w: 10.6, x: 7, y: 7, z: 6.6,
  A: 9.9, G: 10, H: 10, I: 4.4, J: 7, M: 11.8, O: 10.5, Q: 10.5, W: 13.6, "1": 6, " ": 3.4, "'": 3.6, "’": 3.6, ".": 3.6, ",": 3.6, ":": 3.6, "!": 4, "(": 4.8, ")": 4.8,
};
const largeurDuTexte = (t: string): number =>
  [...t.normalize("NFD")].reduce((s, c) => s + (/\p{Mn}/u.test(c) ? 0 : (LETTRES[c] ?? (/[A-Z]/.test(c) ? 9 : /\p{Extended_Pictographic}/u.test(c) ? 18 : 7.8))), 0);
/** Le braille vide, que Discord garde aux bouts d'un nom, puis des espaces de plus en plus fines. */
const BRAILLE = String.fromCharCode(0x2800);
const LARGEUR_DU_BRAILLE = 9.2;
const FINE = String.fromCharCode(0x2006);
const ESPACES: readonly [string, number][] = [
  [String.fromCharCode(0x2002), 7],
  [String.fromCharCode(0x2004), 4.7],
  [FINE, 2.3],
];
/** La ligne de boutons d'un message, sur ordinateur, moins les écarts et les bords de chaque bouton. */
const LIGNE = 520;
const BORDS = 40;

/** Des boutons de la même largeur (demande du pilote, 31 décembre 2026) : des espaces invisibles des deux côtés du plus court. */
export function memeLargeur(boutons: readonly Loose[]): Loose[] {
  const larges = boutons.map((b) => largeurDuTexte(String(b["label"] ?? "")) + (b["emoji"] ? 24 : 0));
  const plein = Math.max(...larges);
  const place = LIGNE / boutons.length - BORDS;
  const deux = 2 * LARGEUR_DU_BRAILLE;
  // Un écart trop petit pour un braille de chaque côté : tous les boutons s'élargissent un peu, le plus long aussi.
  const serre = plein + deux <= place && larges.some((l) => plein - l > 2 && plein - l < deux);
  const voulu = serre ? plein + deux : Math.min(plein, place);
  return boutons.map((b, i) => {
    let reste = voulu - larges[i]! - deux;
    if (reste < -0.01) return b;
    let marge = BRAILLE;
    for (const [espace, large] of ESPACES)
      while (reste >= 2 * large) {
        marge += espace;
        reste -= 2 * large;
      }
    return { ...b, label: `${marge}${String(b["label"])}${reste > 1.2 ? FINE : ""}${[...marge].reverse().join("")}` };
  });
}

/* ---------- Une page ---------- */

export type Bloc =
  /** `alt` : ce que lit qui ne voit pas l'image. */
  | { image: ImageAnimee; alt: string }
  /** Une image déjà publiée par le site. */
  | { adresse: string; alt: string }
  | { texte: string }
  /** Cinq boutons par rangée, de la même largeur si `egaux`. */
  | { boutons: readonly Loose[]; egaux?: boolean }
  /** Une ligne et son bouton à droite. */
  | { ligne: string; bouton: Loose }
  | { filet: true };

export interface Page {
  blocs: readonly Bloc[];
  /** Qui reçoit une notification : des joueurs, des rôles. Personne d'autre, même nommé. */
  joueurs?: readonly string[];
  roles?: readonly string[];
  /** Dans un cadre, avec cette couleur au bord. */
  cadre?: number;
  /** Arrive sans son ni pastille. */
  silence?: boolean;
}

export interface Message {
  body: Loose;
  files: DiscordFile[];
}

/** Une image déjà dessinée, tant qu'elle sert : la même part souvent dans un salon et dans la réponse au joueur. */
const DESSINEES = new WeakMap<ImageAnimee, DiscordFile["bytes"]>();

async function dessiner(image: ImageAnimee, nom: string, deps: Deps): Promise<DiscordFile | null> {
  try {
    const paysage = DESSINEES.has(image) ? null : await deps.paysage?.(image.paysage);
    if (paysage) DESSINEES.set(image, animer(image, paysage));
    const bytes = DESSINEES.get(image);
    return bytes ? { name: nom, type: "image/gif", bytes } : null;
  } catch (e) {
    deps.log(`image ${nom} : ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Écrit une page pour Discord, ses images dessinées et jointes. `prive` : un message que seul le joueur voit. */
export async function composer(page: Page, deps: Deps, o: { prive?: boolean } = {}): Promise<Message> {
  const files: DiscordFile[] = [];
  const attachments: Loose[] = [];
  const contenu: Loose[] = [];
  for (const b of page.blocs) {
    if ("image" in b) {
      const file = await dessiner(b.image, `gaulois-${files.length + 1}.gif`, deps);
      if (!file) continue;
      attachments.push({ id: files.length, filename: file.name, description: b.alt.slice(0, 1024) });
      files.push(file);
      contenu.push({ type: 12, items: [{ media: { url: `attachment://${file.name}` }, description: b.alt.slice(0, 1024) }] });
    } else if ("adresse" in b) contenu.push({ type: 12, items: [{ media: { url: b.adresse }, description: b.alt.slice(0, 1024) }] });
    else if ("texte" in b) contenu.push({ type: 10, content: b.texte });
    else if ("boutons" in b) for (let i = 0; i < b.boutons.length; i += 5) contenu.push({ type: 1, components: b.egaux ? memeLargeur(b.boutons.slice(i, i + 5)) : b.boutons.slice(i, i + 5) });
    else if ("ligne" in b) contenu.push({ type: 9, components: [{ type: 10, content: b.ligne }], accessory: b.bouton });
    else contenu.push({ type: 14, divider: true, spacing: 1 });
  }
  return {
    body: {
      flags: COMPONENTS_V2 | (o.prive ? EPHEMERE : 0) | (page.silence ? SANS_NOTIFICATION : 0),
      components: page.cadre === undefined ? contenu : [{ type: 17, accent_color: page.cadre, components: contenu }],
      attachments,
      allowed_mentions: { parse: [], users: [...new Set(page.joueurs ?? [])].slice(0, 100), roles: [...new Set(page.roles ?? [])].slice(0, 100) },
    },
    files,
  };
}

const passe = (r: DiscordReply | null): boolean => r !== null && r.status >= 200 && r.status < 300;
/** Pour modifier un message : Discord n'accepte pas d'y changer l'arrivée silencieuse ni qui le voit. */
const pourModifier = ({ body, files }: Message): { body: Loose; files: DiscordFile[]; timeoutMs: number } => ({ body: { ...body, flags: COMPONENTS_V2 }, files, timeoutMs: DELAI_D_ENVOI_MS });

/** Poste une page dans un salon, ou un message déjà composé, pour n'en dessiner qu'un quand il part à plusieurs. Son numéro, ou `null`. */
export async function poster(salon: string, page: Page | Message, deps: Deps): Promise<string | null> {
  const m = "body" in page ? page : await composer(page, deps);
  const r = await deps.discord("POST", `/channels/${salon}/messages`, { body: m.body, files: m.files, timeoutMs: DELAI_D_ENVOI_MS });
  const numero = passe(r) ? record(r?.body)?.["id"] : null;
  return typeof numero === "string" ? numero : null;
}

/** Remplace un message du robot. « parti » : il a été effacé ; « rate » : Discord n'a pas pu, à refaire. */
export async function modifier(salon: string, message: string, page: Page, deps: Deps): Promise<"ok" | "parti" | "rate"> {
  const r = await deps.discord("PATCH", `/channels/${salon}/messages/${message}`, pourModifier(await composer(page, deps)));
  return passe(r) ? "ok" : r?.status === 404 ? "parti" : "rate";
}

/** Un message privé au joueur. `false` s'il les refuse, ou si Discord ne répond pas. */
export async function ecrireEnPrive(joueur: string, page: Page | Message, deps: Deps): Promise<boolean> {
  const salon = record((await deps.discord("POST", "/users/@me/channels", { body: { recipient_id: joueur } }))?.body)?.["id"];
  return typeof salon === "string" && (await poster(salon, page, deps)) !== null;
}

/* ---------- Un clic ---------- */

/** Qui a cliqué ou rempli une fenêtre, relu dans l'interaction signée par Discord. */
export interface Clic {
  /** Le numéro du bouton ou de la fenêtre. */
  id: string;
  /** Le numéro de ce clic, unique : la clé d'une action qui ne doit se faire qu'une fois. */
  cle: string;
  joueur: string;
  /** Son nom sur ce serveur. */
  nom: string;
  roles: readonly string[];
  droits: bigint;
  /** `null` dans un message privé. */
  guilde: string | null;
  salon: string | null;
  message: string | null;
  application: string;
  jeton: string;
  /** Ce qui a été choisi ou écrit : les valeurs d'un menu, ou les champs d'une fenêtre. */
  valeurs: readonly string[];
  /** Les rôles des membres choisis dans un menu ou une fenêtre, quand Discord les donne. */
  choisis: Readonly<Record<string, readonly string[]>>;
  champs: Readonly<Record<string, string | readonly string[]>>;
}

/** Un nom écrit par un joueur : sans signe invisible ni changement de sens d'écriture, 32 signes au plus. */
export function nomPropre(...noms: unknown[]): string {
  for (const n of noms) {
    if (typeof n !== "string") continue;
    const propre = [...n.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")].slice(0, 32).join("").trim();
    if (propre !== "") return propre;
  }
  return "Un Gaulois";
}
/** Le nom affiché d'un membre du serveur, tel que Discord le donne. */
export const nomDuMembre = (membre: Loose | null): string => nomPropre(membre?.["nick"], record(membre?.["user"])?.["global_name"], record(membre?.["user"])?.["username"]);

function lireLesChamps(composants: unknown, champs: Record<string, string | readonly string[]>): void {
  for (const c of listeDe(composants)) {
    const id = c["custom_id"];
    if (typeof id === "string") {
      if (Array.isArray(c["values"])) champs[id] = c["values"].filter((v): v is string => typeof v === "string");
      else if (typeof c["value"] === "string") champs[id] = c["value"];
    }
    lireLesChamps(c["components"], champs);
    if (record(c["component"])) lireLesChamps([c["component"]], champs);
  }
}

/** `null` : une interaction sans la forme attendue, ou d'un robot. */
export function lireLeClic(interaction: Loose): Clic | null {
  const data = record(interaction["data"]);
  const membre = record(interaction["member"]);
  const user = record(membre?.["user"]) ?? record(interaction["user"]);
  const texte = (v: unknown): string | null => (typeof v === "string" && SNOWFLAKE.test(v) ? v : null);
  const [joueur, cle, application] = [texte(user?.["id"]), texte(interaction["id"]), texte(interaction["application_id"])];
  const [id, jeton, droits] = [data?.["custom_id"] ?? data?.["name"], interaction["token"], membre?.["permissions"]];
  if (!joueur || !cle || !application || user?.["bot"] === true || typeof id !== "string" || typeof jeton !== "string" || jeton === "") return null;
  const champs: Record<string, string | readonly string[]> = {};
  lireLesChamps(data?.["components"], champs);
  const textes = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return {
    id,
    cle,
    joueur,
    nom: membre ? nomDuMembre(membre) : nomPropre(user?.["global_name"], user?.["username"]),
    roles: textes(membre?.["roles"]),
    droits: typeof droits === "string" && /^[0-9]{1,30}$/.test(droits) ? BigInt(droits) : 0n,
    guilde: texte(interaction["guild_id"]),
    salon: texte(interaction["channel_id"]),
    message: texte(record(interaction["message"])?.["id"]),
    application,
    jeton,
    valeurs: textes(data?.["values"]),
    champs,
    choisis: Object.fromEntries(Object.entries(record(record(data?.["resolved"])?.["members"]) ?? {}).flatMap(([qui, m]) => (Array.isArray(record(m)?.["roles"]) ? [[qui, textes(record(m)!["roles"])]] : []))),
  };
}

/** Les options d'une commande « / », telles que Discord les envoie. */
export const optionsDe = (interaction: Loose): Loose[] => listeDe(record(interaction["data"])?.["options"]);

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });

/** Un mot pour lui seul, tout de suite : seulement pour un refus, une réponse a son image. */
export const direSeul = (texte: string): Response => json({ type: 4, data: { content: texte, flags: EPHEMERE, allowed_mentions: { parse: [] } } });

/** Ouvre une fenêtre à remplir. À faire dans les trois secondes, sans attente avant. */
export const ouvrirFenetre = (id: string, titre: string, components: readonly Loose[]): Response => json({ type: 9, data: { custom_id: id, title: [...titre].slice(0, 45).join(""), components } });

/** Remplace la réponse d'attente d'une interaction. `hook` : son adresse chez Discord ; `quoi` commence la ligne du journal. */
export async function remplacerLaReponse(hook: string, quoi: string, message: Message, deps: Deps): Promise<void> {
  const chemin = `${hook}/messages/@original`;
  const call = pourModifier(message);
  let fait = await deps.webhook("PATCH", chemin, call);
  // Discord ne connaissait pas encore la réponse d'attente, ou n'a pas répondu : une seconde fois, une seconde plus tard.
  if (!fait || fait.status === 404 || fait.status >= 500) {
    await deps.sleep(1000);
    fait = await deps.webhook("PATCH", chemin, call);
  }
  if (!passe(fait)) deps.log(`${quoi} : la réponse n'a pas pu être remplacée (${fait ? fait.status : "Discord ne répond pas"})`);
}
const hookDe = (clic: Clic): string => `/webhooks/${clic.application}/${encodeURIComponent(clic.jeton)}`;
/** Le début d'un numéro de bouton, pour le journal : jamais ce qui suit, où peut être un joueur. */
const debutDe = (clic: Clic): string => `« ${clic.id.split(":").slice(0, 2).join(":")} »`;

/** Un message de plus, pour lui seul, après la première réponse. */
export async function ajouterPourLui(clic: Clic, page: Page, deps: Deps): Promise<boolean> {
  const m = await composer(page, deps, { prive: true });
  return passe(await deps.webhook("POST", hookDe(clic), { body: m.body, files: m.files, timeoutMs: DELAI_D_ENVOI_MS }));
}

export const PANNE: Page = { blocs: [{ texte: "Ça n'a pas marché, et rien n'a changé. Réessaie dans un moment." }] };

/** Au-delà de trois secondes, Discord a déjà affiché un échec : mieux vaut ne rien faire en silence. */
export const tropTard = (sentAt: number, deps: Deps): boolean => deps.nowSeconds() - sentAt >= 4;

/**
 * Répond à un clic : Discord attend d'abord (trois secondes ne suffisent pas pour tout faire), puis la page arrive.
 * « seul » : un nouveau message que le joueur est seul à voir ; « place » : elle remplace le message qui porte le bouton.
 * `faire` rend `null` quand le message du bouton ne doit pas changer.
 */
export function repondre(clic: Clic, ou: "seul" | "place", faire: () => Promise<Page | null>, deps: Deps): Response {
  deps.background(
    faire()
      .catch((e: unknown) => {
        deps.log(`${debutDe(clic)} : ${e instanceof Error ? e.message : String(e)}`);
        return ou === "seul" ? PANNE : null;
      })
      .then(async (page) => (page ? remplacerLaReponse(hookDe(clic), debutDe(clic), await composer(page, deps), deps) : undefined)),
  );
  return json(ou === "seul" ? { type: 5, data: { flags: EPHEMERE } } : { type: 6 });
}

/* ---------- Les Gaulois et les panneaux ---------- */

/** Les Gaulois de ces joueurs, par identifiant Discord ; absent : il n'en a pas, ou la base ne répond pas. */
export async function gauloisDe(joueurs: readonly string[], deps: Deps): Promise<Map<string, Dessin>> {
  const ids = [...new Set(joueurs)].filter((j) => SNOWFLAKE.test(j)).slice(0, 100);
  if (ids.length === 0) return new Map();
  const tenues = record((await deps.rpc("discord_gaulois_de", { p_discord_ids: ids }).catch(() => null))?.["gaulois"]) ?? {};
  return new Map(
    Object.entries(tenues).flatMap(([id, t]) => {
      const tenue = lireTenue(t);
      return tenue ? [[id, gaulois(tenue)] as const] : [];
    }),
  );
}
export const gauloisDUn = async (joueur: string, deps: Deps): Promise<Dessin | null> => (await gauloisDe([joueur], deps)).get(joueur) ?? null;

/** Les panneaux que le robot garde à jour, chacun dans un salon. */
export type CleDePanneau = "roles" | "tickets" | "boosters" | "opl" | "classement" | "vocaux" | "panel";
export interface Panneau {
  salon: string;
  message: string;
}
export async function lirePanneau(cle: CleDePanneau, deps: Deps): Promise<Panneau | null> {
  const r = await deps.rpc("salons_panneau", { p_cle: cle });
  const [salon, message] = [r?.["salon"], r?.["message"]];
  return typeof salon === "string" && typeof message === "string" ? { salon, message } : null;
}

/**
 * Pose un panneau dans un salon, ou remet à jour celui qui y est déjà. L'ancien, ailleurs, s'efface : deux panneaux embrouillent.
 * `enBas` : il est déjà là, mais des messages l'ont caché. Il repart sans notifier, puis l'ancien s'efface.
 */
export async function poserPanneau(cle: CleDePanneau, salon: string, page: Page, deps: Deps, enBas = false): Promise<boolean> {
  const ancien = await lirePanneau(cle, deps);
  if (ancien?.salon === salon && !enBas) {
    const fait = await modifier(salon, ancien.message, page, deps);
    if (fait !== "parti") return fait === "ok";
  }
  const message = await poster(salon, enBas ? { ...page, silence: true } : page, deps);
  if (!message) return false;
  const note = await deps.rpc("salons_panneau_noter", { p_cle: cle, p_salon: salon, p_message: message });
  // Pas noté, il redescendrait encore à chaque passage, et l'ancien resterait le seul connu : c'est le neuf qui s'en va.
  if (enBas && note?.["ok"] !== true && (await lirePanneau(cle, deps))?.message !== message) {
    await deps.discord("DELETE", `/channels/${salon}/messages/${message}`);
    return false;
  }
  if (ancien && (enBas || ancien.salon !== salon)) await deps.discord("DELETE", `/channels/${ancien.salon}/messages/${ancien.message}`);
  await effacerLesAnciens(cle, salon, message, deps);
  return true;
}
/** Un autre panneau du même genre dans ce salon ferait double emploi : posé par /roles ou /boosters, ou jamais noté parce que la réponse de Discord s'est perdue. */
async function effacerLesAnciens(cle: CleDePanneau, salon: string, neuf: string, deps: Deps): Promise<void> {
  const lus = await deps.discord("GET", `/channels/${salon}/messages?limit=50`);
  const boutons = `"custom_id":"${cle}:`;
  for (const m of listeDe(lus?.status === 200 ? lus.body : null))
    if (typeof m["id"] === "string" && m["id"] !== neuf && record(m["author"])?.["id"] === deps.botId && JSON.stringify(m["components"] ?? []).includes(boutons)) await deps.discord("DELETE", `/channels/${salon}/messages/${m["id"]}`);
}

/** Remet un panneau à jour là où il est. `false` : il n'est posé nulle part, ou Discord n'a pas pu. */
export async function rafraichirPanneau(cle: CleDePanneau, page: Page, deps: Deps): Promise<boolean> {
  const p = await lirePanneau(cle, deps);
  return p !== null && (await modifier(p.salon, p.message, page, deps)) === "ok";
}

/* ---------- Les lieux ---------- */

/**
 * Les salons que le robot emploie, notés par /ranger (`salons_lieux`) : jamais par leur nom, que l'équipe peut changer.
 * general (💬 général), rapport (gal-rapport), nouveaux, roles, tickets, boosters, classement, creer
 * (créer-ton-vocal), vocaux (la catégorie des vocaux), event (Vocal EVENT), panel (le salon du Panel Staff), panel_categorie, opl.
 */
export type Lieu = "general" | "rapport" | "nouveaux" | "roles" | "tickets" | "boosters" | "classement" | "creer" | "vocaux" | "event" | "panel" | "panel_categorie" | "opl";
export async function lireLesLieux(deps: Deps): Promise<Partial<Record<Lieu, string>>> {
  const lieux = record((await deps.rpc("salons_lieux", {}))?.["lieux"]) ?? {};
  return Object.fromEntries(Object.entries(lieux).filter(([, salon]) => typeof salon === "string" && SNOWFLAKE.test(salon))) as Partial<Record<Lieu, string>>;
}
