/**
 * L'habillage de l'affiche et du GIF d'une victoire (maquette validée par le pilote, 29 décembre 2026) : des plaques marine
 * franches autour de la carte, « Victoire » en grand, ce que la partie rapporte, le panneau des points où chaque ligne porte la
 * couleur des terres du joueur, et au pied ce que l'équipe a construit. Les défaites gardent le leur (`habiller` de
 * `victoire-affiche.ts`). La carte vient d'OpenFront : l'image porte tout le crédit, voir NOTICE.md.
 */
import { JOURS_DU_BILAN, type Bilan30Jours } from "./bilan-30-jours";
import { COULEUR_GAULOIS, type Rgb } from "./carte-finale";
import { fmtInt, fmtScore } from "./format";
import { fitted, type CardFont, type CardText, type GazetteFonts } from "./gazette-image";
import type { IconesDuJeu } from "./icones-du-jeu";
import { mapLabel } from "./map-names";
import { formatLabel } from "./results";
import { shownAddress } from "./salon-discord";
import { stateresDeVictoire } from "./stateres";
import { AFFICHE, CADRE_DE_VICTOIRE } from "./victoire-carte";
import type { Victory } from "./victoires";
import { rivalTag } from "./victoires-discord";
import { coinRects, creditAddresses, FINAL_NOTE, STATERES_SUR_LES_VICTOIRES, tileLength, victoryWhen } from "./victoires-image";

const { largeur: W, hauteur: H } = AFFICHE;
const { haut: HAUT, bas: BAS } = CADRE_DE_VICTOIRE;
const PIED = H - BAS;
/** La largeur du panneau des points, à droite. */
export const PANNEAU = 430;
/** Au-delà, les lignes seraient trop petites pour se lire. */
export const LIGNES_MAX = 10;
export const NUIT = "#06102E";
export const BLANC = "#FFFFFF";
export const CLAIR = "#C9D6F5";
const PALE = "#AFC0E8";
const BLEU = "#8FB4FF";
const ROUGE = "#FF8A93";
const PLAQUE = "#0A1230";
/** Les points gagnés, à la demande du pilote (26 décembre 2026) ; leur signe « + » les dit aussi. */
export const GAIN = "#7BE495";
/** La raison d'un bilan absent, « en rouge vive » (le pilote, 27 décembre 2026) : contraste de 5,2 sur la ligne du panneau. */
export const ALERTE = "#FF6B77";
export const SANS_PSEUDO = "Pas de pseudo public sur OpenFront";
/** Le fond d'une ligne du panneau, et de la bande de la fin. */
export const LIGNE = "#182861";

export const css = (c: Rgb) => `rgb(${c.map(Math.round).join(",")})`;
const nb = (n: number) => Math.round(n * 10) / 10;

/** Le bout gauche d'une ligne : la couleur des terres du joueur, bordée de clair. */
export const onglet = (x: number, y: number, h: number, couleur: Rgb | undefined, largeur = 13) =>
  `<rect x="${x}" y="${nb(y)}" width="${largeur + 3}" height="${nb(h)}" fill="#DCE6FF"/><rect x="${x}" y="${nb(y)}" width="${largeur}" height="${nb(h)}" fill="${couleur ? css(couleur) : "#4A578A"}"/>`;

/** Victoires pour une défaite (demande du pilote, 29 décembre 2026) ; sans défaite, il n'y a pas de ratio. */
export const ratioEnMots = (b: Pick<Bilan30Jours, "victoires" | "defaites">) => (b.defaites > 0 ? `Ratio ${fmtScore(b.victoires / b.defaites)}` : "Aucune défaite");

/** Une ligne du panneau : un membre, ses points s'il en a, la couleur de ses terres s'il en a eu, la couronne du plus utile. */
export interface LigneDuPanneau {
  name: string;
  bilan: Bilan30Jours | null;
  sansPseudo?: boolean;
  couleur?: Rgb | undefined;
  roi: boolean;
}

interface Decor {
  icones: IconesDuJeu;
  v: Victory;
  siteUrl: string;
  comptesFinaux: readonly number[];
  lignes: readonly LigneDuPanneau[];
  /** Les Gaulois que la carte ne montre pas (plus de terre, ou hors du cadre), puis ceux qui sont seulement comptés. */
  horsCarte: readonly string[];
  fonts: GazetteFonts;
}

