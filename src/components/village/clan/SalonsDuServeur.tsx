import { useEffect, useState } from "preact/hooks";
import { basePath, lireLesVocaux } from "../../../lib/compte/api";
import { joinUrl, type LobbyCall } from "../../../lib/compte/salons";
import { lireVocaux, type SalonDuClan, type Vocaux } from "../../../lib/vocaux";
import { TeteDuGaulois } from "./gaulois";

/** Le relevé des vocaux, relu chaque minute tant que la page se voit ; `null` : pas de relevé récent (ce n'est pas « personne »). */
export function useVocaux(): Vocaux | null {
  const [vocaux, setVocaux] = useState<Vocaux | null>(null);
  useEffect(() => {
    let vivant = true;
    let minuteur = 0;
    let luLe = 0;
    const lire = async (): Promise<void> => {
      const lu = document.hidden ? null : lireVocaux(await lireLesVocaux().catch(() => null));
      if (!vivant) return;
      if (lu) {
        luLe = Date.now();
        setVocaux(lu.vocaux);
      } else if (Date.now() - luLe > 3 * 60_000) {
        // Trois minutes sans réponse : l'ancien relevé ne passe pas pour celui de maintenant.
        setVocaux(null);
      }
      minuteur = window.setTimeout(() => void lire(), lu?.bientot ? 6000 : 60_000);
    };
    void lire();
    return () => {
      vivant = false;
      clearTimeout(minuteur);
    };
  }, []);
  return vocaux;
}

const deux = (n: number): string => String(n).padStart(2, "0");
const TEINTES = ["#3f6fe0", "#c9502e", "#2f8f6a", "#8a4fd0", "#c58a16", "#b8325a", "#2a88a8"];

/**
 * Validé le 29 décembre 2026 : les vocaux du clan comme sur l'accueil du nouveau site : la liste des salons, qui est dedans,
 * qui partage son écran. Toucher un salon le choisit pour son appel. Aucun logo ni marque de Discord (CLAUDE.md, Licences).
 */
export function SalonsDuServeur({ vocaux, liste, choisi, choisir, appels }: { vocaux: Vocaux | null; liste: readonly { id: string; nom: string }[]; choisi: string | null; choisir: ((id: string | null) => void) | null; appels: readonly LobbyCall[] }) {
  const salons: readonly SalonDuClan[] = vocaux?.salons ?? liste.map((v) => ({ ...v, places: 0, afk: false, membres: [] }));
  const minutes = vocaux ? Math.round(vocaux.ilYA / 60) : 0;
  let rang = 0;
  return (
    <div class="dsc" data-testid="clan-appel-vocaux">
      <p class="dsc-entete">
        <img src={`${basePath()}/brand/badge.png`} alt="" width={36} height={36} />
        <span>Le Discord du clan</span>
        {vocaux?.enLigne != null && <small class="tnum">{vocaux.enLigne} en ligne</small>}
      </p>
      <p class="dsc-cat">Vocal</p>
      <ul class="dsc-salons">
        {salons.map((s) => {
          const ouvert = choisir !== null && liste.some((v) => v.id === s.id);
          const dedans = s.membres.length > 0;
          const contenu = (
            <>
              <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
                <path d="M3 9v6h4l6 5V4L7 9z" />
                <path d="M16 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              </svg>
              <span class="dsc-nom">{s.nom}</span>
              {choisi === s.id && <span class="dsc-choisi">Choisi</span>}
              {s.places > 0 && (
                <span class="dsc-jauge tnum" role="img" aria-label={`${s.membres.length} sur ${s.places}`}>
                  <b>{deux(s.membres.length)}</b>
                  <i>{deux(s.places)}</i>
                </span>
              )}
            </>
          );
          const appel = appels.find((a) => a.vocal?.id === s.id);
          return (
            <li key={s.id} data-actif={dedans ? "" : undefined}>
              {ouvert ? (
                <button type="button" class="dsc-salon" aria-pressed={choisi === s.id} onClick={() => choisir(choisi === s.id ? null : s.id)} data-testid="clan-appel-vocal">
                  {contenu}
                </button>
              ) : (
                <p class="dsc-salon">{contenu}</p>
              )}
              {appel && (
                <p class="dsc-appel" data-testid="clan-appel">
                  <span>
                    <b>{appel.name}</b> t'attend
                  </span>
                  <a href={joinUrl(appel)} target="_blank" rel="noopener" data-testid="clan-rejoindre">
                    Rejoindre<span class="sr-only"> {appel.name} dans {s.nom} (Discord, nouvel onglet)</span>
                  </a>
                </p>
              )}
              {dedans && (
                <ul class="dsc-membres">
                  {s.membres.map((m) => (
                    <li key={m.nom}>
                      <span class="dsc-rond" style={`--c:${m.tenue ? TEINTES[rang++ % TEINTES.length] : "#6b7694"}`}>
                        <TeteDuGaulois tenue={m.tenue} />
                      </span>
                      <span class="dsc-pseudo">{m.nom}</span>
                      {m.direct && <span class="dsc-direct">En direct</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {vocaux && <p class="dsc-releve">{minutes < 1 ? "Relevé à l'instant" : `Relevé il y a ${minutes} minute${minutes > 1 ? "s" : ""}`}</p>}
    </div>
  );
}
