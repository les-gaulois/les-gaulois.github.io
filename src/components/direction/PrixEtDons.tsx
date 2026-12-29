import { useEffect, useRef, useState } from "preact/hooks";
import type { JSX } from "preact";
import { call } from "../../lib/compte/api";
import { fmtDateTime, fmtInt } from "../../lib/format";
import { ORDRE_RARETES, type Rarete } from "../../lib/gaulois";
import { changements, controlerSaisie, lireEconomie, lireReglage, nomRarete, PRIX_MAX, REGLAGES_DU_PILOTE, reglagesDe, saisieDe, stateres, type Reglages } from "../../lib/village/direction";
import { lireMontantDuDon, lirePanneauDuDon, MOTIF_MAX, nomDuMembre, type PanneauDuDon } from "../../lib/village/don";
import { valeurMoyennePochette } from "../../lib/village/economie";
import { lireModeGod, type ModeGod } from "../../lib/village/god";
import { useCadre } from "./cadre";
import { ILLISIBLE, useLu } from "./donnees";
import { Portes } from "./Graphique";
import { B, c, Champ, contient, dit, Eti, Gau, Ic, Lot, Pas, pl, useMorceau, type Icone } from "./kit";
import Page, { Lue } from "./Page";
import { COULEUR_DE_RARETE, iconeDeRarete } from "./TableauDeBord";

export default function PrixEtDons() {
  const { prendre } = useCadre();
  // Le serveur dit seul qui peut donner, et qui a le mode GOD : pour les autres, rien de plus ne paraît.
  const don = useLu("don", async () => lirePanneauDuDon(await call<unknown>("get_stateres_don")));
  const god = useLu("god", async () => lireModeGod(await call<unknown>("get_village_god")));
  const deux = don.d?.permis === true || god.d?.permis === true;
  const [voulu, setVoulu] = useState(prendre);
  const partie = voulu === "dons" && deux ? "dons" : "prix";
  return (
    <Page
      id="reglages"
      aide={
        partie === "dons"
          ? ["Cette partie n'est visible que de vous.", "Chaque don s'écrit au journal de l'équipe gauloise. Aucun solde ne s'affiche.", "Le mode GOD vous prête de quoi tout essayer, sans statère gagné ni dépensé et sans rien annoncer sur Discord."]
          : [
              "Le prix de chaque rareté sert de repère au marché, à la revente et à la forge.",
              "La chance d'une rareté dit combien de boosters surprise sur 100 la donnent. Le total doit faire 100.",
              "« Essayer » ouvre dix boosters pour de faux, avec les chances affichées. Rien n'est dépensé.",
              "Rien ne change avant votre confirmation. Les objets déjà possédés ne bougent pas.",
            ]
      }
    >
      {deux && (
        <Portes
          nom="Quelle partie"
          liste={[
            ["prix", "Prix et chances", "etiquette"],
            ["dons", "Donner des statères", "cadeau"],
          ]}
          actif={partie}
          onChoix={setVoulu}
        />
      )}
      {partie === "dons" ? (
        <>
          {don.d?.permis && <Donner panneau={don.d} relire={don.relire} />}
          {god.d?.permis && <God etat={god.d} relire={god.relire} />}
        </>
      ) : (
        <Prix />
      )}
    </Page>
  );
}

/* ---------- Les prix et les chances ---------- */

