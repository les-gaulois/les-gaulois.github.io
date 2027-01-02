/**
 * Les boosters sur Discord (docs/direction/28-2-les-boosters-sur-discord.md ; demandes et maquettes validées par le pilote le
 * 26 décembre 2026, puis « Le Discord rangé » le 1er janvier 2027) :
 *
 * - Un panneau fixe dans le salon boosters (`panneaux.ts`). « Ouvrir » montre tout ce qui attend le joueur (pass, loterie, boosters
 *   offerts), « Acheter » les huit sortes du site, en statères, avec une confirmation, et « Me prévenir » demande le message
 *   du lundi. Chaque réponse a son image, avec le Gaulois du joueur ; chacun ne voit que ses boosters et son solde.
 * - Le lundi à partir de 19 h, un message privé, un seul par semaine, à qui l'a demandé et a vraiment un booster à ouvrir. La
 *   base réveille la porte `POST …/code-discord/rappels/tic` ; elle décide seule de qui, et une fois.
 *
 * Le serveur ouvre et tire (`discord_ouvrir_booster`, par les fonctions du site elles-mêmes ; `discord_boosters` pour la
 * loterie) ; ici, rien que des messages. Le joueur est reconnu à l'identifiant que Discord signe avec son clic. Le numéro du
 * clic qui a posé un bouton lui sert de clé : cliqué deux fois, il n'ouvre et ne paie qu'une fois. Un booster de loterie pas
 * ouvert compte quand même au tirage : aucun message ne dit qu'il se perd. Aucun identifiant de joueur ne va au journal.
 */
import { ecrirePng, lirePng, type Image } from "./billets.ts";
import { GAULOIS_LARGEUR, casesDuGaulois, lireTenue, type Tenue } from "./gaulois.ts";
import { boosterOuvert, boostersAOuvrir, etalDesBoosters, etat, panneau, prixDuBooster } from "./atelier/images.ts";
import { FIGURANTS, gaulois } from "./atelier/gens.ts";
import { bouton, direSeul, gauloisDUn, lien, lireLeClic as lireLInteraction, record, repondre, SNOWFLAKE, tropTard, type Bloc, type Loose, type Page } from "./reponses.ts";
import type { NomDePaysage } from "./atelier/paysage.ts";
import type { Dessin } from "./atelier/toile.ts";
import type { CommandIndex, Deps, DiscordReply } from "./index.ts";

/** Le début du numéro de chaque bouton : celui du panneau, de sa réponse et du message privé. */
export const BOOSTERS_PREFIX = "boosters:";
/**
 * « ouvrir » et « acheter », sur le panneau, répondent par un nouveau message ; « liste » et « etal », les mêmes, remplacent
 * celui qui porte le bouton. « suite » ouvre un booster de loterie.
 */
export const BOOSTERS_BOUTONS = {
  ouvrir: `${BOOSTERS_PREFIX}ouvrir`,
  liste: `${BOOSTERS_PREFIX}liste`,
  acheter: `${BOOSTERS_PREFIX}acheter`,
  etal: `${BOOSTERS_PREFIX}etal`,
  suite: `${BOOSTERS_PREFIX}suite`,
  prevenir: `${BOOSTERS_PREFIX}prevenir`,
  arreter: `${BOOSTERS_PREFIX}arreter`,
  /** Les deux mêmes, sous la réponse, qu'ils remplacent. */
  remettre: `${BOOSTERS_PREFIX}remettre`,
  enlever: `${BOOSTERS_PREFIX}enlever`,
} as const;

