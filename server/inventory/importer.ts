import type ExcelJSType from "exceljs";
import { Readable } from "node:stream";
import type { InventoryImportRow, Listing, ListingStatus, ListingType } from "@/server/db/types";
import { MAX_INVENTORY_ROWS } from "@/lib/constants";
import { normalizeDigits } from "@/server/ai/tools/listings";

const aliases: Record<string, string[]> = {
  externalId: ["listing_id", "listing id", "external_id", "كود الوحدة", "رقم الوحدة", "معرف الوحدة"],
  type: ["type", "listing_type", "النوع", "نوع العرض"], title: ["title", "العنوان", "عنوان الوحدة"], description: ["description", "الوصف"],
  status: ["status", "الحالة"], price: ["price", "السعر"], paymentFrequency: ["payment_frequency", "frequency", "دورة الدفع"],
  deposit: ["deposit", "التأمين"], minimumLeaseMonths: ["minimum_lease_months", "min_lease", "أقل مدة إيجار بالشهور"],
  downPayment: ["down_payment", "المقدم"], installmentsAvailable: ["installments_available", "installments", "تقسيط متاح"],
  installmentMonths: ["installment_months", "مدة التقسيط بالشهور"], city: ["city", "المدينة"], neighborhood: ["neighborhood", "area", "المنطقة", "الحي"],
  bedrooms: ["bedrooms", "الغرف", "عدد الغرف"], bathrooms: ["bathrooms", "الحمامات", "عدد الحمامات"], area: ["area_sqm", "area", "المساحة", "المساحة م٢"],
  floor: ["floor", "الدور"], furnished: ["furnished", "مفروشة"], parking: ["parking", "جراج", "موقف سيارة"], amenities: ["amenities", "المميزات"],
  images: ["image_urls", "images", "روابط الصور"], publicUrl: ["public_url", "رابط الإعلان"],
};

function cleanCell(value: ExcelJSType.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value && value.result !== undefined) return cleanCell(value.result as ExcelJSType.CellValue);
    if ("text" in value) return String(value.text);
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("hyperlink" in value) return String(("text" in value ? value.text : value.hyperlink) || value.hyperlink);
  }
  return String(value).trim();
}

function canonicalHeader(header: string): string {
  const normalized = header.trim().toLowerCase();
  return Object.entries(aliases).find(([, names]) => names.some((name) => name.toLowerCase() === normalized))?.[0] || normalized;
}

function boolValue(value: string): boolean | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["نعم", "yes", "true", "1", "متاح", "مفروشة"].includes(normalized)) return true;
  if (["لا", "no", "false", "0", "غير متاح", "غير مفروشة"].includes(normalized)) return false;
  return undefined;
}

