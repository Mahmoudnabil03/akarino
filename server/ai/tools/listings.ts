import type { LeadUpdates } from "@/server/db/types";
import type { Listing } from "@/server/db/types";

export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/٬/g, "")
    .replace(/،/g, ",");
}

export function normalizeArabic(value: string): string {
  return normalizeDigits(value).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ـ/g, "").trim();
}

export function extractLeadUpdates(text: string): LeadUpdates {
  const normalized = normalizeArabic(text);
  const updates: LeadUpdates = {};
  if (/ايجار|للايجار|استأجر|استاجر|شهري/.test(normalized)) updates.intent = "rent";
  if (/للبيع|تمليك|اشتري|شراء|مقدم|اجمالي السعر/.test(normalized)) updates.intent = "sale";

  const bedroomMatch = normalized.match(/(\d+)\s*(?:غرفه|غرفة|غرف)/);
  if (bedroomMatch) updates.bedrooms = Number(bedroomMatch[1]);
  else if (/غرفتين|غرفتان/.test(normalized)) updates.bedrooms = 2;
  else if (/غرفه واحده|غرفة واحدة/.test(normalized)) updates.bedrooms = 1;

  const budgetMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(الف|ألف|k|مليون|م)(?=\s|$|[،,.])/i);
  if (budgetMatch) {
    const value = Number(budgetMatch[1].replace(",", "."));
    updates.budgetMax = Math.round(value * (/مليون/.test(budgetMatch[2]) ? 1_000_000 : 1_000));
  } else {
    const plainBudget = normalized.match(/(?:ميزانيتي|ميزانيتي لحد|بحد اقصي|لحد|اقصي|بحد أقصى)\s*(?:هو|هي)?\s*(\d{4,12})/);
    if (plainBudget) updates.budgetMax = Number(plainBudget[1]);
  }

  const areaPatterns: Array<[RegExp, string]> = [
    [/التجمع|القاهره الجديده/, "التجمع الخامس"], [/المعادي/, "المعادي"], [/زايد/, "الشيخ زايد"],
    [/مدينه نصر/, "مدينة نصر"], [/العاصمه/, "الحي الثامن R8"],
  ];
  updates.preferredAreas = areaPatterns.filter(([pattern]) => pattern.test(normalized)).map(([, area]) => area);
  if (!updates.preferredAreas.length) delete updates.preferredAreas;

  if (/الشهر الجاي|الشهر القادم|الشهر ده|فوري|فورا|قريب|الاسبوع الجاي|الاسبوع القادم/.test(normalized)) {
    const timing = normalized.match(/الشهر الجاي|الشهر القادم|الشهر ده|فوري|فورا|قريب|الاسبوع الجاي|الاسبوع القادم/)?.[0];
    updates.timing = timing === "فورا" ? "فوري" : timing;
  }
  return updates;
}

export function searchAvailableListings(listings: Listing[], criteria: LeadUpdates, limit = 2): Listing[] {
  return listings
    .filter((listing) => listing.status === "available")
    .filter((listing) => !criteria.intent || listing.type === criteria.intent)
    .filter((listing) => criteria.budgetMax === undefined || (listing.type === "rent" ? listing.price <= criteria.budgetMax : listing.price <= criteria.budgetMax || (listing.downPayment !== undefined && listing.downPayment <= criteria.budgetMax)))
    .map((listing) => {
      let score = 0;
      if (criteria.budgetMax !== undefined) {
        if (listing.price <= criteria.budgetMax) score += 5;
        else if (listing.type === "sale" && listing.downPayment && listing.downPayment <= criteria.budgetMax) score += 1;
        else score -= 8;
      }
      if (criteria.bedrooms !== undefined) score += listing.bedrooms === criteria.bedrooms ? 4 : -Math.abs(listing.bedrooms - criteria.bedrooms) * 2;
      if (criteria.preferredAreas?.length) {
        score += criteria.preferredAreas.some((area) => normalizeArabic(listing.neighborhood).includes(normalizeArabic(area)) || normalizeArabic(area).includes(normalizeArabic(listing.neighborhood))) ? 5 : -3;
      }
      return { listing, score };
    })
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score || a.listing.price - b.listing.price)
    .slice(0, limit)
    .map(({ listing }) => listing);
}

export function verifyListingReferences(listingIds: string[], listings: Listing[]): Listing[] {
  const uniqueIds = [...new Set(listingIds)];
  if (uniqueIds.length > 3) throw new Error("لا يمكن ترشيح أكثر من ٣ وحدات.");
  return uniqueIds.map((listingId) => {
    const listing = listings.find((item) => item.id === listingId && item.organizationId && item.status === "available");
    if (!listing) throw new Error("المسودة تشير إلى وحدة غير متاحة أو غير موجودة.");
    return listing;
  });
}

export function verifyCurrencyClaims(reply: string, referenced: Listing[]): void {
  const allowedValues = new Set<number>();
  referenced.forEach((listing) => {
    [listing.price, listing.deposit, listing.downPayment].forEach((value) => { if (value !== undefined) allowedValues.add(value); });
  });
  if (!allowedValues.size) return;
  const normalized = normalizeDigits(reply).replace(/,/g, "");
  const claims = [...normalized.matchAll(/(\d+(?:\.\d+)?)\s*(الف|ألف|مليون)?\s*(?:جنيه|ج\.م|جنيها)/g)];
  for (const claim of claims) {
    const multiplier = claim[2] === "مليون" ? 1_000_000 : claim[2] ? 1_000 : 1;
    const value = Number(claim[1]) * multiplier;
    if (!allowedValues.has(value)) throw new Error("رصد النظام مبلغًا غير مطابق لبيانات الوحدات المشار إليها.");
  }
}
