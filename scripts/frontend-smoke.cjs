const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { chromium } = require("playwright-core");

const origin = process.env.KANA_PREVIEW_ORIGIN ?? "http://127.0.0.1:5199";
const evidence = process.env.KANA_SMOKE_EVIDENCE;
const route = (page, path) => page.goto(origin + path, { waitUntil: "domcontentloaded" });
const focused = (locator) => locator.evaluate((element) => element === document.activeElement);
const snapshot = async (page, name) => {
  if (evidence) await page.screenshot({ path: evidence + "/after-" + name + ".png", animations: "disabled" });
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.KANA_BROWSER_EXECUTABLE, headless: true });
  try {
    if (evidence) await fs.mkdir(evidence, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US", serviceWorkers: "block" });
    let breakVocabulary = false;
    await ctx.route("**/*", (request) => {
      const url = new URL(request.request().url());
      if (url.origin !== origin) return request.abort("blockedbyclient");
      if (breakVocabulary && /^\/assets\/Vocabulary-[^/]+\.js$/.test(url.pathname)) return request.abort("failed");
      return request.continue();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    await route(page, "/");
    await page.locator(".dashboard-hero").waitFor();
    assert.equal(await page.locator("dialog").count(), 0, "Closed drawer must be removed");
    await page.keyboard.press("Tab");
    assert.equal(await focused(page.locator(".studio-skip-link")), true);
    await page.keyboard.press("Enter");
    assert.equal(await focused(page.locator("#main-content")), true);
    const menu = page.locator(".navbar-hamburger");
    await menu.click();
    const drawer = page.getByRole("dialog");
    await drawer.waitFor();
    assert.equal(await focused(drawer.locator(".drawer-header button")), true);
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      assert.equal(await drawer.evaluate((element) => element.contains(document.activeElement)), true);
    }
    await snapshot(page, "mobile-menu");
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "detached" });
    assert.equal(await focused(menu), true);
    await snapshot(page, "home-390");

    await page.setViewportSize({ width: 768, height: 1024 });
    await route(page, "/?lang=es");
    await page.locator(".dashboard-hero").waitFor();
    await page.waitForFunction(() => document.documentElement.lang === "es");
    await page.waitForFunction(() => document.querySelector(".metric-row").textContent.includes("Precisión"));
    assert.equal(await page.locator(".studio-main").evaluate((node) => node.scrollWidth <= node.clientWidth + 1), true);
    assert.ok(await page.locator(".progress-segment").count() < 300);
    await snapshot(page, "home-es-768");

    await page.setViewportSize({ width: 390, height: 844 });
    await route(page, "/vocabulary?lang=en&q=book");
    await page.locator(".dictionary-entry").first().waitFor();
    const search = page.locator(".dictionary-command input").first();
    assert.equal(await search.inputValue(), "book");
    const filters = page.locator(".filter-toggle");
    await filters.click();
    await page.getByRole("dialog").waitFor();
    await snapshot(page, "vocabulary-filter-390");
    await page.keyboard.press("Escape");
    assert.equal(await focused(filters), true);
    assert.equal(await page.locator("main").count(), 1);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://jp.davidbelesp.com/vocabulary");

    await page.locator(".vocabulary-quiz-fab").click();
    await page.locator(".quiz-choice").first().waitFor();
    await page.locator(".quiz-exit").click();
    await page.waitForURL(origin + "/vocabulary?lang=en&q=book");
    assert.equal(await search.inputValue(), "book");

    await route(page, "/path-that-does-not-exist");
    await page.getByRole("heading", { name: "Page not found" }).waitFor();
    assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, follow");
    await page.locator(".route-load-error").getByRole("link", { name: "Home" }).click();
    await page.waitForURL(origin + "/");

    const broken = await ctx.newPage();
    broken.setDefaultTimeout(10000);
    breakVocabulary = true;
    await route(broken, "/vocabulary");
    const reload = broken.getByRole("button", { name: "Reload application" });
    await reload.waitFor();
    assert.equal(await broken.getByRole("button", { name: "Retry", exact: true }).count(), 0);
    await snapshot(broken, "chunk-recovery");
    breakVocabulary = false;
    await reload.click();
    await broken.locator(".dictionary-entry").first().waitFor();

    await route(page, "/numbers");
    await page.locator(".numbers-mode-card").filter({ hasText: /^Listen/ }).click();
    assert.equal(await page.locator(".quiz-prompt-text").count(), 0);
    await page.getByRole("button", { name: "Show reading" }).click();
    await page.locator('.quiz-prompt-text[lang="ja"]').waitFor();
    await page.locator(".quiz-choice").first().click();
    await page.locator(".quiz-feedback-message").waitFor();
    await page.locator("[data-quiz-advance]").click();
    assert.equal(await page.locator(".quiz-prompt-text").count(), 0);
    await snapshot(page, "numbers-listening-390");

    await route(page, "/stats");
    await page.locator(".progress-hero").waitFor();
    await route(page, "/grammar/foundations/everyday-conversations?part=pointing-things");
    await page.locator(".grammar-reading-heading").waitFor();
    await page.locator(".grammar-part-row").nth(1).click();
    await page.waitForURL(/part=pointing-nouns/);
    assert.equal(await focused(page.locator(".grammar-reading-heading")), true);
    await page.goBack();
    await page.waitForURL(/part=pointing-things/);
    await snapshot(page, "grammar-part-390");

    console.log("Frontend smoke passed: menu, skip link, tablet reflow, URL filters, 404, chunk reload, listening, and lesson navigation");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
