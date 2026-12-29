import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { allHours, lastDays, namedPages, SOURCE_LABELS, type SiteActivity } from "../../lib/activite-site";
import { call } from "../../lib/compte/api";
import { busiestHour, trendText, visitShares, weekTrend } from "../../lib/compte/direction-activite";
import { siteHealth } from "../../lib/etat-site";
import { fmtDay, fmtInt } from "../../lib/format";
import { useNow } from "../compte/common";
import { useCadre } from "./cadre";
import { useLu } from "./donnees";
import { Melange, Portes } from "./Graphique";
import { Anneau, B, Barres, Chiffres, Cles, Colonnes, Eti, Ic, Parts, Pli, SUITE, T, Tableau, type Icone, type Ton } from "./kit";
import { useDemandes, useVivant } from "./lectures";
import Page, { Lue } from "./Page";
import type { Sante } from "./Direction";

type Partie = "ensemble" | "visiteurs" | "etat";
const PARTIES: readonly (readonly [Partie, string, Icone])[] = [
  ["ensemble", "Tout", "ecran"],
  ["visiteurs", "Quand et qui", "sablier"],
  ["etat", "L'état du site", "sante"],
];
const MOMENTS: readonly (readonly [string, string])[] = [
  ["La nuit", T.violet],
  ["Le matin", T.vert],
  ["L'après-midi", T.orange],
  ["Le soir", T.bleu],
];
const ICONES_DES_SOURCES: Readonly<Record<string, Icone>> = { direct: "porte", discord: "bulle", google: "loupe", moteur: "loupe", openfront: "blason", reseaux: "image", autre: "ecran" };
const TONS: Readonly<Record<string, Ton>> = { ok: "ok", warn: "warn", info: "info" };
const MOTS: Readonly<Record<string, string>> = { ok: "À jour", warn: "À voir", info: "Noté" };

