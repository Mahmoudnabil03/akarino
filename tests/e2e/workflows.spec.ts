import { test, expect, type Page } from "@playwright/test";

async function login(page: Page) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "دخول إلى مساحة العمل" }).click();
  await expect(page).toHaveURL(/\/today/);
}

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => { await login(page); });

test("Arabic operations dashboard loads with supervised work", async ({ page }) => {
  await expect(page.getByRole("heading", { name: /أحمد/ })).toBeVisible();
  await expect(page.getByText("طابور المراجعة", { exact: true })).toBeVisible();
  await expect(page.getByText("الوضع تحت الإشراف", { exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("simulator → Arabic draft → edit → simulated send → proposed lesson", async ({ page }) => {
  await page.goto("/inbox?simulator=true");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.locator("#sim-text").fill("عايز شقة للإيجار في التجمع ٣ غرف وميزانيتي ٣٥ ألف");
  await page.getByRole("button", { name: "إرسال إلى صندوق الوارد" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("مسودة الوكيل", { exact: true })).toBeVisible();
  const editor = page.locator("textarea[id^='draft-']");
  await editor.fill("تمام يا فندم، الشقة المتاحة في التجمع ٣ غرف والإيجار ٣٢ ألف جنيه شهريًا حسب السجل. تحب نحدد معاينة؟");
  await page.getByRole("button", { name: "تعديل وإرسال" }).click();
  await expect(page.getByText("تم اعتماد الرد وإرساله عبر المحاكي.", { exact: true })).toBeVisible();
  await expect(page.getByText("تحب نحدد معاينة؟", { exact: false }).last()).toBeVisible();
  await page.goto("/ai-studio");
  await page.getByRole("tab", { name: "المعرفة والدروس" }).click();
  await expect(page.getByText("تصحيح مقترح: PROPERTY_SEARCH", { exact: true })).toBeVisible();
});

test("new incoming message invalidates the older pending draft", async ({ page }) => {
  await page.goto("/inbox?simulator=true");
  await page.locator("#sim-text").fill("عايز شقة للايجار");
  await page.getByRole("button", { name: "إرسال إلى صندوق الوارد" }).click();
  await expect(page.getByText("مسودة الوكيل", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "رد العميل" }).click();
  await page.locator("#sim-text").fill("في التجمع ٣ غرف وميزانيتي ٣٥ ألف");
  await page.getByRole("button", { name: "إرسال إلى صندوق الوارد" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("مسودة الوكيل", { exact: true })).toBeVisible();
  await expect(page.locator("#message-scroll").getByText("في التجمع ٣ غرف وميزانيتي ٣٥ ألف", { exact: true })).toBeVisible();
  await page.goto("/review?status=stale");
  await expect(page.locator("main .badge").getByText("قديمة", { exact: true }).first()).toBeVisible();
});

test("human takeover stops AI while manual replies still work", async ({ page }) => {
  await page.goto("/inbox?simulator=true");
  await page.locator("#sim-text").fill("عايز شقة للبيع في زايد غرفتين بمقدم ١ مليون");
  await page.getByRole("button", { name: "إرسال إلى صندوق الوارد" }).click();
  await expect(page.getByText("مسودة الوكيل", { exact: true })).toBeVisible();
  await page.locator("header").getByRole("button", { name: "تولي المحادثة" }).click();
  await expect(page.getByText("أنت تدير هذه المحادثة يدويًا. توليد الردود الذكية متوقف.", { exact: true })).toBeVisible();
  await page.getByPlaceholder("اكتب ردك للعميل…").fill("أنا معاك من فريق المبيعات وهكمل التفاصيل يدويًا.");
  await page.getByRole("button", { name: "إرسال الرد", exact: true }).click();
  await expect(page.getByText("تم إرسال ردك اليدوي.", { exact: true })).toBeVisible();
});

test("CSV import previews and commits only after confirmation", async ({ page }) => {
  const externalId = `E2E-${Date.now()}`;
  await page.goto("/inventory");
  await page.getByRole("button", { name: "استيراد Excel / CSV" }).click();
  const csv = `listing_id,type,title,status,price,city,neighborhood,bedrooms,bathrooms,area_sqm,furnished,parking\n${externalId},rent,شقة اختبار المتصفح,available,21000,القاهرة,المعادي,2,1,115,نعم,لا`;
  await page.locator("#inventory-file").setInputFiles({ name: "browser-inventory.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "تحليل الملف" }).click();
  await expect(page.getByText("الأعمدة التي تم التعرف عليها", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "معاينة الصفوف" }).click();
  await expect(page.getByText(externalId, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "اعتماد وتحديث المخزون" }).click();
  await expect(page.getByText("اكتمل تحديث المخزون", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "العودة إلى الوحدات" }).click();
  await expect(page.getByText(externalId, { exact: true })).toBeVisible();
});

test("database conflict check blocks a second appointment for the same agent", async ({ page }) => {
  await page.goto("/calendar?new=true");
  await page.locator("select[name='contactId']").selectOption("contact-mai");
  await page.locator("select[name='listingId']").selectOption("listing-301");
  await page.locator("select[name='agentId']").selectOption("user-youssef");
  const start = new Date(); start.setHours(14, 0, 0, 0); const end = new Date(start.getTime() + 45 * 60000);
  const local = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  await page.locator("input[name='start']").fill(local(start)); await page.locator("input[name='end']").fill(local(end));
  await page.getByRole("button", { name: "تأكيد المعاينة" }).click();
  await expect(page.getByText(/الموعد يتعارض مع معاينة مؤكدة/)).toBeVisible();
});

test("unsupported integrations remain explicit and actionable", async ({ page }) => {
  await page.goto("/settings?tab=integrations");
  await expect(page.getByText("TikTok", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "يتطلب منح API رسمي" })).toBeDisabled();
  await expect(page.getByText("لا توجد تقويمات متصلة", { exact: true })).toBeVisible();
});

test("mobile inbox keeps conversation and context drawers accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inbox");
  await page.getByRole("button", { name: "فتح قائمة المحادثات" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "إغلاق" }).click();
  await page.getByRole("button", { name: "بيانات العميل" }).click();
  await expect(page.getByText("سياق العميل", { exact: true }).last()).toBeVisible();
});
