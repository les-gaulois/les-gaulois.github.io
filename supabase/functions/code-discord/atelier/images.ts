/**
 * Les images du robot, une fonction par modèle de la maquette validée le 1er janvier 2027 (« Le Discord rangé »). Chacune
 * décrit une image ; `animer` (`gif.ts`) la dessine, sur le site à sa construction ou dans la fonction au moment du clic.
 * Les textes se lisent aussi dans la description que l'appelant donne à Discord.
 */
import { cadenas, confettis, DORE, etendard, MARINE, petitCadenas, plaque, plaqueDEtat, pluieDeStateres, ruban, rubanDeVocal, solDe, somme, SOMBRE, tasDeStateres, VERT_SCORE, type TeinteDePlaque, type TeinteDeRuban } from "./decor.ts";
import { largeurEcrite, texteEcrit, type Ecrit } from "./encre.ts";
import { debout, OMBRE, piece, souffle } from "./gens.ts";
import { ECHELLE as E, type ImageAnimee } from "./gif.ts";
import { mot, motQuiTient, titre } from "./lettres.ts";
import { bandeDuBooster, corpsDuBooster, objet, type NomDObjet } from "./objets.ts";
import { PAYSAGE, type NomDePaysage } from "./paysage.ts";
import { VIDE, type Dessin } from "./toile.ts";

const H = PAYSAGE.hauteur;
/** Ce qu'on ajoute de ciel quand une plaque ou une jauge passe au-dessus des noms. */
const CIEL = 26;

/** Quelqu'un sur une image : son nom et son Gaulois, `null` s'il n'en a pas. */
export interface Quelquun {
  nom: string;
  gaulois: Dessin | null;
}

/** Retourne le paysage quand le Gaulois de gauche cacherait la lune ou le drapeau du clan. */
const aGauche = (p: NomDePaysage, autour = 52): number | "tout" | undefined => {
  const k = p[1];
  if (k === "1" || (k === "8" && autour !== 52)) return autour;
  return k === "3" || k === "4" ? "tout" : undefined;
};

const NOM_LARGE = 318;
const nomAuDessus = (q: Quelquun, x: number, sol: number, max = NOM_LARGE): Ecrit => ({
  texte: q.nom,
  x: x * E,
  y: (sol - (q.gaulois ?? OMBRE).h * 2 - 19) * E + 26,
  taille: 42,
  couleur: DORE,
  place: "centre",
  max,
});

/** Un panneau : un Gaulois au milieu, son titre sur le ruban, au besoin une plaque au-dessus (« 5 en attente »). */
export function panneau(o: { titre: string; paysage: NomDePaysage; gaulois: Dessin | null; teinte?: TeinteDeRuban; plaque?: string; fete?: boolean; objets?: readonly { dessin: Dessin; x: number; bas: number }[] }): ImageAnimee {
  const sol = solDe(o.titre);
  return {
    h: H,
    paysage: o.paysage,
    peindre: (t, u) => {
      if (o.fete) confettis(t, u);
      for (const q of o.objets ?? []) t.pose(q.dessin, Math.round(q.x - q.dessin.w / 2), sol - q.dessin.h - q.bas + 3 - Math.round(Math.max(0, Math.sin(u * Math.PI * 2 + q.x)) * 2));
      debout(t, u, o.gaulois, 204, sol);
      if (o.plaque) plaque(t, 120, 22, 160, 30);
      ruban(t, o.titre, sol, { teinte: o.teinte });
    },
    ecrits: o.plaque ? [{ texte: o.plaque, x: 200 * E, y: 37 * E, taille: 42, couleur: "#ffffff", place: "centre", sur: MARINE, max: 440 }] : [],
  };
}

