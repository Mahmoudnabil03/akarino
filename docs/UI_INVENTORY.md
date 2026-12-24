# Akarino UI Inventory — Step 0 checklist

Source of truth: the repository files themselves (read 2026-12-24). Roles: **A** = Admin, **M** = Manager, **S** = Sales Agent (`Role = "admin" | "manager" | "agent"`, `server/db/types.ts:1`).

Role notation: "All" = visible to every role in the UI. Server-side permission enforcement lives in `server/actions/*` and `server/auth/access.ts` (`scopeState`) and is **out of scope** for this redesign — nothing below describes a change to it. Items marked "UI-gated" have an explicit `user.role === ...` check in the component.

Legend: [K] = keyboard shortcut, [U] = URL param (deep link), [S] = localStorage key.

---

## 1. Global shell — `components/layout/app-shell.tsx` (mounted by `app/(dashboard)/layout.tsx`)

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 1.1 | Brand logo + "مكتب المبيعات العقارية" (link → `/today`) | Home link, brand lockup | All |
| 1.2 | Sidebar collapse toggle (desktop-only) [S: `akarino-sidebar-collapsed`] | Minimizes rail to icons; persists per browser | All |
| 1.3 | Nav group "مساحة العمل": اليوم `/today`, الرسائل `/inbox` (unread badge), مراجعة الردود `/review` (pending badge), الوحدات `/inventory`, المعاينات `/calendar`, العملاء المحتملون `/leads` | Main navigation with live count badges | All |
| 1.4 | Nav group "الجودة والتحكم": تدريب الوكيل `/ai-studio`, التقارير `/analytics` | Secondary navigation | All |
| 1.5 | Nav group "المنظمة": الإعدادات `/settings` (single item — see open question Q1) | Settings navigation | All |
| 1.6 | "الوضع تحت الإشراف" card (sidebar footer) | Static reassurance text; no link | All |
| 1.7 | Footer row: "بيئة تجريبية آمنة" + "N معاينات اليوم" count | Demo label + today's viewing count; no link | All |
| 1.8 | Mobile: hamburger open button + dark overlay close [K: Escape closes drawer] | Mobile nav | All |
| 1.9 | Global search button "ابحث عن عميل أو وحدة…" [K: Ctrl+K / Cmd+K] | Opens search modal | All |
| 1.10 | Search modal: input, conversation results → `/inbox?conversation={id}` [U], listing results → `/inventory?listing={id}` [U], empty hints | Global search over contacts/conversations/listings | All |
| 1.11 | Language switch (AR ⇄ EN) | Sets cookie + refreshes; toggles `dir` | All |
| 1.12 | Theme toggle (dark ⇄ light) [S: `akarino-theme`] | Applies `data-theme` | All |
| 1.13 | "الإرسال التلقائي متوقف" pill (link → `/settings?tab=automation`) | Always-on safety indicator; CSS-hidden below 1180px | All |
| 1.14 | Integration warnings icon (conditional, link → `/settings?tab=integrations`) | Shown when channels need attention or appointments have sync failures | All |
| 1.15 | Notifications bell dropdown (last 8, unread badge, each item navigates to `notification.href`) | Notification list | All (scoped by `canAccessNotification`) |
| 1.16 | User menu dropdown: name/title/email; "إعدادات المنظمة" → `/settings?tab=organization`; "البيانات والخصوصية" → `/settings?tab=privacy`; "تسجيل الخروج" (Firebase signOut + `logoutAction`) | Account menu | All |

Support files (no visible controls, do not touch behavior): `components/layout/realtime-refresh.tsx` (revision polling + Supabase realtime), `components/auth/firebase-session-sync.tsx`, `components/i18n/*` (provider, LocalizedTree, ServerLocalized, LanguageSwitch), `components/theme/theme-toggle.tsx`, `components/brand/brand-logo.tsx`.

---