/** Les boosters que vend le site, dans l'ordre de leur prix : le nom sur un bouton, le nom entier, et le paysage de leurs images. */
export const SORTES = {
  surprise: { nom: "Surprise", entier: "Booster surprise", paysage: "p1j" },
  stateres: { nom: "Statères", entier: "Booster de statères", paysage: "p5j" },
  fanions: { nom: "Bannières", entier: "Booster des bannières", paysage: "p6j" },
  cadres: { nom: "Cadres", entier: "Booster des cadres", paysage: "p4j" },
  effets: { nom: "Effets", entier: "Booster des effets", paysage: "p7j" },
  familiers: { nom: "Familiers", entier: "Booster des familiers", paysage: "p2j" },
  bannieres: { nom: "Trésors", entier: "Booster des trésors", paysage: "p3j" },
  modeles: { nom: "Uniques", entier: "Booster des Gaulois uniques", paysage: "p8j" },
} as const;
export type Sorte = keyof typeof SORTES;
const TOUTES = Object.keys(SORTES) as Sorte[];
/** Ce qui s'ouvre sans payer : une des huit sortes, offerte, ou un palier du pass. */
type Offert = Sorte | "pass";
const NOM_DU_PASS = "Booster du pass";
/** Ouvrir un booster offert, demander un achat, et le confirmer : la sorte, le prix vu et la clé sont dans le bouton. */
const ouvrirId = (sorte: Offert, cle: string): string => `${BOOSTERS_PREFIX}ouvre:${sorte}:${cle}`;
const choisirId = (sorte: Sorte): string => `${BOOSTERS_PREFIX}choix:${sorte}`;
const payerId = (sorte: Sorte, prix: number, cle: string): string => `${BOOSTERS_PREFIX}paie:${sorte}:${prix}:${cle}`;
/** La porte que réveille la base (`internal.rappels_reveil`). */
export const RAPPELS_TIC = "/rappels/tic";
const REVEIL_PATH = `/functions/v1/code-discord${RAPPELS_TIC}`;
export const RAPPEL_FILE = "rappel.png";

/** Les mesures du message privé, communes au fond que dessine le site (`src/lib/boosters-discord.ts`) et au Gaulois posé ici. */
export const RAPPEL = { largeur: 1200, hauteur: 400, gaulois: { x: 880, y: 12, echelle: 6 } } as const;
/** Le plus grand nombre écrit sur l'image du message privé ; au-delà, elle dit « Tes boosters t'attendent ». */
export const BOOSTERS_MAX = 30;
/** Les messages d'un réveil : le reste part à la minute suivante. Chacun demande de dessiner une image. */
export const RAPPELS_PAR_TIC = 4;

const COMPONENTS_V2 = 1 << 15;
const PASS_URL = "https://les-gaulois.github.io/village#sentier";
const SITE_URL = "https://les-gaulois.github.io";
const JEU_URL = `${SITE_URL}/village`;
const muet = { parse: [] };

export const BOOSTERS_MESSAGES = {
  wrongPlace: "Ces boutons ne servent que sur le serveur Discord du clan.",
  incertain: "**Le site n'a pas répondu à temps**\nTon booster est peut-être déjà ouvert. Ce bouton te le montre ; il ne peut ni l'ouvrir ni le payer une seconde fois.",
  down: "Le site ne répond pas pour l'instant. Réessaie dans un moment.",
  late: "Le clic est arrivé trop tard : rien n'a changé. Reclique.",
  noAccount: "Ton compte Discord n'est pas encore relié au site. Connecte-toi, puis reviens cliquer ici.",
  notValidated: "Ton compte attend d'être validé par l'équipe gauloise.",
  suspended: "Ton compte est suspendu : parle à l'équipe gauloise.",
  noGaulois: "Crée d'abord ton Gaulois sur le site, puis reviens cliquer ici.",
  aucun: "Pas encore de booster de loterie : chaque jour joué avec le clan en donne un.",
  rien: "Tu as tout ouvert. Chaque jour joué avec le clan donne un booster de loterie, et fait avancer ton pass.",
  plusRien: "Ce booster est déjà ouvert, ou n'est plus à toi.",
  solde: "Tu n'as pas assez de statères. Rien n'a été acheté.",
  prixChange: "Le prix vient de changer. Rien n'a été acheté.",
  plafond: "C'est tout pour aujourd'hui : dix boosters de statères par jour au plus.",
  toutPossede: "Tu as déjà tout ce que donne ce booster. Rien n'a été ouvert.",
  tropVite: "Trop de clics d'un coup : attends une minute, puis reclique.",
  essai: "Ton mode d'essai est en marche : ces boosters ne s'ouvrent pas pendant l'essai.",
  note: "Le lundi, tu reçois un message privé si un booster t'attend.\n-# Garde tes messages privés ouverts pour ce serveur.",
  arrete: "Tu ne recevras plus de message.",
} as const;

const pluriel = (n: number, un: string, des: string): string => `${n} ${n > 1 ? des : un}`;

/* ---------- Les messages ---------- */

const VOIR_LE_PASS = lien("Voir mon pass", PASS_URL);

/**
 * Le panneau : les neuf boosters en manège, le GIF que publie le site (le pilote le préfère au Gaulois sur son paysage, 2 janvier
 * 2027 : ne pas le changer sans sa demande), et ses trois boutons. Sans réponse du site, le Gaulois prend sa place.
 */