/** La réponse à un clic : le sujet sur le ruban, l'état sur une plaque, le Gaulois de qui a cliqué. */
export function etat(o: { titre: string; etat: string; paysage: NomDePaysage; gaulois: Dessin | null; teinte: TeinteDePlaque; fete?: boolean; ruban?: TeinteDeRuban }): ImageAnimee {
  const sol = solDe(o.titre);
  return {
    h: H,
    paysage: o.paysage,
    miroir: aGauche(o.paysage),
    peindre: (t, u) => {
      if (o.fete) confettis(t, u, 40);
      debout(t, u, o.gaulois, 86, sol, { fete: o.fete });
      plaqueDEtat(t, o.etat, 268, sol, o.teinte);
      ruban(t, o.titre, sol, { teinte: o.ruban });
    },
  };
}

/** Une fiche du panel de l'équipe : le nom, puis deux lignes ; la valeur en doré quand elle demande l'attention. */
export function fiche(o: { titre: string; qui: Quelquun; lignes: readonly { nom: string; valeur: string; alerte?: boolean }[]; paysage: NomDePaysage; teinte?: TeinteDeRuban }): ImageAnimee {
  const sol = solDe(o.titre);
  const [x, w] = [156, 230];
  const haut = 40;
  return {
    h: H,
    paysage: o.paysage,
    miroir: aGauche(o.paysage),
    peindre: (t, u) => {
      debout(t, u, o.qui.gaulois, 84, sol);
      plaque(t, x, haut, w, 130);
      o.lignes.forEach((_, i) => t.r(x + 12, haut + 46 + i * 28, w - 24, 1, "#2b3d86"));
      ruban(t, o.titre, sol, { teinte: o.teinte ?? "bleu" });
    },
    ecrits: [
      { texte: o.qui.nom, x: (x + 12) * E, y: (haut + 26) * E, taille: 42, couleur: DORE, sur: MARINE, max: (w - 24) * E },
      ...o.lignes.flatMap((l, i): Ecrit[] => {
        const y = (haut + 61 + i * 28) * E;
        const large = largeurEcrite(l.nom, 32);
        return [
          { texte: l.nom, x: (x + 12) * E, y, taille: 32, couleur: "#c3cdf2", sur: MARINE },
          { texte: l.valeur, x: (x + w - 12) * E, y, taille: 32, couleur: l.alerte ? DORE : "#ffffff", place: "droite", sur: MARINE, max: (w - 24) * E - large - 24 },
        ];
      }),
    ],
  };
}

/** Une équipe sur l'image : victoire dans le vocal, bilan de la soirée. Trois Gaulois au plus, le reste est nommé dessous. */
export function equipe(o: { titre: string; gens: readonly Quelquun[]; paysage: NomDePaysage; plaque?: string; fete?: boolean }): ImageAnimee {
  const gens = o.gens.slice(0, 3);
  const ciel = o.plaque ? CIEL : 0;
  const sol = solDe(o.titre) + ciel;
  const places = gens.length === 1 ? [200] : gens.length === 2 ? [130, 270] : [76, 200, 324];
  return {
    h: H + ciel,
    haut: -ciel,
    paysage: o.paysage,
    miroir: aGauche(o.paysage, o.paysage === "p1j" ? 52 : 62),
    peindre: (t, u) => {
      if (o.fete) confettis(t, u);
      gens.forEach((g, i) => debout(t, u, g.gaulois, places[i]!, sol, { rang: i }));
      if (o.plaque) plaque(t, 92, 5, 216, 30);
      ruban(t, o.titre, sol);
    },
    ecrits: [
      ...gens.map((g, i) => nomAuDessus(g, places[i]!, sol, 360)),
      ...(o.plaque ? [{ texte: o.plaque, x: 200 * E, y: 20 * E, taille: 42, couleur: "#ffffff", place: "centre", sur: MARINE, max: 620 } as const] : []),
    ],
  };
}

/* ---------- Les vocaux ---------- */

/** Le bandeau d'un vocal créé : le Gaulois du propriétaire, le nom sur le ruban ; de nuit et cadenassé s'il est fermé. */
export function bandeauDeVocal(o: { nom: string; chef: Quelquun; ferme: boolean }): ImageAnimee {
  const h = 150;
  return {
    h,
    paysage: o.ferme ? "p8n" : "p8j",
    haut: 62,
    peindre: (t, u) => {
      debout(t, u, o.chef.gaulois, 66, h);
      rubanDeVocal(t, o.nom, 112, 378, 62, 46);
      if (o.ferme) cadenas(t, 234, 14);
    },
    ecrits: [{ texte: o.chef.nom, x: 112 * E, y: 126 * E, taille: 42, couleur: DORE, max: 760 }],
  };
}

