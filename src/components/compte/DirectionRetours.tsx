import { useEffect, useRef, useState } from "preact/hooks";
import { call } from "../../lib/compte/api";
import { traitLength } from "../../lib/compte/direction-activite";
import { fmtInt } from "../../lib/format";
import { NOMS_DES_USAGES, estUnLundi, jourCourtEnMots, jourEnMots, jourEtMoisEnMots, lireRetours, nomDeLArrivee, partEnMots, type RetoursDuVillage } from "../../lib/village/retours";
import { Loading, Problem, messageOf } from "./common";
import { Colonnes, Rangs } from "./DirectionActivite";
import { PartieTete } from "./Onglets";
import { Bloc, Defile } from "./village-kit";

/**
 * « Qui revient » : en tête de l'onglet Village de la Direction, les jours où chaque Gaulois ouvre « Mon Gaulois »
 * (`src/lib/village/retours.ts`, `get_village_retours`). Maquette validée par le pilote le 28 novembre 2026 : au dessin des
 * autres blocs de l'onglet (la bande de chiffres, les colonnes de l'activité du site, les tableaux serrés, les listes à
 * trait), sans aucun nom. Lu à part : une panne n'emporte pas le reste de l'onglet, et « Actualiser » le relit.
 */
export default function LesRetours({ lecture }: { lecture: number }) {
  const [data, setData] = useState<RetoursDuVillage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reads = useRef(0);

  const load = async () => {
    const mine = ++reads.current;
    try {
      const next = lireRetours(await call<unknown>("get_village_retours"));
      if (mine !== reads.current) return;
      if (next === null) setError("La réponse du serveur est illisible.");
      else {
        setData(next);
        setError(null);
      }
    } catch (e) {
      if (mine === reads.current) setError(messageOf(e));
    }
  };

  useEffect(() => {
    void load();
  }, [lecture]);

  if (data) return <Retours data={data} />;
  return (
    <section class="grid gap-4" aria-labelledby="village-retours-titre" data-testid="village-retours">
      <PartieTete id="village-retours-titre" title="Qui revient" level={3} />
      <Problem message={error} onRetry={() => void load()} />
      {!error && <Loading />}
    </section>
  );
}

function Chiffre({ label, value, sub, testId }: { label: string; value: number; sub: string; testId: string }) {
  return (
    <div class="dir-village-chiffre" data-testid={testId}>
      <span class="console-libelle font-semibold text-muted">{label}</span>
      <span class="console-valeur dir-village-valeur tnum block font-display font-extrabold">{fmtInt(value)}</span>
      <span class="tnum block text-sm text-muted">{sub}</span>
    </div>
  );
}