export default function LeSite({ sante }: { sante: Sante }) {
  const { prendre, mess } = useCadre();
  const [partie, setPartie] = useState<Partie>(() => {
    const o = prendre();
    return PARTIES.find(([p]) => p === o)?.[0] ?? "ensemble";
  });
  const visites = useLu("visites", () => call<SiteActivity>("get_site_activity"));
  const demandes = useDemandes();
  useVivant(visites.relire);
  const now = useNow(60_000);
  const roster = demandes.d?.roster ?? null;
  const etat = siteHealth({ ...sante, roster }, now);
  // Tant que la liste n'est pas lue, elle n'est ni à jour ni en retard : sa ligne attend.
  const lignes = demandes.d ? etat.lines : etat.lines.filter((l) => l.label !== "Liste officielle");
  const bien = lignes.every((l) => l.level !== "warn");
  return (
    <Page
      id="visites"
      outils={
        <B
          onClick={async () => {
            await Promise.all([visites.relire(), demandes.relire()]);
            mess("La page est relue.");
          }}
        >
          Actualiser
        </B>
      }
      aide={
        partie === "etat"
          ? ["Le site relève les chiffres d'OpenFront toutes les heures. Si une source ne répond pas, il garde les derniers chiffres et le signale ici.", "Vous n'avez rien à faire : une source en panne est relue toute seule au passage suivant."]
          : ["Le compte se fait sans cookie et sans adresse IP. Un même navigateur compte une fois par jour.", "Un visiteur qui vient du téléphone puis de l'ordinateur compte deux fois.", "Les heures sont celles de Paris, sur 7 jours."]
      }
    >
      <Portes nom="Quelle partie" liste={PARTIES} actif={partie} onChoix={setPartie} />
      {partie === "etat" ? (
        <>
          <section class="d-bloc">
            <h2 class={bien ? "d-ok" : "d-warn"}>{bien ? "Tout fonctionne" : "Quelque chose attend"}</h2>
            <ul class="d-etats">
              {lignes.map((l, i) => (
                <li key={l.label}>
                  <Ic n={(["sablier", "ecran", "liste", "enveloppe"] as const)[i % 4]!} />
                  <b>{l.label}</b>
                  <span class="d-doux">{l.text}</span>
                  <Eti ton={TONS[l.level]!}>{MOTS[l.level]}</Eti>
                </li>
              ))}
            </ul>
          </section>
          <section class="d-bloc">
            <h2>Ce que le site relève chez OpenFront</h2>
            <ul class="d-sources">
              {etat.sources.map((s) => (
                <li key={s.key}>
                  <Eti ton={TONS[s.level]!}>{MOTS[s.level]}</Eti>
                  <b>{s.label}</b>
                  <span class="d-doux">{s.text.replace(/^à jour, /, "")}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <Lue lu={visites}>{(v) => (v.since === null ? <p class="d-bloc">Le compteur n'a encore rien noté.</p> : partie === "ensemble" ? <Tout v={v} bien={bien} /> : <Quand v={v} />)}</Lue>
      )}
    </Page>
  );
}

function Tout({ v, bien }: { v: SiteActivity; bien: boolean }) {
  // Les jours d'avant le compteur n'entrent pas : ils n'ont pas de données, ce ne sont pas des zéros.
  const jours = lastDays(v).filter((d) => d.visitors !== null);
  const pages = namedPages(v.pages);
  const semaine = weekTrend(v);
  const pire = (a: number, z?: number) => <Barres teinte={T.vert} liste={pages.slice(a, z).map((p) => ({ nom: p.label, n: p.value }))} />;
  return (
    <>
      <section class="d-bloc">
        <Chiffres
          liste={[
            { nom: "Aujourd'hui", valeur: jours.at(-1)?.visitors ?? null, sous: jours.length > 1 ? `hier : ${fmtInt(jours.at(-2)!.visitors)}` : "visiteurs", icone: "oeil" },
            { nom: "Cette semaine", valeur: v.week.visitors, sous: "visiteurs depuis lundi", icone: "ensemble" },
            { nom: "Ce mois-ci", valeur: v.month.visitors, sous: "visiteurs", icone: "soiree" },
            { nom: "Le site", valeur: bien ? "Va bien" : "À voir", sous: bien ? "tout est à jour" : "voir « L'état du site »", icone: "sante", ton: bien ? "ok" : "warn" },
          ]}
        />
        {semaine?.ready && semaine.percent !== null && <p class="d-doux d-petit">Sur 7 jours : {fmtInt(semaine.current)} {trendText(semaine)}.</p>}
      </section>
      <Melange
        cle="site"
        noms={jours.map((d) => fmtDay(d.day))}
        courbes={[
          { nom: "Visiteurs", coul: T.bleu, valeurs: jours.map((d) => d.visitors ?? 0) },
          { nom: "Pages vues", coul: T.orange, valeurs: jours.map((d) => d.views ?? 0) },
        ]}
      />
      <div class="d-deux">
        <section class="d-bloc">
          <h2>Pages les plus vues</h2>
          {pire(0, 6)}
          {pages.length > 6 && <Pli titre="Les autres pages">{pire(6)}</Pli>}
        </section>
        <section class="d-bloc">
          <h2>D'où ils arrivent</h2>
          <Parts liste={v.sources.map((s, i) => ({ nom: SOURCE_LABELS[s.source as keyof typeof SOURCE_LABELS] ?? "Autres sites", n: s.visitors, coul: SUITE[i] ?? T.gris, icone: ICONES_DES_SOURCES[s.source] ?? "ecran" }))} />
        </section>
      </div>
    </>
  );
}

function Quand({ v }: { v: SiteActivity }) {
  const h = allHours(v.hours);
  const noms = h.map((x) => `${x.hour} h`);
  const { visits, shares } = visitShares(v.days);
  return (
    <>
      <section class="d-bloc">
        <div class="d-entete">
          <h2>À quelle heure ils viennent</h2>
          {h.some((x) => x.views > 0) && <span class="d-doux">Le plus de monde à {busiestHour(v.hours)} h</span>}
        </div>
        <Colonnes valeurs={h.map((x) => x.views)} noms={noms} titre="Pages vues par heure" teinte={(i) => MOMENTS[Math.floor(i / 6)]![1]} un="page vue" des="pages vues" />
        <Cles liste={MOMENTS} />
        <Pli titre="Le détail en tableau">
          <Tableau tetes={["Heure", "Pages vues"]} lignes={h.map((x, i) => [noms[i], x.views])} />
        </Pli>
      </section>
      <div class="d-deux">
        <section class="d-bloc">
          <h2>Quel moment</h2>
          <Parts liste={MOMENTS.map(([nom, coul], i) => ({ nom, coul, n: h.slice(i * 6, i * 6 + 6).reduce((a, x) => a + x.views, 0) }))} />
        </section>
        <section class="d-bloc">
          <h2>Qui vient</h2>
          <ul class="d-anneaux">
            {shares.map((s, i) => (
              <li key={s.key} style={{ "--c": SUITE[i] } as JSX.CSSProperties}>
                <Anneau part={s.percent ?? 0}>
                  <Ic n={(["ecran", "carte", "porte"] as const)[i]!} />
                </Anneau>
                <b>{s.percent === null ? "—" : `${s.percent} %`}</b>
                <span>{s.label}</span>
                <small class="d-doux">
                  {fmtInt(s.count)} sur {fmtInt(visits)}
                </small>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
