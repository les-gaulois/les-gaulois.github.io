import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const PAGES = ["/", "/parties", "/classement", "/rivaux", "/progression", "/records", "/utiles", "/membres", "/liste", "/village", "/carte", "/activite", "/rejoindre"];

/** La page d'essai (GAL_ESSAI=1 à la construction) porte un bloc coloré : depuis le retrait de la gazette, le 29 décembre 2026, aucune page publiée n'en a qui soit toujours là. */
async function ouvrirLeBloc(page: Page, waitUntil: "load" | "commit" = "load") {
  const reponse = await page.goto("/essai/cartes", { waitUntil });
  test.skip(reponse === null || reponse.status() === 404, "La page d'essai n'est pas construite : GAL_ESSAI=1 npm run build.");
}

/** Couleur franche de la case sous un point. Les vagues ambiantes, plus pâles, ne comptent pas. */
const tileAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      const canvas = document.getElementById("fx-territory") as HTMLCanvasElement;
      const dpr = canvas.width / canvas.clientWidth;
      const cx = (Math.floor(px! / 28) + 0.5) * 28;
      const cy = (Math.floor(py! / 28) + 0.5) * 28;
      const [r, , b, a] = canvas.getContext("2d")!.getImageData(cx * dpr, cy * dpr, 1, 1).data;
      if (a! < 60) return null;
      return r! > b! ? "red" : "blue";
    },
    [x, y],
  );

/** Surveille une case à chaque image : une vague ne peut pas passer entre deux contrôles. */
const seesTile = (page: Page, x: number, y: number, color: "blue" | "red") =>
  page.evaluate(
    ({ x, y, color }) =>
      new Promise<boolean>((resolve) => {
        const canvas = document.getElementById("fx-territory") as HTMLCanvasElement;
        const ctx = canvas.getContext("2d")!;
        const dpr = canvas.width / canvas.clientWidth;
        const cx = (Math.floor(x / 28) + 0.5) * 28 * dpr;
        const cy = (Math.floor(y / 28) + 0.5) * 28 * dpr;
        const begin = performance.now();
        const check = () => {
          const [r, , b, a] = ctx.getImageData(cx, cy, 1, 1).data;
          if (a! >= 60 && (r! > b! ? "red" : "blue") === color) return resolve(true);
          if (performance.now() - begin > 2500) return resolve(false);
          requestAnimationFrame(check);
        };
        check();
      }),
    { x, y, color },
  );

/** Amène un élément au centre de l'écran sans défilement animé : le test ne vise pas une page en mouvement. */
const centerOnScreen = (locator: Locator) =>
  locator.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

/**
 * Surveille à chaque image si un élément reçoit une animation lancée par le script.
 * À démarrer avant le clic : ces animations sont si brèves qu'un contrôle après coup peut les manquer.
 */
const seesScriptAnimation = (locator: Locator) =>
  locator.evaluate(
    (el) =>
      new Promise<boolean>((resolve) => {
        const begin = performance.now();
        const check = () => {
          const found = el.getAnimations().some((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition));
          if (found) return resolve(true);
          if (performance.now() - begin > 4000) return resolve(false);
          requestAnimationFrame(check);
        };
        check();
      }),
  );

/** Surveille à chaque image si un chiffre clé se lève (`.fx-count-in`, une animation CSS du vrai chiffre). */
const seesCountIn = (locator: Locator) =>
  locator.evaluate(
    (el) =>
      new Promise<boolean>((resolve) => {
        const begin = performance.now();
        const check = () => {
          if (el.classList.contains("fx-count-in") && el.getAnimations().some((a) => a instanceof CSSAnimation)) return resolve(true);
          if (performance.now() - begin > 3000) return resolve(false);
          requestAnimationFrame(check);
        };
        check();
      }),
  );

/**
 * Ce qu'on lit dans chaque chiffre clé de l'accueil (`data-count`) à 100, 300 et 700 ms après l'arrivée du premier à l'écran,
 * et combien de fois leur texte a changé depuis la fin du chargement. `horsEcran` : le premier n'était pas à l'écran au départ.
 */
