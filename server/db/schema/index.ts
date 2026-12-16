import { boolean, index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "manager", "agent"]);
export const providerEnum = pgEnum("provider", ["simulator", "messenger", "instagram", "tiktok", "youtube"]);
export const conversationTypeEnum = pgEnum("conversation_type", ["private", "comment"]);
export const aiModeEnum = pgEnum("ai_mode", ["supervised", "human", "paused"]);
export const listingTypeEnum = pgEnum("listing_type", ["rent", "sale"]);
export const listingStatusEnum = pgEnum("listing_status", ["draft", "available", "reserved", "rented", "sold", "inactive"]);
export const draftStatusEnum = pgEnum("draft_status", ["pending", "approved", "rejected", "stale", "sent", "failed"]);
export const appointmentStatusEnum = pgEnum("appointment_status", ["proposed", "confirmed", "completed", "cancelled"]);
export const knowledgeStatusEnum = pgEnum("knowledge_status", ["draft", "proposed", "approved", "rejected", "archived"]);

const timestamps = { createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow() };
const organizationId = () => text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" });

export const organizations = pgTable("organizations", {
  id: text("id").primaryKey(), name: text("name").notNull(), nameEn: text("name_en").notNull().default(""), slug: text("slug").notNull().unique(), timezone: text("timezone").notNull().default("Africa/Cairo"),
  businessHours: jsonb("business_hours").notNull().default({ start: "10:00", end: "20:00", workdays: [0, 1, 2, 3, 4, 6] }), phone: text("phone"), email: text("email"), retentionDays: integer("retention_days").notNull().default(730), settings: jsonb("settings").notNull().default({}), playbook: text("playbook").notNull().default(""), ...timestamps,
});
export const users = pgTable("users", {
  id: text("id").primaryKey(), authId: text("auth_id").unique(), name: text("name").notNull(), email: text("email").notNull().unique(), initials: text("initials").notNull().default(""), active: boolean("active").notNull().default(true), ...timestamps,
});
export const memberships = pgTable("memberships", {
  id: text("id").primaryKey(), organizationId: organizationId(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), role: roleEnum("role").notNull().default("agent"), title: text("title").notNull().default("مسؤول مبيعات"), active: boolean("active").notNull().default(true), ...timestamps,
}, (table) => [uniqueIndex("membership_org_user_unique").on(table.organizationId, table.userId), index("membership_org_idx").on(table.organizationId)]);
export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(), organizationId: organizationId(), actorId: text("actor_id"), action: text("action").notNull(), entityType: text("entity_type").notNull(), entityId: text("entity_id").notNull(), metadata: jsonb("metadata").notNull().default({}), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("audit_org_time_idx").on(table.organizationId, table.createdAt)]);
export const channelConnections = pgTable("channel_connections", {
  id: text("id").primaryKey(), organizationId: organizationId(), provider: providerEnum("provider").notNull(), accountName: text("account_name").notNull(), externalAccountId: text("external_account_id"), status: text("status").notNull(), capabilities: jsonb("capabilities").notNull().default([]), encryptedCredentials: text("encrypted_credentials"), expiresAt: timestamp("expires_at", { withTimezone: true }), lastSyncAt: timestamp("last_sync_at", { withTimezone: true }), detail: text("detail"), ...timestamps,
}, (table) => [uniqueIndex("channel_org_provider_account_unique").on(table.organizationId, table.provider, table.externalAccountId)]);
export const contacts = pgTable("contacts", {
  id: text("id").primaryKey(), organizationId: organizationId(), name: text("name").notNull(), username: text("username"), phone: text("phone"), email: text("email"), consentToContact: boolean("consent_to_contact").notNull().default(false), avatarColor: text("avatar_color"), ...timestamps,
}, (table) => [index("contact_org_name_idx").on(table.organizationId, table.name)]);
export const channelIdentities = pgTable("channel_identities", {
  id: text("id").primaryKey(), organizationId: organizationId(), contactId: text("contact_id").notNull().references(() => contacts.id, { onDelete: "cascade" }), channelConnectionId: text("channel_connection_id").notNull().references(() => channelConnections.id, { onDelete: "cascade" }), externalIdentityId: text("external_identity_id").notNull(), username: text("username"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("identity_channel_external_unique").on(table.channelConnectionId, table.externalIdentityId)]);
export const conversations = pgTable("conversations", {
  id: text("id").primaryKey(), organizationId: organizationId(), contactId: text("contact_id").notNull().references(() => contacts.id), channelConnectionId: text("channel_connection_id").notNull().references(() => channelConnections.id), type: conversationTypeEnum("type").notNull(), externalThreadId: text("external_thread_id").notNull(), subject: text("subject"), status: text("status").notNull().default("open"), aiMode: aiModeEnum("ai_mode").notNull().default("supervised"), assigneeId: text("assignee_id").references(() => users.id), unread: integer("unread").notNull().default(0), version: integer("version").notNull().default(0), lastMessageAt: timestamp("last_message_at", { withTimezone: true }), replyWindowEndsAt: timestamp("reply_window_ends_at", { withTimezone: true }), ...timestamps,
}, (table) => [uniqueIndex("conversation_thread_unique").on(table.channelConnectionId, table.externalThreadId, table.type), index("conversation_org_queue_idx").on(table.organizationId, table.status, table.lastMessageAt)]);
export const messages = pgTable("messages", {
  id: text("id").primaryKey(), organizationId: organizationId(), conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }), externalId: text("external_id"), direction: text("direction").notNull(), kind: text("kind").notNull().default("text"), text: text("text").notNull(), authorId: text("author_id"), delivery: text("delivery").notNull(), providerResponse: text("provider_response"), idempotencyKey: text("idempotency_key"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("message_external_unique").on(table.organizationId, table.externalId), uniqueIndex("message_idempotency_unique").on(table.idempotencyKey), index("message_conversation_time_idx").on(table.conversationId, table.createdAt)]);
