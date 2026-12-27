/**
 * Les gros gains du casino sur Discord (demande du pilote, 26 novembre 2026 : « c'est dommage qu'on reçoit pas de notifs
 * pour le casino comme pour l'achat de cosmétiques ou ouverture de pochettes » ; maquette validée le même jour, règle
 * choisie : « 1 000 statères ou plus »). Après chaque coup du casino qui gagne au moins 1 000 statères, le robot poste une
 * image : le nom Discord du joueur, « 100 fois sa mise à la machine du forgeron », les statères gagnés et la mise, la vraie
 * chance du coup, et le jeu dessiné avec son vrai tirage.
 *
 * - **Ce qui est annoncé** : la file du serveur (`casino_annonces_a_envoyer`, réservée à la clé de service, migration
 *   20261126000100) donne chaque coup fini qui gagne au moins `SEUIL_DU_CASINO` statères (ce qui revient, moins la mise),
 *   joué après l'installation, jamais un essai du mode GOD, jamais le vingt-et-un (il ne gagne pas autant), le poker
 *   seulement à partir du carré (`SORTE_ANNONCEE_DU_POKER`, choix du pilote du 28 novembre 2026), d'un compte encore
 *   validé, de moins de 48 heures. Jamais chaque coup, jamais une perte, jamais un solde, aucun classement.
 * - **Rien d'inventé** : le robot refait le compte avec les règles du site (`src/lib/village/casino/`) ; un coup dont le
 *   tirage ne rend pas ce que dit le serveur, ou qui gagne moins que le seuil, est noté sans être posté (`illisible`).
 *   La chance est celle de ce rendu-là avec les mêmes paris, calculée sur toutes les issues du jeu, sans arrondi.
 * - **Où et quand** : toutes les 5 minutes, après les duels (workflow `victoires.yml`), dans le salon du casino réglé dans
 *   Direction > Discord, sinon celui des achats, sinon celui des nouvelles (`SALON_REPLI`). Cinq images au plus par passage ;
 *   la suite part au passage suivant.
 * - **Une annonce partie ne repart pas** : chaque envoi accepté par Discord est gardé par le robot (cache du workflow,
 *   `CasinoSendState`), puis noté au serveur (`noter_annonces_casino`). Si le serveur ne prend pas la note, le passage
 *   s'arrête, et le suivant ne retente que la note. Un refus de Discord n'est pas noté : le coup repart au passage suivant.
 * - **Le nom** : celui de l'annonce des achats, « @ » et le nom Discord, sinon le pseudo du clan, sinon « Gaulois n° ».
 *
 * Le message n'a pas de texte : l'image et un bouton vers « Mon Gaulois ». Le texte ne part que si l'image ne se dessine pas,
 * ou si Discord la refuse (`discord-post.ts`). L'image : `casino-image.ts`.
 */
import { z } from "zod";
import { dateLongue, heureEnMots, nomAffiche, nomDiscord } from "./achats-discord";
import { messageSur } from "./duels-discord";
import { imageMessage, postWithImage, textMessage, type LinkButton } from "./discord-post";
import type { Mentions } from "./mentions-discord";
import { fmtInt } from "./format";
import { escapeDiscord, type RenderedImage } from "./gazette-discord";
import { parseNoted, siteLink } from "./salon-discord";
import { COULOIRS, TOTAL_DES_PARTS, payerLaCourse, renduDeLaCourse } from "./village/casino/course";
import { verifierLesParis } from "./village/casino/commun";
import { IDS_DES_DES, payerLesDes } from "./village/casino/des";
import {
  FOIS_DE_LA_MACHINE,
  FOURNAISE,
  SUR_DIX_MILLE,
  SUR_MILLE_DE_LA_MACHINE,
  SYMBOLES_DES_FORGES,
  estUneForge,
  foisDeLaFournaise,
  foisDeLaForge,
  lireLaFournaise,
  lireLaLigne,
  lireLesCases,
  renduDeLaMachine,
  surDixMilleDeLaForge,
} from "./village/casino/machine";
import { CHANCES_DES_COUPES, DIXIEMES_PAR_TABLE, RANGEES, coupeDe, renduDeLaCoupe } from "./village/casino/palissade";
import { IDS_DE_LA_ROUE, payerLaRoue } from "./village/casino/roue";
import { SORTES_DU_POKER, carte as carteDuPoker, nombre as nombreDuPoker, sorteDuPoker, type CarteDuPoker } from "./village/casino/poker";
import { PARIS_DE_LA_COURSE, TABLES_DE_LA_PALISSADE, type ForgeDeLaMachine, type FournaiseDeLaMachine, type ResultatDeLaMachine } from "./village/contrat-casino";