function numericValue(value: string): number | undefined {
  if (!value) return undefined;
  const normalized = normalizeDigits(value).replace(/[٬,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

function typeValue(value: string): ListingType | undefined {
  const normalized = value.trim().toLowerCase();
  if (["rent", "rental", "إيجار", "ايجار", "للإيجار"].includes(normalized)) return "rent";
  if (["sale", "sell", "بيع", "للبيع", "تمليك"].includes(normalized)) return "sale";
  return undefined;
}

function statusValue(value: string): ListingStatus | undefined {
  const map: Record<string, ListingStatus> = { draft: "draft", available: "available", reserved: "reserved", rented: "rented", sold: "sold", inactive: "inactive", "مسودة": "draft", "متاحة": "available", "متاح": "available", "محجوزة": "reserved", "مؤجرة": "rented", "مباعة": "sold", "غير نشطة": "inactive" };
  return map[value.trim().toLowerCase()];
}

function comparable(input: Record<string, unknown>): string {
  return JSON.stringify(Object.entries(input).filter(([key]) => !["externalId"].includes(key)).sort(([a], [b]) => a.localeCompare(b)));
}

export async function parseInventoryFile(fileName: string, buffer: Buffer, existing: Listing[]): Promise<InventoryImportRow[]> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  if (fileName.toLowerCase().endsWith(".csv")) await workbook.csv.read(Readable.from(buffer));
  else await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error("الملف لا يحتوي على ورقة بيانات.");
  if (worksheet.rowCount > MAX_INVENTORY_ROWS + 1) throw new Error(`الحد الأقصى ${MAX_INVENTORY_ROWS} صف في الملف الواحد.`);
  const headerMap = new Map<number, string>();
  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, column) => headerMap.set(column, canonicalHeader(cleanCell(cell.value))));
  if (![...headerMap.values()].includes("externalId")) throw new Error("لم نعثر على عمود Listing ID / كود الوحدة. نزّل القالب لمعرفة الأعمدة المدعومة.");
  const seen = new Set<string>();
  const rows: InventoryImportRow[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw: Record<string, unknown> = {};
    headerMap.forEach((key, column) => { raw[key] = cleanCell(row.getCell(column).value); });
    if (Object.values(raw).every((value) => !String(value).trim())) return;
    const errors: string[] = [];
    const externalId = String(raw.externalId || "").trim();
    if (!externalId) errors.push("كود الوحدة مطلوب.");
    if (externalId.length > 60) errors.push("كود الوحدة أطول من ٦٠ حرفًا.");
    const current = existing.find((item) => item.externalId.toLowerCase() === externalId.toLowerCase());
    if (seen.has(externalId.toLowerCase())) errors.push("كود الوحدة مكرر داخل الملف.");
    seen.add(externalId.toLowerCase());
    const normalized: Partial<Listing> & { externalId: string } = { externalId };
    const requiredForAdd: Array<[string, string]> = [["title", "عنوان الوحدة"], ["type", "نوع العرض"], ["price", "السعر"], ["city", "المدينة"], ["neighborhood", "المنطقة"], ["bedrooms", "عدد الغرف"], ["bathrooms", "عدد الحمامات"], ["area", "المساحة"]];
    if (!current) requiredForAdd.forEach(([key, label]) => { if (raw[key] === undefined || raw[key] === "") errors.push(`${label} مطلوب للوحدة الجديدة.`); });
    if (raw.type !== undefined && raw.type !== "") {
      const value = typeValue(String(raw.type)); if (!value) errors.push("نوع العرض يجب أن يكون rent أو sale."); else normalized.type = value;
    }
    if (raw.status !== undefined && raw.status !== "") {
      const value = statusValue(String(raw.status)); if (!value) errors.push("حالة الوحدة غير معروفة."); else normalized.status = value;
    }
    const numericFields: Array<[string, keyof Listing, number, number]> = [
      ["price", "price", 0, 1e12], ["deposit", "deposit", 0, 1e12], ["downPayment", "downPayment", 0, 1e12],
      ["minimumLeaseMonths", "minimumLeaseMonths", 1, 120], ["installmentMonths", "installmentMonths", 1, 600],
      ["bedrooms", "bedrooms", 0, 50], ["bathrooms", "bathrooms", 0, 50], ["area", "area", 1, 100000], ["floor", "floor", -5, 200],
    ];
    numericFields.forEach(([rawKey, key, min, max]) => {
      if (raw[rawKey] === undefined || raw[rawKey] === "") return;
      const value = numericValue(String(raw[rawKey]));
      if (value === undefined || !Number.isFinite(value) || value < min || value > max || (key !== "price" && key !== "area" && !Number.isInteger(value))) errors.push(`قيمة ${rawKey} غير صالحة.`);
      else Object.assign(normalized, { [key]: value });
    });
    ["furnished", "parking", "installmentsAvailable"].forEach((key) => {
      if (raw[key] === undefined || raw[key] === "") return;
      const value = boolValue(String(raw[key])); if (value === undefined) errors.push(`قيمة ${key} يجب أن تكون نعم أو لا.`); else Object.assign(normalized, { [key]: value });
    });
    const stringFields = ["title", "description", "city", "neighborhood", "publicUrl"] as const;
    stringFields.forEach((key) => { if (raw[key] !== undefined && String(raw[key]).trim()) Object.assign(normalized, { [key]: String(raw[key]).trim() }); });
    if (raw.paymentFrequency) {
      const value = String(raw.paymentFrequency).toLowerCase();
      const frequency = ["monthly", "شهري", "شهريًا"].includes(value) ? "monthly" : ["quarterly", "ربع سنوي"].includes(value) ? "quarterly" : ["yearly", "سنوي", "سنويًا"].includes(value) ? "yearly" : undefined;
      if (!frequency) errors.push("دورة الدفع غير معروفة."); else normalized.paymentFrequency = frequency;
    }
    if (raw.amenities !== undefined) normalized.amenities = String(raw.amenities).split(/[|,،]/).map((item) => item.trim()).filter(Boolean).slice(0, 50);
    if (raw.images !== undefined) {
      const urls = String(raw.images).split(/[|\n]/).map((item) => item.trim()).filter(Boolean);
      if (urls.some((url) => !/^https:\/\//i.test(url))) errors.push("روابط الصور يجب أن تبدأ بـ https://");
      else normalized.images = urls.slice(0, 20);
    }
    if (normalized.title && (normalized.title.length < 3 || normalized.title.length > 180)) errors.push("عنوان الوحدة يجب أن يكون بين ٣ و١٨٠ حرفًا.");
    if (current) {
      const currentValues: Record<string, unknown> = {};
      Object.keys(normalized).forEach((key) => { if (key !== "externalId") currentValues[key] = current[key as keyof Listing]; });
      const action = comparable(currentValues) === comparable(normalized as Record<string, unknown>) || errors.some((error) => error.includes("مكرر داخل")) ? "duplicate" : errors.length ? "invalid" : "update";
      rows.push({ rowNumber, raw, action, normalized, errors });
    } else rows.push({ rowNumber, raw, action: errors.length ? "invalid" : "add", normalized, errors });
  });
  if (!rows.length) throw new Error("لا توجد صفوف بيانات في الملف.");
  return rows;
}

export async function createInventoryTemplate(): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Akarino Sales Agent";
  const sheet = workbook.addWorksheet("الوحدات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  const headers = ["listing_id", "type", "title", "description", "status", "price", "payment_frequency", "deposit", "minimum_lease_months", "down_payment", "installments_available", "installment_months", "city", "neighborhood", "bedrooms", "bathrooms", "area_sqm", "floor", "furnished", "parking", "amenities", "image_urls"];
  sheet.addRow(headers);
  sheet.addRow(["NC-001", "rent", "شقة مفروشة في التجمع", "وصف مختصر للوحدة", "available", 30000, "monthly", 60000, 12, "", "", "", "القاهرة", "التجمع الخامس", 3, 2, 160, 2, "نعم", "نعم", "تكييفات|أمن ٢٤ ساعة", "https://example.com/image.jpg"]);
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF173F3B" } };
  sheet.columns.forEach((column) => { column.width = 20; });
  sheet.getColumn(3).width = 34; sheet.getColumn(4).width = 40; sheet.getColumn(21).width = 34; sheet.getColumn(22).width = 42;
  const instructions = workbook.addWorksheet("تعليمات", { views: [{ rightToLeft: true }] });
  instructions.addRows([
    ["قالب مخزون عقارينو"], ["لا تغيّر أسماء الأعمدة في ورقة الوحدات."], ["listing_id هو المفتاح الفريد داخل شركتك؛ تكراره يعني تحديث الوحدة نفسها."],
    ["type: rent للإيجار أو sale للبيع."], ["status: draft, available, reserved, rented, sold, inactive."], ["استخدم نعم أو لا لخانات furnished وparking وinstallments_available."],
    ["افصل المميزات بعلامة | وروابط الصور بعلامة | أيضًا."], ["الحقول الفارغة الاختيارية لا تمسح القيم الحالية عند التحديث."], ["راجع معاينة الاستيراد والأخطاء قبل اعتماد أي تغيير."],
  ]);
  instructions.getColumn(1).width = 110; instructions.getRow(1).font = { bold: true, size: 16, color: { argb: "FF173F3B" } };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function createImportErrorReport(rows: InventoryImportRow[]): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("نتيجة الاستيراد", { views: [{ rightToLeft: true }] });
  sheet.addRow(["رقم الصف", "كود الوحدة", "النتيجة", "الأخطاء", "البيانات الأصلية"]);
  rows.forEach((row) => sheet.addRow([row.rowNumber, row.normalized?.externalId || "", row.action, row.errors.join(" | "), JSON.stringify(row.raw)]));
  sheet.columns.forEach((column) => { column.width = 26; }); sheet.getColumn(5).width = 90;
  sheet.getRow(1).font = { bold: true };
  sheet.eachRow((row) => row.eachCell((cell) => {
    if (typeof cell.value === "string" && /^[=+\-@]/.test(cell.value)) cell.value = `'${cell.value}`;
  }));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
