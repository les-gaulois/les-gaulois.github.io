import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { ServerError, basePath, call } from "../../lib/compte/api";
import type { Objet, Rarete } from "../../lib/gaulois";
import { adresseDansLaBoutique } from "../../lib/village/boutique-rayons";
import type { MesFamiliers, PochetteFamiliersReponse } from "../../lib/village/contrat";
import { manque } from "../../lib/village/ecran-boutique";
import { ANCRE_FAMILIERS, apresLaPochette, echelleDuDessin, familierMontre, familiersPossedes, messageDuRefusDesFamiliers, vignetteDuFamilier } from "../../lib/village/ecran-familiers";
import { lireChoixFamilier, lireMesFamiliers, lirePochetteFamiliers, messageDesFamiliers, type Familier } from "../../lib/village/familiers";
import { Problem, messageOf } from "../compte/common";
import type { Issue } from "./BoutiqueDialogue";
import { MarqueDeRarete, Pixels } from "./BoutiquePixels";
import { cleDuFamilier } from "../../lib/village/fonds-objets";
import { Case } from "./Cases";
import { carteDuFamilier, nomDeLaTaille } from "./cartes-des-choses";
import { DefileDesObjets, type ObjetDuDefile } from "./DefileDesObjets";

/**
 * Les familiers du Gaulois à l'écran (15 novembre 2026) : ce que partagent « La boutique » (la pochette des familiers et
 * la ménagerie, `PochetteFamiliers.tsx`) et « Mon Gaulois » (le choix du familier montré, ici). Le serveur décide de tout
 * par `get_mes_familiers`, `ouvrir_pochette_familiers` et `choisir_familier` ; l'écran ne montre que ce qu'il a reçu.
 */

/** Les familiers du compte : en lecture, en panne (le reste de la page marche quand même), ou lus. */
export type EtatDesFamiliers = { kind: "lecture" } | { kind: "panne" } | { kind: "pret"; mes: MesFamiliers };

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";

/**
 * Les familiers du compte connecté et ce qu'il peut en faire. `lire` ne lève jamais : une panne se range dans l'état
 * (`discret` : une relecture, qui garde ce qui est à l'écran). `ouvrir` et `choisir` rendent le résultat du serveur ou les
 * mots de son refus ; après un refus de la pochette, les familiers se relisent, pour dire ce qui manque d'après le serveur.
 */
export function useFamiliers() {
  const [etat, setEtat] = useState<EtatDesFamiliers>({ kind: "lecture" });

  const lire = useCallback(async (discret = false): Promise<MesFamiliers | null> => {
    const mes = await call<unknown>("get_mes_familiers").then(lireMesFamiliers, () => null);
    if (mes) setEtat({ kind: "pret", mes });
    else if (!discret) setEtat({ kind: "panne" });
    return mes;
  }, []);

  const ouvrir = useCallback(
    async (prix: number): Promise<Issue<PochetteFamiliersReponse>> => {
      try {
        // Le prix affiché dans la fenêtre : s'il a changé entre-temps, le serveur refuse (`prix_change`) sans rien débiter.
        const tirage = lirePochetteFamiliers(await call<unknown>("ouvrir_pochette_familiers", { p_prix_vu: prix }));
        if (!tirage) return { ok: false, message: ILLISIBLE };
        setEtat((e) => (e.kind === "pret" ? { kind: "pret", mes: apresLaPochette(e.mes, tirage, new Date().toISOString()) } : e));
        return { ok: true, valeur: tirage };
      } catch (e) {
        const code = e instanceof ServerError ? e.code : "network";
        const fraiche = await lire(true);
        return { ok: false, message: messageDuRefusDesFamiliers(code, { manque: fraiche ? manque(fraiche.solde, fraiche.pochette.prix) : null }) };
      }
    },
    [lire],
  );

  const choisir = useCallback(async (id: string | null): Promise<Issue<string | null>> => {
    try {
      const choix = lireChoixFamilier(await call<unknown>("choisir_familier", { p_familier: id }));
      if (!choix) return { ok: false, message: ILLISIBLE };
      setEtat((e) => (e.kind === "pret" ? { kind: "pret", mes: { ...e.mes, porte: choix.porte } } : e));
      return { ok: true, valeur: choix.porte };
    } catch (e) {
      return { ok: false, message: e instanceof ServerError ? messageDesFamiliers(e.code) : messageOf(e) };
    }
  }, []);

  const mes = etat.kind === "pret" ? etat.mes : null;
  return { etat, mes, montre: familierMontre(mes), lire, ouvrir, choisir };
}

