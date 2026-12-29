import { useEffect, useRef, useState } from "preact/hooks";
import { accountLabel, accountShort } from "../lib/niveau";
import { artillerieComptee, AXES, bilanALEcran, NOM_DE_LA_COLONNE, NOM_DU_TITRE, rangsDesScores, scoresDuBilan, TITRES, type BilanALEcran, type GauloisDuBilan, type ScoreDuGaulois, type Titre } from "../lib/rejeu/bilan-ecran";
import { montantDit } from "../lib/rejeu/journal-ecran";
import type { Insignes } from "../lib/rejeu/insignes";
import { NiveauEmblem } from "./NiveauEmblem";
import TeteDuReplay, { type PortraitDuJournal } from "./TeteDuReplay";

interface Props {
  partie: string;
  /** L'adresse du bilan publié de la partie (`/films/<partie>.bilan.json`). */
  adresse: string;
  /** Les Gaulois de la partie d'après sa fiche : la place réservée pendant que le bilan arrive. */
  attendus: number;
  /** La base du site, pour les fiches des membres. */
  base: string;
  /** Les Gaulois, le niveau du compte et l'identifiant public des membres au pseudo public, par pseudo. */
  portraits: Record<string, PortraitDuJournal>;
  insignes: Record<string, Insignes>;
  fiches: Record<string, string>;
  /** Un Gaulois en tenue de départ, montré en gris pour qui n'a pas créé le sien. */
  ombre: { image: string; largeur: number; hauteur: number };
}

/** Un dessin en pixels, d'après ses cases (colonne, rangée) : un carré d'une case par case. */
const chemin = (cases: readonly (readonly [number, number])[]) => cases.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("");
/** Un rectangle de cases, bords compris. */
const bloc = (x0: number, y0: number, x1: number, y1: number): [number, number][] => {
  const cases: [number, number][] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cases.push([x, y]);
  return cases;
};

/** Les dessins des colonnes, en pixels, 12 cases de côté : dessins du site, décoratifs. `creux` : les cases évidées. */
const DESSINS: Record<Titre, { plein: string; creux: string }> = {
  // Une pièce d'or.
  economie: { plein: "M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2z", creux: "M5 3h2v1h1v1H5v1h3v2H7v1H5V8H4V7h3V6H4V4h1z" },
  // Une épée à lame large, la pointe en haut à droite : la lame, la garde en travers, la poignée et son pommeau.
  combat: {
    plein: chemin([
      ...[0, 1, 2, 3, 4, 5].flatMap((k): [number, number][] => [
        [9 - k, 1 + k],
        [10 - k, 1 + k],
        [10 - k, k],
      ]),
      [11, 0],
      [2, 5],
      [3, 6],
      [4, 7],
      [5, 8],
      [6, 9],
      [2, 6],
      [3, 7],
      [4, 8],
      [5, 9],
      [3, 8],
      [2, 9],
      [1, 10],
      [0, 11],
      [0, 10],
      [1, 11],
    ]),
    creux: "",
  },
  // Un cadeau, son ruban en croix.
  soutien: { plein: "M3 1h2v1h2V1h2v2h2v3h-1v5H2V6H1V3h2z", creux: "M5 3h2v8H5zM1 5h10v1H1z" },
  // Une bombe ronde, sa mèche allumée, un reflet sur le haut.
  artillerie: {
    plein: chemin([...bloc(4, 4, 7, 4), ...bloc(3, 5, 8, 5), ...bloc(2, 6, 9, 9), ...bloc(3, 10, 8, 10), ...bloc(4, 11, 7, 11), [7, 3], [8, 3], [9, 2], [10, 1], [11, 0], [9, 0], [11, 2]]),
    creux: chemin([[4, 6], [5, 6], [4, 7]]),
  },
};

/**
 * Les dessins des titres (demande du pilote, 17 novembre 2026 : « un dessin par titre », à la place de la pastille de
 * texte) : une couronne pour le Trésorier, un casque pour le Fer de lance, une main tendue pour le Ravitailleur, et un canon
 * sur sa roue pour l'Artilleur (29 novembre 2026).
 */