const PAYSAGES_DES_VOCAUX = [
  ["p5j", 110],
  ["p3j", 95],
  ["p2n", 40],
  ["p1n", 110],
  ["p2n", 95],
  ["p4j", 85],
] as const satisfies readonly (readonly [NomDePaysage, number])[];

/** Une ligne de la liste des vocaux : qui le tient, son nom, comment on y entre et combien ils sont. */
export function ligneDeVocal(o: { nom: string; chef: Quelquun; etat: string; cadenas: boolean; rang: number }): ImageAnimee {
  const [paysage, haut] = PAYSAGES_DES_VOCAUX[o.rang % PAYSAGES_DES_VOCAUX.length]!;
  const droite = 376 * E;
  const etatEcrit: Ecrit = { texte: o.etat, x: droite, y: 47 * E + 3, taille: 38, couleur: "#ffffff", place: "droite", max: 560 };
  const large = largeurEcrite(texteEcrit(etatEcrit), 38, true);
  return {
    h: 58,
    paysage,
    haut,
    peindre: (t, u) => {
      const s = o.chef.gaulois ?? OMBRE;
      t.pose(s, 46 - s.w, 1 - souffle(u, o.rang), { k: 2 });
      if (!o.chef.gaulois) titre(t, mot("???", "#ffffff"), 29, 34, 2, SOMBRE, 2);
      rubanDeVocal(t, o.nom, 92, 376, 1, 32);
      if (o.cadenas) petitCadenas(t, Math.round((droite - large) / E) - 16, 40);
    },
    ecrits: [{ texte: o.chef.nom, x: 93 * E, y: 47 * E + 3, taille: 38, couleur: DORE, max: Math.round(droite - large - 93 * E - (o.cadenas ? 80 : 30)) }, etatEcrit],
  };
}

/** Ceux qui cherchent une équipe : un Gaulois à sa taille et son nom, six au plus sur l'image. */
export function cherchentUneEquipe(gens: readonly Quelquun[]): ImageAnimee {
  const l = gens.slice(0, 6);
  const pas = 372 / Math.max(3, l.length);
  const x = (i: number): number => 200 + (i - (l.length - 1) / 2) * pas;
  return {
    h: 112,
    paysage: "p5j",
    haut: 112,
    peindre: (t, u) => {
      l.forEach((g, i) => {
        const s = g.gaulois ?? OMBRE;
        t.r(x(i) - 16, 96, 32, 2, "#3a2a10").pose(s, Math.round(x(i) - s.w / 2), 35 - souffle(u, i * 1.7));
      });
      ruban(t, "Ils cherchent une team", 4, { haut: 28, x0: 44 });
    },
    ecrits: l.map((g, i) => ({ texte: g.nom, x: x(i) * E, y: 104 * E, taille: l.length > 4 ? 28 : 38, couleur: "#ffffff", place: "centre", max: pas * E - 12 })),
  };
}

/* ---------- La bienvenue et le parrain ---------- */

const RANGS_D_ACCUEIL = [43, 113, 287, 354] as const;