const readCountsWhileEntering = (page: Page) =>
  page.evaluate(async () => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-count]")];
    let changes = 0;
    const observer = new MutationObserver((list) => (changes += list.length));
    for (const el of els) observer.observe(el, { childList: true, characterData: true, subtree: true });
    const offScreen = (els[0]?.getBoundingClientRect().top ?? 0) > innerHeight;
    els[0]?.scrollIntoView({ block: "center", behavior: "instant" });
    const begin = performance.now();
    const readings: { at: number; texts: string[]; lifting: number }[] = [];
    for (const at of [100, 300, 700]) {
      await new Promise((r) => setTimeout(r, Math.max(0, at - (performance.now() - begin))));
      readings.push({ at, texts: els.map((el) => el.textContent?.trim() ?? ""), lifting: els.filter((el) => el.getAnimations().length > 0).length });
    }
    observer.disconnect();
    return { offScreen, readings, changes };
  });

/** Attend que tous les blocs à l'écran soient entièrement révélés, graphiques sans case compris : avant, une case peut ne pas réagir au survol. */
const blocksSettled = (page: Page) =>
  page.waitForFunction(
    () =>
      ![...document.querySelectorAll<HTMLElement>(".stage, main .card, main .fx-block")].some((el) => {
        const r = el.getBoundingClientRect();
        const onScreen = r.width > 0 && r.top < window.innerHeight * 0.9 && r.bottom > 0;
        return onScreen && (el.classList.contains("fx-hidden") || el.style.clipPath !== "");
      }),
  );

/** Attend que les composants interactifs de la page aient démarré. */
const hydrated = (page: Page) => page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));

/** Nombre de pixels franchement colorés sur la grille. */
const strongPixels = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.getElementById("fx-territory") as HTMLCanvasElement;
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! >= 60) count++;
    return count;
  });

/** Retient si le dernier clic droit a gardé le menu habituel du navigateur. */
const watchContextMenu = (page: Page) =>
  page.evaluate(() => {
    window.addEventListener("contextmenu", (e) => {
      (window as unknown as { __prevented: boolean }).__prevented = e.defaultPrevented;
    });
  });
const menuPrevented = (page: Page) => page.evaluate(() => (window as unknown as { __prevented?: boolean }).__prevented);

const pauseButton = (page: Page) => page.getByRole("button", { name: "Mettre les animations en pause" });

/** Fait défiler toute la page, comme un visiteur, puis revient en haut. */
const scrollThrough = (page: Page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 350) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  });

// Un point du fond de page, à gauche du contenu, à cette largeur d'écran.
const BACKGROUND = { x: 20, y: 500 };