## 2. Today — `app/(dashboard)/today/page.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 2.1 | Page header: greeting + office-day date | Context | All |
| 2.2 | "محادثة تجريبية" button (link → `/inbox?simulator=true`) | Opens inbox with simulator modal | **A (UI-gated)** |
| 2.3 | "مراجعة الردود" primary button + pending count (link → `/review`) | Main CTA | All |
| 2.4 | Amber pending banner ("قرارك مطلوب…") + "ابدأ بالأقدم" (link → `/review?draft={id}`) [U] | Jump to oldest pending draft | All |
| 2.5 | Stats row (4 linked tiles): بانتظار المراجعة → `/review`; رسائل غير مقروءة → `/inbox`; معاينات اليوم → `/calendar`; عملاء مؤهلون → `/leads` | Key metrics. **Note:** qualified tile's note currently shows *available units* count (Step 3 changes this) | All |
| 2.6 | "طابور المراجعة" panel: up to 5 pending drafts (avatar, channel, intent, confidence, age) each with "مراجعة" → `/review?draft={id}`; "عرض الكل" → `/review`; empty state | Review queue | All |
| 2.7 | "خط اليوم" panel: today's appointments timeline → `/calendar?appointment={id}`; calendar icon → `/calendar`; empty state "إضافة معاينة" → `/calendar?new=true` | Today's timeline | All |
| 2.8 | "العملاء الجدد والمؤهلون" panel: qualified leads → `/leads?lead={id}`; "إدارة العملاء" → `/leads`; due follow-ups (overdue/due badges) → `/leads?lead={id}` | Leads summary | All |
| 2.9 | "صحة النظام والتكاملات" panel: failed sends → `/review?status=failed`; channel warnings → `/settings?tab=integrations`; simulator-ready note | System health | All (simulator note **A only**) |
| 2.10 | `components/today/development-news.tsx`: news grid + "تحديث الأخبار" (`refreshDevelopmentNewsAction`) + external article links | Development news | All |
| 2.11 | Footer line: "آخر تحديث للمخزون…" | Static info | All |

---

