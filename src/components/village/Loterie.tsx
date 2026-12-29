import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import type { CarteDeScene } from "../../lib/jeu/boosters";
import { urlDeLaPlanche } from "../../lib/jeu/dans-la-page";
import { nombreEcrit } from "../../lib/jeu/ecriture";
import { carteDuBoosterDeLoterie, miniBooster, ticketDOr } from "../../lib/jeu/loterie-dessins";
import { disqueDeChance, petitBooster, pileDeBillets, sablier } from "../../lib/jeu/loterie-pieces";
import type { Planche } from "../../lib/jeu/planche";
import { reveillerLeSon } from "../../lib/jeu/sons-des-boosters";
import { addDays } from "../../lib/time";
import { POCHETTES_GAGNEES, PREMIER_TIRAGE_LOTERIE, TICKET_D_OR, type LotDeLoterie, type BoosterOuvert, type MaLoterie, type PartDeLoterie } from "../../lib/village/contrat";
import { instant, nombre, pourcent } from "../../lib/village/ecran-boutique";
import { boostersGagnesEnMots } from "../../lib/village/etal";
import {
  CLE_DU_TIRAGE_VU,
  NOMS_DES_RANGS,
  RANGS,
  apresLOuverture,
  billetsDe,
  billetsEnMots,
  boosterSuivant,
  decompteDuTirage,
  decompteEnMots,
  gagnants,
  jourDeLaRangee,
  jourDeParis,
  jourEnMots,
  lireBoosterOuvert,
  lireLoterie,
  maPart,
  messageDuRefusDuBooster,
  partEnPourcent,
  pochettesDuLot,
  semaineDesBoosters,
  totalDesBillets,
  type EtatDuJour,
} from "../../lib/village/loterie";
import { lireTenue } from "../../lib/gaulois";
import { Loading, Problem, messageOf } from "../compte/common";
import { Etiquette, Px } from "../jeu/Pixels";
import { Buste } from "./clan/gaulois";
import { ImageEnCases } from "./ImageEnCases";
import { BoutonDesBoosters, FenetreDuBooster, PaquetEnImage, StateresEnPixels, RefusDuBooster, ResultatDuBooster } from "./KitDesBoosters";
import { OuvertureDuBooster } from "./OuvertureDuBooster";
import { TheatreDeLaLoterie } from "./TheatreDeLaLoterie";

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";
/** Refus après lesquels réessayer ne sert à rien. */
const SANS_RETOUR = new Set(["not_signed_in", "suspended", "not_validated"]);


/* ---------- L'écran ---------- */

type Etat = { kind: "attente" } | { kind: "lecture" } | { kind: "erreur"; message: string; reessayer: boolean } | { kind: "prete"; ma: MaLoterie };

/** Le buste d'un participant, tel qu'il est habillé. */
const Tete = ({ part, echelle = 2 }: { part: PartDeLoterie; echelle?: number }) => <Buste tenue={lireTenue(part.tenue)} echelle={echelle} classe="lot-tete" />;

