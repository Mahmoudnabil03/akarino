import { describe, expect, it } from "vitest";
import { buildBootstrapAdmin } from "@/server/auth/bootstrap-admin";

describe("bootstrap admin", () => {
  it("creates an active super admin with initials from the display name", () => {
    const user = buildBootstrapAdmin({ email: "Owner@Example.com", name: "Mahmoud Nabil" }, "org-1");
    expect(user.role).toBe("admin");
    expect(user.active).toBe(true);
    expect(user.email).toBe("Owner@Example.com");
    expect(user.name).toBe("Mahmoud Nabil");
    expect(user.initials).toBe("M N");
    expect(user.organizationId).toBe("org-1");
    expect(user.id).toMatch(/^user-/);
  });

  it("falls back to the email prefix when no display name is provided", () => {
    const user = buildBootstrapAdmin({ email: "solo@example.com" }, "org-1");
    expect(user.name).toBe("solo");
    expect(user.initials).toBe("s");
  });
});
