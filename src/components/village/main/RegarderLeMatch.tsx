/**
 * Regarder un match en direct de « La main de Gaulois » (maquette du 28 novembre 2026, acceptée par le pilote : « Oui,
 * construis-le ») : depuis l'accueil, la liste des matchs en cours dans les salles, puis le match vu de côté, sur la même
 * carte du front que la partie (en rangées sur un téléphone, comme la partie). Celui qui regarde ne voit ni les mains, ni
 * une carte posée avant la révélation : pour chaque camp, seulement « N POSÉES », comme l'adversaire ; puis, la manche
 * jouée, les cartes se retournent, les scores tombent et les territoires reculent. Le serveur est relu chaque seconde
 * pendant qu'on regarde (le temps réel des salles), sans abonnement ; la liste, toutes les quatre secondes. Aucune mise,
 * aucun geste : on ne fait que regarder. Formes des réponses : `src/lib/village/contrat-main-direct.ts`.
 *
 * Les cinématiques « Encre et éclats » s'y jouent aussi (30 novembre 2026), vues de côté : le face-à-face au début d'un
 * match neuf, la combinaison d'un camp qui pose une armée complète ou une bombe H (son vrai score), le coup (les vraies
 * jauges du rapport), la victoire du vainqueur ; chaque joueur par son nom, comme l'écran le montre (`plansVusDeCote`).
 */
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, basePath, sallesDeLaMain } from "../../../lib/compte/api";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { lireLeMatchVuDeCote, lireLesMatchsEnDirect, texteDesPosees, type JoueurEnDirect, type MatchEnDirect, type MatchVuDeCote } from "../../../lib/village/contrat-main-direct";
import { NOMS_DES_COMBINAISONS } from "../../../lib/village/ecran-main";
import { emplacementDeLObjet, faceAFaceAuDebut, nomDuFilm, plansVusDeCote } from "../../../lib/village/cinematique-du-duel";
import { jaugesDuCoup } from "../../../lib/village/cinematique-des-salles";
import { sansMouvement } from "../casino/commun";
import { BANNIERE_DE_LA_MACHINE, CarteDuDuel, Dos, MaCarteDuDuel, TENUE_DE_LA_MACHINE } from "./CartesDeLaMain";
import { dessinerLArene } from "./arene";
import { BH, BW, SH, U, Z } from "./carte-du-front";
import { gauloisDuFilm, type DonneesDuFilm } from "./cine";
import type { GauloisDuFilm } from "./cine/moteur";
import { useCinematique } from "./cine/lecteur";

const RYTHME_DU_MATCH = 1000;
const RYTHME_DE_LA_LISTE = 4000;
const urlDeBanniere = (b: string | null): string | null => (b ? `${basePath()}/bannieres/${b}.png` : null);
const nomDeLaMise = (mise: number): string => (mise > 0 ? `${mise} STATÈRES` : "SANS MISE");
/** Un joueur sans compte : la machine d'un essai, ou un compte effacé. */
const nomDe = (j: JoueurEnDirect, essai: boolean): string => j.nom ?? (essai ? "La machine" : "Un Gaulois");
const tenueDe = (j: JoueurEnDirect) => j.tenue ?? TENUE_DE_LA_MACHINE;
const banniereDe = (j: JoueurEnDirect, essai: boolean): string | null => urlDeBanniere(j.banniere ?? (essai && !j.nom ? BANNIERE_DE_LA_MACHINE : null));

/** Les matchs en cours, relus toutes les quatre secondes ; null tant que rien n'est lu, ou si le serveur refuse. */
export function useMatchsEnDirect(): readonly MatchEnDirect[] | null {
  const [liste, setListe] = useState<readonly MatchEnDirect[] | null>(null);
  useEffect(() => {
    let vivant = true;
    let t = 0;
    const lire = async (): Promise<void> => {
      try {
        const l = lireLesMatchsEnDirect(await sallesDeLaMain.enDirect());
        if (vivant) setListe(l ? l.matchs : null);
      } catch (e) {
        if (vivant && !(e instanceof ServerError && e.code === "rate_limited")) setListe(null);
      }
      if (vivant) t = window.setTimeout(() => void lire(), RYTHME_DE_LA_LISTE);
    };
    void lire();
    return () => {
      vivant = false;
      clearTimeout(t);
    };
  }, []);
  return liste;
}

