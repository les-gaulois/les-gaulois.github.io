/**
 * L'escalier des paliers (page Membres, maquette validée par le pilote le 29 décembre 2026) : une marche de pierre par rangée
 * de Gaulois, dessinée case par case sous eux. Un palier nombreux ne montre d'abord que sa première rangée (deux sur
 * téléphone) ; sans script, tout le monde est là, sans la pierre.
 */
export {};
const escalier = document.querySelector<HTMLElement>("[data-escalier]");
if (escalier) poser(escalier);

function poser(racine: HTMLElement): void {
  const toile = racine.querySelector("canvas")!;
  const ouverts = new Set<Element>();
  const petit = (): boolean => racine.clientWidth < 760;
  let largeur = 0;

  /** Cache ce qui dépasse la première rangée de chaque palier replié. */
  const replier = (): void => {
    for (const palier of racine.querySelectorAll<HTMLElement>("[data-replie]")) {
      const gens = [...palier.querySelectorAll<HTMLElement>(".mb-marcheur")];
      const bouton = palier.querySelector("button")!;
      for (const g of gens) g.hidden = false;
      bouton.hidden = true;
      if (ouverts.has(palier)) continue;
      // Le pied de chacun, pas sa tête : les Gaulois n'ont pas tous la même hauteur.
      const pied = (g: HTMLElement): number => g.offsetTop + g.offsetHeight;
      const rangees = [...new Set(gens.map(pied))].slice(0, petit() ? 2 : 1);
      const caches = gens.filter((g) => !rangees.includes(pied(g)));
      for (const g of caches) g.hidden = true;
      bouton.hidden = caches.length === 0;
      bouton.textContent = caches.length > 1 ? `Voir les ${caches.length} autres` : "Voir le dernier";
    }
  };

  const batir = (): void => {
    const cadre = toile.getBoundingClientRect();
    const x = toile.getContext("2d");
    if (!x || cadre.width < 2) return;
    const tel = petit();
    const Q = tel ? 3 : 4;
    const W = (toile.width = Math.ceil(cadre.width / Q));
    const H = (toile.height = Math.ceil(cadre.height / Q));
    let graine = 11;
    const al = (): number => (graine = (graine * 16807) % 2147483647) / 2147483647;
    const p = (a: number, b: number, l: number, h: number, c: string): void => {
      x.fillStyle = c;
      x.fillRect(Math.round(a), Math.round(b), Math.round(l), Math.round(h));
    };
    // Une marche par rangée de plaques, toujours plus large que celle d'au-dessus.
    const rangees = new Map<number, { gauche: number; droite: number }>();
    for (const plaque of racine.querySelectorAll<HTMLElement>(".mb-plaque")) {
      const r = plaque.getBoundingClientRect();
      if (r.width === 0) continue;
      const g = plaque.parentElement!.getBoundingClientRect();
      const haut = [...rangees.keys()].find((h) => Math.abs(h - r.top) < 6) ?? r.top;
      const deja = rangees.get(haut);
      rangees.set(haut, { gauche: Math.min(deja?.gauche ?? Infinity, g.left), droite: Math.max(deja?.droite ?? 0, g.right) });
    }
    for (const f of racine.querySelectorAll<HTMLElement>(".mb-fanion")) {
      const r = f.getBoundingClientRect();
      const proche = [...rangees].find(([h]) => h >= r.top && h - r.top < r.height + 40);
      if (proche) proche[1].gauche = Math.min(proche[1].gauche, r.left);
    }
    const centre = cadre.left + cadre.width / 2;
    let large = 0;
    const marches = [...rangees]
      .sort((a, b) => a[0] - b[0])
      .map(([haut, r]) => {
        const demi = Math.max(centre - r.gauche, r.droite - centre);
        large = Math.min(W - 6, Math.max(large + (tel ? 5 : 14), (2 * demi) / Q + (tel ? 6 : 20)));
        return [Math.round((haut - cadre.top) / Q) - 3, Math.round(large / 2)] as const;
      });
    const T = (c: readonly number[], k: number): string => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.floor(v * k)))).join()})`;
    const PIERRE = [171, 158, 134];
    const MOUSSE = [134, 150, 112];
    const HERBES = ["#3f7a35", "#58993f", "#7fbb4c"];
    const herbe = (): string => HERBES[Math.floor(al() * 3)]!;
    marches.forEach(([y, demi], i) => {
      const bas = marches[i + 1]?.[0] ?? H - 6;
      const g0 = Math.round(W / 2) - demi;
      const L = demi * 2;
      p(g0 - 1, y - 4, L + 2, bas - y + 5, "#1b1a2b");
      for (let Y = y + 1; Y < bas; ) {
        const h = Math.min(bas - Y, 7 + Math.floor(al() * 3));
        for (let X = g0; X < g0 + L; ) {
          const w = Math.min(g0 + L - X, 10 + Math.floor(al() * 16));
          const o = (X - g0 + w / 2) / L;
          const k = (0.88 + al() * 0.2) * (o < 0.05 ? 1.12 : 1 - Math.max(0, o - 0.6) * 0.5) * (1 - Math.min(0.34, (Y - y) / 170));
          const m = al() < 0.12 ? MOUSSE : PIERRE;
          p(X, Y, w, h, T(m, k * 0.62));
          p(X, Y, w - 1, h - 1, T(m, k));
          p(X, Y, w - 1, 1, T(m, k * 1.16));
          p(X, Y, 1, h - 1, T(m, k * 1.1));
          if (al() < 0.35) p(X + 2 + al() * (w - 5), Y + 2 + al() * (h - 4), 2, 1, T(m, k * 0.78));
          X += w;
        }
        Y += h;
      }
      p(g0, y + 1, L, 3, "#14132455");
      p(g0 - 3, y - 5, L + 6, 7, "#1b1a2b");
      p(g0 - 1, y - 5, L + 2, 2, T(PIERRE, 1.3));
      p(g0 - 2, y - 3, L + 4, 2, T(PIERRE, 1.48));
      p(g0 - 2, y - 1, L + 4, 2, T(PIERRE, 0.92));
      for (let X = g0 + 8; X < g0 + L - 4; X += 14 + al() * 20) p(X, y - 3, 1, 4, T(PIERRE, 0.7));
      for (let n = 0; n < L / 9; n++) {
        const u = al() * al() * L * 0.2;
        const X = al() < 0.5 ? g0 - 1 + u : g0 + L - 1 - u;
        const h = 2 + Math.floor(al() * 4);
        p(X, y - 3 - h, 1, h, herbe());
        p(X + 1, y - 2 - h / 2, 1, h / 2, herbe());
      }
      for (const droite of [false, true]) {
        if (al() >= 0.72) continue;
        for (let n = 0; n < 6; n++) {
          const X = droite ? g0 + L - 2 - n * 2 : g0 + n * 2;
          const h = Math.floor((3 + al() * 13) * (1 - n / 8));
          for (let j = 0; j < h; j++) p(X + (j % 4 < 2 ? 0 : 1), y + j, j % 3 ? 1 : 2, 1, HERBES[(j + n) % 3]!);
        }
      }
    });
    p(0, H - 7, W, 7, "#477c36");
    for (let X = 0; X < W; X += 2) {
      const h = 1 + Math.floor(al() * 4);
      p(X, H - 7 - h, 1, h + 1, herbe());
    }
  };
  const refaire = (): void => {
    largeur = racine.clientWidth;
    replier();
    batir();
  };
  racine.addEventListener("click", (e) => {
    const bouton = (e.target as Element).closest("button");
    const palier = bouton?.closest<HTMLElement>("[data-replie]");
    if (!palier) return;
    const cache = palier.querySelector<HTMLElement>(".mb-marcheur[hidden]");
    ouverts.add(palier);
    refaire();
    cache?.querySelector("a")?.focus({ preventScroll: true });
  });
  refaire();
  new ResizeObserver(() => (Math.abs(racine.clientWidth - largeur) > 2 ? refaire() : batir())).observe(racine);
  void document.fonts.ready.then(refaire);
}
