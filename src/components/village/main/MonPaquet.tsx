/**
 * « Mon paquet » de « La main de Gaulois » (maquette jouable v21 validée le 28 novembre 2026) : à gauche le paquet (ses trois
 * places enregistrées au serveur, ses compteurs, ses rôles, son familier compagnon, la raison de « Jouer » grisé toujours
 * visible, la liste où un clic retire une carte), à droite la garde-robe du membre (ses objets et les cartes de base, filtres
 * de rôle et de rareté, un clic ajoute) et ses familiers. Les règles sont celles du moteur (`refusDuPaquet`), dites avant
 * d'envoyer ; le serveur vérifie à nouveau chaque carte et le familier à l'enregistrement et au début de chaque partie.
 *
 * Version 3 (maquette « Duel aux mille decks » validée le 29 novembre 2026) : « Ton deck », à droite, pour le paquet choisi
 * (le paquet de départ, « DÉPART », ou un des trois enregistrés) : sa doctrine, son chef (les trois de tout Gaulois, puis
 * ceux des Gaulois uniques du membre), sa carte fétiche (une carte du paquet, jamais un piège) et sa réserve (trois cartes de
 * sa garde-robe hors du paquet), réglés par `reglerDeck` après `refusDuDeck`, dit en clair avant d'envoyer ; puis les règles,
 * dans un pli. Le serveur ne les rend qu'à partir de la version 3 (`EtatDeLaMain.decks`) : sans eux, l'écran reste celui d'avant.
 */
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, mainDeGaulois } from "../../../lib/compte/api";
import { errorMessage } from "../../../lib/compte/errors";
import { familierDe, type Familier } from "../../../lib/village/familiers";
import { PAQUETS_ENREGISTRES, type EtatDeLaMain, type NumeroDePaquet } from "../../../lib/village/contrat-main";
import { ficheDeLaMain, refusDeLAjout, reglesDuDeck, sansPoint, texteDuCompagnon } from "../../../lib/village/ecran-main";
import {
  CARTE_DE_LA_MAIN,
  CHEFS_DE_TOUS,
  DECK_NEUF,
  EMPLACEMENTS,
  NOMS_DES_CHEFS,
  NOMS_DES_DOCTRINES,
  PAQUET_MAX,
  PAQUET_MIN,
  PIEGE,
  PORTEURS_DES_CHEFS,
  RARES_MAX,
  RARETES,
  RESERVE_MAX,
  TEXTES_DES_CHEFS,
  TEXTES_DES_DOCTRINES,
  familierDuDuel,
  refusDuDeck,
  refusDuPaquet,
} from "../../../../supabase/functions/code-discord/duel/main/index";
import { IconeDeRarete } from "../IconeDeRarete";
import { CarteDuCompagnon, CarteDuDuel } from "./CartesDeLaMain";

const NOMS_DES_RARETES: readonly [string, string][] = [
  ["base", "Base"],
  ["commun", "Commun"],
  ["peu-commun", "Peu commun"],
  ["epique", "Épique"],
  ["mystique", "Mystique"],
  ["legendaire", "Légendaire"],
  ["saison", "Saison"],
  ["divin", "Divin"],
];
/** Le nom de chaque emplacement (version 2 des règles : il ne fait que les combinaisons). */
const NOMS_DES_ROLES: Readonly<Record<string, string>> = { arme: "Arme", tete: "Tête", haut: "Haut", pieds: "Pieds", bas: "Bas" };
const NUMEROS: readonly NumeroDePaquet[] = [1, 2, 3];

/** Un paquet : 0 celui de départ, 1 à 3 un paquet enregistré. */
type Numero = 0 | NumeroDePaquet;
interface Brouillon {
  cartes: string[];
  familier: string | null;
}
/** Le deck d'un paquet en cours de réglage (version 3). */
interface DeckEnCours {
  doctrine: number;
  chef: number;
  fetiche: string | null;
  reserve: string[];
}
type Vue = "cartes" | "familiers" | "deck";
const memes = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const icone = (nom: string, classe = "mg-ic"): JSX.Element => <i class={classe} aria-hidden="true" style={{ "--i": `var(--jeu-ic-${nom})` } as JSX.CSSProperties} />;
/** Le bonus de compagnon d'un familier que le duel connaît, ou null. */
function texteDe(f: Familier): string | null {
  const c = familierDuDuel(f.id);
  return c ? texteDuCompagnon(c[0], c[1]) : null;
}
/** Le deck enregistré d'un paquet, ou celui d'un paquet neuf. */
function deckDe(etat: EtatDeLaMain, n: Numero): DeckEnCours {
  const d = etat.decks?.find((x) => x.numero === n);
  return d ? { doctrine: d.doctrine, chef: d.chef, fetiche: d.fetiche, reserve: [...d.reserve] } : { ...DECK_NEUF, reserve: [] };
}
const memeDeck = (a: DeckEnCours, b: DeckEnCours): boolean => a.doctrine === b.doctrine && a.chef === b.chef && a.fetiche === b.fetiche && memes(a.reserve, b.reserve);

