import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import { statere } from "../../../lib/jeu/casino-dessins";
import { face } from "../../../lib/jeu/casino-vingt-et-un";
import type { CarteDuVingtEtUn } from "../../../lib/village/contrat-casino";
import { grain, jetonDeMise, poseToile, type Toile } from "../../../lib/jeu/casino-toile";
import { texteEnPixels, type CouleurDEcriture, type ReliefDEcriture, type TailleDEcriture } from "../../../lib/jeu/dans-la-page";
import { SONS } from "../../../lib/jeu/casino-sons";
import { sansMouvement } from "./commun";

/**
 * Les pièces du casino de « Mon Gaulois » : celles du kit du jeu (écriture en pixels, petites icônes, boutons qui
 * s'enfoncent), avec ce que le casino y ajoute (un grand chiffre, les icônes du palais, le bouton bordeaux), une toile peinte
 * en points, le jeton d'une mise posée et la pluie lente des grands gains. Mode d'emploi : « Le casino du jeu » de
 * docs/DESIGN.md.
 */

const enPhrase = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

/**
 * Un texte en pixels du kit, comme `Px` (`src/components/jeu/Pixels.tsx`), avec deux choses de plus : `p`, les pixels par
 * case (3 ou 4 pour un grand chiffre), et la classe du cerne. `taille` : la frappée, ou les petites capitales là où la place
 * manque (les cases du tapis de la roue). `couleur` : `texte`, `doux`, `or` suivent le thème.
 */
export function Mots({ t, couleur = "texte", relief = "plat", plie = false, p = 0, taille = "frappee", dit, muet = false, classe = "" }: { t: string; couleur?: CouleurDEcriture; relief?: ReliefDEcriture; plie?: boolean; p?: number; taille?: TailleDEcriture; dit?: string; muet?: boolean; classe?: string }) {
  const mots = texteEnPixels(t, couleur, relief, plie, taille);
  return (
    <span class={`jeu-px ${plie ? "jeu-px-plie" : ""} ${relief === "cerne" ? "jeu-px-cerne" : ""} ${classe}`} aria-hidden={muet ? "true" : undefined} style={p ? `--jeu-p:${p}px` : undefined}>
      {mots.map((m, i) => (
        <i key={i} aria-hidden="true" style={`--i:${m.clair};--i-sombre:${m.sombre};--w:${m.largeur};--h:${m.hauteur}`} />
      ))}
      {!muet && <span class="sr-only">{dit ?? enPhrase(t)}</span>}
    </span>
  );
}

/** Une petite icône blanche du casino (`--cas-pic-<nom>`, `casino-pieces.ts`), ou de la barre du jeu avec `kit`. Décorative. */
export function Pic({ nom, kit = false, classe = "" }: { nom: string; kit?: boolean; classe?: string }) {
  return <i class={`jeu-pic ${classe}`} aria-hidden="true" style={`--i:var(--${kit ? "jeu" : "cas"}-pic-${nom})`} />;
}

/**
 * Un bouton du kit : `ton` or (l'action), bleu, ou bordeaux (les outils du palais) ; `icone` (petite icône du casino) ou `mot`
 * (écrit en pixels). `nom` : son nom pour les lecteurs d'écran et la bulle du survol, obligatoire pour un bouton à icône seule.
 * Le petit bruit et le rebond viennent du jeu (`src/scripts/jeu.ts`).
 */
export function Bouton({ ton = "bordeaux", icone, mot, nom, classe = "", ...attrs }: { ton?: "or" | "bleu" | "bordeaux"; icone?: string; mot?: string; nom?: string; classe?: string } & Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "icon">) {
  const cl = ton === "or" ? "cas-btn-or" : ton === "bleu" ? "jeu-btn-bleu" : "cas-btn-bordeaux";
  // Une icône et un mot : l'icône se pose à gauche du mot (`cas-btn-ic-mot`) ; sur l'or, elle s'écrit à l'encre comme le mot.
  return (
    <button type="button" class={`jeu-btn jeu-n9 ${cl} ${icone && !mot ? "jeu-btn-ic" : ""} ${icone && mot ? "cas-btn-ic-mot" : ""} ${classe}`} aria-label={nom} title={nom} {...attrs}>
      {icone && <Pic nom={icone} />}
      {mot && <Mots t={mot} couleur={ton === "or" ? "encre" : "creme"} relief={ton === "or" ? "plat" : "cerne"} muet={!!nom} />}
    </button>
  );
}

