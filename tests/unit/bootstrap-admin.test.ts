import { describe, expect, it } from "vitest";
import { buildBootstrapAdmin, buildPendingMember } from "@/server/auth/bootstrap-admin";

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

describe("pending team member", () => {
  it("creates an inactive agent with a join request timestamp and normalized email", () => {
    const requestedAt = "2026-12-20T09:00:00.000Z";
    const user = buildPendingMember({ email: "Agent@Example.com", name: "Sara Ali" }, "org-1", requestedAt);
    expect(user.role).toBe("agent");
    expect(user.active).toBe(false);
    expect(user.requestedAt).toBe(requestedAt);
    expect(user.email).toBe("agent@example.com");
    expect(user.name).toBe("Sara Ali");
    expect(user.initials).toBe("S A");
    expect(user.organizationId).toBe("org-1");
  });

  it("falls back to a generic Arabic name when the Google account has no display name", () => {
    const user = buildPendingMember({ email: "new@example.com" }, "org-1", "2026-12-20T09:00:00.000Z");
    expect(user.name).toBe("new");
    expect(user.initials).toBe("n");
  });
});
