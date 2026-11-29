/**
 * L'écran de « La main de Gaulois » (phase 3 du chantier, 28 novembre 2026) : ce que l'écran écrit et calcule autour du
 * moteur, sans rien décider. Le serveur tire, garde et résout tout (`contrat-main.ts`) ; ce fichier dit les cartes en mots
 * (rôle, effets en mots d'OpenFront, famille et son bonus, rareté), propose les combinaisons de la main, range la main par
 * famille et compte ce que l'écran annonce avant de poser. Les mots sont ceux de la maquette jouable v21 validée par le
 * pilote le 28 novembre 2026 ; les chiffres viennent des règles du moteur (`REGLES`, `FAMILLES`). Depuis la version 2 des
 * règles (29 novembre 2026), une carte dit son effet et son emplacement, plus de rôle ni de mots-clés ; les fronts ont leurs
 * mots (`FRONTS_EN_MOTS`).
 */
import {
  CARTE_DE_LA_MAIN,
  EMPLACEMENTS,
  FAMILLES,
  FAMILLES_DE_FAMILIERS,
  MOTS,
  RANGS_DE_FAMILIERS,
  RARETES,
  REGLES,
  FRONTS,
  PIEGE,
  bonusDe,
  cartesDuPaquet,
  effetEnBref,
  refusDeLaPose,
  scoreDe,
  texteDeLEffet as texteDeLEffetDeLaCarte,
  texteDeLaRarete,
  texteDuFamilier,
  type BonusDeFamille,
  type Camp,
  type CarteDeLaMain,
  type Mot,
} from "../../../supabase/functions/code-discord/duel/main/index";
import { CATALOGUE_DU_DUEL } from "../../../supabase/functions/code-discord/duel/catalogue";
import { PANOPLIES } from "../../../supabase/functions/code-discord/duel/effets";
import { nomDeLObjet } from "./ecran-duel";

/* ---------- Les cartes en mots ---------- */

/** Le nom de chaque effet à l'écran (tableau des noms validé le 26 novembre 2026) : ce qu'il fait parle OpenFront. */
export const NOMS_DES_EFFETS: Readonly<Record<Mot, string>> = {
  rempart: "Poste de défense",
  regal: "Ville",
  vif: "Renfort",
  ardeur: "Port",
  assomme: "Embargo",
  perce: "Débarquement",
  rage: "Contre-attaque",
  epines: "Riposte",
  brule: "Retombées",
  gel: "Blocus",
  saigne: "Encerclement",
  elan: "Offensive",
  lourd: "Navire de guerre",
  inarretable: "MIRV",
  muraille: "Lance-missiles SAM",
  execute: "Bombe atomique",
  vampire: "Annexion",
  voleElan: "Trahison",
  plein: "Usine",
  infatigable: "Silo à missiles",
  reveil: "Reconstruction",
  purge: "Percée",
  antiFatigue: "Réserves",
};

/** Ce que fait un effet, avec le chiffre `n` de la carte, en suivant le moteur (`resoudre`, `scoreDe`). */
export function texteDeLEffet(mot: Mot, n: number): string {
  const R = REGLES;
  switch (mot) {
    case "rempart":
      return "Si tu perds la manche, ta défense arrête 1 de plus.";
    case "regal":
      return "Te rend 1 de territoire.";
    case "vif":
      return "Ouvre une place de plus dans ta pose.";
    case "ardeur":
      return `Compte comme une pièce de n'importe quelle famille dans une alliance, s'il y en a déjà ${R.portMin} vraies.`;
    case "assomme":
      return `L'autre a ${R.embargo} de force en moins à la manche suivante.`;
    case "perce":
      return "La défense d'en face arrête 1 de moins.";
    case "rage":
      return "1 de force en plus quand tu as moins de territoire que l'autre.";
    case "epines":
      return "Si l'autre gagne la manche, il perd 1 de territoire.";
    case "brule":
      return "L'autre perd 1 de territoire, quoi qu'il arrive.";
    case "gel":
      return `L'autre pose 1 carte de moins à la manche suivante, jamais moins de ${R.poseMin}.`;
    case "saigne":
      return "Si tu gagnes la manche, l'autre perd 1 de territoire à la manche suivante.";
    case "elan":
      return `1 de force en plus à ta manche suivante, ${R.elanMax} au plus par pose.`;
    case "lourd":
      return `${R.navire * n} de force en plus, mais prend ${1 + n} places.`;
    case "inarretable":
      return "Si tu gagnes la manche, la défense d'en face n'arrête rien.";
    case "muraille":
      return `Si tu perds la manche, ta défense arrête ${R.muraille * n} de plus.`;
    case "execute":
      return `${n} de force en plus quand l'autre a ${R.seuilAtomique} de territoire ou moins.`;
    case "vampire":
      return `Si tu gagnes la manche, tu reprends jusqu'à ${R.annexion} du territoire que tu lui prends.`;
    case "voleElan":
      return "Tu prends la force d'avance de l'autre pour la manche suivante.";
    case "plein":
      return `${R.usine} de force en plus à ta pose.`;
    case "infatigable":
      return `Si tu perds la manche, l'autre perd quand même ${R.silo * n} de territoire.`;
    case "reveil":
      return `Te rend la moitié du territoire perdu à la manche d'avant, ${R.reconstructionMax} au plus.`;
    case "purge":
      return "Arrête l'encerclement qui te frappe.";
    case "antiFatigue":
      return "L'usure te coûte un quart de moins.";
  }
}

