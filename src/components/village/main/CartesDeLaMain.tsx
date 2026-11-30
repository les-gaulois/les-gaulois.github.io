/**
 * Les cartes de « La main de Gaulois » : le modèle unique du site (`CarteDeCosmetique`, 28 novembre 2026), aux règles du
 * nouveau duel. Depuis la version 2 (29 novembre 2026, maquette des combos validée par le pilote) : sa force, son
 * emplacement, son effet (son multiplicateur et sa condition, ou piège) et sa famille (les pièces de l'alliance) ; plus de
 * rôle, de mots-clés ni de bonus de rareté ou de famille. Depuis la version 3 (maquette validée le 29 novembre 2026), la
 * carte écrit le nom de son piège ou de son genre de bonus, puis ce qu'il fait ; la fétiche du paquet joué (`fetiche`) dit
 * son effet d'une rareté au-dessus. Les familiers en carte du même modèle, avec leur bonus de compagnon ; le dos du duel pour
 * une carte cachée ; « Ma carte », la vraie carte du membre (`CarteAnimee`), sans aucun de ses chiffres.
 */
import { CarteDeCosmetique } from "../CarteDeCosmetique";
import { CarteAnimee } from "../CarteAnimee";
import { carteDuFamilier } from "../cartes-des-choses";
import type { EffetsDeCarte, LigneDEffet } from "../effets-des-cartes";
import { ROLES, dosDeCarte, iconeDeMot, tuileDeRole } from "../duel/dessins-des-cartes";
import { urlDeLaPlanche } from "../../../lib/jeu/dans-la-page";
import { TENUE_DE_DEPART, vignetteDeLObjet, type Tenue } from "../../../lib/gaulois";
import { cleDeLObjet } from "../../../lib/village/fonds-objets";
import type { Familier } from "../../../lib/village/familiers";
import type { FinitionDuRayon } from "../../../lib/village/cartes";
import { ficheDeLaMain } from "../../../lib/village/ecran-main";
import { effetEnClair, type EtiquetteDeCarte } from "../../../lib/village/ecran-main-lisible";
import { cartesDuPaquet } from "../../../../supabase/functions/code-discord/duel/main/index";
import { CATALOGUE_DU_DUEL } from "../../../../supabase/functions/code-discord/duel/catalogue";

/** La tuile de chaque rôle : celle du duel actuel pour le même emplacement (un dessin ; le nom vient du nouveau duel). */
const TUILE: Readonly<Record<string, keyof typeof ROLES>> = { arme: "frappe", tete: "tete", haut: "garde", pieds: "elan", bas: "souffle" };
const urlDuRole = (t: keyof typeof ROLES): string => urlDeLaPlanche(`duel-role|${t}`, () => tuileDeRole(t));
const urlDuMot = (mot: string): string => urlDeLaPlanche(`duel-mot|${mot}|false`, () => iconeDeMot(mot, false));

const EFFETS = new Map<string, EffetsDeCarte | null>();
/**
 * Ce que la carte d'un objet écrit : son effet (le nom de son piège ou de son genre de bonus, sinon celui de son effet unique
 * dans « Coup pour coup » quand il en a un, sinon « Effet »), puis sa famille ; sur sa face, sa force, son emplacement et son
 * effet en bref. `fetiche` : la fétiche du paquet joué, une rareté au-dessus.
 */
