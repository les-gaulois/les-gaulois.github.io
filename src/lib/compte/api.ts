/**
 * Le seul point de contact entre le navigateur et le serveur de connexion (Supabase) : ses fonctions SQL, le dépôt d'une
 * image des messages Discord, la fonction serveur de la connexion par code (`signInWithCode`) et le compte des visites
 * (`noteSiteVisit`).
 * Le code de Supabase n'est chargé que pour un visiteur qui a une session ou qui ouvre une page de compte.
 * Rien de ce qui s'affiche ici ne protège quoi que ce soit : chaque fonction du serveur
 * revérifie l'appelant. Masquer un bouton n'est qu'une politesse.
 */
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { errorMessage } from "./errors";
import { setPlayerView } from "./vue-joueur";
import type { AdversairesDuDuel, ContreQui, EtatDuDuel, MainDuDuel, MainEnregistree, PartieRendue } from "../village/contrat-duel";
import type { EtatDesSalles } from "../village/contrat-salles";
import type { EtatDeLaTable } from "../village/contrat-grande-table";
import type { Geste } from "../village/casino/grande-table";
import type { ChefJoue, DecksDeLaMain, EtatDeLaMain, NiveauDeLaMain, NumeroDePaquet, PaquetsDeLaMain, PartieDeLaMainRendue, ReserveEchangee } from "../village/contrat-main";
import type { GainsDeLaMain, PartieDuBossRendue } from "../village/contrat-main-boss";
import type { EtatDesSallesDeLaMain } from "../village/contrat-main-salles";
import type {
  CoupDeLaCourse, CoupDeLaMachine, ForgeDeLaMachine, CoupDeLaPalissade, CoupDeLaRoue, CoupDesDes, CoupDuVingtEtUn, EtatDuCasino, LectureDuVingtEtUn, MisesDeLaCourse, MisesDeLaRoue, MisesDesDes,
  ReponseDuVingtEtUn, CoupDuPoker, DonneDuPoker, TableDeLaPalissade,
} from "../village/contrat-casino";

export const SUPABASE_URL = (import.meta.env.PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
export const SUPABASE_KEY = import.meta.env.PUBLIC_SUPABASE_KEY ?? "";
/** Sans ces deux réglages, le site reste entièrement statique et la connexion n'apparaît pas. */
export const AUTH_ENABLED = SUPABASE_URL !== "" && SUPABASE_KEY !== "";

/** Là où la session est gardée dans le navigateur. Ce nom date de l'ancien jeu : le changer déconnecterait tout le monde. */
export const SESSION_KEY = "gal-conquete-session";

export const basePath = (): string => import.meta.env.BASE_URL.replace(/\/$/, "");

/** Le brouillon des messages Discord de la Direction, gardé dans ce navigateur : effacé à la déconnexion. */
export const MESSAGE_DRAFT_KEY = "gal-direction-message";

/**
 * Le carnet des touchers de la place du village, effacé à la déconnexion lui aussi. La place et le toucher des Gaulois ont
 * été retirés le 15 novembre 2026 avec le monde du village : la clé reste, pour vider ce carnet chez qui l'a encore.
 */
export const VILLAGE_TOUCHER_KEY = "gal-village-toucher";

function forgetDrafts(): void {
  try {
    localStorage.removeItem(MESSAGE_DRAFT_KEY);
    localStorage.removeItem(VILLAGE_TOUCHER_KEY);
  } catch {
    // Stockage refusé : il n'y a rien à effacer.
  }
}

/** Une session est peut-être ouverte ici. Sinon, inutile de télécharger Supabase : il n'y a personne à reconnaître. */
export function mayHaveSession(): boolean {
  try {
    // Au retour de Discord, la session n'est pas encore enregistrée : seul le code de l'adresse l'annonce.
    return localStorage.getItem(SESSION_KEY) !== null || new URLSearchParams(location.search).has("code");
  } catch {
    return false;
  }
}

export class ServerError extends Error {
  constructor(readonly code: string) {
    super(errorMessage(code));
  }
}

let client: Promise<SupabaseClient> | null = null;

export function supabase(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) => {
    const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: SESSION_KEY },
    });
    // Session fermée ou perdue (jeton révoqué, déconnexion ailleurs) : la vue joueur n'a plus de compte à montrer.
    sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setPlayerView(false);
        forgetDrafts();
      }
    });
    return sb;
  });
  return client;
}

