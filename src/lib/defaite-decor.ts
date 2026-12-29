/**
 * L'habillage de l'affiche et du GIF d'une défaite, pour le salon privé de l'équipe gauloise : l'en-tête et le pied en dégradé
 * de nuit, le panneau des points sur 30 jours. C'était aussi celui des victoires jusqu'au 29 décembre 2026 (`victoire-decor.ts`).
 */
import { JOURS_DU_BILAN, type Bilan30Jours } from "./bilan-30-jours";
import { COULEUR_GAULOIS } from "./carte-finale";
import { fmtInt } from "./format";
import { fitted, type CardFont, type CardText, type GazetteFonts } from "./gazette-image";
import { mapLabel } from "./map-names";
import { formatLabel } from "./results";
import { BATIMENTS, PERTE, pointsSignes } from "./victoire-affiche";
import { AFFICHE } from "./victoire-carte";
import { BLANC, CLAIR, css, GAIN, LIGNES_MAX, PANNEAU } from "./victoire-decor";
import type { Victory } from "./victoires";
import { OPENFRONT_CREDIT, rivalTag } from "./victoires-discord";
import { creditAddresses, FINAL_NOTE, tileLength, victoryWhen } from "./victoires-image";

const { largeur: W, hauteur: H, haut: HAUT, bas: BAS } = AFFICHE;
const MARGE = 36;
const PALE = "#AFC0E8";
const BLEU = "#8FB4FF";
const ROUGE = "#FF8A93";
/** La couleur d'un nombre de points : gagnés, perdus, ou zéro. */
const couleurDesPoints = (n: number, zero = BLANC) => (n > 0 ? GAIN : n < 0 ? PERTE : zero);
const nb = (n: number) => String(Math.round(n * 10) / 10);

/* ---------- Les constructions ---------- */

/** Un contour par genre, autour de zéro ; la ville est un rond. */
const CONTOURS: readonly (readonly (readonly [number, number])[] | null)[] = [
  null,
  [[0, -1.1], [1.1, 0], [0, 1.1], [-1.1, 0]],
  [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]],
  [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.2], [0, 1.15], [-0.9, 0.2]],
  [[-0.55, -1], [0.55, -1], [1.1, 0], [0.55, 1], [-0.55, 1], [-1.1, 0]],
  [[0, -1.1], [1.1, 0.9], [-1.1, 0.9]],
  [[-1.25, -0.3], [1.25, -0.3], [0.7, 0.6], [-0.7, 0.6]],
];
export function signe(genre: number, x: number, y: number, r: number, fond: string): string {
  const trait = `fill="${fond}" stroke="${BLANC}" stroke-width="${nb(r * 0.26)}" stroke-linejoin="round"`;
  const contour = CONTOURS[genre];
  return contour ? `<polygon ${trait} points="${contour.map(([a, b]) => `${nb(x + a * r)},${nb(y + b * r)}`).join(" ")}"/>` : `<circle ${trait} cx="${nb(x)}" cy="${nb(y)}" r="${nb(r * 0.92)}"/>`;
}

/* ---------- Le panneau des points ---------- */

