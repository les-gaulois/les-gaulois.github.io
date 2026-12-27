/**
 * L'image du dossier d'un joueur, pour l'équipe gauloise seulement (maquette validée par le pilote, 27 décembre 2026) : ses points
 * en grand, puis la courbe de son total, une colonne par partie, avec un carreau V ou D, les points de la partie, une case blanche
 * « En solo » ou « En team », et le jour. Voir src/lib/suivi-joueurs.ts pour les nombres.
 *
 * Choix du pilote : pas de victoires ni de défaites dans les chiffres du haut, ni nombre de Gaulois, ni nombre d'équipes, ni
 * victoires attendues ; ses mots sont « solo » et « team ».
 */
import sharp from "sharp";
import { fitted, logoLayer, type CardFont, type CardText, type GazetteFonts } from "./gazette-image";
import { enPoints, somme, TOTAL_BAS, type PartieSuivie, type Sorte } from "./suivi-joueurs";
import { GAIN, PERTE } from "./victoire-affiche";

const [L, H, MARGE] = [1200, 774, 44];
const DROITE = L - MARGE;
const [FOND, BLANC, CLAIR, ENCRE] = ["#0A1230", "#FFFFFF", "#C9D6F5", "#06102E"];
/** Au-delà, les colonnes ne se liraient plus : seules les dernières parties sont dessinées, et l'image le dit. */
export const COLONNES_MAX = 40;

/** Un dossier vert peut avoir un petit total, ou négatif : l'image ne dit « rapporte » que si c'est vrai. */
const accroche = (sorte: Sorte, total: number) => (sorte === "orange" ? "NE RAPPORTE PRESQUE RIEN" : total > TOTAL_BAS ? "JOUE EN SOLO, ET RAPPORTE" : "JOUE SURTOUT EN SOLO");

/** Un jour de Paris : « 24 novembre 2026 », « 1er décembre 2026 ». */
const jourDe = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "Europe/Paris" }).format(new Date(iso)).replace(/^1 /, "1er ");
const enParties = (n: number) => `${n} ${n > 1 ? "parties" : "partie"}`;
const couleurDe = (c: number) => (c > 0 ? GAIN : c < 0 ? PERTE : CLAIR);

export interface Dossier {
  /** L'identifiant public d'OpenFront : l'image reste dans le salon privé de l'équipe gauloise. */
  id: string;
  nom: string;
  sorte: Sorte;
  parties: readonly PartieSuivie[];
}