/** Le gain d'un coup, au moins, pour qu'il soit annoncé : celui du serveur (`internal.casino_annonce_seuil`), choisi par le pilote. */
export const SEUIL_DU_CASINO = 1000;
/** Les images d'un passage : au-delà, la suite part au passage suivant. */
export const CASINO_PAR_PASSAGE = 5;
/** Au-delà, un gain n'est plus une nouvelle : le serveur ne le rend plus. */
export const TROP_ANCIEN_MS = 48 * 3_600_000;
export const CHEMIN_DU_CASINO = "/village";
export const BOUTON_DU_CASINO = "Mon Gaulois";
export const FONCTION_DU_CASINO = "casino_annonces_a_envoyer";
export const FONCTION_DE_LA_NOTE = "noter_annonces_casino";

/** Les jeux annoncés : tous ceux du casino, sauf le vingt-et-un, qui ne gagne jamais autant. */
export const JEUX_ANNONCES = ["roue", "machine", "course", "palissade", "des", "poker"] as const;

/**
 * Le poker n'est annoncé qu'à partir du carré (index dans `SORTES_DU_POKER`), et toujours avec 1 000 statères gagnés au
 * moins : le pilote, 28 novembre 2026, « Oui, dès le carré » (à 200 de mise, une couleur gagne déjà 1 000 statères, une main
 * sur quarante environ). Le serveur le dit aussi (migration 20261128000600_casino_poker_sur_discord).
 */
export const SORTE_ANNONCEE_DU_POKER = 7;
export type JeuAnnonce = (typeof JEUX_ANNONCES)[number];

/** Le nom de chaque jeu, comme dans le hall : « à la machine du forgeron » ; et ce qu'il rend en moyenne, en une phrase. */
export const JEUX: Readonly<Record<JeuAnnonce, { a: string; moyenne: string }>> = {
  roue: { a: "à la roue du charron", moyenne: "La roue rend en moyenne la mise." },
  machine: { a: "à la machine du forgeron", moyenne: "La machine rend en moyenne la mise." },
  course: { a: "à la course des familiers", moyenne: "La course rend en moyenne la mise." },
  palissade: { a: "à la palissade", moyenne: "La palissade rend en moyenne la mise." },
  des: { a: "aux dés", moyenne: "Les dés rendent en moyenne la mise." },
  poker: { a: "au poker du barde", moyenne: "Avec les cartes gardées. Le poker rend 99,5 % joué au mieux." },
};

/** Le tirage d'un coup, tel que le serveur l'a gardé, avec les paris d'une table. */
export type TirageDuCoup =
  | { jeu: "roue"; numero: number; paris: Record<string, number> }
  /**
   * La machine : `ligne`, les symboles de la ligne du milieu ; `forge`, la forge du tirage (maquette du 28 novembre 2026 ;
   * sans elle, la table d'avant, `jouer_machine(p_mise)`) ; `fournaise`, quand trois braises l'ont allumée (résultat 5).
   */
  | { jeu: "machine"; resultat: ResultatDeLaMachine; ligne: [number, number, number]; forge?: ForgeDeLaMachine; fournaise?: FournaiseDeLaMachine }
  /**
   * La course : `couloir`, le seul couloir parié par l'appel d'avant ; `paris`, les paris d'une course à un ou plusieurs
   * couloirs (`c0` à `c5`, depuis le 28 novembre 2026). L'un ou l'autre.
   */
  | { jeu: "course"; gagnant: number; couloir?: number; paris?: Record<string, number> }
  /** La palissade : `table` seulement pour l'ardente (depuis le 28 novembre 2026) ; sans elle, la sage. */
  | { jeu: "palissade"; coupe: number; table?: "ardente" }
  | { jeu: "des"; faces: [number, number]; paris: Record<string, number> }
  | { jeu: "poker"; donne: CarteDuPoker[]; gardes: boolean[]; main: CarteDuPoker[]; sorte: number };

/** Un gros gain, relu et recompté. */
export interface GrosGain {
  /** Le numéro de la partie, au serveur. */
  id: number;
  /** La fin du coup (ISO). */
  le: string;
  mise: number;
  /** Ce qui est revenu, mise comprise. */
  rendu: number;
  tirage: TirageDuCoup;
  /** Le nom de secours : le pseudo du clan, sinon « Gaulois n° ». */
  nom: string;
  /** Le nom d'utilisateur Discord, s'il est connu et se lit. */
  discord: string | null;
}

/** Les statères gagnés : ce qui revient, moins la mise. */
export const gainDe = (g: Pick<GrosGain, "mise" | "rendu">): number => g.rendu - g.mise;

/** « 100 fois », « 7,2 fois », ou « plus de 7,1 fois » quand le dixième ne tombe pas juste. */
export function foisEnMots(rendu: number, mise: number): string {
  if (rendu % mise === 0) return `${fmtInt(rendu / mise)} fois`;
  const dixiemes = Math.floor((rendu * 10) / mise);
  const ecrit = String(dixiemes / 10).replace(".", ",");
  return (rendu * 10) % mise === 0 ? `${ecrit} fois` : `plus de ${ecrit} fois`;
}

