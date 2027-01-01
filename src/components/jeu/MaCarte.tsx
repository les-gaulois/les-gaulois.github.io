import { useEffect, useState } from "preact/hooks";
import { basePath, call } from "../../lib/compte/api";
import { tenueDuServeur, type Tenue } from "../../lib/gaulois";
import { cheminDesPaliers, NOMS_DES_INSIGNES } from "../../lib/jeu/paliers-de-victoires";
import { lireChiffresDuJoueur, tauxDeVictoire, victoiresEnMots, type ChiffresDeCarte, type LectureDesChiffres } from "../../lib/jeu/chiffres-de-carte";
import { nombreEcrit } from "../../lib/jeu/ecriture";
import { pointsEnMots } from "../../lib/points-du-membre";
import { fmtDate, fmtDateTime, fmtPct, fmtScore } from "../../lib/format";
import { cadreParId } from "../../lib/village/cadres";
import { finitionParId, lireMesCartes, type FinitionDuRayon } from "../../lib/village/cartes";
import { lireMesCadres } from "../../lib/village/cadres";
import { familierDe, lireMesFamiliers, type Familier } from "../../lib/village/familiers";
import type { CadreDeCarte } from "../../lib/fx/cadres-carte";
import { Loading, Problem } from "../compte/common";
import { BANNIERE_CHOISIE } from "../village/Bannieres";
import { CarteAnimee } from "../village/CarteAnimee";
import InsigneDeSaison from "../village/InsigneDeSaison";
import { InsignesDuDuelDuMembre } from "../village/duel-tableau/InsigneDuDuel";
import type { InsigneDuPass } from "../../lib/village/contrat";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import { useArrivee } from "./HallVivant";
import { HerosDuLobby } from "./LobbyDuJeu";
import { Icone, Insigne, Px } from "./Pixels";

/**
 * « Ma carte », la première partie du jeu « Mon Gaulois » (21 novembre 2026, fiche de projet et maquette validées par le
 * pilote) : la carte du joueur, la même que celle du podium de l'accueil, de sa fiche et de /macarte (son Gaulois, son
 * familier, sa bannière, le cadre et la finition achetés, `CarteAnimee`), et ses vrais chiffres de clan, ceux de sa fiche
 * (`src/lib/jeu/chiffres-de-carte.ts`) : victoires et défaites sous le tag, avec la barre vers le prochain des quatorze
 * paliers et leurs insignes ; série et record ; utilité moyenne, 100 étant la part moyenne d'un Gaulois ; niveau OpenFront
 * et prestige, tout le jeu ; les points rapportés au clan par ses parties, ceux de sa fiche.
 *
 * Rien d'inventé : un membre sans pseudo public a sa carte, sans chiffres ; un chiffre absent ne s'écrit pas (pas de zéro) ;
 * la date du relevé est écrite. Ni note globale, ni Elo, ni valeur tirée des cosmétiques.
 *
 * Depuis le 28 novembre 2026, « Ma carte » est aussi le hall du jeu (HallDuJeu.tsx) : `aile` (les tuiles du Gaulois, à gauche
 * de la carte) et `jouer` (celles où l'on joue, sous les chiffres) se posent dans sa grille.
 */

/** Ce qui fait la carte du joueur, lu au serveur. */
export interface CarteDuJoueur {
  tenue: Tenue | null;
  banniere: string | null;
  finition: FinitionDuRayon | null;
  cadre: CadreDeCarte | null;
  familier: Familier | null;
}

const SANS_CARTE: CarteDuJoueur = { tenue: null, banniere: null, finition: null, cadre: null, familier: null };

/**
 * La carte du joueur : relue à l'ouverture, chaque fois que `relire` change (le retour sur « Ma carte », après un achat),
 * quand il enregistre sa tenue ou choisit une bannière. Chaque fonction du serveur est lue à part : une en panne n'empêche
 * pas les autres. */