export const pageDesBoosters = (publie: { image: string; gif?: string | null; alt: string } | null = null): Page => ({
  blocs: [
    publie
      ? { adresse: `${SITE_URL}${publie.gif ?? publie.image}`, alt: publie.alt }
      : { image: panneau({ titre: "Boosters", paysage: "p3j", gaulois: gaulois(FIGURANTS.veilleur) }), alt: "Boosters. Un Gaulois devant les falaises. Ouvre tes boosters, ou achètes-en un avec tes statères." },
    { boutons: [bouton("vert", "Ouvrir", BOOSTERS_BOUTONS.ouvrir), bouton("bleu", "Acheter", BOOSTERS_BOUTONS.acheter), bouton("gris", "Me prévenir", BOOSTERS_BOUTONS.prevenir)], egaux: true },
  ],
});

/** Une réponse : une image, une ou deux phrases, puis des boutons. */
const carte = (image: Bloc | null, texte: string, boutons: readonly Loose[]): Page => ({ blocs: [...(image ? [image] : []), { texte }, ...(boutons.length > 0 ? [{ boutons, egaux: boutons.length > 3 }] : [])] });
const dit = (sujet: string, mot: string, paysage: NomDePaysage, teinte: "vert" | "gris" | "jaune" | "rouge", mien: Dessin | null): Bloc => ({
  image: etat({ titre: sujet, etat: mot, paysage, gaulois: mien, teinte, fete: teinte === "vert" }),
  alt: `${sujet} : ${mot.toLowerCase()}`,
});
const VIDE = (mien: Dessin | null): Bloc => dit("Boosters", "Vide", "p3n", "gris", mien);

