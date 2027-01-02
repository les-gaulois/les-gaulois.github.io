// « Mon Gaulois » (`/village`) vu sans serveur : la porte, l'écran de jeu, la démo des visiteurs.
import { expect, test } from "@playwright/test";
import { portraitDuGaulois } from "../../src/lib/gaulois-site";
import { vitrinePublique } from "../../src/lib/village/vitrine-publique";
import { loadMembers, loadNouveautes } from "../../src/lib/data";
import { NOUVEAUTES_KEY, plaquesDuJeu } from "../../src/lib/nouveautes";

// « Mon Gaulois » sans serveur (le site publié sans PUBLIC_SUPABASE_URL) : la porte fermée, sans vestiaire ni onglets. Le
// Gaulois de départ, la connexion et la forge ne paraissent qu'avec le serveur : ils sont essayés à part, contre
// les vraies fonctions SQL. Le monde du village, retiré le 15 novembre 2026, ne revient pas : ni scène, ni chantier, ni feu.
// L'accessibilité et les largeurs de /village sont contrôlées avec les autres pages (PAGES).
test("« Mon Gaulois » sans serveur garde sa porte fermée, sans le monde du village, avec le bouton pause", async ({ page }) => {
  await page.goto("/village");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon Gaulois");
  await expect(page.getByRole("heading", { level: 2, name: "Votre Gaulois" })).toBeVisible();
  await expect(page.getByTestId("auth-not-open")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByTestId("vestiaire-porte")).toHaveCount(0);
  await expect(page.locator(".monde, .monde-sans-script")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/village-monde/);
  const pause = page.getByRole("button", { name: "Mettre les animations en pause" });
  await expect(pause).toBeVisible();
  await pause.click();
  await expect(page.locator("html")).toHaveClass(/fx-off/);
  await expect(pause).toHaveAttribute("aria-pressed", "true");
});