function Prix() {
  const { rang, demander, mess, dire } = useCadre();
  const lu = useLu("economie", async () => lireEconomie(await call<unknown>("get_village_economie")));
  const [saisi, setSaisi] = useState<Reglages | null>(null);
  const [tirage, setTirage] = useState<Rarete[] | null>(null);
  return (
    <Lue lu={lu}>
      {(eco) => {
        const avant = reglagesDe(eco.reglages);
        const r = saisi ?? avant;
        const admin = rang > 2;
        const poser = (x: Reglages) => setSaisi(x);
        const { chances, prix } = r.pochette;
        const total = ORDRE_RARETES.reduce((s, x) => s + chances[x], 0);
        const moyenne = valeurMoyennePochette(chances, r.prix);
        const part = prix / (moyenne || 1);
        const { problemes, reglages } = controlerSaisie(saisieDe(r));
        const ch = changements(avant, r);
        const essayer = () => {
          const l = Array.from({ length: 10 }, () => {
            let x = Math.random() * 100;
            return ORDRE_RARETES.find((k) => (x -= chances[k]) < 0) ?? "commun";
          });
          setTirage(l);
          dire(phraseDuTirage(l));
        };
        const enregistrer = () =>
          demander({
            titre: "Appliquer ces réglages ?",
            texte: (
              <ul>
                {ch.lignes.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ),
            oui: "Appliquer",
            faire: async () => {
              if (!reglages) return;
              try {
                if (ch.prix && !lireReglage(await call<unknown>("regler_village_prix", { p_prix: ch.prix }))) throw new Error(ILLISIBLE);
                if (ch.pochette && !lireReglage(await call<unknown>("regler_village_pochette", ch.pochette))) throw new Error(ILLISIBLE);
              } finally {
                // Deux envois : si le second échoue, la page montre ce qui a vraiment changé.
                await lu.relire();
              }
              setSaisi(null);
              mess("Les réglages sont en place.");
            },
          });
        const pas = (n: number) => (n >= 1000 ? 50 : 10);
        return (
          <>
            {!admin && <p class="d-bloc">Seul un admin peut changer ces réglages.</p>}
            <div class="d-labo">
              <section class="d-bloc d-paquet">
                <div class="d-grandb">
                  <Ic n="booster" />
                </div>
                <h2>Booster surprise</h2>
                {admin ? <Pas tape nom="Prix du booster surprise" value={prix} pas={10} min={1} max={PRIX_MAX} onValeur={(n) => poser({ ...r, pochette: { ...r.pochette, prix: n } })} /> : <b>{fmtInt(prix)}</b>}
                <span class="d-doux">statères</span>
                <div class="d-juste" aria-hidden="true">
                  <i style={{ left: `${Math.min(100, Math.max(0, (part / 2) * 100))}%` }} />
                </div>
                <p>
                  Il donne en moyenne <b>{fmtInt(Math.round(moyenne))}</b> statères d'objet.
                </p>
                <p class={part > 1.25 || part < 0.8 ? "d-warn" : "d-ok"}>{part > 1.25 ? "Il coûte bien plus que ce qu'il donne." : part < 0.8 ? "Il coûte moins que ce qu'il donne." : "Son prix est proche de ce qu'il donne."}</p>
              </section>
              <section class="d-bloc d-pile">
                <div class="d-entete">
                  <h2>Sur 100 boosters</h2>
                  <Eti ton={total === 100 ? "ok" : "bad"}>{total === 100 ? "Le compte est bon" : total < 100 ? `Il en manque ${100 - total}` : `${total - 100} de trop`}</Eti>
                </div>
                <div class="d-parts" aria-hidden="true">
                  {ORDRE_RARETES.filter((x) => chances[x] > 0).map((x) => (
                    <i key={x} style={{ flex: chances[x], "--c": COULEUR_DE_RARETE[x] } as JSX.CSSProperties} {...dit(nomRarete(x), `${chances[x]} sur 100`)}>
                      {chances[x] > 8 && <b>{chances[x]}</b>}
                    </i>
                  ))}
                  {total < 100 && <i style={{ flex: 100 - total, "--c": "#24346b" } as JSX.CSSProperties} />}
                </div>
                <div class="d-dix">
                  <div class="d-gemmes" role="img" aria-label={tirage ? phraseDuTirage(tirage) : "Pas encore d'essai"}>
                    {Array.from({ length: 10 }, (_, i) => (
                      <span key={i} class={tirage ? undefined : "d-clos"}>
                        <Ic n={tirage ? iconeDeRarete(tirage[i]!) : "booster"} />
                      </span>
                    ))}
                  </div>
                  <B disabled={total !== 100} aria-describedby={total !== 100 ? "pr-pourquoi" : undefined} onClick={essayer}>
                    {tirage ? "Essayer encore" : "Essayer dix boosters"}
                  </B>
                </div>
              </section>
            </div>
            <div class="d-rares">
              {ORDRE_RARETES.map((x) => (
                <section key={x} class="d-bloc d-rare" style={{ "--c": COULEUR_DE_RARETE[x] } as JSX.CSSProperties}>
                  <Ic n={iconeDeRarete(x)} />
                  <h2>{nomRarete(x)}</h2>
                  <div class="d-regle">
                    <span class="d-doux">Chances sur 100</span>
                    {admin ? (
                      <Pas
                        nom={`Chances, ${nomRarete(x, false)}`}
                        value={chances[x]}
                        max={100}
                        onValeur={(n) => {
                          setTirage(null);
                          poser({ ...r, pochette: { ...r.pochette, chances: { ...chances, [x]: n } } });
                        }}
                      />
                    ) : (
                      <b>{fmtInt(chances[x])}</b>
                    )}
                    <small class="d-doux">{chances[x] ? `${100 % chances[x] ? "environ " : ""}une fois sur ${Math.round(100 / chances[x])}` : "jamais"}</small>
                  </div>
                  <div class="d-regle">
                    <span class="d-doux">Prix en statères</span>
                    {admin ? <Pas tape nom={`Prix, ${nomRarete(x, false)}`} value={r.prix[x]} pas={pas(r.prix[x])} min={1} max={PRIX_MAX} onValeur={(n) => poser({ ...r, prix: { ...r.prix, [x]: n } })} /> : <b>{fmtInt(r.prix[x])}</b>}
                  </div>
                </section>
              ))}
            </div>
            {admin && (
              <section class={c("bloc pile", ch.lignes.length > 0 && "aenreg")}>
                <h2>Ce qui changera</h2>
                {ch.lignes.length > 0 ? (
                  <ul class="d-change1">
                    {ch.lignes.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p class="d-doux">Rien pour l'instant.</p>
                )}
                <div id="pr-pourquoi">
                  {problemes.map((p) => (
                    <p key={p.texte} class="d-warn">
                      {p.texte}
                    </p>
                  ))}
                </div>
                <div class="d-rang">
                  <B sorte="r" disabled={ch.lignes.length === 0 || problemes.length > 0} aria-describedby="pr-pourquoi" onClick={enregistrer}>
                    Enregistrer
                  </B>
                  {ch.lignes.length > 0 && (
                    <B
                      onClick={() => {
                        setSaisi(null);
                        setTirage(null);
                      }}
                    >
                      Annuler mes changements
                    </B>
                  )}
                  <B
                    onClick={() => {
                      const depart = { prix: { ...REGLAGES_DU_PILOTE.prix }, pochette: { prix: REGLAGES_DU_PILOTE.pochette.prix, chances: { ...REGLAGES_DU_PILOTE.pochette.chances } } };
                      setSaisi(depart);
                      setTirage(null);
                      mess(changements(avant, depart).lignes.length > 0 ? "Valeurs du départ remises. Il reste à enregistrer." : "Ce sont déjà les valeurs du départ.");
                    }}
                  >
                    Remettre les valeurs du départ
                  </B>
                </div>
              </section>
            )}
          </>
        );
      }}
    </Lue>
  );
}
const phraseDuTirage = (l: readonly Rarete[]) =>
  `Essai : ${ORDRE_RARETES.map((r) => [l.filter((x) => x === r).length, nomRarete(r, false)] as const)
    .filter(([n]) => n > 0)
    .map(([n, nom]) => `${n} ${nom}`)
    .join(", ")}`;

/* ---------- Donner des statères ---------- */

const SOMMES: readonly (readonly [number, number])[] = [
  [100, 1],
  [500, 2],
  [1000, 3],
  [3000, 4],
];
const MOTIFS = ["Lot du concours", "Coup de main au clan", "Bravo pour la partie", "Bienvenue"];
const piecesDe = (n: number): Icone[] => (n ? Array.from({ length: Math.min(7, Math.max(1, Math.round(Math.log10(n) * 1.7 - 1.5))) }, () => "pieces" as const) : []);
/** Un don dont la réponse n'est pas arrivée garde sa clé : le même, renvoyé, ne part pas deux fois. */
let enAttente: { signature: string; cle: string } | null = null;

function Donner({ panneau, relire }: { panneau: PanneauDuDon & { permis: true }; relire: () => Promise<unknown> }) {
  const { tenue, demander, mess, dire } = useCadre();
  const [q, setQ] = useState("");
  const [qui, setQui] = useState<string | null>(null);
  const [combien, setCombien] = useState("");
  const [raison, setRaison] = useState("");
  const [faux, setFaux] = useState<"qui" | "combien" | null>(null);
  const tous = panneau.membres.filter((m) => contient(m.nom, q));
  const [l, plus] = useMorceau(tous, 12, q);
  const [dons, plusDeDons] = useMorceau(panneau.dons, 6);
  const membre = panneau.membres.find((m) => m.id === qui);
  const n = lireMontantDuDon(combien, panneau.plafond);
  const entree = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (faux) entree.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [faux]);
  // Deux membres au même nom se reconnaissent à leur numéro de Gaulois.
  const nomDe = (m: { nom: string; id: string; numero: number }) => (panneau.membres.some((x) => x.nom === m.nom && x.id !== m.id) ? nomDuMembre(m) : m.nom);
  const donner = () => {
    if (!membre) return setFaux("qui");
    if (n === null) return setFaux("combien");
    const motif = raison.trim();
    const signature = JSON.stringify([membre.id, n, motif]);
    if (enAttente?.signature !== signature) enAttente = { signature, cle: crypto.randomUUID() };
    const cle = enAttente.cle;
    demander({
      titre: `Donner ${stateres(n)} à ${nomDuMembre(membre)} ?`,
      texte: "Le don est versé aussitôt et ne se reprend pas.",
      oui: "Donner",
      faire: async () => {
        try {
          if (!lirePanneauDuDon(await call<unknown>("donner_stateres", { p_user: membre.id, p_montant: n, p_motif: motif, p_cle: cle }))) throw new Error(ILLISIBLE);
        } finally {
          // La panne a pu suivre le versement : la liste relue le montre.
          await relire();
        }
        enAttente = null;
        setQui(null);
        setCombien("");
        setRaison("");
        setQ("");
        mess(`${stateres(n)} pour ${membre.nom}.`);
      },
    });
  };
  return (
    <>
      <div class="d-atelier d-don">
        <section class="d-bloc d-pile" ref={entree}>
          <Champ
            nom="À qui ?"
            type="search"
            placeholder="Chercher un membre"
            value={q}
            erreur={faux === "qui" ? "Choisissez un membre." : null}
            onValeur={(x) => {
              setQ(x);
              dire(pl(panneau.membres.filter((m) => contient(m.nom, x)).length, "membre"));
            }}
          />
          <div>
            {tous.length > 0 ? (
              <div class="d-visages" role="group" aria-label="Les membres">
                {l.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={m.id === qui}
                    onClick={() => {
                      setQui(m.id);
                      setFaux(null);
                    }}
                  >
                    <Gau tenue={tenue(m.nom)} k={1} buste />
                    <b class="d-coupe">{nomDe(m)}</b>
                  </button>
                ))}
              </div>
            ) : (
              <p>{q ? "Personne à ce nom." : "Il faut d'abord un membre validé."}</p>
            )}
            {plus}
          </div>
          <Lot nom="Combien ?">
          <div class="d-sommes" role="group" aria-label="Sommes toutes prêtes">
            {SOMMES.filter(([s]) => s <= panneau.plafond).map(([s, k]) => (
              <button
                key={s}
                type="button"
                aria-pressed={n === s}
                onClick={() => {
                  setCombien(String(s));
                  setFaux(null);
                }}
              >
                <span>
                  {Array.from({ length: k }, (_, i) => (
                    <Ic key={i} n="pieces" />
                  ))}
                </span>
                <b>{fmtInt(s)}</b>
              </button>
            ))}
          </div>
          </Lot>
          <Champ
            nom="Une autre somme"
            inputMode="numeric"
            autoComplete="off"
            value={combien}
            aide={`De 1 à ${fmtInt(panneau.plafond)}.`}
            erreur={faux === "combien" ? `Entre 1 et ${stateres(panneau.plafond)}.` : null}
            onValeur={(x) => {
              setCombien(x);
              setFaux(null);
            }}
          />
          <Lot nom="Pourquoi, facultatif">
          <div class="d-choix" role="group" aria-label="Raisons toutes prêtes">
            {MOTIFS.map((t) => (
              <button key={t} type="button" aria-pressed={raison === t} onClick={() => setRaison(raison === t ? "" : t)}>
                {t}
              </button>
            ))}
          </div>
          </Lot>
          <Champ nom="Votre raison" maxLength={MOTIF_MAX} value={raison} onValeur={setRaison} />
        </section>
        <section class="d-bloc d-pile d-ap" aria-label="Le don">
          <div class="d-scened">
            <div class="d-decord">
              <div class="d-tresor">
                {piecesDe(n ?? 0).map((x, i) => (
                  <Ic key={i} n={x} />
                ))}
              </div>
              <Gau tenue={membre ? tenue(membre.nom) : null} k={3} gris={!membre} />
            </div>
            <div class="d-pile d-serres">
              <p class="d-somme">
                <b>{fmtInt(n ?? 0)}</b> {(n ?? 0) > 1 ? "statères" : "statère"}
              </p>
              {membre ? (
                <p>
                  pour <b>{nomDe(membre)}</b>
                </p>
              ) : (
                <p class="d-doux">Choisissez un membre.</p>
              )}
              {raison && <p class="d-mot">{raison}</p>}
            </div>
          </div>
          <B sorte="r" onClick={donner}>
            Donner
          </B>
        </section>
      </div>
      <section class="d-bloc">
        <h2>Derniers dons</h2>
        {dons.length > 0 ? (
          <>
            <ul class="d-recus">
              {dons.map((d) => (
                <li key={`${d.le}|${d.nom}`}>
                  <Gau tenue={tenue(d.nom)} k={1} buste />
                  <span>
                    <b>{d.nom}</b>
                    <small>{d.motif ?? "Sans raison"}</small>
                  </span>
                  <span class="d-gain">
                    <Ic n="pieces" />
                    <b>{fmtInt(d.montant)}</b>
                  </span>
                  <time class="d-doux" dateTime={d.le}>
                    {fmtDateTime(d.le)}
                  </time>
                </li>
              ))}
            </ul>
            {plusDeDons}
          </>
        ) : (
          <p>Pas encore de don.</p>
        )}
      </section>
    </>
  );
}