export function useCarteDuJoueur(actif: boolean, relire: number): CarteDuJoueur | null {
  const [carte, setCarte] = useState<CarteDuJoueur | null>(null);
  const [fois, setFois] = useState(0);
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    const lire = <T,>(fn: string, lecture: (r: unknown) => T | null): Promise<T | null> => call<unknown>(fn).then(lecture, () => null);
    void Promise.all([
      lire("get_mon_gaulois", tenueDuServeur),
      lire("get_mes_bannieres", (r) => {
        const porte = typeof r === "object" && r !== null ? (r as { porte?: unknown }).porte : null;
        return typeof porte === "string" && /^[a-z]+(-[a-z]+)*$/.test(porte) ? porte : null;
      }),
      lire("get_mes_cartes", (r) => finitionParId(lireMesCartes(r)?.porte ?? null)),
      lire("get_mes_cadres", (r) => cadreParId(lireMesCadres(r)?.porte ?? null)?.id ?? null),
      lire("get_mes_familiers", (r) => familierDe(lireMesFamiliers(r)?.porte ?? null)),
    ]).then(([tenue, banniere, finition, cadre, familier]) => {
      if (!vivant) return;
      setCarte({ ...SANS_CARTE, tenue, banniere, finition, cadre: (cadre as CadreDeCarte | null) ?? null, familier });
    });
    return () => {
      vivant = false;
    };
  }, [actif, relire, fois]);
  useEffect(() => {
    const encore = (): void => setFois((n) => n + 1);
    window.addEventListener("gal:gaulois-enregistre", encore);
    window.addEventListener(BANNIERE_CHOISIE, encore);
    return () => {
      window.removeEventListener("gal:gaulois-enregistre", encore);
      window.removeEventListener(BANNIERE_CHOISIE, encore);
    };
  }, []);
  return carte;
}

