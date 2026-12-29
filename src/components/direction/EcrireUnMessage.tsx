import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { call, lireLesVocaux, SUPABASE_URL } from "../../lib/compte/api";
import { usableImages } from "../../lib/compte/discord-images";
import { galleryShown, LIMITS, messageBody, newField, newGalleryItem, nextKey, NO_IMAGE, type EmbedDraft, type ImageSlot, type MessageDraft } from "../../lib/compte/discord-message";
import { ANNONCE_TEXTE_MAX, ANNONCE_TITRE_MAX, annonceDe, COULEURS, empeche, estVide, pageBlanche, prevenir, quiEstPrevenu, uneCarte, type Brouillon, type Prevenir } from "../../lib/compte/direction-messages";
import { salonsFermes } from "../../lib/compte/direction-salons";
import type { Vocal } from "../../lib/compte/direction-salons";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { lireVocaux, type SalonDuClan } from "../../lib/vocaux";
import { useNow } from "../compte/common";
import { useInventaire } from "../compte/inventaire";
import { atelier, useAtelier } from "./atelier";
import { useCadre } from "./cadre";
import { CommeAccueil, CommeDiscord } from "./Discord";
import { useLu } from "./donnees";
import { adresse, B, c, Case, Champ, contient, Gau, Ic, Lot, pl, Pli, Zone, type Icone } from "./kit";
import { useSalons } from "./lectures";
import MiseEnForme from "./MiseEnForme";
import Page, { Panne } from "./Page";
import { UneImage } from "./Publier";

type Cartes = Partial<EmbedDraft>;
const ligne = (name: string, value: string) => ({ ...newField(), name, value, inline: true });
/** Des débuts de message. Tout s'y change ; l'image se choisit en haut. */
const MODELES: readonly { nom: string; texte: string; carte: (() => Cartes) | null; vocal: string }[] = [
  { nom: "Une soirée", texte: "**Ce soir, 21 h** : on joue ensemble.\nPassez en vocal quand vous voulez.", carte: () => ({ title: "Soirée victoires", description: "Équipes de quatre. On se répartit sur place.", fields: [ligne("Quand", "Ce soir, 21 h"), ligne("Où", "En vocal")] }), vocal: "auto" },
  { nom: "Un tournoi", texte: "Inscriptions ouvertes.", carte: () => ({ title: "Tournoi du clan", description: "Dites en réponse si vous venez.", color: "#ffcb3a", fields: [ligne("Quand", "Samedi, 20 h"), ligne("Places", "16")] }), vocal: "" },
  { nom: "Un bravo", texte: "Bravo à tous.", carte: () => ({ title: "Belle semaine", description: "Merci à ceux qui ont joué avec le clan.", color: "#3fae5a" }), vocal: "" },
  { nom: "Une info", texte: "", carte: () => ({ title: "À savoir", description: "Écrivez ici ce qui change.", color: "#1f58ff" }), vocal: "" },
  { nom: "Un appel", texte: "Il manque du monde, qui vient ?", carte: () => ({ title: "On joue maintenant", description: "Rejoignez-nous en vocal.", color: "#ff8a3d" }), vocal: "auto" },
  { nom: "Page blanche", texte: "", carte: null, vocal: "" },
];
const NOTIFS: readonly { id: Prevenir; icone: Icone; nom: string; quoi: string }[] = [
  { id: "tous", icone: "cloche", nom: "Normal", quoi: "Le téléphone sonne" },
  { id: "doux", icone: "sourdine", nom: "Sans bruit", quoi: "Visible, mais rien ne sonne" },
  { id: "rien", icone: "silence", nom: "Personne", quoi: "Même les mentions ne préviennent pas" },
];
const url = (s: ImageSlot): string | null => (s.kind === "link" ? s.url : null);

const Etape = ({ icone, titre, children }: { icone: Icone; titre: string; children: ComponentChildren }) => (
  <section class="d-bloc d-pile d-etape">
    <h2>
      <Ic n={icone} />
      <span>{titre}</span>
    </h2>
    {children}
  </section>
);

