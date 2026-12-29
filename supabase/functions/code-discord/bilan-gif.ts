/**
 * Les images de /bilan, moitié faites par le site, moitié par la fonction (docs/direction/21-2-le-bilan-du-serveur.md).
 *
 * Le site dessine à sa construction des GIF sans aucun chiffre (`src/lib/bilan-images.ts`), et range dans une extension du
 * fichier de quoi en écrire : le tracé des chiffres et leur place. La fonction n'a plus qu'à écrire les siens : elle relit la
 * première vue, y pose les chiffres, la réécrit, et glisse de petites vues où il en faut. Les autres vues sont recopiées
 * telles quelles : redessiner toute l'animation prendrait plus de temps que Supabase n'en donne.
 *
 * Aucun import : le site et la fonction lisent ce même fichier. GIF89a, une seule palette, 256 couleurs, la dernière
 * (255) transparente. La fonction ne lit que les GIF écrits par `ecrireGif`.
 */

/** Le numéro de la couleur transparente. */
export const TRANSPARENT = 255;
const EXTENSION = "GALBILAN1.0";

export interface VueDeGif {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Un numéro de couleur par point. */
  points: Uint8Array;
  /** En centièmes de seconde. */
  duree: number;
}

/** Un signe, ou un bout de phrase : l'opacité de chaque point, de 0 à 15, rangée comme une vue de GIF, en base64. */
export interface Trace {
  w: number;
  h: number;
  /** Du point d'écriture au coin en haut à gauche du tracé. */
  dx: number;
  dy: number;
  /** De combien avance l'écriture. */
  avance: number;
  points: string;
}
export type Police = Record<string, Trace>;

/** Un texte à écrire : sa police, sa couleur, sa place. */
export interface Place {
  police: string;
  couleur: [number, number, number];
  x: number;
  y: number;
  centre: boolean;
  /** À partir de deux chiffres : une police plus petite, et sa hauteur. */
  serre?: { police: string; y: number };
}

/** Ce que le site range dans chaque GIF. */
export interface Trousse {
  polices: Record<string, Police>;
  places: Record<string, Place>;
  /** Les textes de la première vue : le nom d'une place, et celui du texte. */
  premiere: { place: string; texte: string }[];
  /** Les petites vues à glisser juste après la vue `apres`. Leur police n'a que des points pleins (15) ou vides (0). */
  ajouts: { apres: number; place: string; texte: string }[];
}

/* ---------- La compression du GIF ---------- */

/** LZW du GIF, 8 bits par point. `[octets, taille]` par morceaux de 255, avec la fin. */
export function comprimer(points: Uint8Array): Uint8Array<ArrayBuffer> {
  let sortie = new Uint8Array(Math.max(1024, points.length >> 1));
  let n = 0;
  let debut = 0;
  const octet = (o: number): void => {
    if (n + 2 >= sortie.length) {
      const plus = new Uint8Array(sortie.length * 2);
      plus.set(sortie);
      sortie = plus;
    }
    if (n === debut) sortie[n++] = 0;
    sortie[n++] = o;
    if (n - debut === 256) {
      sortie[debut] = 255;
      debut = n;
    }
  };
  sortie[n++] = 8;
  debut = n;
  let tampon = 0;
  let bits = 0;
  let taille = 9;
  const code = (c: number): void => {
    tampon |= c << bits;
    bits += taille;
    while (bits >= 8) {
      octet(tampon & 255);
      tampon >>>= 8;
      bits -= 8;
    }
  };
  // La table des suites déjà vues : le code de la suite et le point suivant donnent sa case.
  const cles = new Int32Array(8192).fill(-1);
  const codes = new Uint16Array(8192);
  let prochain = 258;
  code(256);
  let suite = points[0] ?? 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!;
    const cle = (suite << 8) | p;
    let k = ((p << 5) ^ (suite * 7)) & 8191;
    while (cles[k] !== -1 && cles[k] !== cle) k = (k + 1) & 8191;
    if (cles[k] === cle) {
      suite = codes[k]!;
      continue;
    }
    code(suite);
    if (prochain < 4096) {
      if (prochain === 1 << taille && taille < 12) taille++;
      cles[k] = cle;
      codes[k] = prochain++;
    } else {
      code(256);
      cles.fill(-1);
      prochain = 258;
      taille = 9;
    }
    suite = p;
  }
  code(suite);
  if (prochain === 1 << taille && taille < 12) taille++;
  code(257);
  if (bits > 0) octet(tampon & 255);
  if (n > debut) sortie[debut] = n - debut - 1;
  if (n + 1 > sortie.length) {
    const plus = new Uint8Array(n + 1);
    plus.set(sortie);
    sortie = plus;
  }
  sortie[n++] = 0;
  return sortie.slice(0, n);
}

