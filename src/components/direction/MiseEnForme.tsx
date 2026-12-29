import { useRef, useState } from "preact/hooks";
import {
  applyEditTo,
  codeBlockEdit,
  formatDiscordTime,
  insertEdit,
  linesEdit,
  linkEdit,
  mentionCode,
  TIME_STYLES,
  timeCode,
  wrapEdit,
  type Edit,
  type Selection,
  type TimeStyle,
} from "../../lib/compte/discord-markdown";
import { LIMITS } from "../../lib/compte/discord-message";
import { fmtInt } from "../../lib/format";
import { toLocalInput } from "../../lib/compte/news";
import { textLength } from "../../lib/compte/discord-message";
import { B } from "./kit";

/** Applique un changement au champ, en gardant l'annulation du navigateur (Ctrl+Z) quand il sait le faire. */
function poser(el: HTMLTextAreaElement, edit: Edit, ecrire: (v: string) => void) {
  const attendu = applyEditTo(el.value, edit);
  el.focus();
  el.setSelectionRange(edit.from, edit.to);
  let fait = false;
  try {
    // Seul moyen de garder Ctrl+Z après une insertion : la page reçoit l'événement `input` comme pour une frappe.
    fait = document.execCommand("insertText", false, edit.text);
  } catch {
    fait = false;
  }
  if (!fait || el.value !== attendu) {
    el.value = attendu;
    ecrire(attendu);
  }
  el.setSelectionRange(edit.selStart, edit.selEnd);
}
/** Un clic : grand titre ; puis moyen, petit, et retour au texte simple. */
const titre = (s: Selection): Edit => {
  const debut = s.value.lastIndexOf("\n", s.start - 1) + 1;
  const n = /^(#{1,3}) /.exec(s.value.slice(debut))?.[1]?.length ?? 0;
  return n === 3 ? linesEdit(s, () => "", /^#{1,3} /) : linesEdit(s, () => `${"#".repeat(n + 1)} `, /(?!)/);
};
interface Outil {
  nom: string;
  faire: (s: Selection) => Edit;
  style?: string;
  touche?: string;
}
const OUTILS: readonly Outil[] = [
  { nom: "Gras", faire: (s) => wrapEdit(s, "**"), style: "font-weight:800", touche: "b" },
  { nom: "Italique", faire: (s) => wrapEdit(s, "*"), style: "font-style:italic", touche: "i" },
  { nom: "Souligné", faire: (s) => wrapEdit(s, "__"), style: "text-decoration:underline", touche: "u" },
  { nom: "Barré", faire: (s) => wrapEdit(s, "~~"), style: "text-decoration:line-through" },
  { nom: "Titre", faire: titre },
  { nom: "Liste", faire: (s) => linesEdit(s, () => "- ", /^[-*] /) },
  { nom: "Lien", faire: linkEdit },
];
const AUTRES: readonly Outil[] = [
  { nom: "Caché", faire: (s) => wrapEdit(s, "||") },
  { nom: "Petit texte", faire: (s) => linesEdit(s, () => "-# ", /^-# /) },
  { nom: "Citation", faire: (s) => linesEdit(s, () => "> ", /^> /) },
  { nom: "Liste numérotée", faire: (s) => linesEdit(s, (i) => `${i + 1}. `, /^[0-9]{1,9}\. /) },
  { nom: "Code", faire: (s) => wrapEdit(s, "`", "`", "code") },
  { nom: "Bloc de code", faire: codeBlockEdit },
];
const EMOJIS = ["⚔️", "🛡️", "🏆", "🔥", "🎉", "👋", "📣", "🗺️", "⏰", "✅"];
const dansUneHeure = () => {
  const d = new Date(Date.now() + 3_600_000);
  d.setMinutes(0, 0, 0);
  return toLocalInput(d.toISOString());
};

/** Le texte du message, sa barre de mise en forme, les mentions et les émojis. La mise en forme se lit dans l'aperçu. */
export default function MiseEnForme({ value, onValeur, roles }: { value: string; onValeur: (v: string) => void; roles: readonly { id: string; nom: string }[] }) {
  const champ = useRef<HTMLTextAreaElement>(null);
  const [plus, setPlus] = useState(false);
  const [panneau, setPanneau] = useState<"heure" | "mention" | null>(null);
  const [quand, setQuand] = useState(dansUneHeure);
  const [style, setStyle] = useState<TimeStyle>("f");
  const [qui, setQui] = useState("everyone");
  const faire = (f: (s: Selection) => Edit) => {
    const el = champ.current;
    if (el) poser(el, f({ value: el.value, start: el.selectionStart, end: el.selectionEnd }), onValeur);
  };
  const Bouton = ({ o }: { o: Outil }) => (
    // Le champ garde sa sélection : un clic sur l'outil ne la lui retire pas.
    <button type="button" style={o.style} title={o.touche ? `${o.nom} (Ctrl+${o.touche.toUpperCase()})` : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => faire(o.faire)}>
      {o.nom}
    </button>
  );
  const date = new Date(quand);
  const juste = Number.isFinite(date.getTime());
  const n = textLength(value);
  return (
    <div class="d-champ">
      <label for="me-texte" class="d-lu">
        Votre message
      </label>
      <div class="d-cadre">
        <div class="d-mef" role="group" aria-label="Mise en forme">
          {OUTILS.map((o) => (
            <Bouton key={o.nom} o={o} />
          ))}
          {plus && AUTRES.map((o) => <Bouton key={o.nom} o={o} />)}
          <button type="button" aria-expanded={panneau === "mention"} onClick={() => setPanneau(panneau === "mention" ? null : "mention")}>
            Mention
          </button>
          <button type="button" aria-expanded={panneau === "heure"} onClick={() => setPanneau(panneau === "heure" ? null : "heure")}>
            Heure
          </button>
          <button type="button" aria-expanded={plus} onClick={() => setPlus(!plus)}>
            {plus ? "Moins" : "Plus"}
          </button>
        </div>
        {panneau === "mention" && (
          <div class="d-panneau">
            <select aria-label="Qui mentionner" value={qui} onChange={(e) => setQui(e.currentTarget.value)}>
              <option value="everyone">@everyone, tout le serveur</option>
              <option value="here">@here, ceux qui sont en ligne</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  @{r.nom}
                </option>
              ))}
            </select>
            <B
              onClick={() => {
                const code = qui === "everyone" || qui === "here" ? mentionCode(qui, "") : mentionCode("role", qui);
                if (code) faire((s) => insertEdit(s, code));
                setPanneau(null);
              }}
            >
              Ajouter la mention
            </B>
          </div>
        )}
        {panneau === "heure" && (
          <div class="d-panneau">
            <input type="datetime-local" aria-label="Date et heure" value={quand} onInput={(e) => setQuand(e.currentTarget.value)} />
            <select aria-label="Comment l'écrire" value={style} onChange={(e) => setStyle(e.currentTarget.value as TimeStyle)}>
              {TIME_STYLES.map((s) => (
                <option key={s.style} value={s.style}>
                  {juste ? formatDiscordTime(Math.floor(date.getTime() / 1000), s.style, Date.now()) : s.label}
                </option>
              ))}
            </select>
            <B
              disabled={!juste}
              onClick={() => {
                faire((s) => insertEdit(s, timeCode(date, style)));
                setPanneau(null);
              }}
            >
              Ajouter l'heure
            </B>
            <small>Chacun la lit à l'heure de son appareil.</small>
          </div>
        )}
        <textarea
          ref={champ}
          id="me-texte"
          placeholder="Écrivez ici"
          value={value}
          aria-describedby="me-compte"
          onInput={(e) => onValeur(e.currentTarget.value)}
          onKeyDown={(e) => {
            const o = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey ? OUTILS.find((x) => x.touche === e.key.toLowerCase()) : undefined;
            if (!o) return;
            e.preventDefault();
            faire(o.faire);
          }}
        />
        <div class="d-emojis" role="group" aria-label="Émojis">
          {EMOJIS.map((x) => (
            <button key={x} type="button" aria-label={`Ajouter ${x}`} onMouseDown={(e) => e.preventDefault()} onClick={() => faire((s) => insertEdit(s, x))}>
              {x}
            </button>
          ))}
        </div>
      </div>
      <small id="me-compte" class={n > LIMITS.content ? "d-reste d-warn" : "d-reste"}>
        {n > 0 ? `${fmtInt(n)} sur ${fmtInt(LIMITS.content)}` : ""}
      </small>
    </div>
  );
}
