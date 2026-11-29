/**
 * Le rayon « Cadres » de la boutique (demande du pilote, 17 novembre 2026 : « cadres animés », six choisis sur maquette,
 * puis « crée-en 20 de plus », « détaillé selon la rareté ») : vingt-six cadres animés en pixels pour la carte d'un membre,
 * dessinés dans `src/lib/fx/cadres-carte.ts`. Refaits fins le 28 novembre 2026 (« moins gros, plus fin, subtil », « beaucoup
 * plus d'animations que de cadre ») : un liseré de deux ou trois cases sur le bord de la carte, et leurs animations sur
 * l'image, d'autant plus nombreuses que la rareté monte. Les phrases ci-dessous disent ce qui bouge.
 *
 * Les règles, décidées par le serveur (migration `20261117001600_cadres_des_cartes.sql`, docs/DIRECTION.md, « Le rayon
 * Cadres ») : les mêmes que pour les finitions du rayon « Cartes ». Un cadre s'achète à la boutique au prix d'une bannière
 * de sa rareté, en un seul exemplaire ; jamais à la revente, et pas d'achat pendant un essai en mode GOD. Depuis le 29
 * novembre 2026, il sort aussi du booster des cadres (`boosters-cosmetiques.ts`) : un exemplaire déjà à soi y est un double,
 * qui se vend au marché. Le membre en montre un, ou aucun. La liste ci-dessous et celle du serveur sont les mêmes : un test les compare.
 * Les raretés sont une proposition de Claude, à changer si le pilote le demande.
 */
import type { RareteDeBanniere } from "../../../supabase/functions/code-discord/bannieres/commun.ts";
import type { CadreDeCarte } from "../fx/cadres-carte";

export type IdDeCadre = CadreDeCarte;

export interface CadreDuRayon {
  id: IdDeCadre;
  nom: string;
  rarete: RareteDeBanniere;
  /** Ce que le cadre montre, en une phrase : la fiche du rayon. */
  description: string;
}

const NOMS_ET_RARETES: Readonly<Record<IdDeCadre, readonly [string, RareteDeBanniere, string]>> = {
  corde: ["Corde", "commun", "Une torsade de chanvre fine, qui tourne doucement sur elle-même, et un reflet qui en fait le tour."],
  bois: ["Bois verni", "commun", "Des lattes vernies et leurs clous, où glisse une lumière."],
  pierre: ["Pierre moussue", "commun", "Des blocs fins où la mousse s'allume, et des lucioles qui passent au bas de la carte."],
  fer: ["Fer riveté", "commun", "De l'acier brossé, un rivet par plaque, et un éclat qui court."],
  lierre: ["Lierre", "peu-commun", "Une liane au bord de l'image : ses feuilles se balancent, ses fleurs s'ouvrent et se referment."],
  vagues: ["Vagues", "peu-commun", "La houle roule tout autour de l'image avec son écume, et des bulles montent le long des côtés."],
  damier: ["Damier", "peu-commun", "Des cases noires et blanches qui défilent, et un filet d'or où passe une lumière."],
  tartan: ["Tartan du clan", "peu-commun", "Un tissage rouge, vert et or qui glisse, et sa frange qui bouge doucement."],
  sablier: ["Sablier", "peu-commun", "Le sable tombe grain à grain le long des côtés, s'amasse dans les coins, puis redescend."],
  tricolore: ["Tricolore", "peu-commun", "Trois filets bleu, blanc et rouge, parcourus d'une onde comme un drapeau dans le vent."],
  braise: ["Braise", "peu-commun", "Des braises qui rougeoient, une chaleur qui monte du bas et des escarbilles qui s'envolent."],
  givre: ["Givre", "peu-commun", "Le givre gagne les coins puis se retire, et des flocons tombent le long des bords."],
  "or-liquide": ["Or liquide", "epique", "La lumière coule dans l'or, des gouttes se forment sous le bord du haut et tombent."],
  runes: ["Runes", "epique", "Des runes gravées au bord de l'image s'allument l'une après l'autre."],
  lave: ["Lave", "epique", "Un basalte fendu de lave qui coule, une chaleur qui ondule et des étincelles qui montent."],
  circuit: ["Circuit", "epique", "Des signaux font le tour de la piste et allument, au bout des pistes, des plots de lumière."],
  rubis: ["Rubis", "epique", "Une monture d'or sertie de rubis qui étincellent tour à tour, et leur lumière rouge sur l'image."],
  aurore: ["Aurore", "mystique", "Des voiles de lumière pendent du haut et ondulent, des étoiles s'allument lentement."],
  toxique: ["Toxique", "mystique", "Une vase verte déborde du haut et goutte, des bulles montent et crèvent."],
  neon: ["Néon", "mystique", "Deux tubes, rose et bleu, où court une lumière, et des ampoules qui s'allument en vague."],
  galaxie: ["Galaxie", "mystique", "Une nébuleuse dérive au bord de l'image, une comète en fait le tour."],
  foudre: ["Foudre", "legendaire", "L'électricité court sur le liseré, des nuages roulent, et des éclairs partent du bord."],
  "arc-en-ciel": ["Arc-en-ciel", "legendaire", "Toutes les couleurs ondulent et changent quand la carte penche, comme une carte holographique."],
  glitch: ["Glitch", "legendaire", "Le liseré se décale en rouge et en cyan par à-coups, des barres d'image sautent au bord."],
  plasma: ["Plasma", "legendaire", "Une énergie rose et bleue, des arcs qui jaillissent du bord et des orbes qui font le tour."],
  soleil: ["Soleil", "legendaire", "Un astre brille au bord du haut, ses rayons tournent lentement, deux lumières font le tour."],
};