/** Le nom de chaque emplacement (`EMPLACEMENTS`) : depuis la version 2 des règles, il ne fait que les combinaisons. */
export const NOMS_DES_EMPLACEMENTS: readonly string[] = ["Arme", "Tête", "Haut", "Pieds", "Bas"];

/** Les fronts d'une manche (`FRONTS` du moteur), dans leur ordre : le nom, ce qui change, et en bref pour le ruban. */
export const FRONTS_EN_MOTS: readonly { nom: string; texte: string; bref: string }[] = [
  { nom: "Calme", texte: "Rien ne change.", bref: "FRONT CALME" },
  { nom: "Guerre totale", texte: "Le coup compte double.", bref: "GUERRE TOTALE : COUP DOUBLE" },
  { nom: "Bombardement", texte: `Le coup frappe ${REGLES.bombardement} de plus par arme du gagnant.`, bref: `BOMBARDEMENT : PLUS ${REGLES.bombardement} PAR ARME` },
  { nom: "Assaut général", texte: "Les assauts groupés comptent une fois de plus.", bref: "ASSAUT GÉNÉRAL : PLUS 1 FOIS" },
  { nom: "Pillage", texte: "Le gagnant reprend la moitié du coup en territoire.", bref: "PILLAGE : MOITIÉ REPRISE" },
  { nom: "Petite troupe", texte: `${REGLES.petiteTroupe} places au plus.`, bref: `PETITE TROUPE : ${REGLES.petiteTroupe} CARTES` },
  { nom: "Mobilisation", texte: "Une place de plus.", bref: "MOBILISATION : PLUS 1 PLACE" },
];
if (FRONTS_EN_MOTS.length !== FRONTS.length) throw new Error("fronts en mots incomplets");

/** Le nom de chaque combinaison, dans l'ordre de `COMBINAISONS`. */
export const NOMS_DES_COMBINAISONS = ["Sans combinaison", "Assaut groupé", "Assaut groupé", "Alliance", "Armée complète", "Bombe H"] as const;
/** Ce qui fait chaque combinaison (la règle de `scoreDe` du moteur), dans l'ordre de `COMBINAISONS`. */
export const RECETTES_DES_COMBINAISONS = ["", "2 du même emplacement", "3 du même emplacement", "Une famille complète", "Un de chaque emplacement", "5 emplacements, 1 famille"] as const;

/** Un multiplicateur en centièmes, en mots : 150 → « 1,5 », 400 → « 4 ». */
export function enFois(centiemes: number): string {
  const e = Math.floor(centiemes / 100);
  const r = centiemes % 100;
  return r ? `${e},${String(r).padStart(2, "0").replace(/0$/, "")}` : String(e);
}

/** Le nom d'une famille (de 0 à 15), celui des panoplies du site. */
export function nomDeLaFamille(fam: number): string {
  const f = FAMILLES[fam];
  return f ? ((PANOPLIES as Record<string, { nom: string }>)[f.id]?.nom ?? f.id) : "";
}

