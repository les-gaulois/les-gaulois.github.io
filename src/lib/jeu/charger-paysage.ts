/**
 * Un paysage du jeu rien que pour l'appelant (`public/paysages/`, contrat dans `fonds-du-jeu.ts`) : le même paysage peut ainsi
 * se montrer à deux endroits de la page, à deux tailles. Il ne reste pas dans la liste partagée `window.FONDS`.
 */
import { VERSION_DES_FONDS, estUnFond, type FondDuJeu, type IdDeFond } from "./fonds-du-jeu";

let file: Promise<unknown> = Promise.resolve();

export function chargerUnPaysage(id: IdDeFond, base: string): Promise<FondDuJeu> {
  // L'un après l'autre : le paysage qui vient de se déclarer est bien celui qu'on a demandé.
  const charge = file.then(
    () =>
      new Promise<FondDuJeu>((ok, ko) => {
        const script = document.createElement("script");
        script.src = `${base}/paysages/${id}.js?v=${VERSION_DES_FONDS}`;
        script.onload = () => {
          const liste = window.FONDS ?? [];
          const i = liste.findLastIndex((f) => estUnFond(f) && f.id === id);
          const [f] = i < 0 ? [] : liste.splice(i, 1);
          script.remove();
          if (f && estUnFond(f)) ok(f);
          else ko(new Error(`le paysage ${id} ne s'est pas déclaré`));
        };
        script.onerror = () => ko(new Error(`le paysage ${id} n'a pas pu être chargé`));
        document.head.append(script);
      }),
  );
  file = charge.catch(() => undefined);
  return charge;
}
