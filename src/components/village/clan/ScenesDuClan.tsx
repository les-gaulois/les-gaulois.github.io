import type { ComponentChildren } from "preact";
import { useMemo, useRef } from "preact/hooks";
import type { GauloisEnVocal } from "../../../lib/vocaux";
import { TENUE_DE_DEPART, type Tenue } from "../../../lib/gaulois";
import { toileDe } from "../../jeu/HallVivant";
import { Theatre, collines, crete, degrade, etoiles, feu, milieu, poussieres } from "../Theatre";
import { tenueDe, type GauloisDuClan } from "./gaulois";

/** Validé le 29 décembre 2026 : l'appel, le pari et les suggestions en grandes scènes. */
const useToiles = (gaulois: GauloisDuClan, sauf: readonly string[] = [], moi: Tenue | null = null): HTMLCanvasElement[] =>
  useMemo(() => {
    const mien = JSON.stringify(moi);
    return [...(gaulois?.values() ?? [])].filter((g) => !sauf.includes(g.nom) && JSON.stringify(g.tenue) !== mien).map((g) => toileDe(g.tenue));
  }, [gaulois, sauf.join(), moi === null]);
export const toileDuNom = (gaulois: GauloisDuClan, nom: string): HTMLCanvasElement | null => {
  const t = tenueDe(gaulois, nom);
  return t ? toileDe(t) : null;
};