/** Le bonus d'une famille une fois l'alliance faite, en mots, tiré de ses chiffres. */
export function texteDuBonus(b: BonusDeFamille): string {
  const t: string[] = [];
  if (b.vie) t.push(`${b.vie} de territoire en plus, et autant de plus au maximum.`);
  if (b.bas) t.push(`Ton ravitaillement rend ${b.bas} de plus.`);
  if (b.garde) t.push(`Ta défense arrête ${b.garde} de plus.`);
  if (b.usureMoins && b.usureAdverse) t.push(`L'usure te coûte ${b.usureMoins} de moins, et ${b.usureAdverse} de plus à l'autre.`);
  else if (b.usureMoins) t.push(`L'usure te coûte ${b.usureMoins} de moins.`);
  else if (b.usureAdverse) t.push(`L'usure coûte ${b.usureAdverse} de plus à l'autre.`);
  if (b.pieds) t.push(`Chaque transport donne ${b.pieds} de force de plus.`);
  if (b.fanfare) t.push(`Une manche gagnée donne ${b.fanfare} de force en plus à la suivante.`);
  if (b.rage) t.push(`${b.rage} de force en plus quand tu as moins de territoire que l'autre.`);
  if (b.fusee) t.push(`Ta pose suivante a ${b.fusee} de force en plus, une fois par duel.`);
  if (b.armes) t.push(`Tes attaques ont ${b.armes} de force en plus.`);
  if (b.foisArmee) t.push(`L'armée complète compte fois ${enFois(b.foisArmee)}.`);
  if (b.foisAlliance) t.push(`Les alliances comptent fois ${enFois(b.foisAlliance)}.`);
  return t.join(" ");
}

/** Une carte de la main, pour l'écran. */
export interface FicheDeLaMain {
  id: string;
  emplacement: (typeof EMPLACEMENTS)[number];
  nom: string;
  rarete: (typeof RARETES)[number];
  /** La force écrite sur la carte : 10, et 25 de plus pour une légendaire, de saison ou divine (version 2). */
  force: number;
  /** Le nom de son emplacement (`NOMS_DES_EMPLACEMENTS`), et son effet en mots puis en bref (« Fois 1,25 », « Piège »). */
  role: string;
  roleTexte: string;
  effetBref: string;
  piege: boolean;
  effets: readonly { mot: Mot; nom: string; texte: string }[];
  /** La famille : son rang (-1 : aucune), son nom, ses pièces pour l'alliance et son bonus. */
  famille: number;
  nomDeFamille: string | null;
  pieces: number;
  bonus: string | null;
  /** Le bonus de la rareté en mots, ou null. */
  rareteTexte: string | null;
  /** Sa place dans le catalogue du duel, et le nombre de cartes. */
  numero: number;
  total: number;
}

const FICHES = new Map<string, FicheDeLaMain | null>();
const MOTS_INDEX = new Map<Mot, number>(MOTS.map((m, i) => [m, i]));
const TOTAL = Object.keys(CATALOGUE_DU_DUEL).length;
/** La fiche d'un objet du catalogue, ou null s'il n'y est pas. */
export function ficheDeLaMain(id: string): FicheDeLaMain | null {
  if (FICHES.has(id)) return FICHES.get(id) ?? null;
  const c = CARTE_DE_LA_MAIN.get(id);
  const o = (CATALOGUE_DU_DUEL as Record<string, { m?: readonly (readonly [string] | readonly [string, number])[] }>)[id];
  let fiche: FicheDeLaMain | null = null;
  if (c && o) {
    const effets: { mot: Mot; nom: string; texte: string }[] = [];
    for (const [m] of o.m ?? []) {
      const mot = m as Mot;
      const n = c.k[MOTS_INDEX.get(mot) ?? -1] ?? 0;
      if (n > 0 && !effets.some((e) => e.mot === mot)) effets.push({ mot, nom: NOMS_DES_EFFETS[mot], texte: texteDeLEffet(mot, n) });
    }
    const emplacement = EMPLACEMENTS[c.slot]!;
    fiche = {
      id,
      emplacement,
      nom: nomDeLObjet(emplacement, id),
      rarete: RARETES[c.rar]!,
      force: REGLES.force + REGLES.navire * (c.k[MOTS_INDEX.get("lourd")!] ?? 0) + REGLES.forceDeLEffet[c.rar]!,
      role: NOMS_DES_EMPLACEMENTS[c.slot]!,
      roleTexte: texteDeLEffetDeLaCarte(c),
      effetBref: effetEnBref(c),
      piege: c.effet === PIEGE,
      effets,
      famille: c.fam,
      nomDeFamille: c.fam >= 0 ? nomDeLaFamille(c.fam) : null,
      pieces: c.pieces,
      bonus: c.fam >= 0 ? texteDuBonus(bonusDe(c.fam)) : null,
      rareteTexte: texteDeLaRarete(c.rar),
      numero: c.rang,
      total: TOTAL,
    };
  }
  FICHES.set(id, fiche);
  return fiche;
}

