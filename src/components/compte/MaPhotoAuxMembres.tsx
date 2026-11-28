import { useEffect, useState } from "preact/hooks";
import { basePath, call } from "../../lib/compte/api";
import { parseQg } from "../../lib/compte/qg";
import { messageOf } from "./common";

/**
 * « Montrer ma photo aux membres » (`set_member_visibility`), dans « Mon compte » depuis le 28 novembre 2026 : ce choix était
 * sur le mur du QG, retiré avec lui. Il reste nécessaire : il décide si la photo Discord du membre paraît à côté de son
 * pseudo pour les autres membres validés (src/scripts/visages.ts) et parmi ceux qui viennent. Désactivé au départ. L'état se
 * lit dans `get_qg` (`me.visible`), qui ne répond qu'à un membre validé ; sans réponse, la case ne paraît pas.
 */
export default function MaPhotoAuxMembres() {
  const [visible, setVisible] = useState<boolean | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [dit, setDit] = useState<{ texte: string; probleme: boolean } | null>(null);
  useEffect(() => {
    void call<unknown>("get_qg").then(
      (brut) => setVisible(parseQg(brut)?.me.visible ?? null),
      () => setVisible(null),
    );
  }, []);
  if (visible === null) return null;
  const changer = async (): Promise<void> => {
    setOccupe(true);
    setDit(null);
    try {
      await call("set_member_visibility", { p_on: !visible });
      setVisible(!visible);
      setDit({ texte: visible ? "Votre photo n'est plus montrée aux membres." : "Votre photo est montrée aux membres validés.", probleme: false });
    } catch (e) {
      setDit({ texte: messageOf(e), probleme: true });
    } finally {
      setOccupe(false);
    }
  };
  return (
    <div class="mt-4 max-w-xl" data-testid="account-visibility">
      <label class="flex items-center gap-3 font-semibold">
        <input type="checkbox" class="size-5" checked={visible} disabled={occupe} aria-describedby="compte-photo-note" onChange={() => void changer()} data-testid="account-visible" />
        Montrer ma photo Discord aux membres du clan
      </label>
      {/* Le détail, dont l'identifiant Discord que contient l'adresse de la photo, est sur la page de confidentialité. */}
      <p id="compte-photo-note" class="mt-1 text-sm text-muted">
        Votre photo Discord, à côté de votre nom, pour les membres validés. Son adresse contient votre identifiant Discord. <a class="link" href={`${basePath()}/confidentialite#avec-un-compte`}>Détails</a>
      </p>
      <p class={`mt-1 text-sm ${dit?.probleme ? "text-danger" : ""}`} role="status" aria-live="polite">
        {dit?.texte ?? ""}
      </p>
    </div>
  );
}