/**
 * Le dessin d'un familier, décoratif : son nom est toujours écrit à côté. Rogné à son cadre et agrandi d'un nombre entier
 * de fois dans `place` pixels.
 */
export function DessinFamilier({ familier, place, maximum, class: classe = "" }: { familier: Familier; place: number; maximum: number; class?: string }) {
  const dessin = vignetteDuFamilier(familier);
  if (!dessin) return null;
  return <Pixels largeur={dessin.largeur} hauteur={dessin.hauteur} cases={dessin.cases} echelle={echelleDuDessin(dessin, place, maximum)} class={`familier-dessin ${classe}`} />;
}

/** La rareté d'un familier hors d'une case : écrite, avec son icône, dans la couleur de la rareté. */
export function RareteDuFamilier({ rarete }: { rarete: Rarete }) {
  return (
    <span class="familier-rarete" data-rarete={rarete}>
      <MarqueDeRarete rarete={rarete} />
    </span>
  );
}

/** Une case du choix : la même que celles du vestiaire. Un familier n'a ni calque ni prix. */
const ficheDe = (nom: string, rarete: Rarete | null): Objet => ({ nom, dessin: null, couleurs: {}, rarete, gratuit: rarete === null });
const AUCUN = ficheDe("Aucun", null);

/** Avant les familiers : rien pendant la lecture, la panne, ou l'invitation d'un compte sans familier ; `undefined` : ils sont là. */
function avantLesFamiliers(etat: EtatDesFamiliers, onRelire: () => void): ComponentChildren | undefined {
  if (etat.kind === "lecture") return null;
  if (etat.kind === "panne") {
    return (
      <div data-testid="familier-panne">
        <Problem message="Vos familiers ne répondent pas pour l'instant." onRetry={onRelire} />
      </div>
    );
  }
  if (familiersPossedes(etat.mes).length === 0) {
    return (
      <p class="familier-invite" data-testid="familier-invite">
        Pour un familier à côté de votre Gaulois : <a href={`${basePath()}${adresseDansLaBoutique(ANCRE_FAMILIERS)}`}>la pochette des familiers</a>.
      </p>
    );
  }
  return undefined;
}

interface ChoixDesFamiliers {
  etat: EtatDesFamiliers;
  occupe: boolean;
  probleme: string | null;
  annonce: string | null;
  onChoisir: (id: string | null) => void;
  onRelire: () => void;
}

/**
 * « Mon familier », dans « Mon compte » : le familier montré à côté du Gaulois, à choisir parmi ceux qu'on a, ou aucun, dans
 * un pli qui dit le familier montré. Le choix part tout de suite au serveur (`choisir_familier`) : il ne passe pas par
 * l'enregistrement de la tenue. Sans familier, une ligne mène à la pochette des familiers de « La boutique ». En panne, le
 * vestiaire reste. Le vestiaire du jeu les fait défiler (`DefileDesFamiliers`).
 */
