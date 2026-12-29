/** Des cases de couleur peintes telles quelles dans une toile, que la feuille de style agrandit sans flou. */
export function peindre(toile: HTMLCanvasElement | null, largeur: number, hauteur: number, cases: readonly (string | null)[]): void {
  const contexte = toile?.getContext("2d");
  if (!contexte) return;
  const image = contexte.createImageData(largeur, hauteur);
  cases.forEach((couleur, i) => {
    if (!couleur) return;
    image.data[i * 4] = parseInt(couleur.slice(1, 3), 16);
    image.data[i * 4 + 1] = parseInt(couleur.slice(3, 5), 16);
    image.data[i * 4 + 2] = parseInt(couleur.slice(5, 7), 16);
    image.data[i * 4 + 3] = 255;
  });
  contexte.putImageData(image, 0, 0);
}