## 3. Messages (Inbox) — `app/(dashboard)/inbox/page.tsx`, `components/inbox/inbox-workspace.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 3.1 | Conversation list: search input; channel filter (all/simulator/whatsapp/messenger/instagram/youtube/tiktok); status filter (unread/review/human; **"غير مسند" option A-only**) | List filtering | All |
| 3.2 | Conversation rows (avatar, channel icon, unread/awaiting-assignment/review/human-mode badges) → select, `router.replace('/inbox?conversation={id}')` [U] | Conversation switch | All |
| 3.3 | "مسح المرشحات" (in list empty state) | Resets filters | All |
| 3.4 | Header: mobile list button; contact name/channel/reply-window | Pane header | All |
| 3.5 | `AssignAgentControl` (header, container ≥780px) — "إسناد مسؤول / إعادة الإسناد" dropdown + "إلغاء الإسناد", confirm modals (`assignConversationAction`) | Assignment | **A (UI-gated)** |
| 3.6 | "رد العميل" play button → opens `SimulatorModal` in "current conversation" mode | Admin test tool | **A (UI-gated)** |
| 3.7 | "تولي المحادثة" / "استئناف الوكيل" / pause icon (`setConversationModeAction` human/supervised/paused) + amber mode banner | Conversation AI mode | All (server enforces `canMutateConversation`) |
| 3.8 | Mobile "بيانات العميل" button → context drawer | Mobile | All |
| 3.9 | Message list: incoming/outgoing bubbles, delivery states (sent/pending/failed/uncertain), system separators, internal-note cards | Messages | All |
| 3.10 | "إعادة تحليل الرسالة" link on failed/skipped processing (`retryMessageAnalysisAction`) | Retry analysis | All |
| 3.11 | Composer tabs: "رد يدوي" / "ملاحظة داخلية"; textarea [K: **Ctrl+Enter** sends]; "إرسال الرد" (`sendManualReplyAction`) / "حفظ الملاحظة" (`addInternalNoteAction`) | Manual reply / note | All |
| 3.12 | "توليد مسودة جديدة" (when no active draft) (`regenerateDraftAction`) | Regenerate | All |
| 3.13 | "أو اكتب ردًا يدويًا / ملاحظة داخلية" toggle under pending draft | Show manual composer | All |
| 3.14 | Embedded `DraftReviewCard` for the pending draft (see 4.4) | Approve/reject inline | All |
| 3.15 | Context panel (xl+, mirrored in mobile drawer): tabs "سياق العميل" / "سجل النشاط" | Customer context | All |
| 3.16 | Context → contact card (name, @username, phone, email, marketing-consent badge) | Contact info | All |
| 3.17 | Context → الإسناد: `AssignmentSummary` + `AssignAgentControl` (A) + `AssignmentHistory` | Assignment | Summary All; controls **A** |
| 3.18 | Context → التأهيل form: intent/bedrooms/budgetMax/areas/timing/qualification/assignee (`updateLeadAction`; assignee select disabled for non-admins) | Lead qualification | All |
| 3.19 | Context → تسميات العميل: `LeadLabels` (confirm/dismiss/add manual → `decideLeadLabelAction`; auto `refreshLeadLabelsAction`) | Lead labels | All |
| 3.20 | Context → `InternalNotes`: textarea + "حفظ الملاحظة" (`addInternalNoteAction`) + notes list | Internal notes | All |
| 3.21 | Context → "جدولة زيارة المكتب" → `/calendar?newOffice=true&contact={id}&conversation={id}` [U] | Office visit | All |
| 3.22 | Context → "وحدات مرتبطة ومطابقة" cards → `/inventory?listing={id}` | Listings | All |
| 3.23 | Context → المعاينات list → `/calendar?appointment={id}`; "إضافة" → `/calendar?new=true&contact={id}&conversation={id}` | Appointments | All |
| 3.24 | Empty state (no conversation selected) + "محادثة تجريبية" button | Empty state | Button **A only** |
| 3.25 | Floating "محاكاة رسالة" button (bottom-left) → `SimulatorModal` | Admin test tool | **A (UI-gated)** |
| 3.26 | `components/inbox/simulator-modal.tsx`: new/current target toggle, name, type (private/comment), text + 4 sample chips, "إرسال إلى صندوق الوارد" (`simulateIncomingAction`) | Message simulator | **A (UI-gated)** |

---

## 4. Reply review — `app/(dashboard)/review/page.tsx`, `components/review/review-workspace.tsx`, `components/review/draft-review-card.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 4.1 | Page header + "الإرسال التلقائي متوقف" text + "رسالة تجريبية" → `/inbox?simulator=true` | Header | Text All; button **A** |
| 4.2 | Filter sidebar: status select with counts (pending/edited/approved/rejected/stale/sent/failed/all), search, channel, type, "مرشحات متقدمة" toggle → assignee/intent/confidence/reason/status selects, "مسح المرشحات" | Draft filtering | All |
| 4.3 | Draft list (channel, contact, preview, status badge, intent, confidence) → select, `router.replace('/review?draft={id}')` [U]; also honors `?status=` [U] | Queue | All |
| 4.4 | Detail pane: contact header + "فتح المحادثة" → `/inbox?conversation={id}`; context messages ("السياق الذي بنى عليه الوكيل المسودة"); stale-context warning; guardrail footnote | Review context | All |
| 4.5 | `DraftReviewCard`: status/intent/confidence header; reason-code badges; processing badge + "إعادة تحليل الرسالة" | Draft card | All |
| 4.6 | Automation block: stage update + "التراجع" (`undoAutomaticStageAction`); stage suggestion + "قبول المقترح" (`acceptStageSuggestionAction`) / "رفض" / "مراجعة العميل" → `/leads?lead={id}`; booking status + "فتح الموعد" → `/calendar?officeVisit=` or `?appointment=` + "التراجع عن الحجز" (`undoAutomaticBookingAction`) + "مراجعة الموعد" → `/calendar?new(Office)=true&…` [U] | Automation review | All |
| 4.7 | Listing facts used in the reply (code, area, price, availability badge) | Verify data | All |
| 4.8 | Knowledge sources `<details>` | Provenance | All |
| 4.9 | Draft textarea (4000 char counter) + "اعتماد وإرسال / تعديل وإرسال" (`approveDraftAction`) + "رفض المسودة" (`rejectDraftAction`) + "تولي المحادثة" (`setConversationModeAction`) | Human decision | All |
| 4.10 | Failure reason alert; reviewer footer ("راجعها …") | Feedback | All |

