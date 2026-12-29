import type { ComponentChildren, JSX } from "preact";
import { useState } from "preact/hooks";
import { call } from "../../lib/compte/api";
import { fmtDateTime, fmtInt } from "../../lib/format";
import { ORDRE_RARETES, type Rarete } from "../../lib/gaulois";
import { lireEconomie, nomRarete, type EconomieDuVillage } from "../../lib/village/direction";
import { delaiEnMots, lireMarcheDeLaDirection, type MarcheDeLaDirection, type ObjetCompte } from "../../lib/village/marche-direction";
import { jourCourtEnMots, lireRetours, nomDeLArrivee, NOMS_DES_USAGES, partEnMots, type Part, type PasEncore, type RetoursDuVillage } from "../../lib/village/retours";
import { useCadre } from "./cadre";
import { useLu } from "./donnees";
import { Melange, Portes } from "./Graphique";
import { Anneau, Barres, Chiffres, Cles, dit, Ic, Parts, pl, Pli, T, Tableau, type Chiffre, type Icone } from "./kit";
import { useVivant } from "./lectures";
import Page, { Attente, Panne } from "./Page";

export const COULEUR_DE_RARETE: Readonly<Record<Rarete, string>> = { commun: "#4aa3ff", "peu-commun": "#5468ff", epique: "#a45cff", mystique: "#ff3f58", legendaire: "#f2b632" };
export const iconeDeRarete = (r: Rarete): Icone => `r${ORDRE_RARETES.indexOf(r)}` as Icone;

type Partie = "ensemble" | "membres" | "stateres" | "marche";
const PARTIES: readonly (readonly [Partie, string, Icone])[] = [
  ["ensemble", "Tout", "graphique"],
  ["membres", "Les membres", "ensemble"],
  ["stateres", "Les statères", "pieces"],
  ["marche", "Le marché", "balance"],
];
const AIDES: Readonly<Record<Partie, readonly string[]>> = {
  ensemble: ["Allumez ou éteignez les courbes pour les comparer. Passez la souris ou le doigt pour lire un jour.", "Les autres parties se lisent pareil : quatre nombres, les courbes, deux graphiques, puis le détail plié."],
  membres: ["Un membre compte une fois par jour, dès qu'il ouvre Mon Gaulois. Ses pages vues ne sont pas suivies.", "« Fidèles » : venus au moins six des sept derniers jours. « Pas revus » : arrivés depuis une semaine ou plus, et pas venus ces 7 jours.", "Les ronds suivent les nouveaux : combien étaient encore là le lendemain, après 7 jours et après 30 jours."],
  stateres: ["Un statère se gagne en rapportant des points au clan, 60 par point. Il ne s'achète pas.", "« En circulation » : ce que tous les membres possèdent en ce moment.", "Aucun solde personnel ne s'affiche ici."],
  marche: ["Les membres se vendent leurs doubles entre eux. Le jeu ne crée aucun statère dans ces échanges.", "« Revente » : un objet rendu au jeu contre une part de son prix.", "« Prix payé » compare le prix moyen des ventes au prix de repère de la rareté. Aucun nom de joueur ne s'affiche."],
};
/** L'icône et la couleur de chaque partie du jeu : les jeux, les échanges, son Gaulois, le pass. */
const USAGES: Readonly<Record<string, readonly [Icone, string]>> = {
  boosters: ["booster", T.orange],
  loterie: ["loterie", T.violet],
  pass: ["drapeau", T.vert],
  vestiaire: ["tunique", T.bleu],
  duel: ["epee", T.violet],
  casino: ["de", T.violet],
  boutique: ["boutique", T.orange],
  forge: ["forge", T.bleu],
  marche: ["balance", T.orange],
};

interface Lus {
  r: RetoursDuVillage | undefined;
  e: EconomieDuVillage | undefined;
  m: MarcheDeLaDirection | undefined;
}
interface Contenu {
  chiffres: Chiffre[];
  courbes?: ComponentChildren;
  deux?: ComponentChildren;
  details?: readonly (readonly [string, ComponentChildren])[];
}
let gardee: Partie = "ensemble";

