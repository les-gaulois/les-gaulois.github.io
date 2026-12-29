/**
 * Les salons Discord vus de la Direction (migration `20261229000500_direction_messages_et_salons.sql`) : le robot relève les salons,
 * les vocaux et les rôles, l'admin choisit dans la liste, plus aucun lien à copier. Ici, de quoi relire la réponse du serveur sans
 * rien inventer, et l'état de chaque réglage en une couleur et un mot. Les noms sont repris de Discord lettre pour lettre.
 */
import type { DiscordCalls } from "./discord-appels";
import { etatDesAppels, etatDuSalon, type Etat } from "./discord-etat";
import type { RobotSalon, RobotSalonId } from "./discord-salons";

/** `alliance` n'est plus montré depuis le 29 décembre 2026 (demande du pilote) : son réglage, s'il existe, reste au serveur. */
export type CleDeSalon = Exclude<RobotSalonId, "alliance"> | "appels";

export interface TexteDeSalon {
  id: CleDeSalon;
  nom: string;
  icone: "cor" | "coupe" | "panier" | "balance" | "epee" | "de" | "drapeau" | "ensemble" | "crane" | "loupe";
  groupe: "clan" | "prive";
  /** Ce qui y part. */
  quoi: string;
  /** Ce qui se passe tant qu'il n'est pas branché. */
  sans: string;
  /** Sans salon choisi, il suit celui-là. */
  suit?: string;
}

export const TEXTES_DES_SALONS: readonly TexteDeSalon[] = [
  { id: "nouvelles", nom: "Les nouvelles", icone: "cor", groupe: "clan", quoi: "La gazette, les alertes, les paliers, les messages du jour, la première victoire d'un nouveau et la course du soir.", sans: "Le robot prend le lien de secours du site, s'il existe. Sinon, rien ne part." },
  { id: "victoires", nom: "Les victoires", icone: "coupe", groupe: "clan", quoi: "Chaque victoire du clan, avec l'image de la carte et les Gaulois de la partie. Une quarantaine de messages par jour : prenez un salon à part.", sans: "Le robot prend le lien de secours du site, s'il existe. Sinon, rien ne part." },
  { id: "achats", nom: "Les achats du village", icone: "panier", groupe: "clan", quoi: "Chaque objet reçu dans Mon Gaulois, en image, sous le nom Discord du joueur, sans le prix.", sans: "Sans salon choisi, les achats partent avec les nouvelles.", suit: "Avec les nouvelles" },
  { id: "marche", nom: "Le marché", icone: "balance", groupe: "clan", quoi: "Chaque nouvelle offre et demande du marché, en image.", sans: "Sans salon choisi, elles partent avec les achats.", suit: "Avec les achats" },
  { id: "duels", nom: "Les duels", icone: "epee", groupe: "clan", quoi: "Chaque victoire d'un Gaulois sur un autre en duel de cartes, en image.", sans: "Sans salon choisi, les duels partent avec les achats.", suit: "Avec les achats" },
  { id: "casino", nom: "Le casino", icone: "de", groupe: "clan", quoi: "Chaque coup qui gagne 1 000 statères ou plus, avec sa vraie chance.", sans: "Sans salon choisi, les gains partent avec les achats.", suit: "Avec les achats" },
  { id: "appels", nom: "Les appels à jouer", icone: "drapeau", groupe: "clan", quoi: "Chaque appel lancé dans Mon Gaulois, avec la mention d'un rôle si le membre la coche.", sans: "Les appels ne partent pas sur Discord." },
  { id: "encadrement", nom: "L'équipe gauloise", icone: "ensemble", groupe: "prive", quoi: "Chaque demande d'adhésion dès son arrivée, un rappel après 24 heures, et le compte rendu des sauvegardes. Sans aucun nom.", sans: "Le robot prend le lien de secours du site, s'il existe : les demandes ne s'annoncent alors que dans l'heure. Sinon, rien ne part." },
  { id: "defaites", nom: "Les défaites", icone: "crane", groupe: "prive", quoi: "Chaque défaite, partie rejouée, avec les points gagnés et perdus de chacun sur 30 jours.", sans: "Rien ne part tant qu'il n'est pas branché." },
  { id: "suivi", nom: "Le suivi des joueurs", icone: "loupe", groupe: "prive", quoi: "Le dossier d'un joueur qui ne rapporte presque rien au clan, ou à inviter en équipe, avec ses boutons.", sans: "Rien ne part tant qu'il n'est pas branché." },
];

export interface Canal {
  id: string;
  nom: string;
  groupe: string | null;
  /** Le robot peut y écrire. Faux : Discord ne lui donne pas le droit d'ouvrir ce salon. */
  ouvre: boolean;
}
export interface Vocal {
  id: string;
  nom: string;
  /** Le nombre de places ; 0 : sans limite. */
  places: number;
}
export interface Branchement {
  canal: string;
  erreur: string | null;
  attend: boolean;
}
export interface SalonsDeDiscord {
  releveLe: string | null;
  bientot: boolean;
  canaux: Canal[];
  vocaux: Vocal[];
  roles: { id: string; nom: string }[];
  usages: Partial<Record<string, { canal: string | null; statut: number }>>;
  branchements: Partial<Record<string, Branchement>>;
}

