import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { CourseDesRivaux } from "../../lib/course-rivaux";
import { fmtDate, fmtDay as jourCourt, fmtInt, NO_DATA } from "../../lib/format";
import { motionAllowed } from "../../lib/fx/motion";
import CourbesDesRivaux from "./CourbesDesRivaux";

interface Image {
  image: string;
  largeur: number;
  hauteur: number;
}
interface Props {
  course: CourseDesRivaux;
  /** Trois Gaulois du clan ; à défaut, des silhouettes comme les autres. */
  porteurs: Image[];
  ombre: Image;
}

const jourComplet = (jour: string): string => fmtDate(`${jour}T12:00:00Z`);

/** Combien de jours passent par seconde quand la course se rejoue. */
const JOURS_PAR_SECONDE = 4.5;
/** Combien de jours un dépassement reste écrit. */
const DIT = 7;

/**
 * La course au score de nos voisins : un couloir par clan, un cran par relevé. Le déplacement glisse d'un jour à l'autre ; le
 * score et le rang écrits sont toujours ceux d'un vrai relevé.
 */
export default function LaCourse({ course, porteurs, ombre }: Props) {
  const { dates, coureurs, passages } = course;
  const fin = dates.length - 1;
  const [vue, setVue] = useState<"course" | "courbes">("course");
  const [jour, setJour] = useState(fin);
  const [joue, setJoue] = useState(false);
  const piste = useRef<HTMLDivElement>(null);
  const bornes = useMemo(() => {
    const v = coureurs.flatMap((c) => c.scores.filter((s) => s !== null));
    const bas = Math.min(...v);
    const haut = Math.max(...v);
    return { bas, ecart: Math.max(1, haut - bas) };
  }, [coureurs]);

  // La course part une fois, quand la piste arrive à l'écran. En pause, elle reste à l'arrivée.
  useEffect(() => {
    const el = piste.current;
    if (!el || !motionAllowed()) return;
    const o = new IntersectionObserver(
      (e) => {
        if (!e.at(-1)!.isIntersecting) return;
        o.disconnect();
        setJour(0);
        setJoue(true);
      },
      { threshold: 0.35 },
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!joue) return;
    let avant = performance.now();
    let j = jour;
    let id = 0;
    const pas = (t: number): void => {
      if (!motionAllowed()) {
        setJour(fin);
        setJoue(false);
        return;
      }
      j = Math.min(fin, j + (Math.max(0, Math.min(100, t - avant)) / 1000) * JOURS_PAR_SECONDE);
      avant = t;
      setJour(j);
      if (j >= fin) setJoue(false);
      else id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
    // `jour` n'est lu qu'au départ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joue]);

  const rejouer = (): void => {
    if (!motionAllowed()) return setJour(fin);
    setJoue(false);
    setJour(0);
    requestAnimationFrame(() => setJoue(true));
  };

  const i = Math.min(fin, Math.floor(jour + 0.001));
  const part = jour - i;
  const place = (scores: (number | null)[]): number => {
    const a = scores[i] ?? null;
    if (a === null) return 0;
    const b = scores[Math.min(fin, i + 1)] ?? a;
    return (a + (b - a) * Math.max(0, part) - bornes.bas) / bornes.ecart;
  };
  const passage = passages.findLast((p) => jour >= p.jour && jour < p.jour + DIT);
  const gaulois = (c: { nous: boolean }) => (c.nous && porteurs.length > 0 ? porteurs.slice(0, 3) : [ombre, ombre, ombre]);

  return (
    <div>
      <div class="ps-choix" role="group" aria-label="Vue de la course">
        <button type="button" aria-pressed={vue === "course"} onClick={() => setVue("course")}>La course</button>
        <button type="button" aria-pressed={vue === "courbes"} onClick={() => setVue("courbes")}>Les courbes</button>
      </div>
      <div hidden={vue !== "course"}>
        <div class="rv-piste" ref={piste} data-joue={joue ? "" : undefined}>
          {coureurs.map((c) => (
            <div class="rv-couloir" key={c.tag} style={{ "--c": c.couleur }} data-testid="couloir">
              <em class="rv-rang">{c.rangs[i] ?? NO_DATA}</em>
              <div class="rv-coureur" style={{ "--p": place(c.scores).toFixed(4) }}>
                <span class="rv-gaulois" data-nous={c.nous && porteurs.length > 0 ? "" : undefined} aria-hidden="true">
                  {gaulois(c).map((g, k) => (
                    <span key={k} class="rv-g" style={{ "--l": g.largeur, "--h": g.hauteur, "--im": `url("${g.image}")` }} />
                  ))}
                </span>
                <span class="rv-nom">
                  <b>{c.tag}</b>
                  <span>{c.scores[i] === null || c.scores[i] === undefined ? NO_DATA : fmtInt(Math.round(c.scores[i]))}</span>
                </span>
              </div>
            </div>
          ))}
          <p class="rv-passage" aria-live="off">
            {passage && `${jourCourt(dates[passage.jour]!)} : ${passage.nousDevant ? `nous passons devant [${passage.tag}]` : `[${passage.tag}] nous dépasse`}`}
          </p>
        </div>
        <div class="rv-remonte ps-verre">
          <button type="button" class="ps-bouton" onClick={rejouer}>Rejouer la course</button>
          <input
            type="range"
            min={0}
            max={fin}
            step={1}
            value={i}
            aria-label="Jour de la course"
            aria-valuetext={jourComplet(dates[i]!)}
            onInput={(e) => {
              setJoue(false);
              setJour(Number(e.currentTarget.value));
            }}
          />
          <output>{jourComplet(dates[i]!)}</output>
        </div>
      </div>
      {vue === "courbes" && <CourbesDesRivaux course={course} />}
    </div>
  );
}