test.describe("à la souris", () => {
  let errors: string[] = [];

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "La souris est testée sur desktop.");
    errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });

  test.afterEach(() => {
    expect(errors, "aucune erreur JavaScript").toEqual([]);
  });

  // L'accueil a sa propre conquête, sur toute la page : les vagues se regardent sur une page au fond libre.
  test("le clic gauche lance une vague bleue", async ({ page }) => {
    await page.goto("/rejoindre");
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y);
    const [here, further] = await Promise.all([
      seesTile(page, BACKGROUND.x, BACKGROUND.y, "blue"),
      seesTile(page, BACKGROUND.x, BACKGROUND.y + 170, "blue"),
    ]);
    expect(here).toBe(true);
    expect(further).toBe(true);
  });

  test("le clic droit sur le fond lance une vague rouge, sans menu", async ({ page }) => {
    await page.goto("/rejoindre");
    await watchContextMenu(page);
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y, { button: "right" });
    const [here, further] = await Promise.all([
      seesTile(page, BACKGROUND.x, BACKGROUND.y, "red"),
      seesTile(page, BACKGROUND.x, BACKGROUND.y + 170, "red"),
    ]);
    expect(here).toBe(true);
    expect(further).toBe(true);
    expect(await menuPrevented(page)).toBe(true);
  });

  test("sur la page rouge de l'encadrement, le rouge mène et le bleu répond", async ({ page }) => {
    await page.goto("/direction");
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y);
    expect(await seesTile(page, BACKGROUND.x, BACKGROUND.y + 170, "red")).toBe(true);
    await page.goto("/direction");
    await watchContextMenu(page);
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y, { button: "right" });
    expect(await seesTile(page, BACKGROUND.x, BACKGROUND.y + 170, "blue")).toBe(true);
    expect(await menuPrevented(page)).toBe(true);
  });

  test("une recherche tapée avant le démarrage de la page est prise en compte", async ({ page }) => {
    await page.route("**/_astro/*LeaderboardTable*", async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    await page.goto("/classement", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Rechercher un clan").fill("zzzzzz");
    await expect(page.getByText("Aucun clan ne correspond")).toBeVisible({ timeout: 5000 });
  });

  test("le clic droit garde son menu sur un lien, avec Maj et sur du texte sélectionné", async ({ page }) => {
    await watchContextMenu(page);

    await page.getByRole("link", { name: "Classement", exact: true }).first().click({ button: "right" });
    expect(await menuPrevented(page)).toBe(false);

    await page.keyboard.down("Shift");
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y, { button: "right" });
    await page.keyboard.up("Shift");
    expect(await menuPrevented(page)).toBe(false);
    expect(await tileAt(page, BACKGROUND.x, BACKGROUND.y)).not.toBe("red");

    // Le titre de l'accueil est un étendard dessiné : un titre écrit de la même page
    const heading = page.locator("#course h2");
    await heading.selectText();
    await heading.click({ button: "right" });
    expect(await menuPrevented(page)).toBe(false);
  });

  test("le clic dans un champ ne lance pas de vague", async ({ page }) => {
    await page.goto("/classement");
    await hydrated(page);
    await page.getByLabel("Rechercher un clan").click();
    await page.waitForTimeout(300);
    expect(await strongPixels(page)).toBeLessThan(20000);
  });

  test("le déplacement allume les cases sur son passage", async ({ page }) => {
    const lit = () =>
      page.evaluate(() => {
        const canvas = document.getElementById("fx-territory") as HTMLCanvasElement;
        const data = canvas.getContext("2d")!.getImageData(0, 300, 200, 200).data;
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]! > 40) count++;
        return count;
      });
    await page.mouse.move(10, 350);
    await page.mouse.move(40, 400, { steps: 8 });
    await expect.poll(lit, { timeout: 1000 }).toBeGreaterThan(500);
  });

  test("les blocs s'inclinent sans s'allumer, puis tout revient", async ({ page }) => {
    await ouvrirLeBloc(page);
    await page.waitForLoadState("networkidle");
    const stage = page.locator(".stage-blue");
    await centerOnScreen(stage);
    await blocksSettled(page);
    const box = (await stage.boundingBox())!;
    // Le curseur va dans la partie visible du bloc, sous l'en-tête.
    await page.mouse.move(box.x + box.width * 0.85, Math.max(box.y + box.height * 0.2, 140), { steps: 4 });
    await expect.poll(() => stage.evaluate((el: HTMLElement) => el.style.transform)).toContain("perspective");
    expect(await stage.evaluate((el: HTMLElement) => el.style.getPropertyValue("--spot"))).toBe("1");
    // Plus de surbrillance depuis le 13 novembre 2026 (remarque transmise par le pilote) : ni halo dessiné sous le curseur,
    // ni frontière tricolore qui fait le tour du bloc.
    expect(await stage.evaluate((el) => getComputedStyle(el).backgroundImage)).not.toContain("radial-gradient");
    expect(await stage.evaluate((el) => getComputedStyle(el, "::before").animationName)).toBe("none");
    expect(await stage.evaluate((el) => getComputedStyle(el, "::before").opacity)).toBe("0");

    await page.mouse.move(4, 4);
    await expect.poll(() => stage.evaluate((el: HTMLElement) => el.style.transform), { timeout: 3000 }).toBe("");
    expect(await stage.evaluate((el: HTMLElement) => el.style.getPropertyValue("--spot"))).toBe("");
  });

  test("une onde traverse le bloc cliqué", async ({ page }) => {
    await ouvrirLeBloc(page);
    await page.waitForLoadState("networkidle");
    const stage = page.locator(".stage-blue");
    await centerOnScreen(stage);
    await blocksSettled(page);
    const box = (await stage.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const painted = () =>
      page.evaluate(
        ([x, y]) => {
          const canvas = document.getElementById("fx-sparks") as HTMLCanvasElement;
          const dpr = canvas.width / canvas.clientWidth;
          const data = canvas.getContext("2d")!.getImageData(x! * dpr, y! * dpr, 300, 60).data;
          let count = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) count++;
          return count;
        },
        [box.x + box.width / 2 - 150, box.y + box.height / 2],
      );
    await expect.poll(painted, { timeout: 1000 }).toBeGreaterThan(1000);
  });

  test("les blocs apparaissent en fondu, sans découpe case par case", async ({ page }) => {
    // « Ma place » servait d'exemple jusqu'au 29 décembre 2026. L'accueil en scènes n'a plus de bloc en fondu : on lui en pose un.
    await page.route("/", async (route) => {
      const reponse = await route.fetch();
      const html = await reponse.text();
      expect(html).toContain("</main>");
      await route.fulfill({ response: reponse, body: html.replace("</main>", '<section class="stage" data-testid="bloc-en-fondu" style="height:300px">Un bloc</section></main>') });
    });
    await page.goto("/");
    const stage = page.getByTestId("bloc-en-fondu");
    await expect(stage).toHaveClass(/fx-hidden/);
    // Avant le 8 novembre 2026, des cases recouvraient le bloc à son apparition : plus aucune découpe ne doit passer.
    const sawClip = stage.evaluate(
      (el: HTMLElement) =>
        new Promise<boolean>((resolve) => {
          const observer = new MutationObserver(() => {
            if (el.style.clipPath !== "") {
              observer.disconnect();
              resolve(true);
            }
          });
          observer.observe(el, { attributes: true, attributeFilter: ["style"] });
          setTimeout(() => {
            observer.disconnect();
            resolve(false);
          }, 2500);
        }),
    );
    await centerOnScreen(stage);
    await expect(stage).toHaveClass(/fx-in/);
    await expect(stage).not.toHaveClass(/fx-hidden/);
    await expect(stage).toHaveCSS("opacity", "1");
    expect(await sawClip).toBe(false);
  });

  test("les chiffres clés entrent déjà à la valeur collectée, en se levant doucement", async ({ page }) => {
    const value = page.locator("#course [data-count]").nth(2);
    const expected = await value.getAttribute("data-count");
    expect((await value.textContent())?.replace(/\D/g, "")).toBe(expected);
    // L'entrée se joue quand le chiffre arrive à l'écran : s'il y était dès le chargement, elle est déjà passée.
    const offScreen = (await value.boundingBox())!.y > page.viewportSize()!.height;
    const lifted = seesCountIn(value);
    await centerOnScreen(value);
    const sawLift = await lifted;
    if (offScreen) expect(sawLift).toBe(true);
    expect((await value.textContent())?.replace(/\D/g, "")).toBe(expected);
  });

  test("la barre de progression suit le défilement", async ({ page }) => {
    const bar = page.locator("#fx-progress");
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await expect
      .poll(() => bar.evaluate((el: HTMLElement) => Number(el.style.transform.match(/scaleX\(([\d.]+)\)/)?.[1] ?? 0)))
      .toBeGreaterThan(0.95);
  });

  test("le graphique suit le curseur et rejoue son animation à chaque période", async ({ page }) => {
    await page.goto("/progression");
    await hydrated(page);
    const bars = page.getByTestId("barre");
    await expect(bars).toHaveCount(30);
    await centerOnScreen(bars.nth(15));
    const box = (await page.locator("[data-graphique] svg").boundingBox())!;
    const label = page.getByTestId("chart-label");
    await expect(label).toBeHidden();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
    await expect(label).toBeVisible();
    await expect(label).toContainText(/\d+ victoires?/);
    await expect(label).toContainText(/\d+ défaites?/);
    await page.mouse.move(4, 4);
    await expect(label).toBeHidden();

    // Les barres repoussent : elles sont recréées à chaque changement de période.
    const avant = await bars.first().elementHandle();
    await page.getByRole("button", { name: "7 jours" }).click();
    await expect(bars).toHaveCount(7);
    expect(await bars.first().evaluate((el, old) => el !== old, avant)).toBe(true);
  });

  test("le Gaulois monte sur la montagne au jour visé, au clavier comme à la souris", async ({ page }) => {
    await page.goto("/progression");
    await hydrated(page);
    const jours = page.getByRole("slider", { name: "Score du clan, jour après jour" });
    const bulle = page.locator(".pr-bulle");
    await jours.focus();
    await page.keyboard.press("Home");
    const premier = await bulle.textContent();
    await expect(jours).toHaveAttribute("aria-valuetext", /points/);
    await page.keyboard.press("End");
    await expect(bulle).not.toHaveText(premier ?? "");
    // Le rang : une autre mesure, la même montagne.
    await page.getByRole("group", { name: "Mesure de la montagne" }).getByRole("button", { name: /^Rang/ }).click();
    await expect(bulle).toContainText("au classement");
  });

  test("changer de période écrit aussitôt le nouveau chiffre, qui se lève doucement sans défiler", async ({ page }) => {
    await page.goto("/progression");
    await hydrated(page);
    const value = page.getByTestId("summary-Parties");
    await centerOnScreen(value);
    // Chaque texte que prend le chiffre, image après image, pendant une seconde et demie : l'ancien, puis le nouveau, rien entre.
    const texts = value.evaluate(
      (el) =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          const begin = performance.now();
          const check = () => {
            const text = el.textContent ?? "";
            if (seen.at(-1) !== text) seen.push(text);
            if (performance.now() - begin > 1500) return resolve(seen);
            requestAnimationFrame(check);
          };
          check();
        }),
    );
    const lifted = seesCountIn(value);
    await page.getByRole("button", { name: "7 jours" }).click();
    expect(await lifted).toBe(true);
    const seen = await texts;
    expect(seen).toHaveLength(2);
    expect(Number(seen[1]!.replace(/\D/g, ""))).toBeLessThan(Number(seen[0]!.replace(/\D/g, "")));
    // Un seul texte : celui qu'on voit est celui que lisent les lecteurs d'écran.
    await expect(value.locator(".sr-only")).toHaveCount(0);
  });

  test("la heatmap réagit : réticule, infobulle et onde au clic", async ({ page }) => {
    await page.goto("/activite");
    await page.waitForLoadState("networkidle");
    const table = page.getByTestId("heatmap");
    const cell = table.locator("td[data-tip]").nth(100);
    await centerOnScreen(cell);
    await blocksSettled(page);
    await cell.hover();

    const tip = page.locator("#fx-tip");
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText((await cell.getAttribute("data-tip")) ?? "");
    await expect(table).toHaveClass(/fx-crosshair/);
    // Un jour : 24 cases et son en-tête. Une heure : 7 cases et son en-tête.
    expect(await table.locator(".fx-cross").count()).toBeGreaterThanOrEqual(32);

    const wave = seesScriptAnimation(table.locator("td[data-tip]").nth(3));
    await cell.click();
    expect(await wave).toBe(true);

    await page.mouse.move(4, 4);
    await expect(tip).toBeHidden();
    await expect(table).not.toHaveClass(/fx-crosshair/);
    expect(await table.locator(".fx-cross").count()).toBe(0);
  });

  test("les barres des groupes et des créneaux ont la longueur de leur chiffre", async ({ page }) => {
    await page.goto("/activite");
    const groupes = await page.getByTestId("group-size").evaluateAll((list) => list.map((li) => [Number((li as HTMLElement).style.getPropertyValue("--v")) * 100, li.textContent ?? ""] as const));
    expect(groupes.length).toBeGreaterThan(2);
    for (const [v, texte] of groupes) expect(Math.abs(v - Number.parseFloat(/([\d]+,\d)\s*%/.exec(texte)![1]!.replace(",", "."))), texte).toBeLessThan(0.1);
    const creneaux = await page.getByTestId("best-slot").evaluateAll((list) => list.map((li) => [Number.parseFloat(li.querySelector<HTMLElement>(".meter > i")!.style.getPropertyValue("--v")), Number(/(\d+) parties/.exec(li.textContent ?? "")![1])] as const));
    for (const [v, parties] of creneaux) expect(v).toBeCloseTo((parties / Math.max(...creneaux.map(([, n]) => n))) * 100, 1);
  });

  test("trier les membres fait glisser leurs cartes", async ({ page }) => {
    await page.goto("/liste");
    await expect(page.getByTestId("member-card").first()).toBeVisible();
    // Les trente premiers sont dans la page construite : le tri attend la liste entière, qui ouvre alors la recherche.
    await expect(page.locator("#member-search")).toBeEnabled();
    await page.waitForTimeout(800);
    // Trier par parties garde en grande partie les mêmes lignes : elles changent seulement de place.
    const glided = page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const begin = performance.now();
          const check = () => {
            const found = [...document.querySelectorAll("li[data-key]")].some((row) =>
              row.getAnimations().some((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)),
            );
            if (found) return resolve(true);
            if (performance.now() - begin > 4000) return resolve(false);
            requestAnimationFrame(check);
          };
          check();
        }),
    );
    await page.getByRole("button", { name: "Parties", exact: true }).click();
    expect(await glided).toBe(true);
  });

  test("le bouton pause arrête tout, et le choix est conservé", async ({ page }) => {
    await page.goto("/rejoindre");
    await page.waitForLoadState("networkidle");
    await pauseButton(page).click();
    await expect(page.locator("html")).toHaveClass(/fx-off/);
    await expect(pauseButton(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#fx-territory")).toBeHidden();
    await expect(page.locator("#fx-progress")).toBeHidden();
    // Rejoindre : le défilé des étapes s'arrête, et le Gaulois est tout de suite en couleurs.
    await expect(page.locator("[data-toi]")).toHaveAttribute("data-pret", "");
    await expect(page.locator(".fx-hidden")).toHaveCount(0);
    await expect(page.locator(".fx-count-wait, .fx-count-in")).toHaveCount(0);

    await watchContextMenu(page);
    await page.mouse.click(BACKGROUND.x, BACKGROUND.y, { button: "right" });
    expect(await menuPrevented(page)).toBe(false);

    await page.goto("/activite");
    await expect(page.locator("html")).toHaveClass(/fx-off/);
    await expect(page.locator(".fx-hidden")).toHaveCount(0);
    await expect(page.locator("[data-testid=heatmap] td[title]").first()).toBeAttached();

    await pauseButton(page).click();
    await expect(page.locator("html")).not.toHaveClass(/fx-off/);
    await expect(page.locator("#fx-territory")).toBeVisible();
  });

  for (const path of PAGES) {
    test(`accessibilité WCAG AA avec les effets : ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await scrollThrough(page);
      await page.waitForTimeout(1500);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ; ")}`)).toEqual([]);
    });
  }
});

