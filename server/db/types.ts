export type Role = "admin" | "manager" | "agent";
export type Provider = "simulator" | "whatsapp" | "messenger" | "instagram" | "tiktok" | "youtube";
export type ConversationType = "private" | "comment";
export type AiMode = "supervised" | "human" | "paused";
export type ListingType = "rent" | "sale";
export type ListingStatus = "draft" | "available" | "reserved" | "rented" | "sold" | "inactive";
export type DraftStatus = "pending" | "approved" | "rejected" | "stale" | "sent" | "failed";
export type AppointmentStatus = "proposed" | "confirmed" | "completed" | "cancelled";
export type SyncStatus = "not_connected" | "pending" | "synced" | "failed" | "conflict";
export type KnowledgeStatus = "draft" | "proposed" | "approved" | "rejected" | "archived";

export interface Organization {
  id: string;
  name: string;
  nameEn: string;
  slug: string;
  timezone: string;
  businessHours: { start: string; end: string; workdays: number[] };
  phone: string;
  email: string;
  retentionDays: number;
  notifications: { failedSends: boolean; newDrafts: boolean; appointments: boolean; dailyDigest: boolean };
  playbook: string;
}

export interface UserPermissions {
  // Explicitly grants a manager read-only visibility over all leads and conversations.
  // Admins always have full access; agents are always restricted to assigned records.
  viewAllLeads?: boolean;
}

export interface AssignmentHistoryEntry {
  fromAssigneeId?: string;
  toAssigneeId?: string;
  assignedBy: string;
  assignedAt: string;
}

export interface User {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  role: Role;
  canViewAll?: boolean;
  title: string;
  initials: string;
  active: boolean;
  // Set when someone requests access through the public sign-up page. Cleared once an admin
  // approves the request, so the team list can tell pending requests apart from disabled members.
  requestedAt?: string;
  permissions?: UserPermissions;
}

export interface ChannelConnection {
  id: string;
  organizationId: string;
  provider: Provider;
  accountName: string;
  status: "connected" | "disconnected" | "attention" | "unsupported";
  capabilities: string[];
  lastSyncAt?: string;
  detail: string;
}

export interface Listing {
  id: string;
  organizationId: string;
  externalId: string;
  type: ListingType;
  title: string;
  description: string;
  status: ListingStatus;
  price: number;
  currency: "EGP";
  paymentFrequency?: "monthly" | "quarterly" | "yearly";
  deposit?: number;
  minimumLeaseMonths?: number;
  utilitiesIncluded?: string;
  downPayment?: number;
  installmentsAvailable?: boolean;
  installmentMonths?: number;
  deliveryDate?: string;
  paymentPlanNotes?: string;
  country: string;
  city: string;
  neighborhood: string;
  addressVisible: boolean;
  address?: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  areaUnit: "sqm";
  floor?: number;
  furnished: boolean;
  amenities: string[];
  parking: boolean;
  images: string[];
  publicUrl?: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  organizationId: string;
  name: string;
  username: string;
  phone?: string;
  email?: string;
  consentToContact: boolean;
  avatarColor: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  organizationId: string;
  contactId: string;
  provider: Provider;
  type: ConversationType;
  externalThreadId: string;
  externalAccountId?: string;
  subject?: string;
  status: "open" | "waiting_review" | "resolved";
  aiMode: AiMode;
  assigneeId?: string;
  assignedBy?: string;
  assignedAt?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
  unread: number;
  version: number;
  lastMessageAt: string;
  replyWindowEndsAt?: string;
  createdAt: string;
}

export type MessageProcessingStatus = "pending" | "completed" | "failed" | "skipped";

export interface MessageProcessing {
  status: MessageProcessingStatus;
  reason?: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  organizationId: string;
  conversationId: string;
  externalId?: string;
  direction: "incoming" | "outgoing";
  kind: "text" | "note" | "system";
  text: string;
  authorId?: string;
  delivery: "received" | "pending" | "sent" | "failed" | "uncertain";
  providerResponse?: string;
  processing?: MessageProcessing;
  createdAt: string;
}

export interface Lead {
  id: string;
  organizationId: string;
  contactId: string;
  conversationId: string;
  intent?: ListingType;
  budgetMin?: number;
  budgetMax?: number;
  currency: "EGP";
  preferredAreas: string[];
  bedrooms?: number;
  timing?: string;
  qualification: "new" | "qualifying" | "qualified" | "viewing" | "won" | "lost";
  assigneeId?: string;
  assignedBy?: string;
  assignedAt?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
  followUpAt?: string;
  source: Provider;
  // Meta Lead Ads leadgen_id (15-17 digits), when the lead originated from a Facebook/Instagram
  // instant form. Sent as user_data.lead_id on Conversion Leads CRM events.
  metaLeadId?: string;
  // Meta click ID from the fbc cookie ("fb.1.<timestamp>.<random>"), when the visitor arrived via
  // a Meta ad. Sent as user_data.fbc on Conversion Leads CRM events; stored unhashed.
  metaFbc?: string;
  notes?: string;
  labelDecisions?: Partial<Record<import("@/lib/lead-labels").LeadLabel, import("@/lib/lead-labels").LabelDecision>>;
  labelAnalysis?: { version: number; intent?: ListingType; suggestions: import("@/lib/lead-labels").LabelSuggestion[] };
  updatedAt: string;
}

