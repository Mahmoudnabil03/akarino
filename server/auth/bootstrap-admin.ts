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

// Builds an inactive team record from a Google sign-up request. The member stays inactive
// (and cannot access the workspace) until an admin approves them in Settings → Team.
export function buildPendingMember(session: { email: string; name?: string }, organizationId: string, requestedAt: string): User {
  const displayName = session.name?.trim() || session.email.split("@")[0] || "عضو جديد";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join(" ");
  return {
    id: `user-${randomUUID()}`,
    organizationId,
    name: displayName,
    email: session.email.toLowerCase(),
    role: "agent",
    title: "مسؤول مبيعات",
    initials,
    active: false,
    requestedAt,
  };
}
