/** Un message comme Discord le montre, et comme l'accueil du site le montre : le même dessin pour l'aperçu et pour ce qui est parti. */
import { READ_CONTENT, READ_DESCRIPTION, READ_FIELD_VALUE, READ_TITLE } from "../../lib/compte/discord-markdown";
import { galleryShown, isHttpsLink, type EmbedDraft, type ImageSlot, type MessageDraft } from "../../lib/compte/discord-message";
import type { Annonce } from "../../lib/compte/direction-messages";
import { fmtDateTime } from "../../lib/format";
import { Markdown } from "./Markdown";
import { adresse, tailleTitre } from "./kit";

const src = (s: ImageSlot): string | null => (s.kind === "link" && isHttpsLink(s.url) ? s.url.trim() : null);
const NOM_DU_ROBOT = "Les Gaulois";

function Carte({ e, now }: { e: EmbedDraft; now: number }) {
  const image = src(e.image);
  const mini = src(e.thumbnail);
  const date = e.time === "now" ? now : e.time === "date" && e.date ? Date.parse(e.date) : null;
  return (
    <div class="d-embed" style={`--c:${e.color ?? "#4e5058"}`}>
      {e.authorName && <small>{e.authorName}</small>}
      <div class="d-embedh">
        <div>
          {e.title && (
            <b class={e.url ? "d-gt d-info" : "d-gt"}>
              <Markdown text={e.title} read={READ_TITLE} now={now} inline />
            </b>
          )}
          {e.description && (
            <div class="d-txt">
              <Markdown text={e.description} read={READ_DESCRIPTION} now={now} />
            </div>
          )}
        </div>
        {mini && <img class="d-mini" src={mini} alt="" />}
      </div>
      {e.fields.length > 0 && (
        <div class="d-lignes">
          {e.fields.map((f) => (
            <div key={f.key} class={f.inline ? undefined : "d-large"}>
              <b>
                <Markdown text={f.name} read={READ_TITLE} now={now} inline />
              </b>
              <Markdown text={f.value} read={READ_FIELD_VALUE} now={now} />
            </div>
          ))}
        </div>
      )}
      {image && <img src={image} alt="" />}
      {(e.footerText || date !== null) && <small>{[e.footerText, date !== null && Number.isFinite(date) ? fmtDateTime(new Date(date).toISOString()) : ""].filter(Boolean).join(" · ")}</small>}
    </div>
  );
}

/** `vocal` : le nom du salon vocal du bouton, tel quel. */
export function CommeDiscord({ d, quand, now, vocal, gens }: { d: MessageDraft; quand: string; now: number; vocal?: string | null | undefined; gens?: string | undefined }) {
  return (
    <div class="d-salonnier">
      <img src={src(d.avatar) ?? adresse("/brand/badge.png")} alt="" />
      <div>
        <b>{d.username.trim() || NOM_DU_ROBOT}</b>
        <span class="d-appli">APPLI</span>
        <small class="d-gris">{quand}</small>
        {d.content && (
          <div class="d-txt">
            <Markdown text={d.content} read={READ_CONTENT} now={now} />
          </div>
        )}
        {d.mode === "embeds" ? (
          d.embeds.map((e) => <Carte key={e.key} e={e} now={now} />)
        ) : (
          <div class="d-gal">
            {galleryShown(d).map((g) => {
              const s = src(g.image);
              return s && <img key={g.key} src={s} alt={g.description} class={g.spoiler ? "d-flou" : undefined} />;
            })}
          </div>
        )}
        {vocal && (
          <p class="d-versv">
            <span class="d-bvocal">Rejoindre {vocal}</span>
            {gens && <small class="d-gris">{gens}</small>}
          </p>
        )}
      </div>
    </div>
  );
}

export function CommeAccueil({ a, image, quand }: { a: Annonce; image: string | null; quand: string }) {
  return (
    <div class="d-carteS">
      {image && <img src={image} alt="" />}
      <div>
        <small>{quand}</small>
        <b class={`d-titreS ${tailleTitre(a.titre)}`}>{a.titre || "Le titre"}</b>
        {a.texte && <p class="d-long">{a.texte}</p>}
        {a.lien && <span class="d-lienS">{a.lien.replace(/^https:\/\//, "")}</span>}
      </div>
    </div>
  );
}
