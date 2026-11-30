/**
 * « La main de Gaulois » dans « Mon Gaulois » (`/village#main`, phase 3 du chantier, 28 novembre 2026) : le nouveau duel de
 * cartes, façon Balatro et poker, repris de la maquette jouable v21 validée par le pilote. Trois vues :
 * - l'accueil, sur la carte du front : la machine (facile, moyenne, difficile) et le paquet (La troupe, le paquet de départ
 *   que tout membre joue, ou un des trois paquets enregistrés), « Jouer » ; une partie en cours se reprend ou s'abandonne ;
 * - la partie (`LaPartie.tsx`), en plein écran, sans le menu du jeu ;
 * - « Mon paquet » (`MonPaquet.tsx`), les trois paquets et leur familier.
 *
 * Le serveur décide de tout (`mainDeGaulois`, `contrat-main.ts`). Sous le panneau de la machine, le boss du jour et les énigmes
 * (`BossEtEnigmes.tsx`, phase 5). Une victoire comptée donne des pas du pass (phase 5) : l'écran le dit. Tant que le jeu
 * est fermé, seul le pilote le voit (`acces.ts`). Pendant le jeu, le paysage de fond laisse la place au parchemin de la carte.
 */
import type { ComponentChildren, JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import type { CarteDuJoueur } from "../../jeu/MaCarte";
import { ServerError, basePath, mainDeGaulois, mainDeGauloisBoss } from "../../../lib/compte/api";
import { errorMessage } from "../../../lib/compte/errors";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { TENUE_DE_DEPART } from "../../../lib/gaulois";
import { NIVEAUX_DE_LA_MAIN, type EtatDeLaMain, type NiveauDeLaMain, type NumeroDePaquet, type PartieDeLaMain } from "../../../lib/village/contrat-main";
import type { BossDuDuel } from "../../../lib/village/cinematique-du-duel";
import { sansPoint } from "../../../lib/village/ecran-main";
import { iconeDuDuel } from "../duel/dessins-ecran";
import AccueilDuDuel from "./AccueilDuDuel";
import { TuileDesEnigmes, TuileDuBoss } from "./BossEtEnigmes";
import { BANNIERE_DE_LA_MACHINE } from "./CartesDeLaMain";
import { decorDeLArene } from "./arene";
import { ambiance } from "./fx";
import { reveillerLesSons } from "./sons-de-la-main";
import LaPartie, { type JoueurDeLaMain } from "./LaPartie";
import MonPaquet from "./MonPaquet";
import { EntreeDuDirect, RegarderLeMatch } from "./RegarderLeMatch";

/** Ce que ce navigateur retient : la machine et le paquet choisis, l'aide vue. */
const CLE_NIVEAU = "gal-main-niveau";
const CLE_NUMERO = "gal-main-paquet";
const CLE_AIDE = "gal-main-aide";
const lire = (cle: string): string | null => {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
};
const ecrire = (cle: string, v: string): void => {
  try {
    localStorage.setItem(cle, v);
  } catch {
    // Sans stockage, le choix vaut pour la visite.
  }
};

type Vue = { kind: "accueil" } | { kind: "jeu"; partie: PartieDeLaMain; cle: number } | { kind: "paquet" } | { kind: "salles" } | { kind: "regarder"; match: number };
type EcranDesSalles = typeof import("../main-salles/LesSallesDeLaMain").default;

export default function LaMain({ etat: etatDuServeur, relire, carte }: { etat: EtatDeLaMain; relire: () => Promise<EtatDeLaMain | null>; carte: CarteDuJoueur | null }) {
  const [etat, setEtat] = useState(etatDuServeur);
  useEffect(() => setEtat(etatDuServeur), [etatDuServeur]);
  const [vue, setVue] = useState<Vue>(() => (etatDuServeur.partie ? { kind: "jeu", partie: etatDuServeur.partie, cle: 1 } : { kind: "accueil" }));
  const [niveau, setNiveau] = useState<NiveauDeLaMain>(() => {
    const x = lire(CLE_NIVEAU);
    return (NIVEAUX_DE_LA_MAIN as readonly string[]).includes(x ?? "") ? (x as NiveauDeLaMain) : "econome";
  });
  const [numero, setNumero] = useState<0 | NumeroDePaquet>(() => {
    const n = Number(lire(CLE_NUMERO));
    return n === 1 || n === 2 || n === 3 ? n : 0;
  });
  const [aideVue, setAideVue] = useState(() => lire(CLE_AIDE) === "1");
  const [envoi, setEnvoi] = useState(false);
  // La partie contre le boss du jour (phase 5), son Gaulois unique et son titre : l'en-tête le nomme, le film et la planche le montrent,
  // « Rejouer » la recommence contre lui. Une partie reprise après un rechargement le relit (`bossEnCours`) ; s'il n'est plus
  // le boss du jour, son titre n'est plus connu : elle se joue comme contre la machine.
  const [bossEnJeu, setBossEnJeu] = useState<{ partie: number; boss: BossDuDuel } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const racine = useRef<HTMLDivElement>(null);
  // L'écran des salles ne se charge qu'en y entrant ; s'il ne vient pas, on reste à l'accueil.
  const [LesSalles, setLesSalles] = useState<EcranDesSalles | null>(null);
  useEffect(() => {
    if (vue.kind !== "salles" || LesSalles) return;
    import("../main-salles/LesSallesDeLaMain").then(
      (mod) => setLesSalles(() => mod.default),
      () => setVue({ kind: "accueil" }),
    );
  }, [vue.kind, LesSalles]);

  const relireTout = async (): Promise<EtatDeLaMain | null> => {
    const e = await relire();
    if (e) setEtat(e);
    return e;
  };
  // Le boss d'une partie reprise : celui que le serveur dit en cours, nommé par le boss du jour si c'est lui ; sinon aucun.
  const bossEnCours = async (partie: number): Promise<{ partie: number; boss: BossDuDuel } | null> => {
    try {
      const g = await mainDeGauloisBoss.gains();
      const id = g.en_cours?.partie === partie ? g.en_cours.boss : null;
      return id && g.boss?.boss === id ? { partie, boss: { id, titre: g.boss.titre, familier: g.boss.familier } } : null;
    } catch {
      return null;
    }
  };
  // À chaque ouverture, la partie en cours se relit avant de se montrer : celle que la page gardait a pu avancer (un autre
  // onglet, un autre appareil) ; contre un boss, il se relit aussi.
  const [pret, setPret] = useState(!etatDuServeur.partie);
  useEffect(() => {
    void relireTout().then(async (x) => {
      if (x?.partie) setBossEnJeu(await bossEnCours(x.partie.partie));
      if (x) setVue(x.partie ? { kind: "jeu", partie: x.partie, cle: Date.now() } : (v) => (v.kind === "jeu" ? { kind: "accueil" } : v));
      setPret(true);
    });
  }, []);

  // Pendant une partie et dans « Mon paquet », l'écran du jeu sans menu ; tout le jeu sur le parchemin de la carte du front.
  const plein = vue.kind !== "accueil";
  useEffect(() => {
    const village = racine.current?.closest<HTMLElement>(".village");
    village?.classList.toggle("mg-en-jeu", plein);
    return () => village?.classList.remove("mg-en-jeu");
  }, [plein]);
  useEffect(() => {
    const fond = document.querySelector<HTMLElement>("[data-jeu-fond]");
    if (!fond) return;
    fond.style.backgroundImage = urlDeLaPlanche("mg-decor-arene", decorDeLArene);
    fond.dataset["mgFond"] = "";
    // L'arène vivante (version 2, 29 novembre 2026) : les flammes des braseros du décor, le vent sur les étendards.
    const finirLAmbiance = ambiance();
    return () => {
      finirLAmbiance();
      fond.style.removeProperty("background-image");
      delete fond.dataset["mgFond"];
    };
  }, []);

  // Les sons du duel se réveillent dès le premier geste dans l'accueil (le navigateur n'en joue aucun avant).
  useEffect(() => {
    document.addEventListener("pointerdown", reveillerLesSons);
    document.addEventListener("keydown", reveillerLesSons);
    return () => {
      document.removeEventListener("pointerdown", reveillerLesSons);
      document.removeEventListener("keydown", reveillerLesSons);
    };
  }, []);

  const joueur: JoueurDeLaMain = useMemo(
    () => ({ tenue: carte?.tenue ?? TENUE_DE_DEPART, banniere: carte?.banniere ? `${basePath()}/bannieres/${carte.banniere}.png` : null, finition: carte?.finition ?? null }),
    [carte],
  );
  const banniereDeLaMachine = `${basePath()}/bannieres/${BANNIERE_DE_LA_MACHINE}.png`;

  const jouerLaPartie = (partie: PartieDeLaMain, boss: BossDuDuel | null): void => {
    setBossEnJeu(boss ? { partie: partie.partie, boss } : null);
    setVue({ kind: "jeu", partie, cle: Date.now() });
    setEtat((e) => ({ ...e, partie }));
  };
  const rejouerLeBoss = async (n: 0 | NumeroDePaquet, avant: BossDuDuel): Promise<void> => {
    if (envoi) return;
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await mainDeGauloisBoss.commencer(n);
      jouerLaPartie(r.partie, r.boss === avant.id ? avant : { id: r.boss, titre: "Le boss du jour", familier: null });
    } catch (e) {
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
      setVue({ kind: "accueil" });
    } finally {
      setEnvoi(false);
    }
  };

  const commencer = async (n: 0 | NumeroDePaquet = numero, nv: NiveauDeLaMain = niveau): Promise<void> => {
    if (envoi) return;
    // Un paquet que l'écran sait injouable le dit avant d'envoyer ; un paquet tout juste enregistré (pas encore relu ici),
    // le serveur le connaît déjà : c'est lui qui répond.
    const paquet = n ? etat.paquets.find((x) => x.numero === n) : null;
    if (paquet?.refus) return setMessage(sansPoint(errorMessage(paquet.refus)));
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await mainDeGaulois.commencer(nv, n);
      setVue({ kind: "jeu", partie: r.partie, cle: Date.now() });
      setEtat((e) => ({ ...e, partie: r.partie }));
    } catch (e) {
      const code = e instanceof ServerError ? e.code : "network";
      setMessage(sansPoint(errorMessage(code)));
      // Une partie attend déjà (jouée sur un autre appareil) : elle se reprend. Un autre refus se lit à l'accueil.
      const x = code === "partie_en_cours" ? await relireTout() : null;
      setVue(x?.partie ? { kind: "jeu", partie: x.partie, cle: Date.now() } : { kind: "accueil" });
    } finally {
      setEnvoi(false);
    }
  };

  const abandonner = async (): Promise<void> => {
    const enCours = etat.partie;
    if (!enCours || envoi) return;
    setEnvoi(true);
    setMessage(null);
    try {
      await mainDeGaulois.abandonner(enCours.partie);
      await relireTout();
    } catch (e) {
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
    } finally {
      setEnvoi(false);
    }
  };

  const note = <p class="mg-note">{etat.ouvert ? "Une victoire : 5 pas du pass, une fois par jour contre chaque adversaire." : "Essai : seul toi le vois. Rien ne se gagne."}</p>;
  const tete = (retour: (() => void) | null, boutons: ComponentChildren): JSX.Element => (
    <div class="dl-tete">
      {retour && (
        <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 jeu-btn-ic dl-btn" aria-label="Retour à l'accueil de la main de Gaulois" data-mot="Retour" data-testid="main-retour" onClick={retour}>
          <i class="jeu-pic" style={{ "--i": "var(--jeu-pic-retour)" } as JSX.CSSProperties} />
        </button>
      )}
      <h3 class="dl-tete-titre">
        <i class="jeu-ic dl-icone" style={{ "--i": urlDeLaPlanche("duel-menu", iconeDuDuel) } as JSX.CSSProperties} aria-hidden="true" />
        <Px t="La main de Gaulois" couleur="texte" />
      </h3>
      <div class="mg-barre">{boutons}</div>
      {note}
    </div>
  );
  const versLeTas = (
    <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-paquet-btn" aria-label="Mon paquet" onClick={() => setVue({ kind: "paquet" })} data-testid="main-vers-paquet">
      <Px t="MON PAQUET" couleur="creme" muet />
    </button>
  );

  const retourALAccueil = (): void => {
    setMessage(null);
    setVue({ kind: "accueil" });
    void relireTout();
  };

  return (
    <div ref={racine} class="duel-jeu mg-jeu" data-testid="main" data-vue={vue.kind}>
      <section class="dl-ecran mg-ecran" aria-label="La main de Gaulois">
        {vue.kind === "jeu" && !pret && <p class="dl-attente">Lecture de la partie…</p>}
        {vue.kind === "jeu" && pret && (
          <LaPartie
            key={vue.cle}
            partie={vue.partie}
            joueur={joueur}
            banniereDeLaMachine={banniereDeLaMachine}
            boss={bossEnJeu?.partie === vue.partie.partie ? bossEnJeu.boss : null}
            aideAuDebut={!aideVue}
            onAideVue={() => {
              setAideVue(true);
              ecrire(CLE_AIDE, "1");
            }}
            onPartie={(x) => setEtat((e) => ({ ...e, partie: x.fini ? null : x, derniere: x.fini ? x : e.derniere }))}
            onPerdue={() => {
              void relireTout().then((x) => setVue(x?.partie ? { kind: "jeu", partie: x.partie, cle: Date.now() } : { kind: "accueil" }));
            }}
            rejouer={() =>
              void (bossEnJeu?.partie === vue.partie.partie
                ? rejouerLeBoss(vue.partie.numero as 0 | NumeroDePaquet, bossEnJeu.boss)
                : commencer(vue.partie.numero as 0 | NumeroDePaquet, vue.partie.niveau))
            }
            versLePaquet={() => {
              void relireTout();
              setVue({ kind: "paquet" });
            }}
            tete={(boutons) =>
              tete(
                retourALAccueil,
                <>
                  {bossEnJeu?.partie === vue.partie.partie && <span class="mg-note">Contre {bossEnJeu.boss.titre.charAt(0).toLowerCase() + bossEnJeu.boss.titre.slice(1)}</span>}
                  {boutons}
                  {versLeTas}
                </>,
              )
            }
          />
        )}
        {vue.kind === "paquet" && (
          <>
            {tete(retourALAccueil, null)}
            <MonPaquet
              etat={etat}
              onEtat={setEtat}
              jouer={(n) => {
                setNumero(n);
                ecrire(CLE_NUMERO, String(n));
                void commencer(n);
              }}
            />
          </>
        )}
        {vue.kind === "regarder" && (
          <>
            {tete(retourALAccueil, null)}
            <RegarderLeMatch key={vue.match} match={vue.match} retour={retourALAccueil} />
          </>
        )}
        {vue.kind === "accueil" && (
          <>
            {tete(null, versLeTas)}
            <AccueilDuDuel
              etat={etat}
              joueur={joueur}
              banniereDeLaMachine={banniereDeLaMachine}
              niveau={niveau}
              numero={numero}
              envoi={envoi}
              message={message}
              onNiveau={(x) => {
                setNiveau(x);
                ecrire(CLE_NIVEAU, x);
              }}
              onNumero={(x) => {
                setNumero(x);
                ecrire(CLE_NUMERO, String(x));
                setMessage(null);
              }}
              jouer={() => void commencer()}
              reprendre={() => etat.partie && setVue({ kind: "jeu", partie: etat.partie, cle: Date.now() })}
              abandonner={() => void abandonner()}
              versLesSalles={() => setVue({ kind: "salles" })}
              boss={<TuileDuBoss numero={numero} ouvert={etat.ouvert} enCours={!!etat.partie} onPartie={jouerLaPartie} />}
              enigmes={<TuileDesEnigmes />}
              direct={<EntreeDuDirect regarder={(match) => setVue({ kind: "regarder", match })} />}
            />
          </>
        )}
      </section>
      {/* Les salles en direct (phase 4) : leur écran a son en-tête et son retour, et ne se charge qu'en y entrant. */}
      {vue.kind === "salles" &&
        (LesSalles ? (
          <LesSalles
            retour={() => {
              setVue({ kind: "accueil" });
              void relireTout();
            }}
            main={etat}
            tenue={joueur.tenue}
          />
        ) : (
          <p class="dl-attente">Ouverture des salles…</p>
        ))}
    </div>
  );
}