/** L'arrivée d'un nouveau : sa photo sur l'étendard, son pseudo sur le ruban. Avec un parrain : lui seul, et un ruban bleu. */
export function bienvenue(o: { nom: string; photo: Dessin; clan: readonly Quelquun[]; parrain?: Quelquun }): ImageAnimee {
  const p = o.parrain;
  const gens: { q: Quelquun; x: number }[] = p ? [{ q: p, x: 130 }] : o.clan.slice(0, 4).map((q, i) => ({ q, x: RANGS_D_ACCUEIL[i]! }));
  const sol = 232;
  const haut = p ? motQuiTient(`${p.nom} l'accueille`, "#ffe07a", { trois: 380, deux: 380 }) : { m: mot("Bienvenue", "#ffffff"), k: 3 as const };
  return {
    h: 288,
    paysage: "p1j",
    peindre: (t, u) => {
      titre(t, haut.m, Math.round(200 - (haut.m.w * haut.k) / 2), 9 + (haut.m.haut ? 6 : 0), haut.k, SOMBRE, 2);
      etendard(t, u, p ? 272 : 200, 66, o.photo);
      gens.forEach(({ q, x }, i) => debout(t, u, q.gaulois, x, sol, { rang: i }));
      ruban(t, o.nom, 228, { teinte: p ? "bleu" : "rouge", haut: 54, couleur: "#ffe07a", pseudo: true });
    },
    ecrits: gens.map(({ q, x }, i) => ({ ...nomAuDessus(q, x, sol, p ? 400 : i === 0 || i === 3 ? 236 : 210), y: (sol - 145) * E + 26, taille: 38 as const })),
  };
}

/** Le parrain et le nouveau, côte à côte. `minutes` : la barre des 20 minutes, qui va vers la pièce. */
export function ensemble(o: { titre: string; parrain: Quelquun; nouveau: Quelquun; paysage: NomDePaysage; minutes?: number; attendu?: boolean }): ImageAnimee {
  const ciel = o.minutes === undefined ? 0 : CIEL;
  const sol = solDe(o.titre) + ciel;
  // Celui qu'on attend encore : son ombre, une case sur deux.
  const ombre: Dessin = { ...OMBRE, d: OMBRE.d.map((c, i) => (c !== VIDE && (c & 255) > 45 && ((i % OMBRE.w) + Math.floor(i / OMBRE.w)) % 2 ? VIDE : c)) };
  return {
    h: H + ciel,
    haut: -ciel,
    paysage: o.paysage,
    peindre: (t, u) => {
      debout(t, u, o.parrain.gaulois, 110, sol);
      if (o.attendu) t.pose(ombre, 290 - ombre.w, sol - ombre.h * 2 + 1, { k: 2 });
      else debout(t, u, o.nouveau.gaulois, 290, sol, { rang: 1 });
      if (o.minutes !== undefined) {
        t.r(58, 18, 274, 20, SOMBRE).r(60, 20, 270, 16, "#22316f").r(60, 20, 270, 2, "#1a2759");
        const L = Math.round(Math.min(20, Math.max(0, o.minutes)) * 13.5);
        if (L) t.r(60, 20, L, 16, "#2fa84f").r(60, 20, L, 3, "#7be08f").r(60, 33, L, 3, "#1d7a38");
        for (let i = 1; i < 4; i++) t.r(60 + i * 67, 20, 2, 16, SOMBRE);
        t.pose(piece(24), 314, 6, { k: 2, c: SOMBRE }).pose(piece(24), 312, 4, { k: 2 });
      }
      ruban(t, o.titre, sol);
    },
    ecrits: [nomAuDessus(o.parrain, 110, sol, 500), nomAuDessus(o.nouveau, 290, sol, 500)],
  };
}

/** L'engagement du parrain : ce qu'il gagne, ce qu'il perd. */
export function engagement(o: { parrain: Quelquun; gain: string; perte: string }): ImageAnimee {
  const sol = solDe("Attention !");
  const mention = (texte: string, y: number): Ecrit => ({ texte, x: 276 * E, y, taille: 42, couleur: "#ffffff", place: "centre" });
  return {
    h: H,
    paysage: "p1j",
    miroir: aGauche("p1j"),
    peindre: (t, u) => {
      debout(t, u, o.parrain.gaulois, 84, sol);
      somme(t, o.gain, 276, 7, { large: 172, haut: 80 });
      somme(t, o.perte, 276, 95, { large: 172, haut: 80, perdue: true });
      ruban(t, "Attention !", sol);
    },
    ecrits: [nomAuDessus(o.parrain, 84, sol, 420), mention("Tu réussis", 11 * E + 26), mention("Tu ne viens pas", 99 * E + 26)],
  };
}