function God({ etat, relire }: { etat: ModeGod & { permis: true }; relire: () => Promise<unknown> }) {
  const { agir, occupe } = useCadre();
  const basculer = () =>
    void agir(async () => {
      if (!lireModeGod(await call<unknown>(etat.actif ? "desactiver_village_god" : "activer_village_god"))) throw new Error(ILLISIBLE);
      await relire();
    }, etat.actif ? "Mode GOD éteint, votre Gaulois est comme avant." : "Mode GOD allumé.");
  return (
    <section class="d-bloc" data-testid="village-god">
      <div class="d-entete d-cotec">
        <div>
          <h2>Mode GOD</h2>
          <p class="d-doux">
            {etat.actif
              ? `Allumé${etat.depuis ? ` le ${fmtDateTime(etat.depuis)}` : ""}. Vos dépenses vous sont rendues ; le marché et les mises attendent. En l'éteignant, tout redevient comme avant l'essai.`
              : `${stateres(etat.somme)} d'essai, pour vous seul. Rien n'est annoncé, et tout redevient comme maintenant en l'éteignant.`}
          </p>
        </div>
        <button type="button" class="d-interr" role="switch" aria-checked={etat.actif} aria-label="Mode GOD" disabled={occupe} onClick={basculer}>
          <i />
        </button>
      </div>
    </section>
  );
}