export interface BoosterLu {
  jour: string;
  ouvert: boolean;
  billets: number;
  or: boolean;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
/** Le jour de la semaine d'une date sans heure. */
const nomDuJour = (jour: string): string => new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${jour}T12:00:00Z`));

/** La réponse de `discord_boosters`, relue ; `null` si elle n'a pas la forme attendue. */
export function lireBoosters(value: Loose): { tirage: string; orBillets: number; boosters: BoosterLu[] } | null {
  const { tirage, boosters, or_billets } = value;
  if (typeof tirage !== "string" || !JOUR.test(tirage) || !Array.isArray(boosters) || typeof or_billets !== "number") return null;
  const lus: BoosterLu[] = [];
  for (const item of boosters) {
    const b = record(item);
    const jour = b?.["jour"];
    if (typeof jour !== "string" || !JOUR.test(jour)) return null;
    const billets = b?.["billets"];
    lus.push({ jour, ouvert: b?.["ouvert"] === true, billets: typeof billets === "number" ? billets : 0, or: b?.["ticket_or"] === true });
  }
  return { tirage, orBillets: or_billets, boosters: lus };
}

/** Les billets du joueur, un jour par ligne ; un booster fermé ne dit rien de ce qu'il contient. */
export function boostersMessage(lu: { tirage: string; orBillets: number; boosters: readonly BoosterLu[] }, mien: Dessin | null = null): Page {
  if (lu.boosters.length === 0) return carte(VIDE(mien), BOOSTERS_MESSAGES.aucun, [VOIR_LE_PASS]);
  const de = (b: BoosterLu): number => (b.ouvert ? b.billets + (b.or ? lu.orBillets : 0) : 0);
  const total = lu.boosters.reduce((n, b) => n + de(b), 0);
  const lignes = lu.boosters.map((b) => `${nomDuJour(b.jour)} : ${b.ouvert ? `**${pluriel(de(b), "billet", "billets")}**${b.or ? ", ticket d'or !" : ""}` : "fermé"}`);
  const reste = lu.boosters.some((b) => !b.ouvert);
  return carte({ image: boosterOuvert({ sorte: "loterie", titre: "Loterie", paysage: "p6j", gaulois: mien }), alt: "Booster de loterie ouvert" }, `**${pluriel(total, "billet", "billets")} pour ${nomDuJour(lu.tirage)}**\n${lignes.join("\n")}`, [...(reste ? [bouton("vert", "Ouvrir le suivant", BOOSTERS_BOUTONS.suite)] : []), MES_AUTRES, VOIR_LE_PASS]);
}

/* ---------- Tous les boosters ---------- */

const MES_AUTRES = bouton("gris", "Mes autres boosters", BOOSTERS_BOUTONS.liste);
const ACHETER = bouton("bleu", "Acheter un booster", BOOSTERS_BOUTONS.etal);
const nombreFr = (n: number): string => new Intl.NumberFormat("fr-FR").format(n).replace(/\u202f/g, "\u00a0");
const enStateres = (n: number): string => `${nombreFr(n)} ${n > 1 ? "statères" : "statère"}`;

export interface MesBoosters {
  pass: number;
  loterie: number;
  offerts: Partial<Record<Sorte, number>>;
  prix: Partial<Record<Sorte, number>>;
  solde: number;
}

const compte = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);
const parSorte = (value: unknown): Partial<Record<Sorte, number>> => {
  const lu = record(value);
  return Object.fromEntries(TOUTES.flatMap((s) => (compte(lu?.[s]) > 0 ? [[s, compte(lu?.[s])]] : [])));
};

/** La réponse de `discord_mes_boosters`, relue ; `null` sans ses champs. */
export function lireMesBoosters(value: Loose | null): MesBoosters | null {
  if (value?.["ok"] !== true || !record(value["prix"]) || !record(value["offerts"])) return null;
  return { pass: compte(value["pass"]), loterie: compte(value["loterie"]), offerts: parSorte(value["offerts"]), prix: parSorte(value["prix"]), solde: compte(value["solde"]) };
}

/** Tout ce qui attend le joueur, un bouton par sorte. `cle` : le numéro du clic, qui rend chaque bouton unique. */
export function listeMessage(m: MesBoosters, cle: string, mien: Dessin | null = null): Page {
  const total = m.pass + m.loterie + Object.values(m.offerts).reduce((n, x) => n + x, 0);
  if (total === 0) return carte(VIDE(mien), BOOSTERS_MESSAGES.rien, [ACHETER, VOIR_LE_PASS]);
  const offerts = TOUTES.filter((s) => m.offerts[s]);
  const sortes = [...(m.pass > 0 || m.offerts.surprise ? ["surprise" as const] : []), ...(m.loterie > 0 ? ["loterie" as const] : []), ...offerts.filter((s) => s !== "surprise")];
  const boutons = [
    ...(m.pass > 0 ? [bouton("vert", `Pass : ${m.pass}`, ouvrirId("pass", cle))] : []),
    ...(m.loterie > 0 ? [bouton("vert", `Loterie : ${m.loterie}`, BOOSTERS_BOUTONS.suite)] : []),
    ...offerts.map((s) => bouton("vert", `${SORTES[s].nom} : ${m.offerts[s]}`, ouvrirId(s, cle))),
  ];
  return carte({ image: boostersAOuvrir({ sortes, gaulois: mien }), alt: "Choisis un booster à ouvrir" }, `**${pluriel(total, "booster t'attend", "boosters t'attendent")}**`, boutons);
}

/** Les boosters à acheter, avec leur prix ; un booster offert s'ouvre d'abord, sans payer. */
export function etalMessage(m: MesBoosters, cle: string): Page {
  const enVente = TOUTES.filter((s) => m.prix[s] !== undefined);
  const boutons = enVente.map((s) =>
    m.offerts[s] ? bouton("vert", `${SORTES[s].nom} : offert`, ouvrirId(s, cle)) : bouton("gris", `${SORTES[s].nom} : ${nombreFr(m.prix[s]!)}`, choisirId(s), { gris: m.prix[s]! > m.solde }),
  );
  const gris = enVente.some((s) => !m.offerts[s] && m.prix[s]! > m.solde);
  // Quatre boutons par rangée, sous les quatre paquets de chaque planche.
  return {
    blocs: [
      { image: etalDesBoosters(enVente), alt: `Les boosters : ${enVente.map((s) => SORTES[s].nom).join(", ")}` },
      { texte: `**Tu as ${enStateres(m.solde)}**${gris ? "\nEn gris : pas assez de statères." : ""}` },
      ...[0, 4].flatMap((i) => (boutons.length > i ? [{ boutons: boutons.slice(i, i + 4), egaux: true }] : [])),
    ],
  };
}

/** Avant de payer : le prix, et ce qui restera. */
export function confirmerMessage(m: MesBoosters, sorte: Sorte, cle: string): Page {
  const prix = m.prix[sorte];
  if (prix === undefined) return carte(null, BOOSTERS_MESSAGES.down, []);
  if (m.offerts[sorte] || prix > m.solde) return etalMessage(m, cle);
  return carte(
    { image: prixDuBooster({ sorte, titre: SORTES[sorte].nom, prix: nombreFr(prix), paysage: SORTES[sorte].paysage }), alt: `${SORTES[sorte].entier}, ${enStateres(prix)}` },
    `${SORTES[sorte].entier}. Il t'en restera **${nombreFr(m.solde - prix)}**.`,
    [bouton("vert", "Acheter et ouvrir", payerId(sorte, prix, cle)), bouton("gris", "Annuler", BOOSTERS_BOUTONS.etal)],
  );
}