/** La fin d'un parrainage : les pièces tombent, ou la somme perdue. */
export function finDuParrain(o: { parrain: Quelquun; nouveau: Quelquun; somme: string; perdu: boolean }): ImageAnimee {
  const ti = o.perdu ? "Trop tard" : "Bravo !";
  const sol = solDe(ti);
  const cx = o.perdu ? 270 : 200;
  return {
    h: H,
    paysage: o.perdu ? "p2n" : "p7j",
    peindre: (t, u) => {
      if (!o.perdu) pluieDeStateres(t, u);
      debout(t, u, o.parrain.gaulois, o.perdu ? 96 : 60, sol, { fete: !o.perdu });
      if (!o.perdu) debout(t, u, o.nouveau.gaulois, 340, sol, { rang: 1, fete: true });
      somme(t, o.somme, cx, 52, { perdue: o.perdu });
      if (!o.perdu) tasDeStateres(t, 200, sol);
      ruban(t, ti, sol);
    },
    ecrits: [
      nomAuDessus(o.parrain, o.perdu ? 96 : 60, sol, 340),
      ...(o.perdu ? [] : [nomAuDessus(o.nouveau, 340, sol, 340)]),
      { texte: o.perdu ? "Perdu" : "Gagné", x: cx * E, y: 57 * E + 26, taille: 42, couleur: "#ffffff", place: "centre" },
    ],
  };
}

/* ---------- Le classement ---------- */

/** Une ligne du classement : sa place, son nom, ses points tels qu'on les lit. */
export interface LigneDuClassement {
  place: number;
  nom: string;
  points: string;
  /** Pour le podium seulement. */
  gaulois?: Dessin | null;
}
/** Trois sur le podium et huit dessous, puis vingt-quatre par page. */
export const PREMIERE_PAGE = 11;
export const PAR_PAGE = 24;
export const pagesDuClassement = (n: number): number => (n <= PREMIERE_PAGE ? 1 : 1 + Math.ceil((n - PREMIERE_PAGE) / PAR_PAGE));

const HAUT_DU_CLASSEMENT = 288;
const METAUX = [
  ["#ffc93a", "#fff0a8", "#a86a08"],
  ["#c3cfe8", "#ffffff", "#71809f"],
  ["#d98244", "#ffbe8a", "#87431a"],
] as const;
const MARCHES = [
  [200, 130],
  [72, 138],
  [328, 142],
] as const;

interface Rangee {
  l: LigneDuClassement;
  x: number;
  y: number;
  h: number;
}
const rangeesDe = (l: readonly LigneDuClassement[], y0: number, parColonne: number, h: number): Rangee[] =>
  l.map((q, i) => ({ l: q, x: 6 + Math.floor(i / parColonne) * 196, y: y0 + (i % parColonne) * h, h: h - 2 }));
const LARGE = 192;
function peindreLesRangees(t: Parameters<ImageAnimee["peindre"]>[0], rangees: readonly Rangee[]): void {
  for (const { x, y, h } of rangees) t.r(x, y, LARGE, h, SOMBRE).r(x + 1, y + 1, LARGE - 2, h - 2, "#4560c8").r(x + 2, y + 2, LARGE - 4, h - 4, MARINE).r(x + 2, y + 2, 27, h - 4, "#2b49b8");
}
const ecrireLesRangees = (rangees: readonly Rangee[]): Ecrit[] =>
  rangees.flatMap(({ l, x, y, h }): Ecrit[] => {
    const milieu = (y + h / 2) * E;
    const points: Ecrit = { texte: l.points, x: (x + LARGE - 6) * E, y: milieu, taille: 32, couleur: VERT_SCORE, place: "droite", sur: MARINE };
    return [
      { texte: String(l.place), x: (x + 15.5) * E, y: milieu, taille: 32, couleur: "#ffffff", place: "centre", sur: "#2b49b8" },
      { texte: l.nom, x: (x + 34) * E, y: milieu, taille: 32, couleur: "#ffffff", sur: MARINE, max: (LARGE - 44) * E - largeurEcrite(l.points, 32) - 12 },
      points,
    ];
  });

