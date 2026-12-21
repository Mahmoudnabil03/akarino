// Temporary end-to-end smoke test for the lead/chat assignment flow.
// Run against `npm run dev` on port 3000, then delete this file.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const BASE = "http://localhost:3000";
const STORE = "C:/Users/mahmo/Desktop/akarino/data/local-store.json";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Dev-server hiccups (compilation, cache compaction) can delay client JS.
// Wait for network idle plus a React hydration marker before interacting.
async function waitForHydration(page) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => {
    const el = document.querySelector("input, button");
    return Boolean(el && Object.keys(el).some((key) => key.startsWith("__react")));
  }, { timeout: 25000 }).catch(() => {});
  await sleep(400);
}

async function openPage(page, url) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await waitForHydration(page);
      return;
    } catch (error) {
      if (attempt > 5) throw error;
      await sleep(2000);
    }
  }
}

async function login(browser, email, password) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  for (let attempt = 0; ; attempt++) {
    await openPage(page, `${BASE}/login`);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click('button[type="submit"]', { timeout: 10000 }).catch(() => {});
    try {
      await page.waitForURL("**/today", { timeout: 20000 });
      return { context, page };
    } catch {
      const alert = page.locator('[role="alert"]');
      if (await alert.count() > 0) throw new Error(`login error shown: ${await alert.first().innerText()}`);
      if (attempt > 4) throw new Error("login did not navigate to /today after retries");
      await sleep(1500);
    }
  }
}

// Clicks that must produce a DOM effect; retries through hydration hiccups.
async function clickUntil(page, selector, effectSelector, error = "effect not observed") {
  for (let attempt = 0; ; attempt++) {
    await page.click(selector, { timeout: 10000 }).catch(() => {});
    try {
      await page.waitForSelector(effectSelector, { state: "visible", timeout: 8000 });
      return;
    } catch {
      if (attempt > 4) throw new Error(error);
      await waitForHydration(page);
    }
  }
}

// Clicks the confirm button and waits until the store reflects the assignment.
// The confirm modal closes once the action runs, so success is observed in data, not DOM.
async function confirmAssignment(page, storePredicate, describe) {
  for (let attempt = 0; ; attempt++) {
    await page.click('button:has-text("تأكيد الإسناد")', { timeout: 10000 }).catch(() => {});
    try {
      await waitForStoreCondition(storePredicate, describe, 10000);
      return;
    } catch {
      if (attempt > 3) throw new Error(`assignment not saved: ${describe}`);
      const modalStillOpen = (await page.locator('[role="dialog"]').count()) > 0;
      if (!modalStillOpen) throw new Error(`confirmation modal closed but store unchanged: ${describe}`);
      await waitForHydration(page);
    }
  }
}

async function inboxCount(page) {
  await openPage(page, `${BASE}/inbox`);
  await page.waitForSelector("aside div.overflow-y-auto", { timeout: 60000 });
  await sleep(600);
  return page.locator("aside div.overflow-y-auto > button").count();
}

function readStore() {
  return JSON.parse(readFileSync(STORE, "utf8"));
}

async function waitForStoreCondition(predicate, describe, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate(readStore())) return true;
    await sleep(750);
  }
  throw new Error(`store condition timed out: ${describe}`);
}

const browser = await chromium.launch();
try {
  // 1) Sales agent: an unassigned (webhook-style) conversation is invisible; only assigned ones show.
  {
    const { context, page } = await login(browser, "youssef@akarino.demo", "demo1234");
    const count = await inboxCount(page);
    check("agent sees only assigned conversations (unassigned conv-mai hidden)", count === 1, `count=${count} expected=1`);
    const controls = await page.locator('button:has-text("إسناد مسؤول"), button:has-text("إعادة الإسناد"), button:has-text("إلغاء الإسناد")').count();
    check("agent sees no assignment controls", controls === 0, `controls=${controls}`);
    await context.close();
  }

  // 2) Admin: sees everything including the unassigned conversation, with the waiting badge.
  {
    const { context, page } = await login(browser, "admin@akarino.demo", "demo1234");
    const count = await inboxCount(page);
    check("admin sees all conversations", count === 5, `count=${count} expected=5`);
    const badges = await page.locator("aside span", { hasText: "بانتظار الإسناد" }).count();
    check("unassigned chat shows 'waiting for assignment' badge", badges >= 1, `badges=${badges}`);

    // 3) Admin assigns the unassigned conversation to an agent (dropdown + confirm step).
    await openPage(page, `${BASE}/inbox?conversation=conv-mai`);
    await clickUntil(page, 'header button:has-text("إسناد مسؤول")', '[role="menuitem"]', "assign dropdown did not open");
    await clickUntil(page, '[role="menuitem"]:has-text("يوسف")', 'button:has-text("تأكيد الإسناد")', "confirm modal did not open");
    await confirmAssignment(page, (store) => store.conversations.find((c) => c.id === "conv-mai")?.assigneeId === "user-youssef", "conv-mai assigned to youssef");
    const store = readStore();
    const conv = store.conversations.find((c) => c.id === "conv-mai");
    check("store: conv-mai assigned to youssef", conv?.assigneeId === "user-youssef", `assigneeId=${conv?.assigneeId}`);
    check("store: assignedBy + assignedAt recorded", conv?.assignedBy === "user-ahmed" && Boolean(conv?.assignedAt), `by=${conv?.assignedBy} at=${conv?.assignedAt}`);
    check("store: assignment history recorded", (conv?.assignmentHistory?.length ?? 0) >= 1, `history=${conv?.assignmentHistory?.length}`);
    const lead = store.leads.find((l) => l.id === "lead-mai");
    check("store: linked lead assigned too", lead?.assigneeId === "user-youssef", `leadAssignee=${lead?.assigneeId}`);
    const notif = store.notifications.find((n) => n.userId === "user-youssef" && String(n.title).includes("محادثة"));
    check("assigned agent received a notification", Boolean(notif), notif ? notif.title : "none");
    await context.close();
  }

  // 4) The agent now sees the conversation that was just assigned to them.
  {
    const { context, page } = await login(browser, "youssef@akarino.demo", "demo1234");
    const count = await inboxCount(page);
    check("agent sees the newly assigned conversation", count === 2, `count=${count} expected=2`);
    await context.close();
  }

  // 5) Admin reassigns an existing conversation; ownership moves from the old owner to the new one.
  {
    const { context, page } = await login(browser, "admin@akarino.demo", "demo1234");
    await openPage(page, `${BASE}/inbox?conversation=conv-omar`);
    await clickUntil(page, 'header button:has-text("إعادة الإسناد")', '[role="menuitem"]', "reassign dropdown did not open");
    await clickUntil(page, '[role="menuitem"]:has-text("مريم")', 'button:has-text("تأكيد الإسناد")', "confirm modal did not open");
    await confirmAssignment(page, (store) => store.conversations.find((c) => c.id === "conv-omar")?.assigneeId === "user-mariam", "conv-omar assigned to mariam");
    await context.close();
  }
  {
    const { context, page } = await login(browser, "mariam@akarino.demo", "demo1234");
    const count = await inboxCount(page);
    check("new owner (mariam) sees the reassigned conversation", count === 3, `count=${count} expected=3`);
    await context.close();
  }
  {
    const { context, page } = await login(browser, "sara@akarino.demo", "demo1234");
    const count = await inboxCount(page);
    check("old owner (sara, manager) no longer sees it", count === 0, `count=${count} expected=0`);
    await context.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