// La garantie la plus importante : un effet ne doit jamais laisser de contenu masqué.
for (const path of PAGES) {
  test(`tous les blocs finissent visibles : ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await scrollThrough(page);
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            // Les chiffres clés aussi : hors de l'écran, ils attendent transparents leur entrée.
            [...document.querySelectorAll<HTMLElement>(".stage, main .card, main .fx-block, [data-count]")]
              .filter((el) => el.getBoundingClientRect().width > 0)
              .filter((el) => getComputedStyle(el).opacity !== "1" || el.style.clipPath !== "")
              .map((el) => el.className),
          ),
        { timeout: 2500 },
      )
      .toEqual([]);
    expect(errors).toEqual([]);
    await expect(page.locator("html")).not.toHaveClass(/fx-entree/);
  });
}

test("si le script échoue, les blocs s'affichent quand même", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Testé une seule fois.");
  await page.route("**/_astro/*script*", (route) => route.abort());
  await ouvrirLeBloc(page);
  await expect(page.locator("html")).toHaveClass(/fx-entree/);
  // Un bloc sans entrée à lui entre par le fondu de la page, sans script.
  const bloc = page.locator(".stage-blue");
  await expect(bloc).toHaveCSS("animation-name", "fx-entree");
  await expect(bloc).toHaveCSS("opacity", "1", { timeout: 1000 });
});

/** Note, image par image, tout bloc à l'écran qui repasse sous la moitié de son opacité après avoir été visible. */
const suivreLesClignotements = (page: Page) =>
  page.addInitScript(() => {
    const vus = new Map<Element, number>();
    const notes: string[] = [];
    (window as unknown as { __clignotements: string[] }).__clignotements = notes;
    const image = () => {
      for (const el of document.querySelectorAll(".stage, main .card, main .fx-block, main h1")) {
        const r = el.getBoundingClientRect();
        if (!(r.width > 0 && r.top < innerHeight && r.bottom > 0)) continue;
        const o = Number(getComputedStyle(el).opacity);
        const avant = vus.get(el) ?? 0;
        if (avant > 0.9 && o < 0.5) notes.push(`${el.tagName.toLowerCase()}.${el.className}`);
        vus.set(el, Math.max(avant, o));
      }
      if (performance.now() < 9000) requestAnimationFrame(image);
    };
    requestAnimationFrame(image);
  });
const clignotements = (page: Page) => page.evaluate(() => [...new Set((window as unknown as { __clignotements: string[] }).__clignotements)]);

// Juste après une publication, le cache de GitHub Pages est vide : les scripts arrivent 2 à 4 s après la page (mesuré le
// 23 novembre 2026). Les blocs entrent pourtant dès le premier affichage, sans les attendre, et ce qui est déjà sous les
// yeux à l'arrivée du script ne disparaît pas pour revenir : ni bloc, ni titre redécoupé mot à mot.
test("les blocs n'attendent pas un script lent, et ne disparaissent pas à son arrivée", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Testé une seule fois.");
  await suivreLesClignotements(page);
  await page.route("**/_astro/*.js", async (route) => {
    await new Promise((fin) => setTimeout(fin, 3000));
    await route.continue().catch(() => undefined);
  });
  // Assez haut pour que le bloc soit à l'écran : plus bas, il attendrait son tour, caché, ce qui est voulu.
  await page.setViewportSize({ width: 1280, height: 2600 });
  await ouvrirLeBloc(page, "commit");
  const bloc = page.locator(".stage-blue");
  await expect(bloc).toHaveCSS("opacity", "1", { timeout: 1500 });
  await expect(page.locator("html")).not.toHaveClass(/fx-ready/);
  await expect(page.locator("html")).toHaveClass(/fx-ready/, { timeout: 15_000 });
  await page.waitForTimeout(1200);
  await expect(page.locator("html")).not.toHaveClass(/fx-entree/);
  await expect(bloc).toHaveCSS("opacity", "1");
  await expect(page.locator("main h1 .fx-word")).toHaveCount(0);
  expect(await clignotements(page)).toEqual([]);
});

for (const path of PAGES) {
  test(`aucun bloc à l'écran ne disparaît pour revenir : ${path}`, async ({ page }) => {
    await suivreLesClignotements(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200);
    expect(await clignotements(page)).toEqual([]);
  });
}

