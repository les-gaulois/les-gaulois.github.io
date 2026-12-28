import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { lireTenue } from "../../lib/gaulois";
import { petitBooster } from "../../lib/jeu/loterie-pieces";
import { jouer } from "../../lib/jeu/sons";
import { reveillerLeSon, sonRevele } from "../../lib/jeu/sons-des-boosters";
import { POCHETTES_GAGNEES, type LotDeLoterie, type MaLoterie, type PartDeLoterie } from "../../lib/village/contrat";
import { pourcent } from "../../lib/village/ecran-boutique";
import { CLE_DU_TIRAGE_VU, NOMS_DES_RANGS, RANGS, billetsDe, billetsEnMots, gagnants, jourCourt, ordreDeLaJauge, partEnPourcent, pochettesDuLot, totalDesBillets } from "../../lib/village/loterie";
import { visageDuRayon } from "../compte/Vestiaire";
import { arrete, toileDe } from "../jeu/HallVivant";
import { Etiquette, Px } from "../jeu/Pixels";
import { echelleDeScene, useToileDeScene } from "../jeu/toile-de-scene";
import { charger as chargerLesBannieres } from "./Bannieres";
import { Pixels } from "./BoutiquePixels";
import { ImageEnCases } from "./ImageEnCases";
import { BoutonDesBoosters, StateresEnPixels } from "./KitDesBoosters";

/**
 * Validé le 29 décembre 2026 : la loterie est le théâtre de la scène de l'accueil. Avant le tirage, les vrais participants
 * défilent dans les trois cases du podium et leurs billets volent ; le dernier tirage se rejoue sur la même scène, une case
 * après l'autre. Rien n'y est tiré : l'écran montre ce que le serveur a noté.
 */
const HAUT = 196;
const HAUTEUR_DU_SOCLE: Readonly<Record<number, number>> = { 1: 66, 2: 57, 3: 50 };
const PLACE: Readonly<Record<number, number>> = { 1: 0, 2: -1, 3: 1 };
const METAL: Readonly<Record<number, string>> = { 1: "#ffd23f", 2: "#dfe8fa", 3: "#e79a5a" };
const ARRIVEE: Readonly<Record<number, number>> = { 1: 2.8, 2: 4.4, 3: 5.9 };
const FIN = 8;
const SON_DU_RANG = { 1: 5, 2: 4, 3: 3 } as const;
const doux = (a: number, b: number, v: number): number => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const enToile = ({ largeur, hauteur, cases }: { largeur: number; hauteur: number; cases: readonly string[] }): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = hauteur;
  const x = c.getContext("2d")!;
  cases.forEach((k, i) => {
    if (!k) return;
    x.fillStyle = k;
    x.fillRect(i % largeur, Math.floor(i / largeur), 1, 1);
  });
  return c;
};
const enSilhouette = (c: HTMLCanvasElement, couleur: string): HTMLCanvasElement => {
  const s = document.createElement("canvas");
  s.width = c.width;
  s.height = c.height;
  const x = s.getContext("2d")!;
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = couleur;
  x.fillRect(0, 0, s.width, s.height);
  return s;
};

