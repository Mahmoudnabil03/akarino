"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { listingInputSchema } from "@/lib/validation/schemas";
import { MAX_INVENTORY_FILE_BYTES } from "@/lib/constants";
import { requireUser } from "@/server/auth/session";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import { parseInventoryFile } from "@/server/inventory/importer";
import type { Listing } from "@/server/db/types";
import { actionError, actionOk, type ActionResult } from "./result";

export async function previewInventoryImportAction(formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    const file = formData.get("file");
    if (!(file instanceof File)) throw new Error("اختر ملف Excel أو CSV أولًا.");
    if (file.size > MAX_INVENTORY_FILE_BYTES) throw new Error("حجم الملف يتجاوز ٥ ميجابايت.");
    if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error("الصيغ المدعومة هي .xlsx و.csv فقط.");
    const buffer = Buffer.from(await file.arrayBuffer());
    const importId = await transact(async (store) => {
      const rows = await parseInventoryFile(file.name, buffer, store.listings);
      const summary = rows.reduce((result, row) => { result[row.action] += 1; return result; }, { add: 0, update: 0, duplicate: 0, invalid: 0 });
      const record = { id: id("import"), organizationId: store.organization.id, fileName: file.name, status: "preview" as const, createdBy: user.id, createdAt: now(), rows, summary };
      store.imports.unshift(record);
      audit(store, { actorId: user.id, action: "inventory.import_previewed", entityType: "inventory_import", entityId: record.id, metadata: { fileName: file.name, ...summary } });
      return record.id;
    });
    revalidatePath("/inventory");
    return actionOk("تم تحليل الملف. راجع الإضافات والتحديثات والأخطاء قبل الاعتماد.", importId);
  } catch (error) { return actionError(error); }
}

export async function commitInventoryImportAction(importId: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    await transact((store) => {
      const record = requireRecord(store.imports.find((item) => item.id === importId), "عملية الاستيراد");
      if (record.status !== "preview") throw new Error("تم اعتماد عملية الاستيراد هذه بالفعل.");
      const validRows = record.rows.filter((row) => (row.action === "add" || row.action === "update") && row.errors.length === 0 && row.normalized);
      validRows.forEach((row) => {
        const values = row.normalized!;
        const existing = store.listings.find((item) => item.externalId.toLowerCase() === values.externalId.toLowerCase());
        if (existing) {
          Object.assign(existing, values, { id: existing.id, organizationId: existing.organizationId, externalId: existing.externalId, updatedAt: now() });
        } else {
          const listing: Listing = {
            id: id("listing"), organizationId: store.organization.id, externalId: values.externalId, type: values.type!, title: values.title!, description: values.description || "",
            status: values.status || "available", price: values.price!, currency: "EGP", paymentFrequency: values.paymentFrequency, deposit: values.deposit,
            minimumLeaseMonths: values.minimumLeaseMonths, downPayment: values.downPayment, installmentsAvailable: values.installmentsAvailable, installmentMonths: values.installmentMonths,
            country: "مصر", city: values.city!, neighborhood: values.neighborhood!, addressVisible: false, bedrooms: values.bedrooms!, bathrooms: values.bathrooms!, area: values.area!, areaUnit: "sqm",
            floor: values.floor, furnished: values.furnished ?? false, amenities: values.amenities || [], parking: values.parking ?? false, images: values.images || [], publicUrl: values.publicUrl, updatedAt: now(),
          };
          store.listings.unshift(listing);
        }
      });
      record.status = "committed"; record.committedAt = now();
      audit(store, { actorId: user.id, action: "inventory.import_committed", entityType: "inventory_import", entityId: record.id, metadata: { applied: validRows.length, skipped: record.rows.length - validRows.length } });
    });
    revalidatePath("/inventory"); revalidatePath("/today");
    return actionOk("تم اعتماد الصفوف الصحيحة وتحديث المخزون. الصفوف المتخطاة محفوظة في تقرير النتيجة.", importId);
  } catch (error) { return actionError(error); }
}

export async function saveListingAction(input: unknown, listingId?: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    const values = listingInputSchema.parse(input);
    const savedId = await transact((store) => {
      const duplicate = store.listings.find((item) => item.externalId.toLowerCase() === values.externalId.toLowerCase() && item.id !== listingId);
      if (duplicate) throw new Error("كود الوحدة مستخدم بالفعل. عدّل الوحدة الحالية أو استخدم كودًا مختلفًا.");
      if (listingId) {
        const listing = requireRecord(store.listings.find((item) => item.id === listingId), "الوحدة");
        Object.assign(listing, values, { id: listing.id, organizationId: listing.organizationId, updatedAt: now() });
        audit(store, { actorId: user.id, action: "inventory.listing_updated", entityType: "listing", entityId: listing.id, metadata: { externalId: listing.externalId, status: listing.status } });
        return listing.id;
      }
      const listing: Listing = { ...values, id: id("listing"), organizationId: store.organization.id, currency: "EGP", country: "مصر", addressVisible: false, areaUnit: "sqm", updatedAt: now() };
      store.listings.unshift(listing);
      audit(store, { actorId: user.id, action: "inventory.listing_created", entityType: "listing", entityId: listing.id, metadata: { externalId: listing.externalId, status: listing.status } });
      return listing.id;
    });
    revalidatePath("/inventory"); revalidatePath("/today");
    return actionOk(listingId ? "تم حفظ تعديلات الوحدة." : "تمت إضافة الوحدة إلى المخزون.", savedId);
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: error.issues[0]?.message || "راجع بيانات الوحدة." };
    return actionError(error);
  }
}

export async function setListingStatusAction(listingId: string, status: Listing["status"]): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    if (!["draft", "available", "reserved", "rented", "sold", "inactive"].includes(status)) throw new Error("حالة الوحدة غير صالحة.");
    await transact((store) => {
      const listing = requireRecord(store.listings.find((item) => item.id === listingId), "الوحدة");
      listing.status = status; listing.updatedAt = now();
      store.drafts.filter((draft) => draft.status === "pending" && draft.listingIds.includes(listingId) && status !== "available").forEach((draft) => { draft.status = "stale"; draft.failureReason = "تغيرت حالة وحدة مرتبطة بالمسودة."; });
      audit(store, { actorId: user.id, action: "inventory.status_changed", entityType: "listing", entityId: listingId, metadata: { status } });
    });
    revalidatePath("/inventory"); revalidatePath("/inbox"); revalidatePath("/review");
    return actionOk("تم تحديث حالة الوحدة وإبطال أي مسودات لم تعد صالحة.");
  } catch (error) { return actionError(error); }
}
