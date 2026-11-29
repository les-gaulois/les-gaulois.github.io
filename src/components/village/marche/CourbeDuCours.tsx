import type { JSX } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { PAL } from "../../../lib/jeu/palette";
import { cheminDeLAire, cheminLisse, plusProche, type PointDuTrait } from "../../../lib/village/trace-lisse";

/**
 * Une courbe du marché en écran de cours (29 novembre 2026, demande du pilote : « rends les graphiques plus jolis et mieux
 * courbés, comme un joli graphique trading avec des petits bords hacking », « moins pixélisé ») ; elle remplace la courbe en
 * cases du 29 novembre au matin. Un écran marine dans les deux thèmes, quadrillé, ses quatre coins en équerre ; un trait
 * lisse qui passe par chaque prix sans jamais en montrer un qui n'a pas été payé (`trace-lisse.ts`), sa lueur et l'aire
 * dessous ; le prix de la boutique en pointillés ; au survol ou sous le doigt, un viseur dit le jour et le prix du point le
 * plus proche. Le dessin se fait à la taille de l'écran (aucun agrandissement de cases) : traits et pastilles restent nets.
 *
 * Les positions arrivent dans la grille de la courbe (`largeur` sur `hauteur`, comme avant), le centre d'une case à
 * `x + 0,5` : les mots posés par-dessus (`Planche` de LeMarche.tsx) tombent au même endroit. Décorative pour les lecteurs
 * d'écran, qui entendent `titre` ; les chiffres sont écrits à côté. Classes `ec-…` (33-jeu-marche.css).
 */

export interface TraitDeCourbe {
  /** Les points du trait, dans la grille de la courbe, de gauche à droite. */
  points: readonly PointDuTrait[];
  couleur: string;
  /** Un trait plus épais, pour la courbe principale. */
  epais?: boolean;
  /** L'aire sous le trait, d'une lueur de sa couleur qui s'éteint vers le bas. */
  aire?: boolean;
  /** Le dernier prix connu, prolongé en pointillés jusqu'à cette colonne (aujourd'hui) : pas un prix nouveau. */
  jusqua?: number;
}

/** Un point que le viseur peut prendre : sa place, et ce qu'il dit (« 12 nov., 1 150 statères »). */
export interface PointDuViseur {
  x: number;
  y: number;
  mots: string;
}

/** Une étiquette posée au bord droit, à sa rangée, comme l'axe des prix d'un écran de cours. */
export interface EtiquetteDeCourbe {
  y: number;
  texte: string;
  /** « prix » : la couleur du trait ; « boutique » : l'or du prix de la boutique. */
  ton: "prix" | "boutique";
  couleur?: string;
}

export interface ProprietesDeLaCourbe {
  largeur: number;
  hauteur: number;
  titre: string;
  /** Les colonnes couvertes d'une bande claire (les semaines où l'objet était en rayon à la boutique). */
  bandes?: readonly { de: number; a: number }[];
  /** Des lignes de part en part : le prix de la boutique, les 100 % de la part payée. */
  lignes?: readonly { rangee: number; couleur: string; pointille?: boolean }[];
  /** Des barres qui montent du bas : le nombre de ventes d'un jour. */
  barres?: readonly { colonne: number; rangee: number; couleur: string; large?: number }[];
  traits?: readonly TraitDeCourbe[];
  /** Les ventes, en petites pastilles de la couleur du premier trait. */
  pieces?: readonly PointDuTrait[];
  /** La dernière vente, en grande pastille avec son halo. */
  grandePiece?: PointDuTrait | null;
  etiquettes?: readonly EtiquetteDeCourbe[];
  viseur?: readonly PointDuViseur[];
  /** Les rangées du quadrillage (4 par défaut). */
  grille?: number;
  class?: string;
}

