/**
 * « Mon paquet » de « La main de Gaulois » (maquette jouable v21 validée le 28 novembre 2026) : à gauche le paquet (ses trois
 * places enregistrées au serveur, ses compteurs, ses rôles, son familier compagnon, la raison de « Jouer » grisé toujours
 * visible, la liste où un clic retire une carte), à droite la garde-robe du membre (ses objets et les cartes de base, filtres
 * de rôle et de rareté, un clic ajoute) et ses familiers. Les règles sont celles du moteur (`refusDuPaquet`), dites avant
 * d'envoyer ; le serveur vérifie à nouveau chaque carte et le familier à l'enregistrement et au début de chaque partie.
 */
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Px } from "../../jeu/Pixels";
import { ServerError, mainDeGaulois } from "../../../lib/compte/api";
import { errorMessage } from "../../../lib/compte/errors";
import { familierDe, type Familier } from "../../../lib/village/familiers";
import { PAQUETS_ENREGISTRES, type EtatDeLaMain, type NumeroDePaquet } from "../../../lib/village/contrat-main";
import { ficheDeLaMain, refusDeLAjout, sansPoint, texteDuCompagnon } from "../../../lib/village/ecran-main";
import { CARTE_DE_LA_MAIN, EMPLACEMENTS, PAQUET_MAX, PAQUET_MIN, RARES_MAX, RARETES, familierDuDuel, refusDuPaquet } from "../../../../supabase/functions/code-discord/duel/main/index";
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

interface Brouillon {
  cartes: string[];
  familier: string | null;
}
const memes = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const icone = (nom: string, classe = "mg-ic"): JSX.Element => <i class={classe} aria-hidden="true" style={{ "--i": `var(--jeu-ic-${nom})` } as JSX.CSSProperties} />;
/** Le bonus de compagnon d'un familier que le duel connaît, ou null. */
function texteDe(f: Familier): string | null {
  const c = familierDuDuel(f.id);
  return c ? texteDuCompagnon(c[0], c[1]) : null;
}