const objet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const texte = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : null);
/** Les lignes qui ont un numéro et un nom ; les autres sont laissées de côté. */
const nommes = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((l): l is Record<string, unknown> => objet(l) && texte(l["id"]) !== null && texte(l["nom"]) !== null) : []);
const table = <X>(x: unknown, lire: (v: Record<string, unknown>) => X | null): Partial<Record<string, X>> =>
  objet(x) ? Object.fromEntries(Object.entries(x).flatMap(([k, v]) => {
    const lu = objet(v) ? lire(v) : null;
    return lu ? [[k, lu]] : [];
  })) : {};

/** Pourquoi des salons sont grisés, et quoi faire ; `null` : le robot peut écrire partout. */
export function salonsFermes(canaux: readonly Pick<Canal, "ouvre">[]): string | null {
  const n = canaux.filter((x) => !x.ouvre).length;
  if (n === 0) return null;
  const quoi = n === canaux.length ? "Le robot voit ces salons, mais n'a pas le droit d'y écrire." : "Salons grisés : le robot n'a pas le droit d'y écrire.";
  return `${quoi} Dans Discord, ouvrez « Paramètres du serveur », « Rôles », « Le Gaulois », et cochez « Gérer les webhooks ». Rouvrez cette page deux minutes après.`.replace(/« /g, "«\u00a0").replace(/ »/g, "\u00a0»");
}

/** La réponse de `get_direction_salons`. `null` : illisible. */
export function lireSalons(brut: unknown): SalonsDeDiscord | null {
  if (!objet(brut) || brut["ok"] !== true) return null;
  return {
    releveLe: texte(brut["releve_le"]),
    bientot: brut["bientot"] === true,
    canaux: nommes(brut["canaux"]).map((l) => ({ id: String(l["id"]), nom: String(l["nom"]), groupe: texte(l["groupe"]), ouvre: l["ouvre"] === true })),
    vocaux: nommes(brut["vocaux"]).map((l) => ({ id: String(l["id"]), nom: String(l["nom"]), places: typeof l["places"] === "number" ? l["places"] : 0 })),
    roles: nommes(brut["roles"]).map((l) => ({ id: String(l["id"]), nom: String(l["nom"]) })),
    usages: table(brut["usages"], (v) => (typeof v["statut"] === "number" ? { canal: texte(v["canal"]), statut: v["statut"] } : null)),
    branchements: table(brut["branchements"], (v) => (texte(v["canal"]) ? { canal: String(v["canal"]), erreur: texte(v["erreur"]), attend: v["attend"] === true } : null)),
  };
}

/** Pourquoi le robot n'a pas pu ouvrir un salon, et quoi faire. */
export function pourquoiPasOuvert(erreur: string): string {
  switch (erreur) {
    case "droit":
      return "Le robot « Le Gaulois » n'a pas le droit « Gérer les webhooks » dans ce salon. Donnez-le-lui dans les réglages de Discord, puis recommencez.";
    case "disparu":
      return "Ce salon n'existe plus dans Discord. Choisissez-en un autre.";
    case "plein":
      return "Ce salon a déjà ses 15 webhooks, le plus que Discord accepte. Retirez-en un dans Discord, ou choisissez un autre salon.";
    case "injoignable":
      return "Discord n'a pas répondu. Recommencez dans un moment.";
    default:
      return "Discord a refusé d'ouvrir ce salon. Choisissez-en un autre.";
  }
}

/** Les réglages dont le salon a disparu de Discord, ou que le robot n'a pas pu ouvrir. */
export const salonsEnPanne = (s: SalonsDeDiscord): CleDeSalon[] => TEXTES_DES_SALONS.map((t) => t.id).filter((id) => s.usages[id]?.statut === 404 || !!s.branchements[id]?.erreur);

export interface EtatDeSalon extends Etat {
  branche: boolean;
  /** Le nom du salon Discord, tel quel ; `null` : inconnu. */
  canal: string | null;
}

/**
 * L'état d'un réglage. L'ouverture en cours ou ratée d'abord, puis le salon disparu, puis le dernier essai (`discord-etat.ts`).
 * `robot` et `appels` : ce que rendent `get_discord_salons` et `get_discord_calls` ; `null` : pas lus.
 */
export function etatDeSalon(t: TexteDeSalon, vu: SalonsDeDiscord | undefined, robot: readonly RobotSalon[] | null, appels: DiscordCalls | null): EtatDeSalon {
  const ligne = t.id === "appels" ? null : (robot?.find((r) => r.id === t.id) ?? null);
  const pose = t.id === "appels" ? appels?.set === true : ligne?.set === true;
  const usage = vu?.usages[t.id];
  const b = vu?.branchements[t.id];
  const nom = (id: string | null | undefined) => vu?.canaux.find((c) => c.id === id)?.nom ?? null;
  const reste = { branche: pose, canal: pose ? nom(usage?.canal) : null };
  if (b?.attend) return { ton: "ally", mot: "Le robot l'ouvre", ...reste, canal: nom(b.canal) };
  if (b?.erreur) return { ton: "danger", mot: "Pas ouvert", ...reste, canal: nom(b.canal) };
  if (pose && usage?.statut === 404) return { ton: "danger", mot: "Salon disparu", ...reste };
  if (!pose && (t.id === "appels" ? appels === null : ligne === null)) return { ton: "muted", mot: "État non lu", ...reste };
  if (!pose) {
    if (t.suit) return { ton: "ally", mot: t.suit, ...reste };
    return ligne ? { ...etatDuSalon(ligne), ...reste } : { ton: "muted", mot: "Pas branché", ...reste };
  }
  return { ...(ligne ? etatDuSalon(ligne) : etatDesAppels(appels!)), ...reste };
}
