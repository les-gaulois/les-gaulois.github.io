import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { loadGames, loadMembers, loadMeta, loadSessions } from "../../src/lib/data";
import { fmtInt, fmtMinutes, fmtScore } from "../../src/lib/format";
import { groupesDuMat, heuresDuVoyage, partieDuReplay } from "../../src/lib/accueil-voyage";
import { buildHeatmap, groupStats } from "../../src/lib/sessions";

/** L'accueil en grandes scènes (29 décembre 2026) : ses chiffres sont ceux du site, ses scènes se parcourent, et rien ne bouge en pause. */
const aller = (page: Page, id: string) => page.evaluate((i) => document.getElementById(i)!.scrollIntoView({ behavior: "instant" }), id);
const sansErreur = (page: Page): string[] => {
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.text().startsWith("Accueil :")) erreurs.push(m.text());
  });
  return erreurs;
};

test("le haut de l'accueil : la scène ou son image, le titre lisible et les deux boutons", async ({ page }) => {
  const erreurs = sansErreur(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les Gaulois");
  // Avec une carte graphique, la scène est dessinée ; sans, son image prend sa place.
  await expect(page.locator("#charge.prete, #charge.sans3d")).toBeVisible();
  if (await page.locator("#charge.sans3d").count()) {
    const image = page.locator("#charge .ac-repli img");
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  const haut = page.locator("#charge");
  for (const nom of ["Jouer à Mon Gaulois", "Jouer à OpenFront"]) if (await haut.getByRole("link", { name: nom }).count()) await expect(haut.getByRole("link", { name: nom })).toBeInViewport({ ratio: 1 });
  await expect(haut.getByRole("link", { name: "Rejoindre le Discord" })).toBeInViewport({ ratio: 1 });
  expect(erreurs).toEqual([]);
});

test("l'armée du haut de l'accueil ne porte que des pseudos publics, et ses fichiers se chargent", async ({ page, request }) => {
  await page.goto("/");
  const { donnees, planche } = await page.locator("#charge").evaluate((e) => ({ ...(e as HTMLElement).dataset }));
  const armee = (await (await request.get(donnees!)).json()) as { gens: { n: string; anonyme?: 1 }[] };
  expect((await request.get(planche!)).headers()["content-type"]).toContain("image/webp");
  const publics = new Set((loadMembers()?.members ?? []).map((m) => m.username));
  expect(armee.gens.length).toBeGreaterThan(0);
  expect(armee.gens.filter((g) => !g.anonyme && !publics.has(g.n))).toEqual([]);
});

test("« Tout OpenFront, vu par le clan » : une scène à la fois, une étape y mène, et chacune ouvre sa page", async ({ page }) => {
  const erreurs = sansErreur(page);
  await page.goto("/");
  await aller(page, "voyage");
  const etapes = page.getByRole("group", { name: "Aller à une scène" }).getByRole("button");
  const scenes = page.locator(".ac-sc");
  await expect(etapes).toHaveCount(await scenes.count());
  // Une scène sans données n'est pas dans la page.
  const heures = heuresDuVoyage(buildHeatmap(loadSessions(), loadMeta().sessions.coveredUntil));
  await expect(page.locator('[data-scene="quand"]')).toHaveCount(heures.length > 0 ? 1 : 0);
  await etapes.nth(1).click();
  await expect(etapes.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(scenes.nth(1)).toBeVisible();
  await expect(scenes.nth(0)).toBeHidden();
  await expect(page.locator('[data-scene="replay"] a.ac-leg')).toHaveAttribute("href", "/revoir");
  for (const scene of ["replay", "victoire"]) await expect(page.locator(`[data-scene="${scene}"] .ac-credit a`)).toHaveText("© OpenFront and Contributors");
  for (const [scene, href] of [["quand", "/activite"], ["rivaux", "/rivaux"], ["records", "/records"], ["utiles", "/utiles"]] as const) {
    const lien = page.locator(`[data-scene="${scene}"] a`);
    if ((await lien.count()) > 0) await expect(lien).toHaveAttribute("href", href);
  }
  expect(erreurs).toEqual([]);
});

test("« Plus on est de Gaulois » dit les vraies parts de victoires", async ({ page }) => {
  const groupes = groupesDuMat(groupStats(loadSessions()));
  await page.goto("/");
  if (groupes.length < 2) return expect(page.locator("#venir")).toHaveCount(0);
  await aller(page, "venir");
  await expect(page.locator("#venir[data-vif]")).toBeVisible();
  for (const g of [groupes[0]!, groupes.at(-1)!]) {
    const bouton = page.locator("#venir").getByRole("button", { name: g.bouton, exact: true });
    await bouton.click();
    await expect(bouton).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#venir [data-dit]:visible")).toHaveText(`${Math.round(g.taux)} % de victoires ${g.mot}, sur ${fmtInt(g.parties)} parties`);
  }
});

test("avec « réduire les animations », les scènes se lisent à la suite et aucune vidéo ne joue", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await aller(page, "voyage");
  await expect(page.locator("#voyage[data-plat]")).toBeVisible();
  for (const scene of await page.locator(".ac-sc").all()) await expect(scene).toBeVisible();
  expect(await page.locator("#voyage video").evaluateAll((l) => l.every((v) => (v as HTMLVideoElement).paused))).toBe(true);
});

test("« Revoir une partie » a le cadre de « Chaque victoire », et ne dit que les vrais chiffres de la partie filmée", async ({ page }) => {
  const erreurs = sansErreur(page);
  await page.goto("/");
  await aller(page, "voyage");
  const cadre = page.getByTestId("accueil-replay");
  const { id } = JSON.parse(readFileSync("public/accueil/voyage/replay.json", "utf8")) as { id: string };
  const partie = partieDuReplay(id, loadSessions(), loadGames());
  expect(partie).not.toBeNull();
  await expect(cadre).toContainText(partie!.carte);
  await expect(cadre).toContainText(`Gaulois sur ${partie!.joueurs}`);
  await expect(cadre).toContainText(`+${fmtScore(partie!.points)}`);
  await expect(cadre).toContainText(fmtMinutes(partie!.secondes));
  await expect(cadre).toContainText("Dans cet extrait");
  // Le bas du cadre reste marine dans les deux thèmes, sinon ses chiffres blancs disparaissent.
  await expect(cadre.locator(".ac-rp-pied")).toHaveCSS("background-color", "rgb(8, 14, 40)");
  await expect(cadre.locator("ol li").first()).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("« Tes grands moments » se dessinent en cases entières, et se disent des exemples", async ({ page }) => {
  await page.goto("/");
  await aller(page, "voyage");
  await page.getByRole("group", { name: "Aller à une scène" }).getByRole("button", { name: "Tes grands moments" }).click();
  const flamme = page.locator(".ac-mo-flamme");
  await expect(flamme.locator("canvas")).toBeVisible();
  await expect(flamme).toContainText("Exemple");
  await expect(page.locator(".ac-mo-robot")).toContainText("Exemple");
  // Chaque case fait un nombre entier de points de l'écran : rien n'est étiré, donc rien n'est flou.
  await expect.poll(() => flamme.locator("canvas").evaluate((c: HTMLCanvasElement) => c.width)).not.toBe(300);
  const echelle = await flamme.locator("canvas").evaluate((c: HTMLCanvasElement) => (parseFloat(c.style.width) * devicePixelRatio) / c.width);
  expect(Math.abs(echelle - Math.round(echelle))).toBeLessThan(0.001);
});

test("la bataille mène aux vocaux ; en pause, les deux se lisent l'une sous l'autre", async ({ page }) => {
  const erreurs = sansErreur(page);
  await page.goto("/");
  await expect(page.locator("#charge.prete, #charge.sans3d")).toBeVisible();
  const ouverture = page.locator(".ac-ouverture");
  test.skip((await ouverture.locator("#vocaux").count()) === 0, "les vocaux demandent la connexion");
  await page.getByRole("button", { name: "Mettre les animations en pause" }).click();
  await expect(ouverture).not.toHaveClass(/suite/);
  await aller(page, "vocaux");
  await expect(page.locator("#vocaux-titre")).toBeInViewport();
  expect(erreurs).toEqual([]);
});

test("chaque clan a sa barre de points, sur l'accueil et au classement", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "les barres ne paraissent que sur un grand écran");
  for (const [adresse, cadre] of [["/", "#course"], ["/classement", ".cl-tableau"]] as const) {
    await page.goto(adresse);
    const pistes = page.locator(`${cadre} tbody .ac-piste > i`);
    expect(await pistes.count(), adresse).toBeGreaterThan(2);
    const [premier, dernier] = [await pistes.first().boundingBox(), await pistes.last().boundingBox()];
    expect(premier!.width, adresse).toBeGreaterThan(dernier!.width);
  }
});