export default function EcrireUnMessage() {
  const { rang, aller, demander, mess, agir, occupe } = useCadre();
  const { b, modif } = useAtelier();
  const now = useNow(30_000).getTime();
  const inv = useInventaire()!;
  useEffect(() => inv.ensure(), []);
  const admin = rang > 2;
  const salons = useSalons(admin);
  const vocaux = useLu("vocaux", async () => ({ v: lireVocaux(await lireLesVocaux())?.vocaux?.salons ?? null }), admin);
  const [cur, setCur] = useState(0);
  const [ajoute, setAjoute] = useState(false);
  // Un officier publie sur l'accueil seulement : la première carte porte le titre, le texte, le lien et l'image.
  const v: Brouillon = admin ? b : { ...b, discord: false, site: true };
  const deja = modif?.discord?.pose === true;
  useEffect(() => {
    if (!v.discord && (b.draft.mode !== "embeds" || b.draft.embeds.length === 0)) atelier.changer((x) => ({ ...x, draft: { ...x.draft, mode: "embeds", embeds: x.draft.embeds.length ? x.draft.embeds : [uneCarte()] } }));
  }, [v.discord, b.draft.mode, b.draft.embeds.length]);
  const d = v.draft;
  const carteN = v.discord ? Math.max(0, Math.min(cur, d.embeds.length - 1)) : 0;
  const carte = d.embeds[carteN];
  const canaux = salons.d?.canaux ?? [];

  const changer = (x: Partial<MessageDraft>) => atelier.changer((o) => ({ ...o, draft: { ...o.draft, ...x } }));
  const changerCarte = (i: number, x: Cartes) => atelier.changer((o) => ({ ...o, draft: { ...o.draft, embeds: o.draft.embeds.map((e, k) => (k === i ? { ...e, ...x } : e)) } }));

  /** L'image se choisit en un seul endroit, tout en haut : pour la carte en cours, ou pour la série d'images. */
  const choisirImage = (u: string | null) => {
    const image: ImageSlot = u ? { kind: "link", url: u } : NO_IMAGE;
    if (d.mode === "images") {
      if (!u) return changer({ gallery: [] });
      if (d.gallery.some((g) => url(g.image) === u)) return changer({ gallery: d.gallery.filter((g) => url(g.image) !== u) });
      if (galleryShown(d).length >= LIMITS.gallery) return mess("Dix images au plus.");
      return changer({ gallery: [...galleryShown(d), { ...newGalleryItem(), image }] });
    }
    if (!carte) {
      if (u) changer({ embeds: [uneCarte({ image })] });
      return;
    }
    changerCarte(carteN, { image });
  };
  const modele = (m: (typeof MODELES)[number]) => {
    const avant = b;
    const embeds = m.carte ? [uneCarte(m.carte())] : [];
    atelier.changer((o) => ({ ...o, vocal: m.vocal, draft: { ...o.draft, content: m.texte, mode: deja ? o.draft.mode : "embeds", embeds } }));
    setCur(0);
    mess({ texte: m.carte ? `Modèle « ${m.nom} » posé.` : "La page est blanche.", annuler: async () => atelier.changer(() => avant) });
  };

  const problemes = empeche(v, SUPABASE_URL, canaux.filter((x) => x.ouvre).map((x) => x.id), deja);
  // Sur une page encore vide, rien n'est à corriger : le bouton attend, et dit pourquoi.
  const vide = estVide(v) || (!v.discord && !carte?.title && !carte?.description && !carte?.image);
  const partir = async () => {
    const message = v.discord ? { ...messageBody(d, () => null), ...(v.vocal ? { vocal: v.vocal } : {}) } : null;
    const annonce = v.site ? annonceDe(v, SUPABASE_URL) : null;
    const args = { p_canal: v.discord ? d.salon || null : null, p_message: message, p_annonce: annonce };
    const parti = modif ? "Changements enregistrés." : v.discord && v.site ? "Message envoyé, et publié sur l'accueil." : v.discord ? "Message envoyé." : "Publié sur l'accueil.";
    const fait = await agir(() => (modif ? call("corriger_message", { p_cle: modif.cle, ...args }) : call("publier_message", args)), parti);
    if (!fait) return;
    if (modif) atelier.laisser();
    else atelier.changer((o) => ({ ...pageBlanche(o.draft.salon), discord: o.discord, site: o.site }));
    aller("envoyes");
  };
  // Décocher un endroit en corrigeant y retire le message : on le demande d'abord, comme pour « Retirer ».
  const quitte = modif ? [(deja || modif.discord?.attend) && !v.discord && "de Discord", modif.annonce?.visible && !v.site && "de l'accueil du site"].filter(Boolean).join(" et ") : "";
  const envoyer = async () => {
    if (problemes.length > 0) return;
    if (!quitte) return partir();
    demander({ titre: `Retirer le message ${quitte} ?`, texte: "Vous avez décoché cet endroit : le message n'y sera plus.", oui: "Retirer et enregistrer", faire: partir });
  };
  const nomDuVocal = vocalVise(v.vocal, salons.d?.vocaux ?? [], vocaux.d?.v ?? null);
  const gens = nomDuVocal ? (vocaux.d?.v?.find((s) => s.id === nomDuVocal.id)?.membres.length ?? 0) : 0;
  const annonce = annonceDe(v, SUPABASE_URL);
  const choisies = d.mode === "images" ? d.gallery.map((g) => url(g.image)) : [carte ? url(carte.image) : null];
  return (
    <Page
      id="message"
      outils={
        <span class="d-tel">
          <B onClick={() => document.getElementById("d-ap")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" })}>Aperçu</B>
        </span>
      }
      aide={
        admin
          ? [
              "Choisissez une image, dites où le publier, écrivez, regardez l'aperçu, envoyez.",
              "Sur Discord : il part aussitôt dans le salon choisi, sous le nom du robot.",
              "Sur l'accueil du site : on y lit le titre, le texte, l'image et le lien de la première carte. Votre nom n'y paraît pas.",
              "« Une carte » : un bloc avec un bord de couleur, un titre et une image. Dix au plus.",
              "Un message envoyé se corrige ou se retire dans « Messages envoyés ».",
            ]
          : ["Votre message paraît sur l'accueil du site. Tout le monde le lit, même sans compte. Votre nom n'y paraît pas.", "Seul un admin peut aussi l'envoyer sur Discord.", "Un message publié se corrige ou se retire dans « Messages envoyés »."]
      }
    >
      {modif && (
        <section class="d-bloc d-panne d-modif">
          <span class="d-rond d-info">
            <Ic n="plume" />
          </span>
          <div>
            <h2 class="d-petit-titre">Vous corrigez un message déjà envoyé</h2>
            <p class="d-doux">
              {modif.par ? `${modif.par}, ` : ""}
              {fmtDateTime(modif.le)}
              {deja && modif.discord?.nom ? `, dans ${modif.discord.nom}` : ""}
            </p>
          </div>
          <B
            onClick={() => {
              atelier.laisser();
              aller("envoyes");
            }}
          >
            Laisser comme avant
          </B>
        </section>
      )}
      <section class="d-bloc d-pile" aria-label="L'image du message">
        <Panne e={inv.problem} relire={inv.reload} garde={inv.images !== null} />
        <Bande images={usableImages(inv.images).map((x) => ({ url: x.url, nom: x.name }))} choisies={choisies} onChoix={choisirImage} onAjout={admin ? () => setAjoute(true) : null} />
      </section>
      <div class="d-atelier">
        <div class="d-pile">
          <Etape icone="cor" titre="Où le publier ?">
            <div class="d-genres d-deux2" role="group" aria-label="Où le publier">
              <button type="button" aria-pressed={v.discord} disabled={!admin} onClick={() => atelier.changer((o) => ({ ...o, discord: !o.discord }))}>
                <Ic n="bulle" />
                <b>Sur Discord</b>
                <small>{admin ? "Dans le salon de votre choix" : "Réservé aux admins"}</small>
              </button>
              <button type="button" aria-pressed={v.site} aria-disabled={admin ? undefined : true} onClick={() => admin && atelier.changer((o) => ({ ...o, site: !o.site }))}>
                <Ic n="ecran" />
                <b>Sur l'accueil du site</b>
                <small>Tout le monde le lit, même sans compte</small>
              </button>
            </div>
          </Etape>
          {!v.discord ? (
            carte && (
              <Etape icone="plume" titre="Votre message">
                <Modeles onChoix={modele} />
                <Champ nom="Titre" maxLength={ANNONCE_TITRE_MAX} placeholder="Soirée du nouvel an" value={carte.title} onValeur={(title) => changerCarte(0, { title })} />
                <Zone nom="Texte" maxLength={ANNONCE_TEXTE_MAX} rows={7} value={carte.description} onValeur={(description) => changerCarte(0, { description })} />
                <Champ nom="Lien, facultatif" type="url" placeholder="https://" value={carte.url} onValeur={(x) => changerCarte(0, { url: x })} />
              </Etape>
            )
          ) : (
            <>
              {!deja && (
                <Etape icone="bulle" titre="Dans quel salon ?">
                  <Panne e={salons.e} relire={salons.relire} garde={salons.d !== undefined} />
                  <Canaux canaux={canaux} attend={!salons.d || (canaux.length === 0 && salons.d.bientot)} choisi={d.salon} onChoix={(salon) => changer({ salon })} />
                </Etape>
              )}
              <Etape icone="plume" titre="Votre message">
                <Modeles onChoix={modele} />
                <MiseEnForme value={d.content} onValeur={(content) => changer({ content })} roles={salons.d?.roles ?? []} />
              </Etape>
              <Etape icone="palette" titre="L'habiller">
                {deja ? null : (
                  <div class="d-choix" role="group" aria-label="Avec quoi">
                    {(
                      [
                        ["embeds", "Une carte"],
                        ["images", "Des images en grand"],
                      ] as const
                    ).map(([m, nom]) => (
                      <button key={m} type="button" aria-pressed={d.mode === m} onClick={() => changer({ mode: m })}>
                        {nom}
                      </button>
                    ))}
                  </div>
                )}
                {d.mode === "images" ? (
                  <Grandes d={d} changer={changer} />
                ) : carte ? (
                  <ReglerCarte d={d} e={carte} i={carteN} site={v.site} onCarte={setCur} changer={(x) => changerCarte(carteN, x)} ranger={(embeds) => changer({ embeds })} />
                ) : (
                  <div>
                    <B onClick={() => changer({ embeds: [uneCarte()] })}>Ajouter une carte</B>
                  </div>
                )}
              </Etape>
              <Etape icone="micro" titre="Un bouton vers le vocal">
                <VocalAuChoix vocaux={salons.d?.vocaux ?? []} releve={vocaux.d?.v ?? null} choisi={v.vocal} onChoix={(vocal) => atelier.changer((o) => ({ ...o, vocal }))} />
              </Etape>
              {!deja && (
                <>
                  <Etape icone="cloche" titre="Qui est prévenu ?">
                    <div class="d-genres d-trois3" role="group" aria-label="Qui est prévenu">
                      {NOTIFS.map((n) => (
                        <label key={n.id}>
                          <input type="radio" name="notif" checked={quiEstPrevenu(d) === n.id} onChange={() => changer(prevenir(n.id))} />
                          <Ic n={n.icone} />
                          <b>{n.nom}</b>
                          <small>{n.quoi}</small>
                        </label>
                      ))}
                    </div>
                  </Etape>
                  <section class="d-bloc d-ras">
                    <Pli titre="Le nom et la photo du robot">
                      <Champ nom="Nom du robot" maxLength={LIMITS.username} placeholder="Celui du robot" value={d.username} onValeur={(username) => changer({ username })} />
                      <div class="d-champ">
                        <label for="me-photo">Sa photo</label>
                        <select id="me-photo" value={url(d.avatar) ?? ""} onChange={(e) => changer({ avatar: e.currentTarget.value ? { kind: "link", url: e.currentTarget.value } : NO_IMAGE })}>
                          <option value="">Celle du robot</option>
                          {usableImages(inv.images).map((x) => (
                            <option key={x.id} value={x.url}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </Pli>
                  </section>
                </>
              )}
            </>
          )}
        </div>
        <section class="d-ap d-pile" id="d-ap" aria-label="Aperçu">
          {v.discord && (
            <div class="d-fenetre" data-testid="apercu-discord">
              <div class="d-ftete">
                <b class="d-coupe">{(deja ? modif?.discord?.nom : canaux.find((x) => x.id === d.salon)?.nom) ?? "Pas encore de salon"}</b>
                <span>{{ tous: "Aperçu", doux: "Aperçu, sans bruit", rien: "Aperçu, personne n'est prévenu" }[quiEstPrevenu(d)]}</span>
              </div>
              <div class="d-defile">
                <CommeDiscord d={d} quand={fmtDateTime(new Date(now).toISOString())} now={now} vocal={nomDuVocal?.nom} gens={gens > 0 ? `${pl(gens, "Gaulois", "Gaulois")} dedans` : undefined} />
              </div>
            </div>
          )}
          {v.site && (
            <div class="d-fenetreS" data-testid="apercu-accueil">
              <div class="d-ftete">
                <b>{v.discord ? "Et sur l'accueil" : "Sur l'accueil"}</b>
                <span>Aperçu</span>
              </div>
              <CommeAccueil a={annonce} image={annonce.image ? (choisies[0] ?? null) : null} quand={fmtDate(new Date(now).toISOString())} />
            </div>
          )}
          <ul class="d-soucis" id="me-soucis">
            {(vide ? problemes.slice(0, 1) : problemes).map((p) => (
              <li key={p} class={vide ? "d-doux" : "d-warn"}>
                {p}
              </li>
            ))}
          </ul>
          <div class="d-rang">
            <B sorte="r" data-testid="envoyer" disabled={problemes.length > 0 || occupe} aria-describedby="me-soucis" onClick={() => void envoyer()}>
              {occupe ? "Un instant…" : modif ? "Enregistrer les changements" : v.discord && v.site ? "Envoyer et publier" : v.site ? "Publier sur l'accueil" : "Envoyer sur Discord"}
            </B>
            {!modif && (
              <B
                sorte="x"
                disabled={vide}
                onClick={() =>
                  demander({
                    titre: "Tout effacer ?",
                    texte: "Le message en cours sera perdu.",
                    oui: "Tout effacer",
                    faire: async () => {
                      atelier.changer((o) => ({ ...pageBlanche(o.draft.salon), discord: o.discord, site: o.site }));
                      mess("Le message est vide.");
                    },
                  })
                }
              >
                Tout effacer
              </B>
            )}
          </div>
        </section>
      </div>
      {ajoute && (
        <UneImage
          x={null}
          onFermer={() => setAjoute(false)}
          onFait={(m, image) => {
            setAjoute(false);
            if (image) choisirImage(image.url);
            mess(m);
          }}
        />
      )}
    </Page>
  );
}

const Modeles = ({ onChoix }: { onChoix: (m: (typeof MODELES)[number]) => void }) => (
  <Lot nom="Partir d'un modèle">
    <div class="d-choix">
      {MODELES.map((m) => (
        <button key={m.nom} type="button" onClick={() => onChoix(m)}>
          {m.nom}
        </button>
      ))}
    </div>
  </Lot>
);

/* ---------- La bande d'images ---------- */

/** Elle se déroule avec la molette, le doigt ou les flèches, et se cherche par le nom. */
function Bande({ images, choisies, onChoix, onAjout }: { images: readonly { url: string; nom: string }[]; choisies: readonly (string | null)[]; onChoix: (u: string | null) => void; onAjout: (() => void) | null }) {
  const [q, setQ] = useState("");
  const bande = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = bande.current;
    if (!b) return;
    // Au bout de la bande, la molette rend la main à la page.
    const rouler = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const y = e.deltaMode ? e.deltaY * 40 : e.deltaY;
      if ((y > 0 && b.scrollLeft < b.scrollWidth - b.clientWidth - 1) || (y < 0 && b.scrollLeft > 1)) {
        b.scrollLeft += y;
        e.preventDefault();
      }
    };
    b.addEventListener("wheel", rouler, { passive: false });
    return () => b.removeEventListener("wheel", rouler);
  }, []);
  const va = (s: number) => bande.current?.scrollBy({ left: s * bande.current.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  const vues = images.filter((x) => contient(x.nom, q));
  return (
    <div class="d-bandeau">
      <div class="d-cherche">
        <Champ
          nom="Chercher une image"
          type="search"
          value={q}
          onValeur={(x) => {
            setQ(x);
            if (bande.current) bande.current.scrollLeft = 0;
          }}
        />
        <div class="d-fleches">
          <B petit aria-label="Images d'avant" onClick={() => va(-1)}>
            Avant
          </B>
          <B petit aria-label="Images d'après" onClick={() => va(1)}>
            Après
          </B>
        </div>
      </div>
      <div class="d-bandei" ref={bande} role="group" aria-label="Quelle image" data-testid="bande-images">
        <button type="button" aria-pressed={!choisies.some(Boolean)} onClick={() => onChoix(null)}>
          <b>Sans image</b>
        </button>
        {onAjout && (
          <button type="button" onClick={onAjout}>
            <b>Ajouter la vôtre</b>
          </button>
        )}
        {vues.map((x) => (
          <button key={x.url} type="button" aria-pressed={choisies.includes(x.url)} onClick={() => onChoix(x.url)}>
            <img src={x.url} alt="" loading="lazy" />
            <b class="d-coupe">{x.nom}</b>
          </button>
        ))}
        {images.length > 0 && vues.length === 0 && <p class="d-rien">Pas d'image à ce nom.</p>}
      </div>
    </div>
  );
}

/* ---------- Le salon ---------- */

/** Les salons viennent du robot : leur nom est repris lettre pour lettre, émojis compris. */
export function Canaux({ canaux, attend, choisi, onChoix }: { canaux: readonly { id: string; nom: string; ouvre: boolean }[]; attend: boolean; choisi: string | null; onChoix: (id: string) => void }) {
  const [q, setQ] = useState("");
  const vus = canaux.filter((x) => contient(x.nom, q));
  const fermes = salonsFermes(canaux);
  return (
    <>
      {fermes && (
        <p class="d-fermes" role="status">
          {fermes}
        </p>
      )}
      {canaux.length > 12 && <input type="search" aria-label="Chercher un salon" placeholder="Chercher un salon" value={q} onInput={(e) => setQ(e.currentTarget.value)} />}
      {vus.length > 0 ? (
        <div class="d-canaux" role="group" aria-label="Quel salon">
          {vus.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === choisi} disabled={!x.ouvre} onClick={() => onChoix(x.id)}>
              {x.nom}
            </button>
          ))}
        </div>
      ) : (
        <p role="status">{canaux.length > 0 ? "Pas de salon à ce nom." : attend ? "Le robot regarde les salons de Discord…" : "Le robot ne voit pas les salons de Discord pour l'instant. L'accueil du site marche sans lui."}</p>
      )}
    </>
  );
}

/* ---------- Les cartes et les images en grand ---------- */

function ReglerCarte({ d, e, i, site, onCarte, changer, ranger }: { d: MessageDraft; e: EmbedDraft; i: number; site: boolean; onCarte: (i: number) => void; changer: (x: Cartes) => void; ranger: (l: EmbedDraft[]) => void }) {
  const l = d.embeds;
  const bouger = (j: number) => {
    const n = [...l];
    [n[i], n[j]] = [n[j]!, n[i]!];
    ranger(n);
    onCarte(j);
  };
  const pose = (n: EmbedDraft[], j: number) => {
    ranger(n);
    onCarte(j);
  };
  const champs = (j: number, x: { name?: string; value?: string }) => changer({ fields: e.fields.map((f, k) => (k === j ? { ...f, ...x } : f)) });
  return (
    <>
      <div class="d-cartes" role="group" aria-label="Quelle carte">
        {l.length > 1 &&
          l.map((x, k) => (
            <button key={x.key} type="button" aria-pressed={k === i} style={`--c:${x.color ?? "#4e5058"}`} onClick={() => onCarte(k)}>
              <span class="d-coupe">{x.title || `Carte ${k + 1}`}</span>
            </button>
          ))}
        {l.length < LIMITS.embeds && (
          <B petit onClick={() => pose([...l, uneCarte()], l.length)}>
            Ajouter une carte
          </B>
        )}
      </div>
      {site && l.length > 1 && <p class="d-doux d-petit">L'accueil ne montre que la première carte.</p>}
      <Champ nom="Titre" maxLength={LIMITS.title} value={e.title} onValeur={(title) => changer({ title })} />
      <Zone nom="Texte" maxLength={LIMITS.description} rows={4} value={e.description} onValeur={(description) => changer({ description })} />
      <Lot nom="Couleur">
        <div class="d-pastilles">
          {COULEURS.map(([x, nom]) => (
            <button key={x} type="button" aria-label={nom} title={nom} aria-pressed={e.color === x} style={`background:${x}`} onClick={() => changer({ color: x })} />
          ))}
          <label class="d-autre">
            Autre
            <input type="color" aria-label="Une autre couleur" value={e.color ?? "#2b2d31"} onInput={(x) => changer({ color: x.currentTarget.value })} />
          </label>
          <B petit aria-pressed={e.color === null} onClick={() => changer({ color: null })}>
            Aucune
          </B>
        </div>
      </Lot>
      <Pli titre="Quand, où, combien">
        <div class="d-pile d-serres">
          {e.fields.map((f, j) => (
            <div key={f.key} class="d-rang d-serre">
              <input aria-label={`Ligne ${j + 1}, le nom`} placeholder="Quand" maxLength={LIMITS.fieldName} value={f.name} onInput={(x) => champs(j, { name: x.currentTarget.value })} />
              <input aria-label={`Ligne ${j + 1}, le texte`} placeholder="Ce soir" maxLength={LIMITS.fieldValue} value={f.value} onInput={(x) => champs(j, { value: x.currentTarget.value })} />
              <B petit aria-label={`Retirer la ligne ${j + 1}`} onClick={() => changer({ fields: e.fields.filter((_, k) => k !== j) })}>
                Retirer
              </B>
            </div>
          ))}
          {e.fields.length < LIMITS.fields && (
            <div>
              <B petit onClick={() => changer({ fields: [...e.fields, { ...newField(), inline: true }] })}>
                Ajouter une ligne
              </B>
            </div>
          )}
        </div>
      </Pli>
      <Pli titre="Plus de détails">
        <Champ nom="Lien quand on clique le titre" type="url" placeholder="https://" value={e.url} onValeur={(x) => changer({ url: x })} />
        <div class="d-deux">
          <Champ nom="Auteur, en haut" value={e.authorName} onValeur={(authorName) => changer({ authorName })} />
          <Champ nom="Petit texte, en bas" value={e.footerText} onValeur={(footerText) => changer({ footerText })} />
        </div>
        <Case value={e.thumbnail.kind !== "none"} onValeur={(x) => changer({ thumbnail: x ? { kind: "link", url: LOGO() } : NO_IMAGE })}>
          Logo du clan dans le coin
        </Case>
        <Case value={e.time !== "none"} onValeur={(x) => changer({ time: x ? "now" : "none" })}>
          Montrer la date
        </Case>
        <div class="d-rang">
          {i > 0 && (
            <B petit onClick={() => bouger(i - 1)}>
              Monter
            </B>
          )}
          {i < l.length - 1 && (
            <B petit onClick={() => bouger(i + 1)}>
              Descendre
            </B>
          )}
          {l.length < LIMITS.embeds && (
            <B petit onClick={() => pose([...l.slice(0, i + 1), { ...e, key: nextKey(), fields: e.fields.map((f) => ({ ...f, key: nextKey() })) }, ...l.slice(i + 1)], i + 1)}>
              Copier
            </B>
          )}
        </div>
      </Pli>
      <div>
        <B petit sorte="x" onClick={() => pose(l.filter((_, k) => k !== i), Math.max(0, i - 1))}>
          Retirer cette carte
        </B>
      </div>
    </>
  );
}
/** Discord va chercher l'image lui-même : il lui faut l'adresse publique du site, jamais celle d'un poste. */
const LOGO = () => `https://les-gaulois.github.io${adresse("/brand/badge.png")}`;

function Grandes({ d, changer }: { d: MessageDraft; changer: (x: Partial<MessageDraft>) => void }) {
  const l = galleryShown(d);
  if (l.length === 0) return <p>Choisissez les images tout en haut, dix au plus.</p>;
  const pose = (key: number, x: { description?: string; spoiler?: boolean }) => changer({ gallery: l.map((g) => (g.key === key ? { ...g, ...x } : g)) });
  return (
    <ul class="d-prises">
      {l.map((g, i) => (
        <li key={g.key}>
          <img src={url(g.image) ?? ""} alt="" />
          <div class="d-pile d-serres">
            <Champ nom="Ce qu'on y voit, pour ceux qui ne voient pas l'image" maxLength={LIMITS.imageDescription} value={g.description} onValeur={(description) => pose(g.key, { description })} />
            <div class="d-rang">
              <Case value={g.spoiler} onValeur={(spoiler) => pose(g.key, { spoiler })}>
                Cachée jusqu'au clic
              </Case>
              <B petit sorte="x" aria-label={`Retirer l'image ${i + 1}`} onClick={() => changer({ gallery: l.filter((x) => x.key !== g.key) })}>
                Retirer
              </B>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Les vocaux ---------- */

/** Le plus rempli où il reste une place, sinon le premier : la règle du serveur. */
function plusRempli(vocaux: readonly Vocal[], releve: readonly SalonDuClan[] | null): Vocal | undefined {
  const gens = (id: string) => releve?.find((s) => s.id === id)?.membres.length ?? 0;
  return [...vocaux].filter((v) => v.places === 0 || gens(v.id) < v.places).sort((a, z) => gens(z.id) - gens(a.id))[0];
}
const vocalVise = (choix: string, vocaux: readonly Vocal[], releve: readonly SalonDuClan[] | null): Vocal | undefined => (choix === "auto" ? plusRempli(vocaux, releve) : vocaux.find((v) => v.id === choix));

function VocalAuChoix({ vocaux, releve, choisi, onChoix }: { vocaux: readonly Vocal[]; releve: readonly SalonDuClan[] | null; choisi: string; onChoix: (v: string) => void }) {
  if (vocaux.length === 0) return <p class="d-doux">Le robot ne voit pas encore les vocaux de Discord.</p>;
  const Tuile = ({ id, nom, quoi, s }: { id: string; nom: string; quoi: string; s?: SalonDuClan | undefined }) => (
    <button type="button" aria-pressed={choisi === id} onClick={() => onChoix(id)}>
      <b>{nom}</b>
      <small>{quoi}</small>
      {s && s.membres.length > 0 && (
        <span class="d-tetes">
          {s.membres.slice(0, 4).map((m) => (
            <Gau key={m.nom} tenue={m.tenue} k={1} buste />
          ))}
        </span>
      )}
    </button>
  );
  return (
    <>
      <div class="d-vocaux" role="group" aria-label="Quel salon vocal">
        <Tuile id="" nom="Aucun" quoi="Pas de bouton" />
        <Tuile id="auto" nom="Le plus rempli" quoi={releve ? `En ce moment : ${plusRempli(vocaux, releve)?.nom ?? "aucun"}` : "Choisi à l'envoi"} />
      </div>
      <Pli titre="Choisir un vocal précis" ouvert={choisi !== "" && choisi !== "auto"}>
        <div class="d-vocaux" role="group" aria-label="Quel salon vocal précis">
          {vocaux.map((v) => {
            const s = releve?.find((x) => x.id === v.id);
            return <Tuile key={v.id} id={v.id} nom={v.nom} s={s} quoi={[s ? (s.membres.length ? pl(s.membres.length, "Gaulois", "Gaulois") : "Vide") : "", v.places ? `${v.places} places` : ""].filter(Boolean).join(", ")} />;
          })}
        </div>
      </Pli>
      <p class={c("doux petit")}>Le robot reconnaît les vocaux de Discord tout seul.</p>
    </>
  );
}