/** L'inverse de `comprimer`, à partir de `debut` : les points, et où finissent les morceaux. */
export function decomprimer(octets: Uint8Array, debut: number, combien: number): { points: Uint8Array; fin: number } {
  if (octets[debut] !== 8) throw new Error("GIF : taille de code inattendue");
  const points = new Uint8Array(combien);
  const avant = new Uint16Array(4096);
  const dernier = new Uint8Array(4096);
  const pile = new Uint8Array(4097);
  for (let i = 0; i < 256; i++) dernier[i] = i;
  let o = debut + 1;
  let reste = octets[o++] ?? 0;
  let tampon = 0;
  let bits = 0;
  let taille = 9;
  let prochain = 258;
  let precedent = -1;
  let premier = 0;
  let n = 0;
  while (reste > 0) {
    while (bits < taille && reste > 0) {
      tampon |= (octets[o++] ?? 0) << bits;
      bits += 8;
      if (--reste === 0) reste = octets[o++] ?? 0;
    }
    if (bits < taille) break;
    const c = tampon & ((1 << taille) - 1);
    tampon >>>= taille;
    bits -= taille;
    if (c === 257) break;
    if (c === 256) {
      taille = 9;
      prochain = 258;
      precedent = -1;
      continue;
    }
    if (c > prochain || (c === prochain && precedent < 0)) throw new Error("GIF : code illisible");
    let haut = 0;
    let q = c;
    if (c === prochain) {
      pile[haut++] = premier;
      q = precedent;
    }
    while (q > 257) {
      pile[haut++] = dernier[q]!;
      q = avant[q]!;
    }
    premier = dernier[q]!;
    pile[haut++] = premier;
    while (haut > 0 && n < combien) points[n++] = pile[--haut]!;
    if (precedent >= 0 && prochain < 4096) {
      avant[prochain] = precedent;
      dernier[prochain++] = premier;
      if (prochain === 1 << taille && taille < 12) taille++;
    }
    precedent = c;
  }
  while (reste > 0) {
    o += reste;
    reste = octets[o++] ?? 0;
  }
  if (n !== combien) throw new Error("GIF : vue incomplète");
  return { points, fin: o };
}

/* ---------- Le fichier ---------- */

const court = (n: number): [number, number] => [n & 255, (n >> 8) & 255];
const coller = (morceaux: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const tout = new Uint8Array(morceaux.reduce((s, m) => s + m.length, 0));
  let o = 0;
  for (const m of morceaux) {
    tout.set(m, o);
    o += m.length;
  }
  return tout;
};

export function vueEnOctets(v: VueDeGif): Uint8Array<ArrayBuffer> {
  // Garder ce qui est dessiné, et la couleur 255 laisse voir ce qu'il y a dessous.
  const tete = [0x21, 0xf9, 4, 0b00000101, ...court(v.duree), TRANSPARENT, 0, 0x2c, ...court(v.x), ...court(v.y), ...court(v.w), ...court(v.h), 0];
  return coller([Uint8Array.from(tete), comprimer(v.points)]);
}

export interface GifLu {
  largeur: number;
  hauteur: number;
  /** 256 couleurs, trois octets chacune. */
  palette: Uint8Array;
  trousse: Trousse;
  premiere: VueDeGif;
  /** Les vues suivantes, telles qu'elles sont dans le fichier. */
  suivantes: Uint8Array[];
}

const teteDuGif = (largeur: number, hauteur: number, palette: Uint8Array): Uint8Array =>
  coller([new TextEncoder().encode("GIF89a"), Uint8Array.from([...court(largeur), ...court(hauteur), 0xf7, 0, 0]), palette, Uint8Array.from([0x21, 0xff, 11, ...new TextEncoder().encode("NETSCAPE2.0"), 3, 1, 0, 0, 0])]);