/** Le jeu du coup, comme dans le hall : « à la machine du forgeron » ; « à la palissade ardente » pour sa table ardente. */
export const aDuTirage = (t: TirageDuCoup): string => (t.jeu === "palissade" && t.table === "ardente" ? "à la palissade ardente" : JEUX[t.jeu].a);

/** Ce qui se dit avant le gain : la main au poker (« Carré, »), la fournaise à la machine (« La fournaise, », « La forge blanche, »). */
const avantLeGain = (t: TirageDuCoup): string =>
  t.jeu === "poker" ? `${SORTES_DU_POKER[t.sorte]?.nom ?? ""}, ` : t.jeu === "machine" && t.fournaise ? `${t.fournaise.blanche ? "La forge blanche" : "La fournaise"}, ` : "";

/** « 100 fois sa mise à la machine du forgeron » ; au poker, la main d'abord : « Carré, 25 fois sa mise au poker du barde ». */
export const titreDuGain = (g: Pick<GrosGain, "mise" | "rendu" | "tirage">): string => `${avantLeGain(g.tirage)}${foisEnMots(g.rendu, g.mise)} sa mise ${aDuTirage(g.tirage)}`;

const pgcd = (a: number, b: number): number => (b === 0 ? a : pgcd(b, a % b));

/**
 * La chance de ce coup : sur toutes les issues du jeu, également probables, celles qui rendent exactement autant avec les
 * mêmes paris. `sur` et `parmi` réduits : 1 sur 500 à la machine pour 100 fois la mise, 1 sur 24 au couloir de 24 fois,
 * 1 sur 128 aux coupes du bord de la palissade, sur 36 à la roue et aux dés. À la machine, celle du résultat dans sa forge
 * (sur 10 000 ; sur 1 000 pour un tirage d'avant les forges), et pour la fournaise, celle de la fournaise : 1 sur 100.
 */
export function chanceDuCoup(g: Pick<GrosGain, "mise" | "rendu" | "tirage">): { sur: number; parmi: number } {
  const t = g.tirage;
  let sur: number;
  let parmi: number;
  if (t.jeu === "machine") {
    sur = t.forge ? surDixMilleDeLaForge(t.forge, t.resultat) : (SUR_MILLE_DE_LA_MACHINE[t.resultat] ?? 0);
    parmi = t.forge ? SUR_DIX_MILLE : 1000;
  } else if (t.jeu === "course") {
    // Plusieurs couloirs : les gagnants qui rendraient autant avec les mêmes paris ; un seul (l'appel d'avant) : le sien.
    const paris = t.paris;
    sur = paris ? COULOIRS.reduce((s, c, w) => s + (payerLaCourse(paris, w).total === g.rendu ? c.parts : 0), 0) : (COULOIRS[t.couloir ?? -1]?.parts ?? 0);
    parmi = TOTAL_DES_PARTS;
  } else if (t.jeu === "palissade") {
    const table = t.table ?? "sage";
    sur = DIXIEMES_PAR_TABLE[table].reduce((s, _d, k) => s + (renduDeLaCoupe(g.mise, k, table) === g.rendu ? (CHANCES_DES_COUPES[k] ?? 0) : 0), 0);
    parmi = 2 ** RANGEES;
  } else if (t.jeu === "poker") {
    ({ sur, parmi } = chanceDuPoker(t, g.mise, g.rendu));
  } else if (t.jeu === "roue") {
    sur = Array.from({ length: 36 }, (_, i) => payerLaRoue(t.paris, i + 1).total).filter((r) => r === g.rendu).length;
    parmi = 36;
  } else {
    sur = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (payerLesDes(t.paris, [a, b]).total === g.rendu) sur++;
    parmi = 36;
  }
  const d = sur > 0 ? pgcd(sur, parmi) : 1;
  return { sur: sur / d, parmi: parmi / d };
}

const combinaisons = (n: number, k: number): number => {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
  return Math.round(c);
};

/** Parmi toutes les façons de poser aux `places` de `donne` des cartes de `paquet`, celles qui rendent exactement `rendu`. */
function compterLesMains(donne: readonly CarteDuPoker[], places: readonly number[], paquet: readonly number[], mise: number, rendu: number): { sur: number; parmi: number } {
  const k = places.length;
  const main = [...donne];
  const idx = Array.from({ length: k }, (_, i) => i);
  let sur = 0;
  for (;;) {
    places.forEach((p, j) => (main[p] = carteDuPoker(paquet[idx[j]!]!)));
    if ((SORTES_DU_POKER[sorteDuPoker(main)]?.fois ?? 0) * mise === rendu) sur++;
    let j = k - 1;
    while (j >= 0 && idx[j] === paquet.length - k + j) j--;
    if (j < 0) break;
    idx[j]!++;
    for (let q = j + 1; q < k; q++) idx[q] = idx[q - 1]! + 1;
  }
  return { sur, parmi: combinaisons(paquet.length, k) };
}

