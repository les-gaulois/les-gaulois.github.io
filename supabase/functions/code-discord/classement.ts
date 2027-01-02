/**
 * Le classement des joueurs dans le salon « classement » (docs/direction/21-5-le-classement-sur-discord.md). Maquette « Le
 * Discord rangé » validée par le pilote le 1er janvier 2027 : une seule image dans le salon, aujourd'hui, et des boutons pour
 * les autres périodes et les pages. Un clic ouvre une copie que le joueur est seul à voir, et qu'il feuillette sans rien
 * changer pour les autres.
 *
 * Les nombres sont les nôtres : les points que chaque membre a rapportés au clan, tous ceux de chaque partie, sans partage. Le
 * serveur donne les parties de ce mois-ci et du mois d'avant (`classement_points`), le site les totaux d'avant et les pseudos
 * publics (`/classement.json`, `src/lib/classement-discord.ts`). Un anonyme n'est ni nommé ni compté.
 */
import { gaulois } from "./atelier/gens.ts";
import { classement, pagesDuClassement, PAR_PAGE, PREMIERE_PAGE, type LigneDuClassement } from "./atelier/images.ts";
import type { NomDePaysage } from "./atelier/paysage.ts";
import { lireTenue } from "./gaulois.ts";
import type { Deps } from "./index.ts";
import { bouton, direSeul, lirePanneau, poserPanneau, record, repondre, type Clic, type Loose, type Page } from "./reponses.ts";

export const PREFIXE = "classement:";
/** Le fichier du site. */
export const CLASSEMENT_PATH = "/classement.json";

/** Le fichier du site, relu : voir `ClassementPublie` (`src/lib/classement-discord.ts`). */
export interface Classement {
  v: string;
  depuis: string;
  avant: string;
  aLire: number;
  joueurs: readonly { id: string; nom: string; avant: number }[];
}
/** `classement` : le fichier du site, aux mêmes conditions que les fiches. Absent ou `null` : rien à montrer. */
export type ClassementDeps = Deps & { classement?(): Promise<Classement | null> };

const date = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const nombre = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** Le fichier du site, relu sans lui faire confiance : `null` s'il n'a pas la forme attendue. Une ligne mal formée est écartée. */
export function parseClassement(value: unknown): Classement | null {
  const f = record(value);
  const [v, depuis, avant, aLire, lignes] = [f?.["v"], f?.["depuis"], f?.["avant"], f?.["aLire"], f?.["joueurs"]];
  if (typeof v !== "string" || !/^[0-9a-f]{12}$/.test(v) || !date(depuis) || !date(avant) || !nombre(aLire) || !Array.isArray(lignes)) return null;
  const joueurs = lignes.flatMap((ligne: unknown) => {
    const [id, nom, points] = Array.isArray(ligne) ? (ligne as unknown[]) : [];
    return typeof id === "string" && /^[A-Za-z0-9]{1,32}$/.test(id) && typeof nom === "string" && nom.trim() !== "" && nom.length <= 64 && nombre(points) ? [{ id, nom, avant: points }] : [];
  });
  return { v, depuis, avant, aLire, joueurs };
}

/* ---------- Les lignes ---------- */

export type Periode = "jour" | "semaine" | "mois" | "toujours";
const PERIODES: Readonly<Record<Periode, { bouton: string; titre: string; paysage: NomDePaysage; vide: string }>> = {
  jour: { bouton: "Aujourd'hui", titre: "Aujourd'hui", paysage: "p6j", vide: "Personne n'a encore rapporté de points aujourd'hui." },
  semaine: { bouton: "Semaine", titre: "Cette semaine", paysage: "p3j", vide: "Personne n'a encore rapporté de points cette semaine." },
  mois: { bouton: "Mois", titre: "Ce mois-ci", paysage: "p5j", vide: "Personne n'a encore rapporté de points ce mois-ci." },
  toujours: { bouton: "Toujours", titre: "Depuis toujours", paysage: "p4j", vide: "Personne n'a encore rapporté de points." },
};
const ORDRE = Object.keys(PERIODES) as readonly Periode[];
/** Les paysages des pages suivantes, dans l'ordre, puis on recommence. */
const SUITE: readonly NomDePaysage[] = ["p1j", "p2j", "p3j", "p8j", "p6j", "p7j", "p5j", "p4n", "p1n"];