---

## 5. Units (Inventory) — `app/(dashboard)/inventory/page.tsx`, `components/inventory/inventory-workspace.tsx`

No UI role gating on this page (server actions enforce permissions).

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 5.1 | "تنزيل القالب" → `/api/inventory/template` | CSV/XLSX template | All |
| 5.2 | "استيراد Excel / CSV" → 4-step import modal: file picker (`previewInventoryImportAction`), column-mapping table, row preview + "تنزيل تقرير كل الصفوف" → `/api/inventory/imports/{id}/errors`, "اعتماد وتحديث المخزون" (`commitInventoryImportAction`), result step | Import wizard | All |
| 5.3 | "إضافة وحدة" → listing drawer form (`saveListingAction`): externalId, type, title, description, status, price, rent fields (paymentFrequency/deposit/minimumLeaseMonths) or sale fields (downPayment/installmentsAvailable/installmentMonths), city, neighborhood, bedrooms, bathrooms, area, floor, amenities, images, furnished, parking; validation errors inline | Create/edit unit | All |
| 5.4 | Stats row: إجمالي / متاحة / للإيجار / للبيع | Counts | All |
| 5.5 | Filter bar: search (q), type, status, area selects [U: `?q=&type=&status=&area=`]; results count | Filtering (synced to URL) | All |
| 5.6 | TanStack table: sortable price & updatedAt; per-row status `<select>` (`setListingStatusAction`); row click / pencil → edit drawer; mobile card fallback | Table | All |
| 5.7 | "آخر عمليات الاستيراد" panel (manager+ data only per `scopeState`): summary badges + "تقرير النتيجة" link | Import history | A/M (S gets empty array) |

---

## 6. Viewings (Calendar) — `app/(dashboard)/calendar/page.tsx`, `components/calendar/calendar-workspace.tsx`, `components/calendar/office-visit-drawer.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 6.1 | "زيارة مكتب جديدة" → `OfficeVisitDrawer`; "معاينة جديدة" → appointment drawer | Create | All |
| 6.2 | Filter bar: agent, listing, type, status, sync selects + count badge | Filtering | All |
| 6.3 | "زيارات المكتب اليوم" panel: "تقويمي" / "تقويم الفريق" buttons; today's visit rows → open drawer | Office visits | All (S sees own visits via `scopeState`) |
| 6.4 | FullCalendar (month/week/day/agenda; AR/EN locale; RTL) — event click opens drawer, date click opens new appointment; honors `?appointment=`, `?new=true`, `?officeVisit=`, `?newOffice=true`, `?contact=`, `?conversation=`, `?time=` [U] | Calendar | All |
| 6.5 | "الأقرب أولًا" sidebar (upcoming 6) → open appointment | Upcoming | All |
| 6.6 | Legend + timezone/business-hours line | Static | All |
| 6.7 | Appointment drawer: sync status block ("مزامنة" → `retryCalendarSyncAction`), "تسجيل أن المعاينة تمت" (`setAppointmentStatusAction completed`), "فتح محادثة العميل" → `/inbox?conversation={id}`, form (`saveAppointmentAction`: contact, listing, agent, start, end, notes), "إلغاء المعاينة" (`setAppointmentStatusAction cancelled`), "حفظ وإعادة الجدولة" / "تأكيد المعاينة", "إغلاق" | Manage appointment | All |
| 6.8 | `OfficeVisitDrawer`: form (`saveOfficeVisitAction`: contact, agent, start, duration, location, notes), "حفظ الزيارة", "إلغاء الزيارة" / "تمت الزيارة" (`closeOfficeVisitAction`) | Manage office visit | All |