/** Les cadres du rayon, du plus commun au plus rare, dans l'ordre de la liste ci-dessus. */
export const CADRES: readonly CadreDuRayon[] = (Object.keys(NOMS_ET_RARETES) as IdDeCadre[]).map((id) => {
  const [nom, rarete, description] = NOMS_ET_RARETES[id];
  return { id, nom, rarete, description };
});

const PAR_ID: ReadonlyMap<string, CadreDuRayon> = new Map(CADRES.map((c) => [c.id, c]));

/** Le cadre de ce nom, ou `null` : un nom que le rayon ne connaît pas est ignoré. */
export const cadreParId = (id: string | null | undefined): CadreDuRayon | null => (id ? (PAR_ID.get(id) ?? null) : null);

/* ---------- Ce que le serveur répond ---------- */

/** `get_mes_cadres` : le solde du membre, les prix par rareté, ses cadres et celui qu'il montre. */
export interface MesCadres {
  solde: number;
  peutAcheter: boolean;
  prix: Readonly<Partial<Record<RareteDeBanniere, number>>>;
  possedes: readonly IdDeCadre[];
  porte: IdDeCadre | null;
}

const objet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const entier = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** Lit la réponse de `get_mes_cadres`. `null` : illisible. Un cadre ou une rareté inconnue est ignoré. */
export function lireMesCadres(raw: unknown): MesCadres | null {
  if (!objet(raw) || raw["ok"] !== true || !entier(raw["solde"]) || typeof raw["peut_acheter"] !== "boolean" || !objet(raw["prix"]) || !Array.isArray(raw["cadres"])) return null;
  const prix: Partial<Record<RareteDeBanniere, number>> = {};
  for (const { rarete } of CADRES) {
    const p = raw["prix"][rarete];
    if (entier(p) && p > 0) prix[rarete] = p;
  }
  const possedes = raw["cadres"].flatMap((f) => {
    const connu = objet(f) && typeof f["cadre"] === "string" ? cadreParId(f["cadre"]) : null;
    return connu ? [connu.id] : [];
  });
  const porte = typeof raw["porte"] === "string" ? (cadreParId(raw["porte"])?.id ?? null) : null;
  return { solde: raw["solde"], peutAcheter: raw["peut_acheter"], prix, possedes, porte: porte && possedes.includes(porte) ? porte : null };
}

/** Pourquoi le serveur a refusé, en clair. */
export const REFUS_DES_CADRES: Readonly<Record<string, string>> = {
  not_signed_in: "Connectez-vous pour acheter.",
  suspended: "Ce compte est suspendu.",
  not_validated: "Réservé aux membres validés.",
  no_gaulois: "Créez d'abord votre Gaulois.",
  unknown_cadre: "Ce cadre n'existe pas.",
  deja_possede: "Vous avez déjà ce cadre.",
  pas_possede: "Vous n'avez pas ce cadre.",
  prix_change: "Le prix vient de changer : fermez cette fenêtre pour voir le nouveau.",
  solde_insuffisant: "Il vous manque des statères.",
  mode_god: "Pas d'achat de cadre pendant un essai en mode GOD.",
  rate_limited: "Trop de demandes : réessayez dans un instant.",
};
export const refusDeCadre = (code: string | null | undefined): string => (code && REFUS_DES_CADRES[code]) || "Le serveur n'a pas répondu comme prévu : réessayez.";
