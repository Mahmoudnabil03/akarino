import { randomUUID } from "node:crypto";
import type { User } from "@/server/db/types";

// Builds the D1 team record for a Google user bootstrapping as the first super admin.
// Pure and dependency-light so it can be unit-tested outside the server-action runtime.
export function buildBootstrapAdmin(session: { email: string; name?: string }, organizationId: string): User {
  const displayName = session.name?.trim() || session.email.split("@")[0] || "مدير النظام";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join(" ");
  return {
    id: `user-${randomUUID()}`,
    organizationId,
    name: displayName,
    email: session.email,
    role: "admin",
    title: "مدير النظام",
    initials,
    active: true,
  };
}
