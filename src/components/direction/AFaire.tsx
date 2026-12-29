import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { needsCheck, inFilter } from "../../lib/compte/admin-members";
import { call } from "../../lib/compte/api";
import { proximite, jourEtHeure, viennentLabel } from "../../lib/compte/direction-evenements";
import { salonsEnPanne, TEXTES_DES_SALONS } from "../../lib/compte/direction-salons";
import { currentPickWeek, fetchLiveNews } from "../../lib/compte/news";
import { requestWait } from "../../lib/compte/requests";
import { ROLE_LABELS } from "../../lib/compte/types";
import { lireRetours } from "../../lib/village/retours";
import type { SiteActivity } from "../../lib/activite-site";
import { lastDays } from "../../lib/activite-site";
import { fmtInt } from "../../lib/format";
import { useNow } from "../compte/common";
import { useCadre } from "./cadre";
import { useLu } from "./donnees";
import { B, c, Chiffres, contient, Gau, Ic, pl, simple, type Chiffre, type Icone } from "./kit";
import { ouvertes, useDemandes, useMembres, useSalons, useVenues, useVivant, useVue } from "./lectures";
import Page, { Lue, Panne } from "./Page";
import { FAMILLES, PAGES, permise, type PageId } from "./pages";

const GESTES: readonly { icone: Icone; nom: string; page: PageId; ouvrir?: string; min?: number }[] = [
  { icone: "plume", nom: "Écrire un message", page: "message" },
  { icone: "soiree", nom: "Annoncer une soirée", page: "evenements", ouvrir: "nouveau" },
  { icone: "urne", nom: "Poser une question au clan", page: "sondages", ouvrir: "nouveau" },
  { icone: "laurier", nom: "Choisir le Gaulois de la semaine", page: "semaine", ouvrir: "nouveau" },
  { icone: "bouclier", nom: "Changer le rôle d'un membre", page: "comptes", min: 3 },
  { icone: "parchemin", nom: "Voir qui a fait quoi", page: "journal", min: 3 },
  { icone: "bottes", nom: "Voir qui revient jouer", page: "village", ouvrir: "membres" },
];

export const useGauloisDeLaSemaine = () => useLu("semaine", async () => {
  const n = await fetchLiveNews();
  return n && { choix: n.weeklyPick };
});
export const useVisites = () => useLu("visites", () => call<SiteActivity>("get_site_activity"));
export const useRetours = () => useLu("retours", async () => lireRetours(await call<unknown>("get_village_retours")));

/** Aujourd'hui, et hier en dessous. Rien n'est écrit tant que rien n'est lu. */
const jourEtVeille = (l: readonly (number | null)[] | undefined): Pick<Chiffre, "valeur" | "sous"> => {
  const hier = l?.at(-2);
  return { valeur: l?.at(-1) ?? null, ...(hier === undefined || hier === null ? {} : { sous: `hier : ${fmtInt(hier)}` }) };
};

const Geste = ({ icone, nom, plus, onClick }: { icone: ComponentChildren; nom: string; plus?: string; onClick: () => void }) => (
  <button type="button" onClick={onClick}>
    {icone}
    <span>
      {nom}
      {plus && <small>{plus}</small>}
    </span>
  </button>
);