export interface Ligne {
  id: string;
  nom: string;
  place: number;
  centiemes: number;
}

/** « 1 234,56 » : des centièmes entiers, jamais un nombre à virgule qui s'arrondit. */
export const enPoints = (centiemes: number): string => `${String(Math.floor(centiemes / 100)).replace(/\B(?=(\d{3})+$)/g, " ")},${String(centiemes % 100).padStart(2, "0")}`;

/**
 * Tous ceux qui ont rapporté des points, du plus au moins. À égalité, la même place pour chacun (des Gaulois qui gagnent
 * ensemble ont les mêmes points), et l'ordre des pseudos : deux dessins du même classement sont toujours pareils.
 */
export function ranger(joueurs: readonly { id: string; nom: string; centiemes: number }[]): Ligne[] {
  const l = joueurs.filter((j) => j.centiemes > 0).sort((a, b) => b.centiemes - a.centiemes || a.nom.localeCompare(b.nom, "fr") || (a.id < b.id ? -1 : 1));
  let place = 0;
  return l.map((j, i) => {
    if (i === 0 || l[i - 1]!.centiemes !== j.centiemes) place = i + 1;
    return { ...j, place };
  });
}

/** L'empreinte d'un identifiant public, sous laquelle le serveur range les joueurs (`internal.hash_public_id`). */
async function empreinte(id: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)))].map((o) => o.toString(16).padStart(2, "0")).join("");
}

async function lire(periode: Periode, deps: ClassementDeps): Promise<{ fichier: Classement; lignes: Ligne[]; releve: number | null }> {
  const fichier = await deps.classement?.();
  if (!fichier) throw new Error("le site ne donne pas le classement");
  const empreintes = await Promise.all(fichier.joueurs.map((j) => empreinte(j.id)));
  const r = await deps.rpc("classement_points", { p_empreintes: empreintes, p_avant: fichier.avant });
  const points = record(r?.["points"]);
  if (r?.["ok"] !== true || !points) throw new Error(`points du classement : ${String(r?.["error"] ?? "pas de réponse")}`);
  const rang = ORDRE.indexOf(periode);
  const lignes = ranger(
    fichier.joueurs.map((j, i) => {
      const notes = points[empreintes[i]!];
      const depuis: unknown = Array.isArray(notes) ? notes[rang] : 0;
      return { id: j.id, nom: j.nom, centiemes: (nombre(depuis) ? depuis : 0) + (periode === "toujours" ? j.avant : 0) };
    }),
  );
  return { fichier, lignes, releve: nombre(r["releve"]) ? r["releve"] : null };
}

/* ---------- La page ---------- */

/** Les trois premiers avec leur Gaulois, `null` pour qui n'en a pas ou si la base ne répond pas. */
async function podium(lignes: readonly Ligne[], deps: Deps): Promise<(LigneDuClassement["gaulois"])[]> {
  if (lignes.length === 0) return [];
  const e = await Promise.all(lignes.map((l) => empreinte(l.id)));
  const tenues = record((await deps.rpc("gaulois_des_joueurs", { p_empreintes: e }).catch(() => null))?.["gaulois"]);
  return e.map((cle) => {
    const tenue = lireTenue(tenues?.[cle]);
    return tenue ? gaulois(tenue) : null;
  });
}

/** Les boutons. `ou` : « s », sur le message du salon, ouvre une copie ; « p », dans la copie, la remplace sur place. */
function boutons(periode: Periode, page: number, pages: number, ou: "s" | "p"): Page["blocs"] {
  // Le dernier signe dit quel bouton c'est : deux boutons d'un message n'ont jamais le même numéro, même s'ils mènent au même endroit.
  const id = (p: Periode, n: number, role: 0 | 1 | 2): string => `${PREFIXE}${ou}:${p}:${n}:${role}`;
  const periodes = ORDRE.map((p): Loose => bouton(p === periode ? "bleu" : "gris", PERIODES[p].bouton, id(p, 1, 0)));
  return [
    { boutons: periodes, egaux: true },
    {
      boutons: [
        bouton("gris", "Précédent", id(periode, Math.max(1, page - 1), 1), { gris: page <= 1 }),
        bouton("gris", `Page ${page} sur ${pages}`, `${PREFIXE}page`, { gris: true }),
        bouton("gris", "Suivant", id(periode, Math.min(pages, page + 1), 2), { gris: page >= pages }),
      ],
      egaux: true,
    },
  ];
}