export default function MonPaquet({ etat, onEtat, jouer }: { etat: EtatDeLaMain; onEtat: (e: EtatDeLaMain) => void; jouer: (n: Numero) => void }) {
  const [numero, setNumero] = useState<Numero>(() => etat.paquets[0]?.numero ?? 1);
  const [brouillons, setBrouillons] = useState<Record<NumeroDePaquet, Brouillon>>(() => {
    const b = {} as Record<NumeroDePaquet, Brouillon>;
    for (const n of NUMEROS) {
      const x = etat.paquets.find((p) => p.numero === n);
      b[n] = x ? { cartes: [...x.cartes], familier: x.familier } : { cartes: [], familier: etat.depart.familier && etat.familiers.includes(etat.depart.familier) ? etat.depart.familier : null };
    }
    return b;
  });
  const [decks, setDecks] = useState<Record<Numero, DeckEnCours>>(() => ({ 0: deckDe(etat, 0), 1: deckDe(etat, 1), 2: deckDe(etat, 2), 3: deckDe(etat, 3) }));
  const [filtre, setFiltre] = useState<{ vue: Vue; role: string | null; rarete: string | null }>({ vue: "cartes", role: null, rarete: null });
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const grille = useRef<HTMLDivElement>(null);
  const ecran = useRef<HTMLDivElement>(null);
  const [mesure, setMesure] = useState({ etroit: false, h: 600 });
  useLayoutEffect(() => {
    const el = ecran.current;
    if (!el) return;
    const regler = (): void => {
      const etroit = (el.parentElement?.getBoundingClientRect().width ?? 1000) < 720;
      const h = Math.max(360, Math.floor(window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 14));
      setMesure((m) => (m.etroit === etroit && m.h === h ? m : { etroit, h }));
    };
    regler();
    const o = typeof ResizeObserver === "function" ? new ResizeObserver(regler) : null;
    if (el.parentElement) o?.observe(el.parentElement);
    window.addEventListener("resize", regler);
    return () => {
      o?.disconnect();
      window.removeEventListener("resize", regler);
    };
  }, []);

  // Le deck ne se règle qu'avec un serveur de la version 3 ; le paquet de départ ne se choisit ici que pour lui.
  const avecDeck = etat.decks !== undefined;
  const depart = numero === 0;
  const duDepart = useMemo<Brouillon>(() => ({ cartes: [...etat.depart.cartes], familier: etat.depart.familier }), [etat.depart]);
  const b = numero === 0 ? duDepart : brouillons[numero];
  const enregistre = numero === 0 ? null : (etat.paquets.find((p) => p.numero === numero) ?? null);
  const modifie = numero !== 0 && (!enregistre || !memes(enregistre.cartes, b.cartes) || enregistre.familier !== b.familier);
  const refus = depart ? null : refusDuPaquet(b.cartes);
  const changer = (x: Partial<Brouillon>): void => {
    if (numero === 0) return;
    setBrouillons((t) => ({ ...t, [numero]: { ...t[numero], ...x } }));
  };

  const deck = decks[numero];
  const deckModifie = avecDeck && !memeDeck(deck, deckDe(etat, numero));
  const chefsPermis = etat.chefs ?? CHEFS_DE_TOUS;
  const refusDeck = avecDeck ? (refusDuDeck(b.cartes, deck) ?? (deck.chef > 0 && !chefsPermis.includes(deck.chef) ? errorMessage("chef_non_possede") : null)) : null;
  const changerLeDeck = (x: Partial<DeckEnCours>): void => {
    setDecks((t) => ({ ...t, [numero]: { ...t[numero], ...x } }));
    setMessage(null);
  };
  const vue: Vue = depart ? "deck" : filtre.vue;

  const collection = useMemo(() => {
    const ids = etat.collection.filter((id) => CARTE_DE_LA_MAIN.has(id));
    return ids.sort((x, y) => {
      const a = CARTE_DE_LA_MAIN.get(x)!;
      const c = CARTE_DE_LA_MAIN.get(y)!;
      return a.slot - c.slot || a.rar - c.rar || a.rang - c.rang;
    });
  }, [etat.collection]);
  const familiers = useMemo(() => etat.familiers.map((id) => familierDe(id)).filter((f): f is Familier => !!f && texteDe(f) !== null), [etat.familiers]);
  const compte = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of b.cartes) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [b.cartes]);
  const filtrees = (ids: readonly string[]): string[] =>
    ids.filter((id) => {
      const f = ficheDeLaMain(id);
      return f && (!filtre.role || f.emplacement === filtre.role) && (!filtre.rarete || f.rarete === filtre.rarete);
    });

  const ajouter = (id: string): void => {
    const nouveau = [...b.cartes, id];
    const r = refusDeLAjout(nouveau, refusDuPaquet, PAQUET_MIN);
    if (r) return setMessage(sansPoint(r));
    changer({ cartes: nouveau });
    setMessage(null);
  };
  const retirer = (id: string): void => {
    const i = b.cartes.lastIndexOf(id);
    if (i < 0) return;
    changer({ cartes: [...b.cartes.slice(0, i), ...b.cartes.slice(i + 1)] });
    setMessage(null);
  };
  /** Fait du paquet enregistré choisi le paquet de défense. */
  const enDefense = async (): Promise<void> => {
    if (envoi || numero === 0) return;
    setEnvoi(true);
    try {
      const r = await mainDeGaulois.choisirDefense(numero);
      onEtat({ ...etat, paquets: r.paquets });
      setMessage(null);
    } catch (e) {
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
    } finally {
      setEnvoi(false);
    }
  };
  /**
   * Enregistre ce qui a changé : le paquet (1 à 3), puis son deck, que le serveur vérifie sur le paquet enregistré. Les
   * raisons d'un refus se disent avant d'envoyer ; l'écran garde les paquets et les decks que le serveur rend.
   */
  const enregistrer = async (avecLePaquet: boolean, avecLeDeck: boolean): Promise<boolean> => {
    if (envoi) return false;
    if (avecLePaquet && refus) {
      setMessage(sansPoint(refus));
      return false;
    }
    if (avecLeDeck && refusDeck) {
      setMessage(sansPoint(refusDeck));
      return false;
    }
    setEnvoi(true);
    let paquets = etat.paquets;
    try {
      if (avecLePaquet && numero !== 0) paquets = (await mainDeGaulois.enregistrerPaquet(numero, b.cartes, b.familier)).paquets;
      const rendus = avecLeDeck ? (await mainDeGaulois.reglerDeck(numero, deck.doctrine, deck.chef, deck.fetiche, deck.reserve)).decks : etat.decks;
      onEtat({ ...etat, paquets, decks: rendus });
      setMessage(null);
      return true;
    } catch (e) {
      if (paquets !== etat.paquets) onEtat({ ...etat, paquets });
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
      return false;
    } finally {
      setEnvoi(false);
    }
  };
  const aEnregistrer = modifie || deckModifie;
  const allerAuxFamiliers = (): void => {
    setFiltre({ vue: "familiers", role: null, rarete: null });
    if (grille.current) grille.current.scrollTop = 0;
  };
  useEffect(() => {
    if (grille.current) grille.current.scrollTop = 0;
  }, [filtre, numero]);

  const rares = b.cartes.filter((id) => CARTE_DE_LA_MAIN.get(id)?.rare).length;
  const familier = b.familier ? familierDe(b.familier) : null;
  const texteDuMien = familier ? texteDe(familier) : null;
  const dits = [message, refus ? sansPoint(refus) : null, enregistre?.refus && !modifie ? sansPoint(errorMessage(enregistre.refus)) : null, refusDeck ? sansPoint(refusDeck) : null].filter((x): x is string => !!x);
  const pret = !dits.length;

  const filtreBouton = (quoi: "role" | "rarete", valeur: string | null, label: string, dessin: JSX.Element): JSX.Element => {
    const actif = filtre[quoi] === valeur;
    return (
      <button key={`${quoi}-${valeur}`} type="button" class={`jeu-btn jeu-n9 jeu-btn-ic mg-filtre ${actif ? "" : "jeu-btn-bleu"}`} aria-pressed={actif ? "true" : "false"} aria-label={label} title={label} onClick={() => setFiltre({ ...filtre, [quoi]: valeur })}>
        {dessin}
      </button>
    );
  };
  const choisirLePaquet = (n: Numero): void => {
    setNumero(n);
    setMessage(null);
  };
  const vues: readonly (readonly [Vue, string])[] = [
    ...(depart
      ? []
      : ([
          ["cartes", "CARTES"],
          ["familiers", "FAMILIERS"],
        ] as const)),
    ...(avecDeck ? ([["deck", "TON DECK"]] as const) : []),
  ];

  return (
    <div ref={ecran} class={`mg-pq ${mesure.etroit ? "mg-pq-etroit" : ""}`} style={{ "--h": `${mesure.h}px` } as JSX.CSSProperties} data-testid="main-paquet">
      <div class="jeu-panneau jeu-n9 mg-pq-gauche" role="group" aria-label="Mon paquet">
        <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-pq-titre">
          <Px t="MON PAQUET" couleur="creme" />
        </span>
        <div class="mg-pq-places" role="group" aria-label={`Le paquet de départ et les ${PAQUETS_ENREGISTRES} paquets enregistrés`}>
          {/* Avec « DÉPART », la rangée se lit seule et tient sur une ligne. */}
          {!avecDeck && <Px t="PAQUET" couleur="doux" muet />}
          {avecDeck && (
            <button
              type="button"
              class={`jeu-btn jeu-n9 mg-pq-place ${depart ? "" : "jeu-btn-bleu"}`}
              aria-pressed={depart ? "true" : "false"}
              aria-label={`Le paquet de départ, ${etat.depart.cartes.length} cartes`}
              title={`Le paquet de départ : ${etat.depart.cartes.length} cartes`}
              onClick={() => choisirLePaquet(0)}
              data-testid="main-place-0"
            >
              <Px t="DÉPART" couleur={depart ? "encre" : "creme"} muet />
            </button>
          )}
          {NUMEROS.map((n) => {
            const actif = n === numero;
            const x = etat.paquets.find((p) => p.numero === n);
            return (
              <button
                key={n}
                type="button"
                class={`jeu-btn jeu-n9 mg-pq-place ${actif ? "" : "jeu-btn-bleu"}`}
                aria-pressed={actif ? "true" : "false"}
                aria-label={`Paquet ${n}${x ? `, ${x.cartes.length} cartes${x.defense ? ", paquet de défense" : ""}` : ", vide"}`}
                title={x ? `Paquet ${n} : ${x.cartes.length} cartes` : `Paquet ${n} : vide`}
                onClick={() => choisirLePaquet(n)}
                data-testid={`main-place-${n}`}
              >
                <Px t={String(n)} couleur={actif ? "encre" : "creme"} muet />
              </button>
            );
          })}
        </div>
        <div class="mg-pq-comptes">
          <span class="mg-pq-grand">
            <Px t={`${b.cartes.length} ${b.cartes.length > 1 ? "CARTES" : "CARTE"}`} couleur="or" />
          </span>
          <Px t={`DE ${PAQUET_MIN} À ${PAQUET_MAX}, RARES : ${rares} SUR ${RARES_MAX}`} couleur="doux" />
        </div>
        <div class="mg-pq-roles">
          {EMPLACEMENTS.map((e) => {
            const k = b.cartes.filter((id) => ficheDeLaMain(id)?.emplacement === e).length;
            return (
              <span key={e} class="mg-pq-role" title={`${NOMS_DES_ROLES[e]} : ${k}`}>
                {icone(`rayon-${e}`)}
                <Px t={String(k)} couleur="texte" dit={`${NOMS_DES_ROLES[e]} : ${k}`} />
              </span>
            );
          })}
        </div>
        <div class="mg-pq-familier" role="group" aria-label="Ton familier">
          {familier && texteDuMien ? (
            <div class="mg-carte mg-cc mg-pq-familier-carte">
              <CarteDuCompagnon familier={familier} texte={texteDuMien} />
            </div>
          ) : (
            <span class="mg-pq-familier-vide" aria-hidden="true" />
          )}
          <div class="mg-pq-familier-texte">
            <Px t="TON FAMILIER" couleur="doux" />
            <b>{familier ? familier.nom : "Aucun"}</b>
            <span>{texteDuMien ?? (familiers.length ? "Choisis-en un : son bonus vaut tout le duel." : "Un familier s'obtient dans son booster.")}</span>
            {!depart && familiers.length > 0 && (
              <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-pq-changer" aria-label="Choisir un autre familier" onClick={allerAuxFamiliers} data-testid="main-changer-familier">
                <Px t="CHANGER" couleur="creme" muet />
              </button>
            )}
          </div>
        </div>
        <div class="mg-pq-etat" role="status">
          {pret ? (
            <span class="mg-pq-pret">
              <Px t={aEnregistrer ? "PAS ENREGISTRÉ" : "PRÊT À JOUER"} couleur="texte" plie />
            </span>
          ) : (
            dits.map((t, i) => (
              <span key={i} class="mg-pq-dit">
                <Px t={t.toUpperCase()} couleur={i ? "doux" : "or"} plie />
              </span>
            ))
          )}
          {/* Le paquet de défense (un seul ; le premier enregistré l'est d'abord) : un paquet enregistré tel quel peut le devenir. */}
          {enregistre && !modifie && (
            <span class="mg-pq-defense">
              {enregistre.defense ? (
                <Px t="PAQUET DE DÉFENSE" couleur="doux" plie />
              ) : (
                <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9" aria-disabled={envoi ? "true" : "false"} title="En faire ton paquet de défense" onClick={() => void enDefense()} data-testid="main-en-defense">
                  <Px t="EN DÉFENSE" couleur="creme" />
                </button>
              )}
            </span>
          )}
        </div>
        <div class="mg-pq-boutons">
          <button
            type="button"
            class="jeu-btn jeu-n9"
            aria-disabled={refus || envoi || (!modifie && enregistre?.refus) ? "true" : "false"}
            title={refus ? sansPoint(refus) : depart ? "Jouer contre la machine avec le paquet de départ" : "Jouer contre la machine avec ce paquet"}
            onClick={async () => {
              if (envoi) return;
              if (refus) return setMessage(sansPoint(refus));
              if (aEnregistrer && !(await enregistrer(modifie, deckModifie))) return;
              jouer(numero);
            }}
            data-testid="main-paquet-jouer"
          >
            <Px t="JOUER" couleur="encre" />
          </button>
          {(!depart || avecDeck) && (
            <button
              type="button"
              class="jeu-btn jeu-btn-bleu jeu-n9"
              aria-disabled={(modifie && refus) || envoi || !aEnregistrer ? "true" : "false"}
              title={!aEnregistrer ? "Déjà enregistré" : modifie && refus ? sansPoint(refus) : depart ? "Enregistrer le deck" : "Enregistrer ce paquet et son deck"}
              onClick={() => {
                if (!aEnregistrer || envoi) return;
                void enregistrer(modifie, deckModifie);
              }}
              data-testid="main-enregistrer"
            >
              <Px t="ENREGISTRER" couleur="creme" />
            </button>
          )}
          {!depart && (
            <button
              type="button"
              class="jeu-btn jeu-btn-bleu jeu-n9"
              title="Les cartes du paquet de départ que tu as"
              onClick={() => {
                const a = new Set(etat.collection);
                changer({ cartes: etat.depart.cartes.filter((id) => a.has(id)) });
                setMessage(null);
              }}
            >
              <Px t="LA TROUPE" couleur="creme" />
            </button>
          )}
        </div>
        <div class="mg-pq-liste" role="group" aria-label={depart ? "Les cartes du paquet de départ" : "Les cartes du paquet : un clic en retire une"}>
          {[...compte.keys()]
            .sort((x, y) => collection.indexOf(x) - collection.indexOf(y))
            .map((id) => {
              const f = ficheDeLaMain(id);
              if (!f) return null;
              const k = compte.get(id) ?? 0;
              const contenu = (
                <>
                  {icone(`rayon-${f.emplacement}`, "mg-role")}
                  {f.rarete !== "base" ? <IconeDeRarete rarete={f.rarete} echelle={1.6} classe="mg-rar" /> : <span class="mg-rar" />}
                  <span class="mg-pq-nom">{f.nom}</span>
                  <span class="mg-pq-fois">{k > 1 ? `${k} fois` : ""}</span>
                </>
              );
              return depart ? (
                <span key={id} class="mg-pq-ligne mg-pq-ligne-fixe" data-r={f.rarete}>
                  {contenu}
                </span>
              ) : (
                <button key={id} type="button" class="mg-pq-ligne" data-r={f.rarete} aria-label={`Retirer ${f.nom}${k > 1 ? `, ${k} fois dans le paquet` : ""}`} title={`Retirer ${f.nom}`} onClick={() => retirer(id)}>
                  {contenu}
                </button>
              );
            })}
        </div>
      </div>
      <div class="mg-pq-droite">
        <div class="mg-pq-filtres">
          <div class="mg-pq-filtre mg-pq-vue" role="group" aria-label={avecDeck ? "Cartes, familiers ou ton deck" : "Cartes ou familiers"}>
            {vues.map(([v, t]) => {
              const actif = vue === v;
              return (
                <button key={v} type="button" class={`jeu-btn jeu-n9 mg-vue ${actif ? "" : "jeu-btn-bleu"}`} aria-pressed={actif ? "true" : "false"} onClick={() => setFiltre({ vue: v, role: null, rarete: filtre.rarete })} data-testid={`main-vue-${v}`}>
                  <Px t={t} couleur={actif ? "encre" : "creme"} muet />
                </button>
              );
            })}
          </div>
          {vue !== "familiers" && (
            <div class="mg-pq-filtre" role="group" aria-label={vue === "deck" ? "Le rôle des cartes proposées pour la réserve" : "Le rôle"}>
              {filtreBouton("role", null, "Tous les rôles", icone("rayon-tout"))}
              {EMPLACEMENTS.map((e) => filtreBouton("role", e, NOMS_DES_ROLES[e]!, icone(`rayon-${e}`)))}
            </div>
          )}
          <div class="mg-pq-filtre" role="group" aria-label={vue === "deck" ? "La rareté des cartes proposées pour la réserve" : "La rareté"}>
            {filtreBouton("rarete", null, "Toutes les raretés", icone("rayon-tout"))}
            {NOMS_DES_RARETES.filter(([r]) => (vue === "familiers" ? r !== "base" && r !== "saison" && r !== "divin" : true)).map(([r, nom]) =>
              filtreBouton("rarete", r, nom, r === "base" ? <Px t="B" couleur="creme" muet /> : <IconeDeRarete rarete={r} echelle={2} classe="mg-ic-rar" />),
            )}
          </div>
        </div>
        {vue === "deck" ? (
          <div ref={grille} class="mg-pq-deck" role="group" aria-label="Ton deck" data-testid="main-deck">
            <TonDeck
              paquet={b.cartes}
              deck={deck}
              changer={changerLeDeck}
              chefsPermis={chefsPermis}
              proposees={filtrees(collection.filter((id) => !compte.has(id) && !deck.reserve.includes(id)))}
              dit={message ?? (refusDeck ? sansPoint(refusDeck) : null)}
              aEnregistrer={aEnregistrer}
              envoi={envoi}
              enregistrer={() => {
                if (!aEnregistrer || envoi) return;
                void enregistrer(modifie, deckModifie);
              }}
              dire={setMessage}
            />
          </div>
        ) : (
          <div ref={grille} class="mg-pq-grille" role="group" aria-label={vue === "familiers" ? "Tes familiers : un clic choisit celui du paquet" : "Ta garde-robe : un clic ajoute une carte au paquet"} data-testid="main-grille">
            {vue === "cartes" &&
              filtrees(collection).map((id) => {
                const k = compte.get(id) ?? 0;
                return (
                  <div key={id} class={`mg-carte mg-cc ${k ? "mg-dedans" : ""}`} data-r={RARETES[CARTE_DE_LA_MAIN.get(id)!.rar]}>
                    <CarteDuDuel id={id} bouton={{ onClick: () => ajouter(id), "aria-pressed": k ? "true" : "false", "data-id": id }} />
                    {k > 0 && (
                      <span class="mg-compte mg-pq-n">
                        <Px t={String(k)} couleur="creme" dit={`${k} dans le paquet`} />
                      </span>
                    )}
                  </div>
                );
              })}
            {vue === "familiers" && (
              <>
                <button
                  type="button"
                  class={`jeu-btn jeu-n9 mg-pq-aucun ${b.familier ? "jeu-btn-bleu" : ""}`}
                  aria-pressed={b.familier ? "false" : "true"}
                  onClick={() => {
                    changer({ familier: null });
                    setMessage(null);
                  }}
                >
                  <Px t="AUCUN" couleur={b.familier ? "creme" : "encre"} />
                </button>
                {familiers
                  .filter((f) => !filtre.rarete || f.rarete === filtre.rarete)
                  .map((f) => (
                    <div key={f.id} class={`mg-carte mg-cc mg-familier-choix ${b.familier === f.id ? "mg-dedans" : ""}`} data-familier={f.id}>
                      <CarteDuCompagnon
                        familier={f}
                        texte={texteDe(f) ?? ""}
                        bouton={{
                          onClick: () => {
                            changer({ familier: f.id });
                            setMessage(null);
                          },
                          "aria-pressed": b.familier === f.id ? "true" : "false",
                        }}
                      />
                    </div>
                  ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Ton deck (version 3) ---------- */

/** Un choix du deck (une doctrine, un chef) : un bouton qui reste enfoncé. */
function Choix({ actif, onClick, titre, children }: { actif: boolean; onClick: () => void; titre?: string; children: string }) {
  return (
    <button type="button" class="mg-deck-choix" aria-pressed={actif ? "true" : "false"} title={titre} onClick={onClick}>
      {children}
    </button>
  );
}

/** Les règles du deck en mots, tirées du moteur une fois. */
const REGLES_DU_DECK = reglesDuDeck();

/**
 * Le deck du paquet choisi : sa doctrine, son chef, sa fétiche (une carte du paquet ; un piège ne peut pas l'être) et sa
 * réserve (des cartes de la garde-robe hors du paquet, les filtres de rôle et de rareté choisissent celles qui sont proposées),
 * puis les règles dans un pli. Chaque refus se dit avant d'envoyer (`refusDuDeck`).
 */
function TonDeck({
  paquet,
  deck,
  changer,
  chefsPermis,
  proposees,
  dit,
  aEnregistrer,
  envoi,
  enregistrer,
  dire,
}: {
  paquet: readonly string[];
  deck: DeckEnCours;
  changer: (x: Partial<DeckEnCours>) => void;
  chefsPermis: readonly number[];
  proposees: readonly string[];
  dit: string | null;
  aEnregistrer: boolean;
  envoi: boolean;
  enregistrer: () => void;
  dire: (t: string | null) => void;
}) {
  const fetiches = [...new Set(paquet)];
  // Les chefs des Gaulois uniques que le membre a, et celui du deck s'il ne l'a plus (le refus le dit).
  const uniques = [...new Set([...chefsPermis, deck.chef])].filter((k) => k > 0 && !CHEFS_DE_TOUS.includes(k)).sort((x, y) => x - y);
  const basculerLaReserve = (id: string): void => {
    if (deck.reserve.includes(id)) return changer({ reserve: deck.reserve.filter((x) => x !== id) });
    const reserve = [...deck.reserve, id];
    const r = refusDuDeck(paquet, { ...deck, reserve });
    if (r) return dire(sansPoint(r));
    changer({ reserve });
  };
  const R = REGLES_DU_DECK;
  return (
    <div class="mg-deck">
      <div class="mg-deck-tete">
        <h4 class="mg-deck-titre">
          <Px t="TON DECK" couleur="texte" />
        </h4>
        <span class="mg-deck-etat" role="status">
          <Px t={(dit ?? (aEnregistrer ? "Pas enregistré" : "Enregistré")).toUpperCase()} couleur={dit ? "or" : "doux"} plie />
        </span>
        <button
          type="button"
          class="jeu-btn jeu-btn-bleu jeu-n9"
          aria-disabled={!aEnregistrer || envoi ? "true" : "false"}
          title={aEnregistrer ? "Enregistrer ce paquet et son deck" : "Déjà enregistré"}
          onClick={enregistrer}
          data-testid="main-deck-enregistrer"
        >
          <Px t="ENREGISTRER" couleur="creme" />
        </button>
      </div>

      <section class="jeu-panneau jeu-n9 mg-deck-bloc" aria-labelledby="mg-deck-doctrine">
        <h5 id="mg-deck-doctrine">Doctrine</h5>
        <p class="mg-deck-aide">Une pour tout le duel.</p>
        <div class="mg-deck-boutons">
          {NOMS_DES_DOCTRINES.map((nom, d) => (
            <Choix key={nom} actif={deck.doctrine === d} titre={TEXTES_DES_DOCTRINES[d]} onClick={() => changer({ doctrine: d })}>
              {nom}
            </Choix>
          ))}
        </div>
        <p class="mg-deck-texte">{TEXTES_DES_DOCTRINES[deck.doctrine]}</p>
      </section>

      <section class="jeu-panneau jeu-n9 mg-deck-bloc" aria-labelledby="mg-deck-chef">
        <h5 id="mg-deck-chef">Chef</h5>
        <p class="mg-deck-aide">Ton Gaulois, hors de la main : un pouvoir une fois par duel, par le bouton « CHEF ».</p>
        <div class="mg-deck-boutons">
          {[0, ...CHEFS_DE_TOUS].map((k) => (
            <Choix key={k} actif={deck.chef === k} titre={TEXTES_DES_CHEFS[k]} onClick={() => changer({ chef: k })}>
              {NOMS_DES_CHEFS[k] ?? ""}
            </Choix>
          ))}
        </div>
        {uniques.length > 0 ? (
          <>
            <p class="mg-deck-sous">Tes Gaulois uniques</p>
            <div class="mg-deck-boutons">
              {uniques.map((k) => (
                <Choix key={k} actif={deck.chef === k} titre={TEXTES_DES_CHEFS[k]} onClick={() => changer({ chef: k })}>
                  {`${PORTEURS_DES_CHEFS[k] ?? ""} : ${NOMS_DES_CHEFS[k] ?? ""}`}
                </Choix>
              ))}
            </div>
          </>
        ) : (
          <p class="mg-deck-aide">Chaque Gaulois unique apporte son chef.</p>
        )}
        <p class="mg-deck-texte">{`${NOMS_DES_CHEFS[deck.chef] ?? ""} : ${TEXTES_DES_CHEFS[deck.chef] ?? ""}`}</p>
      </section>

      <section class="jeu-panneau jeu-n9 mg-deck-bloc" aria-labelledby="mg-deck-fetiche">
        <h5 id="mg-deck-fetiche">Carte fétiche</h5>
        <p class="mg-deck-aide">Une carte de ton paquet compte une rareté au-dessus. Un piège ne peut pas l'être.</p>
        <div class="mg-deck-cartes">
          {fetiches.map((id) => {
            const piege = CARTE_DE_LA_MAIN.get(id)?.effet === PIEGE;
            const choisie = deck.fetiche === id;
            return (
              <div key={id} class={`mg-carte mg-cc mg-deck-carte ${choisie ? "mg-dedans" : ""} ${piege ? "mg-deck-grise" : ""}`}>
                <CarteDuDuel
                  id={id}
                  fetiche={choisie}
                  bouton={{
                    onClick: () => (piege ? dire("Un piège ne peut pas être fétiche") : changer({ fetiche: choisie ? null : id })),
                    "aria-pressed": choisie ? "true" : "false",
                    "aria-disabled": piege ? "true" : "false",
                    title: piege ? "Un piège ne peut pas être fétiche" : choisie ? "Retirer la fétiche" : "Choisir comme fétiche",
                  }}
                />
                {choisie && (
                  <span class="mg-insigne mg-insigne-fetiche">
                    <Px t="FÉTICHE" couleur="encre" dit="Ta fétiche" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section class="jeu-panneau jeu-n9 mg-deck-bloc" aria-labelledby="mg-deck-reserve">
        <h5 id="mg-deck-reserve">Réserve</h5>
        <p class="mg-deck-aide">{`${RESERVE_MAX} cartes de ta garde-robe hors du paquet. Une fois par duel, une carte de ta main contre une de la réserve. Choisies : ${deck.reserve.length} sur ${RESERVE_MAX}.`}</p>
        <div class="mg-deck-cartes">
          {[...deck.reserve, ...proposees].map((id) => {
            const dedans = deck.reserve.includes(id);
            return (
              <div key={id} class={`mg-carte mg-cc mg-deck-carte ${dedans ? "mg-dedans" : ""}`}>
                <CarteDuDuel id={id} bouton={{ onClick: () => basculerLaReserve(id), "aria-pressed": dedans ? "true" : "false", title: dedans ? "Retirer de la réserve" : "Mettre dans la réserve" }} />
              </div>
            );
          })}
        </div>
      </section>

      <details class="fold mg-deck-regles" data-testid="main-deck-regles">
        <summary>Les règles du deck</summary>
        <h5>{`${R.pieges.length} pièges`}</h5>
        <p>Une carte sur trois, de la base au mystique, est un piège : sa sorte se tire parmi celles de sa rareté.</p>
        <ul>
          {R.pieges.map((x) => (
            <li key={x.nom}>
              <b>{x.nom}</b> ({x.precision}) : {x.texte}
            </li>
          ))}
        </ul>
        <h5>Les défenses</h5>
        <p>Les pièges visent toujours le plus gros multiplicateur d'en face. Ils ratent, dans l'ordre, contre le chef d'en face (contre-espion, armure de bronze), le leurre (silo compris) et le bouclier. Un leurre qui n'a rien arrêté vole comme un corsaire.</p>
        <h5>{`${R.genres.length} bonus`}</h5>
        <p>Chaque emplacement a sa condition : l'arme multiplie plus si tu es devant, la tête dans une pose de 5 cartes, le haut si tu es derrière, les pieds après une manche gagnée, le bas dès la manche 6. Une carte sans piège sur deux garde ce bonus classique ; l'autre prend l'un des deux genres de son emplacement, et les légendaires, de saison et divines le second, le plus fort. Les chiffres sont ceux d'une carte épique.</p>
        <ul>
          {R.genres.map((x) => (
            <li key={x.nom}>
              <b>{x.nom}</b> ({x.precision}) : {x.texte}
            </li>
          ))}
        </ul>
        <h5>{`${R.doctrines.length} doctrines`}</h5>
        <ul>
          {R.doctrines.map((x) => (
            <li key={x.nom}>
              <b>{x.nom}</b> : {x.texte}
            </li>
          ))}
        </ul>
        <h5>{`${R.chefs.length} chefs`}</h5>
        <ul>
          {R.chefs.map((x) => (
            <li key={x.nom}>
              <b>{x.nom}</b> ({x.precision}) : {x.texte}
            </li>
          ))}
        </ul>
        <h5>Fétiche et réserve</h5>
        <p>{`La fétiche : une carte du paquet compte une rareté au-dessus, jamais un piège. La réserve : ${RESERVE_MAX} cartes hors du paquet ; une fois par duel, une carte de la main contre une de la réserve.`}</p>
      </details>
    </div>
  );
}
