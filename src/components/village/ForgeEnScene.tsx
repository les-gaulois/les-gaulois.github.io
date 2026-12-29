import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef } from "preact/hooks";
import type { Rarete } from "../../lib/gaulois";
import type { Tenue } from "../../lib/gaulois";
import { TENUE_DE_DEPART } from "../../lib/gaulois";
import { Theatre, poussieres } from "./Theatre";
import { anneauDuCreuset, enclume, fondDeLaForge, vieDeLaForge } from "./decor-de-la-forge";

/** Validé le 29 décembre 2026 : la forge en grand. Le membre est le forgeron ; chaque objet posé flotte sur l'enclume et reçoit son coup de marteau. */
export interface PieceALEnclume {
  emplacement: string;
  objet: string;
  rarete: Rarete;
}
export function ForgeEnScene({ tenue, objets, places, suivante, seul = false, children }: { tenue: Tenue | null; objets: readonly PieceALEnclume[]; places: number; suivante?: Rarete | null; seul?: boolean; children?: ComponentChildren }) {
  const cle = JSON.stringify(tenue);
  const habit = useMemo(() => tenue ?? (TENUE_DE_DEPART as Tenue), [cle]);
  const forgeron = useRef<{ cle: string; f: unknown } | null>(null);
  const coup = useRef(-99);
  const avant = useRef(objets.length);
  const frappe = useRef(false);
  useEffect(() => {
    if (objets.length > avant.current) frappe.current = true;
    avant.current = objets.length;
  }, [objets.length]);
  const plein = objets.length >= places;
  return (
    <Theatre
      id="forge"
      titre="Forge"
      haut={178}
      etroit={214}
      peindre={(o, x, W, H, t, large) => {
        if (forgeron.current?.cle !== cle) forgeron.current = { cle, f: o.forgeronDe(habit) };
        const sol = H - 34;
        const mx = Math.round(W / 2);
        const ax = mx + (large ? 0 : 14);
        const pas = Math.min(52, Math.floor(W / 3) - 2);
        const ay = sol - 29;
        if (frappe.current) {
          frappe.current = false;
          coup.current = t + 0.28;
        }
        // Sans rien poser, il bat le fer de temps en temps ; le creuset plein, il ne s'arrête plus.
        const rythme = plein ? 1.05 : 4.2;
        let d = t - coup.current;
        if (d > rythme) {
          coup.current = t + 0.28;
          d = -0.28;
        }
        const chaud = plein ? 1 : 0.35 + 0.2 * objets.length + Math.max(0, 0.4 - Math.max(0, d)) * 0.8;
        const plan = { W, H, sol, foyer: Math.round(large ? W * 0.84 : W + 60), fenetre: Math.round(W * 0.1), enclume: ax, large };
        x.drawImage(fondDeLaForge(o, plan), 0, 0);
        vieDeLaForge(o, x, plan, t, chaud, plein && suivante ? o.COUL[suivante]! : "#ff9a2c");
        o.ombre(x, ax, sol, 36, 0.6);
        enclume(x, ax, sol, ay);
        o.lueur(x, ax, ay, 40 + 40 * chaud, plein && suivante ? o.COUL[suivante]! : "#ff8a2c", 0.7 * chaud);
        x.fillStyle = d > 0 && d < 0.25 ? "#ffffff" : "#ffb42e";
        x.fillRect(ax - 10, ay - 3, 20, 4);
        o.frapper(x, forgeron.current.f, large ? ax - 70 : ax - 62, sol, d, t);
        // Les objets posés, au-dessus de l'enclume ; les places libres attendent
        if (plein && suivante) o.rayons(x, mx, sol - 90, 120, t * 0.9, o.COUL[suivante]!, 0.4, 16);
        for (let i = 0; i < places; i++) {
          const X = mx + (i - (places - 1) / 2) * pas;
          const y = sol - 86 - (i === Math.floor(places / 2) && places > 1 ? 10 : 0) + Math.sin(t * 1.8 + i * 2) * 2;
          const p = objets[i];
          anneauDuCreuset(o, x, X, y, t, i, p ? o.COUL[p.rarete]! : "#ff9a3c", Boolean(p));
          if (!p) continue;
          const s = o.vetement(p.emplacement, p.objet);
          const k = seul ? Math.max(1, Math.min(3, Math.floor(62 / Math.max(s.width, s.height)))) : Math.max(1, Math.min(2, Math.floor(44 / Math.max(s.width, s.height))));
          const secoue = d > 0 && d < 0.3 ? Math.sin(d * 70) * 2 : 0;
          o.spr(x, s, X + secoue, y, { ay: 0.5, k });
          if (plein && !seul)
            for (let q = 0; q < 6; q++) {
              const u = (t * 1.1 + q / 6 + i * 0.2) % 1;
              x.fillStyle = o.COUL[p.rarete]!;
              x.fillRect(Math.round(X + (ax - X) * u), Math.round(y + 14 + (ay - y - 16) * u), 2, 2);
            }
        }
        if (d >= 0) {
          o.lueur(x, ax, ay - 4, 110, "#ffcf6a", 1 - d * 4);
          o.gerbe(x, d, ax, ay - 4, { n: plein ? 90 : 50, v: 150, an: -Math.PI / 2, ou: 2.9, p: 190, c: ["#fff", "#ffe27a", "#ff8a2c"], g: Math.floor(coup.current * 7), d: 0.8 });
          o.anneau(x, d, ax, ay - 2, 46, "#ffe27a", 0.35);
        }
        poussieres(o, x, W, H, t, 40, "#ff9a3c", "#ffd23f", "#e0461c");
      }}
    >
      {children}
    </Theatre>
  );
}
