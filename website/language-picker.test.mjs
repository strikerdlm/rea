// Optional browser check after preparing the language editions.
// CHROMIUM_PATH=/path/to/chromium node --test website/language-picker.test.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright-core";

const site = join(import.meta.dirname, "_site");
const host = "https://example.invalid";

test("the language disclosure keeps focus visible and releases it on exit", async (t) => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  t.after(() => browser.close());
  for (const { route, key } of [
    { route: "/faq/", key: "ArrowRight" },
    { route: "/ar/faq/", key: "ArrowLeft" },
  ]) {
    await t.test(route, async (context) => {
      const page = await browser.newPage({
        locale: "es-ES",
        reducedMotion: "reduce",
        viewport: { width: 640, height: 320 },
      });
      context.after(() => page.close());
      await page.route("**/*", (request) => {
        const { origin, pathname } = new URL(request.request().url());
        const file = join(
          site,
          pathname,
          pathname.endsWith("/") ? "index.html" : "",
        );
        return origin === host && existsSync(file)
          ? request.fulfill({ path: file })
          : request.abort();
      });
      await page.goto(host + route + "#install");
      const picker = page.locator(".language-picker");
      const summary = picker.locator("summary");
      const links = picker.locator("a[data-language]");
      const focused = () =>
        picker.evaluate((el) =>
          document.activeElement === el.querySelector("summary")
            ? "summary"
            : document.activeElement.dataset.language,
        );
      const code = (index) => links.nth(index).getAttribute("data-language");
      await page.locator("[data-theme-toggle]:visible").waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await summary.press("Enter");
      await links.last().focus();
      await page.keyboard.press("Tab");
      assert.equal(
        await picker.evaluate((el) => el.open),
        false,
        "Tab outside closes the disclosure",
      );

      await summary.press("ArrowDown");
      assert.equal(
        await focused(),
        await picker
          .locator("[aria-current=true]")
          .getAttribute("data-language"),
      );
      await page.keyboard.press("Home");
      await page.keyboard.press(key);
      assert.equal(await focused(), await code(1));
      await page.keyboard.press("ArrowDown");
      assert.equal(await focused(), await code(3));
      await page.keyboard.press("End");
      assert.equal(await focused(), await code(-1));
      assert.ok(
        await links.last().evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return el.contains(
            document.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            ),
          );
        }),
        "the last language is not covered by the language offer",
      );
      await page.keyboard.press("Escape");
      assert.equal(await focused(), "summary");
      assert.equal(await picker.evaluate((el) => el.open), false);
      await summary.press("Space");
      await picker.locator('[data-language="es"]').click();
      await page.waitForURL(host + "/es/faq/#install");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("rea-language")),
        "es",
      );
    });
  }
});