/** Appelle une fonction du serveur. Lève une ServerError au message en français si elle refuse. */
/**
 * Le nom de l'annonce du solde : le serveur vient de donner la bourse du compte (`solde`, dans sa réponse ou dans un de ses
 * blocs), et la page le fait savoir. Le bandeau de « Mon Gaulois » le suit ainsi sans relire le serveur, quel que soit
 * l'onglet qui a acheté, gravé ou ouvert. Rien n'est calculé ici : c'est le nombre du serveur, tel quel.
 */
export const SOLDE_ANNONCE = "gal:solde";

/**
 * Le solde que porte une réponse du serveur : son champ `solde`, ou celui d'un de ses blocs de premier niveau (la forge
 * le range dans `forge`), s'il est un entier positif ou nul ; `null` sinon. Les listes sont écartées : une ligne d'une
 * liste n'est pas la bourse du compte.
 */
export function soldeDeLaReponse(reponse: unknown): number | null {
  if (reponse === null || typeof reponse !== "object" || Array.isArray(reponse)) return null;
  const blocs = [reponse, ...Object.values(reponse).filter((v) => v !== null && typeof v === "object" && !Array.isArray(v))] as Record<string, unknown>[];
  const solde = blocs.map((b) => b["solde"]).find((v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0);
  return typeof solde === "number" ? solde : null;
}

function annoncerLeSolde(reponse: unknown): void {
  if (typeof window === "undefined") return;
  const solde = soldeDeLaReponse(reponse);
  if (solde !== null) window.dispatchEvent(new CustomEvent(SOLDE_ANNONCE, { detail: { solde } }));
}

export async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const sb = await supabase();
  let response: Awaited<ReturnType<SupabaseClient["rpc"]>>;
  try {
    response = await sb.rpc(fn, args);
  } catch {
    throw new ServerError("network");
  }
  const { data, error } = response;
  if (error) throw new ServerError(error.code === "42501" ? "not_signed_in" : "network");
  const result = data as ({ ok?: boolean; error?: string } & T) | null;
  if (result?.ok === false) throw new ServerError(result.error ?? "network");
  annoncerLeSolde(result);
  return result as T;
}

/** L'espace public des images des messages Discord (migration `20261111000600_messages_discord.sql`). */
const DISCORD_IMAGES = "discord-images";

/** Le refus du stockage, ramené à un code de `errors.ts`. */
export function uploadErrorCode(error: { status?: number | undefined; statusCode?: string | undefined; message?: string }): string {
  const status = error.status ?? Number(error.statusCode);
  const message = error.message ?? "";
  if (status === 401) return "not_signed_in";
  if (status === 413 || /maximum allowed size|too large/i.test(message)) return "image_too_large";
  if (status === 415 || /mime type/i.test(message)) return "invalid_image";
  if (status === 403 || /row-level security|unauthorized/i.test(message)) return "forbidden";
  return "image_upload_failed";
}

/**
 * Dépose une image d'un message Discord et rend son adresse publique : Discord ne lit une image d'embed qu'à une adresse.
 * Le seul envoi de fichier du site. Le serveur décide, comme pour les fonctions : la règle d'accès du stockage ne laisse
 * déposer que les admins et le fondateur, sous un nom tiré au sort, et l'espace refuse ce qui n'est pas une image PNG,
 * JPEG, GIF ou WebP de 8 Mo au plus.
 */