---

## 7. Leads — `app/(dashboard)/leads/page.tsx`, `components/leads/leads-workspace.tsx`, `lead-stage-groups.tsx`, `lead-labels.tsx`, `components/assignment/assignment-ui.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 7.1 | "عميل عبر المحاكي" → `/inbox?simulator=true` | Admin test tool | **A (UI-gated)** |
| 7.2 | 6 stage stat buttons (new/qualifying/qualified/viewing/won/lost) — click filters by qualification | Stage filter | All |
| 7.3 | Filter bar: search, intent, qualification, source, **assignment filter (hidden for S)**, agent | Filtering | All |
| 7.4 | View toggle: "المراحل" (stage group cards) / "الجدول" (table) | View mode | All |
| 7.5 | Lead card / table row → opens lead drawer (`?lead={id}` [U] deep link honored) | Select lead | All |
| 7.6 | Drawer → بيانات التواصل: consent badge + form (`updateContactAction`: name/phone/email/consent) + "حفظ التواصل" | Contact | All |
| 7.7 | Drawer → الإسناد: `AssignmentSummary`, `AssignAgentControl` (assign/unassign + confirm modals; `assignLeadAction`), `AssignmentHistory` | Assignment | Summary/History All; controls **A** |
| 7.8 | Drawer → تسميات العميل: `LeadLabels` (confirm/dismiss/manual add; auto-refresh) | Labels | All |
| 7.9 | Drawer → الاحتياج والتأهيل form (`updateLeadAction`): intent, bedrooms, budgetMin/Max, areas, timing, **metaLeadId + metaFbc (Meta Lead Ads fields)**, followUpAt, qualification, assignee (select disabled unless A), notes + "حفظ ملف العميل" | Lead profile | All |
| 7.10 | Drawer → "فتح المحادثة" → `/inbox?conversation={id}` | Jump to inbox | All |
| 7.11 | Drawer → "وحدات مطابقة حالية" (matched listings) → `/inventory?listing={id}`; "معاينة جديدة" → `/calendar?new=true&contact={id}&conversation={id}` | Recommendations | All |
| 7.12 | Drawer → المعاينات list → `/calendar?appointment={id}` | Appointments | All |

**Note for Step 3:** there is **no standalone "assign leads" screen**. Assignment exists only as `AssignAgentControl` inside the lead drawer, inbox header, and conversation context, plus the leads-page assignment *filter*. See open question Q2.

---

## 8. Agent training (AI Studio) — `app/(dashboard)/ai-studio/page.tsx`, `components/ai-studio/ai-studio-workspace.tsx`, `knowledge-library.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 8.1 | Header + active-version badge; 3 stat cards (supervision on / proposed lessons / last evaluation) | Overview | All |
| 8.2 | Tab "دليل البيع والنبرة": playbook textarea + "حفظ دليل البيع" (`updatePlaybookAction`); tone example; fixed limits box | Playbook | Edit **A only** (textarea/save disabled otherwise) |
| 8.3 | Tab "المعرفة والدروس": search + kind/status filters; "إضافة معرفة" (disabled for S); entry cards with "عرض وتعديل" (disabled for S), "اعتماد" / "رفض" (**A only**, `setKnowledgeStatusAction`) | Knowledge CRUD | Mixed |
| 8.4 | Knowledge editor modal (`saveKnowledgeAction`): kind, title, content, expiry date, `LaunchFields` (9 launch fields), "أرشفة العنصر" (**A only**, edit mode) | Knowledge editor | Mixed |
| 8.5 | Tab "مكتبة المشروعات" (`KnowledgeLibrary`): search, "عرض العروض المنتهية" checkbox, 5 filters (location/developer/unitType/year/max price), grouped launch details | Project library | All |
| 8.6 | Tab "النسخ والتقييم": "نسخة من المعرفة المعتمدة" (`createAgentVersionAction`, **A**); versions table with "تقييم" (`runEvaluationAction`), "تفعيل / رجوع" (`activateAgentVersionAction`, **A**); selected-version results panel | Versions | Mixed |
| 8.7 | Tab "مختبر الاختبار": test message textarea, type select, sample chips, "توليد اختبار" (`testAgentAction`), structured output + JSON details | Test lab | All |
| 8.8 | Tab "التحكم في التلقائي": global-off banner (disabled switch), per-intent rules (disabled switches), prerequisites list | Automation control (read-only) | All |

