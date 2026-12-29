import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, casino as appels } from "../../../lib/compte/api";
import type { Visage } from "../../../lib/jeu/casino-dessins";
import {
  ARGENT,
  BOIS,
  FER,
  RANGS_PAR_TABLE,
  SONS_DE_LA_PALISSADE,
  SceneDeLaPalissade,
  bourseDesLachers,
  chancesDuRangDeLaTable,
  chancesEnMots,
  coupesEnMots,
  dixiemesDe,
  enPhrase,
  feteDuRang,
  lacherPermis,
  mesurerLaPalissade,
  placesDesLachers,
  rangDu,
  resteDesLachers,
  type DixiemesDUneCoupe,
  type Volee,
} from "../../../lib/jeu/casino-palissade";
import { SONS } from "../../../lib/jeu/casino-sons";
import { JETONS, caseGemme, jeton, type ValeurDeJeton } from "../../../lib/jeu/casino-toile";
import { nombreEcrit } from "../../../lib/jeu/ecriture";
import type { CoupDeLaPalissade, TableDeLaPalissade } from "../../../lib/village/contrat-casino";
import { etatDuPlafond, motsDuRefus, refusDuJeton, secondesAvantLaMinute } from "../../../lib/village/ecran-casino";
import { anime, annoncerLeSolde, montrer, sansMouvement, useJour, useHauteurDuJeu, useLargeurDuJeu } from "./commun";
import { useCasino } from "./contexte";
import { PanneauDuCroupier, useCroupier, type TonDeLaPlaque } from "./Croupier";
import { FABRIQUE_DE_LA_PAGE, urlDeLaToile } from "./images";
import { Bouton, Mots, Peinture, Pic } from "./Pieces";
import { LigneDuPlafond } from "./Plafond";

/**
 * La palissade (maquette « Le Palais d'or » de Claude Fable 5.2, validée par le pilote le 22 novembre 2026, portée telle
 * quelle) : un statère d'or lâché du haut tombe de pieu en pieu jusqu'à l'une des neuf coupes. Un lâcher : le serveur prend
 * le jeton et tire le chemin (`jouer_palissade`), puis la chute le suit, rebond après rebond, et le casino rend ce que paie
 * la coupe. Plusieurs statères peuvent tomber à la suite : ce qui tombe compte « sur la table », 200 au plus. Dessins, chute
 * et sons : `src/lib/jeu/casino-palissade.ts`.
 *
 * Deux tables (maquette du 28 novembre 2026) : la sage, celle de toujours, et l'ardente (50 fois aux bords, rien aux trois
 * coupes du milieu), à choisir avant de lâcher. Le panneau et « Les coupes » montrent la table choisie ; un statère déjà en
 * train de tomber garde celle de son lâcher (`coup.table`).
 */

const REPOS: [string, string] = ["Lâchez un statère", "Choisissez un jeton, puis lâchez-le"];
const NOMS_DES_TABLES: Readonly<Record<TableDeLaPalissade, string>> = { sage: "sage", ardente: "ardente" };
const aideDeLaScene = (table: TableDeLaPalissade): string =>
  `La palissade, table ${NOMS_DES_TABLES[table]} : huit rangées de pieux à tête d'or au-dessus de neuf coupes. De gauche à droite, elles paient ${coupesEnMots(table)}.`;
/** Ce que dit chaque bouton de table aux lecteurs d'écran (son mot visible compris). */
const DETAILS_DES_TABLES: Readonly<Record<TableDeLaPalissade, string>> = {
  sage: "Table sage : de 19 fois la mise au cinquième, le plus souvent un peu de la mise rendue",
  ardente: "Table ardente : 50 fois la mise aux bords, rien aux trois coupes du milieu",
};

/** La plaque d'un rang : sa pierre, son chiffre (les plaques d'argent, de bois et de fer sont peintes par l'écran, `--pal-s-*`). */
function Gemme({ d, classe = "" }: { d: DixiemesDUneCoupe; classe?: string }) {
  const r = rangDu(d);
  return (
    <span class={`cas-gemme cas-${r.cle} jeu-n9 ${classe}`} aria-hidden="true">
      <Mots t={r.signe} couleur="creme" muet />
    </span>
  );
}

