/**
 * L'affiche d'une défaite, et son GIF, pour le salon privé de l'équipe gauloise (demande du pilote, 26 décembre 2026 : « le faire
 * en gif et dans la même ADN » que celle des victoires, maquette validée le même jour). Le même dessin que `victoire-affiche.ts`,
 * en orange, avec ce qui change quand on perd :
 *   - la carte est cadrée sur tout ce que l'équipe a tenu pendant la partie, et non sur ce qui lui reste ;
 *   - pendant la partie, chaque pseudo suit le territoire de son joueur, avec sa part du moment ; tombé (moins de 0,1 % des terres
 *     jusqu'à la fin), il reste en gris à sa dernière place. Cela ne dit pas s'il a été battu ou s'il est parti ;
 *   - les constructions du pied sont celles de l'équipe à son plus fort, genre par genre ;
 *   - le panneau des points va du total le plus bas au plus haut.
 * Sans film de la partie (rejeu impossible), l'affiche n'a pas de carte : les points et les chiffres seuls. L'image porte le
 * crédit des cartes d'OpenFront, comme celle des victoires. Voir NOTICE.md.
 */
import sharp, { type OverlayOptions } from "sharp";
import { COULEUR_GAULOIS, couleursDesJoueurs, mele, ouverteSurLaMer, type BatimentFinal, type EtatFinal } from "./carte-finale";
import type { Defaite } from "./defaites";
import { escapeDiscord } from "./gazette-discord";
import { imageMessage, textMessage } from "./discord-post";
import type { FamiliersParJoueur } from "./familiers-joueurs";
import { fmtDec1, fmtInt } from "./format";
import type { GauloisParJoueur } from "./gaulois-joueurs";
import { fitted, logoLayer, type CardText, type GazetteFonts } from "./gazette-image";
import { mapLabel } from "./map-names";
import { MAX_CONTENT } from "./paliers-franchis-discord";
import { equipeDesGaulois, type FilmBrutLu } from "./rejeu/film-brut";
import { AFFICHE, cadrer, equipeGagnante, nuances, palette, peindre, poserBlocs, seConquiert, tramer, type Boite, type Vue } from "./victoire-carte";
import { animer, BATIMENTS, calqueSvg, compterBatiments, habiller, PANNEAU, PERTE, personnages, pointsSignes, signe, suivreLesTerritoires, surLaVue, type Affiche, type Autocollant } from "./victoire-affiche";
import { countedWords, OPENFRONT_CREDIT, revoirLaPartie } from "./victoires-discord";
import { FINAL_NOTE, tileLength, victoryWhen } from "./victoires-image";

const { largeur: W, hauteur: H, haut: HAUT, bas: BAS } = AFFICHE;
const NUIT = "#06102E";
const BLANC = "#FFFFFF";
const CLAIR = "#C9D6F5";
const MARGE = 36;
/** La part des terres sous laquelle un Gaulois est tombé, s'il y reste jusqu'à la fin. */
export const PART_TOMBE = 0.001;
/** Au-delà, les Gaulois sont en buste et leurs noms plus petits : tous doivent tenir sur la carte. */
const EN_PIED_MAX = 6;

/** « 12,3 % » ; une part trop petite pour s'écrire n'est pas dite nulle. */
export const part = (p: number) => (p === 0 ? "0 %" : p > 0 && p < 0.0005 ? "moins de 0,1 %" : `${fmtDec1(p * 100)} %`);

/** Ce que le film dit d'un Gaulois : sa part des terres au plus haut et à la fin, et l'image où il est tombé (`null` : debout). */
export interface Suivi {
  max: number;
  fin: number;
  tombe: number | null;
  /** Où le poser, en cases de la carte. */
  x: number;
  y: number;
}
export interface PartieSuivie {
  joueurs: Map<number, Suivi>;
  /** 1 là où l'équipe a tenu un jour, par case de la grille. */
  tenu: Uint8Array;
  /** Le joueur de chaque case du film quand l'équipe tient le plus de terres : qui est voisin de qui, pour choisir les bleus. */
  apogee: Uint16Array;
  /** Le plus grand nombre de constructions finies de chaque genre. */
  auPlusFort: number[];
}