export default function TableauDeBord() {
  const { prendre } = useCadre();
  const [partie, setPartie] = useState<Partie>(() => {
    const o = prendre();
    return (gardee = PARTIES.find(([p]) => p === o)?.[0] ?? gardee);
  });
  const retours = useLu("retours", async () => lireRetours(await call<unknown>("get_village_retours")));
  const eco = useLu("economie", async () => lireEconomie(await call<unknown>("get_village_economie")));
  const marche = useLu("marche", async () => lireMarcheDeLaDirection(await call<unknown>("get_village_marche")));
  const relire = () => Promise.all([retours.relire(), eco.relire(), marche.relire()]);
  useVivant(relire);
  const lus: Lus = { r: retours.d, e: eco.d, m: marche.d };
  const e = retours.e ?? eco.e ?? marche.e;
  const { chiffres, courbes, deux, details } = VUES[partie](lus);
  return (
    <Page id="village" aide={AIDES[partie]}>
      <Portes
        nom="Quelle partie"
        liste={PARTIES}
        actif={partie}
        onChoix={(p) => {
          gardee = p;
          setPartie(p);
        }}
      />
      <Panne e={e} relire={relire} garde={Boolean(lus.r ?? lus.e ?? lus.m)} />
      {!lus.r && !lus.e && !lus.m ? (
        !e && <Attente />
      ) : (
        <>
          <section class="d-bloc">
            <Chiffres liste={chiffres} />
          </section>
          {courbes}
          {deux && <div class="d-deux">{deux}</div>}
          {details && (
            <section class="d-bloc d-ras">
              {details.map(([t, x]) => (
                <Pli key={t} titre={t}>
                  {x}
                </Pli>
              ))}
            </section>
          )}
        </>
      )}
    </Page>
  );
}

const venusAujourdhui = (r: RetoursDuVillage | undefined): Chiffre => ({
  nom: "Venus aujourd'hui",
  valeur: r?.jours.at(-1)?.venus ?? null,
  sous: r?.jours.at(-2) ? `hier : ${fmtInt(r.jours.at(-2)!.venus)}` : "membres",
  icone: "bottes",
});
const usages = (r: RetoursDuVillage | undefined) =>
  r && (
    <section class="d-bloc">
      <h2>Ce qu'ils ont fait en 7 jours</h2>
      {r.usages.some((u) => u.gaulois > 0) ? (
        <>
          <Barres
            liste={r.usages
              .filter((u) => u.partie !== "boutique" || u.gaulois > 0)
              .sort((a, z) => z.gaulois - a.gaulois)
              .map((u) => ({ nom: NOMS_DES_USAGES[u.partie] ?? u.partie, n: u.gaulois, ...(USAGES[u.partie] ? { icone: USAGES[u.partie]![0], coul: USAGES[u.partie]![1] } : {}) }))}
          />
          <Cles
            liste={[
              ["Jeux", T.violet],
              ["Achats et ventes", T.orange],
              ["Son Gaulois", T.bleu],
              ["Le pass", T.vert],
            ]}
          />
        </>
      ) : (
        <p class="d-doux">Personne n'a rien fait ces 7 jours.</p>
      )}
    </section>
  );
const ouVont = (e: EconomieDuVillage | undefined) => {
  if (!e) return null;
  const l = (
    [
      ["Boosters", e.pochettes.total, T.bleu, "booster"],
      ["Boutique, avant sa fermeture", e.boutique.total, T.vert, "boutique"],
      ["Forge", e.gravures?.total ?? null, T.violet, "forge"],
      ["Encore dans les bourses", e.circulation, T.orange, "bourse"],
    ] as const
  ).flatMap(([nom, n, coul, icone]) => (n === null ? [] : [{ nom, n, coul, icone }]));
  return (
    <section class="d-bloc">
      <h2>Où sont passés les statères</h2>
      <Parts liste={l} />
    </section>
  );
};
const objet = (o: { nom: string; rarete: Rarete }) => (
  <span class="d-rarete">
    <Ic n={iconeDeRarete(o.rarete)} />
    {o.nom}
  </span>
);
const rarete = (r: Rarete) => objet({ nom: nomRarete(r), rarete: r });
/** Combien sont revenus, tous groupes notés réunis. `null` : pas encore de groupe à compter. */
const reviennent = (r: RetoursDuVillage, quoi: (a: RetoursDuVillage["arrivees"][number]) => Part | PasEncore): Part | null => {
  const l = r.arrivees.map(quoi).filter((p): p is Part => typeof p === "object");
  return l.length ? { revenus: l.reduce((s, p) => s + p.revenus, 0), sur: l.reduce((s, p) => s + p.sur, 0) } : null;
};