export async function uploadDiscordImage(file: Blob, extension: string): Promise<string> {
  const sb = await supabase();
  const bucket = sb.storage.from(DISCORD_IMAGES);
  const path = `${crypto.randomUUID()}.${extension}`;
  let result: Awaited<ReturnType<typeof bucket.upload>>;
  try {
    result = await bucket.upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  } catch {
    throw new ServerError("network");
  }
  if (result.error) throw new ServerError(uploadErrorCode(result.error));
  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function getSession(): Promise<Session | null> {
  const sb = await supabase();
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function signInWithDiscord(returnPath: string): Promise<void> {
  const sb = await supabase();
  const { error } = await sb.auth.signInWithOAuth({
    provider: "discord",
    options: { redirectTo: `${location.origin}${basePath()}${returnPath}` },
  });
  if (error) throw new ServerError("network");
}

export { CODE_LOGIN_OPEN } from "./connexion-code";

/**
 * Le second chemin du navigateur vers le serveur, à côté des fonctions SQL : la fonction `code-discord` vérifie le code et
 * rend de quoi ouvrir la session, que Supabase échange ensuite contre la session elle-même. Le serveur décide de tout : un
 * code faux, usé ou de plus de cinq minutes est refusé là-bas.
 */
export async function signInWithCode(code: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/code-discord/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
  } catch {
    throw new ServerError("code_unavailable");
  }
  let result: { ok?: unknown; error?: unknown; token_hash?: unknown } | null;
  try {
    result = (await response.json()) as typeof result;
  } catch {
    result = null;
  }
  if (result?.ok !== true || typeof result.token_hash !== "string") {
    throw new ServerError(typeof result?.error === "string" ? result.error : "code_unavailable");
  }
  // Le lien vient d'être créé pour ce compte : s'il est refusé, la panne est chez le serveur, pas dans le code tapé.
  const sb = await supabase();
  const { error } = await sb.auth.verifyOtp({ token_hash: result.token_hash, type: "magiclink" });
  if (error) throw new ServerError("code_unavailable");
}

/**
 * Le troisième chemin vers le serveur : le compte des visites (`src/scripts/visite.ts`). Un simple `fetch`, pour ne pas
 * charger le code de Supabase sur chaque page. Il ne fait qu'ajouter aux totaux ; le serveur vérifie et range tout
 * (`note_site_visit`, migration `20261113001500_activite_du_site.sql`). Un échec ne se voit pas : le compteur ne doit
 * jamais gêner la visite.
 */
export function noteSiteVisit(payload: string): void {
  fetch(`${SUPABASE_URL}/rest/v1/rpc/note_site_visit`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  }).catch(() => undefined);
}

/**
 * Qui est en vocal sur le Discord du clan (`get_vocaux`, ouverte aux visiteurs ; à lire avec `lireVocaux` de `src/lib/vocaux.ts`),
 * sans charger le code de Supabase. `null` : le serveur ne répond pas.
 */