/** Une défaite, dans son salon privé, garde le total, les gagnés et les perdus ; une victoire ne montre que les gagnés. */
function panneauDesPoints(toutes: Habits["lignes"], texte: Habits["texte"], fonts: GazetteFonts): string {
  const [gauche, droite] = [W - PANNEAU + 14, W - MARGE];
  const haut = HAUT + 44;
  const montrees = toutes.slice(0, LIGNES_MAX);
  const reste = toutes.length - montrees.length;
  const pas = Math.min(112, (H - BAS - haut - 30 - (reste > 0 ? 34 : 0)) / montrees.length);
  const taille = Math.min(34, pas * 0.36);
  let out = texte({ text: `Leurs points sur ${JOURS_DU_BILAN} jours`, x: gauche, y: haut, size: 25, color: CLAIR });
  montrees.forEach(({ name, bilan: b }, i) => {
    const y = haut + 20 + i * pas;
    const [y1, y2] = [y + pas * 0.44, y + pas * 0.8];
    if (!b) {
      out += `<rect x="${gauche}" y="${nb(y)}" width="${droite - gauche}" height="1.5" fill="${BLANC}" fill-opacity=".22"/>`;
      out += texte({ ...fitted(name, "strong", taille, Math.min(18, taille), droite - gauche, fonts.width), x: gauche, y: y1 }) + texte({ ...fitted("ses parties ne se lisent pas", "strong", taille * 0.7, 10, droite - gauche, fonts.width), x: gauche, y: y2, color: CLAIR });
      return;
    }
    const total = pointsSignes(b.total);
    const place = droite - gauche - fonts.width(total, "title", taille * 1.12) - 16;
    out += `<rect x="${gauche}" y="${nb(y)}" width="${droite - gauche}" height="1.5" fill="${BLANC}" fill-opacity=".22"/>`;
    out += texte({ ...fitted(name, "strong", taille, Math.min(18, taille), place, fonts.width), x: gauche, y: y1 }) + texte({ text: total, x: droite, y: y1, size: taille * 1.12, font: "title", anchor: "end", color: couleurDesPoints(b.total) });
    const petit = taille * 0.7;
    out += texte({ text: `${fmtInt(b.victoires)} V  ${fmtInt(b.defaites)} D`, x: gauche, y: y2, size: petit, color: CLAIR });
    const perdus = pointsSignes(b.perdus);
    out += texte({ text: perdus, x: droite, y: y2, size: petit, anchor: "end", color: couleurDesPoints(b.perdus, CLAIR) }) + texte({ text: pointsSignes(b.gagnes), x: droite - fonts.width(perdus, "strong", petit) - 20, y: y2, size: petit, anchor: "end", color: couleurDesPoints(b.gagnes, CLAIR) });
  });
  if (reste > 0) out += texte({ text: `et ${reste} ${reste > 1 ? "autres" : "autre"}`, x: gauche, y: haut + 20 + montrees.length * pas + 28, size: 22, color: CLAIR });
  return out;
}

/* ---------- L'en-tête et le pied ---------- */