const VUES: Readonly<Record<Partie, (l: Lus) => Contenu>> = {
  ensemble: ({ r, e, m }) => {
    const j = m?.parJour ?? [];
    const venus = new Map(r?.jours.map((x) => [x.jour, x.venus]));
    // Les jours d'avant le premier compte des venues n'entrent pas : un jour non noté n'est pas zéro.
    const jours = r ? j.filter((x) => venus.has(x.jour)) : j;
    return {
      chiffres: [
        venusAujourdhui(r),
        { nom: "Fidèles", valeur: r?.fideles ?? null, sous: "6 jours sur 7 ou plus", icone: "flamme" },
        { nom: "Ventes, 7 jours", valeur: m ? m.periodes.sept_jours.ventes_offres + m.periodes.sept_jours.ventes_demandes : null, sous: "au marché", icone: "balance" },
        { nom: "En circulation", valeur: e?.circulation ?? null, sous: "statères", icone: "bourse" },
      ],
      courbes: (
        <Melange
          cle="ensemble"
          noms={jours.map((x) => jourCourtEnMots(x.jour))}
          courbes={[
            ...(r ? [{ nom: "Membres venus", coul: T.bleu, valeurs: jours.map((x) => venus.get(x.jour) ?? 0) }] : []),
            { nom: "Boosters ouverts", coul: T.orange, valeurs: jours.map((x) => x.pochettes) },
            { nom: "Ventes au marché", coul: T.vert, valeurs: jours.map((x) => x.ventes) },
            { nom: "Demandes posées", coul: T.violet, valeurs: jours.map((x) => x.demandes) },
          ]}
        />
      ),
      deux: (
        <>
          {usages(r)}
          {ouVont(e)}
        </>
      ),
    };
  },
  membres: ({ r }) => {
    if (!r) return { chiffres: [] };
    const ronds = [
      ["Le lendemain", reviennent(r, (a) => a.lendemain), "soiree"],
      ["Après 7 jours", reviennent(r, (a) => a.septJours), "sablier"],
      ["Après 30 jours", reviennent(r, (a) => a.trenteJours), "flamme"],
    ] as const;
    return {
      chiffres: [
        venusAujourdhui(r),
        { nom: "Ces 7 jours", valeur: r.septJours, sous: `sur ${pl(r.gaulois, "Gaulois", "Gaulois")}`, icone: "ensemble" },
        { nom: "Fidèles", valeur: r.fideles, sous: "6 jours sur 7 ou plus", icone: "flamme" },
        { nom: "Pas revus", valeur: r.partis, sous: "depuis 7 jours ou plus", icone: "porte" },
      ],
      courbes: <Melange cle="membres" noms={r.jours.map((x) => jourCourtEnMots(x.jour))} courbes={[{ nom: "Membres venus", coul: T.bleu, valeurs: r.jours.map((x) => x.venus) }]} />,
      deux: (
        <>
          {usages(r)}
          <section class="d-bloc">
            <h2>Les nouveaux reviennent ?</h2>
            <ul class="d-anneaux">
              {ronds.map(([nom, p, icone]) => (
                <li key={nom}>
                  <Anneau part={p ? (p.revenus / p.sur) * 100 : 0}>
                    <Ic n={icone} />
                  </Anneau>
                  <b>{p ? `${Math.round((p.revenus / p.sur) * 100)} %` : "—"}</b>
                  <span>{nom}</span>
                  <small class="d-doux">{p ? `${fmtInt(p.revenus)} sur ${fmtInt(p.sur)}` : "Trop tôt"}</small>
                </li>
              ))}
            </ul>
          </section>
        </>
      ),
      details: [
        [
          "Groupe par groupe",
          <Tableau
            key="t"
            tetes={["Arrivés", "Membres", "Le lendemain", "Après 7 jours", "Après 30 jours"]}
            lignes={r.arrivees.map((a) => [nomDeLArrivee(a.semaine, r.depuis), a.arrives, partEnMots(a.lendemain), partEnMots(a.septJours), partEnMots(a.trenteJours)])}
          />,
        ],
      ],
    };
  },
  stateres: ({ e, m }) => {
    const gagnes = m?.parJour ?? [];
    const parRarete = (x: Record<Rarete, number> | null | undefined, r: Rarete) => (x ? x[r] : "—");
    const l = (nom: string, p: { total: number | null; trente_jours: number | null } | null | undefined) => [nom, p?.trente_jours ?? "—", p?.total ?? "—"];
    return {
      chiffres: [
        { nom: "Distribués", valeur: e?.distribues.total ?? null, sous: "depuis le début", icone: "pieces" },
        { nom: "En circulation", valeur: e?.circulation ?? null, sous: "en ce moment", icone: "bourse" },
        { nom: "Comptes crédités", valeur: e?.comptes_credites.total ?? null, icone: "carte" },
        { nom: "Gaulois créés", valeur: e?.gaulois.total ?? null, icone: "casque" },
      ],
      courbes: <Melange cle="stateres" noms={gagnes.map((x) => jourCourtEnMots(x.jour))} courbes={[{ nom: "Statères distribués", coul: T.bleu, valeurs: gagnes.map((x) => x.distribues) }]} />,
      deux: e && (
        <>
          {ouVont(e)}
          <section class="d-bloc">
            <h2>Objets sortis des boosters</h2>
            {e.ouvertures.total ? <Parts liste={ORDRE_RARETES.map((r) => ({ nom: nomRarete(r), n: e.ouvertures.total![r], coul: COULEUR_DE_RARETE[r], icone: iconeDeRarete(r) }))} /> : <p>—</p>}
          </section>
        </>
      ),
      ...(e
        ? {
            details: [
              ["Gagnés et dépensés", <Tableau key="d" tetes={["", "Ces 30 jours", "Depuis le début"]} lignes={[l("Distribués", e.distribues), l("Payés en boosters", e.pochettes), l("Payés à la boutique", e.boutique), l("Payés à la forge", e.gravures)]} />],
              [
                "Rareté par rareté",
                <Tableau
                  key="r"
                  tetes={["Rareté", "Boosters, 30 jours", "Boosters, en tout", "Boutique, en tout"]}
                  lignes={ORDRE_RARETES.map((r) => [rarete(r), parRarete(e.ouvertures.trente_jours, r), parRarete(e.ouvertures.total, r), parRarete(e.achats.total, r)])}
                />,
              ],
            ] as const,
          }
        : {}),
    };
  },
  marche: ({ m }) => {
    if (!m) return { chiffres: [] };
    const s = m.periodes.sept_jours;
    const plusHaut = Math.max(160, ...m.prix30.map((p) => p.partMoyenne ?? 0));
    const max = Math.max(1, ...ORDRE_RARETES.flatMap((r) => [m.ouvert.parRarete[r].offres, m.ouvert.parRarete[r].demandes]));
    const compter = (l: readonly ObjetCompte[]) => l.map((o) => [objet(o), o.nombre, o.prix]);
    const p = m.periodes;
    const echange = (nom: string, cle: keyof typeof s) => [nom, p.sept_jours[cle], p.trente_jours[cle], p.total[cle]];
    const delai = [m.delais30.offres !== null && `La moitié des offres vendues trouvent preneur en ${delaiEnMots(m.delais30.offres)}`, m.delais30.demandes !== null && `la moitié des demandes servies en ${delaiEnMots(m.delais30.demandes)}`].filter(Boolean).join(", ");
    return {
      chiffres: [
        { nom: "Ventes, 7 jours", valeur: s.ventes_offres + s.ventes_demandes, sous: "entre membres", icone: "balance" },
        { nom: "Offres en cours", valeur: m.ouvert.offres, icone: "etiquette" },
        { nom: "Demandes en cours", valeur: m.ouvert.demandes, icone: "demande" },
        { nom: "Reventes, 7 jours", valeur: s.reventes, sous: "rendues au jeu", icone: "reprise" },
      ],
      courbes: (
        <Melange
          cle="marche"
          noms={m.parJour.map((x) => jourCourtEnMots(x.jour))}
          courbes={[
            { nom: "Ventes", coul: T.bleu, valeurs: m.parJour.map((x) => x.ventes) },
            { nom: "Demandes posées", coul: T.vert, valeurs: m.parJour.map((x) => x.demandes) },
            { nom: "Reventes au jeu", coul: T.violet, valeurs: m.parJour.map((x) => x.reventes) },
          ]}
        />
      ),
      deux: (
        <>
          <section class="d-bloc">
            <h2>Prix payé, face au repère</h2>
            {m.prix30.length === 0 && <p>Pas encore de vente sur 30 jours.</p>}
            <ul class="d-repere">
              {m.prix30.map((x) => (
                <li key={x.rarete} style={{ "--c": COULEUR_DE_RARETE[x.rarete] } as JSX.CSSProperties}>
                  {rarete(x.rarete)}
                  <span class="d-t" {...dit(nomRarete(x.rarete), pl(x.ventes, "vente"))}>
                    <i style={{ width: `${((x.partMoyenne ?? 0) / plusHaut) * 100}%` }} />
                    <s style={{ left: `${(100 / plusHaut) * 100}%` }} />
                  </span>
                  <b>{x.partMoyenne === null ? "—" : `${fmtInt(x.partMoyenne)} %`}</b>
                </li>
              ))}
            </ul>
            {m.prix30.length > 0 && <p class="d-doux d-petit">Le trait blanc : le prix de repère. Sur 30 jours.</p>}
          </section>
          <section class="d-bloc">
            <h2>En vente et demandé</h2>
            <ul class="d-face">
              {ORDRE_RARETES.map((r) => (
                <li key={r}>
                  <b>{fmtInt(m.ouvert.parRarete[r].offres)}</b>
                  <span class="d-g1">
                    <i style={{ width: `${(m.ouvert.parRarete[r].offres / max) * 100}%` }} />
                  </span>
                  <span class="d-mil1">
                    <Ic n={iconeDeRarete(r)} />
                    <span>{nomRarete(r)}</span>
                  </span>
                  <span class="d-g2">
                    <i style={{ width: `${(m.ouvert.parRarete[r].demandes / max) * 100}%` }} />
                  </span>
                  <b>{fmtInt(m.ouvert.parRarete[r].demandes)}</b>
                </li>
              ))}
            </ul>
            <Cles
              liste={[
                ["En vente", T.vert],
                ["Demandé", T.violet],
              ]}
            />
          </section>
        </>
      ),
      details: [
        [
          "Dernières ventes",
          <Tableau key="v" vide="Pas encore de vente." tetes={["Objet", "Quand", "Prix payé", "Prix de repère", "Comment"]} lignes={m.dernieresVentes.map((v) => [objet(v), fmtDateTime(v.le), v.prix, v.prixBoutique ?? "—", v.voie === "offre" ? "Offre achetée" : "Demande servie"])} />,
        ],
        ["Les plus demandés", <Tableau key="d" vide="Pas de demande en cours." tetes={["Objet", "Demandes", "Meilleur prix"]} lignes={compter(m.plusDemandes)} />],
        ["Les plus en vente", <Tableau key="o" vide="Rien en vente." tetes={["Objet", "Offres", "Prix le plus bas"]} lignes={compter(m.plusOfferts)} />],
        [
          "Tous les échanges",
          <>
            <Tableau
              tetes={["", "7 jours", "30 jours", "En tout"]}
              lignes={[
                echange("Offres achetées", "ventes_offres"),
                echange("Demandes servies", "ventes_demandes"),
                echange("Statères passés d'un membre à l'autre", "stateres_echanges"),
                echange("Membres qui ont vendu", "vendeurs"),
                echange("Membres qui ont acheté", "acheteurs"),
                echange("Demandes posées", "demandes_posees"),
                echange("Demandes fermées sans vendeur", "demandes_rendues"),
                echange("Objets revendus au jeu", "reventes"),
                echange("Statères rendus par la revente", "stateres_revendus"),
              ]}
            />
            {delai && <p class="d-doux">{delai}.</p>}
          </>,
        ],
        ["Semaine par semaine", <Tableau key="s" tetes={["Semaine du", "Boosters", "Marché", "Demandes"]} lignes={m.parSemaine.map((x) => [jourCourtEnMots(x.debut.slice(0, 10)), x.pochettes, x.ventes, x.demandes])} />],
      ],
    };
  },
};
