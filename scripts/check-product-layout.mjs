import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Run against a local demo server with BASE_URL set if needed.
const browser = await chromium.launch({ headless: true });
const output = join(tmpdir(), "akarino-layout-check");
await mkdir(output, { recursive: true });
try {
  const page = await browser.newPage();
  await page.goto(process.env.BASE_URL || "http://localhost:3000");
  await page.goto(new URL("/login", page.url()).toString());
  await page.getByRole("button", { name: "دخول إلى مساحة العمل" }).click({ timeout: 20000 });
  await page.waitForURL("**/today");
  for (const language of process.env.CHECK_KEYBOARD_ONLY ? [] : ["ar", "en"]) {
    if (language === "en") {
      await page.getByRole("button", { name: /English|الإنجليزية|EN/i }).first().click();
      await page.waitForFunction(() => document.documentElement.lang === "en");
    }
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["inventory", "inbox", "today"]) {
        await page.goto(new URL(`/${route}`, page.url()).toString());
        const ready = { inventory: ".inventory-table", inbox: "#message-scroll", today: "[data-testid=development-news]" };
        await page.locator(ready[route]).waitFor({ state: "attached" });
        await page.screenshot({ path: join(output, `${language}-${width}-${route}.png`), fullPage: true, animations: "disabled", style: "nextjs-portal { display: none !important; }" });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        console.log(language, width, route, overflow ? "page overflow" : "no page overflow");
        if (overflow) throw new Error(`Page overflow: ${language} ${width} ${route}`);
      }
    }
  }
  await page.goto(new URL("/inventory", page.url()).toString());
  await page.locator(".inventory-table").waitFor({ state: "attached" });
  await page.getByRole("button", { name: /Add listing|إضافة وحدة/ }).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  console.log(output);
} finally { await browser.close(); }
