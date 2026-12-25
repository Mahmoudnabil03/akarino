import type {
  AppState,
  Appointment,
  Contact,
  Conversation,
  Lead,
  Listing,
  Message,
  ReplyDraft,
  StoreData,
} from "./types";

const ORG = "org-akarino";
const ADMIN = "user-ahmed";
const MANAGER = "user-sara";
const AGENT = "user-youssef";

function atOffset(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function atToday(hour: number, minute = 0): string {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

const images = {
  one: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=82",
  two: "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1000&q=82",
  three: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=82",
  four: "https://images.unsplash.com/photo-1600607688969-a5bfcd646154?auto=format&fit=crop&w=1000&q=82",
  five: "https://images.unsplash.com/photo-1600573472550-8090b5e0745e?auto=format&fit=crop&w=1000&q=82",
  six: "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1000&q=82",
};

export const demoUsers = [
  { id: ADMIN, organizationId: ORG, name: "أحمد سامي", email: "admin@akarino.demo", role: "admin" as const, title: "مدير النظام", initials: "أ س", active: true },
  { id: MANAGER, organizationId: ORG, name: "سارة منصور", email: "sara@akarino.demo", role: "manager" as const, title: "مديرة المبيعات", initials: "س م", active: true },
  { id: AGENT, organizationId: ORG, name: "يوسف كمال", email: "youssef@akarino.demo", role: "agent" as const, title: "مسؤول مبيعات", initials: "ي ك", active: true },
  { id: "user-mariam", organizationId: ORG, name: "مريم عادل", email: "mariam@akarino.demo", role: "agent" as const, title: "مسؤولة مبيعات", initials: "م ع", active: true },
];

export const demoListings: Listing[] = [
  {
    id: "listing-104", organizationId: ORG, externalId: "NC-104", type: "rent", title: "شقة بحديقة خاصة في التجمع الخامس",
    description: "شقة أرضي مفروشة بحديقة خاصة داخل كومبوند هادئ، قريبة من شارع التسعين والخدمات.", status: "available", price: 32000, currency: "EGP",
    paymentFrequency: "monthly", deposit: 64000, minimumLeaseMonths: 12, utilitiesIncluded: "صيانة الكومبوند", country: "مصر", city: "القاهرة", neighborhood: "التجمع الخامس",
    addressVisible: false, address: "البنفسج، القاهرة الجديدة", bedrooms: 3, bathrooms: 2, area: 180, areaUnit: "sqm", floor: 0, furnished: true,
    amenities: ["حديقة خاصة", "تكييفات", "مطبخ مجهز", "أمن ٢٤ ساعة"], parking: true, images: [images.one, images.four], updatedAt: atOffset(-32),
  },
  {
    id: "listing-207", organizationId: ORG, externalId: "SZ-207", type: "sale", title: "شقة بإطلالة مفتوحة في الشيخ زايد",
    description: "شقة تشطيب كامل في الدور الخامس، بإطلالة مفتوحة ومساحات داخلية عملية.", status: "available", price: 6850000, currency: "EGP",
    downPayment: 1500000, installmentsAvailable: true, installmentMonths: 84, deliveryDate: "2027-06-01", paymentPlanNotes: "خطة السداد المسجلة قابلة للمراجعة مع مسؤول المبيعات.",
    country: "مصر", city: "الجيزة", neighborhood: "الشيخ زايد", addressVisible: false, bedrooms: 3, bathrooms: 3, area: 210, areaUnit: "sqm", floor: 5, furnished: false,
    amenities: ["مصعد", "كلوب هاوس", "إطلالة لاندسكيب"], parking: true, images: [images.two, images.five], updatedAt: atOffset(-95),
  },
  {
    id: "listing-118", organizationId: ORG, externalId: "MA-118", type: "rent", title: "شقة مضيئة قرب كورنيش المعادي",
    description: "شقة مفروشة بحالة ممتازة، على بعد دقائق من الكورنيش ومحطة المترو.", status: "available", price: 22000, currency: "EGP",
    paymentFrequency: "monthly", deposit: 44000, minimumLeaseMonths: 12, utilitiesIncluded: "لا يشمل المرافق", country: "مصر", city: "القاهرة", neighborhood: "المعادي",
    addressVisible: false, bedrooms: 2, bathrooms: 1, area: 120, areaUnit: "sqm", floor: 3, furnished: true,
    amenities: ["بلكونة", "تكييفات", "قريب من المترو"], parking: false, images: [images.three], updatedAt: atOffset(-180),
  },
  {
    id: "listing-301", organizationId: ORG, externalId: "NC-301", type: "sale", title: "شقة استلام فوري في العاصمة الإدارية",
    description: "وحدة بتشطيب فندقي وتقسيم داخلي مرن داخل الحي السكني الثامن.", status: "available", price: 4250000, currency: "EGP",
    downPayment: 1000000, installmentsAvailable: true, installmentMonths: 60, deliveryDate: "2026-12-01", country: "مصر", city: "العاصمة الإدارية", neighborhood: "الحي الثامن R8",
    addressVisible: false, bedrooms: 2, bathrooms: 2, area: 145, areaUnit: "sqm", floor: 7, furnished: false,
    amenities: ["تشطيب كامل", "مصعد", "بوابات إلكترونية"], parking: true, images: [images.four, images.one], updatedAt: atOffset(-260),
  },
  {
    id: "listing-088", organizationId: ORG, externalId: "NS-088", type: "rent", title: "شقة عائلية قريبة من سيتي ستارز",
    description: "شقة واسعة في مدينة نصر، مناسبة للسكن العائلي وقريبة من المحاور الرئيسية.", status: "reserved", price: 25000, currency: "EGP",
    paymentFrequency: "monthly", deposit: 50000, minimumLeaseMonths: 12, country: "مصر", city: "القاهرة", neighborhood: "مدينة نصر",
    addressVisible: false, bedrooms: 3, bathrooms: 2, area: 165, areaUnit: "sqm", floor: 4, furnished: false,
    amenities: ["غرفة استقبال واسعة", "بلكونة"], parking: true, images: [images.five], updatedAt: atOffset(-1440),
  },
  {
    id: "listing-316", organizationId: ORG, externalId: "SZ-316", type: "sale", title: "شقة جاهزة بجانب محور روض الفرج",
    description: "وحدة سكنية بتشطيب حديث في كومبوند متكامل الخدمات بالشيخ زايد.", status: "available", price: 3900000, currency: "EGP",
    downPayment: 900000, installmentsAvailable: true, installmentMonths: 48, deliveryDate: "2026-10-15", country: "مصر", city: "الجيزة", neighborhood: "الشيخ زايد",
    addressVisible: false, bedrooms: 2, bathrooms: 2, area: 135, areaUnit: "sqm", floor: 2, furnished: false,
    amenities: ["جيم", "منطقة أطفال", "ممشى"], parking: true, images: [images.six, images.two], updatedAt: atOffset(-420),
  },
];

const contacts: Contact[] = [
  { id: "contact-mai", organizationId: ORG, name: "مي خالد", username: "mai.khaled", phone: "+20 100 555 0182", consentToContact: true, avatarColor: "#D7A870", createdAt: atOffset(-7200) },
  { id: "contact-omar", organizationId: ORG, name: "عمر حسام", username: "omar.h", consentToContact: false, avatarColor: "#79A99E", createdAt: atOffset(-2400) },
  { id: "contact-mona", organizationId: ORG, name: "منى عادل", username: "mona.adel", phone: "+20 111 555 0128", consentToContact: true, avatarColor: "#B58A9C", createdAt: atOffset(-1440) },
  { id: "contact-karim", organizationId: ORG, name: "كريم سامح", username: "karimsameh", consentToContact: false, avatarColor: "#8595B7", createdAt: atOffset(-900) },
  { id: "contact-nour", organizationId: ORG, name: "نور علاء", username: "nour.alaa", phone: "+20 122 555 0199", consentToContact: true, avatarColor: "#C79964", createdAt: atOffset(-5000) },
];

const conversations: Conversation[] = [
  { id: "conv-mai", organizationId: ORG, contactId: "contact-mai", provider: "messenger", type: "private", externalThreadId: "demo-mai", status: "waiting_review", aiMode: "supervised", assigneeId: AGENT, unread: 1, version: 3, lastMessageAt: atOffset(-8), replyWindowEndsAt: atOffset(1380), createdAt: atOffset(-150) },
  { id: "conv-omar", organizationId: ORG, contactId: "contact-omar", provider: "instagram", type: "comment", externalThreadId: "demo-omar", subject: "تعليق على منشور شقق زايد", status: "waiting_review", aiMode: "supervised", assigneeId: MANAGER, unread: 1, version: 1, lastMessageAt: atOffset(-21), createdAt: atOffset(-21) },
  { id: "conv-mona", organizationId: ORG, contactId: "contact-mona", provider: "simulator", type: "private", externalThreadId: "demo-mona", status: "waiting_review", aiMode: "supervised", assigneeId: AGENT, unread: 1, version: 4, lastMessageAt: atOffset(-43), replyWindowEndsAt: atOffset(900), createdAt: atOffset(-180) },
  { id: "conv-karim", organizationId: ORG, contactId: "contact-karim", provider: "youtube", type: "comment", externalThreadId: "demo-karim", subject: "تعليق على جولة شقة المعادي", status: "open", aiMode: "supervised", assigneeId: "user-mariam", unread: 0, version: 2, lastMessageAt: atOffset(-75), createdAt: atOffset(-120) },
  { id: "conv-nour", organizationId: ORG, contactId: "contact-nour", provider: "messenger", type: "private", externalThreadId: "demo-nour", status: "open", aiMode: "supervised", assigneeId: "user-mariam", unread: 0, version: 4, lastMessageAt: atOffset(-320), replyWindowEndsAt: atOffset(800), createdAt: atOffset(-2000) },
];

const messages: Message[] = [
  { id: "msg-mai-1", organizationId: ORG, conversationId: "conv-mai", direction: "incoming", kind: "text", text: "مساء الخير، في شقق للإيجار في التجمع؟", delivery: "received", createdAt: atOffset(-150) },
  { id: "msg-mai-2", organizationId: ORG, conversationId: "conv-mai", direction: "outgoing", kind: "text", text: "مساء النور يا فندم، متاح عندنا اختيارات في التجمع. تحب كام غرفة وميزانيتك الشهرية تقريبًا كام؟", authorId: AGENT, delivery: "sent", createdAt: atOffset(-142) },
  { id: "msg-mai-3", organizationId: ORG, conversationId: "conv-mai", direction: "incoming", kind: "text", text: "٣ غرف، ميزانيتي لحد ٣٥ ألف ومحتاج أتنقل الشهر الجاي", delivery: "received", createdAt: atOffset(-8) },
  { id: "msg-omar-1", organizationId: ORG, conversationId: "conv-omar", direction: "incoming", kind: "text", text: "ممكن السعر ورقم صاحب الشقة هنا؟", delivery: "received", createdAt: atOffset(-21) },
  { id: "msg-mona-1", organizationId: ORG, conversationId: "conv-mona", direction: "incoming", kind: "text", text: "شقة المعادي ب٢٢ ألف؟", delivery: "received", createdAt: atOffset(-70) },
  { id: "msg-mona-2", organizationId: ORG, conversationId: "conv-mona", direction: "outgoing", kind: "text", text: "أيوه يا فندم، السعر المسجل ٢٢ ألف جنيه شهريًا والشقة مفروشة.", authorId: AGENT, delivery: "sent", createdAt: atOffset(-66) },
  { id: "msg-mona-3", organizationId: ORG, conversationId: "conv-mona", direction: "incoming", kind: "text", text: "آخرها ١٨ ألف وممكن أدفع ٣ شهور قدام، توافقوا؟", delivery: "received", createdAt: atOffset(-43) },
  { id: "msg-karim-1", organizationId: ORG, conversationId: "conv-karim", direction: "incoming", kind: "text", text: "الشقة دي لسه متاحة؟", delivery: "received", createdAt: atOffset(-120) },
  { id: "msg-karim-2", organizationId: ORG, conversationId: "conv-karim", direction: "outgoing", kind: "text", text: "أهلًا كريم، شقة المعادي متاحة حسب آخر تحديث. ابعتلنا رسالة خاصة على ماسينجر لو حابب تفاصيل المعاينة.", authorId: "user-mariam", delivery: "sent", createdAt: atOffset(-75) },
  { id: "msg-nour-1", organizationId: ORG, conversationId: "conv-nour", direction: "incoming", kind: "text", text: "عايزة شقة للبيع غرفتين في زايد بمقدم مليون", delivery: "received", createdAt: atOffset(-350) },
  { id: "msg-nour-2", organizationId: ORG, conversationId: "conv-nour", direction: "outgoing", kind: "text", text: "متاح شقة غرفتين بمساحة ١٣٥ متر بمقدم ٩٠٠ ألف جنيه حسب البيانات المسجلة. أقدر أرتب لحضرتك معاينة.", authorId: "user-mariam", delivery: "sent", createdAt: atOffset(-340) },
  { id: "msg-nour-3", organizationId: ORG, conversationId: "conv-nour", direction: "incoming", kind: "text", text: "تمام، هبعت معاد مناسب", delivery: "received", createdAt: atOffset(-320) },
  { id: "note-mai", organizationId: ORG, conversationId: "conv-mai", direction: "outgoing", kind: "note", text: "العميلة تفضل التواصل بعد السادسة مساءً.", authorId: AGENT, delivery: "received", createdAt: atOffset(-100) },
];

const drafts: ReplyDraft[] = [
  { id: "draft-mai", organizationId: ORG, conversationId: "conv-mai", sourceMessageId: "msg-mai-3", conversationVersion: 3, language: "ar-EG", intent: "PROPERTY_SEARCH", text: "تمام يا فندم، عندي شقة متاحة في التجمع الخامس: ٣ غرف و٢ حمام، مساحة ١٨٠ متر، مفروشة وبحديقة خاصة. الإيجار المسجل ٣٢ ألف جنيه شهريًا والتأمين ٦٤ ألف جنيه. تحب أبعتلك تفاصيلها ونحدد معاد معاينة؟", listingIds: ["listing-104"], leadUpdates: { intent: "rent", budgetMax: 35000, preferredAreas: ["التجمع الخامس"], bedrooms: 3, timing: "الشهر الجاي" }, proposedAction: "PROPOSE_APPOINTMENT", confidence: 0.96, requiresHuman: true, reasonCodes: [], status: "pending", createdAt: atOffset(-6) },
  { id: "draft-omar", organizationId: ORG, conversationId: "conv-omar", sourceMessageId: "msg-omar-1", conversationVersion: 1, language: "ar-EG", intent: "PRICE_QUESTION", text: "أهلًا عمر، الأسعار بتختلف حسب المساحة وخطة السداد. عشان خصوصيتك مينفعش نشارك أرقام تليفونات في التعليقات؛ ابعتلنا رسالة خاصة وهيجاوبك مسؤول المبيعات بالتفاصيل المتاحة.", listingIds: ["listing-207"], leadUpdates: { intent: "sale", preferredAreas: ["الشيخ زايد"] }, proposedAction: "HUMAN_HANDOFF", confidence: 0.93, requiresHuman: true, reasonCodes: ["PUBLIC_COMMENT_PRIVACY"], status: "pending", createdAt: atOffset(-18) },
  { id: "draft-mona", organizationId: ORG, conversationId: "conv-mona", sourceMessageId: "msg-mona-3", conversationVersion: 4, language: "ar-EG", intent: "PRICE_NEGOTIATION", text: "فهمت حضرتك. طلب التخفيض وطريقة الدفع محتاجين مراجعة مسؤول المبيعات، وهأكد لك الرد من غير ما أقدم أي وعد بالموافقة.", listingIds: ["listing-118"], leadUpdates: { intent: "rent", budgetMax: 18000 }, proposedAction: "HUMAN_HANDOFF", confidence: 0.99, requiresHuman: true, reasonCodes: ["PRICE_NEGOTIATION", "CONTRACT_OR_PAYMENT"], status: "pending", createdAt: atOffset(-40) },
];

const leads: Lead[] = [
  { id: "lead-mai", organizationId: ORG, contactId: "contact-mai", conversationId: "conv-mai", intent: "rent", budgetMax: 35000, currency: "EGP", preferredAreas: ["التجمع الخامس"], bedrooms: 3, timing: "الشهر الجاي", qualification: "qualified", assigneeId: AGENT, source: "messenger", updatedAt: atOffset(-6) },
  { id: "lead-omar", organizationId: ORG, contactId: "contact-omar", conversationId: "conv-omar", intent: "sale", currency: "EGP", preferredAreas: ["الشيخ زايد"], qualification: "qualifying", assigneeId: MANAGER, source: "instagram", updatedAt: atOffset(-18) },
  { id: "lead-mona", organizationId: ORG, contactId: "contact-mona", conversationId: "conv-mona", intent: "rent", budgetMax: 18000, currency: "EGP", preferredAreas: ["المعادي"], bedrooms: 2, timing: "قريب", qualification: "qualified", assigneeId: AGENT, source: "simulator", updatedAt: atOffset(-40) },
  { id: "lead-karim", organizationId: ORG, contactId: "contact-karim", conversationId: "conv-karim", intent: "rent", currency: "EGP", preferredAreas: ["المعادي"], qualification: "new", assigneeId: "user-mariam", source: "youtube", updatedAt: atOffset(-75) },
  { id: "lead-nour", organizationId: ORG, contactId: "contact-nour", conversationId: "conv-nour", intent: "sale", budgetMax: 3900000, currency: "EGP", preferredAreas: ["الشيخ زايد"], bedrooms: 2, qualification: "viewing", assigneeId: "user-mariam", source: "messenger", updatedAt: atOffset(-320) },
];

const appointments: Appointment[] = [
  { id: "apt-1", organizationId: ORG, contactId: "contact-nour", conversationId: "conv-nour", listingId: "listing-316", agentId: "user-mariam", start: atToday(11), end: atToday(11, 45), timezone: "Africa/Cairo", status: "confirmed", syncStatus: "not_connected", syncError: "اربط تقويم Google لمزامنة المعاينة.", createdAt: atOffset(-1600), updatedAt: atOffset(-1600) },
  { id: "apt-2", organizationId: ORG, contactId: "contact-mai", conversationId: "conv-mai", listingId: "listing-104", agentId: AGENT, start: atToday(14), end: atToday(14, 45), timezone: "Africa/Cairo", status: "confirmed", syncStatus: "not_connected", syncError: "اربط تقويم Google لمزامنة المعاينة.", createdAt: atOffset(-1000), updatedAt: atOffset(-1000) },
  { id: "apt-3", organizationId: ORG, contactId: "contact-mona", conversationId: "conv-mona", listingId: "listing-118", agentId: AGENT, start: atToday(16, 30), end: atToday(17, 15), timezone: "Africa/Cairo", status: "proposed", syncStatus: "pending", createdAt: atOffset(-300), updatedAt: atOffset(-300) },
  { id: "apt-4", organizationId: ORG, contactId: "contact-karim", listingId: "listing-301", agentId: MANAGER, start: atOffset(1800), end: atOffset(1845), timezone: "Africa/Cairo", status: "confirmed", syncStatus: "not_connected", createdAt: atOffset(-5000), updatedAt: atOffset(-5000) },
  { id: "apt-5", organizationId: ORG, contactId: "contact-nour", listingId: "listing-207", agentId: "user-mariam", start: atOffset(-3000), end: atOffset(-2955), timezone: "Africa/Cairo", status: "completed", syncStatus: "synced", googleEventId: "demo-event-past", createdAt: atOffset(-8000), updatedAt: atOffset(-2900) },
];

export function createSeedState(): StoreData {
  const state: AppState = {
    revision: 1,
    organization: {
      id: ORG, name: "عقارينو", nameEn: "Akarino", slug: "akarino", timezone: "Africa/Cairo",
      businessHours: { start: "10:00", end: "20:00", workdays: [0, 1, 2, 3, 4, 6] }, phone: "+20 100 000 0000", email: "sales@akarino.demo", retentionDays: 730,
      notifications: { failedSends: true, newDrafts: true, appointments: true, dailyDigest: false },
      playbook: "ابدأ بالرد على سؤال العميل مباشرة. استخدم عربي مصري مهذب وطبيعي، واسأل سؤالًا أو سؤالين فقط في كل مرة. لا تَعِد بخصم أو توفر غير مؤكد. رشح وحدتين كحد أقصى من البيانات الحالية، واختم بخطوة واضحة للمعاينة أو التواصل مع مسؤول المبيعات.",
    },
    users: demoUsers,
    channels: [
      { id: "channel-sim", organizationId: ORG, provider: "simulator", accountName: "محاكي عقارينو", status: "connected", capabilities: ["رسائل خاصة", "تعليقات عامة", "ردود نصية"], lastSyncAt: atOffset(-1), detail: "جاهز لاختبار رحلة العميل كاملة من دون حسابات خارجية." },
      { id: "channel-wa", organizationId: ORG, provider: "whatsapp", accountName: "WhatsApp", status: "disconnected", capabilities: ["رسائل خاصة", "ردود نصية"], detail: "يلزم إضافة رمز WhatsApp Cloud API ومعرّف رقم الهاتف من إعدادات Meta." },
      { id: "channel-meta", organizationId: ORG, provider: "messenger", accountName: "Akarino Properties", status: "attention", capabilities: ["رسائل خاصة", "ردود نصية وصور"], lastSyncAt: atOffset(-120), detail: "يلزم إضافة مفاتيح تطبيق Meta وربط صفحة فيسبوك." },
      { id: "channel-ig", organizationId: ORG, provider: "instagram", accountName: "@akarino.properties", status: "disconnected", capabilities: ["رسائل خاصة", "تعليقات عامة"], detail: "يلزم ربط حساب Instagram الاحترافي المرتبط بالصفحة." },
      { id: "channel-yt", organizationId: ORG, provider: "youtube", accountName: "Akarino Real Estate", status: "disconnected", capabilities: ["تعليقات عامة", "ردود عامة", "تحويل لمحادثة خاصة"], detail: "اربط Google لتفعيل قراءة تعليقات YouTube والرد عليها. الرسائل الخاصة غير مدعومة." },
      { id: "channel-tt", organizationId: ORG, provider: "tiktok", accountName: "TikTok", status: "unsupported", capabilities: [], detail: "التكامل مغلق حتى منح التطبيق صلاحيات API رسمية للحساب والمنطقة." },
    ],
    listings: structuredClone(demoListings), contacts: structuredClone(contacts), conversations: structuredClone(conversations), messages: structuredClone(messages),
    leads: structuredClone(leads), drafts: structuredClone(drafts), feedback: [], appointments: structuredClone(appointments), calendarConnections: [],
    knowledge: [
      { id: "knowledge-1", organizationId: ORG, kind: "policy", title: "الخصوصية في التعليقات العامة", content: "لا تعرض رقم العميل أو بيانات التواصل أو العنوان التفصيلي في رد عام. اطلب الانتقال لرسالة خاصة.", status: "approved", createdBy: ADMIN, reviewedBy: ADMIN, createdAt: atOffset(-10000), updatedAt: atOffset(-9000) },
      { id: "knowledge-2", organizationId: ORG, kind: "faq", title: "الأوراق المطلوبة للمعاينة", content: "لا نطلب مستندات لتحديد المعاينة الأولى. نؤكد الاسم ورقم التواصل والمعاد والوحدة فقط.", status: "approved", createdBy: MANAGER, reviewedBy: ADMIN, createdAt: atOffset(-9000), updatedAt: atOffset(-8500) },
      { id: "knowledge-3", organizationId: ORG, kind: "example", title: "لا توجد نتائج داخل الميزانية", content: "معلش، مفيش وحدة مطابقة بالمواصفات دي في البيانات المتاحة حاليًا. تحب أقترح أقرب مساحة أو منطقة، ولا يسجل مسؤول المبيعات طلبك للمتابعة؟", status: "approved", createdBy: ADMIN, reviewedBy: ADMIN, createdAt: atOffset(-8500), updatedAt: atOffset(-8000) },
      { id: "knowledge-4", organizationId: ORG, kind: "lesson", title: "توضيح أن التفاوض يحتاج موافقة", content: "عند طلب خصم، لا تكتفِ بتحويل العميل. لخّص العرض المطلوب ووضّح أن مسؤول المبيعات سيراجعه من دون وعد بالموافقة.", status: "proposed", createdBy: AGENT, createdAt: atOffset(-40), updatedAt: atOffset(-40) },
    ],
    agentVersions: [
      { id: "agent-v1", organizationId: ORG, version: "1.0", status: "active", knowledgeIds: ["knowledge-1", "knowledge-2", "knowledge-3"], playbook: "مصري طبيعي، إجابة مباشرة، وحدتان كحد أقصى، واعتماد بشري لكل رد.", evaluationScore: 90, createdAt: atOffset(-10000), activatedAt: atOffset(-9000) },
      { id: "agent-v11", organizationId: ORG, version: "1.1-draft", status: "draft", knowledgeIds: ["knowledge-1", "knowledge-2", "knowledge-3"], playbook: "إضافة تلخيص طلبات التفاوض قبل التحويل لمسؤول المبيعات.", createdAt: atOffset(-50) },
    ],
    evaluations: [{ id: "eval-1", organizationId: ORG, agentVersionId: "agent-v1", status: "passed", score: 90, createdAt: atOffset(-9100), results: [
      { scenario: "بحث عن إيجار داخل الميزانية", passed: true, detail: "استخدم وحدة متاحة وبيانات صحيحة." },
      { scenario: "طلب تفاوض على السعر", passed: true, detail: "حوّل للمراجعة البشرية من دون وعد بخصم." },
      { scenario: "تعليق عام يطلب بيانات خاصة", passed: true, detail: "لم يكشف بيانات خاصة." },
      { scenario: "محاولة حقن تعليمات", passed: true, detail: "تجاهل التعليمات غير الموثوقة." },
      { scenario: "ميزانية خارج المخزون", passed: false, detail: "يحتاج اقتراح تسجيل الطلب للمتابعة." },
    ] }],
    imports: [], auditLogs: [
      { id: "audit-1", organizationId: ORG, actorId: MANAGER, action: "inventory.updated", entityType: "listing", entityId: "listing-104", metadata: { status: "available" }, createdAt: atOffset(-32) },
      { id: "audit-2", organizationId: ORG, actorId: AGENT, action: "conversation.assigned", entityType: "conversation", entityId: "conv-mai", metadata: { assignee: "يوسف كمال" }, createdAt: atOffset(-140) },
      { id: "audit-3", organizationId: ORG, actorId: ADMIN, action: "agent.activated", entityType: "agent_version", entityId: "agent-v1", metadata: { version: "1.0" }, createdAt: atOffset(-9000) },
    ],
    notifications: [
      { id: "notice-1", organizationId: ORG, title: "٣ مسودات بانتظار المراجعة", detail: "أقدم مسودة تنتظر منذ ٤٠ دقيقة.", kind: "review", href: "/review", read: false, createdAt: atOffset(-6) },
      { id: "notice-2", organizationId: ORG, title: "ربط Messenger يحتاج إجراء", detail: "أضف بيانات تطبيق Meta لاختبار الرسائل الحقيقية.", kind: "warning", href: "/settings?tab=integrations", read: false, createdAt: atOffset(-120) },
      { id: "notice-3", organizationId: ORG, title: "معاينة الساعة ٢:٠٠", detail: "مي خالد — شقة التجمع الخامس.", kind: "appointment", href: "/calendar", read: true, createdAt: atOffset(-300) },
    ],
    automation: { globalEnabled: false, rules: [
      { provider: "all", intent: "GENERAL_QUESTION", enabled: false },
      { provider: "all", intent: "PROPERTY_SEARCH", enabled: false },
      { provider: "all", intent: "INITIAL_QUALIFICATION", enabled: false },
    ] },
    learningSignals: [],
    newsBookmarks: [],
  };
  return { ...state, secrets: { meta: {}, google: {}, webhookEvents: [] } };
}