/**
 * La chance d'un coup du poker avec les cartes gardées : parmi toutes les façons de remplacer les cartes jetées par des cartes
 * qui n'étaient pas dans la donne (elles ne reviennent pas), celles qui rendent exactement autant. Quand les cartes gardées
 * faisaient déjà la main (tout gardé, ou un carré servi dont on jette la cinquième : toutes les cartes tirées rendent autant),
 * ce n'est pas le tirage qui l'a donnée mais la donne : la chance est celle d'être servi une main qui rend autant, sur les
 * 2 598 960 donnes (« 1 sur 4 165 » pour un carré), jamais un « 1 sur 1 » qui ferait croire à un gain sûr. Deux millions et
 * demi de mains au plus, une fraction de seconde.
 */
const chancesDejaComptees = new WeakMap<object, { mise: number; rendu: number; chance: { sur: number; parmi: number } }>();
function chanceDuPoker(t: Extract<TirageDuCoup, { jeu: "poker" }>, mise: number, rendu: number): { sur: number; parmi: number } {
  // une annonce la demande plusieurs fois (description, texte, image) : comptée une fois par tirage
  const deja = chancesDejaComptees.get(t);
  if (deja && deja.mise === mise && deja.rendu === rendu) return deja.chance;
  const chance = chanceDuPokerComptee(t, mise, rendu);
  chancesDejaComptees.set(t, { mise, rendu, chance });
  return chance;
}
function chanceDuPokerComptee(t: Extract<TirageDuCoup, { jeu: "poker" }>, mise: number, rendu: number): { sur: number; parmi: number } {
  const servie = (): { sur: number; parmi: number } => compterLesMains(t.donne, [0, 1, 2, 3, 4], Array.from({ length: 52 }, (_, n) => n), mise, rendu);
  const jetees = t.gardes.flatMap((g, i) => (g ? [] : [i]));
  if (!jetees.length) return servie();
  const vues = new Set(t.donne.map(nombreDuPoker));
  const tiree = compterLesMains(t.donne, jetees, Array.from({ length: 52 }, (_, n) => n).filter((n) => !vues.has(n)), mise, rendu);
  return tiree.sur === tiree.parmi ? servie() : tiree;
}

/** « 1 sur 500 », « 5 sur 36 ». */
export const chanceEnMots = (c: { sur: number; parmi: number }): string => `${fmtInt(c.sur)} sur ${fmtInt(c.parmi)}`;

/** Le pied de l'image, et la dernière ligne du texte de secours. */
export const MISE_EN_STATERES = "Misé en statères, qui viennent des points rapportés au clan.";

/** « Une chance sur 500. », « 5 chances sur 36. » */
export const chanceEnPhrase = (c: { sur: number; parmi: number }): string => `${c.sur > 1 ? `${fmtInt(c.sur)} chances` : "Une chance"} sur ${fmtInt(c.parmi)}.`;

/**
 * Un coup de la fournaise : sa chance dite est celle d'allumer la fournaise, pas celle de ce gain exact (la forge blanche
 * seule sort bien plus rarement). Le texte et l'image le disent donc en ces mots.
 */
export const estUneFournaise = (t: TirageDuCoup): boolean => t.jeu === "machine" && !!t.fournaise;
/** « Une chance sur 500. », ou pour la fournaise « La fournaise s'allume une fois sur 100. » */
export const phraseDeChance = (g: Pick<GrosGain, "mise" | "rendu" | "tirage">): string => {
  const c = chanceDuCoup(g);
  return estUneFournaise(g.tirage) ? `La fournaise s'allume ${c.sur > 1 ? `${fmtInt(c.sur)} fois` : "une fois"} sur ${fmtInt(c.parmi)}.` : chanceEnPhrase(c);
};

/** Ce que l'image dit, en phrases : la description de l'image, et le texte de secours. */
export function gainEnMots(g: GrosGain): string[] {
  // au poker, la main d'abord : « Carré, 25 fois sa mise de 50 » ; à la machine, la fournaise
  const fois = `${avantLeGain(g.tirage)}${foisEnMots(g.rendu, g.mise)}`;
  return [
    `${nomAffiche(g)} gagne ${fmtInt(gainDe(g))} statères ${aDuTirage(g.tirage)}.`,
    `${fois.charAt(0).toUpperCase()}${fois.slice(1)} sa mise de ${fmtInt(g.mise)}, le ${dateLongue(g.le)} à ${heureEnMots(g.le)}.`,
    `${phraseDeChance(g)} ${JEUX[g.tirage.jeu].moyenne}`,
    MISE_EN_STATERES,
  ];
}

