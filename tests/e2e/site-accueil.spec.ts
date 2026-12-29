// L'accueil et les nouveautés du site.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { clan } from "../../config/clan";
import { accueilFacts, accueilImageAlt, accueilRanking } from "../../src/lib/accueil-image";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { loadTerritoryReadings, loadHistory, loadMembers, loadMemberWeeks, loadMeta, loadNouveautes, loadSessions } from "../../src/lib/data";
import { fmtInt, fmtRank, fmtScore } from "../../src/lib/format";
import type { LeaderboardEntry } from "../../src/lib/schemas";
import { withOfficialRanks } from "../../src/lib/stats";
import { gazetteEditions } from "../../src/lib/gazette";
import { headlineCount, isForPlayers, newsDays, newsMarker, NOUVEAUTES_KEY, splitDays } from "../../src/lib/nouveautes";
import { lb, hydrated } from "./outils-site";

test("l'accueil n'affiche que des données collectées", async ({ page }) => {
  await page.goto("/");
  // Sans annonce ni événement, le bloc n'existe pas : un visiteur n'a rien à y lire.
  const news = [...JSON.parse(readFileSync("content/announcements.json", "utf8")), ...JSON.parse(readFileSync("content/events.json", "utf8"))];
  if (news.length === 0) await expect(page.getByTestId("news-board")).toHaveCount(0);
  // L'accueil résume et renvoie : la carte, les dernières parties et les créneaux ont leur page, il ne les recopie pas.
  await expect(page.getByRole("heading", { name: /pixels sur la carte|parties en 14 jours|quand jouer|quand le clan joue/i })).toHaveCount(0);

  const clans = withOfficialRanks(lb.clans as LeaderboardEntry[]);
  const me = clans.find((c) => c.clanTag === clan.tag);
  const above = clans[(me?.rank ?? 2) - 2];
  const below = clans[me?.rank ?? 0];
  // Les écarts avec les voisins ont leur page (le classement, Nos rivaux) : l'accueil y renvoie sans les recopier.
  await expect(page.getByTestId("home-race")).toHaveCount(0);
  const ranking = page.locator("#course");
  for (const near of [above, below]) {
    if (me && near) await expect(ranking).not.toContainText(fmtScore(Math.abs(near.weightedWins - me.weightedWins)));
  }
  // Le rang, les points et les huit premiers clans : ceux de l'API, tels quels.
  if (me) await expect(ranking.getByRole("heading", { level: 2 })).toHaveText(`${fmtRank(me.rank)} clan d'OpenFront`);
  const lignes = ranking.getByTestId("course-clan");
  const attendus = clans.slice(0, 8);
  await expect(lignes).toHaveCount(attendus.length + (me && me.rank > 8 ? 1 : 0));
  for (const [i, c] of attendus.entries()) {
    await expect(lignes.nth(i).getByRole("rowheader")).toHaveText(c.clanTag);
    await expect(lignes.nth(i)).toContainText(fmtInt(Math.round(c.weightedWins)));
  }
  await expect(ranking.getByRole("link", { name: "Voir tout le classement" })).toHaveAttribute("href", /\/classement$/);
  // Retirés le 22 novembre 2026, à la demande du pilote : les portes de la Carte et du village, la semaine et l'appel à rejoindre.
  for (const id of ["home-week", "home-map", "home-village", "home-join", "home-booster", "home-parcours"]) await expect(page.getByTestId(id)).toHaveCount(0);
});

test("« Ma place dans le clan » n'est plus sur l'accueil, le pseudo qu'elle retenait est effacé, et la date du relevé suit le classement", async ({ page }) => {
  // Retirée le 29 décembre 2026, à la demande du pilote, avec « Depuis votre dernière visite ».
  await page.addInitScript(() => {
    if (sessionStorage.getItem("pose")) return;
    sessionStorage.setItem("pose", "1");
    localStorage.setItem("gal-moi", "un-membre");
    localStorage.setItem("gal-moi-visite", "{}");
  });
  const listes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/data/members.json")) listes.push(r.url());
  });
  await page.goto("/");
  await hydrated(page);
  await expect(page.getByRole("heading", { name: /ma place dans le clan|dernière visite/i })).toHaveCount(0);
  await expect(page.getByLabel("Votre pseudo dans le jeu")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => [localStorage.getItem("gal-moi"), localStorage.getItem("gal-moi-visite")])).toEqual([null, null]);
  await expect(page.locator("#course").getByTestId("data-status")).toContainText(/Sur 90 jours, au .+ · Dernière mise à jour : .+, heure de Paris\./);
  expect(listes).toEqual([]);
});

