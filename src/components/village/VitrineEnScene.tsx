import { useMemo, useRef } from "preact/hooks";
import type { ComponentChildren } from "preact";
import type { GauloisVitrine } from "../../lib/village/vitrine";
import { toileDe } from "../jeu/HallVivant";
import { Theatre, degrade, poussieres } from "./Theatre";
import { FOND, fondDe, useLibDesBannieres } from "./Vitrine";

/** Validé le 29 décembre 2026 : la galerie. Les trois premiers sur leur socle, chacun devant sa vraie bannière ; les autres défilent devant eux. */
const HAUTS = [44, 32, 24];
const PLACES = [0, -1, 1];
const METAUX = ["#ffd23f", "#dfe8fa", "#e79a5a"];

export function VitrineEnScene({ gaulois, voir, children }: { gaulois: readonly GauloisVitrine[]; voir: (g: GauloisVitrine) => void; children?: ComponentChildren }) {
  const podium = gaulois.slice(0, 3);
  const cle = gaulois.map((g) => g.nom + g.banniere).join();
  const toiles = useMemo(() => gaulois.map((g) => toileDe(g.tenue)), [cle]);
  const lib = useLibDesBannieres(podium.some((g) => Boolean(g.banniere)));
  const fonds = useRef(new Map<string, HTMLCanvasElement | null>());
  const banniereDe = (id: string | null | undefined): HTMLCanvasElement | null => {
    if (!lib || !id) return null;
    if (!fonds.current.has(id)) {
      const cases = fondDe(lib, id);
      if (!cases) fonds.current.set(id, null);
      else {
        const c = document.createElement("canvas");
        c.width = FOND.largeur;
        c.height = FOND.hauteur;
        const x = c.getContext("2d")!;
        cases.forEach((k, i) => {
          x.fillStyle = k;
          x.fillRect(i % c.width, Math.floor(i / c.width), 1, 1);
        });
        fonds.current.set(id, c);
      }
    }
    return fonds.current.get(id) ?? null;
  };
  return (
    <Theatre
      id="vitrine"
      titre="Vitrine"
      haut={184}
      peindre={(o, x, W, H, t) => {
        const cx = Math.round(W / 2);
        const pas = Math.min(92, Math.floor(W / 3) - 2);
        const sol = H - 42;
        degrade(x, W, 0, sol, "#03150f", "#0d5a45", "#0a3328");
        for (let i = 0; i < W / 13 + 1; i++) {
          x.fillStyle = i % 2 ? "#ffffff08" : "#00000022";
          x.fillRect(i * 13, 0, 6, sol);
        }
        o.rayons(x, cx, 70, W * 0.55, t * 0.35, "#ffd23f", 0.24, 20);
        // Les colonnes de marbre et la corniche
        for (let i = -4; i <= 4; i++) {
          const X = Math.round(cx + (i + (i < 0 ? 0.5 : -0.5)) * pas + (i < 0 ? -pas : i > 0 ? pas : 9999));
          if (i === 0 || X < -20 || X > W + 20) continue;
          const z = x.createLinearGradient(X - 9, 0, X + 9, 0);
          z.addColorStop(0, "#5f7f78");
          z.addColorStop(0.35, "#f1f6f2");
          z.addColorStop(1, "#3d5a53");
          x.fillStyle = z;
          x.fillRect(X - 8, 16, 16, sol - 16);
          x.fillStyle = "#c98f12";
          x.fillRect(X - 12, 16, 24, 5);
          x.fillRect(X - 12, sol - 8, 24, 8);
          x.fillStyle = "#ffe27a";
          x.fillRect(X - 12, 16, 24, 1);
          x.fillRect(X - 12, sol - 8, 24, 1);
        }
        degrade(x, W, sol, H, "#157058", "#04120d");
        x.strokeStyle = "#ffffff14";
        for (let i = -16; i < 17; i++) {
          x.beginPath();
          x.moveTo(cx + i * 20, sol);
          x.lineTo(cx + i * 66, H);
          x.stroke();
        }
        x.fillStyle = "#ffd23f";
        x.fillRect(0, sol, W, 1);
        [2, 1, 0].forEach((i) => {
          const g = podium[i];
          const s = toiles[i];
          if (!g || !s) return;
          const X = cx + PLACES[i]! * pas;
          const haut = HAUTS[i]!;
          const y = sol - haut;
          const l = pas - 10;
          // La vraie bannière, pendue à sa hampe d'or, ondule
          const b = banniereDe(g.banniere);
          const bh = 74;
          for (let k = 0; k < l; k += 1) {
            const dy = Math.round(Math.sin(k * 0.09 + t * 1.8 + i) * 1.6);
            if (b) {
              const sx = Math.floor(((k + 0.5) / l) * Math.min(b.width, (b.height * l) / bh) + Math.max(0, (b.width - (b.height * l) / bh) / 2));
              x.drawImage(b, sx, 0, 1, b.height, X - l / 2 + k, y - bh - 4 + dy, 1, bh);
            } else {
              x.fillStyle = "#1c3190";
              x.fillRect(X - l / 2 + k, y - bh - 4 + dy, 1, bh);
            }
          }
          x.fillStyle = METAUX[i]!;
          x.fillRect(X - l / 2 - 5, y - bh - 7, l + 10, 3);
          for (const k of [-1, 1]) {
            x.fillRect(X + k * (l / 2 + 4) - 2, y - bh - 10, 5, 9);
            for (let q = 0; q < 6; q++) x.fillRect(X + k * (l / 2 - q * 2), y - 4 + Math.round(Math.sin(t * 2 + q)), 1, 4);
          }
          // Le projecteur
          const an = Math.PI / 2 + Math.sin(t * 0.7 + i * 2) * 0.05;
          x.save();
          x.globalCompositeOperation = "lighter";
          const f = x.createLinearGradient(X, 0, X, y);
          f.addColorStop(0, "#fff1c890");
          f.addColorStop(1, "#fff1c808");
          x.fillStyle = f;
          x.beginPath();
          x.moveTo(X - 3, 0);
          x.lineTo(X + 3, 0);
          x.lineTo(X + Math.cos(an - 0.24) * y, y);
          x.lineTo(X + Math.cos(an + 0.24) * y, y);
          x.fill();
          x.restore();
          const so = o.socle(i + 1, l, haut);
          x.drawImage(so, Math.round(X - so.width / 2), y);
          o.lueur(x, X, y - 30, 48, METAUX[i]!, 0.5 + 0.15 * Math.sin(t * 3 + i));
          // Chacun son tour salue
          const tour = (t / 2.2) % 3;
          const u = Math.floor(tour) === i ? tour % 1 : 0;
          o.spr(x, s, X, y + 1 - Math.abs(Math.sin(u * Math.PI * 2)) * 10);
          if (u > 0) o.gerbe(x, u * 1.4, X, y - 66, { n: 26, v: 70, c: ["#fff", METAUX[i]!, "#ffe27a"], p: 70, g: Math.floor(t / 2.2) * 9, d: 1 });
          o.spr(x, o.medaille(i + 1), X - l / 2 + 4, y - bh + 14 + Math.sin(t * 2 + i));
        });
        // Les autres Gaulois de la vitrine font la haie, de chaque côté du podium
        const reste = toiles.length > 3 ? toiles.slice(3) : [];
        reste.slice(0, 12).forEach((s, i) => {
          const g = i % 2 ? 1 : -1;
          const X = cx + g * (pas * 1.5 + 26 + Math.floor(i / 2) * 34);
          const y = sol + 20 + (Math.floor(i / 2) % 2) * 8;
          const saut = (t * 0.7 + i * 0.31) % 2;
          o.ombre(x, X, y, 13, 0.4);
          o.spr(x, s, X, y - (saut < 0.5 ? Math.sin(saut * 2 * Math.PI) * 9 : 0), { miroir: g > 0 });
        });
        // Les éclairs des photographes
        for (let i = 0; i < 4; i++) {
          const q = (t * 0.55 + i * 0.37) % 1;
          if (q < 0.05) o.lueur(x, o.rn(Math.floor(t * 0.55 + i * 0.37) * 4 + i) * W, H - 30, 60, "#ffffff", 1 - q * 20);
        }
        poussieres(o, x, W, H, t, 44, "#ffe9a8", "#9ff0ff");
      }}
    >
      <ol class="th-podium" aria-label="Les trois premiers de la vitrine">
        {podium.map((g, i) => (
          <li key={g.nom} data-rang={i + 1}>
            <button type="button" onClick={() => voir(g)} aria-label={`Voir ${g.nom} en grand`}>
              <b>{g.nom}</b>
              {g.points !== undefined && <small class="tnum">{g.points} points</small>}
            </button>
          </li>
        ))}
      </ol>
      {children}
    </Theatre>
  );
}