/** La description de l'image : 1 024 caractères au plus. */
export const casinoImageAlt = (g: GrosGain): string => gainEnMots(g).join(" ").slice(0, 1024);

const bouton = (site: string): LinkButton => ({ label: BOUTON_DU_CASINO, url: siteLink(site, CHEMIN_DU_CASINO) });

/** Le message. `image` : le fichier joint et sa description, avec le bouton, sans texte. Sans elle, le secours en texte. */
export function casinoPayload(g: GrosGain, siteUrl: string, image: { alt: string; filename: string } | null): Record<string, unknown> {
  const site = siteUrl.replace(/\/$/, "");
  if (image) return imageMessage(site, image, [bouton(site)]);
  const [titre, ...reste] = gainEnMots(g);
  const pied = reste.pop() ?? "";
  return textMessage(site, [`**${escapeDiscord(titre ?? "")}**`, ...reste.map(escapeDiscord), `[Jouer sur le site](<${siteLink(site, CHEMIN_DU_CASINO)}>)`, `-# ${pied}`].join("\n"));
}

export interface CasinoSendDeps {
  /** Un lien déjà vérifié par `isWebhookUrl`. */
  link: string;
  gain: GrosGain;
  /** Dessine l'image. Si elle échoue, le message part en texte. */
  renderImage: (gain: GrosGain) => Promise<RenderedImage>;
  siteUrl: string;
  mentions?: Mentions;
  fetch: typeof fetch;
  log: (line: string) => void;
}

/** Envoie l'annonce en image, ou en texte si elle ne se dessine pas : voir `postWithImage`. */
export function sendCasino({ link, gain, renderImage, siteUrl, mentions, fetch, log }: CasinoSendDeps): Promise<boolean> {
  return postWithImage({
    link,
    label: "Casino",
    text: casinoPayload(gain, siteUrl, null),
    image: async () => {
      const { png, alt } = await renderImage(gain);
      const filename = `casino-${gain.id}.png`;
      return { payload: casinoPayload(gain, siteUrl, { alt, filename }), png, filename };
    },
    mentions,
    fetch,
    log,
  });
}

/* ---------- La lecture au serveur ---------- */

/**
 * Ce que la lecture a donné :
 * - `lu` : `gains` à annoncer, et `illisibles`, les coups à noter sans les poster (forme inconnue, compte qui ne tombe pas
 *   juste avec les règles du site, gain sous le seuil) ;
 * - `sans-reglage` : pas de `SUPABASE_URL` ou de clé de service, rien n'a été demandé ;
 * - `fonction-absente` : la migration n'est pas encore collée dans Supabase ;
 * - `panne` : refus, délai dépassé ou réponse illisible.
 */
export type LectureDuCasino = { etat: "lu"; gains: GrosGain[]; illisibles: number[] } | { etat: "sans-reglage" | "fonction-absente" | "panne"; warning: string };

const NumeroDePartie = z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER), z.string().regex(/^[1-9][0-9]{0,15}$/).transform(Number)]);
const Montant = z.number().int().positive().max(1_000_000);
const Paris = z.record(z.string(), z.number());
const Face = z.number().int().min(1).max(6);
const LigneDuServeur = z.object({
  partie: NumeroDePartie,
  le: z.string().refine((s) => !Number.isNaN(Date.parse(s))),
  jeu: z.enum(JEUX_ANNONCES),
  mise: Montant,
  rendu: z.number().int().min(0).max(1_000_000),
  paris: z.unknown(),
  resultat: z.unknown(),
  /** Au poker, la donne d'avant le tirage (cartes de 0 à 51, rang n % 13, enseigne n / 13). */
  donne: z.unknown().optional(),
  nom: z.string().min(1).max(80),
  discord: z.string().nullish(),
});
const ReponseDuServeur = z.object({ ok: z.literal(true), annonces: z.array(z.unknown()) });

