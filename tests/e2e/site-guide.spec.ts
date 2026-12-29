// La page Rejoindre, et les adresses des pages retirées (la gazette, le guide du clan, les outils).
import { expect, test, type Locator } from "@playwright/test";
import { hydrated } from "./outils-site";

test("le bloc de jeu en groupe mène au Discord", async ({ page }) => {
  await page.goto("/activite");
  const block = page.getByTestId("group-play");
  await expect(block.getByTestId("group-size").first()).toContainText("Seul sous le tag");
  await expect(block.getByRole("link", { name: "Trouver un groupe sur Discord" })).toHaveAttribute("href", "https://discord.gg/cjUc42T7Y2");
});

test("Rejoindre donne l'argument du jeu en groupe et renvoie vers son détail", async ({ page }) => {
  // Les deux bouts du tableau de Quand jouer : seul sous le tag, et le plus grand groupe.
  await page.goto("/activite");
  const sizes = page.getByTestId("group-play").getByTestId("group-size");
  const rateOf = async (size: Locator) => [await size.locator("span").first().innerText(), await size.locator("span").nth(1).innerText()];
  const expected = [await rateOf(sizes.first()), await rateOf(sizes.last())];

  await page.goto("/rejoindre");
  await expect(page.getByTestId("group-play")).toHaveCount(0);
  const block = page.getByTestId("join-group");
  await expect(block).toContainText("Un lien, pas une preuve");
  await expect(block.getByRole("link")).toHaveAttribute("href", /\/activite$/);
  // Deux chiffres toujours écrits, les mêmes que sur Quand jouer, sous le grand taux du groupe choisi.
  const rates = block.getByTestId("join-rate");
  await expect(rates).toHaveCount(2);
  for (const [i, [, rate]] of expected.entries()) await expect(rates.nth(i).locator("b")).toHaveText(rate!);
  await expect(rates.first()).toContainText("Seul sous le tag");
  await expect(rates.last()).toContainText("À 8 Gaulois ou plus");
  // Un groupe à la fois : chaque Gaulois touché montre la part de victoires de cette taille.
  const grand = block.getByTestId("join-size").filter({ visible: true });
  await hydrated(page);
  await block.getByRole("button").first().click();
  await expect(grand).toHaveCount(1);
  await expect(grand).toContainText(expected[0]![1]!);
  await block.getByRole("button").last().click();
  await expect(grand).toHaveCount(1);
  await expect(grand).toContainText(expected[1]![1]!);
  expect(expected[0]![0]).toBe("Seul sous le tag");
  // Les étapes d'abord : c'est pour elles qu'on vient.
  const [groupe, steps] = await Promise.all([block.boundingBox(), page.getByTestId("join-steps").boundingBox()]);
  expect(steps!.y).toBeLessThan(groupe!.y);
});

// « Calculateur et outils » a été retiré le 12 novembre 2026, à la demande du pilote : ne pas le remettre sans sa demande.
test("le calculateur et les outils sont retirés, et plus rien n'y mène", async ({ page }) => {
  const gone = await page.goto("/outils");
  expect(gone?.status()).toBe(404);
  await page.goto("/");
  await expect(page.locator('a[href*="/outils"]')).toHaveCount(0);
});

// Retirées le 29 décembre 2026, à la demande du pilote (« Supprime les deux ») : ne pas les remettre sans sa demande.
test("la gazette et le guide du clan sont retirés : leurs anciennes adresses mènent ailleurs, et plus rien n'y mène", async ({ page }) => {
  for (const [ancienne, nouvelle] of [["/gazette", /\/classement\/?$/], ["/debuter#chapitre-03-attaque", /\/rejoindre\/?$/]] as const) {
    await page.goto(ancienne);
    await expect(page).toHaveURL(nouvelle);
  }
  for (const path of ["/", "/records", "/rejoindre", "/nouveautes", "/membres"]) {
    await page.goto(path);
    await expect(page.locator('a[href*="/gazette"], a[href*="/debuter"]'), path).toHaveCount(0);
  }
});
