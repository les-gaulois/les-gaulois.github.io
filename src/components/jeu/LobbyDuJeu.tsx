import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import type { Tenue } from "../../lib/gaulois";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import type { PartieDuJeu } from "./HallDuJeu";
import { enCapitales, largeurFrappee, SIGNES_FRAPPES } from "../../lib/jeu/ecriture";
import { ESTRADE, HAMPE, peindreLaHampe, peindreLEstrade, peindreLeFond, peindreLeVivant, type PlanDuDecor } from "../../lib/jeu/decor-du-lobby";
import { SceneVivante, arrete, ouvrirDepuis, toileDe } from "./HallVivant";
import { Etiquette, Icone, Px } from "./Pixels";

/**
 * L'accueil de « Mon Gaulois » en écran d'accueil de jeu vidéo (1er janvier 2027, validé par le pilote : « plus jeux vidéo que des grosses
 * cases de partout ») : le paysage en plein écran, le Gaulois sur son estrade devant sa bannière, ses quêtes à gauche, les
 * quatre parties les plus demandées en rubans à droite, et les autres en petits rubans dans la barre du bas.
 */
const FERMEES: readonly string[] = ["duel"];
/** Les quatre parties les plus demandées, dans l'ordre voulu par le pilote. */
const EN_RUBAN: readonly string[] = ["duel", "loterie", "pochettes", "sentier"];

/** La hauteur de chaque scène dans la barre du bas, en cases. */
const CASES: Readonly<Record<string, number>> = { casino: 120, marche: 100, forge: 100, vitrine: 100, ensemble: 90, pari: 90, conseil: 90 };

function Pastille({ p }: { p: PartieDuJeu }) {
  const attente = p.count && p.count.value > 0 ? p.count : null;
  if (!attente) return null;
  return <Etiquette t={attente.text ?? String(attente.value)} ton={attente.tone === "vif" ? "rouge" : "or"} dit={`, ${attente.words}`} classe="lb-pastille" />;
}

function Ruban({ p, gens, rang, petit = false, onSelect }: { p: PartieDuJeu; gens: readonly Tenue[]; rang: number; /** Dans la barre du bas : plus petit. */ petit?: boolean; onSelect: (id: string) => void }) {
  const fermee = FERMEES.includes(p.id);
  const dedans = (
    <>
      <span class="lb-ruban-forme">
        <span class="lb-ruban-image">
          <SceneVivante id={p.id} gens={gens} cases={petit ? (CASES[p.id] ?? 100) : undefined} />
        </span>
      </span>
      <span class="lb-ruban-nom">
        <Px t={p.mot} couleur="creme" relief="cerne" muet />
      </span>
      <span class="sr-only">{fermee ? `${p.label} : en développement` : p.label}</span>
      {fermee ? <Etiquette t="En développement" ton="or" classe="lb-pastille" /> : <Pastille p={p} />}
    </>
  );
  const commun = { style: `--rang:${rang}`, "data-hote": true, "data-testid": `hall-${p.id}`, "data-partie": p.id };
  if (fermee)
    return (
      <div class="lb-ruban lb-ferme" {...commun}>
        {dedans}
      </div>
    );
  return (
    <button type="button" class={petit ? "lb-ruban lb-petit" : "lb-ruban"} {...commun} onClick={(e) => ouvrirDepuis(e, () => onSelect(p.id))}>
      {dedans}
    </button>
  );
}

/** Le menu : les grands rubans à droite, les petits en bas. */
export function MenuDuLobby({ parties, gens, onSelect }: { parties: readonly PartieDuJeu[]; gens: readonly Tenue[]; onSelect: (id: string) => void }) {
  const rubans = EN_RUBAN.flatMap((id) => parties.filter((p) => p.id === id));
  return (
    <nav class="lb-menu" aria-label="Les parties du jeu" data-testid="hall-scenes">
      <div class="lb-rubans" style={`--combien:${rubans.length}`}>
        {rubans.map((p, i) => (
          <Ruban key={p.id} p={p} gens={gens} rang={i} onSelect={onSelect} />
        ))}
      </div>
      <div class="lb-barre">
        {parties
          .filter((p) => !EN_RUBAN.includes(p.id))
          .map((p, i) => (
            <Ruban key={p.id} p={p} gens={gens} rang={i} petit onSelect={onSelect} />
          ))}
      </div>
    </nav>
  );
}