/* ---------- L'appel : le cor sonne, les feux s'allument de colline en colline, le clan accourt ---------- */
/** Un membre sans Gaulois : son ombre, comme sur l'accueil. */
let ombreToile: HTMLCanvasElement | null = null;
function ombreDe(): HTMLCanvasElement {
  if (ombreToile) return ombreToile;
  const s = toileDe(TENUE_DE_DEPART as Tenue);
  const c = document.createElement("canvas");
  c.width = s.width;
  c.height = s.height;
  const x = c.getContext("2d")!;
  x.drawImage(s, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = "#141c46";
  x.fillRect(0, 0, c.width, c.height);
  ombreToile = c;
  return c;
}
/** La place de chacun devant le rocher, en cases depuis le milieu. */
const placeEnVocal = (i: number, n: number): number => (i - (Math.min(n, 4) - 1) / 2) * 45;

export function SceneDeLAppel({ gaulois, moi, sonne, enVocal: releve, panneau, children }: { gaulois: GauloisDuClan; moi: Tenue | null; sonne: boolean; enVocal: readonly GauloisEnVocal[] | null; panneau: ComponentChildren; children?: ComponentChildren }) {
  const enVocal = releve ?? [];
  const attendent = enVocal.map((m) => m.nom);
  const clan = useToiles(gaulois, attendent, moi);
  const cle = JSON.stringify(moi);
  const sonneur = useMemo(() => (moi ? toileDe(moi) : null), [cle]);
  const la = useMemo(() => enVocal.slice(0, 4).map((m) => (m.tenue ? toileDe(m.tenue) : ombreDe())), [attendent.join()]);
  return (
    <Theatre
      id="appel"
      titre="Appel"
      testid="clan-appel-scene"
      haut={160}
      etroit={226}
      panneau={panneau}
      peindre={(o, x, W, H, t, large) => {
        const cx = milieu(W, large);
        const sol = H - 14;
        const P = sonne ? 3.2 : 6;
        const s = t % P;
        degrade(x, W, 0, H * 0.72, "#0b0a2c", "#54123c", "#d8432b", "#ffab3a");
        etoiles(o, x, W, H * 0.36, t, 70);
        // La lune, et les collines qui se répondent par leurs feux
        x.fillStyle = "#ffe9c2";
        x.beginPath();
        x.arc(cx + 84, 26, 11, 0, 7);
        x.fill();
        o.lueur(x, cx + 84, 26, 40, "#ffe9c2", 0.4);
        collines(x, W, H, H * 0.55, "#7c1c2e", 1, 14);
        const feux = Math.max(5, Math.floor(W / 52));
        for (let i = 0; i < feux; i++) {
          const X = Math.round(((i + 0.5) * W) / feux);
          const loin = Math.abs(X - cx) / W;
          const depuis = s - 0.9 - loin * 2.6;
          const vif = depuis > 0 ? Math.max(sonne ? 0.7 : 0.25, 1 - depuis / 3) : sonne ? 0.7 : 0.18;
          feu(o, x, X, crete(W, X, H * 0.55, 1, 14) + 1, t + i, 0.55, vif);
        }
        collines(x, W, H, H * 0.72, "#3d0c1c", 3, 9);
        // La palissade du village
        for (let X = 0; X < W; X += 9) {
          const y = crete(W, X, H * 0.8, 5, 4);
          x.fillStyle = X % 18 ? "#2a1018" : "#341520";
          x.fillRect(X, y - 13, 8, 30);
          x.beginPath();
          x.moveTo(X, y - 13);
          x.lineTo(X + 4, y - 19);
          x.lineTo(X + 8, y - 13);
          x.fill();
        }
        degrade(x, W, sol - 13, H, "#4a1c18", "#1a080c");
        // Les ondes du cor
        const [bx, by] = [cx + 38, sol - 92];
        for (let i = 0; i < 5; i++) {
          const u = (s - 0.7 - i * 0.22) / 1.7;
          if (u <= 0 || u >= 1) continue;
          x.globalAlpha = (1 - u) * 0.75;
          x.strokeStyle = i % 2 ? "#ffe9a8" : "#ffb03a";
          x.lineWidth = 2;
          x.beginPath();
          x.arc(bx, by, 8 + u * W * 0.36, -1.35, 0.75);
          x.stroke();
          x.beginPath();
          x.arc(bx, by, 8 + u * W * 0.36, Math.PI - 0.7, Math.PI + 1.3);
          x.stroke();
        }
        x.globalAlpha = 1;
        // Le rocher, et le membre qui sonne
        x.fillStyle = "#241019";
        x.beginPath();
        x.moveTo(cx - 48, sol + 5);
        x.lineTo(cx - 36, sol - 20);
        x.lineTo(cx - 16, sol - 30);
        x.lineTo(cx + 24, sol - 30);
        x.lineTo(cx + 40, sol - 14);
        x.lineTo(cx + 52, sol + 5);
        x.fill();
        x.fillStyle = "#6b3038";
        x.fillRect(cx - 16, sol - 30, 40, 2);
        x.fillStyle = "#43202a";
        x.fillRect(cx - 34, sol - 19, 18, 2);
        x.fillRect(cx + 26, sol - 13, 14, 2);
        const souffle = s > 0.5 && s < 2;
        const moiToile = sonneur ?? o.passant(400);
        o.lueur(x, cx, sol - 56, 54, "#ffb03a", 0.45);
        o.spr(x, moiToile, cx - 2, sol - 29, { sx: souffle ? 1.04 : 1, sy: souffle ? 0.97 : 1 });
        // Le carnyx, sa gueule de bronze au-dessus des têtes
        const pen = Math.sin(t * 1.4) * 0.03 - (souffle ? 0.06 : 0);
        x.save();
        x.translate(cx + 7, sol - 46);
        x.rotate(pen);
        for (const [c, l] of [["#4a2c04", 6], ["#e0ac22", 4], ["#fff1a8", 1]] as const) {
          x.strokeStyle = c;
          x.lineWidth = l;
          x.beginPath();
          x.moveTo(0, 0);
          x.quadraticCurveTo(18, 2, 20, -18);
          x.lineTo(20, -42);
          x.stroke();
        }
        x.fillStyle = "#4a2c04";
        x.fillRect(14, -56, 24, 17);
        x.fillStyle = "#e0ac22";
        x.fillRect(15, -55, 14, 14);
        x.fillRect(28, -55, 11, 5);
        x.fillRect(28, -45, 9, 4);
        x.fillStyle = "#8a1428";
        x.fillRect(28, -50, 6, 5);
        x.fillStyle = "#fff1a8";
        x.fillRect(15, -55, 24, 1);
        x.fillStyle = "#0a1230";
        x.fillRect(22, -52, 3, 3);
        x.fillStyle = "#c98f12";
        for (let i = 0; i < 4; i++) x.fillRect(14 + i * 4, -60 - (i % 2) * 2, 3, 5);
        x.restore();
        if (souffle) o.lueur(x, bx, by, 34, "#ffe27a", 0.8);
        // Le clan accourt des deux côtés, puis attend au pied du rocher
        const foule = clan.length ? clan : [];
        const n = Math.min(foule.length, large ? 10 : 5);
        for (let i = 0; i < n; i++) {
          const g = i % 2 ? 1 : -1;
          const rang = Math.floor(i / 2);
          const but = cx + g * ((large ? 74 : 48) + rang * 32);
          const u = Math.max(0, Math.min(1, (t - 1 - i * 0.35) / 2.4));
          const X = but + g * (1 - u) * 190;
          const y = sol + 6 - (rang % 2) * 5;
          o.ombre(x, X, y, 13, 0.45);
          if (u < 1) o.marcher(x, foule[i]!, X, y, t * 2.8 + i, { miroir: g > 0 });
          else o.spr(x, foule[i]!, X, y - (souffle ? Math.abs(Math.sin(t * 7 + i)) * 7 : 0), { miroir: g > 0 });
        }
        // Ceux qui attendent vraiment : autour de leur feu, au premier plan
        la.forEach((g, i) => {
          const X = cx + placeEnVocal(i, la.length) * (large ? 1 : 0.55);
          const y = H - 13 - (large ? 0 : (i % 2) * 6);
          o.lueur(x, X, y - 26, 40, "#3fce6a", 0.45 + 0.15 * Math.sin(t * 4 + i));
          o.ombre(x, X, y, 14, 0.5);
          o.spr(x, g, X, y - Math.max(0, Math.sin(t * 3 + i * 1.7)) * 3);
        });
        poussieres(o, x, W, H, t, 60, "#ffb03a", "#ffe9a8", "#ff6a3a");
      }}
    >
      {/* Sans relevé, rien : ce n'est pas « personne ». */}
      {releve && <p class="dsc-compte tnum">{enVocal.length > 0 ? `${enVocal.length} Gaulois en vocal` : "Personne en vocal"}</p>}
      <ul class="dsc-noms" aria-hidden="true">
        {enVocal.slice(0, 4).map((m, i) => (
          <li key={m.nom} style={`--x:${placeEnVocal(i, enVocal.length)}`}>
            {m.nom.replace("[GAL] ", "")}
          </li>
        ))}
      </ul>
      {children}
    </Theatre>
  );
}

/* ---------- Le pari : le trésor du clan, chaque parieur y jette ses statères ---------- */
export const placeDuParieur = (i: number, n: number): number => {
  const cote = i % 2 ? 1 : -1;
  return cote * (80 + Math.floor(i / 2) * 36) * (n === 1 ? -1 : 1);
};
export function SceneDuPari({ gaulois, pot, parieurs, pose, panneau, children }: { gaulois: GauloisDuClan; pot: number; parieurs: readonly string[]; pose: boolean; panneau: ComponentChildren; children?: ComponentChildren }) {
  const eux = useMemo(() => parieurs.map((n) => toileDuNom(gaulois, n)), [parieurs.join(), gaulois]);
  const avant = useRef(pose);
  const fete = useRef(-99);
  // Une pièce au tas par tranche de vingt statères : le tas grandit avec la vraie cagnotte.
  const pieces = pot > 0 ? Math.max(12, Math.min(230, Math.round(pot / 20) + 10)) : 0;
  return (
    <Theatre
      id="pari"
      titre="Pari"
      haut={180}
      testid="clan-pari-scene"
      panneau={panneau}
      peindre={(o, x, W, H, t, large) => {
        if (pose !== avant.current) {
          avant.current = pose;
          fete.current = t;
        }
        const cx = milieu(W, large);
        const sol = H - 16;
        degrade(x, W, 0, sol, "#04182c", "#0e5566", "#1f8a8c");
        // La grande tente : ses pans rayés, ses fanions
        for (let i = -12; i < 12; i++) {
          x.fillStyle = i % 2 ? "#0c3f58" : "#125e78";
          x.beginPath();
          x.moveTo(cx, -34);
          x.lineTo(cx + i * 50, 62);
          x.lineTo(cx + (i + 1) * 50, 62);
          x.fill();
        }
        x.fillStyle = "#ffd23f";
        for (let i = -12; i < 12; i++) {
          const y = 62 + Math.round(Math.sin(t * 1.6 + i) * 1.5);
          x.beginPath();
          x.moveTo(cx + i * 50, 60);
          x.lineTo(cx + i * 50 + 25, y + 13);
          x.lineTo(cx + (i + 1) * 50, 60);
          x.fill();
        }
        x.fillStyle = "#e0263a";
        for (let i = -12; i < 12; i++) {
          x.beginPath();
          x.moveTo(cx + i * 50 + 5, 59);
          x.lineTo(cx + i * 50 + 25, 69);
          x.lineTo(cx + (i + 1) * 50 - 5, 59);
          x.fill();
        }
        o.rayons(x, cx, sol - 30, W * 0.42, t * 0.5, "#ffd23f", 0.34, 18);
        o.lueur(x, cx, sol - 24, 110, "#ffb42e", 0.6 + 0.1 * Math.sin(t * 2));
        degrade(x, W, sol - 4, H, "#0a3a44", "#031820");
        x.fillStyle = "#ffd23f";
        x.fillRect(0, sol - 4, W, 1);
        for (const k of [-1, 1]) {
          const X = cx + k * 58;
          x.fillStyle = "#4a2c12";
          x.fillRect(X - 2, sol - 50, 4, 50);
          feu(o, x, X, sol - 48, t + k, 0.6);
        }
        // Le tas, rangée par rangée, dans son coffre ouvert
        const p = o.piece();
        const pw = p.width;
        const base = 13;
        x.fillStyle = "#3a1c08";
        x.fillRect(cx - 58, sol - 16, 116, 18);
        let reste = pieces;
        let y = sol - 12;
        let rang = 0;
        while (reste > 0 && rang < 26) {
          const large2 = Math.max(1, base - Math.floor(rang * 0.55));
          for (let k = 0; k < large2 && reste > 0; k++, reste--) {
            const X = cx + (k - (large2 - 1) / 2) * 8 + (o.rn(rang * 17 + k) - 0.5) * 4;
            const brille = Math.sin(t * 2.2 + k * 1.7 + rang * 2.3) > 0.96;
            o.spr(x, p, X, y + 4, { k: Math.min(1, 12 / pw), sy: 0.85 });
            if (brille) {
              x.fillStyle = "#ffffff";
              x.fillRect(Math.round(X) - 2, y - 2, 5, 1);
              x.fillRect(Math.round(X), y - 4, 1, 5);
            }
          }
          y -= 4;
          rang++;
        }
        x.fillStyle = "#6b3a14";
        x.fillRect(cx - 62, sol - 14, 124, 20);
        x.fillStyle = "#8f5522";
        for (let i = 0; i < 3; i++) x.fillRect(cx - 62, sol - 12 + i * 6, 124, 4);
        x.fillStyle = "#e0ac22";
        for (const k of [-60, -24, 20, 54]) x.fillRect(cx + k, sol - 15, 6, 21);
        x.fillRect(cx - 63, sol - 16, 126, 3);
        x.fillRect(cx - 7, sol - 12, 14, 12);
        x.fillStyle = "#3a1c08";
        x.fillRect(cx - 2, sol - 9, 4, 6);
        // Les parieurs, chacun jette sa pièce à son tour
        const n = eux.length;
        eux.slice(0, large ? 4 : 2).forEach((g, i) => {
          const X = cx + (large ? placeDuParieur(i, n) : (i % 2 ? 44 : -44));
          const cycle = (t + i * 0.9) % 3.6;
          const jette = cycle < 0.35 ? Math.sin((cycle / 0.35) * Math.PI) : 0;
          const joie = t - fete.current < 3 ? Math.abs(Math.sin(t * 7 + i)) * 10 : jette * 5;
          o.ombre(x, X, sol + 6, 13, 0.45);
          o.spr(x, g ?? o.passant(430 + i), X, sol + 6 - joie, { miroir: X > cx });
          const u = (cycle - 0.2) / 0.9;
          if (u > 0 && u < 1) o.spr(x, p, X + (cx - X) * u, sol - 36 + (18 - Math.min(rang * 4, 60) * 0.4) * u - Math.sin(u * Math.PI) * 44, { ay: 0.5, k: Math.min(1, 12 / pw), sx: Math.max(0.2, Math.abs(Math.cos(u * 12))) });
        });
        // Le pari posé : une pluie d'or
        const f = t - fete.current;
        if (f < 3)
          for (let i = 0; i < 70; i++) {
            const v = f * (90 + o.rn(i) * 70) - o.rn(i + 4) * 90;
            if (v > 0 && v < sol) o.spr(x, p, cx + (o.rn(i + 8) - 0.5) * 200, v, { ay: 0.5, k: Math.min(1, 12 / pw), sx: Math.max(0.15, Math.abs(Math.cos(f * 9 + i))) });
          }
        poussieres(o, x, W, H, t, 46, "#ffd23f", "#9ff0ff");
      }}
    >
      {children}
    </Theatre>
  );
}

/* ---------- Les suggestions : l'assemblée sous le grand chêne, une lanterne par idée ---------- */
export function SceneDesSuggestions({ gaulois, lanternes, panneau, children }: { gaulois: GauloisDuClan; lanternes: readonly number[]; panneau?: ComponentChildren; children?: ComponentChildren }) {
  const clan = useToiles(gaulois);
  const plus = Math.max(1, ...lanternes);
  return (
    <Theatre
      id="suggestions"
      titre="Suggestion"
      haut={170}
      testid="clan-conseil-scene"
      panneau={panneau}
      peindre={(o, x, W, H, t, large) => {
        const cx = panneau ? milieu(W, large) : Math.round(W / 2);
        const sol = H - 24;
        degrade(x, W, 0, H * 0.78, "#070b2e", "#1c2a86", "#4a58c8");
        etoiles(o, x, W, H * 0.6, t, 90);
        collines(x, W, H, H * 0.64, "#1a2468", 2, 9);
        collines(x, W, H, H * 0.76, "#111a4c", 5, 6);
        o.lueur(x, cx, sol - 20, W * 0.36, "#ffb03a", 0.38 + 0.05 * Math.sin(t * 7));
        // Le grand chêne : son tronc derrière le feu, ses branches sur toute la scène
        x.fillStyle = "#1c1024";
        for (let i = 0; i < 90; i++) {
          const l = 15 + Math.pow(Math.abs(i - 58) / 32, 3) * 9;
          x.fillRect(Math.round(cx - l + Math.sin(i * 0.12) * 3), sol - i, Math.round(l * 2), 1);
        }
        x.strokeStyle = "#1c1024";
        for (const k of [-1, 1])
          for (const [dx, dy, l] of [[0.42, 34, 7], [0.3, 12, 6], [0.2, 50, 5]] as const) {
            x.lineWidth = l;
            x.beginPath();
            x.moveTo(cx, sol - 74);
            x.quadraticCurveTo(cx + k * W * dx * 0.5, dy + 12, cx + k * W * dx, dy);
            x.stroke();
          }
        for (let i = 0; i < 130; i++) {
          const u = o.rn(i) * 2 - 1;
          const X = cx + u * W * 0.52 + Math.sin(t * 0.8 + i) * 1.5;
          const y = 4 + o.rn(i + 40) * 34 * (1.15 - Math.abs(u) * 0.5);
          x.fillStyle = ["#14304a", "#1b4a52", "#256a52", "#123a40"][i % 4]!;
          const r = 7 + o.rn(i + 7) * 9;
          x.fillRect(Math.round(X - r), Math.round(y - r * 0.5), Math.round(r * 2), Math.round(r));
          x.fillRect(Math.round(X - r * 0.6), Math.round(y - r * 0.8), Math.round(r * 1.2), Math.round(r * 1.6));
        }
        // Une lanterne par idée à l'étude, plus vive quand elle est plus soutenue
        const nl = Math.min(lanternes.length, large ? 12 : 6);
        for (let i = 0; i < nl; i++) {
          const part = 0.35 + 0.65 * (lanternes[i]! / plus);
          const cote = i % 2 ? 1 : -1;
          const X0 = cx + cote * W * (0.13 + (Math.floor(i / 2) * 0.32) / Math.max(1, Math.ceil(nl / 2) - 1 || 1));
          const l = 26 + o.rn(i + 3) * 22;
          const a = Math.sin(t * 1.1 + i * 1.9) * 0.09;
          const X = X0 + Math.sin(a) * l;
          const y = 34 + Math.cos(a) * l;
          x.strokeStyle = "#c98f12";
          x.lineWidth = 1;
          x.beginPath();
          x.moveTo(X0, 32);
          x.lineTo(X, y);
          x.stroke();
          o.lueur(x, X, y + 7, 26 + 30 * part, "#ffc23a", 0.5 + part * 0.45 + 0.05 * Math.sin(t * 8 + i));
          x.fillStyle = "#8a5a0a";
          x.fillRect(Math.round(X - 6), Math.round(y), 13, 17);
          x.fillStyle = part > 0.7 ? "#fff1a8" : "#ffc23a";
          x.fillRect(Math.round(X - 4), Math.round(y + 3), 9, 11);
          x.fillStyle = "#ffffff";
          x.fillRect(Math.round(X - 1), Math.round(y + 6 + Math.sin(t * 9 + i)), 3, 5);
          x.fillStyle = "#e0ac22";
          x.fillRect(Math.round(X - 7), Math.round(y - 1), 15, 2);
          x.fillRect(Math.round(X - 7), Math.round(y + 16), 15, 2);
        }
        degrade(x, W, sol - 5, H, "#26305e", "#0a0f2e");
        // L'assemblée en cercle ; la parole passe de l'un à l'autre
        const n = Math.min(clan.length, large ? 10 : 6);
        const parle = Math.floor(t / 3.4) % Math.max(1, n);
        for (let i = 0; i < n; i++) {
          const g = i % 2 ? 1 : -1;
          const X = cx + g * (46 + Math.floor(i / 2) * 38);
          const y = sol + 4 + Math.floor(i / 2) * 3;
          const u = (t % 3.4) / 3.4;
          x.fillStyle = "#3a2212";
          x.fillRect(X - 15, y - 2, 30, 6);
          x.fillStyle = "#7a4a22";
          x.fillRect(X - 15, y - 2, 30, 2);
          const leve = i === parle ? 5 + Math.abs(Math.sin(t * 5)) * 3 : Math.sin(t * 2 + i * 2) > 0.7 ? 1 : 0;
          o.spr(x, clan[i]!, X, y - leve, { miroir: g > 0 });
          if (i === parle) {
            const m = Math.min(1, u * 8) * Math.min(1, (1 - u) * 8);
            const by = y - 80;
            x.globalAlpha = m;
            x.fillStyle = "#0a1230";
            x.fillRect(X - 17, by - 1, 34, 18);
            x.fillStyle = "#fff6da";
            x.fillRect(X - 15, by + 1, 30, 14);
            x.fillRect(X - 3, by + 15, 6, 4);
            x.fillStyle = "#26369a";
            for (let k = 0; k < 3; k++) x.fillRect(X - 9 + k * 7, by + 6 - (Math.sin(t * 7 - k) > 0.5 ? 2 : 0), 4, 4);
            x.globalAlpha = 1;
          }
        }
        feu(o, x, cx, sol + 8, t, 1.25);
        poussieres(o, x, W, H, t, 54, "#ffc23a", "#9fc4ff", "#ffe9a8");
      }}
    >
      {children}
    </Theatre>
  );
}