const RARETES: Readonly<Record<string, string>> = { commun: "commun", "peu-commun": "peu commun", epique: "épique", mystique: "mystique", legendaire: "légendaire", divin: "divin", saison: "objet de saison" };

/** Ce que le booster a donné : le booster ouvert, puis l'image de l'objet, dessinée par le site, ou les statères. */
export function gainMessage(reponse: Loose, cle: string, objets: CommandIndex["objets"], mien: Dessin | null = null): Page {
  const sorte = String(reponse["sorte"]) as Offert;
  const gain = record(reponse["gain"]);
  if (!gain || (sorte !== "pass" && !(sorte in SORTES))) return carte(null, BOOSTERS_MESSAGES.down, []);
  const reste = compte(reponse["reste"]);
  const palier = compte(reponse["palier"]);
  const nomDuBooster = sorte === "pass" ? `${NOM_DU_PASS}${palier > 0 ? `, palier ${palier}` : ""}` : SORTES[sorte].entier;
  const ouvert: Bloc = {
    image: boosterOuvert({ sorte: sorte === "pass" ? "surprise" : sorte, titre: sorte === "pass" ? "Le pass" : SORTES[sorte].nom, paysage: sorte === "pass" ? "p1j" : SORTES[sorte].paysage, gaulois: mien }),
    alt: `${nomDuBooster} ouvert`,
  };
  const boutons = [
    ...(reste > 0 ? [bouton("vert", `Ouvrir le suivant (${reste})`, ouvrirId(sorte, cle))] : []),
    ...(reponse["offert"] === true ? [MES_AUTRES] : [bouton("bleu", "Acheter encore", BOOSTERS_BOUTONS.etal)]),
  ];
  if (typeof gain["stateres"] === "number") {
    const rendu = gain["rendu"] === true ? "\nCe booster te rend une part de son prix cette fois." : "";
    return carte(ouvert, `**${enStateres(gain["stateres"])}**${rendu}`, boutons);
  }
  const objet = objets?.[`${String(gain["genre"])}/${String(gain["chose"])}`];
  const rarete = RARETES[String(gain["rarete"])];
  const notes = [...(gain["double"] === true ? ["Tu l'avais déjà : c'est un double."] : []), ...(reponse["insigne"] === true ? ["Et l'insigne de la saison est à toi !"] : [])];
  if (!objet) return carte(ouvert, [`**${nomDuBooster}**`, "C'est dans ton vestiaire, sur le site.", ...notes].join("\n"), [...boutons, lien("Mon Gaulois", JEU_URL)]);
  return {
    blocs: [
      ouvert,
      { adresse: `${SITE_URL}${objet.image}`, alt: `${objet.nom}${rarete ? `, ${rarete}` : ""}.` },
      { texte: [`**${objet.nom}**${rarete ? `, ${rarete}` : ""}`, ...notes].join("\n") },
      { boutons },
    ],
  };
}

/** Ce que la base a refusé, chacun avec son image et ce qu'on peut faire ensuite. */
function refus(reponse: Loose | null, mien: Dessin | null): Page {
  const M = BOOSTERS_MESSAGES;
  const gris = (mot: string, texte: string, boutons: readonly Loose[]): Page => carte(dit("Boosters", mot, "p3n", "gris", mien), texte, boutons);
  const compteAFaire = (mot: string, texte: string, boutons: readonly Loose[]): Page => carte(dit("Ton compte", mot, "p1n", "rouge", mien), texte, boutons);
  switch (reponse?.["error"]) {
    case "aucun_booster":
    case "deja_pris":
      return gris("Déjà ouvert", M.plusRien, [MES_AUTRES]);
    case "solde_insuffisant":
      return gris("Trop cher", M.solde, [ACHETER]);
    case "prix_change":
      return gris("Prix changé", M.prixChange, [ACHETER]);
    case "plafond_du_jour":
      return gris("À demain", M.plafond, [MES_AUTRES]);
    case "tout_possede":
      return gris("Tu as tout", M.toutPossede, [MES_AUTRES]);
    case "rate_limited":
      return gris("Doucement", M.tropVite, [MES_AUTRES]);
    case "mode_god":
      return gris("Essai", M.essai, [lien("Mon Gaulois", JEU_URL)]);
    case "no_account":
      return compteAFaire("Pas lié", M.noAccount, [lien("Aller sur le site", JEU_URL)]);
    case "no_gaulois":
      return compteAFaire("Pas de Gaulois", M.noGaulois, [lien("Créer mon Gaulois", JEU_URL)]);
    case "not_validated":
      return compteAFaire("En attente", M.notValidated, []);
    case "suspended":
      return compteAFaire("Suspendu", M.suspended, []);
    default:
      return carte(null, M.down, []);
  }
}