/** Une page du classement. Une page qui n'existe plus devient la dernière. */
export async function pageDuClassement(periode: Periode, voulue: number, ou: "s" | "p", deps: ClassementDeps): Promise<Page> {
  const { fichier, lignes, releve } = await lire(periode, deps);
  const { titre, paysage, vide } = PERIODES[periode];
  const pages = pagesDuClassement(lignes.length);
  const page = Math.min(Math.max(1, voulue), pages);
  const debut = page === 1 ? 0 : PREMIERE_PAGE + (page - 2) * PAR_PAGE;
  const montrees = lignes.slice(debut, debut + (page === 1 ? PREMIERE_PAGE : PAR_PAGE));
  const gens = page === 1 ? await podium(lignes.slice(0, 3), deps) : [];
  const secondes = (iso: string): number => Math.floor(Date.parse(iso) / 1000);
  const phrases = [
    lignes.length === 0 ? vide : `Points rapportés au clan${periode === "toujours" ? ` depuis le <t:${secondes(fichier.depuis)}:D>, première partie lue` : ""}.`,
    ...(periode === "toujours" && fichier.aLire > 0 ? [`Il reste des parties à lire pour ${fichier.aLire} ${fichier.aLire > 1 ? "joueurs" : "joueur"}.`] : []),
    ...(releve === null ? [] : [`Mis à jour <t:${releve}:R>.`]),
  ];
  return {
    blocs: [
      {
        image: classement({ titre, page, paysage: page === 1 ? paysage : SUITE[(page - 2) % SUITE.length]!, lignes: lignes.map((l, i) => ({ place: l.place, nom: l.nom, points: enPoints(l.centiemes), gaulois: gens[i] ?? null })) }),
        alt: `${titre}, page ${page} sur ${pages}. ${montrees.length === 0 ? vide : `${montrees.map((l) => `${l.place}. ${l.nom} ${enPoints(l.centiemes)}`).join(" ; ")}.`}`,
      },
      { texte: phrases.join(" ") },
      ...boutons(periode, page, pages, ou),
    ],
  };
}

/* ---------- Le message du salon ---------- */

/** Pose le message du salon, aujourd'hui en première page, ou remet à jour celui qui y est. */
export async function poserClassement(salon: string, deps: ClassementDeps): Promise<boolean> {
  try {
    // Sans paysage, l'image ne se dessine pas : mieux vaut garder celle d'avant.
    if (deps.paysage && !(await deps.paysage(PERIODES.jour.paysage))) return false;
    return await poserPanneau("classement", salon, { ...(await pageDuClassement("jour", 1, "s", deps)), silence: true }, deps);
  } catch (e) {
    deps.log(`classement : ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/**
 * Remet le message à jour quand il a changé, et seulement alors : une partie notée, un autre jour, un autre fichier du site.
 * Le serveur compare et réserve (`classement_prendre`) : un essai toutes les cinq minutes au plus.
 */
export async function classementTic(deps: ClassementDeps): Promise<void> {
  const fichier = await deps.classement?.();
  if (!fichier) return;
  const r = await deps.rpc("classement_prendre", { p_fichier: fichier.v });
  if (r?.["prendre"] !== true) return;
  const panneau = await lirePanneau("classement", deps);
  if (panneau && (await poserClassement(panneau.salon, deps))) await deps.rpc("classement_noter", { p_etat: r["etat"] });
}

/** Un clic : la période ou la page demandée. */
export function classementInteraction(clic: Clic, _sentAt: number, deps: ClassementDeps): Response {
  const m = /^classement:([sp]):(jour|semaine|mois|toujours):([0-9]{1,3}):[012]$/.exec(clic.id);
  if (!m) return direSeul("Ce bouton ne sert plus.");
  return repondre(clic, m[1] === "s" ? "seul" : "place", () => pageDuClassement(m[2] as Periode, Number(m[3]), "p", deps), deps);
}