export interface Quete {
  id: string;
  mot: string;
  dessin: NomDeGrandeIcone;
}
/** Les quêtes : ce qui attend le joueur, la première en or. Rien n'attend : rien ne s'affiche. */
export function QuetesDuLobby({ quetes, onSelect }: { quetes: readonly Quete[]; onSelect: (id: string) => void }) {
  if (quetes.length === 0) return null;
  return (
    <section class="lb-quetes" aria-label="Mes quêtes" data-testid="hall-quetes">
      <Px t="Mes quêtes" couleur="creme" relief="cerne" muet classe="lb-quetes-titre" />
      {quetes.map((q, i) => (
        <button key={q.id} type="button" class="lb-quete" data-premiere={i === 0 ? "" : undefined} onClick={() => onSelect(q.id)} data-testid={i === 0 ? "hall-action" : undefined}>
          <Icone nom={q.dessin} />
          <Px t={q.mot} couleur="creme" relief="cerne" />
        </button>
      ))}
    </section>
  );
}

/**
 * La clairière derrière l'accueil : ses mesures viennent de l'estrade, des quêtes et des rubans tels qu'ils sont posés à l'écran.
 * Deux toiles : le fond, peint une fois, et ce qui bouge, à douze images par seconde, arrêté par le bouton pause.
 */
export function DecorDuLobby({ gens }: { gens: readonly Tenue[] }) {
  const boite = useRef<HTMLDivElement>(null);
  const cle = JSON.stringify(gens);
  useEffect(() => {
    const b = boite.current;
    const lb = b?.parentElement;
    if (!b || !lb) return;
    const [fond, vivant] = [...b.querySelectorAll("canvas")] as [HTMLCanvasElement, HTMLCanvasElement];
    const clan = gens.slice(0, 2).map(toileDe);
    let plan: PlanDuDecor | null = null;
    let image = 0;
    let dernier = 0;
    let temps = 2;
    const mesurer = (): void => {
      const r = lb.getBoundingClientRect();
      // La place de chacun une fois posé : l'arrivée des quêtes et des rubans ne doit pas fausser la mesure.
      const place = (e: HTMLElement | null) => {
        if (!e) return undefined;
        let [x, y] = [r.left, r.top];
        for (let n: HTMLElement | null = e; n && n !== lb; n = n.offsetParent as HTMLElement | null) {
          x += n.offsetLeft;
          y += n.offsetTop;
        }
        return { left: x, right: x + e.offsetWidth, bottom: y + e.offsetHeight, width: e.offsetWidth };
      };
      const estrade = place(lb.querySelector<HTMLElement>(".lb-estrade"));
      const quetes = place(lb.querySelector<HTMLElement>(".lb-quetes") ?? lb.querySelector<HTMLElement>(".hv-chiffres"));
      const rubans = place(lb.querySelector<HTMLElement>(".lb-rubans"));
      if (!estrade || !r.width) return;
      const ecran = document.documentElement;
      const barre = document.querySelector(".jeu-barre")?.getBoundingClientRect().height ?? 0;
      const haut = r.top + scrollY - barre;
      const large = ecran.clientWidth;
      // Jusqu'au pied du jeu, jamais dessus : les mentions légales et la licence d'OpenFront restent lisibles.
      const pied = document.querySelector(".jeu-pied")?.getBoundingClientRect();
      const h = (pied ? pied.top + scrollY : Math.max(innerHeight, document.body.offsetHeight)) - barre;
      const S = large < 768 ? 2 : large < 1800 ? 3 : 4;
      b.style.cssText = `left:${-r.left}px;top:${-haut}px;width:${large}px;height:${h}px`;
      const y0 = r.top - haut;
      const colonnes = quetes && rubans && quetes.right < estrade.left + 40 && rubans.left > estrade.right - 40;
      plan = {
        W: Math.ceil(large / S),
        H: Math.ceil(h / S),
        cx: Math.round((estrade.left + estrade.width / 2) / S),
        demi: Math.round(estrade.width / 2 / S),
        sol: Math.round((estrade.bottom - y0) / S) - 2,
        libre: colonnes ? Math.round((quetes.bottom - y0) / S) : 9999,
        gauche: colonnes ? Math.round(quetes.right / S) : 0,
        droite: colonnes ? Math.round(rubans.left / S) + 8 : Math.ceil(large / S),
        nuit: ecran.dataset.mode === "sombre",
      };
      for (const c of [fond, vivant]) {
        c.width = plan.W;
        c.height = c === fond ? plan.H : Math.min(plan.H, plan.sol + 40);
        c.style.width = `${c.width * S}px`;
        c.style.height = `${c.height * S}px`;
      }
      peindreLeFond(fond.getContext("2d")!, plan);
      peindreLeVivant(vivant.getContext("2d")!, plan, temps, clan);
    };
    const boucle = (ms: number): void => {
      image = 0;
      if (arrete()) return;
      image = requestAnimationFrame(boucle);
      if (ms - dernier < 80 || !plan) return;
      temps += Math.min(0.2, (ms - dernier) / 1000);
      dernier = ms;
      peindreLeVivant(vivant.getContext("2d")!, plan, temps, clan);
    };
    const reprendre = (): void => {
      if (!image && !arrete()) image = requestAnimationFrame(boucle);
    };
    const taille = new ResizeObserver(mesurer);
    taille.observe(lb);
    const suivre = (): void => lb.querySelectorAll(".lb-heros, .lb-gauche > *, .lb-rubans").forEach((e) => taille.observe(e));
    suivre();
    // Une plaque de nouveauté fermée remonte le hall : le décor suit.
    const plaques = document.querySelector("[data-plaques]");
    if (plaques) taille.observe(plaques);
    // Les quêtes arrivent après leurs lectures, et s'en vont une fois faites : la place du clan se remesure.
    const gauche = lb.querySelector(".lb-gauche");
    const quetes = new MutationObserver(() => {
      suivre();
      mesurer();
    });
    if (gauche) quetes.observe(gauche, { childList: true });
    addEventListener("resize", mesurer);
    // Le thème change les couleurs ; le bouton pause relâché relance la boucle.
    let mode = document.documentElement.dataset.mode;
    const racine = new MutationObserver(() => {
      if (mode !== document.documentElement.dataset.mode) {
        mode = document.documentElement.dataset.mode;
        mesurer();
      }
      reprendre();
    });
    racine.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-mode"] });
    mesurer();
    reprendre();
    return () => {
      cancelAnimationFrame(image);
      taille.disconnect();
      racine.disconnect();
      quetes.disconnect();
      removeEventListener("resize", mesurer);
    };
  }, [cle]);
  return (
    <div ref={boite} class="lb-decor" aria-hidden="true">
      <canvas width={1} height={1} />
      <canvas width={1} height={1} />
    </div>
  );
}