export function TheatreDeLaLoterie({ ma, nouveau, fronton, apresLaScene }: { ma: MaLoterie; nouveau: boolean; fronton: ComponentChildren; apresLaScene?: (parts: readonly PartDeLoterie[], fait: boolean) => ComponentChildren }) {
  const dernier = ma.dernier && ma.dernier.parts.length > 0 ? ma.dernier : null;
  const [passe, setPasse] = useState(nouveau && dernier !== null);
  /** Combien de marches la scène a dévoilées ; au repos, toutes. */
  const [devoiles, setDevoiles] = useState(0);
  const depart = useRef<number | null>(null);
  const aJouer = useRef(passe);
  const parts = passe && dernier ? dernier.parts : ma.parts;
  const podium = useMemo(() => (passe && dernier ? gagnants(dernier.parts) : []), [passe, dernier]);
  const gens = useMemo(
    () =>
      parts.flatMap((p) => {
        const t = lireTenue(p.tenue);
        return t ? [toileDe(t)] : [];
      }),
    [parts],
  );
  const vainqueurs = useMemo(
    () =>
      new Map(
        podium.flatMap((g) => {
          const t = lireTenue(g.part.tenue);
          return t ? [[g.rang as number, toileDe(t)] as const] : [];
        }),
      ),
    [podium],
  );
  const total = totalDesBillets(parts);
  // Montré une fois en tête, ce tirage est noté vu : la prochaine visite s'ouvre sur les parts du suivant.
  const tirage = dernier?.tirage ?? null;
  useEffect(() => {
    if (!tirage) return;
    try {
      localStorage.setItem(CLE_DU_TIRAGE_VU, tirage);
    } catch {
      // Sans stockage, rien à noter.
    }
  }, [tirage]);
  // La bannière de chaque gagnant, derrière lui dans sa case ; le catalogue ne se charge que pour un tirage montré.
  const [bannieres, setBannieres] = useState<ReadonlyMap<number, HTMLCanvasElement>>(new Map());
  useEffect(() => {
    if (!podium.some((g) => g.part.banniere)) return;
    let vivant = true;
    void chargerLesBannieres().then(
      (lib) => {
        if (!vivant) return;
        setBannieres(
          new Map(
            podium.flatMap((g) => {
              const image = g.part.banniere ? lib.vignetteDeLaBanniere(g.part.banniere) : null;
              return image ? [[g.rang as number, enToile(image)] as const] : [];
            }),
          ),
        );
      },
      () => undefined,
    );
    return () => {
      vivant = false;
    };
  }, [podium]);
  const toile = useRef<HTMLCanvasElement>(null);
  const ombres = useRef<HTMLCanvasElement[]>([]);
  const silhouettes = useRef<HTMLCanvasElement[]>([]);
  const son = useRef({ cran: -1, dits: 0 });
  const [mesure, setMesure] = useState({ e: 3, l: 84 });
  useEffect(() => {
    const c = toile.current;
    if (!c) return;
    const mesurer = (): void => {
      const e = echelleDeScene(c.clientHeight, HAUT);
      setMesure({ e, l: Math.round(Math.min(88, (c.clientWidth / e - 12) / 3 - 2)) });
    };
    const taille = new ResizeObserver(mesurer);
    taille.observe(c);
    return () => taille.disconnect();
  }, []);

  const sansScene = useToileDeScene(toile, HAUT, (o, x, W, H, t) => {
    const l = mesure.l;
    const cx = Math.round(W / 2);
    const sol = H - 8;
    if (aJouer.current) {
      aJouer.current = false;
      depart.current = arrete() ? null : t;
      son.current = { cran: -1, dits: 0 };
    }
    const s = passe ? (depart.current === null ? 99 : t - depart.current) : -1;
    if (arrete() && passe && s < 99) depart.current = null;
    if (!silhouettes.current.length) {
      const base = Array.from({ length: 7 }, (_, i) => o.passant(400 + i * 3));
      silhouettes.current = base.map((b) => enSilhouette(b, "#2a3f96"));
      ombres.current = base.map((b) => enSilhouette(b, "#050a22"));
    }
    // Le fond, les rayures du mur, puis les deux poursuites.
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#070c26");
    g.addColorStop(1, "#233aa6");
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    x.fillStyle = "#ffffff08";
    for (let i = 0; i < W; i += 26) x.fillRect(i, 0, 13, sol);
    o.rayons(x, cx, sol - 96, W * 0.55, t * 0.5, s > FIN ? "#ffd23f" : "#5f86ff", 0.32, 18);
    for (const k of [0, 1]) {
      const X = k ? W - 8 : 8;
      const d = k ? -1 : 1;
      const a = Math.PI / 2 - d * (0.62 + 0.3 * Math.sin(t * 0.8 + k * 2));
      const L = H * 1.6;
      x.save();
      x.globalCompositeOperation = "lighter";
      const f = x.createLinearGradient(X, 0, X + Math.cos(a) * L, Math.sin(a) * L);
      f.addColorStop(0, "#9fbfff70");
      f.addColorStop(1, "#9fbfff00");
      x.fillStyle = f;
      x.beginPath();
      x.moveTo(X, 0);
      x.lineTo(X + Math.cos(a - 0.12) * L, Math.sin(a - 0.12) * L);
      x.lineTo(X + Math.cos(a + 0.12) * L, Math.sin(a + 0.12) * L);
      x.fill();
      x.restore();
    }
    // Les billets en jeu tournent dans la salle ; au dernier gagnant, ils retombent.
    const n = Math.max(14, Math.min(70, total));
    for (let i = 0; i < n; i++) {
      const or = i % 9 === 0;
      const an = t * (0.35 + o.rn(i) * 0.45) + i * 1.9;
      const ra = W * (0.16 + o.rn(i + 3) * 0.34);
      const z = Math.sin(an);
      o.spr(x, or ? o.ticket() : o.billet(), cx + Math.cos(an) * ra, H * 0.34 + Math.sin(an * 1.3 + i) * H * 0.24, { ay: 0.5, sx: Math.cos(t * 2.2 + i) * (or ? 0.7 : 1), sy: or ? 0.7 : 1, r: Math.sin(t + i) * 0.5, a: (z < 0 ? 0.4 : 0.95) * (passe ? 1 - doux(6, 7, s) * 0.7 : 1) });
    }
    x.fillStyle = "#0a1238";
    x.fillRect(0, sol, W, H - sol);
    x.fillStyle = "#ffd23f";
    x.fillRect(0, sol, W, 1);
    // Les trois cases : les participants y défilent, puis chaque gagnant s'y arrête.
    const h = 80;
    for (const r of [2, 3, 1]) {
      const X = cx + PLACE[r]! * (l + 2);
      const Y = sol - HAUTEUR_DU_SOCLE[r]!;
      const gagnant = vainqueurs.get(r);
      const d = s - ARRIVEE[r]!;
      const la = passe && gagnant !== undefined && d > 0;
      const col = METAL[r]!;
      x.save();
      x.beginPath();
      x.rect(X - l / 2, Y - h, l, h);
      x.clip();
      x.fillStyle = la ? "#1c3190" : "#0b1440";
      x.fillRect(X - l / 2, Y - h, l, h);
      if (la) {
        const banniere = bannieres.get(r);
        if (banniere) x.drawImage(banniere, Math.round(X - banniere.width / 2), Y - h);
        else o.rayons(x, X, Y - 36, 74, t * 1.8, col, 0.6, 14);
        o.spr(x, gagnant, X, Y - 2 - Math.abs(Math.sin(t * 4 + r)) * (d < 2.6 ? 9 : (t + r) % 4 < 0.8 ? 6 : 0));
      } else if (!passe || gagnant) {
        const file = gens.length ? gens : silhouettes.current;
        const q = passe ? Math.max(0, (s - 0.2) * 9 * (1 - doux(ARRIVEE[r]! - 1.4, ARRIVEE[r]!, s) * 0.6)) : t * 0.75 + r * 1.7;
        const k = Math.floor(q);
        // Avant le tirage, chacun s'arrête un instant ; pendant, tout file.
        const u = passe ? q - k : doux(0.55, 1, q - k);
        for (let i = 0; i < 2; i++) x.drawImage(file[(k + i + r * 2) % file.length]!, Math.round(X - 24), Math.round(Y - 2 - 64 + (u - i) * h));
        x.fillStyle = "#0b144055";
        x.fillRect(X - l / 2, Y - h, l, h);
        x.fillStyle = "#ffffff12";
        x.fillRect(X - l / 2, Y - h, l, 14);
      }
      x.restore();
      x.fillStyle = la ? col : "#c98f12";
      x.fillRect(X - l / 2, Y - h - 2, l, 2);
      x.fillRect(X - l / 2, Y - h, 2, h);
      x.fillRect(X + l / 2 - 2, Y - h, 2, h);
      const so = o.socle(r, l + 2, HAUTEUR_DU_SOCLE[r]!);
      x.drawImage(so, Math.round(X - so.width / 2), Y);
      const m = o.medaille(r);
      o.spr(x, m, X - l / 2 + 12, Y - h + 14 - (la ? Math.max(0, 1 - d * 3) * 20 : Math.sin(t * 2 + r) * 1), {});
      if (la) {
        o.lueur(x, X, Y - 40, 80, col, Math.max(0, 1 - d * 2));
        o.gerbe(x, d, X, Y - 44, { n: 70, v: 130, c: ["#ffffff", col, "#ffe27a"], p: 95, g: r * 50, d: 1.4 });
        o.anneau(x, d, X, Y - 40, 70, col);
      }
    }
    // Une fois les trois dévoilés, les confettis tombent.
    if (s > FIN - 1.4)
      for (let i = 0; i < 60; i++) {
        const u = (t * (0.12 + o.rn(i) * 0.1) + o.rn(i + 2)) % 1;
        x.fillStyle = ["#ffd23f", "#ff5a64", "#5aa2ff", "#ffffff"][i % 4]!;
        x.fillRect(Math.round(o.rn(i + 5) * W + Math.sin(t * 2 + i) * 6), Math.round(u * H), 1 + Math.round(Math.abs(Math.cos(t * 4 + i)) * 2), 2);
      }
    // Le public, devant, de dos : des têtes qui sautent quand un gagnant paraît.
    const bord = cx - 1.5 * (l + 2) - 14;
    for (let i = 0; i * 30 < bord; i++)
      for (const k of [0, 1]) {
        const X = k ? W - 22 - i * 30 : 22 + i * 30;
        const joie = passe && s > 2.8 && s < FIN ? Math.abs(Math.sin(t * 7 + i)) * 7 : Math.abs(Math.sin(t * 1.3 + i * 2 + k)) * 2;
        x.drawImage(ombres.current[(i * 2 + k) % ombres.current.length]!, Math.round(X - 24), Math.round(H - 34 - (i % 2) * 4 - joie));
      }
    // Le rideau s'ouvre à l'arrivée, sa frange reste en haut.
    const ouvert = arrete() ? 1 : doux(0, 1.3, t);
    const lr = Math.round(Math.max(W < 220 ? 7 : 22, (W / 2) * (1 - ouvert)));
    for (let i = 0; i < lr; i++) {
      const v = Math.sin(i * 0.55 + Math.sin(t * 0.9) * 0.4);
      x.fillStyle = v > 0.55 ? "#d03048" : v > -0.3 ? "#a01a30" : "#6d0f20";
      const bas = H - 3 + Math.round(Math.sin(i * 0.5 + t) * 1.5);
      x.fillRect(i, 0, 1, bas);
      x.fillRect(W - 1 - i, 0, 1, bas);
    }
    x.fillStyle = "#b01c34";
    for (let i = 0; i <= W / 20; i++) {
      x.beginPath();
      x.arc(i * 20 + 10, 7, 11, 0, Math.PI);
      x.fill();
    }
    x.fillRect(0, 0, W, 8);
    for (let i = 0; i <= W / 20; i++) {
      x.fillStyle = "#ffd23f";
      x.fillRect(i * 20 + 9, 18, 2, 3);
    }
    // Les sons du tirage, et ce que la scène a dévoilé.
    if (passe) {
      const vus = podium.filter((p) => s > ARRIVEE[p.rang]!).length;
      if (vus !== son.current.dits) {
        const neuf = podium.find((p) => s > ARRIVEE[p.rang]! && s < ARRIVEE[p.rang]! + 0.3);
        if (neuf) sonRevele(SON_DU_RANG[neuf.rang]);
        son.current.dits = vus;
        setDevoiles(vus);
      }
      const cran = Math.floor(s * 7);
      if (s < 5.9 && cran !== son.current.cran) {
        son.current.cran = cran;
        jouer("tic");
      }
    }
  });

  const rejouer = (): void => {
    reveillerLeSon();
    aJouer.current = true;
    setDevoiles(0);
    son.current = { cran: -1, dits: 0 };
    setPasse(true);
  };
  // Si les dessins ne se chargent pas, les gagnants sont écrits tout de suite.
  const vus = new Set((sansScene ? podium : podium.slice(0, devoiles)).map((p) => p.rang));
  return (
    <>
      <section class="lt-theatre" aria-labelledby="loterie-parts-titre" data-testid={passe ? "loterie-dernier" : "loterie-prochain"}>
        <h3 id="loterie-parts-titre" class="sr-only">
          {passe ? "Le dernier tirage" : "Les lots et les parts du prochain tirage"}
        </h3>
        <div class="lt-fronton">
          <Px t="Loterie" couleur="creme" relief="cerne" classe="lt-nom" muet />
          {fronton}
        </div>
        <div class="lt-scene" style={`--e:${mesure.e};--l:${mesure.l}`}>
          <canvas ref={toile} class="rp-toile" aria-hidden="true" />
          <ol class="lt-lots" aria-label={passe ? "Le podium du tirage" : "Les lots du podium"} aria-live="polite" data-testid={passe ? "loterie-podium" : undefined}>
            {RANGS.map((rang) => {
              const lot = ma.lots.find((x) => x.rang === rang);
              const g = vus.has(rang) ? podium.find((p) => p.rang === rang) : undefined;
              return (
                <li key={rang} data-rang={rang}>
                  <span class="sr-only">{NOMS_DES_RANGS[rang]} : </span>
                  {g && (
                    <strong class="lt-gagnant">
                      {g.part.nom}
                      {g.part.moi ? " (vous)" : ""}
                    </strong>
                  )}
                  {lot && <LeLot lot={lot} />}
                </li>
              );
            })}
          </ol>
        </div>
          {dernier && (
            <div class="lt-gestes">
              {passe && (
                <BoutonDesBoosters
                  t="Prochain tirage"
                  onClick={() => {
                    setPasse(false);
                    setDevoiles(0);
                  }}
                  testid="loterie-prochain-bouton"
                />
              )}
              <BoutonDesBoosters t={`Revoir le ${jourCourt(dernier.tirage)}`} dit="Revoir le dernier tirage" or={passe} disabled={passe && !sansScene && devoiles < podium.length} onClick={rejouer} testid="loterie-revoir" />
            </div>
          )}
        {parts.length > 0 && <RubanDesParts parts={parts} total={total} />}
      </section>
      {apresLaScene?.(parts, passe)}
    </>
  );
}