export function effetsDeLaCarte(id: string, fetiche = false): EffetsDeCarte | null {
  const cle = fetiche ? `${id}|fetiche` : id;
  if (EFFETS.has(cle)) return EFFETS.get(cle) ?? null;
  const f = ficheDeLaMain(id, fetiche);
  let effets: EffetsDeCarte | null = null;
  if (f) {
    const t = TUILE[f.emplacement]!;
    const unique = (CATALOGUE_DU_DUEL as Record<string, { u?: string }>)[id]?.u ?? null;
    const icone = urlDuMot(f.piege ? "voleElan" : "elan");
    // La main lisible (30 novembre 2026) : l'effet en clair, ce qu'il fait vraiment, plutôt que la phrase des règles.
    const carte = cartesDuPaquet([id], fetiche ? id : null)[0];
    const clair = carte ? effetEnClair(carte) : null;
    const lignes: LigneDEffet[] = [{ icone, cases: 11, gras: clair?.gras ?? f.nomDeLEffet ?? unique ?? (f.piege ? "Piège" : "Effet"), texte: clair?.texte ?? f.texteDeLaCarte, ton: "unique" }];
    if (f.nomDeFamille) lignes.push({ icone: null, cases: 11, gras: f.nomDeFamille, texte: `${f.pieces} pièces font l'alliance.`, ton: "panoplie" });
    effets = {
      duel: {
        role: t,
        roleNom: f.role.toUpperCase(),
        couleurDuRole: ROLES[t].fonce,
        urlDuRole: urlDuRole(t),
        force: f.force,
        icones: [{ url: icone, nom: f.effetBref }],
        unique: null,
        numero: f.numero,
        total: f.total,
      },
      lignes,
    };
  }
  EFFETS.set(cle, effets);
  return effets;
}

/** Une carte d'objet ; `bouton` : ses attributs quand la carte se choisit (la main, le paquet) ; `fetiche` : la fétiche du paquet joué. */
export function CarteDuDuel({ id, bouton, largeur, fetiche = false, vif }: { id: string; bouton?: Record<string, unknown>; largeur?: number; fetiche?: boolean; vif?: EtiquetteDeCarte | undefined }) {
  const f = ficheDeLaMain(id, fetiche);
  if (!f) return null;
  const base = effetsDeLaCarte(id, fetiche);
  // La main lisible : pendant qu'on joue, la bande d'effet dit ce que la carte donnerait posée maintenant ; ouverte (ou à la
  // loupe), la suite dit tout en clair.
  const ligneVive: LigneDEffet | null = vif ? { icone: null, cases: 11, gras: vif.haut, texte: vif.bas, ton: `vif-${vif.ton}` } : null;
  const effets = ligneVive && base ? { ...base, lignes: [ligneVive, ...base.lignes] } : base;
  return (
    <CarteDeCosmetique
      nom={f.nom}
      rarete={f.rarete === "base" ? null : f.rarete}
      cle={cleDeLObjet(f.emplacement, id)}
      dessin={vignetteDeLObjet(f.emplacement, id)}
      effets={effets}
      bouton={bouton as never}
      largeur={largeur}
    />
  );
}

/** La carte d'un familier, son bonus de compagnon dans la boîte. */
export function CarteDuCompagnon({ familier, texte, bouton, largeur }: { familier: Familier; texte: string; bouton?: Record<string, unknown>; largeur?: number }) {
  return <CarteDeCosmetique {...carteDuFamilier(familier)} effets={{ duel: null, lignes: [{ icone: null, cases: 0, gras: "Compagnon", texte, ton: "panoplie" }] }} bouton={bouton as never} largeur={largeur} />;
}

/** Le dos du duel : une carte cachée ne trahit pas sa rareté. Décoratif. */
export function Dos({ classe = "" }: { classe?: string }) {
  return <span class={`mg-dos ${classe}`} style={{ backgroundImage: urlDeLaPlanche("duel-dos", dosDeCarte) }} aria-hidden="true" />;
}

/** La tenue de la machine (celle de la maquette v21). */
export const TENUE_DE_LA_MACHINE: Tenue = { ...TENUE_DE_DEPART, peau: "mate", cheveux: "longs", teinte_cheveux: "noir", barbe: "longue", haut: "chemise", bas: "braies", arme: "hache" };
/** La bannière de la machine sur sa carte et sa bande de territoire (celle de la maquette v21). */
export const BANNIERE_DE_LA_MACHINE = "ligne-de-front";

/** « Ma carte » : la vraie carte du membre, sa bannière derrière, son nom sur la plaque ; aucun de ses chiffres. */
export function MaCarteDuDuel({ tenue, banniere, finition, nom, classe = "mg-macarte-carte" }: { tenue: Tenue; banniere: string | null; finition: FinitionDuRayon | null; nom: string; classe?: string }) {
  const fond = banniere ? `--banniere:url("${banniere}")` : undefined;
  return <CarteAnimee tenue={tenue} fond={fond} finition={finition} cadre={null} classe={classe} nom={nom} />;
}