/** Les causes d'un mouvement de territoire (`Mouvement.cause` du moteur), en mots. */
export const CAUSES: Readonly<Record<string, string>> = {
  coup: "Le coup",
  vampire: "Annexion",
  epines: "Riposte",
  infatigable: "Silo à missiles",
  brule: "Retombées",
  regal: "Ville",
  reveil: "Reconstruction",
  tete: "Commandement",
  bas: "Ravitaillement",
  saigne: "Encerclement",
  usure: "Usure",
  melee: "La mêlée",
  pillage: "Le pillage",
};

/** Les parts d'une force ou d'un score (`detailDuScore` du moteur), en mots. */
export const PARTS: Readonly<Record<string, string>> = {
  base: "Force",
  lourd: "Navire de guerre",
  rage: "Contre-attaque",
  execute: "Bombe atomique",
  "famille-armes": "La forge",
  offensive: "Force d'avance",
  fusee: "La fusée",
  embargo: "Embargo",
  "famille-rage": "Les bêtes",
  plein: "Usine",
  rarete: "Rareté",
  familier: "Familier",
  effet: "Effet de la carte",
};

/* ---------- Les familiers ---------- */

/**
 * La famille et la rareté d'un familier dans le moteur, en mots : son bonus de compagnon ; null pour une famille ou une
 * rareté que le moteur ne connaît pas (le serveur peut en rendre une, par exemple aucun familier : -1). Ne lève jamais :
 * le 29 novembre 2026, un familier de la machine inconnu a laissé l'écran du duel vide.
 */
export const texteDuCompagnon = (fam: number | null | undefined, rang: number | null | undefined): string | null =>
  typeof fam === "number" && typeof rang === "number" && REGLES.familiers[fam]?.[rang] !== undefined ? texteDuFamilier(fam, rang) : null;
/** La famille d'un familier du moteur (0 Ferme à 4 Drôles), en mots. */
export const nomDeLaFamilleDuFamilier = (fam: number): string => FAMILLES_DE_FAMILIERS[fam] ?? "";
/** La rareté d'un familier du moteur (0 commun à 4 légendaire). */
export const rareteDuFamilier = (rang: number): string => RANGS_DE_FAMILIERS[rang] ?? "commun";

/* ---------- La main ---------- */

/** Les cartes d'une main, par place dans le paquet. */
export const cartesDesPlaces = (paquet: readonly string[], places: readonly number[]): CarteDeLaMain[] => cartesDuPaquet(places.map((p) => paquet[p]!));

/** Le masque d'une pose sur la main du camp (le bit i : la i-ème carte de la main). -1 : une place qui n'est pas en main. */
export function masqueDesPlaces(main: readonly number[], places: readonly number[]): number {
  let m = 0;
  for (const p of places) {
    const i = main.indexOf(p);
    if (i < 0 || m & (1 << i)) return -1;
    m |= 1 << i;
  }
  return m;
}

/** Une combinaison proposée : les places de la main à poser, son score et son nom. */
export interface CombinaisonProposee {
  places: number[];
  score: number;
  nom: string;
}

/**
 * Les meilleures poses de la main, une par combinaison (les assauts groupés ensemble, une alliance par famille), essayées
 * toutes par le moteur : le plus gros score, puis le moins de cartes. Sans les poses sans combinaison. Rend `combien` au plus.
 */