/* ---------- Les clics ---------- */

/** Ce que demande un bouton, relu : rien d'autre n'est accepté. */
type Demande = { quoi: "liste" | "etal" | "suite" | "prevenir" | "arreter" } | { quoi: "ouvre"; sorte: Offert; cle: string } | { quoi: "choix"; sorte: Sorte } | { quoi: "paie"; sorte: Sorte; prix: number; cle: string };

export function lireLaDemande(customId: string): Demande | null {
  const B = BOOSTERS_BOUTONS;
  if (customId === B.ouvrir || customId === B.liste) return { quoi: "liste" };
  if (customId === B.acheter || customId === B.etal) return { quoi: "etal" };
  if (customId === B.suite) return { quoi: "suite" };
  if (customId === B.prevenir || customId === B.remettre) return { quoi: "prevenir" };
  if (customId === B.arreter || customId === B.enlever) return { quoi: "arreter" };
  const [quoi, sorte = "", ...suite] = customId.slice(BOOSTERS_PREFIX.length).split(":");
  const vendue = Object.hasOwn(SORTES, sorte);
  if (quoi === "ouvre" && (vendue || sorte === "pass") && suite.length === 1 && SNOWFLAKE.test(suite[0]!)) return { quoi, sorte: sorte as Offert, cle: suite[0]! };
  if (quoi === "choix" && vendue && suite.length === 0) return { quoi, sorte: sorte as Sorte };
  if (quoi === "paie" && vendue && suite.length === 2 && /^[1-9][0-9]{0,5}$/.test(suite[0]!) && SNOWFLAKE.test(suite[1]!)) return { quoi, sorte: sorte as Sorte, prix: Number(suite[0]), cle: suite[1]! };
  return null;
}

async function reponseAuClic(demande: Demande, customId: string, discordId: string, cle: string, deps: Deps): Promise<Page> {
  const sien = gauloisDUn(discordId, deps);
  if (demande.quoi === "suite") {
    const reponse = await deps.rpc("discord_boosters", { p_discord_id: discordId, p_ouvrir: true });
    const lu = reponse?.["ok"] === true ? lireBoosters(reponse) : null;
    return lu ? boostersMessage(lu, await sien) : refus(reponse, await sien);
  }
  if (demande.quoi === "ouvre" || demande.quoi === "paie") {
    const [reponse, index] = await Promise.all([
      deps.rpc("discord_ouvrir_booster", { p_discord_id: discordId, p_sorte: demande.sorte, p_prix: demande.quoi === "paie" ? demande.prix : null, p_cle: demande.cle }),
      deps.commandes().catch(() => null),
    ]);
    // Sans réponse, la base a pu ouvrir : le même bouton, avec la même clé, rend ce qu'elle a noté.
    if (reponse === null) return carte(null, BOOSTERS_MESSAGES.incertain, [bouton("vert", "Voir mon booster", customId)]);
    return reponse["ok"] === true ? gainMessage(reponse, cle, index?.objets, await sien) : refus(reponse, await sien);
  }
  if (demande.quoi === "liste" || demande.quoi === "etal" || demande.quoi === "choix") {
    const reponse = await deps.rpc("discord_mes_boosters", { p_discord_id: discordId });
    const lu = lireMesBoosters(reponse);
    if (!lu) return refus(reponse, await sien);
    if (demande.quoi === "choix") return confirmerMessage(lu, demande.sorte, cle);
    return demande.quoi === "liste" ? listeMessage(lu, cle, await sien) : etalMessage(lu, cle);
  }
  const actif = demande.quoi === "prevenir";
  const reveil = deps.projectUrl ? `${deps.projectUrl.replace(/\/+$/, "")}${REVEIL_PATH}` : null;
  const reponse = await deps.rpc("discord_rappel", { p_discord_id: discordId, p_actif: actif, p_reveil: reveil });
  if (reponse?.["ok"] !== true) return refus(reponse, await sien);
  if (!actif) return carte(dit("Me prévenir", "Enlevé", "p3n", "gris", await sien), BOOSTERS_MESSAGES.arrete, [bouton("vert", "Remettre", BOOSTERS_BOUTONS.remettre)]);
  return carte(dit("Me prévenir", "Activé", "p3j", "vert", await sien), BOOSTERS_MESSAGES.note, [bouton("gris", "Enlever", BOOSTERS_BOUTONS.enlever)]);
}

