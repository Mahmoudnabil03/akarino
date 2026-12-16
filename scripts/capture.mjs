import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:3100";
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
try {
  await page.goto(`${baseURL}/login`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "دخول إلى مساحة العمل" }).click();
  await page.waitForURL(/\/today/);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "artifacts/today-desktop.png", fullPage: true });
  await page.goto(`${baseURL}/inventory`, { waitUntil: "networkidle" });
  await page.screenshot({ path: "artifacts/inventory-desktop.png", fullPage: true });
  await page.goto(`${baseURL}/calendar`, { waitUntil: "networkidle" });
  await page.screenshot({ path: "artifacts/calendar-desktop.png", fullPage: true });
  await page.goto(`${baseURL}/ai-studio`, { waitUntil: "networkidle" });
  await page.screenshot({ path: "artifacts/ai-studio-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseURL}/today`, { waitUntil: "networkidle" });
  await page.screenshot({ path: "artifacts/today-mobile.png", fullPage: true });
  console.log(JSON.stringify({ screenshots: 5, consoleErrors: errors }, null, 2));
} finally {
  await browser.close();
}
