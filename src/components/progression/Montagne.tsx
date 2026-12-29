import { useEffect, useRef, useState } from "preact/hooks";
import { motionAllowed } from "../../lib/fx/motion";

export interface Marcheur {
  image: string;
  largeur: number;
  hauteur: number;
  /** La colonne de l'axe du corps : les deux jambes se séparent là. */
  axe?: number;
}
export interface Sommet {
  date: string;
  /** Plus haut dans la montagne quand il est plus grand. `null` : pas de relevé. */
  altitude: number | null;
}

/** Les jambes, en rangées depuis le bas. */
const JAMBES = 14;
const entre = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * La montagne du clan : le sol suit la mesure choisie, jour après jour, et un Gaulois du clan y marche jusqu'au jour montré.
 * Le chiffre écrit est toujours celui du relevé, jamais une valeur entre deux jours.
 */
export default function Montagne({ sommets, dit, etiquette, marcheur }: { sommets: Sommet[]; dit: (i: number) => { valeur: string; jour: string }; etiquette: string; marcheur: Marcheur }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const fin = sommets.length - 1;
  const [vise, setVise] = useState(fin);
  const but = useRef(fin);
  const [place, setPlace] = useState({ gauche: 96, haut: 20 });
  useEffect(() => {
    setVise(fin);
    but.current = fin;
  }, [sommets, fin]);

  useEffect(() => {
    const c = toile.current;
    const x = c?.getContext("2d");
    if (!c || !x || sommets.length < 2) return;
    const lus = sommets.flatMap((s) => (s.altitude === null ? [] : [s.altitude]));
    const bas = Math.min(...lus);
    const haut = Math.max(...lus);
    const alti = (i: number): number => {
      const v = sommets[i]?.altitude;
      if (v !== null && v !== undefined) return v;
      return sommets.slice(0, i).findLast((s) => s.altitude !== null)?.altitude ?? bas;
    };
    let L = 0;
    let H = 0;
    let Q = 3;
    let sol: HTMLCanvasElement | null = null;
    const y = (part: number): number => {
      const q = part * fin;
      const i = entre(Math.floor(q), 0, fin - 1);
      const v = alti(i) + (alti(i + 1) - alti(i)) * (q - i);
      return H * 0.84 - (haut > bas ? (v - bas) / (haut - bas) : 0.5) * H * 0.46;
    };
    const tailler = (): void => {
      Q = c.clientWidth < 700 ? 2 : Math.max(3, Math.round(c.clientHeight / 140));
      L = c.width = Math.max(2, Math.ceil(c.clientWidth / Q));
      H = c.height = Math.max(2, Math.ceil(c.clientHeight / Q));
      sol = document.createElement("canvas");
      sol.width = L;
      sol.height = H;
      const g = sol.getContext("2d")!;
      const case_ = (couleur: string, a: number, b: number, l: number, h: number): void => {
        g.fillStyle = couleur;
        g.fillRect(a, b, l, h);
      };
      for (let a = 0; a < L; a++) {
        const b = Math.round(y(a / L));
        const r = (((Math.sin(a * 127.1) * 43758.5) % 1) + 1) % 1;
        case_("#4d6da3", a, b, 1, H);
        case_("#e9f2ff", a, b, 1, b < H * 0.55 ? 6 + Math.floor(r * 6) : 2 + Math.floor(r * 2));
        case_(a % 5 < 2 ? "#5d80b8" : "#4668a0", a, b + 12 + Math.floor(r * 5), 1, H);
        case_("#37558a", a, b + 30 + Math.floor(r * 9), 1, H);
        if (a % 11 === 0) case_("#86a6d8", a, b + 20 + Math.floor(r * 22), 4, 1);
      }
    };
    const image = new Image();
    let pos = motionAllowed() ? 0 : 1;
    let pas = 0;
    let sens = 1;
    let id = 0;
    let avant = performance.now();
    let dernier = "";
    const dessiner = (d: number): void => {
      if (!sol) return;
      const ecart = but.current / fin - pos;
      const p = motionAllowed() ? Math.min(Math.abs(ecart), d * (0.2 + Math.abs(ecart) * 1.7)) : Math.abs(ecart);
      const bouge = Math.abs(ecart) > 0.002 && motionAllowed();
      if (bouge) sens = Math.sign(ecart);
      pos += Math.sign(ecart) * p;
      pas += (p * L) / 9;
      const cle = `${L}|${H}|${pos.toFixed(4)}|${bouge}|${image.complete}`;
      if (cle === dernier) return;
      dernier = cle;
      x.clearRect(0, 0, L, H);
      x.drawImage(sol, 0, 0);
      x.imageSmoothingEnabled = false;
      const l = marcheur.largeur;
      const h = marcheur.hauteur;
      const axe = marcheur.axe ?? Math.round(l / 2);
      const a = Math.round(entre(pos * L, 24, L - 30));
      const b = Math.round(y(a / L)) + 2;
      if (image.complete && image.naturalWidth > 0) {
        const leve = bouge ? (Math.sin(pas * Math.PI) > 0 ? 1 : 0) : -1;
        x.save();
        x.translate(a, b);
        x.scale(sens, 1);
        const corps = h - JAMBES;
        x.drawImage(image, 0, 0, l, corps, -axe, -h, l, corps);
        x.drawImage(image, 0, corps, axe, JAMBES, -axe, -JAMBES - (leve === 1 ? 2 : 0), axe, JAMBES);
        x.drawImage(image, axe, corps, l - axe, JAMBES, 0, -JAMBES - (leve === 0 ? 2 : 0), l - axe, JAMBES);
        x.restore();
      }
      const w = c.clientWidth;
      setPlace({ gauche: Math.round(entre(a * Q, 96, Math.max(96, w - 100))), haut: Math.round(Math.max(64, (b - h - 4) * Q)) });
    };
    const boucle = (t: number): void => {
      const d = entre((t - avant) / 1000, 0, 0.1);
      avant = t;
      if (!document.hidden) dessiner(d);
      id = requestAnimationFrame(boucle);
    };
    tailler();
    image.src = marcheur.image;
    const mesure = new ResizeObserver(() => {
      tailler();
      dernier = "";
    });
    mesure.observe(c);
    id = requestAnimationFrame(boucle);
    return () => {
      cancelAnimationFrame(id);
      mesure.disconnect();
    };
  }, [sommets, fin, marcheur]);

  const viser = (i: number): void => {
    but.current = i;
    setVise(i);
  };
  const { valeur, jour } = dit(Math.min(vise, fin));
  return (
    <div class="pr-montagne">
      <canvas
        ref={toile}
        aria-hidden="true"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          viser(entre(Math.round(((e.clientX - r.left) / r.width) * fin), 0, fin));
        }}
        onPointerLeave={() => viser(fin)}
      />
      <p class="ps-bulle pr-bulle" style={{ left: `${place.gauche}px`, top: `${place.haut}px` }}>
        <b>{valeur}</b>
        <span>{jour}</span>
      </p>
      <label class="pr-jours">
        <span class="sr-only">{etiquette}</span>
        <input type="range" min={0} max={fin} value={Math.min(vise, fin)} aria-valuetext={`${jour} : ${valeur}`} onInput={(e) => viser(Number(e.currentTarget.value))} />
      </label>
    </div>
  );
}