/** Le GIF du site, sans chiffre, avec sa trousse. */
export function ecrireGif(o: { largeur: number; hauteur: number; palette: Uint8Array; trousse: Trousse; vues: readonly VueDeGif[] }): Uint8Array<ArrayBuffer> {
  const texte = new TextEncoder().encode(JSON.stringify(o.trousse));
  const blocs: Uint8Array[] = [Uint8Array.from([0x21, 0xff, 11, ...new TextEncoder().encode(EXTENSION)])];
  for (let i = 0; i < texte.length; i += 255) {
    const part = texte.subarray(i, i + 255);
    blocs.push(Uint8Array.from([part.length]), part);
  }
  blocs.push(Uint8Array.from([0]));
  return coller([teteDuGif(o.largeur, o.hauteur, o.palette), ...blocs, ...o.vues.map(vueEnOctets), Uint8Array.from([0x3b])]);
}

/** Relit un GIF d'`ecrireGif`. Lève une erreur s'il n'a pas cette forme. */
export function lireGif(f: Uint8Array): GifLu {
  const mot = (o: number): number => (f[o] ?? 0) | ((f[o + 1] ?? 0) << 8);
  if (new TextDecoder().decode(f.subarray(0, 6)) !== "GIF89a" || f[10] !== 0xf7) throw new Error("GIF : forme inattendue");
  const palette = f.slice(13, 13 + 768);
  let o = 13 + 768;
  let trousse: Trousse | null = null;
  let premiere: VueDeGif | null = null;
  const suivantes: Uint8Array[] = [];
  while (f[o] !== 0x3b) {
    if (o >= f.length) throw new Error("GIF : fin manquante");
    if (f[o] === 0x21 && f[o + 1] === 0xff) {
      const nom = new TextDecoder().decode(f.subarray(o + 3, o + 14));
      o += 14;
      const parts: Uint8Array[] = [];
      while ((f[o] ?? 0) > 0) {
        parts.push(f.subarray(o + 1, o + 1 + f[o]!));
        o += 1 + f[o]!;
      }
      o++;
      if (nom === EXTENSION) trousse = JSON.parse(new TextDecoder().decode(coller(parts))) as Trousse;
      continue;
    }
    if (f[o] !== 0x21 || f[o + 1] !== 0xf9 || f[o + 8] !== 0x2c) throw new Error("GIF : bloc inattendu");
    const [x, y, w, h] = [mot(o + 9), mot(o + 11), mot(o + 13), mot(o + 15)];
    if (premiere === null) {
      const lu = decomprimer(f, o + 18, w * h);
      premiere = { x, y, w, h, points: lu.points, duree: mot(o + 4) };
      o = lu.fin;
      continue;
    }
    let fin = o + 19;
    while ((f[fin] ?? 0) > 0) fin += 1 + f[fin]!;
    suivantes.push(f.subarray(o, fin + 1));
    o = fin + 1;
  }
  const [largeur, hauteur] = [mot(6), mot(8)];
  if (!trousse || !premiere || premiere.w !== largeur || premiere.h !== hauteur) throw new Error("GIF : trousse ou première vue absente");
  return { largeur, hauteur, palette, trousse, premiere, suivantes };
}

/* ---------- Écrire les chiffres ---------- */

const versBase64 = (o: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192));
  return btoa(s);
};
export const rangerTrace = (points: Uint8Array): string => versBase64(comprimer(points));
const ouvrirTrace = (t: Trace): Uint8Array => decomprimer(Uint8Array.from(atob(t.points), (c) => c.charCodeAt(0)), 0, t.w * t.h).points;

/** Découpe `texte` en tracés de la police : le plus long bout connu d'abord. Un signe inconnu est une erreur. */
export function decouper(texte: string, police: Police): Trace[] {
  const bouts = Object.keys(police).sort((a, b) => b.length - a.length);
  const traces: Trace[] = [];
  for (let i = 0; i < texte.length; ) {
    const bout = bouts.find((b) => b !== "" && texte.startsWith(b, i));
    if (bout === undefined) throw new Error(`tracé absent : « ${texte.slice(i)} »`);
    traces.push(police[bout]!);
    i += bout.length;
  }
  return traces;
}