test("un lien vers l'accueil montre le rang du clan et le podium de la semaine, dessinés à la construction", async ({ page, request }) => {
  const meta = loadMeta();
  const latest = gazetteEditions({ sessions: loadSessions(), history: loadHistory(), territory: loadTerritoryReadings(), weekTops: loadMemberWeeks().tops, members: loadMembers(), archiveStart: clan.archiveStart, completeThrough: meta.sessions.completeThrough })[0] ?? null;
  const facts = accueilFacts(accueilRanking(lb, clan.tag), latest);
  // Un pseudo du podium que les polices du site ne savent pas écrire fait garder l'image du site, comme le veut le script.
  const fonts = new GazetteFonts(process.cwd());
  const drawable = (name: string) => {
    try {
      fonts.width(name, "strong", 27);
      return true;
    } catch {
      return false;
    }
  };
  await page.goto("/");
  const og = page.locator('meta[property="og:image"]');
  if (!facts || !(facts.podium?.players ?? []).every((p) => drawable(p.username))) {
    await expect(og).toHaveAttribute("content", /\/generated\/og\.jpg$/);
    return;
  }
  // L'adresse change avec l'image : Discord ne peut pas garder l'ancienne.
  await expect(og).toHaveAttribute("content", /\/generated\/accueil\.png\?v=[0-9a-f]{12}$/);
  const url = new URL((await og.getAttribute("content"))!);
  const image = await request.get(`${url.pathname}${url.search}`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", accueilImageAlt(facts, clan.tag, clan.name));
});

test.describe("les nouveautés du site", () => {
  const entries = loadNouveautes();
  const marker = newsMarker(entries);
  /** Les points allumés : sur le bouton Menu, ou dans le menu ouvert. */
  const litDots = (page: Page) => page.locator("[data-nouveautes-dot]").filter({ visible: true });

  test("la page trie les mises à jour pour les joueurs, replie les retouches et les jours anciens, et tait celles de l'équipe", async ({ page }) => {
    await page.goto("/nouveautes");
    const items = page.getByTestId("nouveautes-entry");
    const days = newsDays(entries);
    const { shown, folded } = splitDays(days);
    // D'abord, seules les entrées à lire des premiers jours : ni retouche, ni jour ancien.
    await expect(items.filter({ visible: true })).toHaveCount(shown.reduce((n, d) => n + headlineCount(d), 0));
    if (folded.length > 0) await page.getByTestId("nouveautes-older").locator("> summary").click();
    const shownOrder = days.flatMap((d) => d.entries);
    expect(shownOrder.length).toBe(entries.filter(isForPlayers).length);
    await expect(items).toHaveCount(shownOrder.length);
    for (const staff of entries.filter((e) => !isForPlayers(e)).slice(0, 3)) await expect(page.getByRole("heading", { level: 3, name: staff.title, exact: true })).toHaveCount(0);
    // Le pli d'une journée ouvre ses retouches.
    const firstMinor = page.getByTestId("nouveautes-minor").first();
    if ((await firstMinor.count()) > 0) {
      await expect(firstMinor.getByTestId("nouveautes-entry").first()).toBeHidden();
      await firstMinor.locator("summary").click();
      await expect(firstMinor.getByTestId("nouveautes-entry").first()).toBeVisible();
    }
    // Les autres plis s'ouvrent d'un coup : un titre replié n'a pas de rôle à lire.
    await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>("[data-testid=nouveautes-minor]").forEach((d) => (d.open = true)));
    for (const [i, e] of shownOrder.entries()) {
      const item = items.nth(i);
      await expect(item.getByRole("heading", { level: 3 })).toHaveText(e.title);
      await expect(item).toContainText(e.body);
      if (e.link) await expect(item.getByRole("link", { name: e.link.label })).toHaveAttribute("href", e.link.href);
    }
  });

  test("un point signale une mise à jour parue depuis le dernier passage, et s'éteint une fois vue", async ({ page }) => {
    // Première visite : rien n'est nouveau pour le visiteur. La marque est retenue, sans point.
    await page.goto("/");
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), NOUVEAUTES_KEY)).toBe(marker);
    await expect(litDots(page)).toHaveCount(0);
    // Comme si la dernière mise à jour vue était plus ancienne.
    await page.evaluate((key) => localStorage.setItem(key, "2026-01-01/1"), NOUVEAUTES_KEY);
    await page.reload();
    await expect(litDots(page)).toHaveCount(1);
    // Le bouton Menu garde son nom ; le point allumé lui donne une description.
    const bouton = page.getByRole("button", { name: "Ouvrir le menu" });
    await expect(bouton).toHaveAccessibleDescription("Du nouveau sur le site depuis votre dernier passage");
    await bouton.click();
    const link = page.getByTestId("nouveautes-menu-link");
    await expect(link).toHaveAccessibleName("Nouveautés : du nouveau depuis votre dernier passage");
    await link.click();
    await expect(page).toHaveURL(/\/nouveautes$/);
    await expect(litDots(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), NOUVEAUTES_KEY)).toBe(marker);
    // Vues une fois, elles ne rallument plus le point.
    await page.goto("/membres");
    await expect(litDots(page)).toHaveCount(0);
  });

  test("sans stockage dans le navigateur, aucun point et aucune erreur", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get: () => { throw new Error("stockage refusé"); } });
    });
    for (const path of ["/", "/nouveautes"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(litDots(page)).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
});

test("sans stockage dans le navigateur, l'accueil marche quand même", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get: () => { throw new Error("stockage refusé"); } });
  });
  await page.goto("/");
  await hydrated(page);
  await expect(page.locator("#course").getByRole("heading", { level: 2 })).toBeVisible();
  expect(errors).toEqual([]);
});