/** Les boutons du panneau et du message privé ouvrent un message que le joueur est seul à voir ; les autres remplacent celui qui les porte. */
const NOUVEAUX: readonly string[] = [BOOSTERS_BOUTONS.ouvrir, BOOSTERS_BOUTONS.acheter, BOOSTERS_BOUTONS.prevenir, BOOSTERS_BOUTONS.arreter];

/** Un clic, sur le serveur du clan ou dans le message privé (là, Discord ne donne aucun serveur). */
export function boostersInteraction(interaction: Loose, sentAt: number, deps: Deps): Response {
  const clic = lireLInteraction(interaction);
  const demande = clic ? lireLaDemande(clic.id) : null;
  if (!clic || !demande || (clic.guilde !== null && (deps.guildId === "" || clic.guilde !== deps.guildId))) return direSeul(BOOSTERS_MESSAGES.wrongPlace);
  if (tropTard(sentAt, deps)) return direSeul(BOOSTERS_MESSAGES.late);
  return repondre(clic, NOUVEAUX.includes(clic.id) ? "seul" : "place", () => reponseAuClic(demande, clic.id, clic.joueur, clic.cle, deps).catch(() => carte(null, BOOSTERS_MESSAGES.down, [])), deps);
}

/* ---------- Le message privé du lundi ---------- */

export interface Rappel {
  discord: string;
  boosters: number;
  paliers: number;
  /** Les boosters offerts, toutes sortes comprises. */
  offerts: number;
  tenue: Tenue | null;
}

/** Les rappels rendus par la base ; une entrée mal formée est écartée. */
export function lireRappels(value: Loose | null): Rappel[] {
  const liste = value?.["ok"] === true ? value["rappels"] : null;
  if (!Array.isArray(liste)) return [];
  return liste.flatMap((item) => {
    const r = record(item);
    const discord = r?.["discord"];
    const boosters = compte(r?.["boosters"]);
    const paliers = compte(r?.["paliers"]);
    const offerts = compte(r?.["offerts"]);
    return typeof discord === "string" && SNOWFLAKE.test(discord) && boosters + paliers + offerts > 0 ? [{ discord, boosters, paliers, offerts, tenue: lireTenue(r?.["tenue"]) }] : [];
  });
}

type Comptes = Pick<Rappel, "boosters" | "paliers" | "offerts">;
export const totalDuRappel = (r: Comptes): number => r.boosters + r.paliers + r.offerts;
/** Ce que l'image dit en grand ; 0, ou plus que `BOOSTERS_MAX` : sans nombre. */
export const titreDuRappel = (total: number): string => (total > 0 && total <= BOOSTERS_MAX ? pluriel(total, "booster t'attend", "boosters t'attendent") : "Tes boosters t'attendent");

/** Le message privé : l'image, une ligne, puis les boutons. Sans image, le titre s'écrit. */
export function rappelMessage(r: Comptes, avecImage: boolean): Loose {
  const parts = [...(r.boosters > 0 ? [`${r.boosters} de loterie`] : []), ...(r.paliers > 0 ? [`${r.paliers} du pass`] : []), ...(r.offerts > 0 ? [pluriel(r.offerts, "offert", "offerts")] : [])];
  const lignes = [`${parts.join(", ")}.`, ...(r.boosters > 0 ? ["Tirage mardi à 21 h 30."] : [])];
  const total = totalDuRappel(r);
  const titre = titreDuRappel(total);
  return {
    flags: COMPONENTS_V2,
    components: [
      avecImage ? { type: 12, items: [{ media: { url: `attachment://${RAPPEL_FILE}` }, description: `${titre}.` }] } : { type: 10, content: `## ${titre}` },
      { type: 10, content: lignes.join(" ") },
      { type: 1, components: [bouton("vert", total > 1 ? "Ouvrir mes boosters" : "Ouvrir mon booster", BOOSTERS_BOUTONS.ouvrir), VOIR_LE_PASS, bouton("gris", "Ne plus me prévenir", BOOSTERS_BOUTONS.arreter)] },
    ],
    ...(avecImage ? { attachments: [{ id: 0, filename: RAPPEL_FILE, description: `${titre}.` }] } : {}),
    allowed_mentions: muet,
  };
}