const DESSINS_DES_TITRES: Record<Titre, string> = {
  economie: chemin([...bloc(2, 6, 9, 9), [2, 4], [2, 5], [9, 4], [9, 5], ...bloc(5, 3, 6, 5), [1, 3], [10, 3], [5, 2], [6, 2]]),
  combat: chemin([...bloc(4, 2, 7, 2), ...bloc(3, 3, 8, 7), ...bloc(2, 8, 9, 8), [3, 9], [3, 10], [8, 9], [8, 10], [5, 1], [6, 1], [5, 0], [1, 4], [1, 5], [2, 5], [10, 4], [10, 5], [9, 5]]),
  soutien: chemin([...bloc(3, 6, 8, 9), ...bloc(3, 3, 3, 5), ...bloc(5, 2, 5, 5), ...bloc(7, 3, 7, 5), [9, 6], [10, 5], [9, 7], ...bloc(4, 10, 7, 11)]),
  // Le fût du canon, pointé en haut à droite, sur sa roue.
  artillerie: chemin([
    ...[0, 1, 2, 3, 4, 5].flatMap((k): [number, number][] => [
      [4 + k, 6 - k],
      [5 + k, 6 - k],
      [4 + k, 7 - k],
      [5 + k, 7 - k],
    ]),
    ...bloc(2, 7, 4, 8),
    ...bloc(1, 9, 5, 9),
    ...bloc(2, 10, 4, 11),
    [1, 10],
    [5, 10],
  ]),
};

/** Le dessin d'un titre. */
export const IconeDeTitre = ({ axe }: { axe: Titre }) => (
  <svg class="bilan-icone bilan-icone-titre" viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges">
    <path fill="currentColor" d={DESSINS_DES_TITRES[axe]} />
  </svg>
);

/** Le dessin d'une colonne. */
export const IconeDAxe = ({ axe }: { axe: Titre }) => (
  <svg class="bilan-icone" viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges">
    <path fill="currentColor" fill-rule="evenodd" d={DESSINS[axe].plein} />
    {DESSINS[axe].creux && <path fill="var(--bilan-creux)" d={DESSINS[axe].creux} />}
  </svg>
);

/** L'échelle de la jauge d'utilité : 100, la part moyenne, est au milieu ; au-delà de 200, la jauge est pleine. */
const JAUGE_MAX = 200;

/** Les nombres du jeu derrière chaque colonne. */
function nombresDeLAxe(g: GauloisDuBilan, axe: Titre): string {
  if (axe === "economie") return `${montantDit(g.or)} d'or`;
  if (axe === "combat") return `${montantDit(g.attaque)} troupes${g.prises > 0 ? `, ${g.prises} ${g.prises > 1 ? "prises" : "prise"}` : ""}`;
  if (axe === "soutien") return [g.troupesDonnees > 0 && `${montantDit(g.troupesDonnees)} troupes`, g.orDonne > 0 && `${montantDit(g.orDonne)} d'or`].filter(Boolean).join(", ") || "aucun don";
  const n = g.detruites ?? 0;
  return n === 0 ? "aucune case détruite" : `${montantDit(n)} ${n > 1 ? "cases détruites" : "case détruite"}`;
}

/** `origine` : sa place dans le bilan publié, stable d'un tri à l'autre (la clé de sa ligne). */
type Ligne = { g: GauloisDuBilan; score: ScoreDuGaulois; rang: number | null; membre: string | null; origine: number };

/**
 * Le bilan des Gaulois, à droite du replay (maquette validée par le pilote le 29 décembre 2026, d'après ses demandes du
 * 17 novembre : le score de « celui qui a été le plus utile dans la partie », un dessin par titre, retrier les Gaulois). Une
 * ligne par joueur au tag du clan, la plus utile d'abord : son Gaulois, son nom, son utilité, puis sa part de l'équipe dans
 * chaque colonne ; un cadre de couleur signale le seul premier d'une colonne. Un clic ouvre ses nombres du jeu
 * (`src/lib/rejeu/bilan.ts`), ses titres et sa bannière. L'artillerie n'a sa colonne que si le rejeu a compté les cases
 * détruites ; elle ne compte pas dans l'utilité. Les barres se remplissent une fois (classe `re-vu`) : les nombres, eux, sont
 * écrits d'emblée. Rien n'est montré si le bilan ne se lit pas.
 */