/** Une toile peinte en points, posée à 2 pixels par point. `toile` est refaite par le parent quand sa taille ou le thème change. */
export function Peinture({ toile, classe = "", titre, style, ...attrs }: { toile: Toile | null; classe?: string; titre?: string; style?: string } & Omit<JSX.HTMLAttributes<HTMLCanvasElement>, "style">) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ref.current && toile) poseToile(ref.current, toile);
  }, [toile]);
  return <canvas ref={ref} class={classe} title={titre} style={style} aria-hidden={titre ? undefined : "true"} {...attrs} />;
}

/**
 * Le jeton d'une mise posée sur un pari (une case du tapis, un couloir, une main) : à la couleur du plus gros jeton qu'elle
 * contient, le montant écrit dessus. Son parent est en `position: relative`. `nouveau` : il vient de tomber (il retombe) ;
 * `part` : le tour est fini et ce pari n'a rien rendu, il s'efface lentement. `coin` : bd (bas droite), hd, bg, hg ; `petit`
 * pour une case étroite (moins de 56 pixels).
 */
export function JetonPose({ montant, nouveau = 0, part = false, coin = "bd", petit = false }: { montant: number; nouveau?: number; part?: boolean; coin?: "bd" | "hd" | "bg" | "hg"; petit?: boolean }) {
  const toile = useMemo(() => jetonDeMise(montant, petit ? 6 : 8), [montant, petit]);
  // `nouveau` change à chaque jeton posé sur ce pari : la clé refait l'élément, et sa chute recommence.
  return <Peinture key={nouveau} toile={toile} classe={`cas-mise cas-coin-${coin} ${petit ? "cas-petit" : ""} ${part ? "cas-part" : ""}`} />;
}

/**
 * Un éventail de cartes (28 novembre 2026) : les vraies cartes du vingt-et-un et du poker, un point par pixel, qui se
 * recouvrent. Il montre la main d'exemple d'une ligne des tables des gains ; décoratif, la ligne dit son nom.
 */
export function Eventail({ cartes, classe = "" }: { cartes: readonly CarteDuVingtEtUn[]; classe?: string }) {
  const toiles = useMemo(() => cartes.map((c) => face(c)), [cartes]);
  return (
    <span class={`cas-eventail ${classe}`} aria-hidden="true">
      {toiles.map((t, i) => (
        <Peinture key={i} toile={t} />
      ))}
    </span>
  );
}

/** Un panneau du palais : laque et or la nuit, ivoire et or le jour (le panneau du kit aux matières du casino). */
export function Panneau({ children, classe = "", ...attrs }: { children?: ComponentChildren; classe?: string } & JSX.HTMLAttributes<HTMLDivElement>) {
  return (
    <div class={`jeu-n9 cas-panneau ${classe}`} {...attrs}>
      {children}
    </div>
  );
}

/** Le vol d'un statère de la plaque à la bourse, et l'écart entre deux statères, en millisecondes. */
export const VOL_D_UN_STATERE = 850;
export const ECART_DES_STATERES = 85;

/**
 * Le paiement (28 novembre 2026) : `n` statères volent du chiffre de la plaque (`depuis`) jusqu'à la bourse de la barre du
 * jeu, en arc, l'un après l'autre. À l'arrivée du premier, `arrivee` (la bourse prend son nouveau solde) et la bourse fait un
 * seul petit bond ; quelques statères tintent en entrant, espacés. Rien ne vole si les mouvements sont arrêtés ou si l'un des
 * deux bouts manque : `arrivee` vient alors aussitôt.
 */