/** Les chiffres du joueur : `/village/chiffres.json` (construction du site), sous le pseudo de son profil OpenFront lié. */
function useChiffres(pseudo: string | null | undefined) {
  const [lu, setLu] = useState<LectureDesChiffres | "lecture">("lecture");
  const [fois, setFois] = useState(0);
  useEffect(() => {
    let vivant = true;
    void fetch(`${basePath()}/village/chiffres.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (raw: unknown) => vivant && setLu(lireChiffresDuJoueur(raw, pseudo)),
        () => vivant && setLu({ kind: "illisible" }),
      );
    return () => {
      vivant = false;
    };
  }, [pseudo, fois]);
  return { lu, relire: () => setFois((n) => n + 1) };
}

/** Une jauge du hall : son plein à sa vraie part dès l'affichage (une animation ne change jamais une valeur). */
function Jauge({ part, ton }: { part: number; ton: "or" | "violet" }) {
  return (
    <span class="hv-jauge" data-ton={ton} aria-hidden="true">
      <i style={`--part:${Math.max(0, Math.min(1, part))}`} />
    </span>
  );
}

/** Un grand chiffre : son insigne, le nombre en grand, son nom, ce qui vient ensuite à droite, puis la jauge. */
function Grand({ image, valeur, nom, note, suite, part, ton, dit, testid }: { image: preact.ComponentChildren; valeur: string; nom: string; note?: string; suite: preact.ComponentChildren; part: number; ton: "or" | "violet"; dit: string; testid: string }) {
  return (
    <div class="hv-grand" data-testid={testid} title={dit}>
      {image}
      <span class="hv-grand-tete" aria-hidden="true">
        <Px t={valeur} couleur="creme" relief="cerne" muet classe="hv-grand-valeur" />
        <Px t={nom} couleur="creme" relief="cerne" muet />
        {note && <small class="hv-grand-note">{note}</small>}
      </span>
      <span class="hv-grand-pied" aria-hidden="true">
        <Jauge part={part} ton={ton} />
        {suite && <span class="hv-grand-suite">{suite}</span>}
      </span>
      <p class="sr-only">{dit}</p>
    </div>
  );
}

/** Un petit chiffre : son icône, sa valeur ; la phrase entière au survol et aux lecteurs d'écran. */
function Petit({ icone, valeur, nom, dit, testid }: { icone: NomDeGrandeIcone; valeur: string; nom: string; dit: string; testid: string }) {
  return (
    <div class="hv-petit" data-testid={testid} title={dit}>
      <Icone nom={icone} />
      <span aria-hidden="true">
        <Px t={valeur} couleur="creme" relief="cerne" muet />
        <small>{nom}</small>
      </span>
      <p class="sr-only">{dit}</p>
    </div>
  );
}

/** Les chiffres sous la carte : les victoires et le niveau en grand, les autres en une ligne. */
function MesChiffres({ c, utiliteLe }: { c: ChiffresDeCarte; utiliteLe: string | null }) {
  const { points, serie, record, utilite: u, niveau: n } = c;
  const chemin = cheminDesPaliers(c.victoires);
  const taux = tauxDeVictoire(c);
  const vers = chemin.suivant;
  return (
    <>
      <Grand
        testid="ma-carte-victoires"
        image={chemin.atteint ? <Insigne rang={chemin.atteint.rang} nom={`Palier de ${nombreEcrit(chemin.atteint.seuil)} victoires : ${NOMS_DES_INSIGNES[chemin.atteint.rang]}`} /> : <Icone nom="victoire" />}
        valeur={nombreEcrit(c.victoires)}
        nom={c.victoires > 1 ? "Victoires" : "Victoire"}
        suite={
          vers && (
            <>
              <Px t={`Encore ${nombreEcrit(vers.seuil - c.victoires)}`} couleur="creme" muet />
              <Insigne rang={vers.rang} />
            </>
          )
        }
        part={chemin.part}
        ton="or"
        dit={`${victoiresEnMots(c.victoires)} sous le tag${vers ? `, prochain palier à ${nombreEcrit(vers.seuil)}` : ", dernier palier atteint"} ; ${nombreEcrit(c.defaites)} ${c.defaites > 1 ? "défaites" : "défaite"}${taux !== null ? `, ${fmtPct(taux)} de victoires` : ""}.`}
      />
      {n && (
        <Grand
          testid="ma-carte-niveau"
          image={<Icone nom="niveau" />}
          valeur={n.legende ? "Légende" : String(n.niveau)}
          nom={n.legende ? "" : "Niveau"}
          note="tout le jeu"
          suite={!n.legende && n.prestige > 0 && <Px t={`Prestige ${n.prestige}`} couleur="creme" muet />}
          part={n.legende ? 1 : n.niveau / 100}
          ton="violet"
          dit={n.legende ? "Compte OpenFront : Légende, tout le jeu." : `Compte OpenFront, tout le jeu : niveau ${n.niveau} sur 100, ${n.prestige > 0 ? `prestige ${n.prestige}` : "sans prestige"}.`}
        />
      )}
      {(serie || u || points) && (
        <div class="hv-petits">
          {serie && (
            <Petit
              testid="ma-carte-serie"
              icone="flamme"
              valeur={`${serie.victoires}${serie.auMoins ? " ou plus" : ""}`}
              nom={record ? `Série (max ${record.victoires}${record.auMoins ? " ou plus" : ""})` : "Série"}
              dit={`Série en cours : ${serie.auMoins ? "au moins " : ""}${victoiresEnMots(serie.victoires)} d'affilée sous le tag, au relevé du ${fmtDateTime(serie.releve)}${record ? ` ; record : ${record.auMoins ? "au moins " : ""}${victoiresEnMots(record.victoires)}, sur les parties lues depuis le ${fmtDate(record.luesDepuis)}` : ""}.`}
            />
          )}
          {u && <Petit testid="ma-carte-utilite" icone="utilite" valeur={nombreEcrit(u.moyenne)} nom="Utilité" dit={`Utilité moyenne : ${nombreEcrit(u.moyenne)}, sur ${nombreEcrit(u.parties)} ${u.parties > 1 ? "parties" : "partie"} à revoir ; 100 est la part moyenne d'un Gaulois${utiliteLe ? `, à jour du ${fmtDateTime(utiliteLe)}` : ""}.`} />}
          {points && <Petit testid="ma-carte-points" icone="points" valeur={fmtScore(points.points).replace(/\u00a0/g, " ")} nom="Points au clan" dit={`${pointsEnMots(points.points, fmtScore)} rapportés au clan : chaque partie jouée sous le tag depuis le ${fmtDate(points.luesDepuis)} compte tous ses points, sans partage.`} />}
        </div>
      )}
    </>
  );
}