export type ReasonCode =
  | "PRICE_NEGOTIATION"
  | "LOW_CONFIDENCE"
  | "CUSTOMER_REQUESTED_HUMAN"
  | "APPOINTMENT_CONFIRMATION"
  | "PUBLIC_COMMENT_PRIVACY"
  | "CONTRACT_OR_PAYMENT"
  | "INVENTORY_UNCERTAINTY";

export interface LeadUpdates {
  intent?: ListingType;
  budgetMin?: number;
  budgetMax?: number;
  preferredAreas?: string[];
  bedrooms?: number;
  timing?: string;
}

export interface ReplyDraft {
  id: string;
  organizationId: string;
  conversationId: string;
  sourceMessageId: string;
  conversationVersion: number;
  language: "ar-EG";
  intent: string;
  text: string;
  finalText?: string;
  listingIds: string[];
  knowledgeIds?: string[];
  leadUpdates: LeadUpdates;
  proposedAction: "NONE" | "PROPOSE_APPOINTMENT" | "HUMAN_HANDOFF";
  confidence: number;
  requiresHuman: boolean;
  reasonCodes: ReasonCode[];
  status: DraftStatus;
  reviewerAction?: "approved" | "edited" | "rejected";
  reviewerId?: string;
  reviewedAt?: string;
  failureReason?: string;
  // True when the deterministic fallback produced this draft (model unavailable or output invalid).
  // Feeds the fallback-rate metric in AI Studio; absent on legacy drafts (treated as false).
  modelFallback?: boolean;
  // Structured analysis persisted for automation. Initial drafts receive it from the same
  // model call that wrote the reply; retries backfill it through the standalone analyzer.
  analysis?: import("@/lib/validation/schemas").MessageAnalysis;
  automation?: {
    stage?: Lead["qualification"];
    stageDecision: "none" | "suggest" | "applied" | "undone" | "rejected";
    previousStage?: Lead["qualification"];
    stageChangedAt?: string;
    stageResolvedBy?: string;
    evidence: string;
    confidence: number;
    knowledgeIds: string[];
    appointment: {
      status: "none" | "draft" | "booked" | "unassigned" | "conflict" | "undone";
      kind?: "office" | "viewing"; start?: string; visitId?: string; appointmentId?: string; undoneAt?: string;
    };
  };
  createdAt: string;
}

export type RejectionReasonCode = "wrong_price" | "wrong_listing" | "wrong_tone" | "missed_intent" | "too_long" | "other";

export interface FeedbackEvent {
  id: string;
  organizationId: string;
  // Empty for manual-reply feedback, which is not tied to a draft.
  draftId: string;
  action: "approved" | "edited" | "rejected" | "manual";
  originalText: string;
  finalText?: string;
  context: { intent: string; provider: Provider; listingIds: string[] };
  // Manual-reply capture: links the event to the conversation and the exact messages involved.
  conversationId?: string;
  sourceMessageId?: string;
  outboundMessageId?: string;
  // Structured rejection feedback collected in the review UI (optional, backward compatible).
  reasonCode?: RejectionReasonCode;
  reasonNote?: string;
  createdAt: string;
}

export type LearningSignalKind = "stage_won" | "stage_lost" | "stage_changed" | "appointment_completed" | "office_visit_completed";

/** Outcome-based learning signal. Never prompt-usable by itself; may seed proposed lessons after admin review. */
export interface LearningSignal {
  id: string;
  organizationId: string;
  kind: LearningSignalKind;
  leadId: string;
  conversationId?: string;
  sourceMessageId?: string;
  sourceDraftId?: string;
  value?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  createdBy: string;
}

