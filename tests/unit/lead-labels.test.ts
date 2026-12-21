import { describe, expect, it } from "vitest";
import { suggestLeadLabels, visibleLeadLabels } from "@/lib/lead-labels";

describe("lead suggestions", () => {
  it("recognizes Arabic, English and mixed requests", () => {
    expect(suggestLeadLabels(["عايز أشتري شقة وعايز معاينة"], {}).map(x => x.label)).toEqual(["buying", "viewing"]);
    expect(suggestLeadLabels(["What is the price? I want to rent"], {}).map(x => x.label)).toEqual(["renting", "price"]);
    expect(suggestLeadLabels(["عايز شقة for rent"], {}).map(x => x.label)).toEqual(["renting"]);
  });
  it("leaves conflicting or absent context for review", () => {
    expect(suggestLeadLabels(["I want to buy or rent"], {})).toEqual([]);
    expect(suggestLeadLabels(["Hello"], {})).toEqual([]);
    expect(suggestLeadLabels(["I don't want to rent"], {})).toEqual([]);
    expect(suggestLeadLabels(["عايز شراء", "عايز إيجار"], {})).toEqual([]);
    expect(suggestLeadLabels(["Maybe a viewing later"], {})).toEqual([]);
  });
  it("uses known lead intent when chat has no intent", () => {
    expect(suggestLeadLabels(["Hello"], { intent: "rent" })[0]?.label).toBe("renting");
  });
  it("preserves confirmations and hides dismissed suggestions", () => {
    const suggestions = suggestLeadLabels(["What is the price?"], {});
    expect(visibleLeadLabels(suggestions, { buying: "confirmed", price: "dismissed" })).toEqual(["buying"]);
  });
});