export default function MaCarte({
  carte,
  pseudo,
  nom,
  insignesDeSaison = [],
  versLeVestiaire,
  quetes,
  decor,
  scenes,
}: {
  carte: CarteDuJoueur | null;
  pseudo: string | null | undefined;
  /** Le nom sur la plaque de la carte. */
  nom: string | null;
  /** Les insignes des saisons du pass dont le membre a pris le dernier palier (`get_mon_sentier`), le plus récent d'abord. */
  insignesDeSaison?: readonly InsigneDuPass[];
  versLeVestiaire: () => void;
  /** Ce qui attend le joueur, sous ses chiffres (LobbyDuJeu.tsx). */
  quetes?: preact.ComponentChildren;
  /** La clairière, derrière tout. */
  decor?: preact.ComponentChildren;
  /** Le hall : les scènes des parties (HallVivant.tsx), à côté de la carte et des chiffres. */
  scenes?: preact.ComponentChildren;
}) {
  const { lu, relire } = useChiffres(pseudo);
  const arrivee = useArrivee();
  const fond = carte?.banniere ? `--banniere:url("${basePath()}/bannieres/${carte.banniere}.png")` : undefined;
  const releve = lu !== "lecture" && lu.kind === "lus" ? lu.liste : null;
  return (
    <div ref={arrivee} class="lb" data-testid="ma-carte">
      {decor}
      {/* La carte, ses chiffres, puis les parties : l'ordre du téléphone et du clavier ; sur ordinateur, la carte est au milieu. */}
        <HerosDuLobby nom={nom} onSelect={versLeVestiaire}>
          {carte === null ? (
            <Loading label="Lecture de votre carte…" />
          ) : carte.tenue ? (
            <CarteAnimee tenue={carte.tenue} fond={fond} finition={carte.finition} familier={carte.familier} classe="hv-moi-image" />
          ) : null}
          {/* Les insignes gagnés (saison du pass, duelliste de la semaine), dans le coin de la tuile ; sans aucun, rien. */}
          <div class="hv-insignes" data-testid="ma-carte-insignes">
            {insignesDeSaison.map((i) => (
              <InsigneDeSaison key={i.saison} saison={i.saison} echelle={2} />
            ))}
            <InsignesDuDuelDuMembre echelle={2} />
          </div>
        </HerosDuLobby>
      <div class="lb-gauche">
        <section class="hv-chiffres" aria-labelledby="ma-carte-chiffres" data-testid="ma-carte-chiffres">
          {/* Le titre ne s'affiche plus (demande du pilote, 28 novembre 2026) : les lecteurs d'écran l'entendent encore. */}
          <h3 id="ma-carte-chiffres" class="sr-only">
            Mes chiffres
          </h3>
          {lu === "lecture" ? (
            <Loading label="Lecture de vos chiffres…" />
          ) : lu.kind === "lus" ? (
            <>
              <MesChiffres c={lu.chiffres} utiliteLe={lu.utilite} />
              {/* Plus de phrase sur la source (demande du pilote, 28 novembre 2026) : la date du relevé seule, qui doit rester
                  visible (CLAUDE.md, Données). */}
              {releve && (
                <p class="jeu-chiffres-note" data-testid="ma-carte-source">
                  Relevé du {fmtDateTime(releve)}
                </p>
              )}
            </>
          ) : lu.kind === "illisible" ? (
            <Problem message="Les chiffres ne répondent pas pour l'instant." onRetry={relire} />
          ) : (
            <p class="jeu-carte-sans" data-testid="ma-carte-sans-chiffres">
              {pseudo ? `Pas de chiffres : la liste du clan n'a pas de fiche publique au seul nom de « ${pseudo} », le pseudo de votre profil OpenFront lié.` : "Pas de chiffres : votre compte n'a pas encore de profil OpenFront lié."}
            </p>
          )}
        </section>
        {quetes}
      </div>
      {scenes}
    </div>
  );
}