/** Un lot, écrit sur sa marche : ses statères, puis ses boosters. */
function LeLot({ lot }: { lot: LotDeLoterie }) {
  return (
    <span class="lt-lot">
      <StateresEnPixels n={lot.gain} />
      <span class="lt-lot-boosters" aria-hidden="true">
        {POCHETTES_GAGNEES.flatMap((sorte) => (lot.pochettes[sorte] ? [<span key={sorte}><ImageEnCases cle={`lt-petit|${sorte}`} dessin={() => petitBooster(sorte)} echelle={2} />{lot.pochettes[sorte] > 1 && <Px t={`x${lot.pochettes[sorte]}`} couleur="creme" relief="cerne" muet />}</span>] : []))}
      </span>
      <span class="sr-only">, {pochettesDuLot(lot).join(", ")}</span>
    </span>
  );
}

/** Tous les billets du tirage, en un ruban : chaque participant y tient la place de sa part, la sienne en or. */
function RubanDesParts({ parts, total }: { parts: readonly PartDeLoterie[]; total: number }) {
  const ordre = useMemo(() => ordreDeLaJauge(parts), [parts]);
  return (
    <ol class="lt-ruban" aria-label={`Les parts des ${total} billets`}>
      {ordre.map((i) => {
        const p = parts[i]!;
        const tenue = lireTenue(p.tenue);
        const part = partEnPourcent(p, parts);
        const visage = tenue ? visageDuRayon(tenue) : null;
        return (
          <li key={i} style={`--part:${billetsDe(p)};--c:${i % 5}`} data-moi={p.moi ? "" : undefined} data-rang={p.rang ?? undefined} title={`${p.nom} : ${billetsEnMots(billetsDe(p))}, ${pourcent(part)}`}>
            {visage && <Pixels largeur={visage.largeur} hauteur={visage.hauteur} cases={visage.cases} echelle={2} class="lt-tete" />}
            <span class="lt-part">
              <b>{p.nom}</b>
              <small class="tnum">{pourcent(part)}</small>
            </span>
            {p.moi && <Etiquette t="Vous" ton="or" classe="lt-vous" />}
          </li>
        );
      })}
    </ol>
  );
}