export function Retours({ data }: { data: RetoursDuVillage }) {
  const jours = data.jours;
  const aujourdhui = jours.find((j) => j.jour === data.aujourdhui);
  const hier = jours.length >= 2 && jours[jours.length - 1]?.jour === data.aujourdhui ? jours[jours.length - 2] : undefined;
  const enCours = jours.findIndex((j) => j.jour === data.aujourdhui);
  const usages = [...data.usages].sort((a, b) => b.gaulois - a.gaulois);
  const max = Math.max(0, ...usages.map((u) => u.gaulois));

  return (
    <section class="grid gap-4" aria-labelledby="village-retours-titre" data-testid="village-retours">
      <PartieTete id="village-retours-titre" title="Qui revient" level={3}>
        <p>Les jours où chaque Gaulois ouvre Mon Gaulois, notés depuis le {jourEtMoisEnMots(data.depuis)}.</p>
      </PartieTete>

      <div class="dir-village-chiffres">
        <Chiffre label="Aujourd'hui" value={aujourdhui?.venus ?? 0} sub={hier ? `Gaulois venus, hier ${fmtInt(hier.venus)}` : "Gaulois venus"} testId="retours-aujourdhui" />
        <Chiffre label="Ces 7 jours" value={data.septJours} sub={`venus, sur ${fmtInt(data.gaulois)} Gaulois`} testId="retours-semaine" />
        <Chiffre label="Fidèles" value={data.fideles} sub="venus 6 ou 7 jours sur 7" testId="retours-fideles" />
        <Chiffre label="Partis" value={data.partis} sub="pas revenus depuis 7 jours" testId="retours-partis" />
      </div>

      <div class="dir-village-tables" data-retours="">
        <Bloc id="retours-jours" titre="Gaulois venus par jour" niveau={4} testId="retours-jours">
          <Colonnes
            bars={jours.map((j) => ({ key: j.jour, value: j.venus }))}
            slots={14}
            current={enCours >= 0 ? enCours : undefined}
            readout={(i) => {
              const j = jours[i];
              if (!j) return "";
              const mot = j.venus > 1 ? "Gaulois venus" : "Gaulois venu";
              return `${jourEnMots(j.jour)} : ${fmtInt(j.venus)} ${mot}${j.jour === data.aujourdhui ? ", journée en cours" : ""}`;
            }}
            label="Les mêmes chiffres, jour par jour, sont dans le tableau qui suit."
            ticks={new Map(jours.flatMap((j, i) => (estUnLundi(j.jour) ? [[i, jourCourtEnMots(j.jour)] as const] : [])))}
            testId="retours-lu"
          />
          <details class="fold dir-activite-repli" data-testid="retours-jour-par-jour">
            <summary class="text-sm font-semibold">Jour par jour</summary>
            <table class="data-table tnum w-full text-sm">
              <thead>
                <tr>
                  <th scope="col">Jour</th>
                  <th scope="col">Gaulois venus</th>
                </tr>
              </thead>
              <tbody>
                {[...jours].reverse().map((j) => (
                  <tr key={j.jour}>
                    <th scope="row">{j.jour === data.aujourdhui ? `${jourEnMots(j.jour)}, journée en cours` : jourEnMots(j.jour)}</th>
                    <td>{fmtInt(j.venus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Bloc>

        <Bloc id="retours-usages" titre="Ce qu'ils ont fait ces 7 jours" niveau={4} testId="retours-usages">
          <Rangs
            numbered={false}
            rows={usages.map((u) => ({
              label: NOMS_DES_USAGES[u.partie] ?? u.partie,
              value: u.gaulois,
              detail: `${fmtInt(u.gaulois)} sur ${fmtInt(data.septJours)}`,
              length: traitLength(u.gaulois, max),
            }))}
          />
        </Bloc>

        {/* Le tableau des arrivées en dernier : sur toute la largeur dès 48 rem (03-direction.css, « Qui revient »). */}
        <Bloc id="retours-arrivees" titre="Ils reviennent" niveau={4} testId="retours-arrivees">
          <Defile label="Ils reviennent">
            <thead>
              <tr>
                <th scope="col">Arrivés</th>
                <th scope="col" class="dir-village-nombre">
                  Gaulois
                </th>
                <th scope="col" class="dir-village-nombre">
                  Le lendemain
                </th>
                <th scope="col" class="dir-village-nombre">
                  7 jours après
                </th>
                <th scope="col" class="dir-village-nombre">
                  30 jours après
                </th>
              </tr>
            </thead>
            <tbody>
              {data.arrivees.map((a) => (
                <tr key={a.semaine}>
                  <th scope="row">{nomDeLArrivee(a.semaine, data.depuis)}</th>
                  <td class="dir-village-nombre">{fmtInt(a.arrives)}</td>
                  {[a.lendemain, a.septJours, a.trenteJours].map((p, i) => (
                    <td key={i} class="dir-village-nombre">
                      {typeof p === "object" ? partEnMots(p) : <span class="text-muted">{partEnMots(p)}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Defile>
        </Bloc>
      </div>

      <details class="fold">
        <summary class="font-semibold">Comment lire ces chiffres</summary>
        <div class="grid gap-3 pb-1 text-muted">
          <p>
            Un Gaulois est venu un jour s'il a ouvert Mon Gaulois ce jour-là, à l'heure de Paris : le serveur le note une fois par jour, depuis le {jourEtMoisEnMots(data.depuis)}. Avant, rien n'était noté.
          </p>
          <p>
            Arrivés : la semaine où le Gaulois a été créé. Le lendemain : venu le jour d'après, compté une fois ce jour fini. 7 jours après : venu au moins une fois 7 jours ou plus après sa création ; de même pour 30 jours. « 6 sur 8 » : 6 revenus parmi les 8 dont le jour est déjà passé. Trop tôt : ce jour n'est encore passé pour aucun. Pas noté : le jeu ne notait pas encore les visites.
          </p>
          <p>
            Arrivés avant le {jourEtMoisEnMots(data.depuis)} : seules leurs visites depuis ce jour sont lues. Un Gaulois revenu chaque jour avant, puis plus jamais, compte comme pas revenu.
          </p>
          <p>Fidèles : venus au moins 6 des 7 derniers jours. Partis : créés il y a 7 jours ou plus, et pas venus ces 7 jours.</p>
          <p>
            Ce qu'ils ont fait : parmi les Gaulois venus ces 7 jours, combien ont fait chaque chose au moins une fois. Un même Gaulois compte dans plusieurs lignes. Un booster offert (départ, palier, lot de la loterie) s'ouvre sans trace datée : seuls les boosters payés comptent. Le casino en mode GOD ne compte pas.
          </p>
          <p>
            Habillé son Gaulois : sa tenue enregistrée ces 7 jours ; un Gaulois créé dans la semaine y compte. Joué un duel : Coup pour coup ou la main de Gaulois, contre la machine, le boss du jour ou un membre ; une partie de la main qui ne compte pas, en essai du mode GOD, n'y est pas.
          </p>
          <p>Seuls comptent les comptes validés qui ont créé leur Gaulois. Un compte supprimé sort des totaux.</p>
        </div>
      </details>
    </section>
  );
}