export default function MonPaquet({ etat, onEtat, jouer }: { etat: EtatDeLaMain; onEtat: (e: EtatDeLaMain) => void; jouer: (n: NumeroDePaquet) => void }) {
  const [numero, setNumero] = useState<NumeroDePaquet>(() => etat.paquets[0]?.numero ?? 1);
  const [brouillons, setBrouillons] = useState<Record<NumeroDePaquet, Brouillon>>(() => {
    const b = {} as Record<NumeroDePaquet, Brouillon>;
    for (const n of NUMEROS) {
      const x = etat.paquets.find((p) => p.numero === n);
      b[n] = x ? { cartes: [...x.cartes], familier: x.familier } : { cartes: [], familier: etat.depart.familier && etat.familiers.includes(etat.depart.familier) ? etat.depart.familier : null };
    }
    return b;
  });
  const [filtre, setFiltre] = useState<{ vue: "cartes" | "familiers"; role: string | null; rarete: string | null }>({ vue: "cartes", role: null, rarete: null });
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

  const b = brouillons[numero];
  const enregistre = etat.paquets.find((p) => p.numero === numero) ?? null;
  const modifie = !enregistre || !memes(enregistre.cartes, b.cartes) || enregistre.familier !== b.familier;
  const refus = refusDuPaquet(b.cartes);
  const changer = (x: Partial<Brouillon>): void => setBrouillons((t) => ({ ...t, [numero]: { ...t[numero], ...x } }));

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
    if (envoi) return;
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
  const enregistrer = async (): Promise<boolean> => {
    if (refus) {
      setMessage(sansPoint(refus));
      return false;
    }
    setEnvoi(true);
    try {
      const r = await mainDeGaulois.enregistrerPaquet(numero, b.cartes, b.familier);
      onEtat({ ...etat, paquets: r.paquets });
      setMessage(null);
      return true;
    } catch (e) {
      setMessage(sansPoint(errorMessage(e instanceof ServerError ? e.code : "network")));
      return false;
    } finally {
      setEnvoi(false);
    }
  };
  const allerAuxFamiliers = (): void => {
    setFiltre({ vue: "familiers", role: null, rarete: null });
    if (grille.current) grille.current.scrollTop = 0;
  };
  useEffect(() => {
    if (grille.current) grille.current.scrollTop = 0;
  }, [filtre]);

  const rares = b.cartes.filter((id) => CARTE_DE_LA_MAIN.get(id)?.rare).length;
  const familier = b.familier ? familierDe(b.familier) : null;
  const texteDuMien = familier ? texteDe(familier) : null;
  const dits = [message, refus ? sansPoint(refus) : null, enregistre?.refus && !modifie ? sansPoint(errorMessage(enregistre.refus)) : null].filter((x): x is string => !!x);
  const pret = !dits.length;

  const filtreBouton = (quoi: "role" | "rarete", valeur: string | null, label: string, dessin: JSX.Element): JSX.Element => {
    const actif = filtre[quoi] === valeur;
    return (
      <button key={`${quoi}-${valeur}`} type="button" class={`jeu-btn jeu-n9 jeu-btn-ic mg-filtre ${actif ? "" : "jeu-btn-bleu"}`} aria-pressed={actif ? "true" : "false"} aria-label={label} title={label} onClick={() => setFiltre({ ...filtre, [quoi]: valeur })}>
        {dessin}
      </button>
    );
  };

  return (
    <div ref={ecran} class={`mg-pq ${mesure.etroit ? "mg-pq-etroit" : ""}`} style={{ "--h": `${mesure.h}px` } as JSX.CSSProperties} data-testid="main-paquet">
      <div class="jeu-panneau jeu-n9 mg-pq-gauche" role="group" aria-label="Mon paquet">
        <span class="jeu-ruban jeu-n9 jeu-ruban-bleu mg-pq-titre">
          <Px t="MON PAQUET" couleur="creme" />
        </span>
        <div class="mg-pq-places" role="group" aria-label={`Les ${PAQUETS_ENREGISTRES} paquets enregistrés`}>
          <Px t="PAQUET" couleur="doux" muet />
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
                onClick={() => {
                  setNumero(n);
                  setMessage(null);
                }}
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
            {familiers.length > 0 && (
              <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 mg-pq-changer" aria-label="Choisir un autre familier" onClick={allerAuxFamiliers} data-testid="main-changer-familier">
                <Px t="CHANGER" couleur="creme" muet />
              </button>
            )}
          </div>
        </div>
        <div class="mg-pq-etat" role="status">
          {pret ? (
            <span class="mg-pq-pret">
              <Px t={modifie ? "PAS ENREGISTRÉ" : "PRÊT À JOUER"} couleur="texte" plie />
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
            title={refus ? sansPoint(refus) : "Jouer contre la machine avec ce paquet"}
            onClick={async () => {
              if (envoi) return;
              if (refus) return setMessage(sansPoint(refus));
              if (modifie && !(await enregistrer())) return;
              jouer(numero);
            }}
            data-testid="main-paquet-jouer"
          >
            <Px t="JOUER" couleur="encre" />
          </button>
          <button
            type="button"
            class="jeu-btn jeu-btn-bleu jeu-n9"
            aria-disabled={refus || envoi || !modifie ? "true" : "false"}
            title={!modifie ? "Déjà enregistré" : refus ? sansPoint(refus) : "Enregistrer ce paquet"}
            onClick={() => {
              if (!modifie || envoi) return;
              void enregistrer();
            }}
            data-testid="main-enregistrer"
          >
            <Px t="ENREGISTRER" couleur="creme" />
          </button>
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
        </div>
        <div class="mg-pq-liste" role="group" aria-label="Les cartes du paquet : un clic en retire une">
          {[...compte.keys()]
            .sort((x, y) => collection.indexOf(x) - collection.indexOf(y))
            .map((id) => {
              const f = ficheDeLaMain(id);
              if (!f) return null;
              const k = compte.get(id) ?? 0;
              return (
                <button key={id} type="button" class="mg-pq-ligne" data-r={f.rarete} aria-label={`Retirer ${f.nom}${k > 1 ? `, ${k} fois dans le paquet` : ""}`} title={`Retirer ${f.nom}`} onClick={() => retirer(id)}>
                  {icone(`rayon-${f.emplacement}`, "mg-role")}
                  {f.rarete !== "base" ? <IconeDeRarete rarete={f.rarete} echelle={1.6} classe="mg-rar" /> : <span class="mg-rar" />}
                  <span class="mg-pq-nom">{f.nom}</span>
                  <span class="mg-pq-fois">{k > 1 ? `${k} fois` : ""}</span>
                </button>
              );
            })}
        </div>
      </div>
      <div class="mg-pq-droite">
        <div class="mg-pq-filtres">
          <div class="mg-pq-filtre mg-pq-vue" role="group" aria-label="Cartes ou familiers">
            {(
              [
                ["cartes", "CARTES"],
                ["familiers", "FAMILIERS"],
              ] as const
            ).map(([v, t]) => {
              const actif = filtre.vue === v;
              return (
                <button key={v} type="button" class={`jeu-btn jeu-n9 mg-vue ${actif ? "" : "jeu-btn-bleu"}`} aria-pressed={actif ? "true" : "false"} onClick={() => setFiltre({ vue: v, role: null, rarete: filtre.rarete })} data-testid={`main-vue-${v}`}>
                  <Px t={t} couleur={actif ? "encre" : "creme"} muet />
                </button>
              );
            })}
          </div>
          {filtre.vue === "cartes" && (
            <div class="mg-pq-filtre" role="group" aria-label="Le rôle">
              {filtreBouton("role", null, "Tous les rôles", icone("rayon-tout"))}
              {EMPLACEMENTS.map((e) => filtreBouton("role", e, NOMS_DES_ROLES[e]!, icone(`rayon-${e}`)))}
            </div>
          )}
          <div class="mg-pq-filtre" role="group" aria-label="La rareté">
            {filtreBouton("rarete", null, "Toutes les raretés", icone("rayon-tout"))}
            {NOMS_DES_RARETES.filter(([r]) => (filtre.vue === "familiers" ? r !== "base" && r !== "saison" && r !== "divin" : true)).map(([r, nom]) =>
              filtreBouton("rarete", r, nom, r === "base" ? <Px t="B" couleur="creme" muet /> : <IconeDeRarete rarete={r} echelle={2} classe="mg-ic-rar" />),
            )}
          </div>
        </div>
        <div ref={grille} class="mg-pq-grille" role="group" aria-label={filtre.vue === "familiers" ? "Tes familiers : un clic choisit celui du paquet" : "Ta garde-robe : un clic ajoute une carte au paquet"} data-testid="main-grille">
          {filtre.vue === "cartes" &&
            collection
              .filter((id) => {
                const f = ficheDeLaMain(id);
                return f && (!filtre.role || f.emplacement === filtre.role) && (!filtre.rarete || f.rarete === filtre.rarete);
              })
              .map((id) => {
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
          {filtre.vue === "familiers" && (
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
      </div>
    </div>
  );
}
