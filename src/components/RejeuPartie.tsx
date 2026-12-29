import { useEffect, useRef, useState } from "preact/hooks";
import { fmtDayAndTime, fmtInt } from "../lib/format";
import { replayUrl, type JournalClan } from "../lib/journal";
import { mapKey, mapLabel } from "../lib/map-names";
import { adresseEnLecture, ficheDuLecteur } from "../lib/rejeu/fiche-du-lecteur";
import { dureeDite } from "../lib/rejeu/film";
import { adresseDeLaPartie, choisirAuClic, partieDeLAdresse, suivreLaPartie } from "../lib/rejeu/partie-choisie";
import { formatLabel } from "../lib/results";
import BilanDesGaulois from "./BilanDesGaulois";
import JournalDeLaPartie, { type FlammesDuJournal, type InsignesDuJournal } from "./JournalDeLaPartie";
import type { PortraitDuJournal } from "./TeteDuReplay";

/** Une partie qui a son replay, telle que la page la reçoit de la liste publiée (`FilmPublie`, relue par Zod au build). */
export interface PartieDuReplay {
  partie: string;
  debut: string;
  carte: string;
  victoire: boolean;
  equipes: string;
  gaulois: number;
  joueurs: number;
  secondes: number;
  forme: number | null;
  jeu: string;
  /** Les faits du journal « Entre Gaulois » publié pour cette partie ; `null` : pas relevés. */
  faits: number | null;
  /** Le bilan des Gaulois de la partie est publié. */
  bilan: boolean;
  /** Les clans de la liste officielle rencontrés, comme dans la liste des parties ; vides si leurs équipes ne sont pas établies. */
  contre: JournalClan[];
  avec: JournalClan[];
}

interface Props {
  /** Les parties qui ont leur replay, la plus récente d'abord : celle-ci s'ouvre sans partie choisie. */
  parties: PartieDuReplay[];
  /** Les parties rejouées par le robot dont le replay n'est pas prêt (lecteur pas encore construit ou déposé). */
  enAttente: string[];
  /** Les jours de parties gardées au plus (`JOURS_DE_FILMS`), passés par la page : le lecteur n'embarque pas Zod. */
  jours: number;
  /** La base du site, pour l'adresse des journaux (`/films/<partie>.journal.json`). */
  base: string;
  /** Les Gaulois des membres au pseudo public, par pseudo, pour le journal « Entre Gaulois ». */
  portraits: Record<string, PortraitDuJournal>;
  /** Le niveau du compte et la flamme de série de ces membres, par pseudo, et les deux flammes en image. */
  insignes: Record<string, InsignesDuJournal>;
  flammes: FlammesDuJournal;
  /** L'identifiant public des membres nommés dans les bilans, par pseudo : le lien vers leur fiche. */
  fiches: Record<string, string>;
  /** Un Gaulois en tenue de départ, montré en gris pour qui n'a pas créé le sien. */
  ombre: { image: string; largeur: number; hauteur: number };
  /** Les cartes du jeu dont le site a la vignette (`mapKey`), derrière le cadre qui se charge. */
  vignettes: string[];
}

const clans = (liste: JournalClan[]) => liste.map(([tag, joueurs]) => `[${tag}] ${fmtInt(joueurs)}`).join(", ");

/** Tout ce qui n'est pas le lecteur, le temps du plein écran : le clavier et les lecteurs d'écran n'y vont plus. */
function isoler(lecteur: HTMLElement): () => void {
  const eteints: HTMLElement[] = [];
  for (let e: HTMLElement = lecteur; e.parentElement && e !== document.body; e = e.parentElement) {
    for (const voisin of e.parentElement.children) {
      if (voisin === e || !(voisin instanceof HTMLElement) || voisin.inert || /^(SCRIPT|STYLE)$/.test(voisin.tagName)) continue;
      voisin.inert = true;
      eteints.push(voisin);
    }
  }
  return () => eteints.forEach((e) => (e.inert = false));
}

/**
 * « Revoir une partie » : le vrai replay du jeu, seul (demande du pilote, 16 novembre 2026 : « je veux plus de film mais
 * uniquement le replay »). Le lecteur de replay d'OpenFront, construit par le site et servi sur son site à part
 * (src/lib/rejeu/lecteur-jeu.ts), est montré en grand, le bilan des Gaulois à sa droite et le fil « Entre Gaulois » dessous
 * (maquette validée par le pilote le 29 décembre 2026) ; en plein écran, bilan et fil s'ouvrent à son côté. Le robot du site rejoue toujours chaque
 * partie (son film reste sa matière : la fiche, la carte, les faits), mais le film n'est plus montré. Une partie dont le
 * replay n'est pas disponible le dit, avec le lien vers OpenFront. Les parties arrivent par la page, écrites au build : pas de
 * fichier lu au chargement, que le cache de GitHub Pages pourrait servir en retard.
 */