/** Écrit un texte dans des points, et rend le rectangle touché. */
function ecrire(points: Uint8Array, largeur: number, palette: Uint8Array, police: Police, place: Place, texte: string): { x: number; y: number; w: number; h: number } {
  const hauteur = points.length / largeur;
  const traces = decouper(texte, police);
  let x = place.x - (place.centre ? traces.reduce((s, t) => s + t.avance, 0) / 2 : 0);
  let [x0, y0, x1, y1] = [largeur, hauteur, 0, 0];
  const melanges = new Map<number, number>();
  const melange = (dessous: number, a: number): number => {
    const cle = (dessous << 4) | a;
    let trouve = melanges.get(cle);
    if (trouve === undefined) {
      const voulu = [0, 1, 2].map((c) => palette[dessous * 3 + c]! + ((place.couleur[c]! - palette[dessous * 3 + c]!) * a) / 15);
      let ecart = Infinity;
      trouve = 0;
      for (let i = 0; i < TRANSPARENT; i++) {
        const e = (palette[i * 3]! - voulu[0]!) ** 2 + (palette[i * 3 + 1]! - voulu[1]!) ** 2 + (palette[i * 3 + 2]! - voulu[2]!) ** 2;
        if (e < ecart) [ecart, trouve] = [e, i];
      }
      melanges.set(cle, trouve);
    }
    return trouve;
  };
  for (const t of traces) {
    const trace = t.w * t.h > 0 ? ouvrirTrace(t) : new Uint8Array();
    const gauche = Math.round(x + t.dx);
    const haut = Math.round(place.y + t.dy);
    for (let j = 0; j < t.h; j++) {
      for (let i = 0; i < t.w; i++) {
        const a = trace[j * t.w + i]!;
        const [px, py] = [gauche + i, haut + j];
        if (a === 0 || px < 0 || py < 0 || px >= largeur || py >= hauteur) continue;
        points[py * largeur + px] = melange(points[py * largeur + px]!, a);
        x0 = Math.min(x0, px);
        y0 = Math.min(y0, py);
        x1 = Math.max(x1, px + 1);
        y1 = Math.max(y1, py + 1);
      }
    }
    x += t.avance;
  }
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/**
 * Pose les textes sur un GIF du site. `textes` : ce que dit chaque texte, par son nom. Une petite vue glissée ne dure que deux
 * centièmes de seconde : elle ne ralentit pas l'animation à l'œil.
 */
export function poserLesChiffres(fichier: Uint8Array, textes: Readonly<Record<string, string>>): Uint8Array<ArrayBuffer> {
  const g = lireGif(fichier);
  const poser = (points: Uint8Array, a: { place: string; texte: string }) => {
    const place = g.trousse.places[a.place];
    const texte = textes[a.texte];
    if (!place || texte === undefined) throw new Error(`bilan : « ${a.place} » ou « ${a.texte} » absent`);
    const choisie = place.serre && texte.length > 1 ? { ...place, ...place.serre } : place;
    const police = g.trousse.polices[choisie.police];
    if (!police) throw new Error(`bilan : police « ${choisie.police} » absente`);
    return ecrire(points, g.largeur, g.palette, police, choisie, texte);
  };
  const points = g.premiere.points.slice();
  for (const a of g.trousse.premiere) poser(points, a);
  const morceaux: Uint8Array[] = [teteDuGif(g.largeur, g.hauteur, g.palette), vueEnOctets({ ...g.premiere, points })];
  g.suivantes.forEach((vue, k) => {
    morceaux.push(vue);
    for (const a of g.trousse.ajouts) {
      if (a.apres !== k + 1) continue;
      // Sur un fond vide : seuls les points du texte sont peints, les autres laissent voir la vue d'avant.
      const seul = new Uint8Array(points.length).fill(TRANSPARENT);
      const zone = poser(seul, a);
      if (zone.w > 0) morceaux.push(vueEnOctets({ ...zone, points: decoupe(seul, g.largeur, zone), duree: 2 }));
    }
  });
  return coller([...morceaux, Uint8Array.from([0x3b])]);
}

function decoupe(points: Uint8Array, largeur: number, z: { x: number; y: number; w: number; h: number }): Uint8Array {
  const part = new Uint8Array(z.w * z.h);
  for (let j = 0; j < z.h; j++) part.set(points.subarray((z.y + j) * largeur + z.x, (z.y + j) * largeur + z.x + z.w), j * z.w);
  return part;
}