/** Une couleur éclaircie : `part` de blanc mêlé, pour qu'un trait garde sa rareté et se lise sur l'écran marine. */
export function eclaircir(couleur: string, part: number): string {
  const n = (i: number) => parseInt(couleur.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(i) + (255 - n(i)) * part).toString(16).padStart(2, "0")).join("")}`;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Une barre aux coins du haut arrondis, posée sur le bas de l'écran. */
function cheminDeBarre(x: number, y: number, l: number, bas: number): string {
  const r = Math.max(0, Math.min(4, l / 2.5, (bas - y) / 2));
  return `M${r2(x)} ${r2(bas)} L${r2(x)} ${r2(y + r)} Q${r2(x)} ${r2(y)} ${r2(x + r)} ${r2(y)} L${r2(x + l - r)} ${r2(y)} Q${r2(x + l)} ${r2(y)} ${r2(x + l)} ${r2(y + r)} L${r2(x + l)} ${r2(bas)} Z`;
}

export function CourbeDuCours(p: ProprietesDeLaCourbe) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const boite = useRef<HTMLDivElement>(null);
  // La taille réelle de l'écran, relue quand elle change ; avant la première mesure, une taille de départ proportionnée.
  const [taille, setTaille] = useState({ l: p.largeur * 5, h: p.hauteur * 5 });
  const [vise, setVise] = useState<number | null>(null);
  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    const mesurer = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setTaille((t) => (Math.abs(t.l - r.width) < 0.5 && Math.abs(t.h - r.height) < 0.5 ? t : { l: r.width, h: r.height }));
    };
    mesurer();
    if (typeof ResizeObserver !== "function") return;
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const { l, h } = taille;
  const sx = l / p.largeur;
  const sy = h / p.hauteur;
  const X = (u: number) => (u + 0.5) * sx;
  const Y = (v: number) => (v + 0.5) * sy;
  const couleurDesPieces = p.traits?.[0]?.couleur ?? PAL.y;
  const rangees = p.grille ?? 4;

  const traits = useMemo(
    () =>
      (p.traits ?? []).map((t) => {
        const pts = t.points.map(([x, y]) => [X(x), Y(y)] as const);
        return { t, pts, ligne: cheminLisse(pts), aire: t.aire ? cheminDeLAire(pts, h) : "" };
      }),
    [p.traits, l, h],
  );

  const viser = (e: JSX.TargetedPointerEvent<HTMLDivElement>) => {
    if (!p.viseur?.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const u = ((e.clientX - r.left) / Math.max(1, r.width)) * p.largeur - 0.5;
    const i = plusProche(
      p.viseur.map((v) => v.x),
      u,
    );
    setVise(i >= 0 ? i : null);
  };
  const point = vise !== null ? p.viseur?.[vise] : undefined;
  // Les étiquettes du bord droit ne se couvrent pas : à moins de 20 pixels l'une de l'autre, la plus basse descend.
  const etiquettes = [...(p.etiquettes ?? [])].map((e) => ({ e, haut: Y(e.y) })).sort((a, b) => a.haut - b.haut);
  for (let i = 1; i < etiquettes.length; i++) etiquettes[i]!.haut = Math.max(etiquettes[i]!.haut, etiquettes[i - 1]!.haut + 20);

  return (
    <div
      ref={boite}
      class={`ec ${p.viseur?.length ? "ec-visable" : ""} ${p.class ?? ""}`}
      style={`--ec-base:${p.largeur}/${p.hauteur}`}
      onPointerMove={viser}
      onPointerDown={viser}
      onPointerLeave={() => setVise(null)}
    >
      <svg width={r2(l)} height={r2(h)} viewBox={`0 0 ${r2(l)} ${r2(h)}`} role={p.titre ? "img" : undefined} aria-label={p.titre || undefined} aria-hidden={p.titre ? undefined : "true"}>
        <defs>
          <filter id={`${id}l`} x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="3" result="flou" />
            <feMerge>
              <feMergeNode in="flou" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {traits.map(({ t }, i) => (
            <linearGradient key={i} id={`${id}g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color={t.couleur} stop-opacity="0.42" />
              <stop offset="0.7" stop-color={t.couleur} stop-opacity="0.08" />
              <stop offset="1" stop-color={t.couleur} stop-opacity="0" />
            </linearGradient>
          ))}
          {(p.barres ?? []).map((b, i) => (
            <linearGradient key={i} id={`${id}b${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color={b.couleur} stop-opacity="1" />
              <stop offset="1" stop-color={b.couleur} stop-opacity="0.25" />
            </linearGradient>
          ))}
        </defs>
        <rect class="ec-fond" x="0" y="0" width={r2(l)} height={r2(h)} />
        {(p.bandes ?? []).map((b, i) => (
          <rect key={i} class="ec-bande" x={r2(b.de * sx)} y="0" width={r2((b.a - b.de + 1) * sx)} height={r2(h)} />
        ))}
        <g class="ec-grille">
          {Array.from({ length: Math.max(0, rangees - 1) }, (_, i) => (
            <line key={`r${i}`} x1="0" x2={r2(l)} y1={r2(((i + 1) * h) / rangees)} y2={r2(((i + 1) * h) / rangees)} />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <line key={`c${i}`} y1="0" y2={r2(h)} x1={r2(((i + 1) * l) / 6)} x2={r2(((i + 1) * l) / 6)} />
          ))}
        </g>
        {(p.lignes ?? []).map((ligne, i) => (
          <line key={i} class="ec-ligne" x1="0" x2={r2(l)} y1={r2(Y(ligne.rangee))} y2={r2(Y(ligne.rangee))} stroke={ligne.couleur} stroke-dasharray={ligne.pointille ? "6 5" : undefined} />
        ))}
        {(p.barres ?? []).map((b, i) => {
          const large = (b.large ?? 2) * sx;
          return <path key={i} class="ec-barre" d={cheminDeBarre(b.colonne * sx, Math.min(h - 2, b.rangee * sy), large, h)} fill={`url(#${id}b${i})`} />;
        })}
        {traits.map(({ aire }, i) => aire && <path key={`a${i}`} d={aire} fill={`url(#${id}g${i})`} />)}
        {traits.map(({ t, pts, ligne }, i) => {
          const dernier = pts[pts.length - 1];
          return (
            <g key={`t${i}`}>
              {dernier && t.jusqua !== undefined && X(t.jusqua) > dernier[0] + 1 && <line class="ec-suite" x1={r2(dernier[0])} x2={r2(X(t.jusqua))} y1={r2(dernier[1])} y2={r2(dernier[1])} stroke={t.couleur} />}
              {pts.length > 1 && <path class={`ec-courbe ${t.epais ? "ec-courbe-epaisse" : ""}`} d={ligne} stroke={t.couleur} filter={`url(#${id}l)`} />}
            </g>
          );
        })}
        {(p.pieces ?? []).map(([x, y], i) => (
          <circle key={i} class="ec-piece" cx={r2(X(x))} cy={r2(Y(y))} r="2.6" fill={couleurDesPieces} />
        ))}
        {p.grandePiece && (
          <g class="ec-grande-piece">
            <line class="ec-repere" x1={r2(X(p.grandePiece[0]))} x2={r2(l)} y1={r2(Y(p.grandePiece[1]))} y2={r2(Y(p.grandePiece[1]))} stroke={couleurDesPieces} />
            <circle cx={r2(X(p.grandePiece[0]))} cy={r2(Y(p.grandePiece[1]))} r="10" fill={couleurDesPieces} opacity="0.16" />
            <circle cx={r2(X(p.grandePiece[0]))} cy={r2(Y(p.grandePiece[1]))} r="5.5" fill="none" stroke={couleurDesPieces} stroke-width="1.5" />
            <circle class="ec-coeur" cx={r2(X(p.grandePiece[0]))} cy={r2(Y(p.grandePiece[1]))} r="3" />
          </g>
        )}
        {point && (
          <g class="ec-viseur">
            <line x1={r2(X(point.x))} x2={r2(X(point.x))} y1="0" y2={r2(h)} />
            <line x1="0" x2={r2(l)} y1={r2(Y(point.y))} y2={r2(Y(point.y))} />
            <circle cx={r2(X(point.x))} cy={r2(Y(point.y))} r="4.5" />
          </g>
        )}
      </svg>
      {etiquettes.map(({ e, haut }, i) => (
        <span key={i} class="ec-etiquette" data-ton={e.ton} style={`top:${r2((Math.min(haut, h - 10) / Math.max(1, h)) * 100)}%;${e.couleur ? `--ec-ton:${e.couleur}` : ""}`} aria-hidden="true">
          {e.texte}
        </span>
      ))}
      {point && (
        <span class={`ec-bulle ${X(point.x) > l * 0.62 ? "ec-bulle-gauche" : ""}`} style={`left:${r2((X(point.x) / Math.max(1, l)) * 100)}%;top:${r2((Y(point.y) / Math.max(1, h)) * 100)}%`} aria-hidden="true">
          {point.mots}
        </span>
      )}
      <span class="ec-coin ec-coin-hg" aria-hidden="true" />
      <span class="ec-coin ec-coin-hd" aria-hidden="true" />
      <span class="ec-coin ec-coin-bg" aria-hidden="true" />
      <span class="ec-coin ec-coin-bd" aria-hidden="true" />
    </div>
  );
}