export default function RejeuPartie({ parties, enAttente, jours, base, portraits, insignes, flammes, fiches, ombre, vignettes }: Props) {
  const dernier = parties[0]?.partie ?? null;
  // Avant l'hydratation (et sans partie dans l'adresse), la plus récente : son titre et son cadre sont réservés d'emblée.
  const [partie, setPartie] = useState<string | null>(dernier);
  const [essai, setEssai] = useState(0);

  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    setPartie(partieDeLAdresse() ?? dernier);
    return suivreLaPartie((choisie, clic) => {
      setPartie(choisie ?? dernier);
      if (!clic) return;
      section.current?.scrollIntoView({ block: "start" });
      section.current?.focus({ preventScroll: true });
    });
  }, [dernier]);

  const infos = partie !== null ? (parties.find((p) => p.partie === partie) ?? null) : null;

  // Le replay de cette partie : sa fiche est demandée à son site avant de montrer le cadre. Jamais sur l'adresse de cette
  // page : le cadre laisse ses scripts tourner, ils ne doivent le faire qu'à part (src/lib/rejeu/lecteur-jeu.ts).
  const jeuDemande = infos?.jeu;
  const [jeuEtat, setJeuEtat] = useState<"verif" | "pret" | "absent" | "erreur">("verif");
  // La lecture d'office en × 8 (demande du pilote, 16 novembre 2026), décidée au moment de monter le cadre : jamais pour qui a
  // demandé moins d'animations (bouton pause de l'en-tête, ou réglage du système).
  const [enLecture, setEnLecture] = useState(false);
  const cadreDuJeu = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (jeuDemande === undefined) return;
    const fiche = ficheDuLecteur(jeuDemande);
    if (fiche === null || new URL(fiche).origin === window.location.origin) {
      setJeuEtat("absent");
      return;
    }
    let annule = false;
    setJeuEtat("verif");
    setEnLecture(!document.documentElement.classList.contains("fx-off") && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    fetch(fiche, { method: "HEAD", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" })
      .then((r) => {
        if (!annule) setJeuEtat(r.ok ? "pret" : "absent");
      })
      .catch(() => {
        // Le site du replay injoignable : pas une absence, une panne à réessayer.
        if (!annule) setJeuEtat("erreur");
      });
    return () => {
      annule = true;
    };
  }, [jeuDemande, essai]);

  // Le bouton pause de l'en-tête arrête le replay, comme le passage du système à « réduire les animations ». Le replay vient
  // d'un autre site : la pause lui est demandée par un message, que sa page n'accepte que d'ici et écoute dès son chargement ;
  // le cadre la redemande quand il a fini de charger (`onLoad`), au cas où le clic l'a précédé.
  const [animationsCoupees, setAnimationsCoupees] = useState(false);
  const coupees = useRef(false);
  coupees.current = animationsCoupees;
  const pauseDuJeu = () => {
    const f = cadreDuJeu.current;
    if (!f?.contentWindow) return;
    try {
      f.contentWindow.postMessage({ gal: "pause" }, new URL(f.src).origin);
    } catch {
      /* Un cadre sans adresse lisible : rien à arrêter. */
    }
  };
  useEffect(() => {
    const racine = document.documentElement;
    const reduire = matchMedia("(prefers-reduced-motion: reduce)");
    const relever = () => {
      const oui = racine.classList.contains("fx-off") || reduire.matches;
      coupees.current = oui;
      setAnimationsCoupees(oui);
      return oui;
    };
    relever();
    const changement = () => {
      if (relever()) pauseDuJeu();
    };
    const observateur = new MutationObserver(changement);
    observateur.observe(racine, { attributes: true, attributeFilter: ["class"] });
    reduire.addEventListener("change", changement);
    return () => {
      observateur.disconnect();
      reduire.removeEventListener("change", changement);
    };
  }, []);

  // Le plein écran : celui du navigateur ; là où il le refuse (iPhone), le lecteur remplit la fenêtre. Le cadre ne bouge pas
  // dans la page : le replay continue. À son côté, le fil ou le bilan, au choix.
  const lecteur = useRef<HTMLDivElement>(null);
  const boutonPlein = useRef<HTMLButtonElement>(null);
  const [plein, setPlein] = useState(false);
  const [cote, setCote] = useState<"" | "fil" | "bilan">("");
  const sortir = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setPlein(false);
    setCote("");
  };
  const entrer = async () => {
    setPlein(true);
    try {
      await lecteur.current?.requestFullscreen();
      await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
    } catch {
      /* Refusé : la fenêtre suffit. */
    }
  };
  useEffect(() => {
    if (!plein || !lecteur.current) return;
    const rallumer = isoler(lecteur.current);
    document.documentElement.classList.add("re-sans-defilement");
    const change = () => {
      if (!document.fullscreenElement) sortir();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") sortir();
    };
    document.addEventListener("fullscreenchange", change);
    window.addEventListener("keydown", touche);
    return () => {
      rallumer();
      document.documentElement.classList.remove("re-sans-defilement");
      document.removeEventListener("fullscreenchange", change);
      window.removeEventListener("keydown", touche);
      boutonPlein.current?.focus({ preventScroll: true });
    };
  }, [plein]);

  // Une autre partie choisie pendant le plein écran (retour arrière du navigateur) : la page revient, avec ses boutons.
  useEffect(() => sortir, [partie]);

  if (partie === null) return null;

  /** Un message à la place du replay, avec le lien vers OpenFront quand l'écran ne le donne pas déjà. */
  const probleme = (titre: string, texte: string | null, reessayer = false) => (
    <div class="re-probleme" role="alert" data-testid="rejeu-probleme">
      <p class="re-probleme-titre">{titre}</p>
      {texte && <p>{texte}</p>}
      {reessayer && (
        <button type="button" class="ps-bouton" onClick={() => setEssai(essai + 1)}>
          Réessayer
        </button>
      )}
      <a class="ps-bouton ps-bouton-sobre" href={replayUrl(partie)} rel="noopener" data-testid="rejeu-openfront">
        Voir sur OpenFront
      </a>
    </div>
  );

  if (infos === null) {
    return (
      <section ref={section} id="rejeu" class="re-seul ps-verre" tabIndex={-1}>
        {enAttente.includes(partie)
          ? probleme("Le replay de cette partie n'est pas disponible pour l'instant", null)
          : probleme("Pas de replay pour cette partie", `Seules les dernières parties se revoient, ${jours} jours au plus, environ une heure après leur fin.`)}
      </section>
    );
  }

  const jeu = infos.jeu;
  const pret = jeuEtat === "pret";
  const enPanne = jeuEtat === "absent" || jeuEtat === "erreur";
  const carte = mapLabel(infos.carte);
  const titre = `${carte}, ${fmtDayAndTime(infos.debut)}`;
  const vignette = vignettes.includes(mapKey(infos.carte)) ? `url("${base}/openfront/vignettes/${mapKey(infos.carte)}.webp")` : undefined;
  const avecFil = pret && infos.faits !== null && infos.faits > 0;
  // Les voisines dans la liste, la plus récente d'abord.
  const rang = parties.findIndex((p) => p.partie === infos.partie);
  const plusRecente = rang > 0 ? parties[rang - 1]! : null;
  const plusAncienne = parties[rang + 1] ?? null;
  const voisine = (p: PartieDuReplay, sens: "recente" | "ancienne") => (
    <a class="ps-bouton ps-bouton-sobre" href={adresseDeLaPartie(base, p.partie)} onClick={choisirAuClic} data-sens={sens} title={`${p.victoire ? "Victoire" : "Défaite"}, ${fmtDayAndTime(p.debut)}`} data-testid={`rejeu-${sens === "recente" ? "plus-recente" : "plus-ancienne"}`}>
      {sens === "recente" ? "Plus récente" : "Plus ancienne"} : {mapLabel(p.carte)}
    </a>
  );
  const choixDuCote = (quoi: "fil" | "bilan", nom: string) => (
    <button type="button" aria-pressed={cote === quoi} onClick={() => setCote(cote === quoi ? "" : quoi)}>
      {nom}
    </button>
  );
  return (
    <section ref={section} id="rejeu" class="re-tout" tabIndex={-1} aria-labelledby="rejeu-titre" aria-busy={jeuEtat === "verif"} data-testid="rejeu">
      <div class="re-tete">
        <h2 id="rejeu-titre">
          {carte}
          <span class="sr-only">, </span>
          <small>{fmtDayAndTime(infos.debut)}</small>
        </h2>
        <span class="re-ruban" data-resultat={infos.victoire ? "victoire" : "defaite"} data-testid="rejeu-resultat">
          {infos.victoire ? "Victoire" : "Défaite"}
        </span>
        <dl class="tnum">
          <div>
            <dt>Format</dt>
            <dd>{formatLabel(infos.equipes)}</dd>
          </div>
          <div>
            <dt>Gaulois</dt>
            <dd>
              {fmtInt(infos.gaulois)} sur {fmtInt(infos.joueurs)} joueurs
            </dd>
          </div>
          <div>
            <dt>Durée</dt>
            <dd>{dureeDite(infos.secondes)}</dd>
          </div>
          {infos.contre.length > 0 && (
            <div>
              <dt>Contre</dt>
              <dd>{clans(infos.contre)}</dd>
            </div>
          )}
          {infos.avec.length > 0 && (
            <div>
              <dt>Avec</dt>
              <dd>{clans(infos.avec)}</dd>
            </div>
          )}
        </dl>
      </div>
      <div ref={lecteur} class={`re-lecteur${plein ? " re-plein" : ""}`} data-cote={cote || undefined}>
        <div class="re-ecran" style={infos.forme ? { "--re-forme": String(infos.forme) } : undefined}>
          {/* Le vrai lecteur du jeu. Il vient d'un autre site : enfermé (`sandbox`), sans autre droit que ses scripts, son propre
              stockage et ses liens en nouvel onglet. Il part de lui-même en × 8, sauf pour qui veut moins d'animations, à qui il
              s'ouvre en pause. Le temps de vérifier sa fiche, ou s'il manque : la vignette de la carte. Son
              bandeau « © OpenFront and Contributors » reste visible. */}
          <div class="re-cadre" aria-busy={jeuEtat === "verif"} style={vignette ? { "--im": vignette } : undefined}>
            {pret && (
              <iframe
                key={partie}
                ref={cadreDuJeu}
                src={enLecture ? adresseEnLecture(jeu) : jeu}
                title={`Replay du jeu OpenFront : ${titre}`}
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                allow="fullscreen"
                allowFullScreen
                referrerpolicy="no-referrer"
                loading="lazy"
                data-testid="rejeu-jeu-cadre"
                onLoad={() => {
                  if (coupees.current) pauseDuJeu();
                }}
              />
            )}
            {jeuEtat === "absent" && probleme("Le replay de cette partie n'est pas disponible pour l'instant", null)}
            {jeuEtat === "erreur" && probleme("Le replay n'a pas pu être chargé", null, true)}
          </div>
          {(!enPanne || plein) && (
            <div class="re-barre">
              {!plein && (
                <>
                  <a class="ps-bouton ps-bouton-sobre" href={replayUrl(infos.partie)} rel="noopener" data-testid="rejeu-openfront">
                    Voir sur OpenFront
                  </a>
                  {/* Le lien n'est donné qu'une fois la fiche vérifiée sur le site du replay. */}
                  {pret && (
                    <a class="ps-bouton ps-bouton-sobre" href={animationsCoupees ? jeu : adresseEnLecture(jeu)} target="_blank" rel="noopener" data-testid="rejeu-jeu">
                      Dans un onglet
                      <span class="sr-only"> : le replay en grand</span>
                    </a>
                  )}
                </>
              )}
              {plein && (avecFil || infos.bilan) && (
                <div class="ps-choix" role="group" aria-label="À côté du replay">
                  {avecFil && choixDuCote("fil", "Entre Gaulois")}
                  {infos.bilan && choixDuCote("bilan", "Bilan")}
                </div>
              )}
              <button ref={boutonPlein} type="button" class="ps-bouton" disabled={!pret && !plein} onClick={() => (plein ? sortir() : void entrer())} data-testid="rejeu-plein-ecran">
                {plein ? "Quitter" : "Plein écran"}
                {plein && <span class="sr-only"> le plein écran</span>}
              </button>
            </div>
          )}
        </div>
        {/* Le bilan, seulement quand il est publié ; le fil, qui suit le replay, seulement quand le journal a des faits. */}
        {infos.bilan && <BilanDesGaulois key={`b${partie}`} partie={partie} adresse={`${base}/films/${partie}.bilan.json`} attendus={infos.gaulois} base={base} portraits={portraits} insignes={insignes} fiches={fiches} ombre={ombre} />}
        {avecFil && <JournalDeLaPartie key={`j${partie}`} partie={partie} victoire={infos.victoire} adresse={`${base}/films/${partie}.journal.json`} cadre={cadreDuJeu} origine={new URL(jeu).origin} portraits={portraits} insignes={insignes} flammes={flammes} ombre={ombre} />}
      </div>
      <nav class="re-voisines" aria-label="Autres parties à revoir" data-testid="rejeu-voisines">
        {plusAncienne && voisine(plusAncienne, "ancienne")}
        {plusRecente && voisine(plusRecente, "recente")}
      </nav>
    </section>
  );
}