---

## 9. Reports (Analytics) — `app/(dashboard)/analytics/page.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 9.1 | Range switch 7/30/90 days (links `/analytics?days={n}`) [U] | Period | All |
| 9.2 | "تصدير CSV" → `/api/analytics/export?days={n}` | Export | All |
| 9.3 | Stats row: approval latency / approve-without-edit % / edit rate / confirmed viewings | Metrics | All |
| 9.4 | "العملاء المؤهلون حسب القناة" bar list; "جودة المراجعة" stacked bar + legend; "رحلة المعاينات"; "أسباب التدخل البشري"; "صحة الإرسال والمزامنة" | Panels | All |
| 9.5 | "تقرير المسؤولين" table (`buildAgentReport`) | Agent report | **A only** |
| 9.6 | "عبء العمل وجودة الفريق" table (all active members) | Workload | All |

---

## 10. Settings (Organization) — `app/(dashboard)/settings/page.tsx`, `components/settings/settings-workspace.tsx`, `meta-capi-overview.tsx`

Honors `?tab=`, `?connected=`, `?error=`, `?reason=`, `?provider=` [U]. Tabs: organization / team / integrations / notifications / automation / privacy / audit.

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 10.1 | Connected banner + integration error banner (+ "إعادة المحاولة بصلاحيات كاملة" → `/api/oauth/meta/start?provider=…`) | OAuth feedback | All |
| 10.2 | Tab "المنظمة وساعات العمل": form (name, email, phone, timezone, business hours, retentionDays) + "حفظ الإعدادات" (`updateOrganizationAction`) | Org settings | Fields/save **A only** (disabled otherwise) |
| 10.3 | Tab "الفريق والأدوار": pending join requests (role select + "موافقة" / "رفض", `approveTeamMemberAction` / `rejectTeamMemberAction`); member search; "إضافة عضو" modal (`addTeamMemberAction`); per-manager "كل السجلات" switch (`setViewAllAction`); "تعطيل / تفعيل" (`toggleTeamMemberAction`) | Team management | Controls **A only** (S doesn't see pending section data — emails blanked by `scopeState`) |
| 10.4 | Tab "القنوات والتقويم": `MetaCapiOverview` (status badge, event list, Events Manager link); channel cards — Facebook/Instagram "ربط / إعادة ربط" → `/api/oauth/meta/start?provider=`, "فصل" (**A**, `disconnectChannelAction`); WhatsApp "ربط" modal / "فصل" (**A**, `connectWhatsAppAction`); YouTube "ربط Google" → `/api/oauth/google/start`; TikTok disabled "يتطلب منح API رسمي"; simulator "جاهز للاختبار" badge | Channels | Mixed (most actions **A**) |
| 10.5 | Tab (cont.) "تقويمات Google": "ربط تقويم" → `/api/oauth/google/start`; per-connection calendarId form (`updateCalendarConnectionAction`) + "حفظ" + "فصل" (`disconnectGoogleAction`) | Calendar connections | Own connection for all; others admin-scoped |
| 10.6 | Tab (cont.) "عناوين الـ webhook": 3 read-only URLs + copy buttons | Webhook setup | All (secrets stay server-side) |
| 10.7 | Tab "التنبيهات": 4 rule switches (`updateNotificationsAction`), "تعليم الكل كمقروء" (`markNotificationsReadAction`) | Notification rules | Switches/save **disabled for S** |
| 10.8 | Tab "الإشراف والتلقائي": global-off panel (disabled switch), two info cards, "فتح ضوابط الجودة في تدريب الوكيل" → `/ai-studio` | Supervision (read-only) | All |
| 10.9 | Tab "الخصوصية والبيانات": retention stats; privacy/terms links; "تنزيل نسخة JSON" → `/api/settings/export`; "حذف بيانات عميل" modal (**A**, `deleteContactDataAction`, name-typing confirmation); "تهيئة مساحة نظيفة" modal (**A**, `initializeProductionDataAction`, "INITIALIZE" confirmation); "إعادة ضبط العرض" modal (**A**, `resetDemoAction`) | Privacy & danger zone | Mixed |
| 10.10 | Tab "سجل التدقيق": action search + audit table | Audit log | Table **A only**; others see locked empty state |

---

## 11. Login — `app/(auth)/login/page.tsx`, `login-form.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 11.1 | Brand lockup + language switch + theme toggle | Header | — |
| 11.2 | Email/password form (`loginAction` or `firebaseLoginAction`), show/hide password, error alert, friendly Firebase error mapping | Sign in | — |
| 11.3 | Demo-mode prefill box (email + password shown) | Demo convenience | shown when `env.isDemo && !hasFirebaseAuth` |
| 11.4 | "متابعة باستخدام Google" (`firebaseGoogleAuthAction`) + optional "رمز إعداد مدير النظام" field | Google sign-in / first-admin bootstrap | when Firebase configured |
| 11.5 | "إعادة إرسال رسالة التحقق" (`sendEmailVerification`) | Verification resend | conditional |
| 11.6 | "إنشاء حساب عبر Google" → `/signup`; "سياسة الخصوصية" → `/privacy`; "شروط الاستخدام" → `/terms`; security note | Links | — |
| 11.7 | Hero image panel (desktop) with brand copy | Marketing | — |

## 12. Signup — `app/(auth)/signup/page.tsx`, `signup-form.tsx`

| # | Item | What it does | Roles |
|---|------|--------------|-------|
| 12.1 | Google signup (`firebaseGoogleSignUpAction`) with email-verification gate | Join request | — |
| 12.2 | Email signup form (name, email, password, confirm; client-side validation; `firebaseEmailSignUpAction`) | Join request | — |
| 12.3 | Pending-approval notice state + "العودة إلى تسجيل الدخول" → `/login` | State | — |
| 12.4 | "تسجيل الدخول" → `/login`; privacy/terms links; disabled-state notice when Firebase off | Links | — |

## 13. Legal / misc pages

| # | Item | File | Notes |
|---|------|------|-------|
| 13.1 | Privacy policy (`/privacy`, supports `?lang=en`) | `app/privacy/page.tsx` + `components/legal/legal-document.tsx` | AR/EN toggle buttons, theme toggle, cross-links |
| 13.2 | Terms of use (`/terms`) | `app/terms/page.tsx` | same component |
| 13.3 | 404 page | `app/not-found.tsx` | "العودة إلى اليوم" → `/today` |
| 13.4 | Dashboard error boundary | `app/(dashboard)/error.tsx` | "إعادة المحاولة" (reset) |
| 13.5 | Dashboard loading skeleton | `app/(dashboard)/loading.tsx` | pulse placeholders |
| 13.6 | `/` → redirect `/today` | `app/page.tsx` | — |

---

## 14. Shared UI primitives (style targets for Steps 1+)

| Component | File | Current style hook |
|---|---|---|
| Button (variants: primary/secondary/ghost/amber/danger; sizes sm/lg; loading spinner) | `components/ui/button.tsx` | `.btn`, `.btn-*` in `app/globals.css` |
| Badge (neutral/green/amber/red/blue/white, dot) | `components/ui/badge.tsx` | `.badge-*` |
| Modal + Drawer (Radix Dialog) | `components/ui/modal.tsx` | `.dialog-*`, `.drawer-*` |
| EmptyState | `components/ui/empty-state.tsx` | `.empty-state` |
| PageHeader | `components/ui/page-header.tsx` | `.page-header` |
| Toast provider | `components/ui/toast.tsx` | `.toast*` |
| ChannelIcon | `components/ui/channel-icon.tsx` | lucide icons |
| Tabs / Switch usage | Radix in settings & ai-studio | `.tabs-*`, `.switch-*` |

All tokens live in `app/globals.css`: `:root`/`[data-theme="light"]` and `[data-theme="dark"]` custom properties mapped through `@theme inline` to Tailwind utilities. Current dark palette is maroon-tinted (`--canvas:#120d0c`, `--sidebar:#190a0b`); light is warm off-white. Smallest text in use today: 10px–11px in several places (timestamps, hints, supervised card) — Step 1 must raise these to ≥12px.

## 15. Server actions & API routes touched by UI (reference only — DO NOT MODIFY)

- `server/actions/`: `auth.ts` (login/firebase/signup/logout), `conversations.ts` (send reply, notes, drafts approve/reject/regenerate, mode, retry, assign conversation, simulate incoming, undo automation), `leads.ts` (update lead/contact, assign lead, delete contact data), `calendar.ts` (save appointment, status, retry sync), `inventory.ts` (save listing, status, import preview/commit), `settings.ts` (org, team, channels, calendar, notifications, reset, production init), `knowledge.ts` (playbook, knowledge CRUD/status, versions, evaluate, test), `office-visits.ts`, `lead-labels.ts`, `development-news.ts`, `language.ts`.
- `app/api/`: analytics/export, health, internal/jobs/*, internal/webhooks/meta/process, inventory/*, jobs/youtube, oauth/google/*, oauth/meta/*, revision, settings/export, simulator/messages, webhooks/meta, webhooks/meta/data-deletion, webhooks/tiktok.

## 16. Invariants to preserve in every step

- URL params: all `[U]` above (deep links from notifications, drafts, calendar, settings OAuth callbacks).
- Shortcuts: Ctrl/Cmd+K (search), Escape (mobile nav; Radix dialogs), Ctrl+Enter (inbox composer send).
- Storage keys: `akarino-theme`, `akarino-sidebar-collapsed`, cookie `akarino-language`.
- RTL/LTR: `dir` switches with language; sidebar physically left in both directions; `.inbox-row` reversal; `LocalizedTree`/`ServerLocalized` wrapping.
- Meta Pixel (`app/layout.tsx`) and Facebook JSSDK scripts — untouched.
- Loading states: `Button loading`, `busy` keys, toasts, `role="alert"/"status"` regions.

---

## Open questions before Step 1

- **Q1.** The sidebar "المنظمة" group contains exactly one item (الإعدادات → `/settings`). Your brief said it "is cut off". Confirm there are no other intended items, or tell me what belongs there.
- **Q2.** Step 3 asks for an Admin "Assign leads" button opening "the existing leads assignment screen". No standalone assignment screen exists — assignment lives in `AssignAgentControl` (lead drawer / inbox / context) and the leads-page assignment filter. Options: (a) button links to `/leads` (admin then uses filter/drawer); (b) I add support for `?assignment=unassigned` as an initial filter state on the leads page (tiny, additive behavior change — needs your OK); (c) the button opens a new modal listing unassigned leads reusing `AssignAgentControl` (most work, new UI). Which do you want?
- **Q3.** Step 3: moving the "available units" count out of the Qualified-leads stat — proposing a small line under the stats row or inside the System-health panel. Any preference?
- **Q4.** Step 1 says light mode should use "clean neutral surfaces". Today's light theme is warm off-white (#f7f4f0 family). Confirm you want it changed to neutral gray, keeping the maroon brand accents.
- **Q5.** Confirm scope: I will only touch `app/**` UI files, `components/**`, and `app/globals.css`. `server/**`, `lib/**` (except pure display helpers if ever needed — will ask first), tests, and configs stay untouched.