// « Mon Gaulois » en écran de jeu (21 novembre 2026, maquette validée par le pilote) : plein écran, sans l'en-tête, le menu,
// la rubrique ni le pied de page du site ; à leur place, la barre du jeu (logo dessiné, son, musique, pause, thème, retour au
// site) et une ligne discrète en bas, qui garde les mentions légales, le code source et la mention d'OpenFront. Les images du
// kit en pixels viennent de /village/kit.css, et les chiffres de « Ma carte » de /village/chiffres.json, sans aucun identifiant.
test("« Mon Gaulois » s'ouvre en écran de jeu, avec sa barre, son kit en pixels et sa ligne du bas", async ({ page, request }) => {
  await page.goto("/village");
  await expect(page.locator("html")).toHaveAttribute("data-ecran", "jeu");
  const barre = page.getByTestId("jeu-barre");
  await expect(barre).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon Gaulois");
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(0);
  await expect(page.getByTestId("section-nav")).toHaveCount(0);
  await expect(barre.getByRole("link", { name: "Retour au site" })).toHaveAttribute("href", "/");
  for (const nom of ["Son", "Musique", "Mettre les animations en pause", "Thème sombre"]) await expect(barre.getByRole("button", { name: nom }), nom).toBeVisible();
  // La musique est coupée au départ ; le son, lui, est actif.
  await expect(barre.getByRole("button", { name: "Musique" })).toHaveAttribute("aria-pressed", "false");
  await expect(barre.getByRole("button", { name: "Son" })).toHaveAttribute("aria-pressed", "true");
  // Le thème se change depuis la barre du jeu, comme depuis l'en-tête du site.
  await barre.getByRole("button", { name: "Thème sombre" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "sombre");
  await barre.getByRole("button", { name: "Thème sombre" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-mode", "sombre");
  const pied = page.getByTestId("jeu-pied");
  await expect(pied.getByRole("link", { name: "Mentions légales" })).toHaveAttribute("href", "/mentions-legales");
  await expect(pied).toContainText("© OpenFront and Contributors");
  // Le logo et les boutons sont des images du kit, chargées.
  const logo = await page.locator(".jeu-logo").evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(logo).toMatch(/^url\("data:image\/png;base64,/);
  const kit = await request.get((await page.locator('link[href*="/village/kit.css"]').getAttribute("href")) ?? "");
  expect(kit.ok()).toBe(true);
  expect(await kit.text()).toContain("--jeu-insigne-13:");
  const chiffres = await request.get("/village/chiffres.json");
  expect(chiffres.ok()).toBe(true);
  const json = (await chiffres.json()) as { joueurs: Record<string, unknown> };
  expect(typeof json.joueurs).toBe("object");
  // Aucun identifiant public n'y est écrit.
  const ids = (loadMembers()?.members ?? []).flatMap((m) => (m.publicId ? [m.publicId] : []));
  const texte = JSON.stringify(json);
  expect(ids.filter((id) => texte.includes(`"${id}"`))).toEqual([]);
});

// La vitrine des visiteurs (revue du 18 novembre 2026) : sous la porte, les Gaulois déjà créés, le plus de victoires d'abord,
// chacun menant à sa fiche. Sans Gaulois relevé (un poste sans le cache de l'Action), rien.
test("« Mon Gaulois » montre aux visiteurs les Gaulois déjà créés par les membres", async ({ page }) => {
  const attendus = vitrinePublique(loadMembers()?.members ?? [], (id) => portraitDuGaulois(id) !== null);
  await page.goto("/village");
  if (attendus.length === 0) {
    await expect(page.getByTestId("vitrine-publique")).toHaveCount(0);
    return;
  }
  await expect(page.getByRole("heading", { level: 2, name: "Les Gaulois du clan" })).toBeVisible();
  const cases = page.getByTestId("vitrine-publique-gaulois");
  await expect(cases).toHaveCount(attendus.length);
  await expect(cases.first()).toHaveAttribute("href", `/membres/${encodeURIComponent(attendus[0]!.id)}`);
  await expect(cases.first()).toContainText(attendus[0]!.pseudo);
});

// La démonstration des visiteurs (21 novembre 2026, choix du pilote) : un booster d'essai s'ouvre avec l'animation des
// boosters, sur un tirage d'exemple fait dans le navigateur, sans rien demander au serveur ; puis « Rejoins le clan pour jouer ».
test("« Mon Gaulois » laisse un visiteur ouvrir un booster d'essai, puis l'invite à rejoindre le clan", async ({ page }) => {
  const appels: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/rest/v1/") || r.url().includes("/auth/v1/")) appels.push(r.url());
  });
  await page.goto("/village");
  const demo = page.getByTestId("demo-jeu");
  await expect(demo.getByRole("heading", { level: 2, name: "Essayez un booster" })).toBeVisible();
  await expect(demo.getByRole("heading", { level: 2, name: "Rejoins le clan pour jouer" })).toBeVisible();
  await expect(demo.getByTestId("demo-lien-rejoindre")).toHaveAttribute("href", "/rejoindre");
  await demo.getByTestId("demo-ouvrir").click();
  const fenetre = page.getByTestId("demo-fenetre");
  await expect(fenetre).toBeVisible();
  await fenetre.getByTestId("booster-passer").click();
  await expect(fenetre.getByTestId("demo-tirage")).toBeVisible();
  await expect(fenetre).toContainText("Tirage d'exemple : cet objet n'est ni enregistré ni donné.");
  await expect(fenetre.getByTestId("demo-fenetre-rejoindre")).toHaveAttribute("href", "/rejoindre");
  await fenetre.getByTestId("demo-fermer").click();
  await expect(fenetre).toHaveCount(0);
  expect(appels).toEqual([]);
});

// Un seul appui (1er janvier 2027, demande du pilote : « il faut cliquer deux fois pour ouvrir ») : le paquet se déchire jusqu'au
// bout, et la carte se retourne sans second appui.
test("un booster s'ouvre en un seul appui, sans retourner la carte soi-même", async ({ page }) => {
  await page.goto("/village");
  await page.getByTestId("demo-ouvrir").click();
  const fenetre = page.getByTestId("demo-fenetre");
  // Le résultat ne s'écrit qu'une fois la carte retournée ; la carte, elle, est déjà prête, cachée.
  const resultat = fenetre.getByText("Tirage d'exemple : cet objet n'est ni enregistré ni donné.");
  await expect(resultat).toHaveCount(0);
  // Le paquet respire sans cesse : Playwright n'attend pas qu'il soit immobile.
  await fenetre.getByRole("button", { name: /scellé : l'ouvrir/ }).click({ force: true });
  await expect(resultat).toBeVisible({ timeout: 15_000 });
  await expect(fenetre.getByTestId("demo-tirage")).toBeVisible();
});

// « La boutique » (15 novembre 2026) : sa page est devenue, le même jour, un onglet de « Mon Gaulois », à la demande du
// pilote. L'ancienne adresse y mène, sans aucun appel au serveur ; celle du marché (`#marche`) mène depuis le 29 novembre 2026
// à « Le marché », sa partie à part ; depuis le 30 novembre 2026, la boutique retirée, /boutique mène au marché. Sans serveur,
// la porte fermée de /village : ni onglets, ni bourse, ni rayons, ni marché. Ses écrans connectés sont essayés à part.
test("/boutique et /village#marche mènent au marché de « Mon Gaulois »", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("supabase") || r.url().includes("/rest/v1/")) calls.push(r.url());
  });
  await page.goto("/boutique");
  await expect(page).toHaveURL(/\/village\/?#marche$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon Gaulois");
  await expect(page.getByTestId("auth-not-open")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  for (const id of ["boutique", "bourse", "pochette", "marche"]) await expect(page.getByTestId(id), id).toHaveCount(0);
  // Un écran de jeu depuis le 21 novembre 2026 : la barre du jeu, pas la rubrique du site.
  await expect(page.getByTestId("jeu-barre")).toBeVisible();
  await expect(page.getByTestId("section-nav")).toHaveCount(0);
  // L'ancienne adresse du marché, sur /boutique ou sur /village, garde son ancre : elle ouvre « Le marché ».
  await page.goto("/boutique#marche");
  await expect(page).toHaveURL(/\/village\/?#marche$/);
  // Celle de la pochette des familiers aussi.
  await page.goto("/boutique#familiers");
  await expect(page).toHaveURL(/\/village\/?#familiers$/);
  for (const path of ["/village", "/village#gaulois", "/village#forge", "/village#boutique", "/village#marche", "/village#familiers"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon Gaulois");
    expect(new URL(page.url()).pathname).toMatch(/\/village\/?$/);
  }
  expect(calls).toEqual([]);
});

// La commande /feu du robot Discord lit le grand feu dans /village/monde.json : le site le publie toujours, même sans le
// monde du village à l'écran (15 novembre 2026). Le chantier et le feu y sont un objet, ou null quand il n'y a pas de données.
test("/village/monde.json reste publié pour la commande /feu", async ({ request }) => {
  const reponse = await request.get("/village/monde.json");
  expect(reponse.ok()).toBe(true);
  expect(reponse.headers()["content-type"]).toContain("application/json");
  const etat = (await reponse.json()) as Record<string, unknown>;
  expect(Object.keys(etat).sort()).toEqual(["chantier", "feu", "releve"]);
  if (etat["feu"] !== null) expect(etat["feu"]).toEqual(expect.objectContaining({ niveau: expect.any(Number), points: expect.any(Number) }));
  if (etat["releve"] !== null) expect(Number.isNaN(Date.parse(String(etat["releve"])))).toBe(false);
});

// Les nouveautés du jeu en petites plaques (maquette du 26 décembre 2026) : au hall de « Mon Gaulois », nulle part ailleurs.
test("les nouveautés du jeu paraissent en plaques au retour d'un joueur, et une plaque fermée ne revient pas", async ({ page }) => {
  const plaques = plaquesDuJeu(loadNouveautes());
  expect(plaques.length).toBeGreaterThan(1);
  const vues = page.getByTestId("plaque-nouveaute").filter({ visible: true });
  // Le hall ne paraît qu'avec le serveur : son titre est posé à la main, comme VillageApp.tsx l'écrit.
  const auHall = () => page.evaluate(() => document.querySelector("main")!.insertAdjacentHTML("beforeend", '<h2 id="village-onglet-ma-carte" class="sr-only">Ma carte</h2>'));
  // Première visite : rien n'est nouveau.
  await page.goto("/village");
  await auHall();
  await expect.poll(() => page.evaluate((cle) => localStorage.getItem(cle), NOUVEAUTES_KEY)).not.toBeNull();
  await expect(vues).toHaveCount(0);
  // Au retour, après des mises à jour.
  await page.evaluate((cle) => localStorage.setItem(cle, "2026-01-01/1"), NOUVEAUTES_KEY);
  await page.reload();
  // Hors du hall (visiteur, inscription, chargement), rien.
  await expect(page.getByTestId("plaques-nouveautes")).not.toHaveAttribute("hidden");
  await expect(vues).toHaveCount(0);
  await auHall();
  await expect(vues).toHaveCount(plaques.length);
  // Mesurées une fois arrivées : elles descendent de la barre pendant une seconde.
  await page.locator("[data-plaques]").evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
  // Dans le fil de la page, entre la barre et le jeu : elles ne couvrent ni un bouton du hall, ni la licence d'OpenFront en bas.
  const [barre, bande, jeu, mention] = await Promise.all([".jeu-barre", "[data-plaques]", "#contenu", "[data-mention-licence]"].map((s) => page.locator(s).boundingBox()));
  expect(bande!.y).toBeGreaterThanOrEqual(barre!.y + barre!.height - 1);
  expect(bande!.y + bande!.height).toBeLessThanOrEqual(jeu!.y + 1);
  expect(mention!.y).toBeGreaterThan(jeu!.y);
  for (const plaque of await vues.all()) {
    const b = (await plaque.boundingBox())!;
    expect(b.y >= bande!.y - 1 && b.y + b.height <= bande!.y + bande!.height + 1).toBe(true);
  }
  for (const [i, p] of plaques.entries()) await expect(vues.nth(i).getByRole("link")).toHaveAttribute("href", p.ancre ? `#${p.ancre}` : "/nouveautes");
  // Rien ne déborde, et le héraut est dessiné.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const heraut = await page.locator(".plaques-heraut").evaluate((el) => /url\("(.+)"\)/.exec(getComputedStyle(el).backgroundImage)?.[1] ?? "");
  expect((await page.request.get(heraut)).ok()).toBe(true);
  // Dans une partie du jeu (le bouton « Ma carte » est dans la barre), elles s'effacent.
  await page.evaluate(() => document.getElementById("jeu-vers-hall")?.append(document.createElement("button")));
  await expect(vues).toHaveCount(0);
  await page.evaluate(() => document.getElementById("jeu-vers-hall")?.replaceChildren());
  // Fermée au clavier, elle ne revient pas, et le focus passe à la suivante.
  await vues.first().getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(vues).toHaveCount(plaques.length - 1);
  await expect(vues.first().getByRole("button")).toBeFocused();
  await page.reload();
  await auHall();
  await expect(vues).toHaveCount(plaques.length - 1);
  // Suivre une plaque la range, elle seule ; Échap range le reste.
  await vues.first().getByRole("link").click();
  // Une plaque sans partie à ouvrir mène à la page Nouveautés, qui les marque toutes comme lues : on attend qu'elle l'ait fait.
  const restent = plaques[1]!.ancre ? plaques.length - 2 : 0;
  if (!plaques[1]!.ancre) {
    await page.waitForURL("**/nouveautes*");
    await expect.poll(() => page.evaluate((cle) => localStorage.getItem(cle), NOUVEAUTES_KEY)).not.toBe("2026-01-01/1");
  }
  await page.goto("/village");
  await auHall();
  await expect(vues).toHaveCount(restent);
  if (restent > 0) {
    await vues.first().getByRole("button").focus();
    await page.keyboard.press("Escape");
  }
  await expect(vues).toHaveCount(0);
  await page.reload();
  await auHall();
  await expect(vues).toHaveCount(0);
  // Et sur le reste du site, rien.
  await page.goto("/");
  await expect(page.getByTestId("plaques-nouveautes")).toHaveCount(0);
});