export default function BilanDesGaulois({ partie, adresse, attendus, base, portraits, insignes, fiches, ombre }: Props) {
  // `undefined` : en route ; `null` : illisible.
  const [bilan, setBilan] = useState<BilanALEcran | null | undefined>(undefined);
  // L'ordre des lignes : par utilité, ou par la part d'une colonne (demande du pilote : « retrier les cartes »).
  const [tri, setTri] = useState<Titre | null>(null);
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [vu, setVu] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    let annule = false;
    setBilan(undefined);
    fetch(adresse, { credentials: "omit" })
      .then((r) => (r.ok ? r.json() : null))
      .then((brut: unknown) => {
        if (!annule) setBilan(bilanALEcran(brut, partie));
      })
      .catch(() => {
        // Pas de bilan : le replay et le fil restent.
        if (!annule) setBilan(null);
      });
    return () => {
      annule = true;
    };
  }, [adresse, partie]);
  // Le bilan arrive à l'écran : ses barres se remplissent, une fois. Sans observateur, elles sont pleines d'emblée.
  useEffect(() => {
    const cible = section.current;
    if (!cible || !bilan || vu) return;
    if (typeof IntersectionObserver === "undefined") {
      setVu(true);
      return;
    }
    const observateur = new IntersectionObserver((entrees) => {
      if (entrees.some((e) => e.isIntersecting)) setVu(true);
    });
    observateur.observe(cible);
    return () => observateur.disconnect();
  }, [bilan, vu]);

  if (bilan === null) return null;
  const titre = (
    <h3 id="rejeu-bilan-titre" class="re-bilan-titre">
      Bilan des Gaulois
    </h3>
  );
  if (bilan === undefined) {
    return (
      <section class="re-bilan ps-verre" aria-labelledby="rejeu-bilan-titre" aria-busy="true">
        {titre}
        <div style={{ height: `${3 + Math.min(12, Math.max(1, attendus)) * 3.375}rem` }} />
      </section>
    );
  }
  const scores = scoresDuBilan(bilan.gaulois);
  const rangs = rangsDesScores(scores);
  const artillerie = artillerieComptee(bilan.gaulois);
  const colonnes: readonly Titre[] = artillerie ? TITRES : AXES;
  const lignes: Ligne[] = bilan.gaulois
    .map((g, i) => ({ g, score: scores[i]!, rang: rangs[i]!, origine: i, membre: g.nom && !g.enPartie ? g.nom : null }))
    .sort((a, b) => (tri === null ? (b.score.utilite ?? -1) - (a.score.utilite ?? -1) : (b.score.parts[tri] ?? -1) - (a.score.parts[tri] ?? -1) || (b.score.utilite ?? -1) - (a.score.utilite ?? -1)));
  const classes = lignes.some((x) => x.score.utilite !== null);
  /** Sa place : celle de l'utilité, ou dans la colonne du tri, à égalité la même. */
  const place = (x: Ligne): number | null => {
    if (tri === null) return x.rang;
    const p = x.score.parts[tri];
    return p === null ? null : 1 + scores.filter((s) => (s.parts[tri] ?? -1) > p).length;
  };
  return (
    <section ref={section} class={`re-bilan ps-verre${vu ? " re-vu" : ""}`} aria-labelledby="rejeu-bilan-titre" data-testid="rejeu-bilan" data-colonnes={colonnes.length}>
      {titre}
      {classes && (
        <div class="re-tris re-rang" role="group" aria-label="Classer les Gaulois">
          <button type="button" aria-pressed={tri === null} onClick={() => setTri(null)} data-testid="rejeu-bilan-tri-utilite">
            Utilité
          </button>
          {colonnes.map((a) => (
            <button key={a} type="button" data-axe={a} aria-pressed={tri === a} onClick={() => setTri(a)} data-testid={`rejeu-bilan-tri-${a}`}>
              <IconeDAxe axe={a} />
              {NOM_DE_LA_COLONNE[a]}
            </button>
          ))}
        </div>
      )}
      <ol class="re-lignes">
        {lignes.map((x) => {
          const { g, score, membre, origine } = x;
          const portrait = membre !== null && Object.hasOwn(portraits, membre) ? portraits[membre] : undefined;
          const compte = membre !== null && Object.hasOwn(insignes, membre) ? insignes[membre]!.compte : null;
          const fiche = membre !== null && Object.hasOwn(fiches, membre) ? fiches[membre] : undefined;
          const ouvert = ouverte === origine;
          const rang = place(x);
          return (
            <li key={origine} data-ouvert={ouvert ? "" : undefined} data-banniere={portrait?.banniere ? "membre" : undefined} data-testid="rejeu-bilan-carte">
              <button type="button" class="re-rang tnum" aria-expanded={ouvert} onClick={() => setOuverte(ouvert ? null : origine)}>
                <em>{rang}</em>
                <TeteDuReplay portrait={portrait} ombre={ombre} />
                <span class="re-nom">
                  <b>{g.nom ?? "Un Gaulois"}</b>
                  <small>
                    {compte && (
                      <span class="re-niveau" title={`${accountLabel(compte)} (compte, tout le jeu, aujourd'hui)`}>
                        <NiveauEmblem account={compte} size="xs" />
                        <span aria-hidden="true">{accountShort(compte).level}</span>
                        <span class="sr-only">{accountLabel(compte)} aujourd'hui, tout le jeu</span>
                      </span>
                    )}
                    {g.eliminations > 0 && ` a éliminé ${g.eliminations}`}
                  </small>
                </span>
                <strong class="re-utilite" data-tri={tri === null ? "" : undefined}>
                  {score.utilite ?? "—"}
                  <span class="sr-only">{score.utilite === null ? " pas de score d'utilité" : " d'utilité"}</span>
                </strong>
                {colonnes.map((a) => {
                  const part = score.parts[a];
                  const pour100 = part === null ? null : Math.round(part * 100);
                  return (
                    <span key={a} class="re-part" data-axe={a} data-tri={tri === a ? "" : undefined} data-titre={score.titres.includes(a) ? "" : undefined} title={score.titres.includes(a) ? NOM_DU_TITRE[a] : undefined} data-testid={a === "artillerie" ? "rejeu-bilan-artillerie" : undefined}>
                      <span class="sr-only">{NOM_DE_LA_COLONNE[a]}</span>
                      <b>{pour100 === null ? "—" : `${pour100} %`}</b>
                      <i aria-hidden="true" style={{ "--w": `${pour100 ?? 0}%` }} />
                    </span>
                  );
                })}
              </button>
              {ouvert && (
                <div class="re-detail">
                  <span class="re-scene ps-decor" data-rarete={portrait?.rarete ?? undefined} style={portrait?.banniere ? { "--im": `url("${portrait.banniere}")` } : undefined} aria-hidden="true">
                    <img class={portrait ? "ps-gaulois" : "ps-gaulois ps-sans"} src={(portrait ?? ombre).image} style={{ "--l": (portrait ?? ombre).largeur }} alt="" />
                  </span>
                  <ul class="tnum">
                    {colonnes.map((a) => (
                      <li key={a} data-axe={a}>
                        <IconeDAxe axe={a} />
                        <span>
                          {nombresDeLAxe(g, a)}
                          {score.titres.includes(a) && (
                            <b>
                              <IconeDeTitre axe={a} />
                              {NOM_DU_TITRE[a]}
                            </b>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {score.utilite !== null && (
                    /* Le repère du milieu est la part moyenne d'un Gaulois de la partie, 100. */
                    <div class="re-moyenne" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, Math.round((score.utilite / JAUGE_MAX) * 100))}%` }} />
                      <p>
                        <span>0</span>
                        <span>moyenne, 100</span>
                        <span>le double</span>
                      </p>
                    </div>
                  )}
                  {fiche && (
                    <a class="ps-bouton ps-bouton-sobre" href={`${base}/membres/${encodeURIComponent(fiche)}`}>
                      Voir sa fiche
                    </a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p class="re-bilan-note">
        {classes
          ? `Le pourcentage est la part du joueur dans le total des Gaulois. La place de départ, les dons reçus et une élimination précoce pèsent sur ce score.${artillerie ? " L'artillerie ne compte pas dans l'utilité." : ""}`
          : bilan.gaulois.length < 2
            ? "Seul Gaulois de la partie : pas de score d'utilité."
            : "Rien à partager entre les Gaulois de cette partie : pas de score d'utilité."}
      </p>
    </section>
  );
}