export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(), organizationId: organizationId(), provider: providerEnum("provider").notNull(), externalEventId: text("external_event_id").notNull(), rawPayload: jsonb("raw_payload").notNull(), status: text("status").notNull().default("received"), error: text("error"), receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(), processedAt: timestamp("processed_at", { withTimezone: true }),
}, (table) => [uniqueIndex("webhook_provider_event_unique").on(table.provider, table.externalEventId)]);
export const listings = pgTable("listings", {
  id: text("id").primaryKey(), organizationId: organizationId(), externalId: text("external_id").notNull(), type: listingTypeEnum("type").notNull(), title: text("title").notNull(), description: text("description").notNull().default(""), status: listingStatusEnum("status").notNull().default("draft"), price: numeric("price", { precision: 16, scale: 2 }).notNull(), currency: text("currency").notNull().default("EGP"), paymentFrequency: text("payment_frequency"), deposit: numeric("deposit", { precision: 16, scale: 2 }), minimumLeaseMonths: integer("minimum_lease_months"), utilitiesIncluded: text("utilities_included"), downPayment: numeric("down_payment", { precision: 16, scale: 2 }), installmentsAvailable: boolean("installments_available"), installmentMonths: integer("installment_months"), deliveryDate: timestamp("delivery_date", { mode: "string" }), paymentPlanNotes: text("payment_plan_notes"), country: text("country").notNull().default("مصر"), city: text("city").notNull(), neighborhood: text("neighborhood").notNull(), addressVisible: boolean("address_visible").notNull().default(false), address: text("address"), bedrooms: integer("bedrooms").notNull(), bathrooms: integer("bathrooms").notNull(), area: numeric("area", { precision: 12, scale: 2 }).notNull(), areaUnit: text("area_unit").notNull().default("sqm"), floor: integer("floor"), furnished: boolean("furnished").notNull().default(false), amenities: jsonb("amenities").notNull().default([]), parking: boolean("parking").notNull().default(false), publicUrl: text("public_url"), ...timestamps,
}, (table) => [uniqueIndex("listing_org_external_unique").on(table.organizationId, table.externalId), index("listing_search_idx").on(table.organizationId, table.status, table.type, table.neighborhood)]);
export const listingMedia = pgTable("listing_media", {
  id: text("id").primaryKey(), organizationId: organizationId(), listingId: text("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }), url: text("url").notNull(), sortOrder: integer("sort_order").notNull().default(0), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const inventoryImports = pgTable("inventory_imports", {
  id: text("id").primaryKey(), organizationId: organizationId(), fileName: text("file_name").notNull(), storagePath: text("storage_path"), status: text("status").notNull(), createdBy: text("created_by").notNull(), summary: jsonb("summary").notNull().default({}), committedAt: timestamp("committed_at", { withTimezone: true }), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const inventoryImportRows = pgTable("inventory_import_rows", {
  id: text("id").primaryKey(), organizationId: organizationId(), importId: text("import_id").notNull().references(() => inventoryImports.id, { onDelete: "cascade" }), rowNumber: integer("row_number").notNull(), raw: jsonb("raw").notNull(), action: text("action").notNull(), normalized: jsonb("normalized"), errors: jsonb("errors").notNull().default([]), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("import_row_unique").on(table.importId, table.rowNumber)]);
export const leads = pgTable("leads", {
  id: text("id").primaryKey(), organizationId: organizationId(), contactId: text("contact_id").notNull().references(() => contacts.id), conversationId: text("conversation_id").notNull().references(() => conversations.id), intent: listingTypeEnum("intent"), budgetMin: numeric("budget_min", { precision: 16, scale: 2 }), budgetMax: numeric("budget_max", { precision: 16, scale: 2 }), currency: text("currency").notNull().default("EGP"), preferredAreas: jsonb("preferred_areas").notNull().default([]), bedrooms: integer("bedrooms"), timing: text("timing"), qualification: text("qualification").notNull().default("new"), assigneeId: text("assignee_id").references(() => users.id), source: providerEnum("source").notNull(), notes: text("notes"), ...timestamps,
}, (table) => [uniqueIndex("lead_conversation_unique").on(table.conversationId), index("lead_org_status_idx").on(table.organizationId, table.qualification)]);
export const replyDrafts = pgTable("reply_drafts", {
  id: text("id").primaryKey(), organizationId: organizationId(), conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }), sourceMessageId: text("source_message_id").notNull().references(() => messages.id), conversationVersion: integer("conversation_version").notNull(), language: text("language").notNull().default("ar-EG"), intent: text("intent").notNull(), text: text("text").notNull(), finalText: text("final_text"), listingIds: jsonb("listing_ids").notNull().default([]), leadUpdates: jsonb("lead_updates").notNull().default({}), proposedAction: text("proposed_action").notNull().default("NONE"), confidence: numeric("confidence", { precision: 4, scale: 3 }).notNull(), requiresHuman: boolean("requires_human").notNull().default(true), reasonCodes: jsonb("reason_codes").notNull().default([]), status: draftStatusEnum("status").notNull().default("pending"), reviewerAction: text("reviewer_action"), reviewerId: text("reviewer_id"), reviewedAt: timestamp("reviewed_at", { withTimezone: true }), failureReason: text("failure_reason"), agentVersionId: text("agent_version_id"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("draft_review_queue_idx").on(table.organizationId, table.status, table.createdAt)]);
export const feedbackEvents = pgTable("feedback_events", {
  id: text("id").primaryKey(), organizationId: organizationId(), draftId: text("draft_id").notNull().references(() => replyDrafts.id, { onDelete: "cascade" }), action: text("action").notNull(), originalText: text("original_text").notNull(), finalText: text("final_text"), context: jsonb("context").notNull().default({}), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const knowledgeEntries = pgTable("knowledge_entries", {
  id: text("id").primaryKey(), organizationId: organizationId(), kind: text("kind").notNull(), title: text("title").notNull(), content: text("content").notNull(), status: knowledgeStatusEnum("status").notNull().default("draft"), sourceDraftId: text("source_draft_id"), createdBy: text("created_by").notNull(), reviewedBy: text("reviewed_by"), ...timestamps,
});
export const agentVersions = pgTable("agent_versions", {
  id: text("id").primaryKey(), organizationId: organizationId(), version: text("version").notNull(), status: text("status").notNull().default("draft"), knowledgeIds: jsonb("knowledge_ids").notNull().default([]), playbook: text("playbook").notNull(), evaluationScore: integer("evaluation_score"), activatedAt: timestamp("activated_at", { withTimezone: true }), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("agent_org_version_unique").on(table.organizationId, table.version)]);
export const evaluationRuns = pgTable("evaluation_runs", {
  id: text("id").primaryKey(), organizationId: organizationId(), agentVersionId: text("agent_version_id").notNull().references(() => agentVersions.id), status: text("status").notNull(), score: integer("score").notNull(), results: jsonb("results").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const calendarConnections = pgTable("calendar_connections", {
  id: text("id").primaryKey(), organizationId: organizationId(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), provider: text("provider").notNull().default("google"), accountEmail: text("account_email").notNull(), calendarId: text("calendar_id").notNull().default("primary"), encryptedRefreshToken: text("encrypted_refresh_token"), encryptedAccessToken: text("encrypted_access_token"), expiryDate: timestamp("expiry_date", { withTimezone: true }), status: text("status").notNull(), lastSyncAt: timestamp("last_sync_at", { withTimezone: true }), ...timestamps,
});
export const appointments = pgTable("appointments", {
  id: text("id").primaryKey(), organizationId: organizationId(), contactId: text("contact_id").notNull().references(() => contacts.id), conversationId: text("conversation_id").references(() => conversations.id), listingId: text("listing_id").notNull().references(() => listings.id), agentId: text("agent_id").notNull().references(() => users.id), start: timestamp("start", { withTimezone: true }).notNull(), end: timestamp("end", { withTimezone: true }).notNull(), timezone: text("timezone").notNull().default("Africa/Cairo"), status: appointmentStatusEnum("status").notNull().default("proposed"), syncStatus: text("sync_status").notNull().default("pending"), googleEventId: text("google_event_id"), syncError: text("sync_error"), notes: text("notes"), ...timestamps,
}, (table) => [index("appointment_org_start_idx").on(table.organizationId, table.start), index("appointment_agent_start_idx").on(table.agentId, table.start)]);
export const appointmentEvents = pgTable("appointment_events", {
  id: text("id").primaryKey(), organizationId: organizationId(), appointmentId: text("appointment_id").notNull().references(() => appointments.id, { onDelete: "cascade" }), actorId: text("actor_id"), action: text("action").notNull(), previousValue: jsonb("previous_value"), nextValue: jsonb("next_value"), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const calendarSyncState = pgTable("calendar_sync_state", {
  id: text("id").primaryKey(), organizationId: organizationId(), calendarConnectionId: text("calendar_connection_id").notNull().references(() => calendarConnections.id, { onDelete: "cascade" }), syncToken: text("sync_token"), channelId: text("channel_id"), resourceId: text("resource_id"), expiration: timestamp("expiration", { withTimezone: true }), lastSyncAt: timestamp("last_sync_at", { withTimezone: true }), error: text("error"), ...timestamps,
});
export const automationRules = pgTable("automation_rules", {
  id: text("id").primaryKey(), organizationId: organizationId(), provider: providerEnum("provider"), intent: text("intent").notNull(), enabled: boolean("enabled").notNull().default(false), minimumEvaluationScore: integer("minimum_evaluation_score").notNull().default(90), ...timestamps,
}, (table) => [uniqueIndex("automation_org_provider_intent_unique").on(table.organizationId, table.provider, table.intent)]);