/**
 * Lit le film une fois. `suivis` : les Gaulois ; `nous` : toute leur équipe. Un Gaulois se pose au milieu de ses terres de la fin
 * s'il en garde au moins un centième de la carte, sinon là où il était au plus haut.
 */
export function suivreLaPartie(film: FilmBrutLu, suivis: ReadonlySet<number>, nous: ReadonlySet<number>): PartieSuivie {
  const { largeur, facteur, images } = film.film;
  const terres = Math.max(1, film.terrain.reduce((n, octet) => n + (seConquiert(octet) ? 1 : 0), 0));
  const tenu = new Uint8Array(film.terrain.length);
  const apogee = new Uint16Array(film.terrain.length);
  let plusGrand = 0;
  const auPlusFort = BATIMENTS.map(() => 0);
  const vus = new Map([...suivis].map((n) => [n, { max: 0, fin: 0, dernier: -1, haut: [0, 0], bas: [0, 0] }]));
  const unites = new Map<number, BatimentFinal>();
  let k = 0;
  for (const { proprio, unites: changees } of film.images()) {
    const sommes = new Map<number, { n: number; x: number; y: number }>();
    let cases = 0;
    for (let c = 0; c < proprio.length; c++) {
      const n = proprio[c]! >> 1;
      if (n === 0 || !nous.has(n)) continue;
      tenu[c] = 1;
      cases++;
      if (!suivis.has(n) || !seConquiert(film.terrain[c]!)) continue;
      const s = sommes.get(n) ?? { n: 0, x: 0, y: 0 };
      s.n++;
      s.x += c % largeur;
      s.y += Math.floor(c / largeur);
      sommes.set(n, s);
    }
    if (cases > plusGrand) {
      plusGrand = cases;
      for (let c = 0; c < proprio.length; c++) apogee[c] = proprio[c]! >> 1;
    }
    for (const [n, v] of vus) {
      const s = sommes.get(n);
      v.fin = (s?.n ?? 0) / terres;
      if (!s) continue;
      const milieu = [(s.x / s.n + 0.5) * facteur, (s.y / s.n + 0.5) * facteur];
      v.bas = milieu;
      if (v.fin >= PART_TOMBE) v.dernier = k;
      if (v.fin > v.max) {
        v.max = v.fin;
        v.haut = milieu;
      }
    }
    for (const { id, unite: u } of changees) {
      if (u && u.code < BATIMENTS.length) unites.set(id, [u.code, u.x, u.y, u.joueur, u.niveau, u.chantier ? 1 : 0]);
      else unites.delete(id);
    }
    compterBatiments([...unites.values()], nous).forEach((n, genre) => (auPlusFort[genre] = Math.max(auPlusFort[genre]!, n)));
    k++;
  }
  const joueurs = new Map<number, Suivi>();
  for (const [n, v] of vus) {
    if (v.max === 0) continue;
    const [x, y] = v.fin >= 0.01 ? v.bas : v.haut;
    joueurs.set(n, { max: v.max, fin: v.fin, tombe: v.dernier === images - 1 ? null : Math.max(0, v.dernier), x: x!, y: y! });
  }
  return { joueurs, tenu, apogee, auPlusFort };
}

export interface DefaiteDeps {
  /** `null` : la partie ne s'est pas rejouée. */
  etat: EtatFinal | null;
  /** Ouvre le film ; appelé deux fois, une par lecture. `null` : pas de film. */
  ouvrirFilm: () => FilmBrutLu | null;
  /** La défaite, ses noms déjà réduits à ce que les polices savent dessiner. */
  defaite: Defaite;
  tag: string;
  siteUrl: string;
  fonts: GazetteFonts;
  root: string;
  gaulois: GauloisParJoueur;
  familiers: FamiliersParJoueur;
}
export interface AfficheDeDefaite extends Pick<Affiche, "fixe" | "conquete"> {
  /** L'affiche montre la carte. */
  carte: boolean;
}