/** Le tirage d'une ligne, relu et vérifié avec les règles du site ; `null` s'il ne se lit pas ou ne rend pas ce que dit le serveur. */
function tirageDe(l: z.infer<typeof LigneDuServeur>): TirageDuCoup | null {
  if (l.jeu === "roue" || l.jeu === "des") {
    const paris = Paris.safeParse(l.paris);
    const ids = l.jeu === "roue" ? IDS_DE_LA_ROUE : IDS_DES_DES;
    const verifies = paris.success ? verifierLesParis(paris.data, ids) : null;
    if (!paris.success || !verifies?.ok || verifies.total !== l.mise) return null;
    if (l.jeu === "roue") {
      const r = z.object({ numero: z.number().int().min(1).max(36) }).safeParse(l.resultat);
      if (!r.success || payerLaRoue(paris.data, r.data.numero).total !== l.rendu) return null;
      return { jeu: "roue", numero: r.data.numero, paris: paris.data };
    }
    const r = z.object({ faces: z.tuple([Face, Face]) }).safeParse(l.resultat);
    if (!r.success || payerLesDes(paris.data, r.data.faces).total !== l.rendu) return null;
    return { jeu: "des", faces: r.data.faces, paris: paris.data };
  }
  if (l.jeu === "machine") {
    // les symboles 0 à 5 (5, la braise, depuis les forges) ; un tirage sans forge est un tirage d'avant, à cinq symboles
    const Symbole = z.number().int().min(0).max(SYMBOLES_DES_FORGES - 1);
    const Rouleau = z.tuple([Symbole, Symbole, Symbole]);
    const r = z
      .object({ resultat: z.number().int().min(-1).max(FOURNAISE), cases: z.tuple([Rouleau, Rouleau, Rouleau]), forge: z.unknown().optional(), fournaise: z.unknown().optional() })
      .safeParse(l.resultat);
    if (!r.success) return null;
    const { cases, forge } = r.data;
    const resultat = r.data.resultat as ResultatDeLaMachine;
    const ligne: [number, number, number] = [cases[0][1], cases[1][1], cases[2][1]];
    if (forge === undefined || forge === null) {
      if (resultat === FOURNAISE || cases.some((c) => c.some((s) => s >= FOIS_DE_LA_MACHINE.length))) return null;
      if (lireLaLigne(cases) !== resultat || renduDeLaMachine(l.mise, resultat) !== l.rendu) return null;
      return { jeu: "machine", resultat, ligne };
    }
    if (!estUneForge(forge) || lireLesCases(cases) !== resultat) return null;
    const fournaise = resultat === FOURNAISE ? lireLaFournaise(cases, r.data.fournaise) : null;
    if (resultat === FOURNAISE && !fournaise) return null;
    if (l.mise * (fournaise ? foisDeLaFournaise(fournaise) : foisDeLaForge(forge, resultat)) !== l.rendu) return null;
    return { jeu: "machine", resultat, ligne, forge, ...(fournaise ? { fournaise } : {}) };
  }
  if (l.jeu === "poker") {
    const Carte = z.object({ r: z.number().int().min(0).max(12), e: z.number().int().min(0).max(3) });
    const r = z.object({ sorte: z.number().int().min(0).max(SORTES_DU_POKER.length - 1), main: z.array(Carte).length(5), gardes: z.array(z.boolean()).length(5) }).safeParse(l.resultat);
    const d = z.array(z.number().int().min(0).max(51)).length(5).safeParse(l.donne);
    if (!r.success || !d.success || new Set(d.data).size !== 5) return null;
    const main = r.data.main.map((c) => ({ r: c.r, e: c.e }));
    const dansLaDonne = new Set(d.data);
    // les cartes gardées sont celles de la donne, à leur place ; les autres viennent du paquet qui restait ; toutes différentes
    if (new Set(main.map(nombreDuPoker)).size !== 5) return null;
    if (!main.every((c, i) => (r.data.gardes[i] ? nombreDuPoker(c) === d.data[i] : !dansLaDonne.has(nombreDuPoker(c))))) return null;
    const sorte = sorteDuPoker(main);
    if (sorte !== r.data.sorte || sorte < SORTE_ANNONCEE_DU_POKER || (SORTES_DU_POKER[sorte]?.fois ?? 0) * l.mise !== l.rendu) return null;
    return { jeu: "poker", donne: d.data.map(carteDuPoker), gardes: r.data.gardes, main, sorte };
  }
  if (l.jeu === "course") {
    const Couloir = z.number().int().min(0).max(COULOIRS.length - 1);
    // L'appel d'avant : un seul couloir, gardé dans le résultat.
    const r = z.object({ couloir: Couloir, gagnant: Couloir }).safeParse(l.resultat);
    if (r.success) return renduDeLaCourse(l.mise, r.data.couloir, r.data.gagnant) === l.rendu ? { jeu: "course", couloir: r.data.couloir, gagnant: r.data.gagnant } : null;
    // Depuis le 28 novembre 2026 : les paris d'un ou plusieurs couloirs, qui font la mise, et le gagnant tiré.
    const n = z.object({ gagnant: Couloir }).safeParse(l.resultat);
    const paris = Paris.safeParse(l.paris);
    const verifies = paris.success ? verifierLesParis(paris.data, PARIS_DE_LA_COURSE) : null;
    if (!n.success || !paris.success || !verifies?.ok || verifies.total !== l.mise || payerLaCourse(paris.data, n.data.gagnant).total !== l.rendu) return null;
    return { jeu: "course", gagnant: n.data.gagnant, paris: paris.data };
  }
  // La palissade : la table du résultat (la sage sans elle, l'appel d'avant), la même que celle des paris s'ils la disent.
  const Table = z.enum(TABLES_DE_LA_PALISSADE);
  const r = z.object({ chemin: z.array(z.union([z.literal(0), z.literal(1)])).length(RANGEES), coupe: z.number().int().min(0).max(RANGEES), table: Table.optional() }).safeParse(l.resultat);
  const dite = z.object({ table: Table }).safeParse(l.paris);
  const table = r.success ? (r.data.table ?? "sage") : "sage";
  if (!r.success || (dite.success && dite.data.table !== table) || coupeDe(r.data.chemin) !== r.data.coupe || renduDeLaCoupe(l.mise, r.data.coupe, table) !== l.rendu) return null;
  return table === "ardente" ? { jeu: "palissade", coupe: r.data.coupe, table } : { jeu: "palissade", coupe: r.data.coupe };
}

