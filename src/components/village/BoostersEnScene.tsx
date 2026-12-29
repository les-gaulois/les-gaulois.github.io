import { useEffect, useRef, useState } from "preact/hooks";
import { paquetDuBooster } from "../../lib/jeu/boosters-dessins";
import { NOMS_ENTIERS, NOMS_SUR_L_ETAL, POCHETTES_DE_L_ETAL, motsDesGagnees, type PochetteDeLEtal } from "../../lib/village/etal";
import { Px } from "../jeu/Pixels";
import { PaquetEnImage, StateresEnPixels } from "./KitDesBoosters";
import { Theatre, degrade, etoiles, poussieres } from "./Theatre";

/** Validé le 29 décembre 2026 : les huit boosters tournent en manège ; celui de devant flotte sur son socle, sa lumière emplit la salle. */
const TEINTES: Readonly<Record<PochetteDeLEtal, readonly [string, string]>> = {
  surprise: ["#4f8bff", "#0d2a86"],
  stateres: ["#5fe08a", "#0c4a2c"],
  familiers: ["#4fd6e8", "#0b4657"],
  fanions: ["#ff6a78", "#6a1024"],
  bannieres: ["#ffd23f", "#6a4406"],
  cadres: ["#b98cff", "#3a1a7c"],
  effets: ["#ff7cc4", "#641048"],
  modeles: ["#ff9a4a", "#6e2c08"],
};
const toiles = new Map<PochetteDeLEtal, HTMLCanvasElement>();
function toileDuPaquet(id: PochetteDeLEtal): HTMLCanvasElement {
  let c = toiles.get(id);
  if (!c) {
    const p = paquetDuBooster(id);
    c = document.createElement("canvas");
    c.width = p.width;
    c.height = p.height;
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
    toiles.set(id, c);
  }
  return c;
}