interface Habits {
  v: Omit<Victory, "points">;
  tag: string;
  comptesFinaux: readonly number[];
  /** Les lignes du panneau des points, dans l'ordre où il les montre. */
  lignes: readonly { name: string; bilan: Bilan30Jours | null }[];
  /** Les Gaulois que la carte ne montre pas (plus de terre, ou hors du cadre), puis ceux qui sont seulement comptés : dans l'en-tête. */
  horsCarte: readonly string[];
  texte: (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => string;
  fonts: GazetteFonts;
  /** Les points perdus par le clan, négatifs ou nuls. `comptesFinaux` : ceux de l'équipe au plus fort. `carte` : elle est dessinée. */
  defaite: { points: number; carte: boolean };
}

/**
 * Prépare l'en-tête et le pied, et rend de quoi les écrire à un instant de la partie : le temps écoulé et les constructions de
 * l'équipe changent, rien ne bouge, chaque chiffre ayant la place de sa valeur finale.
 */
export function habiller({ v, tag, comptesFinaux, lignes, horsCarte, texte, fonts, defaite }: Habits): (secondes: number, comptes: readonly number[]) => string {
  const large = (t: string, font: CardFont, size: number) => fonts.width(t, font, size);
  let fixe = lignes.length > 0 ? `<rect x="${W - PANNEAU - 60}" width="${PANNEAU + 60}" height="${H}" fill="url(#panneau)"/>` : "";
  fixe += `<rect width="${W}" height="${HAUT + 50}" fill="url(#nuit)"/><g transform="translate(0 ${H}) scale(1 -1)"><rect width="${W}" height="${BAS + 70}" fill="url(#nuit)"/></g>`;

  // À droite : le format et l'heure, les clans en face, ceux qui n'ont plus de terre.
  const droite = [
    { ...fitted(`${v.format ? `${formatLabel(v.format)} · ` : ""}${victoryWhen(v)}`, "strong", 26, 20, 640, fonts.width), color: CLAIR },
    ...(v.rivals.length > 0 ? [{ ...fitted(`contre ${v.rivals.map(rivalTag).join(" ")}`, "strong", 26, 18, 640, fonts.width), color: ROUGE }] : []),
    ...(horsCarte.length > 0 ? [{ ...fitted(`avec ${horsCarte.join(", ")}`, "strong", 24, 18, 640, fonts.width), color: BLEU }] : []),
  ];
  droite.forEach((l, i) => (fixe += texte({ ...l, x: W - MARGE, y: 62 + i * 40, anchor: "end" })));
  const place = W - MARGE - 168 - 30 - Math.max(...droite.map((l) => large(l.text, "strong", l.size)));
  fixe += texte({ text: `Défaite de [${tag}]`.toUpperCase(), x: 168, y: 54, size: 26, font: "monoStrong", color: PERTE, tracking: 0.06 });
  fixe += texte({ ...fitted(mapLabel(v.map), "title", 72, 34, place, fonts.width), x: 166, y: 134, font: "title" });

  // Le panneau : les points de chacun en grand, dessous ses victoires et ses défaites, et ce qu'il a gagné et perdu.
  if (lignes.length > 0) fixe += panneauDesPoints(lignes, texte, fonts);

  // Au pied : les chiffres de la partie à gauche, les constructions à droite, serrés ensemble si la ligne déborde.
  const chiffres = [
    { valeur: pointsSignes(defaite.points), nom: defaite.points > -2 ? "point" : "points", duree: false, couleur: couleurDesPoints(defaite.points) },
    { valeur: fmtInt(v.gaulois), nom: `Gaulois sur ${fmtInt(v.players)}`, duree: false },
    { valeur: tileLength(v.seconds), nom: "de partie", duree: true },
  ];
  const genres = comptesFinaux.flatMap((n, genre) => (n > 0 ? [{ genre, n, nom: BATIMENTS[genre]![n > 1 ? 1 : 0] }] : []));
  const mesurer = (s: number) => ({
    chiffres: chiffres.map((c) => Math.max(large(c.valeur, "title", 58 * s), large(c.nom, "strong", 24 * s))),
    genres: genres.map((g) => Math.max(large(g.nom, "strong", 22 * s), 28 * s + large(fmtInt(g.n), "title", 36 * s))),
  });
  const total = (m: ReturnType<typeof mesurer>, s: number) => m.chiffres.reduce((a, b) => a + b + 46 * s, 0) + m.genres.reduce((a, b) => a + b + 28 * s, 0);
  let s = 1;
  while (s > 0.5 && total(mesurer(s), s) > W - 2 * MARGE) s -= 0.05;
  const mesures = mesurer(s);
  const y = H - 112;

  const ecrits: ((secondes: number, comptes: readonly number[]) => string)[] = [];
  let x = MARGE;
  chiffres.forEach((c, i) => {
    const a = x;
    fixe += texte({ text: c.nom, x: a, y: y + 34, size: 24 * s, color: CLAIR });
    const valeur = (t: string) => texte({ text: t, x: a, y, size: 58 * s, font: "title", color: "couleur" in c ? c.couleur : BLANC });
    if (c.duree) ecrits.push((secondes) => valeur(tileLength(secondes)));
    else fixe += valeur(c.valeur);
    x += mesures.chiffres[i]! + 46 * s;
  });
  x = W - MARGE;
  for (let i = genres.length - 1; i >= 0; i--) {
    const { genre, nom } = genres[i]!;
    const a = x - mesures.genres[i]!;
    fixe += signe(genre, a + 10 * s, y - 13 * s, 10 * s, css(COULEUR_GAULOIS)) + texte({ text: nom, x: a, y: y + 34, size: 22 * s, color: CLAIR });
    ecrits.push((_, comptes) => texte({ text: fmtInt(comptes[genre] ?? 0), x: a + 28 * s, y, size: 36 * s, font: "title" }));
    x = a - 28 * s;
  }

  // Le crédit d'OpenFront, en entier : la mention, la licence, l'adresse de la source et celle de la licence.
  fixe += texte({ text: "Réservé à l'équipe gauloise", x: MARGE, y: H - 40, size: 21, font: "body", color: PALE });
  fixe += texte({ text: !defaite.carte ? `Nom de la carte : ${OPENFRONT_CREDIT}, CC BY-SA 4.0` : FINAL_NOTE, x: W - MARGE, y: H - 42, size: 18, font: "body", color: PALE, anchor: "end" });
  fixe += texte({ text: creditAddresses(v.map, (ligne) => large(ligne, "body", 17) <= W - 2 * MARGE), x: W - MARGE, y: H - 16, size: 17, font: "body", color: PALE, anchor: "end" });
  return (secondes, comptes) => fixe + ecrits.map((e) => e(secondes, comptes)).join("");
}