/** La réponse du serveur, relue. `null` : illisible. Une ligne mal formée est laissée, et son numéro gardé s'il se lit. */
export function lireReponseDuCasino(data: unknown): Extract<LectureDuCasino, { etat: "lu" }> | null {
  const reponse = ReponseDuServeur.safeParse(data);
  if (!reponse.success) return null;
  const gains: GrosGain[] = [];
  const illisibles: number[] = [];
  for (const brut of reponse.data.annonces) {
    const ligne = LigneDuServeur.safeParse(brut);
    const tirage = ligne.success ? tirageDe(ligne.data) : null;
    if (!ligne.success || !tirage || ligne.data.rendu - ligne.data.mise < SEUIL_DU_CASINO) {
      const id = z.object({ partie: NumeroDePartie }).safeParse(brut);
      if (id.success) illisibles.push(id.data.partie);
      continue;
    }
    gains.push({
      id: ligne.data.partie,
      le: new Date(ligne.data.le).toISOString(),
      mise: ligne.data.mise,
      rendu: ligne.data.rendu,
      tirage,
      nom: ligne.data.nom,
      discord: nomDiscord(ligne.data.discord),
    });
  }
  gains.sort((a, b) => a.id - b.id);
  return { etat: "lu", gains, illisibles };
}

/** Les deux appels au serveur, avec la clé de service. Chacun lève une erreur si le serveur refuse ou ne répond pas. */
export interface CasinoCalls {
  lire: (url: string, key: string) => Promise<unknown>;
  noter: (url: string, key: string, parties: readonly number[]) => Promise<unknown>;
}

/** Au-delà, le serveur est tenu pour absent : le même délai que les duels. */
export const CASINO_TIMEOUT_MS = 10_000;

