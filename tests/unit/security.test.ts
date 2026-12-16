import { describe, expect, it } from "vitest";
import { redactPersonalData } from "@/lib/security/redact";

describe("learning-data redaction", () => {
  it("removes Egyptian phone numbers and emails before proposed lessons", () => {
    const result = redactPersonalData("تواصل ٠١٠١٢٣٤٥٦٧٨ أو +201112345678 أو lead@example.com");
    expect(result).not.toContain("٠١٠١٢٣٤٥٦٧٨"); expect(result).not.toContain("01012345678"); expect(result).not.toContain("+201112345678"); expect(result).not.toContain("lead@example.com");
    expect(result).toContain("[رقم محذوف]"); expect(result).toContain("[بريد محذوف]");
  });
  it("does not alter listing prices or bedrooms", () => {
    expect(redactPersonalData("٣ غرف والسعر ٣٢ ألف جنيه")).toBe("٣ غرف والسعر ٣٢ ألف جنيه");
  });
});
