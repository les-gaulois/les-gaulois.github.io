import { useEffect, useRef, useState } from "preact/hooks";
import type { Marcheur } from "../progression/Montagne";
import { fmtCount, fmtDec1, fmtInt, fmtPct, fmtRank, NO_DATA } from "../../lib/format";
import { motionAllowed } from "../../lib/fx/motion";
import {
  PARTIES_POUR_LA_MOYENNE,
  PARTIES_POUR_LE_TAUX,
  dansCombien,
  heureAuClavier,
  heureLue,
  jourLu,
  prochainRendezVous,
  rangDeLHeure,
  type Creneau,
  type HeureLue,
  type Semaine,
} from "../../lib/quand-jouer";
import { HEATMAP_DAYS, type Slot } from "../../lib/sessions";
import { WEEKDAYS_FR, parisParts } from "../../lib/time";

const HEURES = Array.from({ length: 24 }, (_, h) => h);
type Mesure = "parties" | "gaulois" | "taux";
/** `part` : de 0 à 1, pour la couleur de la case. `null` : trop peu de parties, la case reste vide. */
const MESURES: Readonly<Record<Mesure, { nom: string; teinte: string; total: string; ecrire: (l: HeureLue) => string; part: (l: HeureLue, max: number) => number | null; note: string }>> = {
  parties: { nom: "Parties", teinte: "#b34a18", total: "Total", ecrire: (l) => fmtInt(l.parties), part: (l, max) => l.parties / max, note: "" },
  gaulois: {
    nom: "Gaulois par partie",
    teinte: "#8a5a00",
    total: "Le jour",
    ecrire: (l) => (l.gaulois === null ? "" : fmtDec1(l.gaulois)),
    part: (l) => (l.gaulois === null ? null : Math.min(1, l.gaulois / 6)),
    note: `Case vide : moins de ${PARTIES_POUR_LA_MOYENNE} parties.`,
  },
  taux: {
    nom: "Taux de victoire",
    teinte: "#1f63b8",
    total: "Le jour",
    ecrire: (l) => (l.taux === null ? "" : fmtDec1(l.taux)),
    part: (l) => (l.taux === null ? null : Math.max(0, Math.min(1, (l.taux - 20) / 50))),
    note: `Victoires sur 100 parties. Case vide : moins de ${PARTIES_POUR_LE_TAUX} parties.`,
  },
};
const CLES = ["parties", "gaulois", "taux"] as const;

const heureDite = (h: number): string => `${h}\u00a0h`;
const nomDe = (c: Creneau): string => `${WEEKDAYS_FR[c.jour]} ${heureDite(c.heure)}`;
const memes = (a: Creneau | null, b: Creneau): boolean => a !== null && a.jour === b.jour && a.heure === b.heure;
/** Une souris qui bouge vraiment : la page qui défile sous elle ne change pas l'heure choisie. */
const aLaSouris = (e: PointerEvent): boolean => e.pointerType === "mouse" && (e.movementX !== 0 || e.movementY !== 0);
/** Tout ce qu'on sait d'une heure, en une phrase : l'infobulle et le nom lu par un lecteur d'écran. */
const phrase = (c: Creneau, l: HeureLue): string =>
  [`${nomDe(c)} : ${fmtCount(l.parties, "partie")}`, l.gaulois !== null && `${fmtDec1(l.gaulois)} Gaulois par partie`, l.taux !== null && `${fmtPct(l.taux)} de victoires`].filter(Boolean).join(", ");

interface Props {
  semaine: Semaine;
  slots: Slot[];
  marcheur: Marcheur;
  discord: string;
}

