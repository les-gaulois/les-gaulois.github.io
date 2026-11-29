import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { casino as appels } from "../../../lib/compte/api";
import { ChampDeCourses, ENCRES_DES_PLAQUES, H, TONS_DES_COULOIRS, motsDesParis, dossard, fanionDeLaCorde, filDeLaCorde, mesuresDeLaScene, chanceDuCouloir, detailDuCouloir, placeSurLaCorde, plaqueDOr, portraitDuFamilier, type FamilierQuiCourt } from "../../../lib/jeu/casino-course";
import { SONS, cor } from "../../../lib/jeu/casino-sons";
import { poseToile } from "../../../lib/jeu/casino-toile";
import { nombreEcrit } from "../../../lib/jeu/ecriture";
import { SON_CHANGE, sonVoulu } from "../../../lib/jeu/sons";
import { COULOIRS, TOTAL_DES_PARTS, couloirsDesMises } from "../../../lib/village/casino/course";
import type { CoupDeLaCourse, MisesDeLaCourse } from "../../../lib/village/contrat-casino";
import { Etiquette } from "../../jeu/Pixels";
import { anime, montrer, sansMouvement, useJour, useLargeurDuJeu } from "./commun";
import { useCasino } from "./contexte";
import { PanneauDuCroupier, useCroupier } from "./Croupier";
import { FABRIQUE_DE_LA_PAGE, urlDeLaToile } from "./images";
import { Bouton, JetonPose, Mots, Peinture, Pic } from "./Pieces";
import { Pupitre, usePupitre, type Mises } from "./Pupitre";

/**
 * La course des familiers (maquette « Le Palais d'or » de Claude Fable 5.2, validée par le pilote le 22 novembre 2026, portée
 * telle quelle) : six vrais familiers du site, une plaque d'or par couloir avec sa cote. Depuis la maquette du 28 novembre
 * 2026, des jetons sur un ou plusieurs couloirs dans la même course, 200 au plus en tout. Un tour : le pupitre engage les
 * paris, le serveur prend la mise et tire le couloir gagnant sans regarder les paris (`jouer_course`), puis la course est
 * écrite pour ce gagnant et la caméra suit le meneur jusqu'à la tribune d'or ; le croupier commente, la plaque dit le
 * résultat, le casino rend le gain. Dessins, course et sons : `src/lib/jeu/casino-course.ts`.
 */

const REPOS: [string, string] = ["Faites vos jeux", "Un ou plusieurs couloirs, vos jetons"];

/** Ce qui reste sur les plaques après une course : la mise, le couloir gagnant, et si les jetons sont partis. */
interface ApresLaCourse {
  mises: Mises;
  gagnant: number;
  tousPartis: boolean;
}
/** L'annonce de l'arrivée, sur la scène. */
interface Annonce {
  gagnant: number;
  voies: number[];
  /** Tout ce qui a été misé sur la course, tous couloirs. */
  mise: number;
  rendu: number;
  fois: number;
  familier: FamilierQuiCourt | null;
}