export default function AFaire({ onVisite }: { onVisite: () => void }) {
  const cadre = useCadre();
  const { rang, aller, tenue } = cadre;
  const now = useNow();
  const vue = useVue();
  const demandes = useDemandes();
  const membres = useMembres();
  const venues = useVenues();
  const salons = useSalons(rang >= 3);
  const semaine = useGauloisDeLaSemaine();
  const visites = useVisites();
  const retours = useRetours();
  const [q, setQ] = useState("");
  useVivant(() => Promise.all([vue.relire(), demandes.relire(), membres.relire()]));

  const attente = demandes.d?.rows ?? [];
  const ouv = ouvertes(demandes.d);
  const verifier = (membres.d ?? []).filter((m) => m.status !== "pending" && needsCheck(m, ouv, undefined));
  const casse = rang >= 3 && salons.d ? salonsEnPanne(salons.d) : [];
  const soir = vue.d?.events.find((e) => proximite(e.starts_at, now)?.mot === "Aujourd'hui");
  const viennent = soir && venues.d ? (venues.d.get(soir.id)?.length ?? 0) : null;
  const taches: { cle: string; rond: ComponentChildren; titre: string; texte: string; bouton: string; page: PageId; ouvrir?: string; rouge?: boolean }[] = [];
  const rond = (n: Icone, ton = "") => (
    <span class={c("rond", ton)}>
      <Ic n={n} />
    </span>
  );
  if (attente.length > 0) taches.push({ cle: "demandes", rond: rond("roles"), titre: `${pl(attente.length, "joueur demande", "joueurs demandent")} à entrer`, texte: `Le premier attend depuis ${requestWait(attente[0]!.created_at, now).short}.`, bouton: "Répondre", page: "demandes", rouge: true });
  if (casse.length > 0) {
    const s = TEXTES_DES_SALONS.find((t) => t.id === casse[0])!;
    taches.push({ cle: "salons", rond: rond(s.icone, "bad"), titre: casse.length > 1 ? `${casse.length} messages du robot n'ont plus de salon` : `« ${s.nom} » n'a plus de salon`, texte: "Choisissez-en un autre.", bouton: "Réparer", page: "salons", ouvrir: s.id });
  }
  if (verifier.length > 0) taches.push({ cle: "verifier", rond: rond("loupe"), titre: verifier.length > 1 ? `${fmtInt(verifier.length)} membres ne sont pas dans la liste officielle` : `${verifier[0]!.name} n'est pas dans la liste officielle`, texte: verifier.length > 1 ? "Partis, ou pseudos changés ?" : "Parti, ou pseudo changé ?", bouton: "Vérifier", page: "comptes", ouvrir: "filtre:check" });
  if (soir) taches.push({ cle: "soir", rond: rond("soiree", "info"), titre: `Aujourd'hui, ${jourEtHeure(soir.starts_at, now).heure} : ${soir.title}`, texte: viennent === null ? "À venir." : viennent > 0 ? viennentLabel(viennent) : "Personne n'a encore répondu.", bouton: "Voir", page: "evenements" });
  if (semaine.d && (!semaine.d.choix || semaine.d.choix.week < currentPickWeek(now))) taches.push({ cle: "semaine", rond: rond("laurier", "info"), titre: "Le Gaulois de la semaine reste à choisir", texte: "Un membre et un mot de l'équipe gauloise.", bouton: "Choisir", page: "semaine", ouvrir: "nouveau" });

  const compter = (f: "validated" | "staff" | "suspended") => (membres.d ? membres.d.filter((m) => inFilter(m, f, ouv, undefined)).length : null);
  return (
    <Page
      id="afaire"
      aide={["Ce qui attend une réponse paraît en haut, le plus pressé d'abord.", "La recherche trouve une action, une page ou un membre."]}
      piedDAide={(fermer) => (
        <B
          sorte="r"
          onClick={() => {
            fermer();
            onVisite();
          }}
        >
          Faire la visite
        </B>
      )}
    >
      <Panne e={demandes.e ?? membres.e} relire={() => Promise.all([demandes.relire(), membres.relire()])} garde={demandes.d !== undefined && membres.d !== undefined} />
      <Lue lu={vue}>
        {() => (
          <section class="d-bloc" data-testid="direction-taches">
            {taches.length > 0 ? (
              <ul class="d-taches d-gestuel">
                {taches.map((t) => (
                  <li key={t.cle}>
                    <span>{t.rond}</span>
                    <div id={`d-t-${t.cle}`}>
                      <h2>{t.titre}</h2>
                      <p class="d-doux">{t.texte}</p>
                    </div>
                    <B sorte={t.rouge ? "r" : ""} id={`d-b-${t.cle}`} aria-labelledby={`d-b-${t.cle} d-t-${t.cle}`} onClick={() => aller(t.page, t.ouvrir)}>
                      {t.bouton}
                    </B>
                  </li>
                ))}
              </ul>
            ) : !demandes.d || !membres.d ? (
              // « Tout est fait » ne se dit qu'après avoir lu les demandes et les membres.
              <p class="d-doux" role="status">
                {(demandes.e ?? membres.e) ? "Les demandes n'ont pas pu être lues." : "Un instant…"}
              </p>
            ) : (
              <>
                <h2>Tout est fait</h2>
                <p class="d-doux">Une nouvelle demande s'affichera ici.</p>
              </>
            )}
          </section>
        )}
      </Lue>
      <section class="d-bloc">
        <h2>Que voulez-vous faire ?</h2>
        <input type="search" class="d-commande" aria-label="Chercher une action, une page ou un membre" placeholder="Suspendre, prix, un pseudo" autoComplete="off" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <div class="d-gestes">
          {reponses(q)}
        </div>
      </section>
      <section class="d-bloc">
        <h2>Le clan aujourd'hui</h2>
        <Chiffres
          liste={[
            { nom: "Membres validés", valeur: compter("validated"), icone: "ensemble", page: "comptes", onClick: () => aller("comptes", "filtre:validated") },
            { nom: "Équipe gauloise", valeur: compter("staff"), icone: "bouclier", page: "comptes", onClick: () => aller("comptes", "filtre:staff") },
            { nom: "Suspendus", valeur: compter("suspended"), icone: "porte", page: "comptes", onClick: () => aller("comptes", "filtre:suspended") },
            { nom: "Venus sur le site", ...jourEtVeille(visites.d && lastDays(visites.d, 2).map((j) => j.visitors)), icone: "ecran", page: "visites" },
            { nom: "Venus dans le jeu", ...jourEtVeille(retours.d?.jours.slice(-2).map((j) => j.venus)), icone: "tunique", page: "village", onClick: () => aller("village", "membres") },
          ]}
        />
      </section>
    </Page>
  );

  /** Les gestes courants, ou ce que la recherche trouve : une action, une page, un membre. */
  function reponses(tape: string): ComponentChildren {
    const gestes = GESTES.filter((g) => rang >= (g.min ?? 2));
    const s = simple(tape);
    const va = (t: string) => simple(t).split(/[ '’]/).some((m) => m.startsWith(s)) || (s.length > 3 && contient(t, s));
    const montres = s ? gestes.filter((g) => va(g.nom)) : gestes;
    const pages = s ? FAMILLES.flatMap((f) => f.pages.filter((p) => permise(p, rang) && va(`${PAGES[p].nom} ${PAGES[p].mots}`)).map((p) => ({ p, famille: f.nom }))) : [];
    const gens = s ? (membres.d ?? []).filter((m) => va(`${m.name} ${m.discord_name ?? ""}`)) : [];
    if (s && montres.length + pages.length + gens.length === 0) return <p role="status">Rien à ce nom. Essayez un autre mot.</p>;
    return (
      <>
        {montres.map((g) => (
          <Geste key={g.nom} icone={<Ic n={g.icone} />} nom={g.nom} onClick={() => aller(g.page, g.ouvrir)} />
        ))}
        {pages.map(({ p, famille }) => (
          <Geste key={p} icone={<Ic n={PAGES[p].icone} />} nom={PAGES[p].nom} plus={famille === PAGES[p].nom ? "" : famille} onClick={() => aller(p)} />
        ))}
        {gens.slice(0, 6).map((m) => (
          <Geste key={m.user_id} icone={<Gau tenue={tenue(m.name)} k={1} buste gris={m.status !== "validated"} />} nom={m.name} plus={ROLE_LABELS[m.role]} onClick={() => aller("comptes", `compte:${m.user_id}`)} />
        ))}
        {gens.length > 6 && <p class="d-doux">Et {pl(gens.length - 6, "autre membre", "autres membres")} : précisez le pseudo.</p>}
      </>
    );
  }
}