test("au toucher, une pression lance une vague et aucun effet de survol n'apparaît", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Le toucher est testé sur mobile.");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.touchscreen.tap(8, 300);
  expect(await seesTile(page, 8, 300, "blue")).toBe(true);
});

test("avec « réduire les animations », aucun effet n'est lancé", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#fx-territory")).toHaveCount(0);
  await expect(page.locator("#fx-progress")).toHaveCount(0);
  await expect(page.locator("[data-fx-toggle]")).toBeHidden();
  await expect(page.locator(".fx-hidden")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/fx-entree/);
  await watchContextMenu(page);
  await page.mouse.click(BACKGROUND.x, BACKGROUND.y, { button: "right" });
  expect(await menuPrevented(page)).toBe(false);
  // Sur Rejoindre, le défilé des étapes ne tourne pas : le Gaulois est tout de suite en couleurs, et le reste.
  await page.goto("/rejoindre");
  await expect(page.locator("[data-toi]")).toHaveAttribute("data-pret", "");
  await page.waitForTimeout(3500);
  await expect(page.locator("[data-toi]")).toHaveAttribute("data-pret", "");
});

// Une animation ne change jamais une valeur. Jusqu'au 14 novembre 2026, les chiffres clés de l'accueil montaient de zéro :
// « 1 497,47 » à 300 ms pour un score de 2 397,86, et un onglet ouvert en arrière-plan restait figé sur un chiffre faux.
for (const [mode, reducedMotion] of [
  ["avec les effets", "no-preference"],
  ["avec « réduire les animations »", "reduce"],
] as const) {
  test(`un chiffre clé de l'accueil est déjà sa valeur finale à 100, 300 et 700 ms après son apparition, ${mode}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    // La valeur finale : le texte écrit au build, dans la page telle que le serveur l'envoie.
    const html = await (await page.request.get("/")).text();
    const finals = [...html.matchAll(/<strong\b[^>]*\sdata-count="[^"]*"[^>]*>([^<]*)<\/strong>/g)].map((m) => (m[1] ?? "").replace(/\D/g, ""));
    expect(finals.length).toBeGreaterThan(0);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const { offScreen, readings, changes } = await readCountsWhileEntering(page);
    for (const r of readings) expect(r.texts.map((t) => t.replace(/\D/g, "")), `à ${r.at} ms`).toEqual(finals);
    expect(changes, "le texte d'un chiffre clé n'est jamais réécrit").toBe(0);
    // Avec les effets, l'entrée reste animée (le vrai chiffre se lève) ; sans eux, rien ne bouge.
    if (reducedMotion === "reduce") expect(readings.map((r) => r.lifting)).toEqual([0, 0, 0]);
    else if (offScreen) expect(readings[0]!.lifting).toBeGreaterThan(0);
  });
}

test("avec la pause, un chiffre clé ne se lève pas et garde sa valeur", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gal-fx", "off"));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).toHaveClass(/fx-off/);
  const { readings, changes } = await readCountsWhileEntering(page);
  expect(readings.map((r) => r.lifting)).toEqual([0, 0, 0]);
  expect(changes).toBe(0);
  // Ni attente transparente hors de l'écran, ni entrée : le chiffre est là, tel quel.
  await expect(page.locator(".fx-count-wait, .fx-count-in")).toHaveCount(0);
  await expect(page.locator("#course [data-count]").nth(1)).toHaveCSS("opacity", "1");
});

test("sans JavaScript, tout le contenu reste visible", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("#course [data-count]")).toHaveCount(3);
  await expect(page.locator("#course").getByTestId("data-status")).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-fx-toggle]")).toBeHidden();
  await expect(page.locator("#fx-territory")).toHaveCount(0);
  // Le titre écrit, et toutes les scènes à la suite.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const scene of await page.locator(".ac-sc").all()) await expect(scene).toBeVisible();
  // Rejoindre se lit en entier : les étapes et les deux taux.
  await page.goto("/rejoindre");
  await expect(page.getByTestId("join-steps").locator("li")).toHaveCount(4);
  await expect(page.getByTestId("join-rate").last()).toBeVisible();
  await context.close();
});