export async function preparerDefaite({ etat, ouvrirFilm, defaite: d, tag, siteUrl, fonts, root, gaulois, familiers }: DefaiteDeps): Promise<AfficheDeDefaite> {
  const texte = (t: Partial<CardText> & { text: string; x: number; y: number; size: number }) => fonts.paths({ font: "strong", color: BLANC, ...t });
  const lignes = d.joueurs.map((j) => ({ name: j.nom, bilan: j.bilan }));
  const habits = { v: { ...d, points: null }, tag, siteUrl, lignes, texte, fonts };
  const logo = await logoLayer(root, 112);
  const calques: OverlayOptions[] = logo ? [{ input: logo, left: 32, top: 26 }] : [];
  const film = etat ? ouvrirFilm() : null;

  if (!etat || !film) {
    const decor = habiller({ ...habits, defaite: { points: d.perdus, carte: false }, comptesFinaux: BATIMENTS.map(() => 0), horsCarte: countedWords(d) });
    const mot = texte({ text: "La partie n'a pas pu être rejouée.", x: (W - PANNEAU) / 2, y: (HAUT + H - BAS) / 2, size: 30, anchor: "middle", color: CLAIR });
    const fixe = await sharp({ create: { width: W, height: H, channels: 3, background: "#0A1230" } }).composite([calqueSvg(decor(d.seconds, []) + mot), ...calques]).png().toBuffer();
    return { fixe, carte: false, conquete: () => Promise.reject(new Error("pas de film de la partie")) };
  }

  const clients = new Set(d.clients ?? []);
  const camps = couleursDesJoueurs(etat.joueurs, clients, equipeDesGaulois(etat.joueurs, clients));
  const nous = equipeGagnante(camps);
  const numeros = new Map(etat.joueurs.flatMap((j) => (j.client ? [[j.client, j.n] as const] : [])));
  const presents = d.joueurs.flatMap((j) => (numeros.has(j.client) ? [{ ...j, n: numeros.get(j.client)! }] : []));
  const suivi = suivreLaPartie(film, new Set(presents.map((j) => j.n)), nous);
  // Pas d'après la carte de fin, où des Gaulois tombés n'ont plus de voisins.
  const couleurs = nuances(camps, nous, { largeur: film.film.largeur, proprio: suivi.apogee });
  const encres = palette(couleurs, nous);

  // Le cadre se calcule sur la grille du film, puis se remet à l'échelle de la carte.
  const { facteur, largeur, hauteur, pas, images } = film.film;
  const grille = cadrer({ largeur, hauteur, proprio: Uint16Array.from(suivi.tenu) }, new Set([1]), W - PANNEAU);
  const vue: Vue = { ...grille, x: grille.x * facteur, y: grille.y * facteur, ech: grille.ech * facteur };
  // Une carte entourée de mer n'a pas de bord à voir : l'équipe se met au milieu, sinon une île du coin y resterait collée.
  if (!vue.entiere && ouverteSurLaMer(etat.terrain, etat.largeur, etat.hauteur)) {
    let [x0, x1, y0, y1] = [largeur, 0, hauteur, 0];
    suivi.tenu.forEach((t, c) => {
      if (!t) return;
      const [x, y] = [c % largeur, Math.floor(c / largeur)];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    });
    vue.x = ((x0 + x1 + 1) / 2) * facteur - ((W - PANNEAU) / 2) * vue.ech;
    vue.y = ((y0 + y1 + 1) / 2) * facteur - ((HAUT + H - BAS) / 2) * vue.ech;
  }

  const surLaCarte = presents.flatMap((j) => (suivi.joueurs.has(j.n) ? [{ ...j, ...suivi.joueurs.get(j.n)! }] : [])).sort((a, b) => b.max - a.max || a.n - b.n);
  const taille = surLaCarte.length > EN_PIED_MAX ? 23 : 30;
  const petit = taille * 0.77;
  const minute = (rang: number) => Math.min(Math.floor(d.seconds / 60), Math.floor((rang * pas) / 600));
  const chute = (rang: number) => `tombé à ${fmtInt(minute(rang))} min`;
  const aPoser = await Promise.all(
    surLaCarte.map(async (j) => {
      const vifs = await personnages(j.id, gaulois, familiers, surLaCarte.length > EN_PIED_MAX);
      const gris = await Promise.all(vifs.map(async (a) => ({ ...a, png: await sharp(a.png).modulate({ saturation: 0, brightness: 0.75 }).png().toBuffer() })));
      const nom = fitted(j.nom, "strong", taille, 18, 340, fonts.width);
      const largeurDessins = vifs.reduce((s, a) => s + a.largeur, 0) + Math.max(0, vifs.length - 1) * 2;
      const hauteurDessins = Math.max(0, ...vifs.map((a) => a.hauteur + a.lever));
      const [cx, cy] = surLaVue(vue, j.x - 0.5, j.y - 0.5);
      const w = Math.max(largeurDessins, fonts.width(nom.text, "strong", nom.size), fonts.width(`${part(j.max)} puis ${part(j.fin)}`, "strong", petit), fonts.width(chute(images), "strong", petit)) + 10;
      return { ...j, vifs, gris, nomEcrit: nom, largeurDessins, hauteurDessins, cx, cy, w, h: hauteurDessins + taille + petit + 10 };
    }),
  );
  const zone: Boite = { x: 12, y: HAUT - 4, w: W - PANNEAU - 24, h: H - HAUT - BAS - 4 };
  const boites = poserBlocs(aPoser, zone);

  const cerne = (t: { text: string; x: number; y: number; size: number }, color: string) => {
    const contour = fonts.paths({ font: "strong", color: NUIT, anchor: "middle", ...t }).replaceAll("<path ", '<path vector-effect="non-scaling-stroke" ');
    return `<g stroke="${NUIT}" stroke-width="${Math.round(t.size * 2.8) / 10}" stroke-linejoin="round">${contour}</g>${texte({ ...t, anchor: "middle", color })}`;
  };
  /** Un nom et ce qu'on en dit dessous, au milieu de `x` ; en gris, avec sa minute, une fois tombé. */
  const nomme = (j: (typeof aPoser)[number], x: number, y: number, tombe: boolean, mot: string) =>
    cerne({ text: j.nomEcrit.text, x, y, size: j.nomEcrit.size }, tombe ? "#C3CBDD" : BLANC) + cerne({ text: mot, x, y: y + petit + 4, size: petit }, tombe ? PERTE : BLANC);
  /** Les Gaulois debout sur l'affiche, à la fin de la partie. */
  const debout = () =>
    aPoser
      .map((j, i) => {
        const b = boites[i]!;
        const milieu = b.x + b.w / 2;
        const tombe = j.tombe !== null;
        let x = Math.round(milieu - j.largeurDessins / 2);
        let out = "";
        for (const a of (tombe ? j.gris : j.vifs) as Autocollant[]) {
          out += `<image x="${x}" y="${Math.round(b.y + j.hauteurDessins - a.hauteur - a.lever)}" width="${a.largeur}" height="${a.hauteur}" href="data:image/png;base64,${a.png.toString("base64")}"/>`;
          x += a.largeur + 2;
        }
        const y = b.y + j.hauteurDessins + taille * 0.9;
        return out + nomme(j, milieu, y, tombe, tombe ? chute(j.tombe!) : `${part(j.max)} puis ${part(j.fin)}`);
      })
      .join("");

  const css = (n: number) => `rgb(${mele(couleurs.get(n) ?? COULEUR_GAULOIS, [4, 10, 40], 0.45).map(Math.round).join(",")})`;
  const signes = (batiments: readonly BatimentFinal[]) => {
    let out = "";
    for (const [genre, x, y, n, niveau] of batiments) {
      if (!nous.has(n)) continue;
      const [px, py] = surLaVue(vue, x, y);
      if (px >= 0 && py >= 0 && px <= W - PANNEAU && py <= H) out += signe(genre, px, py, 7 + Math.min(4, 1.35 * Math.log2(niveau)), css(n));
    }
    return out;
  };

  const decor = habiller({ ...habits, defaite: { points: d.perdus, carte: true }, comptesFinaux: suivi.auPlusFort, horsCarte: [...d.joueurs.filter((j) => !surLaCarte.some((s) => s.client === j.client)).map((j) => j.nom), ...countedWords(d)] });
  const auPlusFort = suivi.auPlusFort.some((n) => n > 0) ? texte({ text: "Leur équipe, au plus fort", x: W - MARGE, y: H - 160, size: 22, anchor: "end", color: CLAIR }) : "";

  // L'affiche fixe : la carte peinte au double, puis réduite.
  const fine = tramer(etat, { ...vue, ech: vue.ech / 2 }, W * 2, H * 2);
  const qui = Uint16Array.from(fine.cases, (t) => (t < 0 ? 0 : etat.proprio[t]!));
  const retombees = Uint8Array.from(fine.cases, (t) => (t < 0 ? 0 : etat.retombees[t]!));
  const fond = await sharp(peindre(fine, qui, retombees, encres, 2), { raw: { width: W * 2, height: H * 2, channels: 3 } }).resize(W, H).png({ compressionLevel: 1 }).toBuffer();
  const fixe = await sharp(fond)
    .composite([calqueSvg(signes(etat.batiments ?? []) + decor(d.seconds, suivi.auPlusFort) + auPlusFort + debout()), ...calques])
    .png()
    .toBuffer();

  const terres = Math.max(1, film.terrain.reduce((n, octet) => n + (seConquiert(octet) ? 1 : 0), 0));
  const conquete = (lu: FilmBrutLu, largeurDuGif: number, jusqua?: number) => {
    // Le pseudo de chacun dès qu'il a une terre, comme pour les victoires (demande du pilote, 26 décembre 2026) : il suit son
    // territoire. Tombé, il reste à sa dernière place, et les autres noms l'évitent.
    const tailles = new Map(aPoser.map((j) => [j.n, { w: Math.max(fonts.width(j.nomEcrit.text, "strong", j.nomEcrit.size), fonts.width("moins de 0,1 %", "strong", petit), fonts.width(chute(images), "strong", petit)) + 12, h: j.nomEcrit.size * 0.9 + petit + 12 }]));
    const tombes: Boite[] = [];
    /** La dernière place connue de chaque nom, même quand son joueur n'a plus de terre à l'image. */
    const dernieres = new Map<number, Boite>();
    const figes = new Set<number>();
    const suivre = suivreLesTerritoires(lu, vue, tailles, zone, tombes);
    return animer({
      film: lu,
      largeur: largeurDuGif,
      jusqua,
      etat,
      vue,
      encres,
      fixe,
      duree: d.seconds,
      calques,
      dessus: ({ rang, secondes, debout: batiments, bombes, proprio }) => {
        const parts = new Map<number, number>();
        for (let c = 0; c < proprio.length; c++) {
          const n = proprio[c]! >> 1;
          if (suivi.joueurs.has(n) && seConquiert(film.terrain[c]!)) parts.set(n, (parts.get(n) ?? 0) + 1 / terres);
        }
        for (const j of aPoser) {
          const derniere = dernieres.get(j.n);
          // Jamais encore nommé (il n'a eu que quelques cases) : il l'est d'abord là où elles sont.
          if (j.tombe === null || rang <= j.tombe || figes.has(j.n) || !derniere) continue;
          figes.add(j.n);
          tombes.push(derniere);
        }
        const places = suivre(figes.size > 0 ? proprio.map((v) => (figes.has(v >> 1) ? 0 : v)) : proprio);
        for (const [n, b] of places) dernieres.set(n, b);
        const noms = aPoser.map((j) => {
          const tombe = figes.has(j.n);
          const b = tombe ? dernieres.get(j.n) : places.get(j.n);
          return b ? nomme(j, Math.round(b.x + b.w / 2), Math.round(b.y + j.nomEcrit.size * 0.9), tombe, tombe ? chute(j.tombe!) : part(parts.get(j.n) ?? 0)) : "";
        });
        return signes(batiments) + bombes + decor(secondes, compterBatiments(batiments, nous)) + noms.join("");
      },
    });
  };
  return { fixe, conquete, carte: true };
}