/** Une page du classement. La première porte le podium ; un rang sans joueur reste vide. */
export function classement(o: { titre: string; lignes: readonly LigneDuClassement[]; page: number; paysage: NomDePaysage }): ImageAnimee {
  if (o.page > 1) {
    const debut = PREMIERE_PAGE + (o.page - 2) * PAR_PAGE;
    const rangees = rangeesDe(o.lignes.slice(debut, debut + PAR_PAGE), 42, PAR_PAGE / 2, 20);
    return {
      h: HAUT_DU_CLASSEMENT,
      paysage: o.paysage,
      peindre: (t) => {
        ruban(t, o.titre, 5, { haut: 27, x0: 92 });
        peindreLesRangees(t, rangees);
      },
      ecrits: ecrireLesRangees(rangees),
    };
  }
  const podium = o.lignes.slice(0, 3);
  const suite = o.lignes.slice(3, PREMIERE_PAGE);
  const n = Math.max(1, Math.ceil(suite.length / 2));
  const rangees = rangeesDe(suite, 214, n, Math.min(24, Math.floor(72 / n)));
  return {
    h: HAUT_DU_CLASSEMENT,
    paysage: o.paysage,
    peindre: (t, u) => {
      for (const z of [1, 2, 0]) {
        const l = podium[z];
        const [cx, y] = MARCHES[z]!;
        const [metal, clair, sombre] = METAUX[z]!;
        const x = cx - 62;
        t.r(x - 2, y - 2, 128, 70, SOMBRE).r(x, y, 124, 66, metal).r(x, y, 124, 3, clair).r(x + 3, y + 6, 118, 60, SOMBRE).r(x + 4, y + 7, 116, 59, MARINE).r(x, y + 63, 124, 3, sombre);
        if (l) {
          const s = l.gaulois ?? OMBRE;
          t.r(cx - 24, y - 2, 48, 2, "#1a1838").pose(s, cx - s.w, y - 1 - s.h * 2 - souffle(u, z * 2), { k: 2 });
          if (!l.gaulois) titre(t, mot("???", "#ffffff"), cx - 17, y + 61 - s.h * 2, 2, SOMBRE, 2);
          titre(t, mot(String(l.place), metal), x + 9, y + 7 + ((174 - y - 22) >> 1), 2, SOMBRE);
        }
      }
      ruban(t, o.titre, 181, { haut: 27, x0: 92 });
      peindreLesRangees(t, rangees);
    },
    ecrits: [
      ...podium.flatMap((l, z): Ecrit[] => {
        const [cx, y] = MARCHES[z]!;
        const milieu = ((y + 7 + 181) / 2) * E;
        const nom: Ecrit = { texte: l.nom, x: (cx + 11) * E, y: milieu - 22, taille: 38, couleur: DORE, place: "centre", sur: MARINE, max: 90 * E };
        const petit = largeurEcrite(l.nom, 38) > 90 * E;
        return [petit ? { ...nom, taille: 28 } : nom, { texte: l.points, x: (cx + 11) * E, y: milieu + 24, taille: 38, couleur: VERT_SCORE, place: "centre", sur: MARINE }];
      }),
      ...ecrireLesRangees(rangees),
    ],
  };
}

/* ---------- Un grade ---------- */

/** Un membre reçoit son grade : ruban d'or, bouclier et coupe, les deux seules icônes gardées (demande du pilote). */
export function grade(o: { grade: string; qui: Quelquun }): ImageAnimee {
  const sol = solDe(o.grade);
  const [blason, coupe] = [objet("blason"), objet("coupe")];
  const saut = (u: number, e: number): number => -Math.round(Math.max(0, Math.sin(u * Math.PI * 2 + e)) * 2);
  return {
    h: H,
    paysage: "p7n",
    peindre: (t, u) => {
      confettis(t, u);
      t.pose(blason, 112 - (blason.w >> 1), sol - blason.h - 1 + saut(u, 0));
      t.pose(coupe, 296 - (coupe.w >> 1), sol - coupe.h + 3 + saut(u, 2.1));
      debout(t, u, o.qui.gaulois, 204, sol);
      plaque(t, 120, 22, 160, 30);
      ruban(t, o.grade, sol, { teinte: "or" });
    },
    ecrits: [{ texte: o.qui.nom, x: 200 * E, y: 37 * E, taille: 42, couleur: "#ffffff", place: "centre", sur: MARINE, max: 440 }],
  };
}