export interface Appointment {
  id: string;
  organizationId: string;
  contactId: string;
  conversationId?: string;
  listingId: string;
  agentId: string;
  start: string;
  end: string;
  timezone: string;
  status: AppointmentStatus;
  syncStatus: SyncStatus;
  googleEventId?: string;
  syncError?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfficeVisit {
  id: string;
  organizationId: string;
  contactId: string;
  conversationId?: string;
  agentId: string;
  location: string;
  start: string;
  durationMinutes?: number;
  notes?: string;
  status: "confirmed" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

export interface CalendarConnection {
  id: string;
  organizationId: string;
  userId: string;
  provider: "google";
  accountEmail: string;
  calendarId: string;
  status: "connected" | "expired" | "disconnected";
  lastSyncAt?: string;
  // YouTube channel owned by this Google account, discovered by the polling job.
  // Used to route public comment replies through the correct connected account.
  youtubeChannelId?: string;
}

export type KnowledgeSource = "manual" | "draft_edit" | "manual_reply" | "rejection_correction" | "outcome";

export interface KnowledgeEntry {
  id: string;
  organizationId: string;
  kind: "faq" | "policy" | "example" | "lesson";
  title: string;
  content: string;
  status: KnowledgeStatus;
  sourceDraftId?: string;
  // Learning-loop provenance: where an auto-generated candidate came from, and the bounded
  // embedding used for semantic retrieval. Entries are only prompt-usable when `status` is approved.
  source?: KnowledgeSource;
  sourceConversationId?: string;
  sourceMessageId?: string;
  embedding?: number[];
  embeddingModel?: string;
  contentHash?: string;
  expiresAt?: string;
  approvedAt?: string;
  previousVersionId?: string;
  launch?: {
    developer: string; compound: string; name: string; location?: string; unitType?: string;
    startingPrice?: number; deliveryYear?: number; sourceName?: string; sourceSnippet?: string;
  };
  createdBy: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentVersion {
  id: string;
  organizationId: string;
  version: string;
  status: "draft" | "active" | "archived";
  knowledgeIds: string[];
  playbook: string;
  evaluationScore?: number;
  createdAt: string;
  activatedAt?: string;
}

export interface EvaluationResult {
  scenario: string;
  passed: boolean;
  detail: string;
}

export interface EvaluationRun {
  id: string;
  organizationId: string;
  agentVersionId: string;
  status: "passed" | "failed";
  score: number;
  results: EvaluationResult[];
  // Deterministic runs exercise the rule-based fallback; live runs call the real model with the
  // version's playbook and knowledge snapshot. Absent on legacy rows (treated as deterministic).
  mode?: "deterministic" | "live";
  model?: string;
  durationMs?: number;
  createdAt: string;
}

export interface InventoryImportRow {
  rowNumber: number;
  raw: Record<string, unknown>;
  action: "add" | "update" | "duplicate" | "invalid";
  normalized?: Partial<Listing> & { externalId: string };
  errors: string[];
}

export interface InventoryImport {
  id: string;
  organizationId: string;
  fileName: string;
  status: "preview" | "committed" | "failed";
  createdBy: string;
  createdAt: string;
  committedAt?: string;
  rows: InventoryImportRow[];
  summary: { add: number; update: number; duplicate: number; invalid: number };
}

export interface AuditLog {
  id: string;
  organizationId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, string | number | boolean | undefined>;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  organizationId: string;
  // When set, only this user receives the notification. When omitted, only admins see it.
  userId?: string;
  title: string;
  detail: string;
  kind: "review" | "warning" | "appointment";
  href: string;
  read: boolean;
  createdAt: string;
}

export interface AutomationRule {
  provider: Provider | "all";
  intent: string;
  enabled: boolean;
}

// Per-user saved news article. Headline/source/date are snapshotted so a bookmark
// survives the 30-day article pruning window.
export interface NewsBookmark {
  id: string;
  userId: string;
  url: string;
  headline: string;
  sourceName?: string;
  publishedAt?: string;
  createdAt: string;
}

export interface AppState {
  revision: number;
  organization: Organization;
  users: User[];
  channels: ChannelConnection[];
  listings: Listing[];
  contacts: Contact[];
  conversations: Conversation[];
  messages: Message[];
  leads: Lead[];
  drafts: ReplyDraft[];
  feedback: FeedbackEvent[];
  appointments: Appointment[];
  officeVisits?: OfficeVisit[];
  calendarConnections: CalendarConnection[];
  knowledge: KnowledgeEntry[];
  agentVersions: AgentVersion[];
  evaluations: EvaluationRun[];
  imports: InventoryImport[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  automation: { globalEnabled: boolean; rules: AutomationRule[] };
  developmentNews?: import("@/lib/development-news").NewsFeedState;
  learningSignals?: LearningSignal[];
  newsBookmarks?: NewsBookmark[];
}

export interface WebhookEventRecord {
  id: string;
  provider: Provider;
  externalEventId: string;
  rawPayload: string;
  status: "received" | "processed" | "failed" | "duplicate";
  error?: string;
  receivedAt: string;
  processedAt?: string;
}

export type CapiEventStatus = "pending" | "sending" | "sent" | "failed" | "skipped";

export interface CapiEventRecord {
  id: string;
  eventId: string;
  eventName: string;
  contentName?: string;
  leadId: string;
  stage: Lead["qualification"];
  eventTime: number;
  status: CapiEventStatus;
  attempts: number;
  retryable?: boolean;
  error?: string;
  fbtraceId?: string;
  lockedAt?: string;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivateIntegrationState {
  meta: Record<string, { encryptedToken: string; expiresAt?: string; connectedByFbUserId?: string }>;
  google: Record<string, { encryptedRefreshToken: string; encryptedAccessToken?: string; expiryDate?: number }>;
  webhookEvents: WebhookEventRecord[];
  unansweredAlerts?: string[];
  // Transactional outbox for Meta CRM Conversions API events. Never contains raw or hashed PII.
  capiEvents?: CapiEventRecord[];
}

export interface StoreData extends AppState {
  secrets: PrivateIntegrationState;
}