async function client(url: string, key: string) {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const appelsSupabase: CasinoCalls = {
  lire: async (url, key) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DU_CASINO).abortSignal(AbortSignal.timeout(CASINO_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
  },
  noter: async (url, key, parties) => {
    const { data, error } = await (await client(url, key)).rpc(FONCTION_DE_LA_NOTE, { p_parties: parties }).abortSignal(AbortSignal.timeout(CASINO_TIMEOUT_MS));
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    if ((data as { ok?: unknown } | null)?.ok !== true) throw new Error("le serveur a refusé la note");
    return data;
  },
};

const FONCTION_INCONNUE = new Set(["PGRST202", "42883"]);
function fonctionAbsente(e: unknown): boolean {
  const code = typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined;
  if (typeof code === "string" && FONCTION_INCONNUE.has(code)) return true;
  return e instanceof Error && /could not find the function|function [\w.]*(casino_annonces_a_envoyer|noter_annonces_casino)\b.* does not exist/i.test(e.message);
}

/** Le serveur, avec l'environnement de l'Action : lire la file, et noter des coups traités. */
export interface ServeurDuCasino {
  lire: () => Promise<LectureDuCasino>;
  /** Lève une erreur si la note n'a pas pu être prise. */
  noter: (parties: readonly number[]) => Promise<void>;
}

export function serveurDuCasino(env: Record<string, string | undefined> = process.env, calls: CasinoCalls = appelsSupabase): ServeurDuCasino {
  const url = env["SUPABASE_URL"]?.trim();
  const key = env["SUPABASE_SECRET_KEY"]?.trim();
  return {
    lire: async () => {
      if (!url || !key) return { etat: "sans-reglage", warning: "pas de SUPABASE_URL ou de SUPABASE_SECRET_KEY, rien de lu" };
      try {
        const lu = lireReponseDuCasino(await calls.lire(url, key));
        return lu ?? { etat: "panne", warning: "réponse du serveur illisible, rien de lu" };
      } catch (e) {
        if (fonctionAbsente(e)) return { etat: "fonction-absente", warning: "la migration des gros gains n'est pas encore collée dans Supabase, rien de lu" };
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

/**
 * Ce que le robot garde lui-même des envois, dans le cache du workflow (`.cache/casino-envoi.json`) : chaque coup accepté
 * par Discord, noté avant de le dire au serveur. Si le serveur ne prend pas la note, le coup n'est jamais renvoyé : le
 * passage suivant retente seulement la note. Gardé 48 heures de plus que le coup, puis oublié.
 */
export const CasinoSendState = z.object({
  envoyes: z.array(z.object({ id: z.number().int().positive(), le: z.iso.datetime() })),
});
export type CasinoSendState = z.infer<typeof CasinoSendState>;

/** L'état gardé. Illisible ou absent : vide, avec un avertissement s'il était illisible. */
export const parseCasinoState = (raw: string | null) => parseNoted(CasinoSendState, raw, "les gains que le serveur n'a pas notés pourraient repartir une fois");

const sansLesVieux = (state: CasinoSendState, now: Date): CasinoSendState => ({ envoyes: state.envoyes.filter((e) => Date.parse(e.le) >= now.getTime() - 2 * TROP_ANCIEN_MS) });

export interface CasinoPassDeps {
  serveur: ServeurDuCasino;
  /** L'état gardé au passage d'avant ; `null` : rien de gardé. */
  stored: CasinoSendState | null;
  now: Date;
  send: (gain: GrosGain) => Promise<boolean>;
  /** Garde l'état, aussitôt un gain accepté par Discord, avant de le noter au serveur. */
  note: (state: CasinoSendState) => void;
  log: (line: string) => void;
}

const raison = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? `${n} ${plusieurs}` : `1 ${un}`);

/**
 * Un passage du robot : lit la file, envoie au besoin, note chaque envoi, au robot puis au serveur. `failed` : quelque chose
 * n'a pas marché. Un refus de Discord n'est pas noté : le coup repart au passage suivant, tant que le serveur le rend.
 */
export async function casinoPass({ serveur, stored, now, send, note, log }: CasinoPassDeps): Promise<{ failed: boolean; envoyes: number }> {
  const lecture = await serveur.lire();
  if (lecture.etat !== "lu") {
    log(`${lecture.etat === "panne" ? "::warning::" : "::notice::"}Casino : ${lecture.warning}.`);
    return { failed: lecture.etat === "panne", envoyes: 0 };
  }
  let state = sansLesVieux(stored ?? { envoyes: [] }, now);
  const dejaPartis = new Set(state.envoyes.map((e) => e.id));
  let failed = false;
  /** Note des coups au serveur ; `false` : la note n'a pas pris, le passage s'arrête. */
  const noter = async (parties: readonly number[], quoi: string) => {
    if (parties.length === 0) return true;
    try {
      await serveur.noter(parties);
      return true;
    } catch (e) {
      log(`::warning::Casino : ${quoi} non noté${parties.length > 1 ? "s" : ""} au serveur (n° ${parties.join(", ")} ; ${raison(e)}).`);
      failed = true;
      return false;
    }
  };

  // D'abord, ce qui ne part pas : les lignes illisibles, et ce qui est déjà parti.
  if (!(await noter(lecture.illisibles, "coups illisibles"))) return { failed, envoyes: 0 };
  if (lecture.illisibles.length > 0) log(`::warning::Casino : ${pluriel(lecture.illisibles.length, "coup", "coups")} que ce code ne sait pas lire ou recompter (n° ${lecture.illisibles.join(", ")}), noté${lecture.illisibles.length > 1 ? "s" : ""} sans être posté${lecture.illisibles.length > 1 ? "s" : ""}.`);
  const dejaEnvoyes = lecture.gains.filter((g) => dejaPartis.has(g.id)).map((g) => g.id);
  if (!(await noter(dejaEnvoyes, "envois déjà faits"))) return { failed, envoyes: 0 };
  if (dejaEnvoyes.length > 0) log(`Casino : ${pluriel(dejaEnvoyes.length, "gain déjà envoyé, enfin noté", "gains déjà envoyés, enfin notés")} au serveur.`);

  const aEnvoyer = lecture.gains.filter((g) => !dejaPartis.has(g.id));
  let envoyes = 0;
  for (const gain of aEnvoyer) {
    if (envoyes >= CASINO_PAR_PASSAGE) break;
    if (!(await send(gain))) {
      failed = true;
      break;
    }
    envoyes++;
    state = { envoyes: [...state.envoyes, { id: gain.id, le: gain.le }] };
    note(state);
    log(`::notice::Casino : coup n° ${gain.id} (${fmtInt(gainDe(gain))} statères ${JEUX[gain.tirage.jeu].a}), annonce acceptée par Discord.`);
    // Sans cette note, l'état gardé empêche un second envoi : le passage suivant la retente.
    if (!(await noter([gain.id], "envoi"))) return { failed, envoyes };
  }
  if (aEnvoyer.length - envoyes > 0 && !failed) log("Casino : la suite partira au prochain passage.");
  if (lecture.gains.length === 0 && lecture.illisibles.length === 0) log("Casino : rien à envoyer.");
  return { failed, envoyes };
}