/** Les parts d'un tirage, de la plus grande à la plus petite : le visage, les billets, et la barre de sa part. */
function LesParts({ parts, sauf = [] }: { parts: readonly PartDeLoterie[]; sauf?: readonly PartDeLoterie[] }) {
  const rangees = parts.filter((p) => !sauf.includes(p)).sort((a, b) => billetsDe(b) - billetsDe(a));
  const plus = Math.max(1, ...parts.map(billetsDe));
  return (
    <ol class="lot-parts">
      {rangees.map((part) => (
        <li key={part.nom} data-moi={part.moi ? "" : undefined} style={`--part:${billetsDe(part) / plus}`}>
          <Tete part={part} />
          <span class="lot-qui">
            <b>{part.moi ? `${part.nom} (vous)` : part.nom}</b>
            <small class="tnum">
              {billetsEnMots(billetsDe(part))}
              {part.achetes > 0 && `, dont ${nombre(part.achetes)} achetés`}
            </small>
          </span>
          {(part.tickets_or ?? 0) > 0 && (
            <span class="lot-or tnum">
              <Piece cle="ticket-d-or" planche={ticketDOr} />
              {nombre(part.tickets_or ?? 0)}
              <span class="sr-only">{part.tickets_or === 1 ? " ticket d'or" : " tickets d'or"}</span>
            </span>
          )}
          <strong class="tnum">{pourcent(partEnPourcent(part, parts))}</strong>
          <i aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

/** Un seul des boosters d'un lot, en mots : « 2 boosters surprises ». */
const nomDuBooster = (lot: LotDeLoterie, sorte: (typeof POCHETTES_GAGNEES)[number]): string => {
  const pochettes = { ...lot.pochettes };
  for (const s of POCHETTES_GAGNEES) if (s !== sorte) pochettes[s] = 0;
  return pochettesDuLot({ ...lot, pochettes }).join("");
};

/** Le lot d'une marche du podium : ses statères, puis chaque booster dessiné et nommé. */
function CarteDuLot({ lot, gagnant }: { lot: LotDeLoterie; gagnant?: PartDeLoterie }) {
  return (
    <li class="lot-carte" data-rang={lot.rang}>
      <Etiquette t={NOMS_DES_RANGS[lot.rang]} ton={lot.rang === 1 ? "or" : lot.rang === 2 ? "bleu" : "rouge"} dit={NOMS_DES_RANGS[lot.rang]} />
      {gagnant && <Tete part={gagnant} echelle={3} />}
      {gagnant && <b class="lot-gagnant">{gagnant.moi ? `${gagnant.nom} (vous)` : gagnant.nom}</b>}
      <StateresEnPixels n={lot.gain} />
      <ul>
        {POCHETTES_GAGNEES.filter((s) => lot.pochettes[s]).map((s) => (
          <li key={s} title={nomDuBooster(lot, s)}>
            <ImageEnCases cle={`lt-petit|${s}`} dessin={() => petitBooster(s)} echelle={2} />
            <span class={gagnant ? "sr-only" : undefined}>{nomDuBooster(lot, s)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Les règles en quatre scènes qui se suivent : un grand dessin, un titre, quelques mots. */
function LesRegles({ ma }: { ma: MaLoterie }) {
  const or = ma.or ?? TICKET_D_OR;
  const regles: [string, ComponentChildren, string, string][] = [
    ["jouer", <MiniBooster etat="ferme" />, "Joue", "Un booster par jour joué avec le clan"],
    ["billets", <Piece cle="pile|12" planche={() => pileDeBillets(12)} />, "Ouvre", "Un billet par point rapporté ce jour-là"],
    ["or", <Piece cle="ticket-d-or" planche={ticketDOr} />, "Ticket d'or", `Une fois sur ${nombre(or.sur)} : ${billetsEnMots(or.billets)} de plus`],
    ["tirage", <Piece cle="sablier" planche={sablier} />, "Mardi 21 h 30", "Trois tirés au sort, trois gagnants différents"],
  ];
  return (
    <ol class="lot-regles" data-testid="loterie-regles">
      {regles.map(([id, image, titre, mot]) => (
        <li key={id} data-regle={id}>
          <span class="lot-image" aria-hidden="true">
            {image}
          </span>
          <Px t={titre} couleur="creme" relief="cerne" />
          <span class="lot-mot">{mot}</span>
        </li>
      ))}
    </ol>
  );
}

/** Le dessin d'un booster de la rangée de la semaine : scellé, ouvert, ou la place vide d'un jour sans booster ; décoratif. */
function MiniBooster({ etat }: { etat: "ferme" | "ouvert" | "vide" }) {
  const planche = useMemo(() => miniBooster(etat), [etat]);
  const url = urlDeLaPlanche(`loterie-mini|${etat}`, () => planche);
  return <i class="loterie-jeu-mini" aria-hidden="true" style={`--i:${url};--w:${planche.width};--h:${planche.height}`} />;
}

/** Ce qu'un jour de la rangée dit aux lecteurs d'écran, après son nom. */
function motDuJour(etat: EtatDuJour, billets: number | null, ticketOr: boolean | null): string {
  if (etat === "ferme") return "booster à ouvrir";
  if (etat === "ouvert") return `booster ouvert, ${billetsEnMots(billets ?? 0)}${ticketOr ? " et un ticket d'or" : ""}`;
  if (etat === "a-venir") return "pas encore de booster : il vient quand vous jouez avec le clan";
  return "pas de booster ce jour-là";
}

/**
 * L'ouverture d'un booster de loterie (21 novembre 2026) : la même animation que les autres boosters (`OuvertureDuBooster`,
 * validée par le pilote). Le serveur ouvre d'abord (`ouvrir_booster_loterie`, qui tire le ticket d'or), pendant que le paquet
 * se secoue ; puis le joueur ouvre le paquet et retourne la carte de ses billets, avec le ticket d'or s'il y en a un. Dessous :
 * ce que la carte montre, en lettres du site, et le booster suivant s'il en reste. `onOuvert` reçoit la réponse du serveur
 * dès qu'elle arrive, même si la fenêtre est déjà fermée : le booster est ouvert.
 */
function FenetreDuBoosterDeLoterie({ jour, aujourdhui, suivant, onOuvert, onSuivant, onFermer }: { jour: string; aujourdhui: string; suivant: string | null; onOuvert: (ouvert: BoosterOuvert) => void; onSuivant: (jour: string) => void; onFermer: () => void }) {
  const [etape, setEtape] = useState<"envoi" | "ouvre" | "revele">("envoi");
  const [refus, setRefus] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState<{ booster: BoosterOuvert; carte: CarteDeScene } | null>(null);
  const rappel = useRef(onOuvert);
  rappel.current = onOuvert;
  useEffect(() => {
    let vivante = true;
    void (async () => {
      try {
        const lu = lireBoosterOuvert(await call<unknown>("ouvrir_booster_loterie", { p_jour: jour }));
        if (!lu) {
          if (vivante) setRefus(ILLISIBLE);
          return;
        }
        rappel.current(lu);
        if (!vivante) return;
        setOuvert({ booster: lu, carte: carteDuBoosterDeLoterie({ billets: lu.billets, ticketOr: lu.ticket_or, billetsOr: lu.billets_or }) });
        setEtape("ouvre");
      } catch (e) {
        if (vivante) setRefus(messageDuRefusDuBooster(e instanceof ServerError ? e.code : "network"));
      }
    })();
    return () => {
      vivante = false;
    };
    // Une fenêtre par booster : le jour ne change pas pendant qu'elle est ouverte.
  }, []);
  const b = ouvert?.booster ?? null;
  const titre = refus ? "Le booster reste fermé" : etape === "revele" && b ? (b.ticket_or ? "Un ticket d'or" : "Vos billets") : "Booster de loterie";
  const enScene = etape !== "envoi" && ouvert !== null;
  return (
    <FenetreDuBooster titre={titre} etape={enScene ? "ouvre" : "confirmer"} occupe={(etape === "envoi" && refus === null) || etape === "ouvre"} scene={enScene} onFermer={onFermer} testid="loterie-fenetre">
      {enScene && ouvert && b ? (
        <OuvertureDuBooster sorte="loterie" carte={ouvert.carte} revelee={etape === "revele"} onRevelee={() => setEtape((e) => (e === "ouvre" ? "revele" : e))}>
          <ResultatDuBooster nom={billetsEnMots(b.billets)} detail={b.ticket_or ? <Etiquette t="Ticket d'or" ton="or" dit="et un ticket d'or" /> : null} testid="loterie-booster-ouvert">
            <p class="bst-mot">
              {b.ticket_or ? `Le ticket d'or vaut ${billetsEnMots(b.billets_or)} de plus : ` : ""}
              {billetsEnMots(b.total)} pour le tirage du {jourEnMots(b.tirage)}.
            </p>
            {b.jour === aujourdhui && <p class="bst-mot">Les points de vos parties de plus tard aujourd'hui s'y ajouteront.</p>}
          </ResultatDuBooster>
          <div class="bst-actions">
            {suivant && <BoutonDesBoosters t="Ouvrir le suivant" dit="Ouvrir le booster suivant" or onClick={() => onSuivant(suivant)} testid="loterie-suivant" />}
            <BoutonDesBoosters t="Fermer" onClick={onFermer} testid="loterie-fermer" />
          </div>
        </OuvertureDuBooster>
      ) : (
        <div class="bst-confirmer">
          <div class="bst-attente" data-envoi={refus === null ? "" : undefined}>
            <PaquetEnImage sorte="loterie" classe="bst-attente-paquet" />
          </div>
          <div class="bst-confirmer-compte">
            <p class="bst-mot">Le booster du {jourEnMots(jour)}.</p>
            <RefusDuBooster message={refus} />
            {refus !== null && (
              <div class="bst-actions">
                <BoutonDesBoosters t="Fermer" onClick={onFermer} testid="loterie-fermer" />
              </div>
            )}
          </div>
        </div>
      )}
    </FenetreDuBooster>
  );
}

/** Une pièce dessinée de la loterie, en image à l'échelle du kit ; décorative. */
function Piece({ cle, planche, classe = "" }: { cle: string; planche: () => Planche; classe?: string }) {
  const p = useMemo(planche, [cle]);
  const url = urlDeLaPlanche(`loterie|${cle}`, () => p);
  return <i class={`loterie-jeu-piece ${classe}`} aria-hidden="true" style={`--i:${url};--w:${p.width};--h:${p.height}`} />;
}

/**
 * Le compte à rebours du tirage (21 novembre 2026 : le tirage du mardi comme un événement) : les jours, les heures et les
 * minutes jusqu'au mardi 21 h 30, en grands chiffres du jeu, relus chaque demi-minute (rien ne bouge entre deux). Il ne fait
 * que compter jusqu'à l'heure que donne le serveur (`heure` de `get_loterie`) : le serveur seul tire.
 */
function CompteARebours({ heure, tirage, releve, enAttente }: { heure: string; tirage: string; releve: string | null; enAttente: boolean }) {
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const minuterie = setInterval(() => setMaintenant(new Date()), 30_000);
    return () => clearInterval(minuterie);
  }, []);
  const reste = decompteDuTirage(heure, maintenant);
  const quand = majuscule(jourEnMots(tirage));
  const cases: [number, string][] = reste
    ? [
        [reste.jours, "Jours"],
        [reste.heures, "Heures"],
        [reste.minutes, "Minutes"],
      ]
    : [];
  return (
    <section class="loterie-jeu-compte jeu-panneau jeu-n9" aria-labelledby="loterie-compte-titre" data-testid="loterie-compte">
      <h3 id="loterie-compte-titre" class="loterie-jeu-ruban">
        <span class="jeu-ruban jeu-n9">
          <Px t="Prochain tirage" couleur="creme" relief="ombre" />
        </span>
      </h3>
      <div class="loterie-jeu-compte-corps">
        <Piece cle="sablier" planche={sablier} classe="loterie-jeu-sablier" />
        {reste ? (
          <p class="loterie-jeu-compte-chiffres" role="timer" aria-live="off" aria-label={`Tirage dans ${decompteEnMots(reste)}`} data-testid="loterie-reste">
            {cases.map(([n, mot]) => (
              <span key={mot} class="loterie-jeu-compte-case">
                <Px t={String(n).padStart(2, "0")} classe="loterie-jeu-compte-n" muet />
                <Px t={mot} couleur="doux" muet />
              </span>
            ))}
          </p>
        ) : (
          <p class="loterie-jeu-compte-chiffres" data-testid="loterie-reste">
            <Px t={enAttente ? "Tirage en cours" : "C'est l'heure"} classe="loterie-jeu-compte-n" />
          </p>
        )}
        <div class="loterie-jeu-compte-quand">
          <p data-testid="loterie-quand">
            <Px t={quand} dit={quand} />
          </p>
          <p class="loterie-jeu-heure">
            <Etiquette t="21 h 30" ton="bleu" dit="21 h 30" />
            <Px t="heure de Paris" couleur="doux" />
          </p>
        </div>
      </div>
      {releve && (
        <p class="info-discrete loterie-jeu-releve" data-testid="loterie-releve">
          Parties relues le {instant(releve)}
        </p>
      )}
    </section>
  );
}

/**
 * Vos billets (21 novembre 2026, page de loterie « plus jeu ») : une pile de billets dessinée avec leur nombre, le ticket
 * d'or qui brille, la part de chances lisible d'un coup d'œil. La pile, ses billets ; le ticket d'or, combien ; le disque de votre part des billets
 * comptés pour l'instant (avant le tirage, seuls les boosters ouverts comptent), et la barre de vos billets parmi tous.
 */
function MesBillets({ ma }: { ma: MaLoterie }) {
  const moi = maPart(ma.parts);
  const total = totalDesBillets(ma.parts);
  const mesBillets = moi ? billetsDe(moi) : 0;
  const tickets = moi?.tickets_or ?? 0;
  const part = moi && total > 0 ? mesBillets / total : 0;
  const partEcrite = String(Math.round(part * 1000) / 10).replace(".", ",");
  return (
    <section class="loterie-jeu-billets jeu-panneau jeu-n9" aria-labelledby="loterie-billets-titre" data-testid="loterie-mes-billets">
      <h3 id="loterie-billets-titre" class="loterie-jeu-ruban">
        <span class="jeu-ruban jeu-ruban-bleu jeu-n9">
          <Px t="Vos billets" couleur="creme" relief="ombre" />
        </span>
      </h3>
      <dl class="loterie-jeu-chiffres">
        <div class="loterie-jeu-chiffre" data-sorte="billets">
          <dt>
            <Piece cle={`pile|${Math.min(mesBillets, 100)}`} planche={() => pileDeBillets(mesBillets)} classe="loterie-jeu-pile" />
            <Px t="Billets" couleur="doux" dit="Vos billets" />
          </dt>
          <dd>
            <Px t={nombreEcrit(mesBillets)} classe="loterie-jeu-grand" dit={nombre(mesBillets)} />
          </dd>
        </div>
        <div class="loterie-jeu-chiffre" data-sorte="or" data-brille={tickets > 0 ? "" : undefined}>
          <dt>
            <Piece cle="ticket-d-or" planche={ticketDOr} classe="loterie-jeu-ticket" />
            <Px t="Tickets d'or" couleur="doux" dit="Vos tickets d'or" />
          </dt>
          <dd>
            <Px t={nombreEcrit(tickets)} couleur="or" classe="loterie-jeu-grand" dit={nombre(tickets)} />
          </dd>
        </div>
        <div class="loterie-jeu-chiffre" data-sorte="part">
          <dt>
            <Piece cle={`disque|${part <= 0 ? 0 : part >= 1 ? 100 : Math.min(99, Math.max(1, Math.round(part * 100)))}`} planche={() => disqueDeChance(part)} classe="loterie-jeu-disque" />
            <Px t="Votre part" couleur="doux" dit="Votre part des billets comptés pour l'instant" />
          </dt>
          <dd>
            <Px t={`${partEcrite} %`} classe="loterie-jeu-grand" dit={`${partEcrite} %`} />
          </dd>
        </div>
      </dl>
      <div class="jeu-tube jeu-n9 loterie-jeu-barre" role="img" aria-label={`Vos billets : ${nombre(mesBillets)} sur ${nombre(total)} comptés pour l'instant`}>
        <div class="jeu-plein jeu-plein-bleu jeu-n9" style={`--part:${total > 0 && mesBillets > 0 ? Math.max(0.02, Math.min(1, mesBillets / total)) : 0}`} />
        <Px t={`${nombreEcrit(mesBillets)} sur ${nombreEcrit(total)}`} couleur="creme" relief="cerne" taille="petite" muet />
      </div>
    </section>
  );
}

/**
 * Votre semaine (décision du pilote, 20 novembre 2026, à la place du guichet : plus aucun billet ne s'achète ; écran de jeu
 * du 21 novembre 2026) : le booster du jour en grand, à ouvrir d'un clic par l'animation des boosters, puis les sept jours du
 * mardi au lundi, un booster par jour joué avec le clan, fermé ou ouvert. Le serveur tire le ticket d'or ; l'écran montre ce
 * qu'il répond, puis relit la loterie.
 */
function MesBoosters({ ma, onOuvert }: { ma: MaLoterie; onOuvert: (apres: MaLoterie) => void }) {
  const or = ma.or ?? TICKET_D_OR;
  const [aujourdhui] = useState(() => jourDeParis(new Date()));
  const rangee = useMemo(() => semaineDesBoosters(ma.tirage, ma.boosters ?? [], aujourdhui), [ma.tirage, ma.boosters, aujourdhui]);
  const fermes = rangee.filter((j) => j.etat === "ferme").length;
  const duJour = rangee.find((j) => j.jour === aujourdhui) ?? null;
  // Le booster en cours d'ouverture : son jour, et un compteur pour qu'un « suivant » ouvre une fenêtre neuve.
  const [enCours, setEnCours] = useState<{ jour: string; n: number } | null>(null);
  // La loterie la plus récente, pour qu'une réponse arrivée après une autre ne la remplace pas par une plus ancienne.
  const derniere = useRef(ma);
  derniere.current = ma;
  const ouvrir = (jour: string) => {
    // Dans le clic : sinon certains navigateurs gardent la scène muette.
    reveillerLeSon();
    setEnCours((e) => ({ jour, n: (e?.n ?? 0) + 1 }));
  };
  return (
    <section class="loterie-jeu-boosters jeu-panneau jeu-n9" aria-labelledby="loterie-boosters-titre" data-testid="loterie-boosters">
      <h3 id="loterie-boosters-titre" class="loterie-jeu-ruban">
        <span class="jeu-ruban jeu-ruban-bleu jeu-n9">
          <Px t="Votre semaine" couleur="creme" relief="ombre" />
        </span>
      </h3>
      <div class="loterie-jeu-du-jour" data-etat={duJour?.etat ?? "autre-tirage"} data-testid="loterie-du-jour">
        {duJour?.etat === "ferme" ? (
          <button type="button" class="loterie-jeu-du-jour-paquet" tabIndex={-1} disabled={enCours !== null} onClick={() => ouvrir(duJour.jour)} data-testid="loterie-ouvrir-du-jour">
            <PaquetEnImage sorte="loterie" classe="loterie-jeu-du-jour-image" />
            <span class="sr-only">Ouvrir le booster de loterie d'aujourd'hui</span>
          </button>
        ) : (
          <span class="loterie-jeu-du-jour-paquet" aria-hidden="true">
            <MiniBooster etat={duJour?.etat === "ouvert" ? "ouvert" : "vide"} />
          </span>
        )}
        <div class="loterie-jeu-du-jour-texte">
          <p>
            <Px t="Booster du jour" couleur="doux" />
          </p>
          {duJour?.etat === "ferme" && <BoutonDesBoosters t="Ouvrir" dit="Ouvrir le booster de loterie d'aujourd'hui" or disabled={enCours !== null} onClick={() => ouvrir(duJour.jour)} testid="loterie-ouvrir-du-jour-bouton" />}
          {duJour?.etat === "ouvert" && duJour.booster && (
            <p class="loterie-jeu-gain-du-jour">
              <Px t={`+${nombreEcrit(duJour.booster.billets ?? 0)}`} classe="loterie-jeu-grand" dit={billetsEnMots(duJour.booster.billets ?? 0)} />
              {duJour.booster.ticket_or && <Etiquette t={`Ticket d'or +${nombreEcrit(or.billets)}`} ton="or" dit={`et un ticket d'or, ${billetsEnMots(or.billets)} de plus`} />}
            </p>
          )}
          {duJour?.etat === "ouvert" && <p class="loterie-jeu-mot">Les points de vos parties de plus tard aujourd'hui s'y ajoutent.</p>}
          {duJour?.etat === "a-venir" && <p class="loterie-jeu-mot">Il arrive après votre première partie avec le clan aujourd'hui, une fois relue.</p>}
          {duJour === null && <p class="loterie-jeu-mot">Vos parties d'aujourd'hui comptent pour le tirage suivant.</p>}
        </div>
      </div>
      <ol class="loterie-jeu-semaine" aria-label="Vos boosters de loterie, un par jour joué avec le clan" data-testid="loterie-semaine">
        {rangee.map((j) => {
          const nom = jourDeLaRangee(j.jour);
          const dit = `${jourEnMots(j.jour)} : ${motDuJour(j.etat, j.booster?.billets ?? null, j.booster?.ticket_or ?? null)}`;
          return (
            <li key={j.jour} class="loterie-jeu-jour" data-etat={j.etat} data-aujourdhui={j.jour === aujourdhui ? "" : undefined} data-testid="loterie-booster">
              {j.etat === "ferme" ? (
                <button type="button" class="loterie-jeu-case" disabled={enCours !== null} onClick={() => ouvrir(j.jour)} aria-label={`Ouvrir le booster du ${jourEnMots(j.jour)}`} data-testid="loterie-ouvrir-booster">
                  <MiniBooster etat="ferme" />
                </button>
              ) : (
                <span class="loterie-jeu-case" role="img" aria-label={dit}>
                  <MiniBooster etat={j.etat === "ouvert" ? "ouvert" : "vide"} />
                </span>
              )}
              <span class="loterie-jeu-nom" aria-hidden="true">
                <Px t={nom} couleur={j.jour === aujourdhui ? "or" : "doux"} muet />
              </span>
              {j.etat === "ouvert" && j.booster && (
                <span class="loterie-jeu-gain" aria-hidden="true">
                  <Px t={`+${nombreEcrit(j.booster.billets ?? 0)}`} muet />
                  {j.booster.ticket_or && <Etiquette t={`+${nombreEcrit(or.billets)}`} ton="or" />}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div class="loterie-jeu-notes" aria-live="polite">
        {(ma.boosters ?? []).length === 0 ? (
          <p data-testid="loterie-sans-booster">
            Un booster de loterie arrive chaque jour où vous jouez avec le clan : autant de billets que de points rapportés ce jour-là, et une fois sur {nombre(or.sur)} un ticket d'or qui vaut {billetsEnMots(or.billets)} de plus.
          </p>
        ) : (
          fermes > 0 && <p>Un booster pas ouvert compte quand même : le serveur l'ouvre juste avant le tirage.</p>
        )}
      </div>
      {enCours && (
        <FenetreDuBoosterDeLoterie
          key={enCours.n}
          jour={enCours.jour}
          aujourdhui={aujourdhui}
          suivant={boosterSuivant(rangee, enCours.jour)}
          onOuvert={(ouvert) => onOuvert(apresLOuverture(derniere.current, ouvert))}
          onSuivant={ouvrir}
          onFermer={() => setEnCours(null)}
        />
      )}
    </section>
  );
}




const majuscule = (texte: string): string => texte.charAt(0).toUpperCase() + texte.slice(1);

/**
 * L'onglet « La loterie » de « Mon Gaulois » (16 novembre 2026), dans la mise en page choisie par le pilote, « le podium
 * d'abord » : la date du tirage en grand, les trois cases des lots où chaque gagnant paraît devant sa bannière, la ligne
 * des parts en ruban, sans or, puis vos boosters de loterie de la semaine (écran de jeu du 21 novembre 2026 : plus aucun
 * billet ne s'achète). Chaque mardi à 21 h 30 (le lundi jusqu'au 17 novembre 2026), le serveur tire l'or, l'argent puis le
 * bronze parmi les billets des sept jours d'avant. Tout vient de `get_loterie` ; rien n'est du temps réel : la page se relit
 * à l'ouverture de l'onglet, après l'ouverture d'un booster, et autour de l'heure du tirage.
 */
export default function LoterieDuMardi({ actif }: { actif: boolean }) {
  const [etat, setEtat] = useState<Etat>({ kind: "attente" });
  const [volet, setVolet] = useState<"moi" | "parts" | "dernier" | "regles">("moi");

  const lire = useCallback(async (discret: boolean) => {
    if (!discret) setEtat({ kind: "lecture" });
    try {
      const ma = lireLoterie(await call<unknown>("get_loterie"));
      if (ma) setEtat({ kind: "prete", ma });
      else if (!discret) setEtat({ kind: "erreur", message: ILLISIBLE, reessayer: true });
    } catch (e) {
      if (!discret) setEtat({ kind: "erreur", message: messageOf(e), reessayer: !(e instanceof ServerError && SANS_RETOUR.has(e.code)) });
    }
  }, []);

  useEffect(() => {
    if (actif) void lire(etat.kind === "prete");
  }, [actif]);

  const ma = etat.kind === "prete" ? etat.ma : null;
  // Le dernier tirage pas encore vu par ce navigateur se montre en tête, comme un événement, le temps de cette visite ; il se
  // range ensuite en bas de la page. Décidé une fois par tirage : sa lecture le note vu, et la page ne saute pas.
  const nouveaux = useRef(new Map<string, boolean>());
  const tirageFait = ma?.dernier?.tirage ?? null;
  if (tirageFait && !nouveaux.current.has(tirageFait)) {
    let vu: string | null = null;
    try {
      vu = localStorage.getItem(CLE_DU_TIRAGE_VU);
    } catch {
      // Sans stockage : le tirage n'est pas en tête, il se joue quand même à sa place.
      vu = tirageFait;
    }
    nouveaux.current.set(tirageFait, vu !== tirageFait);
  }
  const dernierNouveau = tirageFait !== null && nouveaux.current.get(tirageFait) === true;
  // Le tirage attendu n'est pas encore lu : l'heure vient de passer, le serveur le fait dans la minute. Au-delà de vingt
  // minutes, l'écran n'attend plus : il ne promet pas un tirage qui n'est pas venu.
  const attendu = ma ? addDays(ma.tirage, -7) : null;
  const depuis = ma ? Date.now() - (Date.parse(ma.heure) - 7 * 86_400_000) : 0;
  const enAttente = ma !== null && attendu !== null && attendu >= PREMIER_TIRAGE_LOTERIE && (ma.dernier?.tirage ?? "") < attendu && depuis >= 0 && depuis < 20 * 60_000;

  // Autour de l'heure : une relecture juste après le tirage, puis toutes les 40 secondes tant qu'il n'est pas lu.
  useEffect(() => {
    if (!actif || !ma) return;
    const avant = Date.parse(ma.heure) - Date.now();
    const delai = enAttente ? 40_000 : avant > 0 && avant < 6 * 3600_000 ? avant + 45_000 : null;
    if (delai === null) return;
    const minuterie = setTimeout(() => void lire(true), delai);
    return () => clearTimeout(minuterie);
  }, [actif, ma, enAttente, lire]);

  if (etat.kind === "attente" || etat.kind === "lecture") return <Loading label="Lecture de la loterie…" />;
  if (etat.kind === "erreur") return <Problem message={etat.message} onRetry={etat.reessayer ? () => void lire(false) : undefined} />;

  const { ma: loterie } = etat;
  const podium = loterie.dernier ? gagnants(loterie.dernier.parts) : [];
  const volets = ([["moi", "Ma semaine"], ["parts", "Les parts"], ["dernier", "Dernier tirage"], ["regles", "Lots et règles"]] as const).filter(([id]) => (id === "parts" ? loterie.parts.length > 0 : id === "dernier" ? (loterie.dernier?.parts.length ?? 0) > 0 : true));
  const gagnees = boostersGagnesEnMots(loterie.bons);
  return (
    <div class="loterie loterie-jeu" data-testid="loterie">
      <TheatreDeLaLoterie
        ma={loterie}
        nouveau={dernierNouveau}
        fronton={<CompteARebours heure={loterie.heure} tirage={loterie.tirage} releve={loterie.releve} enAttente={enAttente} />}
      />

      <section class="lot-volets" aria-label="La loterie en détail">
        <nav class="pp-onglets" aria-label="La loterie">
          {volets.map(([id, mot]) => (
            <button key={id} type="button" aria-pressed={id === volet} onClick={() => setVolet(id)} data-testid={`loterie-volet-${id}`}>
              <Px t={mot} couleur={id === volet ? "encre" : "creme"} />
            </button>
          ))}
        </nav>
        <div class="lot-volet" key={volet}>
          {enAttente && (
            <p class="lot-avis" role="status" data-testid="loterie-attente">
              Le tirage du {jourEnMots(attendu ?? loterie.tirage)} arrive dans la minute.
            </p>
          )}
          {volet === "moi" && (
            <>
              <MesBillets ma={loterie} />
              <MesBoosters
                ma={loterie}
                onOuvert={(apres) => {
                  setEtat({ kind: "prete", ma: apres });
                  // La part de chacun se relit au serveur, sans effacer l'écran.
                  void lire(true);
                }}
              />
              {gagnees.length > 0 && (
                <p class="lot-avis" data-testid="loterie-gagnees">
                  À ouvrir sans rien payer : {gagnees.join(", ")}. <a href="#pochettes">Les ouvrir</a>
                </p>
              )}
            </>
          )}
          {volet === "parts" && <LesParts parts={loterie.parts} />}
          {volet === "dernier" && loterie.dernier && (
            <>
              <p class="lot-date">
                <Px t={majuscule(jourEnMots(loterie.dernier.tirage))} couleur="or" relief="cerne" />
              </p>
              <ol class="lot-cartes">
                {podium.map((g) => {
                  const lot = loterie.lots.find((l) => l.rang === g.rang);
                  return lot && <CarteDuLot key={g.rang} lot={lot} gagnant={g.part} />;
                })}
              </ol>
              <LesParts parts={loterie.dernier.parts} sauf={podium.map((g) => g.part)} />
            </>
          )}
          {volet === "regles" && (
            <>
              <ol class="lot-cartes" aria-label="Les lots du podium" data-testid="loterie-lots">
                {RANGS.map((rang) => {
                  const lot = loterie.lots.find((l) => l.rang === rang);
                  return lot && <CarteDuLot key={rang} lot={lot} />;
                })}
              </ol>
              <LesRegles ma={loterie} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