/** Dans la tuile des salles : combien de matchs se jouent, et de quoi les regarder. Rien tant que le serveur ne répond pas. */
export function EntreeDuDirect({ regarder }: { regarder: (match: number) => void }) {
  const liste = useMatchsEnDirect();
  const [ouverte, setOuverte] = useState(false);
  if (!liste) return null;
  const n = liste.length;
  return (
    <div class="mg-direct-entree">
      <span class="mg-px">
        <Px t={n ? `EN DIRECT : ${n} ${n > 1 ? "MATCHS" : "MATCH"}` : "AUCUN MATCH EN COURS"} couleur={n ? "or" : "doux"} plie />
      </span>
      {n > 0 && (
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={() => setOuverte(true)} data-testid="main-direct-ouvrir">
          <Px t="REGARDER" couleur="creme" />
        </button>
      )}
      {ouverte && (
        <ListeDuDirect
          matchs={liste}
          regarder={(m) => {
            setOuverte(false);
            regarder(m);
          }}
          fermer={() => setOuverte(false)}
        />
      )}
    </div>
  );
}

/** La liste des matchs en cours, par-dessus l'écran : les deux Gaulois, la salle, la manche, les territoires. */
function ListeDuDirect({ matchs, regarder, fermer }: { matchs: readonly MatchEnDirect[]; regarder: (match: number) => void; fermer: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = boite.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  return (
    <dialog ref={boite} class="mgb-enigme mgb-liste duel-jeu mg-jeu" aria-label="Les matchs en direct" onClose={fermer} onCancel={fermer} data-testid="main-direct-liste">
      <div class="jeu-panneau jeu-n9 mgb-enigme-panneau">
        <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-fin-titre">
          <Px t="EN DIRECT" couleur="creme" />
        </span>
        <p class="mg-note mg-avis">Tu regardes sans jouer : les mains restent cachées, et les cartes posées aussi, jusqu'à la révélation.</p>
        <ul class="mg-direct-matchs">
          {matchs.map((m) => (
            <li key={m.match} class="mg-direct-match">
              {m.camps.map((c, i) => (
                <div key={i} class="mg-direct-joueur">
                  <div class="mg-macarte">
                    <MaCarteDuDuel tenue={tenueDe(c)} banniere={banniereDe(c, m.essai)} finition={null} nom={nomDe(c, m.essai).toUpperCase()} classe="mg-macarte-carte mg-direct-carte" />
                  </div>
                  <span class="mg-px">
                    <Px t={`${Math.max(0, c.vie)} SUR ${c.vie_max}`} couleur="texte" dit={`${nomDe(c, m.essai)} : ${Math.max(0, c.vie)} de territoire sur ${c.vie_max}`} />
                  </span>
                </div>
              ))}
              <div class="mg-direct-milieu">
                <Px t="CONTRE" couleur="doux" muet />
                <Px t={nomDeLaMise(m.mise)} couleur="or" plie />
                <Px t={`MANCHE ${m.manche}`} couleur="texte" />
                <button type="button" class="jeu-btn jeu-n9" aria-label={`Regarder ${nomDe(m.camps[0], m.essai)} contre ${nomDe(m.camps[1], m.essai)}`} onClick={() => regarder(m.match)} data-testid="main-direct-regarder">
                  <Px t="REGARDER" couleur="encre" muet />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" onClick={fermer} data-testid="main-direct-fermer">
          <Px t="FERMER" couleur="creme" />
        </button>
      </div>
    </dialog>
  );
}

/** Ce que montre la manche révélée, pas à pas. */
interface Revelation {
  num: number;
  faces: number;
  scores: boolean;
  coup: boolean;
  vies: [number, number];
}

/** Le match vu de côté : la carte du front, les deux camps, leurs poses cachées, puis la révélation de chaque manche. */
export function RegarderLeMatch({ match, retour }: { match: number; retour: () => void }) {
  const [m, setM] = useState<MatchVuDeCote | null>(null);
  const [perdu, setPerdu] = useState(false);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const ecart = useRef(0);
  const vu = useRef<number | null>(null);
  const [rev, setRev] = useState<Revelation | null>(null);

  /* ---------- Les cinématiques, vues de côté ---------- */
  const lecteur = useCinematique();
  const acteurs = useRef<{ g: [GauloisDuFilm, GauloisDuFilm]; n: [string, string] } | null>(null);
  /** Le film d'un plan, `gauche` : le camp dessiné à gauche (en bleu) ; les Gaulois et leurs noms, préparés une fois. */
  const film = (x: MatchVuDeCote, gauche: 0 | 1, plus: Partial<DonneesDuFilm>) => (): DonneesDuFilm => {
    acteurs.current ??= {
      g: [gauloisDuFilm(tenueDe(x.camps[0])), gauloisDuFilm(tenueDe(x.camps[1]))],
      n: [nomDuFilm(nomDe(x.camps[0], x.essai), "UN GAULOIS"), nomDuFilm(nomDe(x.camps[1], x.essai), "UN GAULOIS")],
    };
    const { g, n } = acteurs.current, droite = gauche === 0 ? 1 : 0;
    return { toi: g[gauche], lui: g[droite], nomToi: n[gauche], nomLui: n[droite], cartes: [], combinaison: "", fois: "", attaquant: 0, jauges: { toi: [1, 1], lui: [1, 1] }, ...plus };
  };
  const enRevelation = useRef(false);
  const victoire = useRef<{ attendue: 0 | 1 | null; jouee: boolean }>({ attendue: null, jouee: false });
  const jouerLaVictoire = async (x: MatchVuDeCote, w: 0 | 1): Promise<void> => {
    if (victoire.current.jouee) return;
    victoire.current.jouee = true;
    await lecteur.jouer("victoire", film(x, w, {}));
  };
  // Les maximums de territoire d'avant la manche révélée (relevés après elle, plus bas).
  const maxsVus = useRef<[number, number] | null>(null);

  // La lecture, chaque seconde.
  useEffect(() => {
    let vivant = true;
    let t = 0;
    const lire = async (): Promise<void> => {
      try {
        const r = lireLeMatchVuDeCote(await sallesDeLaMain.regarder(match));
        if (!vivant) return;
        if (!r) setPerdu(true);
        else {
          ecart.current = Date.parse(r.maintenant) - Date.now();
          if (!r.match) setPerdu(true);
          setM(r.match);
        }
      } catch (e) {
        if (vivant && e instanceof ServerError && e.code !== "network" && e.code !== "rate_limited") setPerdu(true);
      }
      if (vivant) t = window.setTimeout(() => void lire(), RYTHME_DU_MATCH);
    };
    void lire();
    const h = window.setInterval(() => setMaintenant(Date.now()), 500);
    return () => {
      vivant = false;
      clearTimeout(t);
      clearInterval(h);
    };
  }, [match]);

  // Le face-à-face, quand on arrive au début d'un match neuf.
  useEffect(() => {
    if (m && faceAFaceAuDebut(m.derniere ? 1 : 0, m.fini)) void lecteur.jouer("ouverture", film(m, 0, {}));
  }, [m !== null]);

  // Une manche nouvelle : on la révèle. Celle déjà jouée à la première lecture ne se rejoue pas ; arrivé avant la première
  // révélation, on voit la manche 1 se révéler.
  const d = m?.derniere ?? null;
  useEffect(() => {
    if (!m) return;
    if (vu.current === null) {
      vu.current = d?.num ?? 0;
      return;
    }
    if (!d || d.num <= vu.current) return;
    vu.current = d.num;
    const x = m;
    const plans = plansVusDeCote({ combinaisons: d.combinaisons, gagnant: d.gagnant, fini: x.fini, vainqueur: x.vainqueur });
    const maxs: [number, number] = maxsVus.current ?? [x.camps[0].vie_max, x.camps[1].vie_max];
    enRevelation.current = true;
    let vivant = true;
    const pause = (ms: number): Promise<void> => new Promise((ok) => (sansMouvement() ? ok() : window.setTimeout(ok, ms)));
    void (async () => {
      const r: Revelation = { num: d.num, faces: 0, scores: false, coup: false, vies: [d.vieAvant[0], d.vieAvant[1]] };
      const n = Math.max(d.cartes[0].length, d.cartes[1].length);
      setRev({ ...r });
      for (let k = 1; k <= n; k++) {
        await pause(300);
        if (!vivant) return;
        setRev({ ...r, faces: k });
      }
      r.faces = n;
      await pause(500);
      if (!vivant) return;
      // La combinaison d'un camp : ses vraies cartes, son nom, son score.
      if (plans.combinaison !== null) {
        const i = plans.combinaison;
        const cartes = d.cartes[i].flatMap((id) => {
          const emp = emplacementDeLObjet(id);
          return emp ? [{ emp, id }] : [];
        });
        await lecteur.jouer("combinaison", film(x, i, { cartes, combinaison: (NOMS_DES_COMBINAISONS[d.combinaisons[i]] ?? "").toUpperCase(), fois: `SCORE ${d.scores[i]}` }));
        if (!vivant) return;
      }
      r.scores = true;
      setRev({ ...r });
      await pause(900);
      if (!vivant) return;
      // Le coup : le territoire avant, puis après ses dégâts.
      if (plans.coup !== null) {
        await lecteur.jouer("coup", film(x, 0, { attaquant: plans.coup, jauges: jaugesDuCoup(d.vieAvant, d.degats, plans.coup, maxs) }));
        if (!vivant) return;
      }
      r.coup = true;
      r.vies = [d.vieApres[0], d.vieApres[1]];
      setRev({ ...r });
      // La victoire du vainqueur, le match fini (ou l'autre parti pendant la révélation).
      const w = plans.victoire ?? victoire.current.attendue;
      if (w !== null) {
        await pause(1200);
        if (!vivant) return;
        await jouerLaVictoire(x, w);
        if (!vivant) return;
        await pause(1400);
      } else await pause(2600);
      if (!vivant) return;
      enRevelation.current = false;
      setRev(null);
      // L'autre a quitté pendant la fin de la révélation : sa victoire attendait.
      const tard = victoire.current.attendue;
      if (tard !== null) await jouerLaVictoire(x, tard);
    })();
    return () => {
      vivant = false;
      enRevelation.current = false;
      lecteur.arreter();
    };
  }, [m !== null, d?.num]);
  useEffect(() => {
    if (m) maxsVus.current = [m.camps[0].vie_max, m.camps[1].vie_max];
  }, [m]);
  // Un match qui finit sans manche de plus (l'un quitte, ou laisse passer son temps) : la victoire de l'autre.
  const finiVu = useRef<boolean | null>(null);
  useEffect(() => {
    if (!m) return;
    const avant = finiVu.current;
    finiVu.current = m.fini;
    if (avant !== false || !m.fini || m.vainqueur === null) return;
    if (enRevelation.current) victoire.current.attendue = m.vainqueur;
    else void jouerLaVictoire(m, m.vainqueur);
  }, [m?.fini]);

  /* ---------- La mesure, comme la partie : la planche à la largeur et à la hauteur de l'écran, en rangées sur un téléphone ---------- */
  const zone = useRef<HTMLDivElement>(null);
  const [mesure, setMesure] = useState({ k: 1, etroite: false });
  useLayoutEffect(() => {
    const z = zone.current;
    if (!z) return;
    const regler = (): void => {
      const l = z.getBoundingClientRect().width;
      const etroite = l < 640;
      const haut = window.innerHeight - (z.getBoundingClientRect().top + window.scrollY) - 60;
      const k = Math.max(0.2, Math.min(1.6, l / (BW * U), haut / (BH * U)));
      setMesure((x) => (Math.abs(x.k - k) < 0.0005 && x.etroite === etroite ? x : { k, etroite }));
    };
    regler();
    const o = typeof ResizeObserver === "function" ? new ResizeObserver(regler) : null;
    o?.observe(z);
    return () => o?.disconnect();
  }, [m !== null]);

  if (perdu && !m)
    return (
      <div class="jeu-panneau jeu-n9 mg-fin mg-direct-fin mg-entree" data-testid="main-direct-fini">
        <Px t="CE MATCH EST FINI" couleur="texte" plie />
        <button type="button" class="jeu-btn jeu-n9" onClick={retour}>
          <Px t="RETOUR" couleur="encre" />
        </button>
      </div>
    );
  if (!m) return <p class="dl-attente">Lecture du match…</p>;

  const tel = mesure.etroite;
  const k = mesure.k;
  const px = (c: number): string => `${c * U}px`;
  const r = rev && d && rev.num === d.num ? rev : null;
  const vies: [number, number] = r ? r.vies : [m.camps[0].vie, m.camps[1].vie];
  const reste = Math.max(0, Math.ceil((Date.parse(m.limite) - (maintenant + ecart.current)) / 1000));
  const ouverte = Date.parse(m.ouverte_le) <= maintenant + ecart.current;
  const nom = (i: 0 | 1): string => nomDe(m.camps[i], m.essai).toUpperCase();

  // Une pose : face cachée (un dos par carte posée), ou révélée carte à carte.
  const contenu = (i: 0 | 1, j: number): JSX.Element => {
    const face = r && d ? d.cartes[i][j] : undefined;
    return (
      <>
        {!r && j < m.camps[i].posees && <Dos />}
        {face && (
          <div class={`mg-carte mg-cc mg-inerte mg-face ${r && j < r.faces ? "" : "mg-cachee"}`}>
            <CarteDuDuel id={face} />
          </div>
        )}
      </>
    );
  };
  const places = (i: 0 | 1): number => Math.max(5, m.camps[i].posees, r && d ? d.cartes[i].length : 0);

  const ruban = (i: 0 | 1, style?: JSX.CSSProperties): JSX.Element => {
    const texte = r && d ? (r.scores ? `${(NOMS_DES_COMBINAISONS[d.combinaisons[i]] ?? "").toUpperCase()} : ${d.scores[i]}` : `${nom(i)} RÉVÈLE`) : `${nom(i)} : ${texteDesPosees(m.camps[i].posees, m.camps[i].jetees)}`;
    return (
      <span key={`r${i}-${r?.scores ? "s" : "c"}`} class={`jeu-ruban jeu-n9 mg-posees ${i === 0 ? "jeu-ruban-bleu" : ""} ${r?.scores ? "mg-tombe" : ""}`} style={style}>
        <Px t={texte} couleur="creme" />
      </span>
    );
  };

  const camp = (i: 0 | 1): JSX.Element => {
    const c = m.camps[i];
    const v = Math.max(0, vies[i]);
    const part = (n: number): string => `${((100 * Math.max(0, Math.min(c.vie_max, n))) / Math.max(1, c.vie_max)).toFixed(2)}%`;
    const banniere = banniereDe(c, m.essai);
    const z = (i === 0 ? Z.moi : Z.machine).joueur;
    const gain = !!(r?.coup && d && d.vieApres[i] > d.vieAvant[i]);
    return (
      <div class={`mg-joueur ${i === 0 ? "mg-joueur-moi" : "mg-joueur-machine"}`} style={tel ? undefined : { left: px(z.x), top: px(z.y) }}>
        <div class="mg-camp-gauche">
          <div class="mg-macarte" role="img" aria-label={`La carte de ${nomDe(c, m.essai)}`}>
            <MaCarteDuDuel tenue={tenueDe(c)} banniere={banniere} finition={null} nom={nom(i)} />
          </div>
          <div class="mg-main-lui" role="img" aria-label={`${nomDe(c, m.essai)} : ${c.main} ${c.main > 1 ? "cartes" : "carte"} en main`}>
            {Array.from({ length: c.main }, (_, j) => (
              <Dos key={j} />
            ))}
          </div>
        </div>
        <div class="mg-camp-droite">
          <div class="mg-identite">
            <div class={`jeu-tube jeu-n9 mg-bande ${gain ? "mg-bande-gain" : ""}`} role="meter" aria-label={`Le territoire de ${nomDe(c, m.essai)}`} aria-valuemin={0} aria-valuemax={c.vie_max} aria-valuenow={v}>
              <span class="mg-fantome" style={{ width: part(v) }} aria-hidden="true" />
              <span class={`mg-plein ${banniere ? "" : "mg-plein-uni"}`} style={{ width: part(v), backgroundImage: banniere ? `url("${banniere}")` : undefined }} />
              <span class="mg-chiffre">
                <Px t={String(v)} couleur="creme" muet />
              </span>
            </div>
            <span class="mg-sur">
              <Px t={`SUR ${c.vie_max}`} couleur="texte" muet />
            </span>
          </div>
        </div>
      </div>
    );
  };

  const etat = m.fini
    ? m.vainqueur === null
      ? "ÉGALITÉ"
      : `${nom(m.vainqueur)} GAGNE`
    : r
      ? "LA RÉVÉLATION"
      : ouverte
        ? `MANCHE ${m.manche} : ${reste} S POUR POSER`
        : `MANCHE ${m.manche} S'OUVRE`;
  // Le coup de la dernière manche : qui frappe, et de combien ; sans gagnant, une égalité (depuis les règles lisibles du
  // 30 novembre 2026, plus de mêlée).
  const coup = (x: NonNullable<typeof d>): string =>
    x.gagnant < 0
      ? "ÉGALITÉ, PERSONNE NE FRAPPE"
      : `${nom(x.gagnant as 0 | 1)} FRAPPE DE ${x.degats}`;
  const resultat = d && !r ? `MANCHE ${d.num} : ${coup(d)}` : r && r.coup && d ? coup(d) : null;
  const panneau = (
    <div class="mg-hud" style={tel ? undefined : { left: px(Z.moi.hud.x), top: px(Z.moi.hud.y + 6) }}>
      <div class="jeu-panneau jeu-n9 mg-combi" role="status" aria-live="polite" aria-label={[etat, resultat].filter(Boolean).join(". ").toLowerCase()}>
        <span class="mg-combi-nom">
          <Px t={etat} couleur="or" plie muet />
        </span>
        {resultat && (
          <span key={resultat} class="mg-combi-detail mg-tombe">
            <Px t={resultat} couleur="texte" plie muet />
          </span>
        )}
        <span class="mg-combi-detail">
          <Px t={`TU REGARDES, ${nomDeLaMise(m.mise)}`} couleur="doux" plie muet />
        </span>
      </div>
    </div>
  );

  // Sur un téléphone : les deux poses en rangées, l'une au-dessus de l'autre, comme la partie.
  const enRangees = (
    <div class="jeu-panneau jeu-n9 mg-tel" role="group" aria-label="La planche du match">
      <div class="mg-tel-rang">
        {Array.from({ length: places(1) }, (_, j) => (
          <div key={`h${j}`} class="mg-tel-place mg-place-machine">
            {contenu(1, j)}
          </div>
        ))}
      </div>
      {!m.fini && (
        <div class="mg-tel-front">
          {ruban(1)}
          {ruban(0)}
        </div>
      )}
      <div class="mg-tel-rang">
        {Array.from({ length: places(0) }, (_, j) => (
          <div key={`b${j}`} class="mg-tel-place mg-place-moi">
            {contenu(0, j)}
          </div>
        ))}
      </div>
    </div>
  );
  const planche = (
    <div class="mg-socle" style={{ width: `${BW * U * k}px`, height: `${BH * U * k}px` }}>
      <div class="mg-table" role="group" aria-label="La planche du match" style={`--k:${k.toFixed(4)}`}>
        <span class="mg-bois" style={{ backgroundImage: urlDeLaPlanche("mg-arene", dessinerLArene) }} aria-hidden="true" />
        {Z.machine.pose.map((z, j) => (
          <div key={`h${j}`} class="mg-place mg-place-machine" style={{ left: px(z.x), top: px(z.y) }}>
            {contenu(1, j)}
          </div>
        ))}
        {Z.moi.pose.map((z, j) => (
          <div key={`b${j}`} class="mg-place mg-place-moi" style={{ left: px(z.x), top: px(z.y) }}>
            {contenu(0, j)}
          </div>
        ))}
        {!m.fini && ruban(1, { left: px(BW / 2), top: px(16 + SH + 1) })}
        {!m.fini && ruban(0, { left: px(BW / 2), top: px(Z.moi.pose[0]!.y - 15) })}
        {camp(1)}
        {camp(0)}
        {panneau}
      </div>
    </div>
  );

  return (
    <div ref={zone} class={`mg-plateau mg-entree ${tel ? "mg-telephone" : ""}`} data-testid="main-direct-match" data-phase={r ? "revele" : m.fini ? "fin" : "attente"}>
      <div class={`mg-scene ${tel ? "mg-etroite" : ""}`}>
        {tel && camp(1)}
        {tel ? enRangees : planche}
        {tel && camp(0)}
      </div>
      {tel && panneau}
      <p class="mg-note mg-avis mg-direct-avis">Les mains restent cachées ; chaque pose ne se montre qu'à la révélation, comme à l'adversaire.</p>
    </div>
  );
}