export function MonFamilier({ etat, occupe, probleme, annonce, onChoisir, onRelire }: ChoixDesFamiliers) {
  const [ouvert, setOuvert] = useState(true);
  const avant = avantLesFamiliers(etat, onRelire);
  if (avant !== undefined || etat.kind !== "pret") return <>{avant}</>;
  const possedes = familiersPossedes(etat.mes);
  const montre = familierMontre(etat.mes);
  const choisir = (id: string | null) => {
    if (!occupe && id !== (montre?.id ?? null)) onChoisir(id);
  };
  return (
    <details class="fold familier-choix" open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)} data-testid="familier-choix">
      <summary>
        <span id="familier-choix-titre">Mon familier</span> <span class="info-discrete">{montre ? montre.nom : "aucun"}</span>
      </summary>
      <div class="cases cc-grille" role="group" aria-labelledby="familier-choix-titre" aria-busy={occupe}>
        <Case objet={AUCUN} vignette={null} portee={montre === null} onClick={() => choisir(null)} />
        {possedes.map((familier) => (
          <Case key={familier.id} objet={ficheDe(familier.nom, familier.rarete)} vignette={vignetteDuFamilier(familier)} fond={cleDuFamilier(familier.id)} pose="sol" chose={carteDuFamilier(familier)} portee={montre?.id === familier.id} onClick={() => choisir(familier.id)} />
        ))}
      </div>
      <Problem message={probleme} />
      <p class="sr-only" role="status" data-testid="familier-annonce">
        {annonce}
      </p>
    </details>
  );
}

/** La carte « Aucun » du défilé des familiers : aucun familier ne porte cet identifiant. */
const SANS_FAMILIER = "aucun";
/** Le temps que la bande se pose avant que le familier amené au milieu parte au serveur, en millisecondes. */
const POSE_DU_DEFILE = 450;

/**
 * Les familiers du vestiaire du jeu, dans le même défilé de gauche à droite que les objets (29 novembre 2026, demande du
 * pilote : « je veux que le familier ait le même défilement que le reste »). Comme un objet s'essaie, le familier amené au
 * milieu se montre à côté du Gaulois : son choix part au serveur une fois la bande posée, pas à chaque carte passée ; un
 * appui sur la carte du milieu le montre tout de suite.
 */
export function DefileDesFamiliers({ etat, occupe, probleme, annonce, onChoisir, onRelire }: ChoixDesFamiliers) {
  const mes = etat.kind === "pret" ? etat.mes : null;
  const montre = familierMontre(mes);
  // Le dernier état vu, pour le choix qui part après la pose de la bande.
  const vu = useRef({ occupe, montre: montre?.id ?? null, onChoisir });
  vu.current = { occupe, montre: montre?.id ?? null, onChoisir };
  const attente = useRef(0);
  useEffect(() => () => window.clearTimeout(attente.current), []);
  const avant = avantLesFamiliers(etat, onRelire);
  if (avant !== undefined) return <>{avant}</>;

  const choisir = (id: string): void => {
    window.clearTimeout(attente.current);
    // Un choix encore au serveur : celui-ci attend son tour.
    if (vu.current.occupe) {
      attente.current = window.setTimeout(() => choisir(id), 300);
      return;
    }
    const voulu = id === SANS_FAMILIER ? null : id;
    if (voulu !== vu.current.montre) vu.current.onChoisir(voulu);
  };
  const apresLaPose = (id: string): void => {
    window.clearTimeout(attente.current);
    attente.current = window.setTimeout(() => choisir(id), POSE_DU_DEFILE);
  };
  const objets: ObjetDuDefile[] = [
    { id: SANS_FAMILIER, objet: AUCUN, vignette: null, fond: cleDuFamilier(SANS_FAMILIER), prix: null, mot: null, marque: montre === null ? "Porté" : null },
    ...familiersPossedes(mes).map((familier): ObjetDuDefile => {
      const carte = carteDuFamilier(familier);
      return {
        id: familier.id,
        objet: ficheDe(familier.nom, familier.rarete),
        vignette: vignetteDuFamilier(familier),
        fond: carte.cle,
        prix: null,
        mot: nomDeLaTaille(familier) || null,
        marque: montre?.id === familier.id ? "Porté" : null,
        carte: { pose: carte.pose, agrandiAuPlus: carte.agrandiAuPlus, type: carte.type },
      };
    }),
  ];
  return (
    <div class="familier-choix familier-choix-ouvert" data-testid="familier-choix" aria-busy={occupe}>
      <DefileDesObjets objets={objets} choisie={montre?.id ?? SANS_FAMILIER} onChoisir={() => undefined} onGeste={apresLaPose} onActiver={choisir} label="Mon familier" testid="familier-defile" />
      <Problem message={probleme} />
      <p class="sr-only" role="status" data-testid="familier-annonce">
        {annonce}
      </p>
    </div>
  );
}
