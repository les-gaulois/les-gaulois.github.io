/**
 * Les pseudos et les plaques des images du robot, en lettres fines (Inter 700) : trois points par case, posées une fois pour
 * toute l'animation. Le tracé vient de `encre-tracee.ts` : la fonction Supabase n'a pas de police.
 */
import { decomprimer } from "../bilan-gif.ts";
import { ENCRE, type TraceDeLettre } from "./encre-tracee.ts";
import { couleur, VIDE } from "./toile.ts";

export type Taille = keyof typeof ENCRE;

/** Un texte à écrire. `x` et `y` en points (trois par case) ; `y` est le milieu des capitales. */
export interface Ecrit {
  texte: string;
  x: number;
  y: number;
  taille: Taille;
  couleur: string;
  place?: "gauche" | "centre" | "droite";
  /** Un cerne sombre autour des lettres, pour un texte posé sur le décor. Sinon, `sur` : la couleur unie derrière. */
  sur?: string;
  /** La largeur permise, en points : au-delà, le texte est coupé par « … ». */
  max?: number;
}

/** La hauteur d'une capitale d'Inter, pour une taille de 1. */
const CAPITALE = 0.727;
const CERNE = "#0a0f26";
const RAYON = 4.5;
const ESPACEMENT = 1.5;
const ESPACE = 0.28;

const ouvertes = new Map<string, Uint8Array>();
function points(taille: Taille, ch: string, t: TraceDeLettre): Uint8Array {
  const cle = `${taille}${ch}`;
  let p = ouvertes.get(cle);
  if (!p) ouvertes.set(cle, (p = decomprimer(Uint8Array.from(atob(t[5]), (c) => c.charCodeAt(0)), 0, t[1] * t[2]).points));
  return p;
}

/** Ce que ces lettres savent écrire d'un texte libre : un signe inconnu perd son accent, sinon il part. */
export function enEncre(texte: string): string {
  const police = ENCRE[42];
  return [...texte.normalize("NFC").replace(/[\s\u00a0\u202f]+/g, " ")]
    .map((ch) => {
      if (ch === " " || police[ch] !== undefined) return ch;
      const base = ch.normalize("NFKD").replace(/[^ -~]/g, "");
      return [...base].every((b) => police[b] !== undefined) ? base : "";
    })
    .join("")
    .replace(/ +/g, " ")
    .trim();
}

export function largeurEcrite(texte: string, taille: Taille, cerne = false): number {
  let w = 0;
  for (const ch of texte) w += (ch === " " ? taille * ESPACE : (ENCRE[taille][ch]?.[0] ?? 0)) + (cerne ? ESPACEMENT : 0);
  return w;
}

/** Le texte tel qu'il s'écrira : ses signes connus, coupé s'il dépasse la largeur permise. */
export function texteEcrit(e: Ecrit): string {
  let t = enEncre(e.texte);
  const cerne = e.sur === undefined;
  if (e.max === undefined || largeurEcrite(t, e.taille, cerne) <= e.max) return t;
  while (t.length > 1 && largeurEcrite(`${t}…`, e.taille, cerne) > e.max) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}

const melange = (a: number, b: number, k: number): number => {
  const c = (d: number): number => Math.round(((a >> d) & 255) * k + ((b >> d) & 255) * (1 - k)) << d;
  return c(16) | c(8) | c(0);
};

/** Écrit les textes sur un calque de `W` × `H` points, `VIDE` où il n'y a rien. */
export function poserLesEcrits(ecrits: readonly Ecrit[], W: number, H: number): Int32Array {
  const calque = new Int32Array(W * H).fill(VIDE);
  for (const e of ecrits) {
    const cerne = e.sur === undefined;
    const t = texteEcrit(e);
    const large = largeurEcrite(t, e.taille, cerne);
    const base = Math.round(e.y + (e.taille * CAPITALE) / 2);
    const depart = e.place === "centre" ? e.x - large / 2 : e.place === "droite" ? e.x - large : e.x;
    const dessous = couleur(e.sur ?? CERNE);
    const encre = couleur(e.couleur);
    // Quatre tons suffisent entre la lettre et ce qu'elle touche : la palette est courte.
    const tons = [dessous, melange(encre, dessous, 1 / 3), melange(encre, dessous, 2 / 3), encre];
    const signes: { p: Uint8Array; w: number; h: number; x: number; y: number }[] = [];
    let x = depart;
    for (const ch of t) {
      const trace = ENCRE[e.taille][ch];
      if (trace) signes.push({ p: points(e.taille, ch, trace), w: trace[1], h: trace[2], x: Math.round(x) + trace[3], y: base + trace[4] });
      x += (ch === " " ? e.taille * ESPACE : (trace?.[0] ?? 0)) + (cerne ? ESPACEMENT : 0);
    }
    const poser = (a: number, b: number, c: number): void => {
      if (a >= 0 && b >= 0 && a < W && b < H) calque[b * W + a] = c;
    };
    if (cerne) {
      const r = Math.ceil(RAYON);
      for (const s of signes)
        for (let j = 0; j < s.h; j++)
          for (let i = 0; i < s.w; i++) {
            if (s.p[j * s.w + i]! < 8) continue;
            for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= RAYON * RAYON) poser(s.x + i + a, s.y + j + b, dessous);
          }
    }
    for (const s of signes)
      for (let j = 0; j < s.h; j++)
        for (let i = 0; i < s.w; i++) {
          const n = Math.round(s.p[j * s.w + i]! / 5);
          if (n > 0) poser(s.x + i, s.y + j, tons[n]!);
        }
  }
  return calque;
}
