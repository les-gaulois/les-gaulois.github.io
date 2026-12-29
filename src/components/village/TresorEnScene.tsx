import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import type { Tenue } from "../../lib/gaulois";
import type { Releve } from "../../lib/village/releve-stateres";
import { toileDe } from "../jeu/HallVivant";
import { Theatre, coffreDOr, degrade, feu, milieu, poussieres } from "./Theatre";

/**
 * La salle du trésor de « Mes statères » (29 décembre 2026) : une cave voûtée, le coffre du membre et son Gaulois à côté. Le
 * tas grandit avec son vrai solde ; des pièces entrent par la gauche s'il a gagné, sortent par la droite s'il a dépensé.
 */
export function TresorEnScene({ tenue, releve, panneau, children }: { tenue: Tenue | null; releve: Releve | null; panneau: ComponentChildren; children: ComponentChildren }) {
  const cle = JSON.stringify(tenue);
  const moi = useMemo(() => (tenue ? toileDe(tenue) : null), [cle]);
  const solde = releve?.solde ?? 0;
  const pieces = solde > 0 ? Math.max(6, Math.min(210, Math.round(18 * Math.log2(1 + solde / 50)))) : 0;
  return (
    <Theatre
      id="tresor"
      titre="Mes statères"
      haut={190}
      etroit={230}
      testid="releve-scene"
      panneau={panneau}
      peindre={(o, x, W, H, t, large) => {
        const cx = milieu(W, large);
        const sol = H - (large ? 44 : 62);
        // Le mur de pierre de la cave
        degrade(x, W, 0, sol, "#120b24", "#2c1c48", "#4a2c52");
        for (let r = 0; r * 13 < sol; r++)
          for (let i = -1; i * 27 < W; i++) {
            const n = o.rn(r * 37 + i);
            x.fillStyle = n > 0.72 ? "#ffffff0c" : n < 0.3 ? "#00000026" : "#00000010";
            x.fillRect(i * 27 + (r % 2) * 13 + 1, r * 13 + 1, 25, 11);
          }
        // Les arches, puis leurs piliers
        const pas = 104;
        const bord = Math.ceil(W / pas) + 1;
        for (let i = -bord; i <= bord; i++) {
          const X = cx + i * pas;
          x.fillStyle = "#0b0718";
          x.beginPath();
          x.arc(X, 92, 40, Math.PI, 0);
          x.lineTo(X + 40, sol);
          x.lineTo(X - 40, sol);
          x.fill();
          x.strokeStyle = "#8a5f7a";
          x.lineWidth = 3;
          x.beginPath();
          x.arc(X, 92, 41, Math.PI, 0);
          x.stroke();
          // Au fond de chaque arche, des piles d'or dans l'ombre
          if (i !== 0)
            for (let k = 0; k < 7; k++) {
              const h = 8 + Math.round(o.rn(i * 11 + k + 60) * 34);
              x.fillStyle = "#7a4a12";
              x.fillRect(X - 35 + k * 10, sol - h, 9, h);
              x.fillStyle = "#b8791c";
              for (let y = sol - h; y < sol; y += 3) x.fillRect(X - 35 + k * 10, y, 9, 1);
              if (Math.sin(t * 1.7 + i * 3 + k * 2.1) > 0.94) {
                x.fillStyle = "#fff6c2";
                x.fillRect(X - 32 + k * 10, sol - h - 1, 3, 1);
                x.fillRect(X - 31 + k * 10, sol - h - 2, 1, 3);
              }
            }
          const P = X + pas / 2;
          x.fillStyle = "#5c3b62";
          x.fillRect(P - 8, 88, 16, sol - 88);
          x.fillStyle = "#7d5479";
          x.fillRect(P - 8, 88, 4, sol - 88);
          x.fillStyle = "#c98f12";
          x.fillRect(P - 11, 86, 22, 4);
          x.fillRect(P - 11, sol - 6, 22, 6);
          x.fillStyle = "#3a1c0a";
          x.fillRect(P - 1, 118, 3, 12);
          feu(o, x, P, 118, t + i, 0.55);
        }
        o.rayons(x, cx, sol - 22, 150, t * 0.3, "#ffd23f", 0.22, 18);
        o.lueur(x, cx, sol - 14, 120, "#ffb42e", 0.6 + 0.08 * Math.sin(t * 2));
        degrade(x, W, sol, H, "#5a3548", "#140a1c");
        x.strokeStyle = "#00000040";
        x.lineWidth = 1;
        for (let i = -14; i < 15; i++) {
          x.beginPath();
          x.moveTo(cx + i * 24, sol);
          x.lineTo(cx + i * 62, H);
          x.stroke();
        }
        x.fillStyle = "#ffd23f";
        x.fillRect(0, sol, W, 1);
        const pied = sol + 10;
        const p = o.piece();
        const k = Math.min(1, 12 / p.width);
        const rangs = coffreDOr(o, x, cx, pied, t, pieces);
        const haut = pied - 16 - Math.min(rangs, 20) * 4;
        // Des pièces tombées au pied du coffre
        for (let i = 0; i < Math.min(14, pieces / 5); i++) o.spr(x, p, cx + (o.rn(i + 30) - 0.5) * 190, pied + 10 + o.rn(i + 50) * 14, { k: k * 0.9, sy: 0.55 });
        const loin = large ? 175 : W / 2;
        const vole = (sens: 1 | -1): void => {
          for (let i = 0; i < 4; i++) {
            const u = (t * 0.32 + i / 4 + (sens > 0 ? 0.12 : 0)) % 1;
            const v = sens > 0 ? u : 1 - u;
            const X = sens > 0 ? cx + u * loin : cx - v * loin;
            x.globalAlpha = Math.min(1, Math.sin(u * Math.PI) * 3);
            o.spr(x, p, X, haut + 10 - Math.sin(u * Math.PI) * 38, { ay: 0.5, k, sx: Math.max(0.2, Math.abs(Math.cos(t * 5 + i))) });
            x.globalAlpha = 1;
          }
        };
        if (releve && releve.gagne > 0) vole(-1);
        if (releve && releve.depense > 0) vole(1);
        // Son Gaulois, à côté du coffre, qui fait sauter une pièce dans sa main
        if (moi) {
          // Sur téléphone, devant le coffre : à côté, il sortirait de l'écran.
          const X = large ? cx - 92 : 30;
          const y = pied + (large ? 8 : 20);
          const u = (t % 2.6) / 0.9;
          o.ombre(x, X, y, 15, 0.5);
          o.spr(x, moi, X, y - (u < 1 ? Math.abs(Math.sin(u * Math.PI)) * 3 : 0));
          if (u < 1) o.spr(x, p, X + 25, y - 30 - Math.sin(u * Math.PI) * 28, { ay: 0.5, k, sx: Math.max(0.2, Math.abs(Math.cos(u * 11))) });
        }
        poussieres(o, x, W, H, t, 46, "#ffd23f", "#ffe9a8");
      }}
    >
      {children}
    </Theatre>
  );
}