export default function LaSemaine({ semaine, slots, marcheur, discord }: Props) {
  const tete = slots[0];
  const [mesure, setMesure] = useState<Mesure>("parties");
  const [choix, setChoix] = useState<Creneau>({ jour: tete?.weekday ?? 0, heure: tete?.hour ?? 20 });
  // L'heure qu'il est à Paris : seulement dans le navigateur, la page est construite d'avance.
  const [ici, setIci] = useState<Creneau | null>(null);
  const boite = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lire = () => {
      const p = parisParts(new Date());
      setIci((avant) => (memes(avant, { jour: p.weekday, heure: p.hour }) ? avant : { jour: p.weekday, heure: p.hour }));
    };
    lire();
    // Sur un petit écran, la grille s'ouvre sur les heures du soir, pas sur la nuit.
    const b = boite.current;
    const c = b?.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement;
    if (b && c && b.scrollWidth > b.clientWidth) b.scrollLeft = c.offsetLeft - b.clientWidth / 2;
    const minuterie = setInterval(lire, 30_000);
    return () => clearInterval(minuterie);
  }, []);

  const max = Math.max(1, ...semaine.parties.flat());
  const m = MESURES[mesure];
  const vue = heureLue(semaine, choix);
  const rang = rangDeLHeure(semaine, choix);
  const prochain = ici && prochainRendezVous(slots, ici);
  const affiche = prochain?.slot ?? tete;

  /** Les flèches passent d'une heure à l'autre, dans la grille comme sous les barres. */
  const auClavier = (e: KeyboardEvent) => {
    const vers = heureAuClavier(e.key, choix);
    if (!vers) return;
    e.preventDefault();
    setChoix(vers);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-h="${vers.heure}"]${(e.currentTarget as HTMLElement).tagName === "TBODY" ? `[data-j="${vers.jour}"]` : ""}`)?.focus();
  };
  const ouvrir = (c: Creneau) => {
    setChoix(c);
    detail.current?.scrollIntoView({ block: "nearest", behavior: motionAllowed() ? "smooth" : "auto" });
  };

  const duJour = HEURES.map((heure) => heureLue(semaine, { jour: choix.jour, heure }));
  const haut = Math.max(1, ...duJour.map((l) => l.parties));

  return (
    <div class="qj-tout">
      {affiche && (
        <div class="ps-verre qj-prochain" data-testid="next-slot">
          <div class="qj-feu" aria-hidden="true" />
          <div>
            <p>{!prochain ? "Le grand rendez-vous de la semaine" : prochain.dans ? "Prochain grand rendez-vous" : "C'est maintenant"}</p>
            <strong>{nomDe({ jour: affiche.weekday, heure: affiche.hour })}</strong>
            <p>
              {prochain && prochain.dans > 0 && `${dansCombien(prochain.dans)}. `}
              {fmtCount(affiche.games, "partie")} à cette heure en {HEATMAP_DAYS} jours, {fmtDec1(affiche.avgPlayers)} Gaulois par partie.
            </p>
          </div>
          <a class="ps-bouton" href={discord} rel="noopener">Trouver un groupe sur Discord</a>
        </div>
      )}
      {slots.length === 0 ? (
        <p class="ps-verre qj-vide">Pas assez de parties pour dégager un créneau.</p>
      ) : (
        <ol class="qj-creneaux" aria-label="Meilleurs créneaux pour jouer ensemble">
          {slots.map((s, i) => {
            const c = { jour: s.weekday, heure: s.hour };
            return (
              <li key={i} data-testid="best-slot">
                <button type="button" class="ps-verre" aria-pressed={memes(c, choix)} onClick={() => ouvrir(c)}>
                  <em aria-hidden="true">{i + 1}</em>
                  <b>{nomDe(c)}</b>
                  <span>{fmtInt(s.games)} parties, {fmtDec1(s.avgPlayers)} Gaulois chacune</span>
                  <span class="meter" aria-hidden="true"><i style={{ "--v": `${(s.games / max) * 100}%` }} /></span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <section class="qj-semaine" aria-labelledby="heat-title">
        <div class="ps-tete">
          <h2 id="heat-title" class="section-title">Toute la semaine</h2>
          <div class="ps-choix" role="group" aria-label="Mesure affichée">
            {CLES.map((cle) => (
              <button key={cle} type="button" aria-pressed={mesure === cle} onClick={() => setMesure(cle)}>{MESURES[cle].nom}</button>
            ))}
          </div>
        </div>
        <div class="ps-verre qj-cadre">
          <div class="qj-defile" ref={boite}>
            <table class="qj-grille" data-mesure={mesure} data-testid="heatmap" data-ripple-group>
              <caption class="sr-only">{m.nom}, par jour de la semaine et par heure de Paris, sur {HEATMAP_DAYS} jours. Les flèches du clavier passent d'une heure à l'autre.</caption>
              <thead>
                <tr>
                  <td />
                  {HEURES.map((h) => <th key={h} scope="col">{heureDite(h)}</th>)}
                  <th scope="col">{m.total}</th>
                </tr>
              </thead>
              <tbody onKeyDown={auClavier}>
                {WEEKDAYS_FR.map((nom, jour) => (
                  <tr key={nom}>
                    <th scope="row" data-ici={ici?.jour === jour ? "" : undefined}>{nom}</th>
                    {HEURES.map((heure) => {
                      const c = { jour, heure };
                      const l = heureLue(semaine, c);
                      const part = m.part(l, max);
                      const dit = phrase(c, l);
                      const pris = memes(c, choix);
                      return (
                        <td key={heure} class="heat-cell qj-case" data-ripple="scale" style={{ "--d": jour, "--h": heure }} title={dit}>
                          <button
                            type="button"
                            data-j={jour}
                            data-h={heure}
                            data-ici={memes(ici, c) ? "" : undefined}
                            aria-pressed={pris}
                            aria-label={dit}
                            tabIndex={pris ? 0 : -1}
                            style={{ "--f": l.parties === 0 ? 0 : (0.2 + (l.parties / max) * 0.8).toFixed(2), "--c": `color-mix(in oklab, #121d4a, ${m.teinte} ${Math.round((part ?? 0) * 85)}%)` }}
                            onClick={() => setChoix(c)}
                            onPointerMove={(e) => !pris && aLaSouris(e) && setChoix(c)}
                          >
                            {m.ecrire(l)}
                          </button>
                        </td>
                      );
                    })}
                    <td class="qj-total">{m.ecrire(jourLu(semaine, jour)) || NO_DATA}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="qj-legende"><span class="qj-ici">L'heure qu'il est à Paris</span>{m.note && <span>{m.note}</span>}</p>
        </div>

        <div class="ps-verre qj-detail" ref={detail} data-testid="slot-detail">
          <div>
            <h3>{WEEKDAYS_FR[choix.jour]}, de {heureDite(choix.heure)} à {heureDite((choix.heure + 1) % 24)}</h3>
            <dl>
              <div><dt>{vue.parties > 1 ? "parties" : "partie"} en {HEATMAP_DAYS} jours</dt><dd>{fmtInt(vue.parties)}</dd></div>
              <div><dt>{vue.gaulois === null ? "trop peu de parties pour une moyenne" : "Gaulois par partie"}</dt><dd>{vue.gaulois === null ? NO_DATA : fmtDec1(vue.gaulois)}</dd></div>
              <div><dt>{vue.taux === null ? "trop peu de parties pour un taux" : "de victoires"}</dt><dd>{fmtPct(vue.taux)}</dd></div>
            </dl>
            <p>{rang === null ? "Aucune partie à cette heure." : rang === 1 ? "L'heure la plus jouée de la semaine." : `${fmtRank(rang)} heure la plus jouée, sur les 168 de la semaine.`}</p>
          </div>
          <figure>
            <figcaption>
              <b>Tout le {WEEKDAYS_FR[choix.jour]?.toLowerCase()}</b>
              <span class="ps-graphe-cle" style={{ "--c": "#5c94ff" }}>Victoires</span>
              <span class="ps-graphe-cle" style={{ "--c": "#ff7176" }}>Défaites</span>
            </figcaption>
            <div class="qj-barres" role="group" aria-label={`Parties du ${WEEKDAYS_FR[choix.jour]?.toLowerCase()}, heure par heure`} onKeyDown={auClavier}>
              {duJour.map((l, heure) => (
                <button
                  key={heure}
                  type="button"
                  data-h={heure}
                  aria-pressed={heure === choix.heure}
                  aria-label={`${heureDite(heure)} : ${fmtCount(l.victoires, "victoire")}, ${fmtCount(l.parties - l.victoires, "défaite")}`}
                  tabIndex={heure === choix.heure ? 0 : -1}
                  onClick={() => setChoix({ jour: choix.jour, heure })}
                  onPointerMove={(e) => heure !== choix.heure && aLaSouris(e) && setChoix({ jour: choix.jour, heure })}
                >
                  <i style={{ "--v": l.victoires / haut, "--p": (l.parties - l.victoires) / haut }} />
                  <span>{heure}</span>
                </button>
              ))}
              {/* Un Gaulois du clan, debout sur la barre de l'heure montrée. */}
              <img
                class="ps-gaulois qj-gaulois"
                src={marcheur.image}
                width={marcheur.largeur}
                height={marcheur.hauteur}
                style={{ "--l": marcheur.largeur, "--x": (choix.heure + 0.5) / 24, "--y": vue.parties / haut }}
                alt=""
              />
            </div>
          </figure>
        </div>
      </section>
    </div>
  );
}