/** Un dessin du décor peint une fois : l'estrade, la hampe de l'étendard. */
function Dessin({ classe, taille, peindre }: { classe: string; taille: { L: number; H: number }; peindre: (x: CanvasRenderingContext2D) => void }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const x = toile.current?.getContext("2d");
    if (x) peindre(x);
  }, [peindre]);
  return <canvas ref={toile} class={classe} width={taille.L} height={taille.H} aria-hidden="true" />;
}

/** Le pseudo en lettres du jeu, plus petites quand il est long ; trop long, ou avec un signe que la frappée n'a pas : l'écriture du site. */
function Pseudo({ nom }: { nom: string }) {
  const t = enCapitales(nom);
  const p = Math.min(3, Math.floor((230 / largeurFrappee(t)) * 2) / 2);
  if (p < 1.5 || ![...t].every((c) => c === " " || SIGNES_FRAPPES.has(c))) return <span class={nom.length > 14 ? "lb-pseudo lb-pseudo-long" : "lb-pseudo"}>{nom}</span>;
  return (
    <span style={`--jeu-p:${p}px`}>
      <Px t={nom} couleur="creme" relief="cerne" dit={nom} />
    </span>
  );
}

/** Le Gaulois du joueur, sur son estrade ; tout son carré mène au vestiaire. */
export function HerosDuLobby({ children, nom, onSelect }: { children: ComponentChildren; nom: string | null; onSelect: () => void }) {
  return (
    <div class="lb-heros" data-partie="gaulois">
      <Dessin classe="lb-estrade" taille={ESTRADE} peindre={peindreLEstrade} />
      <Dessin classe="lb-hampe" taille={HAMPE} peindre={peindreLaHampe} />
      {children}
      <span class="lb-plaque">
        {nom && (
          <span class="lb-nom">
            <Pseudo nom={nom} />
          </span>
        )}
        <span class="jeu-btn jeu-n9 lb-vestiaire" aria-hidden="true">
          <Px t="Vestiaire" couleur="encre" muet />
        </span>
      </span>
      <button type="button" class="lb-heros-ouvrir" onClick={(e) => ouvrirDepuis(e, onSelect)} data-testid="ma-carte-habiller">
        <span class="sr-only">Le vestiaire : habiller mon Gaulois</span>
      </button>
    </div>
  );
}