export default function LaPalissade() {
  const casino = useCasino();
  const crou = useCroupier("palissade");
  const racine = useRef<HTMLDivElement>(null);
  const salle = useRef<HTMLDivElement>(null);
  const sceneEl = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const pupitre = useRef<HTMLDivElement>(null);
  const place = useHauteurDuJeu();
  // Le panneau tient dans la hauteur de la salle : il est à peine plus haut que large, et prend la moitié de la table.
  const W = Math.min(useLargeurDuJeu(racine), Math.max(760, Math.floor(place / 0.56)));
  const jour = useJour();
  const { limites } = casino;

  const [mise, setMise] = useState<ValeurDeJeton>(10);
  const [table, setTable] = useState<TableDeLaPalissade>("sage");
  const [enVol, setEnVol] = useState(0);
  const [gagne, setGagne] = useState(false);
  const [derniere, setDerniere] = useState<DixiemesDUneCoupe | null>(null);
  // Vos lâchers : les dernières coupes de ce compte, lues au serveur, puis celles de cette visite.
  const [laches, setLaches] = useState<DixiemesDUneCoupe[]>(() =>
    casino.etat.parties
      .map((p) => (p.resume.jeu === "palissade" && Number.isInteger(p.resume.coupe) && p.resume.coupe >= 0 && p.resume.coupe <= 8 ? dixiemesDe(p.resume.coupe, p.resume.table === "ardente" ? "ardente" : "sage") : null))
      .filter((d): d is DixiemesDUneCoupe => d !== null)
      .slice(0, 10),
  );
  const [rayon, setRayon] = useState(13);

  /** Ce qui tombe : les coups du serveur pas encore arrivés dans leur coupe, le dernier coup, ce qui est en train de tomber. */
  const etat = useRef({
    attente: false,
    dernierLacher: 0,
    /** Les heures des lâchers envoyés dans la dernière minute (la cadence du serveur, `lacherPermis`). */
    heures: [] as number[],
    monte: true,
    actif: false,
    stop: () => undefined as void,
    enRoute: [] as CoupDeLaPalissade[],
    /** Une relecture du casino attend que le dernier statère soit tombé. */
    relireApres: false,
    dernier: null as CoupDeLaPalissade | null,
    enVol: 0,
    mise: 10 as ValeurDeJeton,
    table: "sage" as TableDeLaPalissade,
    retourVisage: 0 as ReturnType<typeof setTimeout> | 0,
  });
  etat.current.mise = mise;
  etat.current.table = table;
  // Les gestes du moment, lus par la scène (créée une fois) et par les minuteries.
  const gestes = useRef<{ rendre: (v: Volee<CoupDeLaPalissade>) => number }>({ rendre: () => 0 });
  const scene = useRef<SceneDeLaPalissade<CoupDeLaPalissade> | null>(null);
  scene.current ??= new SceneDeLaPalissade<CoupDeLaPalissade>(Math.max(W, 310), FABRIQUE_DE_LA_PAGE, (v) => gestes.current.rendre(v), { sansMouvement });

  const dessiner = (): void => {
    const g = toile.current?.getContext("2d");
    if (g) scene.current!.dessiner(g);
  };
  /** Réveille la boucle : elle tourne tant que quelque chose bouge, puis s'arrête d'elle-même. */
  const reveiller = (): void => {
    const b = etat.current;
    if (b.actif) return;
    b.actif = true;
    let avant = 0;
    b.stop = anime((t) => {
      if (!b.monte) {
        b.actif = false;
        return false;
      }
      const dt = avant ? Math.min(0.05, (t - avant) / 1000) : 0.016;
      avant = t;
      const encore = scene.current!.pas(dt);
      dessiner();
      if (!encore) {
        b.actif = false;
        return false;
      }
    });
  };
  /** Le visage du croupier (son médaillon et son corps dans la scène), qui revient au repos tout seul. */
  const visage = (v: Visage, duree = 2600): void => {
    const b = etat.current;
    scene.current!.visage(v);
    crou.visage(v);
    if (!b.actif) dessiner();
    if (b.retourVisage) clearTimeout(b.retourVisage);
    b.retourVisage = setTimeout(() => {
      if (!b.monte) return;
      scene.current!.visage("");
      crou.visage("");
      if (!b.actif) dessiner();
    }, duree);
  };
  const refus = (titre: string, sous: string): void => {
    crou.dit(titre, sous);
    SONS.refus();
  };

  /* --- La scène à la largeur de la table, au thème du jour, à la table choisie ; les plaques d'argent, de bois et de fer --- */
  const places = W >= 120 ? placesDesLachers(W, mesurerLaPalissade(W).BW * 2) : 10;
  useLayoutEffect(() => {
    const cv = toile.current;
    if (!cv || W < 120) return;
    const sc = scene.current!;
    sc.preparer(W, jour, table);
    const G = sc.G;
    cv.width = G.BW;
    cv.height = G.H;
    cv.style.width = G.BW * 2 + "px";
    cv.style.height = G.H * 2 + "px";
    salle.current?.style.setProperty("--dp", G.BW * 2 + "px");
    dessiner();
  }, [W, jour, table]);
  useLayoutEffect(() => {
    const el = racine.current;
    if (!el) return;
    el.style.setProperty("--pal-s-argent", urlDeLaToile(caseGemme(ARGENT, 0)));
    el.style.setProperty("--pal-s-bois", urlDeLaToile(caseGemme(BOIS, 0)));
    el.style.setProperty("--pal-s-fer", urlDeLaToile(caseGemme(FER, 0)));
  }, []);
  // Les jetons du pupitre, à sa largeur : 13 points de rayon, 11 quand cinq ne tiendraient pas.
  useEffect(() => {
    const el = pupitre.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setRayon(!el.clientWidth || el.clientWidth >= 330 ? 13 : 11));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const jetons = useMemo(() => JETONS.map((v) => jeton(v, rayon)), [rayon]);

  useEffect(() => {
    crou.dit(...REPOS);
    return () => {
      // On quitte la palissade pendant que des statères tombent : chacun se finit sans mouvement (la bourse reçoit son solde,
      // les parties s'inscrivent).
      const b = etat.current;
      b.monte = false;
      b.stop();
      if (b.retourVisage) clearTimeout(b.retourVisage);
      const dernier = b.dernier;
      for (const coup of b.enRoute.splice(0)) casino.finDeTour({ coup: dernier ? { ...coup, solde_apres: bourseDesLachers(dernier, b.enRoute), mise_du_jour: dernier.mise_du_jour, reste_du_jour: dernier.reste_du_jour } : coup, muet: true });
    };
  }, []);

  /* --- La fin d'un lâcher : le casino rend ce que paie la coupe, le croupier l'annonce --- */
  gestes.current.rendre = (v: Volee<CoupDeLaPalissade>): number => {
    const b = etat.current;
    const coup = v.coup;
    const i = b.enRoute.indexOf(coup);
    if (i < 0) return coup.rendu;
    b.enRoute.splice(i, 1);
    b.enVol -= coup.mise;
    if (b.relireApres && !b.enRoute.length) {
      b.relireApres = false;
      setTimeout(() => casino.relire(), 0);
    }
    setEnVol(b.enVol);
    // La coupe paie ce que dit la table du coup, même si l'écran en montre une autre depuis.
    const d = dixiemesDe(coup.coupe, coup.table);
    const rg = rangDu(d);
    const fete = feteDuRang(d);
    const dernier = b.dernier ?? coup;
    // La barre reçoit la bourse sans les gains des statères qui tombent encore ; le reste du jour est celui du dernier coup.
    const montre = { ...coup, solde_apres: bourseDesLachers(dernier, b.enRoute), mise_du_jour: dernier.mise_du_jour, reste_du_jour: dernier.reste_du_jour };
    // Le son du niveau vient du commun ; seuls le cor des 4 fois et les trois statères de la fois et demie sont d'ici.
    const niv = casino.finDeTour({ coup: montre, grand: fete === "grande", scene: fete === "grande" ? sceneEl.current : null, muet: fete === "belle" || fete === "petite" });
    crou.dit(rg.court, niv === "partiel" ? `Rendu : ${nombreEcrit(coup.rendu)} sur ${nombreEcrit(coup.mise)} lâchés` : `Rendu : ${nombreEcrit(coup.rendu)} statères`);
    // Les plaques d'argent, de bois et de fer du croupier sont celles de l'écran (`--pal-s-*`, posées sur la racine du jeu).
    crou.resultat({ signe: rg.signe, ton: rg.cle as TonDeLaPlaque, rendu: coup.rendu, mise: coup.mise });
    setLaches((l) => [d, ...l].slice(0, 10));
    setDerniere(d);
    if (fete === "grande") {
      visage("Bee", 6000);
      setGagne(true);
    } else if (fete === "belle") {
      SONS_DE_LA_PALISSADE.cor();
      visage("Joie", 3200);
      setGagne(true);
    } else if (fete === "petite") {
      SONS_DE_LA_PALISSADE.troisPieces();
      visage("Joie");
    } else visage(niv === "perdu" ? "Clin" : "", 1800);
    return coup.rendu;
  };

  /* --- Un lâcher : le serveur prend le jeton et tire le chemin, la chute le montre --- */
  async function lacher(): Promise<void> {
    const b = etat.current;
    const t = performance.now();
    if (b.attente || t - b.dernierLacher < 300) return;
    const m = b.mise;
    const t0 = b.table;
    if (b.enVol + m > limites.plafond) return refus(b.enVol ? "Un instant" : REPOS[0], `${limites.plafond} au plus sur la table`);
    // La table compte ce qui tombe ; la bourse et le reste du jour ont déjà perdu les jetons lâchés.
    const reste = resteDesLachers(limites.reste, b.dernier, b.enRoute.length);
    const r = refusDuJeton(0, m, { ...limites, reste });
    if (r) return refus(...motsDuRefus(r, { reste: reste ?? undefined, plafond: casino.etat.plafond ?? undefined }));
    // Pas plus de lâchers par minute que le serveur n'en accepte pour tout le site : rien n'est envoyé, rien n'est pris.
    b.heures = b.heures.filter((h) => t - h < 60_000);
    if (!lacherPermis(b.heures, t)) return refus(...motsDuRefus("rate_limited"));
    b.heures.push(t);
    b.attente = true;
    b.dernierLacher = t;
    let coup: CoupDeLaPalissade;
    try {
      coup = await appels.palissade(m, t0);
    } catch (err) {
      b.attente = false;
      const code = err instanceof ServerError ? err.code : "network";
      // Le plafond refusé, ou pas de réponse à temps (le lâcher a pu partir) : le casino relit son état, mais seulement quand
      // plus rien ne tombe, pour que la barre ne montre jamais un gain avant sa coupe.
      if (code === "casino_plafond" || code === "delai") {
        if (b.enRoute.length) b.relireApres = true;
        else casino.relire();
      }
      return refus(...motsDuRefus(code, { reste: reste ?? undefined, plafond: casino.etat.plafond ?? undefined, secondes: code === "rate_limited" ? secondesAvantLaMinute() : undefined }));
    }
    b.attente = false;
    // La palissade a été quittée pendant que le serveur répondait : le lâcher se finit sans un son ni un mouvement.
    if (!b.monte) {
      casino.finDeTour({ coup, muet: true });
      return;
    }
    const premier = b.enRoute.length === 0;
    b.enRoute.push(coup);
    b.dernier = coup;
    b.enVol += m;
    setEnVol(b.enVol);
    annoncerLeSolde(bourseDesLachers(coup, b.enRoute));
    if (premier && W < 760) montrer(salle.current);
    if (premier) crou.efface();
    setGagne(false);
    crou.dit("Le statère tombe", `${m} statères lâchés, table ${NOMS_DES_TABLES[coup.table]}`);
    visage("Lance", 700);
    // Pause ou mouvement réduit : le résultat est posé.
    if (sansMouvement()) {
      setTimeout(() => {
        if (!b.monte) return;
        scene.current!.poserUnStatere(coup.chemin, coup.coupe, m, coup, coup.table);
        dessiner();
      }, 350);
      return;
    }
    SONS_DE_LA_PALISSADE.lancer();
    scene.current!.lancer(coup.chemin, coup.coupe, m, coup, coup.table);
    reveiller();
  }

  // Le plafond du jour atteint : le pupitre s'éteint, la phrase le dit à côté des jetons (`LigneDuPlafond`).
  const eteint = etatDuPlafond(casino.etat)?.niveau === "atteint";
  return (
    <div class="cas-jeu pal-jeu" ref={racine}>
      <div class="pal-salle" ref={salle}>
        <section class="pal-cote" aria-label="Le panneau">
          <div class={`pal-scene ${gagne ? "pal-gagne" : ""}`} ref={sceneEl} role="img" aria-label={aideDeLaScene(table)} onClick={() => void lacher()}>
            <i class="pal-halo" />
            <canvas ref={toile} class="pal-toile" />
          </div>
          <div class="pal-laches">
            <Mots t="Vos lâchers" couleur="doux" />
            <span class="pal-liste" role="list" aria-label="Vos derniers lâchers">
              {laches.slice(0, places).map((d, i) => (
                <span key={`${i}-${d}`} role="listitem" aria-label={enPhrase(rangDu(d).mots)}>
                  <Gemme d={d} />
                </span>
              ))}
              {Array.from({ length: Math.max(0, places - Math.min(places, laches.length)) }, (_, i) => (
                <span key={`v${i}`} class="cas-gemme jeu-n9 pal-vide" aria-hidden="true" />
              ))}
            </span>
          </div>
        </section>
        <PanneauDuCroupier croupier={crou} classe="pal-croupier" />
        <div class={`cas-pupitre cas-panneau jeu-n9 pal-pupitre ${rayon === 11 ? "cas-pupitre-etroit" : ""} ${eteint ? "cas-pupitre-eteint" : ""}`} ref={pupitre}>
          <div class="cas-jetons" role="group" aria-label="Choisir un jeton">
            {JETONS.map((v, i) => (
              <button
                key={v}
                class="cas-jeton"
                type="button"
                aria-pressed={mise === v}
                aria-label={`Jeton de ${v} statères`}
                title={`Jeton de ${v}`}
                disabled={eteint}
                onClick={() => {
                  setMise(v);
                  SONS.jeton(i);
                }}
              >
                <Peinture toile={jetons[i]!} />
              </button>
            ))}
          </div>
          <LigneDuPlafond />
          <div class="cas-compte" title="Sur la table">
            <Pic nom="pile" classe="cas-compte-ic" />
            <span class="cas-total">
              <Mots t={`${enVol} sur ${limites.plafond}`} couleur="or" p={3} dit={`Sur la table : ${enVol} statères sur ${limites.plafond}`} />
            </span>
          </div>
          <div class="pal-tables" role="group" aria-label="Choisir la table">
            <Mots t="La table" couleur="doux" />
            <span class="pal-tables-choix">
              {(["sage", "ardente"] as const).map((t) => (
                <Bouton
                  key={t}
                  ton={table === t ? "or" : "bordeaux"}
                  mot={t === "sage" ? "Sage" : "Ardente"}
                  nom={DETAILS_DES_TABLES[t]}
                  classe="pal-table"
                  aria-pressed={table === t}
                  disabled={eteint}
                  onClick={() => {
                    if (table === t) return;
                    setTable(t);
                    setDerniere(null);
                    SONS.jeton(t === "sage" ? 1 : 3);
                    // Rien ne tombe : la plaque du dernier lâcher (d'une autre table) s'efface. Sinon, elle attend les statères en route.
                    if (!etat.current.enRoute.length) crou.efface();
                    crou.dit(t === "sage" ? "La table sage" : "La table ardente", t === "sage" ? "19 fois la mise aux bords" : "50 fois la mise aux bords, rien au milieu");
                  }}
                />
              ))}
            </span>
          </div>
          <div class="cas-gestes">
            <Bouton ton="or" icone="lacher" mot="Lâcher" nom={`Lâcher un statère de ${mise}, table ${NOMS_DES_TABLES[table]}`} classe="cas-action" disabled={eteint} onClick={() => void lacher()} />
          </div>
        </div>
        <div class="pal-coupes cas-panneau jeu-n9" role="group" aria-label="Ce que paient les coupes">
          <div class="pal-coupes-titre">
            <Pic nom="piece" />
            <Mots t="Les coupes" />
            <Mots t={`table ${NOMS_DES_TABLES[table]}`} couleur="doux" />
          </div>
          <div class="pal-rangs">
            {RANGS_PAR_TABLE[table].map((d) => {
              const r = rangDu(d);
              const n = chancesDuRangDeLaTable(table, d);
              return (
                <div key={d} class="pal-rang">
                  <span class={`cas-halo ${derniere === d ? "cas-sorti" : ""}`}>
                    <Gemme d={d} />
                  </span>
                  <span class="pal-rang-mots">
                    <Mots t={r.court} couleur="texte" dit={enPhrase(r.mots)} />
                    <Mots t={`${n} sur 256`} couleur="doux" dit={`${n} chances sur 256`} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <details class="cas-pli cas-panneau jeu-n9 pal-regles">
        <summary>
          <Pic nom="livre" />
          <Mots t="Les règles" />
          <span class="cas-chev">
            <Pic nom="chevron" />
          </span>
        </summary>
        <ul>
          <li>Choisissez la table, sage ou ardente, et un jeton de 10, 20, 50, 100 ou 200 statères, puis lâchez-le. Vous pouvez en lâcher plusieurs à la suite, tant qu'il n'y a pas plus de 200 statères en train de tomber.</li>
          <li>Huit rangées de pieux : à chaque pieu, le statère part à gauche ou à droite, une chance sur deux.</li>
          <li>À la table sage, les neuf coupes paient, mise comprise, de gauche à droite : {coupesEnMots("sage")}.</li>
          <li>À la table ardente : {coupesEnMots("ardente")}.</li>
          <li>Sur 256 lâchers, le statère tombe en moyenne {chancesEnMots()} dans chacune, de gauche à droite, à l'une comme à l'autre table.</li>
          <li>Chaque table rend en moyenne exactement la mise : elle ne crée aucun statère. L'ardente gagne moins souvent, mais paie plus gros.</li>
          <li>Un statère déjà en train de tomber garde la table de son lâcher.</li>
          <li>Le chemin est tiré avant la chute : l'animation ne change jamais le résultat.</li>
        </ul>
      </details>
    </div>
  );
}