/** Le fond du site, le Gaulois du joueur posé dessus. */
export async function imageDuRappel(fond: Image, tenue: Tenue | null): Promise<Uint8Array<ArrayBuffer>> {
  const image: Image = { ...fond, rgba: fond.rgba.slice() };
  const { x, y, echelle } = RAPPEL.gaulois;
  (tenue ? casesDuGaulois(tenue) : []).forEach((couleur, i) => {
    if (!couleur) return;
    const hex = couleur.length === 4 ? `#${[...couleur.slice(1)].map((c) => c + c).join("")}` : couleur;
    const teinte = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const gauche = x + (i % GAULOIS_LARGEUR) * echelle;
    const haut = y + Math.floor(i / GAULOIS_LARGEUR) * echelle;
    for (let yy = haut; yy < Math.min(image.hauteur, haut + echelle); yy++) {
      for (let xx = gauche; xx < Math.min(image.largeur, gauche + echelle); xx++) image.rgba.set(teinte, (yy * image.largeur + xx) * 4);
    }
  });
  return ecrirePng(image);
}

const INJOIGNABLE = new Set([50007, 10013, 50278]);
const refuse = (r: DiscordReply): "ferme" | "echec" => (INJOIGNABLE.has(Number(record(r.body)?.["code"])) ? "ferme" : "echec");

/**
 * Envoie un rappel. « ferme » : messages privés fermés, ou joueur parti ; « echec » : Discord a refusé, rien n'est parti. Un
 * message sans réponse de Discord, ou suivi d'une panne chez lui (500 et plus), a pu partir : il compte comme envoyé, pour ne jamais arriver deux fois.
 */
async function envoyer(r: Rappel, png: Uint8Array<ArrayBuffer> | null, deps: Deps): Promise<"envoye" | "ferme" | "echec"> {
  const canal = await deps.discord("POST", "/users/@me/channels", { body: { recipient_id: r.discord } });
  if (!canal) return "echec";
  if (canal.status >= 300) return refuse(canal);
  const id = record(canal.body)?.["id"];
  if (typeof id !== "string" || !SNOWFLAKE.test(id)) return "echec";
  const poste = await deps.discord("POST", `/channels/${id}/messages`, { body: rappelMessage(r, png !== null), ...(png ? { files: [{ name: RAPPEL_FILE, type: "image/png", bytes: png }] } : {}) });
  return !poste || poste.status < 300 || poste.status >= 500 ? "envoye" : refuse(poste);
}

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8" } });

async function prevenir(deps: Deps): Promise<void> {
  const rappels = lireRappels(await deps.rpc("rappels_a_envoyer", { p_nombre: RAPPELS_PAR_TIC }));
  if (rappels.length === 0) return;
  const index = await deps.commandes().catch(() => null);
  const fonds = new Map<number, Image | null>();
  const bilan = { envoye: 0, ferme: 0, echec: 0 };
  for (const r of rappels) {
    let resultat: "envoye" | "ferme" | "echec" = "echec";
    try {
      const total = totalDuRappel(r);
      const nombre = total > BOOSTERS_MAX ? 0 : total;
      if (!fonds.has(nombre)) {
        const adresse = index?.rappels?.find((f) => f.nombre === nombre)?.image;
        const octets = adresse ? await deps.siteImage(adresse) : null;
        const fond = octets ? await lirePng(octets) : null;
        fonds.set(nombre, fond && fond.largeur === RAPPEL.largeur && fond.hauteur === RAPPEL.hauteur ? fond : null);
      }
      const fond = fonds.get(nombre) ?? null;
      resultat = await envoyer(r, fond ? await imageDuRappel(fond, r.tenue) : null, deps);
    } catch (e) {
      deps.log(`rappel du lundi : ${e instanceof Error ? e.name : "erreur"}`);
    }
    bilan[resultat]++;
    if (resultat !== "envoye") await deps.rpc("rappel_rendu", { p_discord_id: r.discord, p_resultat: resultat });
  }
  deps.log(`rappel du lundi : ${bilan.envoye} partis, ${bilan.ferme} injoignables, ${bilan.echec} ratés`);
}

/** La porte que la base réveille. Sans secret : elle ne fait que ce que la base a décidé, à son heure, une fois par joueur. */
export async function rappelsTic(deps: Deps): Promise<Response> {
  if (deps.botId === "" || !(await deps.botAccepted())) return json({ ok: false, error: "jeton refusé" });
  deps.background(prevenir(deps));
  return json({ ok: true });
}