/* ---------- Le message ---------- */

const phraseDe = (j: Defaite["joueurs"][number]) =>
  j.bilan ? `${j.nom} : ${pointsSignes(j.bilan.total)} (${pointsSignes(j.bilan.gagnes)} gagnés, ${pointsSignes(j.bilan.perdus)} perdus, ${fmtInt(j.bilan.victoires)} V ${fmtInt(j.bilan.defaites)} D)` : `${j.nom} : ses parties ne se lisent pas`;
const titre = (d: Defaite, tag: string) => `Défaite de [${tag}] sur la carte ${mapLabel(d.map)}, ${victoryWhen({ start: d.start }).toLowerCase()}, heure de Paris. ${pointsSignes(d.perdus)} pour le clan, ${tileLength(d.seconds)} de partie.`;

/** La limite de Discord pour la description d'une image. */
const MAX_ALT = 1_024;
/** La description de l'image, pour les lecteurs d'écran : autant de Gaulois que la limite le permet, et toujours le crédit. */
export function descriptionDeDefaite(d: Defaite, tag: string, image: { gif: boolean; carte: boolean }): string {
  const fin = ` ${image.carte ? FINAL_NOTE : `Nom de la carte : ${OPENFRONT_CREDIT}, CC BY-SA 4.0`}`;
  for (let n = d.joueurs.length; ; n--) {
    const reste = d.joueurs.length - n;
    const joueurs = [...d.joueurs.slice(0, n).map(phraseDe), ...(reste > 0 ? [`et ${fmtInt(reste)} de plus`] : [])].join(" ; ");
    const alt = `${titre(d, tag)}${image.gif ? " Image animée : la partie du début à la fin." : ""} Points sur 30 jours : ${joueurs}.${fin}`;
    if (alt.length <= MAX_ALT || n === 0) return alt.slice(0, MAX_ALT);
  }
}

/** Le message : l'image et un bouton, ou le texte seul si l'image ne se dessine pas. Il ne mentionne personne. */
export function messageDeDefaite(d: Defaite, tag: string, siteUrl: string, image: { alt: string; filename: string } | null): Record<string, unknown> {
  const site = siteUrl.replace(/\/$/, "");
  if (image) return imageMessage(site, image, [{ label: "Revoir la partie", url: revoirLaPartie(site, d.id) }]);
  let n = d.joueurs.length;
  const ecrire = () => [`**${escapeDiscord(titre(d, tag))}**`, "Points sur 30 jours :", ...d.joueurs.slice(0, n).map((j) => `- ${escapeDiscord(phraseDe(j))}`), ...(n < d.joueurs.length ? [`et ${fmtInt(d.joueurs.length - n)} de plus`] : []), `<${revoirLaPartie(site, d.id)}>`, `-# Nom de la carte : ${OPENFRONT_CREDIT}, CC BY-SA 4.0.`].join("\n");
  while (n > 0 && ecrire().length > MAX_CONTENT) n--;
  return textMessage(site, ecrire());
}