export async function lireLesVocaux(): Promise<unknown> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_vocaux`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: "{}",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return res.ok ? ((await res.json()) as unknown) : null;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  // Le prochain compte ouvert dans ce navigateur repart de la vue normale, sans le brouillon d'un autre.
  setPlayerView(false);
  forgetDrafts();
  const sb = await supabase();
  await sb.auth.signOut();
}

/**
 * Le duel des Gaulois, « Coup pour coup » (migration `20261122000100_duel_des_gaulois`, formes des réponses :
 * `src/lib/village/contrat-duel.ts`). Le serveur décide de tout : il garde les mains, choisit la carte de la machine sans
 * voir la tienne et résout chaque manche. Un refus devient une `ServerError` dont le code est dans `REFUS_DU_DUEL`.
 */
export const duel = {
  /** Tout l'écran du duel. */
  etat: (): Promise<EtatDuDuel> => call<EtatDuDuel>("get_mon_duel"),
  /** La main de défense, que la machine joue quand un autre membre te défie. */
  enregistrerMain: (main: MainDuDuel): Promise<MainEnregistree> => call<MainEnregistree>("enregistrer_main_duel", { p_main: main }),
  /** Les Gaulois qu'on peut défier. */
  adversaires: (): Promise<AdversairesDuDuel> => call<AdversairesDuDuel>("get_adversaires_duel"),
  /** Un duel contre la main de défense d'un membre (sa clé) ou contre le boss du jour (sans clé), avec ta main. */
  commencer: (contre: ContreQui, cle: string | null, main: MainDuDuel): Promise<PartieRendue> => call<PartieRendue>("commencer_duel", { p_contre: contre, p_cle: cle, p_main: main }),
  /** Pose ta carte (de 0 à 4) pour la manche `manche` ; la réponse dit la carte de la machine et la partie après la manche. */
  jouerManche: (partie: number, manche: number, carte: number): Promise<PartieRendue> => call<PartieRendue>("jouer_manche_duel", { p_partie: partie, p_manche: manche, p_carte: carte }),
  /** Abandonne la partie : elle est perdue. */
  abandonner: (partie: number): Promise<PartieRendue> => call<PartieRendue>("abandonner_duel", { p_partie: partie }),
};

/**
 * « La main de Gaulois », le nouveau duel de cartes (migration `20261128002000_main_de_gaulois`, formes des réponses :
 * `src/lib/village/contrat-main.ts`). Le serveur tire la graine, garde la main, la pioche et la pose de la machine, et ne
 * montre que combien elle a jeté et posé. Les cartes se désignent par leur place dans le paquet. Un refus devient une
 * `ServerError` dont le code est dans `REFUS_DE_LA_MAIN`.
 */
export const mainDeGaulois = {
  /** Tout l'écran : collection, familiers, paquets, partie en cours et dernière partie. */
  etat: (): Promise<EtatDeLaMain> => call<EtatDeLaMain>("get_main_gaulois"),
  /** Enregistre un des trois paquets (de 20 à 30 objets) et son familier (null : aucun). */
  enregistrerPaquet: (numero: NumeroDePaquet, cartes: readonly string[], familier: string | null): Promise<PaquetsDeLaMain> =>
    call<PaquetsDeLaMain>("enregistrer_paquet_main_gaulois", { p_numero: numero, p_cartes: cartes, p_familier: familier }),
  /** Fait d'un paquet enregistré le paquet de défense. */
  choisirDefense: (numero: NumeroDePaquet): Promise<PaquetsDeLaMain> => call<PaquetsDeLaMain>("choisir_defense_main_gaulois", { p_numero: numero }),
  /** Une partie contre la machine, avec le paquet de départ (0) ou un paquet enregistré. */
  commencer: (niveau: NiveauDeLaMain, numero: 0 | NumeroDePaquet): Promise<PartieDeLaMainRendue> =>
    call<PartieDeLaMainRendue>("commencer_main_gaulois", { p_niveau: niveau, p_numero: numero }),
  /** Ta défausse de la manche `manche` : les places de 1 à 3 cartes de ta main. */
  defausser: (partie: number, manche: number, places: readonly number[]): Promise<PartieDeLaMainRendue> =>
    call<PartieDeLaMainRendue>("defausser_main_gaulois", { p_partie: partie, p_manche: manche, p_places: places }),
  /** Ta pose de la manche `manche` : les places des cartes posées ; la réponse dit la manche jouée et la suite. */
  poser: (partie: number, manche: number, places: readonly number[]): Promise<PartieDeLaMainRendue> =>
    call<PartieDeLaMainRendue>("poser_main_gaulois", { p_partie: partie, p_manche: manche, p_places: places }),
  /** Abandonne la partie : elle est perdue. */
  abandonner: (partie: number): Promise<PartieDeLaMainRendue> => call<PartieDeLaMainRendue>("abandonner_main_gaulois", { p_partie: partie }),
  /** Version 3 : le deck du paquet `numero` (0 : celui de départ) : sa doctrine, son chef, sa fétiche (null : aucune) et sa réserve. */
  reglerDeck: (numero: 0 | NumeroDePaquet, doctrine: number, chef: number, fetiche: string | null, reserve: readonly string[]): Promise<DecksDeLaMain> =>
    call<DecksDeLaMain>("regler_deck_main_gaulois", { p_numero: numero, p_doctrine: doctrine, p_chef: chef, p_fetiche: fetiche, p_reserve: reserve }),
  /** Ton chef à cette manche : la relance pioche tout de suite ; un autre chef se prépare pour la pose, ou se retire. */
  jouerChef: (partie: number, manche: number): Promise<ChefJoue> => call<ChefJoue>("jouer_chef_main_gaulois", { p_partie: partie, p_manche: manche }),
  /** Ta réserve, une fois par duel : la carte de ta main à la place `place` contre la carte de rang `k` de ta réserve. */
  echangerReserve: (partie: number, manche: number, place: number, k: number): Promise<ReserveEchangee> =>
    call<ReserveEchangee>("echanger_reserve_main_gaulois", { p_partie: partie, p_manche: manche, p_place: place, p_k: k }),
};

/**
 * Le boss du jour et les gains de « La main de Gaulois » (migration `20261129002000_main_de_gaulois_boss`, formes des
 * réponses : `src/lib/village/contrat-main-boss.ts`). Une partie contre le boss se joue ensuite par `mainDeGaulois`.
 */
export const mainDeGauloisBoss = {
  /** Le boss du jour, les adversaires déjà affrontés aujourd'hui et les pas qu'il reste à gagner. */
  gains: (): Promise<GainsDeLaMain> => call<GainsDeLaMain>("get_boss_main_gaulois"),
  /** Une partie contre le boss du jour, avec le paquet de départ (0) ou un paquet enregistré. */
  commencer: (numero: 0 | NumeroDePaquet): Promise<PartieDuBossRendue> => call<PartieDuBossRendue>("commencer_boss_main_gaulois", { p_numero: numero }),
};

/**
 * Les salles en direct de « La main de Gaulois » (migration `20261129001000_main_de_gaulois_salles`, formes des réponses :
 * `src/lib/village/contrat-main-salles.ts`). Le serveur apparie, garde la main et la pose de chacun, compte le temps et
 * résout chaque manche ; chaque appel rend l'état entier, que l'écran relit environ chaque seconde.
 */
export const sallesDeLaMain = {
  /** Tout l'écran des salles ; donne aussi des nouvelles de qui attend. */
  etat: (): Promise<EtatDesSallesDeLaMain> => call<EtatDesSallesDeLaMain>("get_salles_main_gaulois"),
  /** Entre dans la salle `mise` (0 : sans mise) avec le paquet `numero` (0 : le paquet de départ) : rejoint le premier qui attend, ou attend. */
  entrer: (mise: number, numero: 0 | NumeroDePaquet): Promise<EtatDesSallesDeLaMain> =>
    call<EtatDesSallesDeLaMain>("entrer_salle_main_gaulois", { p_mise: mise, p_numero: numero }),
  /** Ta défausse de la manche : les places de 1 à 3 cartes de ta main, avant de poser. */
  defausser: (match: number, manche: number, places: readonly number[]): Promise<EtatDesSallesDeLaMain> =>
    call<EtatDesSallesDeLaMain>("defausser_salle_main_gaulois", { p_match: match, p_manche: manche, p_places: places }),
  /** Ta pose de la manche, face cachée : elle reste cachée jusqu'à ce que l'autre pose. */
  poser: (match: number, manche: number, places: readonly number[]): Promise<EtatDesSallesDeLaMain> =>
    call<EtatDesSallesDeLaMain>("poser_salle_main_gaulois", { p_match: match, p_manche: manche, p_places: places }),
  /**
   * Ton chef, avant ta pose (migration 20261130005000_main_de_gaulois_salles_deck) : la relance pioche tout de suite ; un
   * autre chef se prépare pour la pose de la manche, ou se retire. Une fois par match.
   */
  jouerChef: (match: number, manche: number): Promise<EtatDesSallesDeLaMain> =>
    call<EtatDesSallesDeLaMain>("jouer_chef_salle_main_gaulois", { p_match: match, p_manche: manche }),
  /** Ta réserve, une fois par match : la carte de ta main à la place `place` contre la carte `k` (0 à 2) de ta réserve. */
  echangerReserve: (match: number, manche: number, place: number, k: number): Promise<EtatDesSallesDeLaMain> =>
    call<EtatDesSallesDeLaMain>("echanger_reserve_salle_main_gaulois", { p_match: match, p_manche: manche, p_place: place, p_k: k }),
  /** Quitte ta salle ; avec `match`, quitte aussi ce match (il est perdu). */
  quitter: (match: number | null = null): Promise<EtatDesSallesDeLaMain> => call<EtatDesSallesDeLaMain>("quitter_salle_main_gaulois", { p_match: match }),
  /**
   * Les matchs en cours, pour les regarder (migration 20261129004000_main_de_gaulois_direct ; formes dans
   * `src/lib/village/contrat-main-direct.ts`, que l'écran relit). Le serveur ne rend jamais une main ni une pose cachée.
   */
  enDirect: (): Promise<unknown> => call<unknown>("get_matchs_en_direct_main_gaulois"),
  /** Un match vu de côté, relu chaque seconde pendant qu'on le regarde. */
  regarder: (match: number): Promise<unknown> => call<unknown>("regarder_match_main_gaulois", { p_match: match }),
};

/**
 * Les salles en direct du duel, avec mise (migration `20261122001000_duel_salles_en_direct`, formes des réponses :
 * `src/lib/village/contrat-salles.ts`). Le serveur apparie, garde les mises et la carte posée de chacun, compte le temps et
 * résout chaque manche. Chaque appel rend l'état entier ; l'écran le relit environ chaque seconde. Un refus devient une
 * `ServerError` dont le code est dans `REFUS_DES_SALLES` (ou ceux du duel).
 */
export const salles = {
  /** Tout l'écran des salles ; donne aussi des nouvelles de qui attend. */
  etat: (): Promise<EtatDesSalles> => call<EtatDesSalles>("get_salles_duel"),
  /** Entre dans la salle `mise` avec ta main : rejoint le premier qui attend, ou attend. */
  entrer: (mise: number, main: MainDuDuel): Promise<EtatDesSalles> => call<EtatDesSalles>("entrer_salle_duel", { p_mise: mise, p_main: main }),
  /** Pose ta carte (de 0 à 4) pour la manche `manche` du match : elle reste cachée jusqu'à ce que l'autre pose. */
  poser: (match: number, manche: number, carte: number): Promise<EtatDesSalles> => call<EtatDesSalles>("poser_carte_salle", { p_match: match, p_manche: manche, p_carte: carte }),
  /** Quitte ta salle (rien n'est perdu) ; avec `match`, quitte aussi ce match (il est perdu). */
  quitter: (match: number | null = null): Promise<EtatDesSalles> => call<EtatDesSalles>("quitter_salle_duel", { p_match: match }),
};

/**
 * « La grande table » du casino, le poker en direct entre Gaulois (migration `20261129006000_casino_grande_table` ; formes
 * des réponses : `src/lib/village/contrat-grande-table.ts`).
 * Chaque appel rend l'état entier ; l'écran le relit environ chaque seconde.
 */
export const grandeTable = {
  /** Tout l'écran de la table ; compte aussi ce compte parmi ceux qui regardent. */
  etat: (): Promise<EtatDeLaTable> => call<EtatDeLaTable>("get_grande_table"),
  /** Prend un rang dans la file d'attente de la partie suivante. */
  entrer: (): Promise<EtatDeLaTable> => call<EtatDeLaTable>("entrer_file_grande_table"),
  /** Quitte la file (rien n'est pris) ; pendant l'appel, rend la cave si elle était prise. */
  quitter: (): Promise<EtatDeLaTable> => call<EtatDeLaTable>("quitter_file_grande_table"),
  /** Appelé : « Je suis là ». Le serveur prend la cave. */
  pret: (): Promise<EtatDeLaTable> => call<EtatDeLaTable>("prendre_place_grande_table"),
  /** Un geste de la donne `donne` de la partie `partie` ; `montant` : la mise totale du tour visée pour « relancer ». */
  jouer: (partie: number, donne: number, geste: Geste, montant = 0): Promise<EtatDeLaTable> =>
    call<EtatDeLaTable>("jouer_grande_table", { p_partie: partie, p_donne: donne, p_geste: geste, p_montant: montant }),
  /** Absent (deux temps de parole manqués) : « Je reviens ». */
  revenir: (): Promise<EtatDeLaTable> => call<EtatDeLaTable>("revenir_grande_table"),
};

/** Ce qu'un coup du casino attend au plus la réponse du serveur, en millisecondes. */
export const DELAI_DU_CASINO = 20_000;
/**
 * Un appel du casino sans réponse au bout de `DELAI_DU_CASINO` devient un refus `delai` : un jeu ne reste jamais suspendu
 * à une réponse qui ne vient pas (réseau coupé, session bloquée), il rouvre ses boutons et le dit. Le serveur, lui, a pu
 * jouer le coup entre-temps : c'est lui qui fait foi, et « Vos dernières parties » comme la bourse le montrent à la
 * relecture suivante (le vingt-et-un relit sa main aussitôt).
 */
export function avecDelai<T>(p: Promise<T>, ms = DELAI_DU_CASINO): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const minuteur = setTimeout(() => ko(new ServerError("delai")), ms);
    p.then(
      (v) => {
        clearTimeout(minuteur);
        ok(v);
      },
      (e: unknown) => {
        clearTimeout(minuteur);
        ko(e);
      },
    );
  });
}

/**
 * Le casino des Gaulois (migration `20261123000100_casino_des_gaulois`, formes des réponses :
 * `src/lib/village/contrat-casino.ts`). Le serveur tire tout, d'abord, prend la mise et rend le gain ; l'écran ne fait que
 * montrer. Un refus lève une `ServerError` dont le code est dans `REFUS_DU_CASINO`. Le solde d'après un coup s'appelle
 * `solde_apres` : `call` ne l'annonce pas, l'écran le fait quand le résultat est montré.
 */
export const casino = {
  /** Tout l'écran du casino, et la main du vingt-et-un laissée ouverte. */
  etat: (): Promise<EtatDuCasino> => avecDelai(call<EtatDuCasino>("get_casino")),
  /** Un tour de roue avec les paris de la table. */
  roue: (paris: MisesDeLaRoue): Promise<CoupDeLaRoue> => avecDelai(call<CoupDeLaRoue>("jouer_roue", { p_paris: paris })),
  /** Un tirage de la machine, dans la forge choisie. */
  machine: (mise: number, forge: ForgeDeLaMachine = "vive"): Promise<CoupDeLaMachine> => avecDelai(call<CoupDeLaMachine>("jouer_machine", { p_mise: mise, p_forge: forge })),
  /** Une course avec les paris de la table : des jetons sur un ou plusieurs couloirs (`c0` à `c5`). */
  course: (paris: MisesDeLaCourse): Promise<CoupDeLaCourse> => avecDelai(call<CoupDeLaCourse>("jouer_course", { p_paris: paris })),
  /**
   * Un lâcher de statère à la palissade, sur la table `table` (la sage, celle de toujours, ou l'ardente). La table sage part
   * par l'appel d'avant (`p_mise` seul), comme le vingt-et-un sans mise à côté.
   */
  palissade: (mise: number, table: TableDeLaPalissade = "sage"): Promise<CoupDeLaPalissade> =>
    avecDelai(call<CoupDeLaPalissade>("jouer_palissade", table === "sage" ? { p_mise: mise } : { p_mise: mise, p_table: table })).then((c) => ({ ...c, table: c.table ?? "sage" })),
  /** Un lancer de dés avec les paris de la table. */
  des: (paris: MisesDesDes): Promise<CoupDesDes> => avecDelai(call<CoupDesDes>("jouer_des", { p_paris: paris })),
  /**
   * Une main du vingt-et-un commence avec la mise `mise` et `trois` statères sur « Trois cartes », la mise à côté. Sans mise à
   * côté, l'appel est celui d'avant (`p_mise` seul).
   */
  distribuer: (mise: number, trois = 0): Promise<ReponseDuVingtEtUn> =>
    avecDelai(call<ReponseDuVingtEtUn>("distribuer_vingt_et_un", trois > 0 ? { p_mise: mise, p_trois: trois } : { p_mise: mise })),
  /** Un coup sur la main `partie`, vue au tour `tour` (celui de la dernière réponse). */
  jouer: (partie: number, tour: number, coup: CoupDuVingtEtUn): Promise<ReponseDuVingtEtUn> => avecDelai(call<ReponseDuVingtEtUn>("jouer_vingt_et_un", { p_partie: partie, p_tour: tour, p_coup: coup })),
  /** La main laissée ouverte, à reprendre, ou `null`. */
  lire: (): Promise<LectureDuVingtEtUn> => avecDelai(call<LectureDuVingtEtUn>("lire_vingt_et_un")),
  /** Le poker du barde : la mise et la donne des cinq cartes (refus `main_en_cours` si une main attend). */
  distribuerPoker: (mise: number): Promise<DonneDuPoker> => avecDelai(call<DonneDuPoker>("distribuer_poker", { p_mise: mise })),
  /** Le poker du barde : les cartes gardées sur la main `partie`, le tirage, ce que rend la main. */
  jouerPoker: (partie: number, gardes: boolean[]): Promise<CoupDuPoker> => avecDelai(call<CoupDuPoker>("jouer_poker", { p_partie: partie, p_gardes: gardes })),
};

/**
 * Le tableau des duellistes et la saison du duel (migration `20261122002000_duel_tableau_et_saison`, formes des réponses :
 * `src/lib/village/contrat-tableau.ts`, qui les lit sans confiance). Le serveur classe, couronne le premier de chaque
 * semaine et partage la cagnotte de la saison ; l'écran ne fait que lire.
 */
export const tableauDuel = {
  /** Le tableau de la semaine et de la saison, la cagnotte, la dernière semaine couronnée, tes insignes. */
  etat: (): Promise<unknown> => call<unknown>("get_tableau_duel"),
  /** Tes insignes du duelliste de la semaine, pour ta carte. */
  mesInsignes: (): Promise<unknown> => call<unknown>("get_mes_insignes_duel"),
};