/** Prépare l'habillage, et rend de quoi l'écrire à un instant : seuls le temps écoulé et les constructions changent. */
export function decorDeVictoire({ icones, v, siteUrl, comptesFinaux, lignes, horsCarte, fonts }: Decor): (secondes: number, comptes: readonly number[]) => string {
  const texte = (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => fonts.paths({ font: "strong", color: BLANC, ...t });
  const large = (t: string, font: CardFont, size: number) => fonts.width(t, font, size);
  const bord = lignes.length > 0 ? W - PANNEAU : W;
  let fixe = `<rect width="${W}" height="${HAUT}" fill="${PLAQUE}"/><rect y="${PIED}" width="${W}" height="${BAS}" fill="${PLAQUE}"/>`;
  if (lignes.length > 0) fixe += `<rect x="${bord}" y="${HAUT}" width="${PANNEAU}" height="${PIED - HAUT}" fill="#0F1B45"/><rect x="${bord - 4}" y="${HAUT}" width="4" height="${PIED - HAUT}" fill="${NUIT}"/>`;
  fixe += `<rect y="${HAUT}" width="${W}" height="4" fill="${NUIT}"/><rect y="${PIED - 4}" width="${W}" height="4" fill="${NUIT}"/>`;

  /* En haut à droite : ce que la partie rapporte. */
  const stateres = STATERES_SUR_LES_VICTOIRES ? stateresDeVictoire(v.points, v.gaulois) : 0;
  const chiffres: { valeur: string; nom: string; couleur?: string; duree?: true; piece?: true }[] = [
    { valeur: fmtInt(v.gaulois), nom: `Gaulois sur ${fmtInt(v.players)}` },
    { valeur: tileLength(v.seconds), nom: "de partie", duree: true },
    ...(stateres > 0 ? [{ valeur: fmtInt(stateres), nom: stateres > 1 ? "statères" : "statère", piece: true as const }] : []),
    ...(v.points === null ? [] : [{ valeur: `+${fmtScore(v.points)}`, nom: v.points < 2 ? "point" : "points", couleur: v.points > 0 ? GAIN : BLANC }]),
  ];
  let duree: (secondes: number) => string = () => "";
  let x = W - 36;
  for (const c of [...chiffres].reverse()) {
    const decale = c.piece ? 44 : 0;
    const a = x - Math.max(decale + large(c.valeur, "title", 60), large(c.nom, "strong", 26));
    if (c.piece) fixe += coinRects(a, 38, 16, 2).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${r.color}"/>`).join("");
    fixe += texte({ text: c.nom, x: a, y: 112, size: 26, color: CLAIR });
    const dire = (t: string) => texte({ text: t, x: a + decale, y: 76, size: 60, font: "title", color: c.couleur ?? BLANC });
    if (c.duree) duree = (secondes) => dire(tileLength(secondes));
    else fixe += dire(c.valeur);
    x = a - 44;
  }

  /* En haut à gauche : la victoire, sa carte et les clans en face. */
  const place = x - 158;
  fixe += texte({ ...fitted("Victoire", "title", 84, 50, place, fonts.width), x: 156, y: 82, font: "title" });
  const rivaux = v.rivals.length > 0 ? `contre ${v.rivals.map(rivalTag).join(" ")}` : "";
  const carte = fitted([mapLabel(v.map), ...(v.format ? [formatLabel(v.format)] : [])].join(" · "), "strong", 34, 22, rivaux ? place * 0.6 : place, fonts.width);
  fixe += texte({ ...carte, x: 158, y: 122, color: BLEU });
  if (rivaux) {
    const a = 158 + large(carte.text, "strong", carte.size) + 18;
    fixe += texte({ ...fitted(rivaux, "strong", 34, 20, x - a, fonts.width), x: a, y: 122, color: ROUGE });
  }

  if (lignes.length > 0) fixe += panneau(lignes, bord, icones, texte, fonts);

  /* Au pied : ce que l'équipe a construit, puis ceux que la carte ne montre pas. */
  const genres = comptesFinaux.flatMap((n, genre) => (n > 0 ? [{ genre, n }] : []));
  const hors = horsCarte.length > 0 ? `avec ${horsCarte.join(", ")}` : "";
  const pourHors = hors ? Math.min(large(hors, "strong", 22), 420) + 24 : 0;
  const prend = (s: number) => genres.reduce((somme, g) => somme + 92 * s + large(fmtInt(g.n), "title", 46 * s), 0);
  let s = 1;
  while (s > 0.6 && prend(s) + pourHors > W - 76) s -= 0.05;
  let cx = 40;
  const cases = genres.map(({ genre, n }) => {
    const a = cx;
    cx += 92 * s + large(fmtInt(n), "title", 46 * s);
    fixe += icones.poser(genre, a + 20 * s, PIED + 40, 46 * s, COULEUR_GAULOIS);
    return { genre, x: a + 52 * s };
  });
  if (hors) fixe += texte({ ...fitted(hors, "strong", 26, 18, W - 36 - cx, fonts.width), x: W - 36, y: PIED + 50, anchor: "end", color: BLEU });

  /* Le crédit d'OpenFront, en entier ; la date, et l'adresse du site s'il lui laisse sa place. */
  const credit = creditAddresses(v.map, (ligne) => large(ligne, "body", 16) <= 1_000);
  const date = victoryWhen(v);
  const avecAdresse = `${date} · ${shownAddress(siteUrl, "/parties")}`;
  fixe += texte({ text: 36 + large(avecAdresse, "body", 19) + 30 < W - 36 - large(credit, "body", 16) ? avecAdresse : date, x: 36, y: H - 14, size: 19, font: "body", color: PALE });
  fixe += texte({ text: FINAL_NOTE, x: W - 36, y: H - 34, size: 16, font: "body", color: PALE, anchor: "end" });
  fixe += texte({ text: credit, x: W - 36, y: H - 13, size: 16, font: "body", color: PALE, anchor: "end" });
  return (secondes, comptes) => fixe + duree(secondes) + cases.map((c) => texte({ text: fmtInt(comptes[c.genre] ?? 0), x: c.x, y: PIED + 56, size: 46 * s, font: "title" })).join("");
}

/** Une victoire ne montre que les points gagnés : les points perdus n'enlèvent rien au clan (demande du pilote, 29 décembre 2026). */
function panneau(toutes: readonly LigneDuPanneau[], bord: number, icones: IconesDuJeu, texte: (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => string, fonts: GazetteFonts): string {
  const [gauche, droite] = [bord + 26, W - 30];
  const montrees = toutes.slice(0, LIGNES_MAX);
  const reste = toutes.length - montrees.length;
  const haut = HAUT + 60;
  const pas = Math.min(116, (PIED - 14 - haut - (reste > 0 ? 30 : 0)) / montrees.length);
  const taille = Math.min(38, pas * 0.36);
  let out = texte({ text: `Points gagnés sur ${JOURS_DU_BILAN} jours`, x: gauche, y: HAUT + 42, size: 27, color: CLAIR });
  montrees.forEach(({ name, bilan: b, sansPseudo, couleur, roi }, i) => {
    const y = haut + i * pas;
    const [y1, y2] = [y + pas * 0.42, y + pas * 0.79];
    out += `<rect x="${bord}" y="${nb(y)}" width="${PANNEAU}" height="${nb(pas - 5)}" fill="${LIGNE}"/>${onglet(bord, y, pas - 5, couleur)}`;
    const total = b ? { text: b.gagnes > 0 ? `+${fmtScore(b.gagnes)}` : "0", size: taille * 1.15, font: "title" as const } : null;
    const nom = fitted(name, "strong", taille, Math.min(18, taille), droite - gauche - (total ? fonts.width(total.text, total.font, total.size) + 16 : 0) - (roi ? 48 : 0), fonts.width);
    out += texte({ ...nom, x: gauche, y: y1 });
    if (roi) out += icones.couronne(gauche + fonts.width(nom.text, "strong", nom.size) + 28, y1 + 1, 36);
    if (b && total) out += texte({ ...total, x: droite, y: y1 + 1, anchor: "end", color: b.gagnes > 0 ? GAIN : BLANC }) + texte({ text: ratioEnMots(b), x: gauche, y: y2, size: taille * 0.72, color: CLAIR });
    else out += texte({ ...fitted(sansPseudo ? SANS_PSEUDO : "ses parties ne se lisent pas", "strong", taille * 0.72, 10, droite - gauche, fonts.width), x: gauche, y: y2, color: sansPseudo ? ALERTE : CLAIR });
  });
  if (reste > 0) out += texte({ text: `et ${reste} ${reste > 1 ? "autres" : "autre"}`, x: gauche, y: PIED - 20, size: 22, color: CLAIR });
  return out;
}