export function combinaisonsDeLaMain(c: Camp, a: Camp, combien = 2): CombinaisonProposee[] {
  const n = c.main.length;
  const meilleures = new Map<string, CombinaisonProposee>();
  for (let m = 1; m < 1 << n; m++) {
    if (refusDeLaPose(c, m)) continue;
    const places = c.main.filter((_, i) => m & (1 << i));
    if (places.length > REGLES.pose + 1) continue;
    const P = places.map((p) => c.paquet[p]!);
    const [score, k] = scoreDe(P, c, a);
    if (!k) continue;
    const fam = k === 3 ? familleDeLAlliance(P) : -1;
    const cle = k === 3 ? `alliance:${fam}` : k <= 2 ? "assaut" : String(k);
    const d = meilleures.get(cle);
    if (!d || score > d.score || (score === d.score && places.length < d.places.length)) {
      meilleures.set(cle, { places, score, nom: k === 3 ? `Alliance ${nomDeLaFamille(fam)}` : NOMS_DES_COMBINAISONS[k]! });
    }
  }
  return [...meilleures.values()].sort((x, y) => y.score - x.score || x.places.length - y.places.length).slice(0, combien);
}
/** La famille qui a le plus de pièces dans la pose (celle de son alliance). */
function familleDeLAlliance(P: readonly CarteDeLaMain[]): number {
  const n = new Map<number, number>();
  for (const x of P) if (x.fam >= 0) n.set(x.fam, (n.get(x.fam) ?? 0) + 1);
  let best = -1;
  for (const [f, k] of n) if (best < 0 || k > (n.get(best) ?? 0)) best = f;
  return best;
}

/** Les couleurs des familles dans la main (celles des rôles du duel actuel) ; le rouge reste aux cartes à jeter. */
export const COULEURS_DES_FAMILLES = ["#1f9a4b", "#2f6bff", "#f5760f", "#8b5cf6"] as const;

/** Une famille d'au moins deux pièces dans la main et la pose : son rang, son nombre, ses pièces, sa couleur. */
export interface FamilleDeLaMainEnJeu {
  fam: number;
  n: number;
  pieces: number;
  couleur: string;
  /** Assez de pièces pour l'alliance. */
  prete: boolean;
}

/** Les familles d'au moins deux pièces parmi ces cartes, de la plus nombreuse à la moins nombreuse, chacune avec sa couleur. */
export function famillesEnJeu(ids: readonly string[]): FamilleDeLaMainEnJeu[] {
  const n = new Map<number, number>();
  for (const id of ids) {
    const c = CARTE_DE_LA_MAIN.get(id);
    if (c && c.fam >= 0) n.set(c.fam, (n.get(c.fam) ?? 0) + 1);
  }
  return [...n.entries()]
    .filter(([, k]) => k >= 2)
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .map(([fam, k], i) => {
      const pieces = FAMILLES[fam]!.pieces;
      return { fam, n: k, pieces, couleur: COULEURS_DES_FAMILLES[i % COULEURS_DES_FAMILLES.length]!, prete: k >= pieces };
    });
}

/** L'usure que ce camp paiera à la manche `num` (avant les réserves d'une carte) ; 0 avant la 12e. */
export function usureDe(num: number, c: Pick<Camp, "pan">, a: Pick<Camp, "pan">): number {
  if (num < REGLES.usureDebut) return 0;
  return Math.max(0, REGLES.usurePas * (num - REGLES.usureDebut + 1) - bonusDe(c.pan).usureMoins) + bonusDe(a.pan).usureAdverse;
}

/* ---------- Le paquet ---------- */

/**
 * Pourquoi l'ajout d'une carte à un paquet encore court est refusé (null : il est bon) : les règles du moteur, essayées sur
 * le paquet complété par des cartes communes qui ne touchent à aucune règle, pour que seules les copies et les rares comptent.
 */
export function refusDeLAjout(ids: readonly string[], refusDuPaquet: (ids: readonly string[]) => string | null, min: number): string | null {
  if (ids.length >= min) return refusDuPaquet(ids);
  const bourre: string[] = [];
  for (const [id, c] of CARTE_DE_LA_MAIN) {
    if (bourre.length >= min - ids.length) break;
    if (c.rar > 0 && !c.rare && !ids.includes(id)) bourre.push(id);
  }
  const r = refusDuPaquet([...ids, ...bourre]);
  // Le compte des cartes ne parle pas encore : le paquet n'est que court.
  return r && /^Il faut au moins/.test(r) ? null : r;
}

/** Une phrase sans son point final ni « cette manche » : pour la dire en capitales dans le panneau. */
export const sansPoint = (t: string): string => t.replace(/ cette manche\.?$/, "").replace(/\.$/, "");