export function BoostersEnScene({ choisie, prix, gagnees, onChoisir }: { choisie: PochetteDeLEtal; prix: Readonly<Record<PochetteDeLEtal, number | null>>; gagnees: Readonly<Partial<Record<PochetteDeLEtal, number>>>; onChoisir: (id: PochetteDeLEtal) => void }) {
  const n = POCHETTES_DE_L_ETAL.length;
  const place = POCHETTES_DE_L_ETAL.indexOf(choisie);
  const vue = useRef({ pos: place, t: 0, choix: choisie, depuis: -9 });
  const aller = (pas: number): void => onChoisir(POCHETTES_DE_L_ETAL[(place + pas + n) % n]!);
  // La fiche du booster (contenu et chances) paraît au survol, à côté de lui ; un appui sur le booster la garde ouverte.
  const [garde, setGarde] = useState(false);
  const attente = useRef(0);
  useEffect(() => () => clearTimeout(attente.current), []);
  /** Un booster survolé vient devant après un court arrêt : traverser la bande ne fait pas tourner tout le manège. */
  const survoler = (faire: () => void): void => {
    clearTimeout(attente.current);
    attente.current = window.setTimeout(faire, 140);
  };
  const quitter = (): void => clearTimeout(attente.current);
  const offerts = motsDesGagnees(gagnees[choisie]);
  /** « Ouvrir » passe par la fiche du booster, dessous : c'est elle qui sait si le membre le peut, et pourquoi sinon. */
  const ouvrir = (): void => {
    const bouton = [...document.querySelectorAll<HTMLButtonElement>('#boutique-panneau [data-testid$="-ouvrir"]')].find((b) => !b.closest("[hidden]") && !b.disabled);
    if (bouton) return bouton.click();
    // Pas d'ouverture possible : la fiche s'ouvre et dit pourquoi.
    setGarde(true);
    document.querySelector("#boutique-panneau .bst-fiche")?.scrollIntoView({ block: "center" });
  };
  return (
    <Theatre
      id="boosters"
      titre="Boosters"
      haut={168}
      testid="boosters-scene"
      peindre={(o, x, W, H, t, large) => {
        const v = vue.current;
        const d = Math.min(0.1, Math.max(0, t - v.t));
        v.t = t;
        if (v.choix !== choisie) {
          v.choix = choisie;
          v.depuis = t;
        }
        let ecart = place - v.pos;
        ecart -= Math.round(ecart / n) * n;
        v.pos = d === 0 ? place : v.pos + ecart * (1 - Math.exp(-d * 7));
        const s = t - v.depuis;
        const [vif, nuit] = TEINTES[choisie];
        const cx = Math.round(W / 2);
        const sol = H - 40;
        degrade(x, W, 0, sol, "#0a0726", nuit, "#1a0f3f");
        etoiles(o, x, W, sol, t, 80);
        o.rayons(x, cx, sol - 52, W * 0.62, t * 0.5, vif, 0.4, 20);
        degrade(x, W, sol, H, nuit, "#050314");
        x.fillStyle = vif;
        x.fillRect(0, sol, W, 1);
        // Les cercles du sol, qui s'éloignent du socle
        for (let i = 0; i < 5; i++) {
          const u = (t * 0.22 + i / 5) % 1;
          x.globalAlpha = (1 - u) * 0.6;
          x.strokeStyle = vif;
          x.lineWidth = 1;
          x.beginPath();
          x.ellipse(cx, sol + 9, 40 + u * W * 0.42, 6 + u * 28, 0, 0, 7);
          x.stroke();
        }
        x.globalAlpha = 1;
        const R = Math.min(W * (large ? 0.38 : 0.46), 190);
        const tous = POCHETTES_DE_L_ETAL.map((id, i) => {
          const a = ((i - v.pos) / n) * Math.PI * 2;
          return { id, a, z: Math.cos(a) };
        }).sort((p, q) => p.z - q.z);
        const socle = (): void => {
          x.fillStyle = "#050314";
          x.beginPath();
          x.ellipse(cx, sol + 13, 46, 11, 0, 0, 7);
          x.fill();
          x.fillStyle = "#8a5a0a";
          x.beginPath();
          x.ellipse(cx, sol + 9, 45, 10, 0, 0, 7);
          x.fill();
          x.fillStyle = "#ffd84a";
          x.beginPath();
          x.ellipse(cx, sol + 6, 45, 10, 0, 0, 7);
          x.fill();
          x.fillStyle = nuit;
          x.beginPath();
          x.ellipse(cx, sol + 6, 40, 8, 0, 0, 7);
          x.fill();
          o.lueur(x, cx, sol + 4, 60, vif, 0.8 + 0.2 * Math.sin(t * 3));
        };
        let pose = false;
        for (const p of tous) {
          const proche = (p.z + 1) / 2;
          if (!pose && p.z > 0.9) {
            socle();
            pose = true;
          }
          const devant = p.z > 0.985;
          const k = devant ? 1 : 0.36 + proche * proche * 0.5;
          const X = cx + Math.sin(p.a) * R;
          const y = sol - 34 + proche * 32 + Math.sin(t * 1.7 + p.a * 3) * (devant ? 3 : 2) - (devant ? 5 : 0);
          const c = toileDuPaquet(p.id);
          if (devant) o.lueur(x, X, y - 44, 92, vif, 0.75);
          // Celui de devant frémit de temps en temps, comme s'il allait s'ouvrir
          const f = t % 5;
          const fremit = devant && f > 4.1 ? Math.sin(f * 60) * (f - 4.1) * 2.4 : 0;
          o.spr(x, c, X + fremit, y, { k, r: fremit * 0.012, sx: devant && s < 0.5 ? Math.max(0.1, Math.abs(Math.cos(s * Math.PI * 2))) : 1 });
          if (!devant) {
            // Au loin, la nuit les prend
            x.save();
            x.globalAlpha = (1 - proche) * 0.6;
            x.fillStyle = "#0a0726";
            x.fillRect(Math.round(X - (c.width * k) / 2), Math.round(y - c.height * k), Math.round(c.width * k), Math.round(c.height * k));
            x.restore();
          } else {
            // Un reflet passe sur l'emballage
            const u = (t * 0.45) % 1.6;
            if (u < 1) {
              x.save();
              x.beginPath();
              x.rect(X - c.width / 2 + 1, y - c.height + 4, c.width - 2, c.height - 8);
              x.clip();
              x.globalAlpha = 0.3;
              x.fillStyle = "#ffffff";
              const g = X - c.width + u * c.width * 2.4;
              x.beginPath();
              x.moveTo(g, y);
              x.lineTo(g + 10, y);
              x.lineTo(g + 40, y - c.height);
              x.lineTo(g + 30, y - c.height);
              x.fill();
              x.restore();
            }
          }
        }
        if (!pose) socle();
        if (s < 1.4) {
          o.gerbe(x, s, cx, sol - 46, { n: 70, v: 140, c: ["#fff", vif, "#ffe27a"], p: 60, g: place * 31, d: 1.1 });
          o.anneau(x, s, cx, sol - 46, 110, vif, 0.6);
        }
        poussieres(o, x, W, H, t, 60, vif, "#ffffff", "#ffe27a");
      }}
    >
      <button type="button" class="bo-cote" data-cote="gauche" aria-label="Le booster d'avant" onClick={() => aller(-1)}>
        <span aria-hidden="true" />
      </button>
      <button type="button" class="bo-cote" data-cote="droite" aria-label="Le booster d'après" onClick={() => aller(1)}>
        <span aria-hidden="true" />
      </button>
      <button type="button" class="bo-devant" aria-label={`Le contenu et les chances : ${NOMS_ENTIERS[choisie]}`} aria-pressed={garde} onClick={() => setGarde(!garde)} data-testid="boosters-devant" />
      <div class="bo-choix" aria-live="polite">
        <Px t={NOMS_SUR_L_ETAL[choisie]} couleur="creme" relief="cerne" classe="bo-nom" dit={NOMS_ENTIERS[choisie]} />
        {offerts ? <Px t={offerts} couleur="or" relief="cerne" /> : prix[choisie] !== null && <StateresEnPixels n={prix[choisie]} couleur="creme" relief="cerne" />}
        <button type="button" class="jeu-btn jeu-n9 bo-ouvrir" onClick={ouvrir} data-testid="boosters-scene-bouton">
          <Px t="Ouvrir" couleur="encre" dit={`Ouvrir ${NOMS_ENTIERS[choisie].toLowerCase()}`} />
        </button>
      </div>
      <ul class="bo-bande" aria-label="Choisir un booster" data-testid="boosters-bande">
        {POCHETTES_DE_L_ETAL.map((id) => (
          <li key={id}>
            <button type="button" aria-pressed={id === choisie} aria-label={[NOMS_ENTIERS[id], motsDesGagnees(gagnees[id])].filter(Boolean).join(", ")} onPointerEnter={(e) => e.pointerType === "mouse" && survoler(() => onChoisir(id))} onPointerLeave={quitter} onClick={() => onChoisir(id)}>
              <PaquetEnImage sorte={id} classe="bo-mini" />
              {(gagnees[id] ?? 0) > 0 && <b class="tnum">{gagnees[id]}</b>}
            </button>
          </li>
        ))}
      </ul>
    </Theatre>
  );
}
