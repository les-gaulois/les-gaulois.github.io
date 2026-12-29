import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef } from "preact/hooks";
import type { Rarete } from "../../lib/gaulois";
import type { Tenue } from "../../lib/gaulois";
import { TENUE_DE_DEPART } from "../../lib/gaulois";
import { Theatre, feu, poussieres } from "./Theatre";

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
        // Le mur de briques, éclairé par l'enclume et par le foyer
        const fx = Math.round(large ? W * 0.84 : W + 30);
        x.fillStyle = "#170b10";
        x.fillRect(0, 0, W, H);
        for (let j = 0; j < H / 10; j++)
          for (let i = -1; i < W / 20 + 1; i++) {
            const X = i * 20 + (j % 2) * 10;
            const l = Math.max(0, 0.85 - Math.hypot(X - ax, j * 10 - ay) / 170) * chaud + Math.max(0, 0.9 - Math.hypot(X - fx, j * 10 - sol + 20) / 130) * (0.75 + 0.08 * Math.sin(t * 9));
            x.fillStyle = `rgb(${Math.round(34 + 118 * Math.min(1, l))},${Math.round(20 + 50 * Math.min(1, l))},${Math.round(30 + 12 * Math.min(1, l))})`;
            x.fillRect(X, j * 10, 19, 9);
          }
        // La voûte, les outils pendus
        x.fillStyle = "#12080d";
        for (let i = 0; i < W; i++) x.fillRect(i, 0, 1, Math.round(10 + 14 * Math.pow(Math.abs(i / W - 0.5) * 2, 3)));
        x.fillStyle = "#3b2a22";
        x.fillRect(0, 24, W, 3);
        for (let i = 0; i < W / 26; i++) {
          const X = 14 + i * 26;
          if (Math.abs(X - ax) < 84) continue;
          const b = Math.sin(t * 1.4 + i) * 1.5;
          x.fillStyle = "#6b4a2a";
          x.fillRect(X, 27, 2, 14);
          x.fillStyle = "#8f9cc0";
          if (i % 3 === 0) x.fillRect(Math.round(X - 5 + b), 40, 12, 6);
          else if (i % 3 === 1) x.fillRect(Math.round(X - 1 + b), 40, 4, 14);
          else {
            x.fillRect(Math.round(X - 4 + b), 40, 3, 10);
            x.fillRect(Math.round(X + 3 + b), 40, 3, 10);
          }
        }
        x.fillStyle = "#0d070c";
        x.fillRect(0, sol - 2, W, H);
        x.fillStyle = `rgb(${Math.round(90 + 90 * Math.min(1, chaud))},50,26)`;
        x.fillRect(0, sol - 2, W, 1);
        // Le foyer et son soufflet, à droite ; le bac d'eau à gauche
        if (large) {
          x.fillStyle = "#241319";
          x.fillRect(fx - 40, 34, 80, sol - 36);
          x.fillStyle = "#3a2027";
          x.fillRect(fx - 46, sol - 74, 92, 8);
          x.fillStyle = "#0a0508";
          x.fillRect(fx - 29, sol - 62, 58, 60);
          feu(o, x, fx, sol - 3, t, 2.3);
          const eau = Math.round(W * 0.13);
          x.fillStyle = "#5a3418";
          x.fillRect(eau - 24, sol - 24, 48, 24);
          x.fillStyle = "#8a5527";
          for (let i = 0; i < 6; i++) x.fillRect(eau - 24 + i * 8, sol - 24, 6, 24);
          x.fillStyle = "#c98f12";
          x.fillRect(eau - 25, sol - 19, 50, 2);
          x.fillStyle = "#2f8fd0";
          x.fillRect(eau - 22, sol - 26, 44, 4);
          x.fillStyle = "#bfe9ff";
          x.fillRect(Math.round(eau - 18 + ((t * 9) % 30)), sol - 26, 8, 1);
          for (let i = 0; i < 10; i++) {
            const u = (t * 0.25 + i / 10) % 1;
            x.globalAlpha = (1 - u) * 0.3;
            x.fillStyle = "#dfeaff";
            x.fillRect(Math.round(eau - 14 + o.rn(i) * 28 + Math.sin(t + i) * 4), Math.round(sol - 28 - u * 46), 4, 4);
          }
          x.globalAlpha = 1;
        }
        // L'enclume, sur son billot
        o.ombre(x, ax, sol, 34, 0.6);
        x.fillStyle = "#4a2a14";
        x.fillRect(ax - 18, sol - 10, 36, 10);
        x.fillStyle = "#2b3247";
        x.fillRect(ax - 11, sol - 19, 22, 10);
        x.fillStyle = "#4a5470";
        x.fillRect(ax - 27, ay, 52, 11);
        x.fillRect(ax - 37, ay + 2, 10, 6);
        x.fillStyle = "#a9b6d8";
        x.fillRect(ax - 27, ay, 52, 2);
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
          if (!p) {
            x.fillStyle = "#0a0508c0";
            x.beginPath();
            x.arc(X, y, 20, 0, 7);
            x.fill();
            o.lueur(x, X, y, 30, "#ff9a3c", 0.35 + 0.2 * Math.sin(t * 2.4 + i));
            x.globalAlpha = 0.8 + 0.2 * Math.sin(t * 2.4 + i);
            x.fillStyle = "#ffd884";
            for (let k = 0; k < 16; k++) {
              const an = (k / 16) * Math.PI * 2 + t * 0.4;
              x.fillRect(Math.round(X + Math.cos(an) * 18) - 1, Math.round(y + Math.sin(an) * 18) - 1, 3, 3);
            }
            x.fillRect(X - 5, Math.round(y) - 1, 11, 3);
            x.fillRect(X - 1, Math.round(y) - 5, 3, 11);
            x.globalAlpha = 1;
            continue;
          }
          const s = o.vetement(p.emplacement, p.objet);
          const k = seul ? Math.max(1, Math.min(3, Math.floor(62 / Math.max(s.width, s.height)))) : Math.max(1, Math.min(2, Math.floor(44 / Math.max(s.width, s.height))));
          o.lueur(x, X, y, 38, o.COUL[p.rarete]!, 0.95);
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
