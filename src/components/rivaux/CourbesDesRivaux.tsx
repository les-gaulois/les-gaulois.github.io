import { useState } from "preact/hooks";
import type { CourseDesRivaux } from "../../lib/course-rivaux";
import { fmtDay as jourCourt, fmtInt, NO_DATA } from "../../lib/format";

const L = 1200;
const H = 460;
const GAUCHE = 58;
const DROITE = 74;
const HAUT = 14;
const BAS = 32;
const PAS = 250;

/** Le score de chaque clan, jour après jour, sur une seule échelle. Le tableau en bas de page donne toutes les valeurs. */
export default function CourbesDesRivaux({ course: { dates, coureurs } }: { course: CourseDesRivaux }) {
  const [vise, setVise] = useState<number | null>(null);
  const valeurs = coureurs.flatMap((c) => c.scores.filter((s) => s !== null));
  const bas = Math.floor(Math.min(...valeurs) / PAS) * PAS;
  const haut = Math.ceil(Math.max(...valeurs) / PAS) * PAS;
  const x = (i: number): number => GAUCHE + (i * (L - GAUCHE - DROITE)) / (dates.length - 1);
  const y = (v: number): number => HAUT + ((haut - v) * (H - HAUT - BAS)) / Math.max(1, haut - bas);
  const trait = (scores: (number | null)[]): string => scores.map((s, i) => (s === null ? "" : `${i > 0 && scores[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(s).toFixed(1)}`)).join("");
  const reperes = Array.from({ length: Math.round((haut - bas) / PAS) + 1 }, (_, k) => bas + k * PAS);
  const jours = Array.from({ length: 6 }, (_, k) => Math.round((k * (dates.length - 1)) / 5));
  // Le nom de chaque clan au bout de sa ligne ; deux noms trop proches s'écartent.
  const bouts = coureurs
    .flatMap((c) => {
      const s = c.scores.at(-1);
      return s === null || s === undefined ? [] : [{ c, y: y(s), nom: y(s) }];
    })
    .sort((a, b) => a.y - b.y);
  bouts.forEach((b, i) => {
    if (i > 0) b.nom = Math.max(b.nom, bouts[i - 1]!.nom + 20);
  });
  const lus = vise === null ? [] : coureurs.map((c) => ({ c, s: c.scores[vise] ?? null })).sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
  return (
    <div class="ps-verre ps-graphe" data-graphique>
      <div
        class="ps-graphe-defile"
        tabIndex={0}
        role="group"
        aria-label="Les courbes, à faire défiler sur un petit écran"
        onPointerLeave={() => setVise(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.querySelector("svg")!.getBoundingClientRect();
          setVise(Math.max(0, Math.min(dates.length - 1, Math.round((((e.clientX - r.left) / r.width) * L - GAUCHE) / ((L - GAUCHE - DROITE) / (dates.length - 1))))));
        }}
      >
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Le score de ${coureurs.map((c) => `[${c.tag}]`).join(", ")}, du ${jourCourt(dates[0]!)} au ${jourCourt(dates.at(-1)!)}`}>
          {reperes.map((r) => (
            <g key={r}>
              <path d={`M${GAUCHE} ${y(r)}H${L - DROITE}`} stroke="#33437f" />
              <text x={GAUCHE - 10} y={y(r) + 5} text-anchor="end">{fmtInt(r)}</text>
            </g>
          ))}
          {jours.map((j) => <text key={j} x={x(j)} y={H - 8} text-anchor="middle">{jourCourt(dates[j]!)}</text>)}
          {coureurs.map((c) => <path key={c.tag} d={trait(c.scores)} fill="none" stroke={c.couleur} stroke-width={c.nous ? 4 : 2.5} stroke-linejoin="round" />)}
          {bouts.map(({ c, y: cy, nom }) => (
            <g key={c.tag}>
              <circle cx={L - DROITE} cy={cy} r={5} fill={c.couleur} stroke="#0a1230" stroke-width={2} />
              <text class="ps-graphe-nom" x={L - DROITE + 13} y={nom + 5}>{c.tag}</text>
            </g>
          ))}
          {vise !== null && <path d={`M${x(vise)} ${HAUT}V${H - BAS}`} stroke="#ffffff" stroke-width={1.5} />}
        </svg>
        {vise !== null && (
          <p class="ps-bulle" style={{ left: `${(x(vise) / L) * 100}%` }} aria-hidden="true">
            <b>{jourCourt(dates[vise]!)}</b>
            {lus.map(({ c, s }) => <span key={c.tag}>{c.tag} {s === null ? NO_DATA : fmtInt(Math.round(s))}</span>)}
          </p>
        )}
      </div>
    </div>
  );
}