export function verserALaBourse(depuis: Element | null, n: number, arrivee: () => void): void {
  let arrive = false;
  const premier = (): void => {
    if (arrive) return;
    arrive = true;
    arrivee();
  };
  const bourse = document.querySelector<HTMLElement>('[data-testid="jeu-bourse"]');
  const a = depuis?.getBoundingClientRect();
  const b = bourse ? (bourse.querySelector(".jeu-capsule-image") ?? bourse).getBoundingClientRect() : null;
  if (!bourse || !a?.width || !b?.width || n <= 0 || sansMouvement()) return premier();
  // Une page cachée retarde la fin des animations : la bourse ne l'attend pas plus d'un souffle.
  setTimeout(premier, VOL_D_UN_STATERE + 400);
  const toile = statere(16);
  for (let i = 0; i < n; i++) {
    const c = poseToile(document.createElement("canvas"), toile);
    c.className = "cas-vol";
    c.setAttribute("aria-hidden", "true");
    const w = parseFloat(c.style.width) || 32;
    // Le départ s'étale un peu autour du chiffre. Le chemin est une courbe qui monte d'abord, puis file vers la bourse ; elle
    // reste dans l'écran même quand la bourse est tout en haut (le sommet ne passe jamais au-dessus de 12 pixels).
    const x0 = a.left + a.width / 2 - w / 2 + (grain(i, 5) - 0.5) * Math.min(80, a.width);
    const y0 = a.top + a.height / 2 - w / 2 + (grain(i, 9) - 0.5) * 16;
    const x1 = b.left + b.width / 2 - w / 2;
    const y1 = b.top + b.height / 2 - w / 2;
    const cx = x0 + (x1 - x0) * (0.15 + grain(i, 3) * 0.15);
    const cy = Math.max(12, Math.min(y0, y1) - 90 - grain(i, 2) * 50);
    const images: Keyframe[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
      const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
      const taille = t < 0.5 ? 0.6 + t * 1.3 : 1.25 - (t - 0.5) * 1.1;
      images.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${taille.toFixed(2)})`, opacity: t === 0 ? 0 : t === 1 ? 0.3 : 1 });
    }
    document.body.append(c);
    const vol = c.animate(images, { duration: VOL_D_UN_STATERE, delay: i * ECART_DES_STATERES, easing: "cubic-bezier(0.45, 0, 0.4, 1)", fill: "both" });
    vol.onfinish = () => {
      c.remove();
      if (i === 0) {
        premier();
        bourse.classList.remove("cas-recoit");
        void bourse.offsetWidth;
        bourse.classList.add("cas-recoit");
      }
      if (i % 4 === 0) SONS.piece(0, i / 4);
    };
    vol.oncancel = () => {
      c.remove();
      if (i === 0) premier();
    };
    // Une page cachée ou une animation interrompue ne laisse jamais de statère en route.
    setTimeout(() => c.remove(), VOL_D_UN_STATERE + i * ECART_DES_STATERES + 2000);
  }
}

/** La fête d'un grand gain : seize statères qui tombent lentement devant `el` (rien si les mouvements sont arrêtés). */
export function pluie(el: HTMLElement | null, n = 16): void {
  if (!el || sansMouvement()) return;
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  for (let i = 0; i < n; i++) {
    const c = poseToile(document.createElement("canvas"), statere(16));
    c.className = "cas-pluie";
    c.setAttribute("aria-hidden", "true");
    c.style.left = Math.round(grain(i, 7) * (w - 32)) + "px";
    c.style.setProperty("--d", (i * 0.16).toFixed(2) + "s");
    c.style.setProperty("--t", (2.6 + grain(i, 3) * 1.2).toFixed(2) + "s");
    c.style.setProperty("--h", h + 30 + "px");
    el.append(c);
    setTimeout(() => c.remove(), 7000);
  }
}