/* ---------- Les boosters ---------- */

const flotte = (u: number, e = 0): number => Math.round(Math.sin(u * Math.PI * 2 + e) * 2) - 2;
const poseLePaquet = (t: Parameters<ImageAnimee["peindre"]>[0], s: Dessin, cx: number, bas: number, k: number, dy = 0): void => {
  t.pose(s, Math.round(cx - (s.w * k) / 2), bas - s.h * k + dy, { k });
};
const BAS_DU_PAQUET = 182;

/** Un booster et son prix, avant de payer. */
export function prixDuBooster(o: { sorte: NomDObjet; titre: string; prix: string; paysage: NomDePaysage }): ImageAnimee {
  const sol = solDe(o.titre);
  return {
    h: H,
    paysage: o.paysage,
    peindre: (t, u) => {
      t.r(64, sol - 3, 88, 3, "#1a1838");
      poseLePaquet(t, objet(o.sorte), 108, BAS_DU_PAQUET, 2, flotte(u));
      somme(t, o.prix, 284, 48);
      ruban(t, o.titre, sol);
    },
    ecrits: [{ texte: "Prix", x: 284 * E, y: 53 * E + 26, taille: 42, couleur: "#ffffff", place: "centre" }],
  };
}

/** Un booster qui vient d'être ouvert : sa bande vole, le Gaulois saute. */
export function boosterOuvert(o: { sorte: NomDObjet; titre: string; paysage: NomDePaysage; gaulois: Dessin | null }): ImageAnimee {
  const sol = solDe(o.titre);
  const s = objet(o.sorte);
  const [corps, bande] = [corpsDuBooster(s), bandeDuBooster(s)];
  return {
    h: H,
    paysage: o.paysage,
    peindre: (t, u) => {
      confettis(t, u);
      debout(t, u, o.gaulois, 316, sol, { fete: true });
      poseLePaquet(t, corps, 128, BAS_DU_PAQUET, 2);
      const saute = Math.round(Math.abs(Math.sin(u * Math.PI * 2)) * 5);
      bande.forEach((b, i) => {
        const cote = (i / 3) * 2 - 1;
        t.pose(b, Math.round(128 - b.w + cote * 92), 2 - saute + Math.round(cote * cote * 34), { k: 2 });
      });
      ruban(t, o.titre, sol);
    },
  };
}

/** Les boosters qu'on a : un ou deux paquets à côté de son Gaulois. */
export function boostersAOuvrir(o: { sortes: readonly NomDObjet[]; gaulois: Dessin | null }): ImageAnimee {
  const deux = o.sortes.length > 1;
  return {
    h: H,
    paysage: "p3j",
    peindre: (t, u) => {
      debout(t, u, o.gaulois, deux ? 200 : 110, BAS_DU_PAQUET);
      o.sortes.slice(0, 2).forEach((k, i) => poseLePaquet(t, objet(k), deux ? [70, 330][i]! : 300, BAS_DU_PAQUET, 2, flotte(u, i * 2)));
      ruban(t, "Choisis", BAS_DU_PAQUET);
    },
  };
}

/** L'étal : huit boosters sur deux planches. */
export function etalDesBoosters(sortes: readonly NomDObjet[]): ImageAnimee {
  return {
    h: 252,
    paysage: "p3j",
    peindre: (t) => {
      for (const y of [96, 192]) t.r(8, y - 1, 384, 6, SOMBRE).r(9, y, 382, 4, "#9a5f30").r(9, y, 382, 1, "#c4854a");
      sortes.slice(0, 8).forEach((k, i) => poseLePaquet(t, objet(k), 65 + (i % 4) * 90, i < 4 ? 97 : 193, 1));
      ruban(t, "Les boosters", 197);
    },
  };
}
