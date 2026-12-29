import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { clan } from "../../../config/clan";
import { basePath } from "../../lib/compte/api";
import { vocalUrl } from "../../lib/compte/salons";
import { fmtInt } from "../../lib/format";
import { GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, casesDuGaulois } from "../../lib/gaulois";
import { photoDeGroupe, type PlaceDansLaPhoto } from "../../lib/photo-de-groupe";
import { familierAPoser, familierDe } from "../../lib/village/familiers";
import { nombreEnVocal, type GauloisEnVocal, type SalonDuClan } from "../../lib/vocaux";
import { peindre } from "../village/BoutiquePixels";
import { TeteDuGaulois } from "../village/clan/gaulois";
import { useVocaux } from "../village/clan/SalonsDuServeur";

/**
 * Qui est en vocal sur le Discord du clan, sur l'accueil (maquette validée par le pilote le 29 décembre 2026) : la photo de
 * groupe des Gaulois présents, et la liste des salons. Le relevé est celui du robot (`useVocaux`), son âge est écrit. Sans
 * relevé récent, la scène ne dit pas « personne » : elle invite seulement à venir. Aucun logo ni marque de Discord.
 */
const TEINTES = ["#3f6fe0", "#c9502e", "#2f8f6a", "#8a4fd0", "#c58a16", "#b8325a", "#2a88a8"];
const court = (nom: string): string => nom.replace(/^\[GAL\]\s*/i, "") || nom;
const deux = (n: number): string => String(n).padStart(2, "0");

function Familier({ id, e, sol, x }: { id: string; e: number; sol: number; x: number }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const pose = useMemo(() => {
    const f = familierDe(id);
    return f ? familierAPoser(f) : null;
  }, [id]);
  useEffect(() => {
    if (pose) peindre(toile.current, pose.largeur, pose.hauteur, pose.cases);
  }, [pose]);
  if (!pose) return null;
  const vole = GAULOIS_HAUTEUR - (pose.haut + pose.hauteur);
  return <canvas ref={toile} width={pose.largeur} height={pose.hauteur} style={{ left: `${x}px`, bottom: `${sol + vole * e}px`, width: `${pose.largeur * e}px`, height: `${pose.hauteur * e}px` }} />;
}

function UnGaulois({ m, p, n }: { m: GauloisEnVocal; p: PlaceDansLaPhoto; n: number }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const cases = useMemo(() => casesDuGaulois(m.tenue ?? TENUE_DE_DEPART), [m.tenue]);
  useEffect(() => peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, cases), [cases]);
  return (
    <span class="ac-voc-un" style={{ "--n": String(n), zIndex: p.rang === "devant" ? 3 : p.rang === "milieu" ? 2 : 1 }}>
      <canvas
        ref={toile}
        width={GAULOIS_LARGEUR}
        height={GAULOIS_HAUTEUR}
        data-inconnu={m.tenue ? undefined : ""}
        style={{ left: `${p.x}px`, bottom: `${p.sol}px`, width: `${GAULOIS_LARGEUR * p.e}px`, height: `${GAULOIS_HAUTEUR * p.e}px` }}
      />
      {m.tenue && m.familier && <Familier id={m.familier} e={Math.max(1, p.e - 1)} sol={p.sol} x={p.x + GAULOIS_LARGEUR * p.e * 0.72} />}
      {p.rang !== "fond" && (
        <b style={{ left: `${p.milieu}px`, bottom: `${p.nom}px`, maxWidth: `${p.large}px` }}>{court(m.nom)}</b>
      )}
    </span>
  );
}

function Photo({ membres }: { membres: readonly GauloisEnVocal[] }) {
  const hote = useRef<HTMLDivElement>(null);
  const [large, setLarge] = useState(0);
  useEffect(() => {
    const el = hote.current;
    if (!el) return;
    const o = new ResizeObserver(() => setLarge(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const photo = photoDeGroupe(membres, large);
  // Décorative : la liste des salons, à côté, dit déjà qui est là.
  return (
    <div class="ac-voc-photo" ref={hote} style={{ height: `${photo.hauteur}px` }} aria-hidden="true">
      {photo.places.map((p, n) => (
        <UnGaulois key={p.membre.nom} m={p.membre} p={p} n={n} />
      ))}
    </div>
  );
}

function Salon({ s, rang }: { s: SalonDuClan; rang: number }) {
  return (
    <li data-actif={s.membres.length > 0 ? "" : undefined}>
      <a class="ac-voc-salon" href={vocalUrl(s)} target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
          <path d="M3 9v6h4l6 5V4L7 9z" />
          <path d="M16 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span>
          {s.nom}
          <span class="sr-only"> (Discord, nouvel onglet)</span>
        </span>
        {s.places > 0 && (
          <small class="ac-voc-jauge tnum" role="img" aria-label={`${s.membres.length} sur ${s.places}`}>
            <b>{deux(s.membres.length)}</b>
            <i>{deux(s.places)}</i>
          </small>
        )}
      </a>
      {s.membres.length > 0 && (
        <ul>
          {s.membres.map((m, i) => (
            <li key={m.nom}>
              <span class="ac-voc-rond" style={{ "--c": m.tenue ? TEINTES[(rang + i) % TEINTES.length] : "#6b7694" }}>
                <TeteDuGaulois tenue={m.tenue} />
              </span>
              <span>{m.nom}</span>
              {m.direct && <em>En direct</em>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default function VocauxDuClan() {
  const vocaux = useVocaux();
  const nb = vocaux ? nombreEnVocal(vocaux) : 0;
  const actifs = vocaux?.salons.filter((s) => !s.afk) ?? [];
  // Le salon le plus rempli où il reste une place ; à défaut, le serveur.
  const but = [...actifs].filter((s) => s.membres.length > 0 && (s.places === 0 || s.membres.length < s.places)).sort((a, b) => b.membres.length - a.membres.length)[0];
  const minutes = vocaux ? Math.round(vocaux.ilYA / 60) : 0;
  return (
    <div class="ac-voc-grille" data-releve={vocaux ? "" : undefined}>
      <div class="ac-voc-gauche">
        <h2 id="vocaux-titre" class="ac-h2" aria-live="polite">
          {nb > 0 ? `${fmtInt(nb)} Gaulois en vocal` : "On joue ensemble, en vocal"}
        </h2>
        {vocaux?.enLigne != null && <p class="ac-voc-ligne tnum">{fmtInt(vocaux.enLigne)} en ligne sur le Discord</p>}
        <a class="ac-b" href={but ? vocalUrl(but) : (clan.links.discord ?? "")} target="_blank" rel="noopener">
          {but ? `Rejoindre ${but.nom}` : "Rejoindre le Discord"}
        </a>
        {nb > 0 && <Photo membres={actifs.flatMap((s) => s.membres)} />}
      </div>
      {vocaux && (
        <div class="ac-voc-serveur">
          <p class="ac-voc-entete">
            <img src={`${basePath()}/brand/badge.png`} alt="" width={36} height={36} />
            Le Discord du clan
          </p>
          <ul class="ac-voc-salons">
            {vocaux.salons.map((s, i) => (
              <Salon key={s.id} s={s} rang={i} />
            ))}
          </ul>
          <p class="ac-voc-releve">{minutes < 1 ? "Relevé à l'instant" : `Relevé il y a ${minutes} minute${minutes > 1 ? "s" : ""}`}</p>
        </div>
      )}
    </div>
  );
}
