import { describe, expect, it } from "vitest";
import { parseInventoryFile, createInventoryTemplate } from "@/server/inventory/importer";
import { createSeedState } from "@/server/db/seed";

const state = createSeedState();
const headers = "listing_id,type,title,status,price,city,neighborhood,bedrooms,bathrooms,area_sqm,furnished,parking";

describe("inventory importing", () => {
  it("classifies additions and updates from CSV", async () => {
    const csv = `${headers}\nNEW-1,rent,شقة جديدة,available,20000,القاهرة,المعادي,2,1,100,نعم,لا\nNC-104,rent,شقة معدلة,available,33000,القاهرة,التجمع الخامس,3,2,180,نعم,نعم`;
    const rows = await parseInventoryFile("inventory.csv", Buffer.from(csv), state.listings);
    expect(rows.find((row) => row.normalized?.externalId === "NEW-1")?.action).toBe("add"); expect(rows.find((row) => row.normalized?.externalId === "NC-104")?.action).toBe("update");
  });
  it("does not change missing optional availability during update", async () => {
    const csv = "listing_id,title,price\nNC-104,عنوان جديد,34000";
    const rows = await parseInventoryFile("update.csv", Buffer.from(csv), state.listings);
    expect(rows[0].action).toBe("update"); expect(rows[0].normalized).not.toHaveProperty("status"); expect(rows[0].normalized).not.toHaveProperty("furnished");
  });
  it("keeps invalid rows and duplicate identifiers visible", async () => {
    const csv = `${headers}\nNEW-1,rent,شقة جديدة,available,20000,القاهرة,المعادي,2,1,100,نعم,لا\nNEW-1,rent,شقة مكررة,available,21000,القاهرة,المعادي,2,1,100,نعم,لا\nNEW-2,unknown,,available,-20,,,,,,,`;
    const rows = await parseInventoryFile("errors.csv", Buffer.from(csv), state.listings);
    expect(rows).toHaveLength(3); expect(rows[1].errors.join(" ")).toContain("مكرر"); expect(rows[2].action).toBe("invalid"); expect(rows[2].errors.length).toBeGreaterThan(0);
  });
  it("rejects unknown or invalid values instead of silently coercing them", async () => {
    const csv = `${headers}\nNEW-3,rent,شقة جديدة,wrong,abc,القاهرة,المعادي,2,1,100,ربما,لا`;
    const rows = await parseInventoryFile("invalid.csv", Buffer.from(csv), state.listings);
    expect(rows[0].action).toBe("invalid"); expect(rows[0].errors.some((error) => error.includes("price"))).toBe(true); expect(rows[0].errors.some((error) => error.includes("furnished"))).toBe(true);
  });
  it("generates a real Excel template with instructions", async () => {
    const buffer = await createInventoryTemplate(); expect(buffer.byteLength).toBeGreaterThan(5000); expect(buffer.subarray(0, 2).toString()).toBe("PK");
  });
});