/** L'écart entre deux traits de l'échelle, en centièmes : cinq traits au plus. */
const pasDeLEchelle = (etendue: number) => [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((p) => etendue / p <= 5) ?? 10_000;

/** Des parties qui se suivent et partagent la même clé (un jour, un mois). */
function groupes<T>(liste: readonly T[], cle: (x: T) => string): { cle: string; de: number; a: number }[] {
  const g: { cle: string; de: number; a: number }[] = [];
  liste.forEach((x, i) => {
    const dernier = g.at(-1);
    if (dernier?.cle === cle(x)) dernier.a = i;
    else g.push({ cle: cle(x), de: i, a: i });
  });
  return g;
}

/** Le dessin, sans le logo. */
export function dossierSvg(d: Dossier, fonts: Pick<GazetteFonts, "paths" | "width">): string {
  const ecrire = (t: Partial<CardText> & Pick<CardText, "text" | "x" | "y" | "size">) => fonts.paths({ font: "strong", color: BLANC, ...t } as CardText);
  const rect = (x: number, y: number, w: number, h: number, couleur: string, opacite = 1, rayon = 0, plus = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rayon}" fill="${couleur}" fill-opacity="${opacite}" ${plus}/>`;
  const large = (texte: string, font: CardFont, size: number) => fonts.width(texte, font, size);
  const ton = d.sorte === "orange" ? PERTE : GAIN;
  const tout = somme(d.parties);
  const solo = somme(d.parties.filter((p) => p.solo));
  const team = somme(d.parties.filter((p) => !p.solo));

  let o = rect(0, 0, L, H, FOND);
  o += ecrire({ text: accroche(d.sorte, tout.total), x: 176, y: 60, size: 26, font: "monoStrong", color: ton, tracking: 0.06 });
  o += ecrire({ ...fitted(d.nom, "title", 66, 34, L - 176 - MARGE, fonts.width), x: 174, y: 126, font: "title" });
  o += ecrire({ text: d.id, x: DROITE, y: 60, size: 24, font: "monoStrong", color: CLAIR, anchor: "end" });

  // Les chiffres.
  o += ecrire({ text: enPoints(tout.total), x: MARGE, y: 228, size: 84, font: "title", color: ton }) + ecrire({ text: "Total pour le clan", x: MARGE, y: 264, size: 23, color: CLAIR });
  const chiffres: [string, string, string][] = [
    [enPoints(tout.gagnes), "gagnés", GAIN],
    [enPoints(tout.perdus), "perdus", PERTE],
    [enPoints(Math.round(tout.total / tout.parties)), "par partie", BLANC],
    [enPoints(solo.total), `en solo, ${enParties(solo.parties)}`, couleurDe(solo.total)],
    [enPoints(team.total), `en team, ${enParties(team.parties)}`, couleurDe(team.total)],
  ];
  const debut = MARGE + Math.max(large(enPoints(tout.total), "title", 84), large("Total pour le clan", "strong", 23)) + 34;
  const mesurer = (k: number) => chiffres.map(([v, mot]) => Math.max(large(v, "title", 42 * k), large(mot, "strong", 22 * k)));
  const places = (k: number) => DROITE - debut - mesurer(k).reduce((a, x) => a + x, 0);
  const k = [1, 0.9, 0.8, 0.7].find((e) => places(e) >= 4 * 16) ?? 0.7;
  const largeurs = mesurer(k);
  let x = debut;
  chiffres.forEach(([valeur, mot, couleur], i) => {
    o += ecrire({ text: valeur, x, y: 226, size: 42 * k, font: "title", color: couleur }) + ecrire({ text: mot, x, y: 264, size: 22 * k, color: CLAIR });
    x += largeurs[i]! + places(k) / 4;
  });

  // La courbe : une colonne par partie.
  const vues = d.parties.slice(-COLONNES_MAX);
  const n = vues.length;
  const coupe = d.parties.length > n;
  const avant = somme(d.parties.slice(0, d.parties.length - n)).total;
  const [gauche, haut, bas] = [158, 312, 524];
  const pas = (DROITE - gauche) / n;
  const carreau = Math.min(30, pas - 3);
  let cumul = avant;
  const points = vues.map((partie, i) => ({ x: gauche + (i + 0.5) * pas, cumul: (cumul += partie.points), partie }));
  const valeurs = [avant, ...points.map((p) => p.cumul), ...(coupe ? [] : [0])];
  const trait = pasDeLEchelle(Math.max(...valeurs) - Math.min(...valeurs));
  const min = Math.floor(Math.min(...valeurs) / trait) * trait;
  const max = Math.max(min + trait, Math.ceil(Math.max(...valeurs) / trait) * trait);
  const y = (v: number) => bas - ((bas - haut) * (v - min)) / (max - min);
  const jours = groupes(vues, (p) => jourDe(p.debut, { day: "numeric", month: "long" }));
  jours.forEach((j, i) => {
    if (i % 2 === 0) o += rect(gauche + j.de * pas, haut - 16, (j.a - j.de + 1) * pas, 708 - haut + 16, BLANC, 0.045);
  });
  for (let v = min; v <= max; v += trait) {
    o += rect(gauche, y(v) - 0.75, DROITE - gauche, v === 0 ? 2 : 1, BLANC, v === 0 ? 0.6 : 0.13) + ecrire({ text: v === 0 ? "0" : enPoints(v), x: gauche - 14, y: y(v) + 7, size: 21, color: CLAIR, anchor: "end" });
  }
  let de = { x: gauche, y: y(avant) };
  for (const p of points) {
    o += `<line x1="${de.x}" y1="${de.y}" x2="${p.x}" y2="${y(p.cumul)}" stroke="${p.partie.gagnee ? GAIN : PERTE}" stroke-width="4" stroke-linecap="round"/>`;
    de = { x: p.x, y: y(p.cumul) };
  }
  for (const p of points) {
    o += rect(p.x - carreau / 2, y(p.cumul) - carreau / 2, carreau, carreau, p.partie.gagnee ? GAIN : PERTE, 1, 6, `stroke="${FOND}" stroke-width="2.5"`);
    o += ecrire({ text: p.partie.gagnee ? "V" : "D", x: p.x, y: y(p.cumul) + carreau * 0.24, size: carreau * 0.68, font: "monoStrong", anchor: "middle", color: ENCRE });
  }

  // Sous chaque partie : ses points, en solo ou en team, le jour.
  const lignes: [string, number][] = [["Points", 580], ["En solo", 646], ["En team", 672], ["Jour", 704]];
  for (const [mot, yy] of lignes) o += ecrire({ ...fitted(mot, "strong", 21, 16, gauche - MARGE - 6, fonts.width), x: MARGE, y: yy });
  const taille = Math.min(25, pas * 0.78);
  const caseBlanche = Math.min(30, pas - 6);
  for (const p of points) {
    o += `<g transform="translate(${p.x + taille * 0.35} 620) rotate(-90)">${ecrire({ text: enPoints(p.partie.points), x: 0, y: 0, size: taille, color: couleurDe(p.partie.points) })}</g>`;
    o += rect(p.x - caseBlanche / 2, 630, caseBlanche, 18, BLANC, p.partie.solo ? 1 : 0.09, 4) + rect(p.x - caseBlanche / 2, 656, caseBlanche, 18, BLANC, p.partie.solo ? 0.09 : 1, 4);
  }
  for (const j of jours) o += ecrire({ text: j.cle.split(" ")[0]!.replace("er", ""), x: gauche + ((j.de + j.a + 1) / 2) * pas, y: 704, size: Math.min(25, pas * 0.68), anchor: "middle" });
  for (const m of groupes(vues, (p) => jourDe(p.debut, { month: "long" }))) {
    const largeur = (m.a - m.de + 1) * pas;
    o += rect(gauche + m.de * pas + 3, 713, largeur - 6, 2, CLAIR, 0.5);
    if (largeur > large(m.cle, "strong", 22)) o += ecrire({ text: m.cle, x: gauche + ((m.de + m.a + 1) / 2) * pas, y: 735, size: 21, color: CLAIR, anchor: "middle" });
  }

  o += ecrire({ text: "Réservé à l'équipe gauloise", x: MARGE, y: H - 10, size: 19, font: "body", color: CLAIR });
  if (coupe) o += ecrire({ text: `Les ${n} dernières parties sur ${d.parties.length}`, x: L / 2, y: H - 10, size: 19, anchor: "middle" });
  o += ecrire({ text: `30 jours, au ${jourDe(d.parties.at(-1)!.debut, { day: "numeric", month: "long", year: "numeric" })}`, x: DROITE, y: H - 10, size: 19, font: "body", color: CLAIR, anchor: "end" });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}">${o}</svg>`;
}

export async function renderDossier(d: Dossier, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const logo = await logoLayer(root, 112);
  return sharp(Buffer.from(dossierSvg({ ...d, nom: fonts.drawable(d.nom, "title") }, fonts)))
    .composite(logo ? [{ input: logo, left: 40, top: 28 }] : [])
    .png()
    .toBuffer();
}

/** La description de l'image, pour qui ne la voit pas : les mêmes nombres. */
export function descriptionDuDossier(d: Dossier): string {
  const t = somme(d.parties);
  const enSolo = d.parties.filter((p) => p.solo).length;
  return `${d.nom} sur 30 jours : ${enPoints(t.gagnes)} points gagnés, ${enPoints(t.perdus)} perdus, total ${enPoints(t.total)}, ${enParties(t.parties)}, ${enSolo} en solo.`;
}