/** « 2 et 5 », « 1, 3 et 6 » : des couloirs en mots, pour l'annonce. */
const couloirsEnMots = (voies: readonly number[]): string => {
  const n = voies.map((v) => String(v + 1));
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} et ${n[n.length - 1]}` : (n[0] ?? "");
};
/** Ce que dit le carton de l'arrivée : le pari qui paie, ou ceux qui sont perdus. */
function motsDeLArrivee(a: Annonce): string {
  if (a.rendu > 0 && a.voies.length > 1)
    return `Votre pari sur le couloir ${a.gagnant + 1} paie ${a.fois} fois sa mise${a.rendu < a.mise ? ` : ${nombreEcrit(a.rendu)} rendus sur ${nombreEcrit(a.mise)} misés` : ""}.`;
  if (a.rendu > 0) return `Votre pari paie ${a.fois} fois la mise.`;
  return a.voies.length > 1 ? `Vos paris sur les couloirs ${couloirsEnMots(a.voies)} sont perdus.` : `Votre pari sur le couloir ${couloirsEnMots(a.voies)} est perdu.`;
}

export default function LaCourse() {
  const casino = useCasino();
  const crou = useCroupier("course");
  const pup = usePupitre({ surRefus: (titre, sous) => crou.dit(titre, sous) });
  const racine = useRef<HTMLDivElement>(null);
  const salle = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const corde = useRef<HTMLDivElement>(null);
  const fin = useRef<HTMLCanvasElement>(null);
  const pions = useRef<(HTMLCanvasElement | null)[]>([]);
  const W = useLargeurDuJeu(racine);
  const jour = useJour();

  const [coureurs, setCoureurs] = useState<FamilierQuiCourt[]>([]);
  const [joue, setJoue] = useState(false);
  const [voies, setVoies] = useState<number[]>([]);
  const [apres, setApres] = useState<ApresLaCourse | null>(null);
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const [fondu, setFondu] = useState(false);

  /* --- Le champ de courses, ses gestes, la seule boucle --- */
  // Les gestes du moment, lus par le champ (créé une fois) et par les minuteries.
  const gestes = useRef<{ arrivee: () => void; commente: (titre: string, sous: string) => void }>({ arrivee: () => undefined, commente: () => undefined });
  const champ = useRef<ChampDeCourses | null>(null);
  champ.current ??= new ChampDeCourses(FABRIQUE_DE_LA_PAGE, { arrivee: () => gestes.current.arrivee(), commente: (t, s) => gestes.current.commente(t, s) }, { sansMouvement });
  const etat = useRef({ total: 0, mises: {} as Mises, attente: false, fondu: false, departVoulu: false, monte: true, voies: [] as number[], enRoute: false, avant: 0, repos: 0, stop: () => undefined as void });
  etat.current.total = pup.total;
  etat.current.mises = pup.mises;
  const enCours = useRef<{ coup: CoupDeLaCourse; mises: Mises; total: number } | null>(null);

  const dessiner = (): void => {
    const g = toile.current?.getContext("2d");
    if (g) champ.current!.dessiner(g);
  };
  /** La corde : où en est chaque couloir, du départ à l'arrivée ; les pions des paris sont d'or et passent devant. */
  const majDeLaCorde = (): void => {
    const el = corde.current;
    const ch = champ.current!;
    if (!el) return;
    const large = el.clientWidth - 26 - 16;
    const ordre = [...ch.coureurs].sort((a, b) => a.part - b.part);
    for (const c of ch.coureurs) {
      const pion = pions.current[c.voie];
      if (!pion) continue;
      const mien = ch.voies.includes(c.voie);
      const cle = (mien ? "or" : "") + c.voie;
      if (pion.dataset["d"] !== cle) {
        pion.dataset["d"] = cle;
        poseToile(pion, dossard(c.voie, mien));
      }
      pion.style.transform = `translateX(${placeSurLaCorde(c.part, large)}px)`;
      pion.style.zIndex = String(1 + ordre.indexOf(c) + (mien ? 10 : 0));
    }
  };
  const lancerLaBoucle = (): void => {
    const ch = champ.current!;
    const b = etat.current;
    if (sansMouvement()) {
      dessiner();
      return;
    }
    if (b.enRoute) return;
    b.enRoute = true;
    b.avant = performance.now();
    b.stop = anime((maintenant) => {
      if (!b.monte) {
        b.enRoute = false;
        return false;
      }
      if (sansMouvement() || document.hidden) {
        b.enRoute = false;
        if (sansMouvement()) ch.figer();
        dessiner();
        majDeLaCorde();
        return false;
      }
      const dt = Math.min(0.05, (maintenant - b.avant) / 1000 || 0);
      b.avant = maintenant;
      // Lente au repos (14 images par seconde : les nuages, la tribune qui se balance), vive pendant la course.
      const vif = ch.vif();
      b.repos += dt;
      if (vif || b.repos >= 1 / 14) {
        ch.pas(vif ? dt : b.repos);
        b.repos = 0;
        dessiner();
        if (vif) majDeLaCorde();
      }
    });
  };

  /* --- Une nouvelle course : six familiers, les paris ouverts --- */
  const nouvelleCourse = (premiere: boolean): void => {
    const ch = champ.current!;
    ch.finDesSons();
    ch.phase = "paris";
    ch.voies = [];
    ch.vraiGain = null;
    etat.current.voies = [];
    setVoies([]);
    setAnnonce(null);
    setApres(null);
    setJoue(false);
    if (!premiere) {
      crou.efface();
      crou.dit(...REPOS);
    }
    const poser = (): void => {
      if (!etat.current.monte) return;
      ch.nouvelleCourse();
      ch.voies = etat.current.voies;
      setCoureurs(ch.coureurs.map((c) => c.f));
      etat.current.fondu = false;
      setFondu(false);
      majDeLaCorde();
      dessiner();
      lancerLaBoucle();
      // Les paris du moment : des jetons ont pu tomber pendant le fondu.
      if (!premiere && etat.current.voies.length) crou.dit(...motsDesParis(etat.current.mises));
      if (etat.current.departVoulu) {
        etat.current.departVoulu = false;
        void depart();
      }
    };
    if (premiere || sansMouvement()) return poser();
    etat.current.fondu = true;
    setFondu(true);
    setTimeout(poser, 360);
  };

  // La scène à la largeur de sa boîte, en points entiers (2 pixels par point), au thème du jour.
  useLayoutEffect(() => {
    const el = scene.current;
    const cv = toile.current;
    if (!el || !cv || W < 120) return;
    const ch = champ.current!;
    const { W: w } = mesuresDeLaScene(el.clientWidth);
    ch.mesurer(w, jour);
    cv.width = w;
    cv.height = H;
    cv.style.width = w * 2 + "px";
    cv.style.height = H * 2 + "px";
    if (!ch.coureurs.length) nouvelleCourse(true);
    majDeLaCorde();
    dessiner();
  }, [W, jour]);

  // Les pièces d'or des plaques et de la corde, une fois.
  useLayoutEffect(() => {
    const el = racine.current;
    if (!el) return;
    el.style.setProperty("--course-encre", ENCRES_DES_PLAQUES.encre);
    el.style.setProperty("--course-encre-douce", ENCRES_DES_PLAQUES.douce);
    el.style.setProperty("--course-plaque", urlDeLaToile(plaqueDOr(0)));
    el.style.setProperty("--course-plaque-s", urlDeLaToile(plaqueDOr(1)));
    el.style.setProperty("--course-plaque-m", urlDeLaToile(plaqueDOr(2)));
    el.style.setProperty("--course-fil", urlDeLaToile(filDeLaCorde()));
    if (fin.current) poseToile(fin.current, fanionDeLaCorde());
  }, []);

  useEffect(() => {
    crou.dit(...REPOS);
    // La pause, le mouvement réduit, l'onglet caché : la boucle s'arrête, puis reprend ; le son coupé fait taire la tribune.
    const reglage = (): void => {
      if (sansMouvement()) {
        champ.current!.figer();
        dessiner();
        majDeLaCorde();
      } else lancerLaBoucle();
    };
    const obs = new MutationObserver(reglage);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener("change", reglage);
    const visible = (): void => {
      if (!document.hidden) lancerLaBoucle();
    };
    document.addEventListener("visibilitychange", visible);
    const son = (): void => {
      if (!sonVoulu()) champ.current!.finDesSons();
    };
    window.addEventListener(SON_CHANGE, son);
    return () => {
      // On quitte la course en plein tour : le tour se finit sans mouvement (la bourse reçoit son solde, la partie s'inscrit).
      const b = etat.current;
      b.monte = false;
      b.stop();
      obs.disconnect();
      mq.removeEventListener("change", reglage);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener(SON_CHANGE, son);
      champ.current!.finDesSons();
      const e = enCours.current;
      enCours.current = null;
      if (e) casino.finDeTour({ coup: e.coup, muet: true });
    };
  }, []);

  /* --- Les mises : un ou plusieurs couloirs par course ; miser après une course en ouvre une nouvelle --- */
  useEffect(() => {
    const ch = champ.current!;
    if (ch.phase !== "paris") {
      if (!pup.total || pup.ferme || ch.phase === "depart" || ch.phase === "course") return;
      nouvelleCourse(false);
    }
    const v = couloirsDesMises(pup.mises);
    etat.current.voies = v;
    ch.voies = v;
    setVoies(v);
    if (v.length && !etat.current.fondu) crou.dit(...motsDesParis(pup.mises));
    else if (!v.length) crou.dit(...REPOS);
    majDeLaCorde();
    dessiner();
  }, [pup.mises]);

  const surPlaque = (v: number): void => {
    const ch = champ.current!;
    if (ch.phase === "depart" || ch.phase === "course" || etat.current.attente) return;
    // Plusieurs couloirs par course : le jeton s'ajoute à ce couloir, 200 au plus en tout (le pupitre refuse au-delà).
    pup.poser(`c${v}`);
  };

  /* --- Une course : le serveur tire d'abord, la course ne fait que le montrer --- */
  async function depart(): Promise<void> {
    const ch = champ.current!;
    const b = etat.current;
    if (ch.phase !== "paris" || b.attente) return;
    if (b.fondu) {
      b.departVoulu = true;
      return;
    }
    b.attente = true;
    const pris = await pup.engager((mises) => appels.course(mises as MisesDeLaCourse));
    b.attente = false;
    if (!pris.ok) return;
    const coup = pris.valeur;
    // La course a été quittée pendant que le serveur répondait : le tour se finit sans un son ni un mouvement.
    if (!b.monte) {
      casino.finDeTour({ coup, muet: true });
      return;
    }
    casino.prendreLaMise(coup);
    enCours.current = { coup, mises: pris.mises, total: pris.total };
    ch.voies = couloirsDesMises(pris.mises);
    // La tribune n'exulte que pour un vrai gain : plus que la mise (un couloir gagnant qui rend moins ne la fait pas crier).
    ch.vraiGain = coup.rendu > pris.total;
    ch.depart(coup.gagnant);
    setJoue(true);
    crou.dit("Ils partent", "Rien ne va plus");
    crou.visage("Lance");
    if (W < 1240) montrer(salle.current);
    if (sansMouvement()) {
      setTimeout(() => {
        ch.finirDUnCoup();
        dessiner();
        majDeLaCorde();
      }, 350);
      return;
    }
    cor([98, 146.83], 0, 1.25, 0.06);
    lancerLaBoucle();
  }

  /** Le gagnant passe la ligne : la plaque, l'annonce, le gain rendu par le casino. */
  gestes.current.arrivee = (): void => {
    const e = enCours.current;
    if (!e) return;
    enCours.current = null;
    const ch = champ.current!;
    const { coup, mises, total } = e;
    const g = coup.gagnant;
    const fois = COULOIRS[g]?.fois ?? 0;
    // Avec plusieurs couloirs, le couloir gagnant peut rendre moins que tout ce qui a été misé : ce n'est pas un gain, la
    // lueur et la pluie ne viennent que pour un vrai gain.
    const paye = coup.rendu > 0;
    const gain = coup.rendu > total;
    const calme = sansMouvement();
    const grand = gain && fois >= 8;
    crou.dit(`Couloir ${g + 1} gagne`, !paye ? "Rien cette fois" : gain ? `Rendu : ${nombreEcrit(coup.rendu)} statères` : `Rendu : ${nombreEcrit(coup.rendu)} sur ${nombreEcrit(total)} misés`);
    crou.resultat({ signe: String(g + 1), ton: TONS_DES_COULOIRS[g]?.plaque ?? "feutre", rendu: coup.rendu, mise: total });
    setAnnonce({ gagnant: g, voies: couloirsDesMises(mises), mise: total, rendu: coup.rendu, fois, familier: ch.coureurs[g]?.f ?? null });
    setApres({ mises, gagnant: g, tousPartis: false });
    // La fin du tour : la barre reçoit le solde, le son et le visage suivent ; la pluie lente pour 8 fois la mise et plus.
    if (!calme && !grand) {
      cor([146.83], 0, 0.32, 0.03);
      cor([220], 0.26, 0.3, 0.03);
      cor([146.83, 293.66], 0.52, 0.8, 0.028);
    }
    casino.finDeTour({ coup, grand, croupier: crou, scene: scene.current });
    if (gain && !calme) ch.allumer(grand);
    setTimeout(() => setApres((a) => (a && a.gagnant === g ? { ...a, tousPartis: true } : a)), 2600);
    pup.finir();
  };
  gestes.current.commente = (titre: string, sous: string): void => crou.dit(titre, sous);

  /* --- Ce qu'on voit sur les plaques --- */
  const rangee = W >= 1500;
  const cote = rangee || W < 500 ? 80 : 96;
  const portraits = useMemo(() => coureurs.map((f) => portraitDuFamilier(f, cote)), [coureurs, cote]);
  const dossards = useMemo(() => COULOIRS.map((_, v) => dossard(v)), []);
  const vignette = useMemo(() => (annonce?.familier ? portraitDuFamilier(annonce.familier, 56) : null), [annonce]);
  const surLaPlaque = (id: string): { montant: number; part: boolean; nouveau: number } => {
    if (pup.total > 0) return { montant: pup.mises[id] ?? 0, part: false, nouveau: pup.dernier?.id === id ? pup.dernier.fois : 0 };
    if (apres) return { montant: apres.mises[id] ?? 0, part: apres.tousPartis || id !== `c${apres.gagnant}`, nouveau: 0 };
    return { montant: 0, part: false, nouveau: 0 };
  };
  const pencher = (e: PointerEvent): void => {
    if (sansMouvement() || e.pointerType === "touch") return;
    const b = e.currentTarget as HTMLElement;
    const q = b.getBoundingClientRect();
    b.style.setProperty("--ry", (((e.clientX - q.left) / q.width - 0.5) * 12).toFixed(1));
    b.style.setProperty("--rx", ((0.5 - (e.clientY - q.top) / q.height) * 10).toFixed(1));
  };
  const redresser = (e: PointerEvent): void => {
    const b = e.currentTarget as HTMLElement;
    b.style.setProperty("--rx", "0");
    b.style.setProperty("--ry", "0");
  };

  return (
    <div class="cas-jeu course-jeu" ref={racine}>
      <div class="course-salle" ref={salle}>
        <section class="course-champ" aria-label="Le champ de courses">
          <div class={`course-scene cas-cadre ${fondu ? "course-fondu" : ""}`} ref={scene}>
            <canvas ref={toile} class="course-toile" role="img" aria-label="Le champ de courses : six familiers sur six couloirs" />
            {annonce && (
              <div class={`course-annonce ${sansMouvement() ? "" : "course-arrive"}`}>
                <span class="jeu-ruban cas-ruban jeu-n9">
                  <Mots t={`Couloir ${annonce.gagnant + 1} gagne`} couleur="creme" relief="cerne" muet />
                </span>
                <div class="course-carton jeu-n9">
                  <span class="course-vignette">
                    <Peinture toile={vignette} />
                  </span>
                  <span class="course-carton-mots">
                    <Mots t={annonce.familier?.nom ?? `Couloir ${annonce.gagnant + 1}`} couleur="encre" plie dit={annonce.familier?.nom} />
                    <Mots t={motsDeLArrivee(annonce)} couleur="encre" plie classe="course-carton-ligne" />
                  </span>
                </div>
                {annonce.rendu > 0 && (
                  <div class="course-saut">
                    <Etiquette t={annonce.rendu > annonce.mise ? `+${nombreEcrit(annonce.rendu)}` : nombreEcrit(annonce.rendu)} ton={annonce.rendu > annonce.mise ? "or" : "bleu"} />
                  </div>
                )}
                <Bouton
                  ton="bordeaux"
                  icone="rejouer"
                  mot="Nouvelle course"
                  nom="Nouvelle course"
                  classe="course-encore"
                  onClick={() => {
                    const ch = champ.current!;
                    if (ch.phase !== "fini" && ch.phase !== "repos") return;
                    nouvelleCourse(false);
                    racine.current?.querySelector<HTMLElement>(".course-plaque")?.focus({ preventScroll: true });
                  }}
                />
              </div>
            )}
          </div>
          <div class="course-corde" ref={corde} aria-hidden="true">
            <i class="course-fil" />
            <canvas class="course-fin" ref={fin} />
            {COULOIRS.map((_, v) => (
              <canvas key={v} class="course-pion" ref={(el) => void (pions.current[v] = el)} />
            ))}
          </div>
        </section>
        <div class="cas-tapis course-tapis" role="group" aria-label="Les six couloirs : poser des jetons sur un ou plusieurs">
          <div class={`course-plaques ${joue ? "course-joue" : ""} ${rangee ? "course-rangee" : ""}`}>
            {COULOIRS.map((r, v) => {
              const f = coureurs[v];
              const id = `c${v}`;
              const s = surLaPlaque(id);
              const sorti = apres?.gagnant === v;
              return (
                <button
                  key={id}
                  class={`course-plaque jeu-n9 cas-halo ${sorti ? "cas-sorti" : ""}`}
                  type="button"
                  aria-pressed={voies.includes(v)}
                  title={f ? `${f.nom} : paie ${r.fois} fois la mise, mise comprise` : undefined}
                  onClick={() => surPlaque(v)}
                  onPointerMove={pencher}
                  onPointerLeave={redresser}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "touch" && !joue) SONS.survol();
                  }}
                >
                  <Peinture toile={dossards[v]!} classe="course-dossard" />
                  <span class="course-portrait" aria-hidden="true">
                    <Peinture toile={portraits[v] ?? null} />
                  </span>
                  <span class="course-texte">
                    {/* Le nom lu vient de ce que la plaque écrit, complété pour les lecteurs d'écran (`nomDuCouloir`). */}
                    <span class="course-nom">{f ? <Mots t={f.nom} couleur="encre" plie dit={f.nom} /> : null}</span>
                    <span class="sr-only">{f ? `, ${detailDuCouloir(v, f.rarete)} ` : `${detailDuCouloir(v, null)} `}</span>
                    <span class="course-fois">
                      <Mots t={`${r.fois} fois`} couleur="encre" muet />
                    </span>
                    <span class="course-chance">
                      <Mots t={chanceDuCouloir(v)} couleur="encre" plie dit={chanceDuCouloir(v)} />
                    </span>
                    {s.montant ? <span class="sr-only">{`. Misé : ${s.montant} statères.`}</span> : null}
                  </span>
                  {s.montant ? <JetonPose montant={s.montant} nouveau={s.nouveau} part={s.part} /> : null}
                </button>
              );
            })}
          </div>
        </div>
        <PanneauDuCroupier croupier={crou} classe="course-croupier" />
        <Pupitre pupitre={pup} action="Départ" iconeAction="depart" nomAction="Donner le départ" surAction={() => void depart()} classe="course-pupitre" />
      </div>
      <details class="cas-pli cas-panneau jeu-n9 course-regles">
        <summary>
          <Pic nom="livre" />
          <Mots t="Les règles" />
          <span class="cas-chev">
            <Pic nom="chevron" />
          </span>
        </summary>
        <ul>
          <li>Six familiers courent. Posez vos jetons sur un ou plusieurs couloirs, 200 statères au plus en tout.</li>
          {COULOIRS.map((r, v) => (
            <li key={v}>
              Couloir {v + 1} : paie {r.fois} fois la mise, gagne une fois sur {TOTAL_DES_PARTS / r.parts}.
            </li>
          ))}
          <li>Les gains comptent la mise. Seul le premier compte : les autres places ne paient pas. Avec plusieurs couloirs, seul celui du gagnant paie ; les jetons des autres sont perdus.</li>
          <li>La rareté d'un familier ne change rien à ses chances : seul son couloir compte.</li>
          <li>200 statères au plus sur la table. Jetons de 10, 20, 50, 100 et 200.</li>
          <li>Le serveur tire le gagnant avant le départ ; la course ne fait que le montrer. Elle rend en moyenne exactement la mise.</li>
        </ul>
      </details>
    </div>
  );
}
