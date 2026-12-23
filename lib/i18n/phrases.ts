// Arabic → English phrase dictionary used as a fallback by dynamicEnglish.
// Multi-word phrases are listed so common labels translate as correct units;
// single words act as a last-resort cleanup for stragglers. Applied longest-first.
export const phrases: Record<string, string> = {
  // Navigation and common UI
  "اليوم": "Today", "صندوق الوارد": "Inbox", "مراجعة الردود": "Reply review", "المخزون": "Inventory",
  "المعاينات": "Viewings", "العملاء المحتملون": "Leads", "تدريب الوكيل": "Agent training", "التقارير": "Analytics",
  "الإعدادات": "Settings", "المنظمة": "Organization", "الفريق": "Team", "التكاملات": "Integrations",
  "البيانات والخصوصية": "Data & privacy", "سجل التدقيق": "Audit log", "الأتمتة": "Automation",
  "البحث": "Search", "ابحث عن عميل أو وحدة…": "Search for a lead or unit…", "حفظ": "Save", "إلغاء": "Cancel",
  "إغلاق": "Close", "حذف": "Delete", "تعديل": "Edit", "إضافة": "Add", "عرض": "View", "فتح": "Open",
  "رجوع": "Back", "التالي": "Next", "السابق": "Previous", "تأكيد": "Confirm", "نسخ": "Copy", "نسخ العنوان": "Copy URL",
  "تحميل": "Download", "تصدير": "Export", "استيراد": "Import", "تحديث": "Refresh", "مزامنة": "Sync", "ربط": "Connect",
  "فصل": "Disconnect", "قطع الاتصال": "Disconnect", "تفعيل": "Activate", "أرشفة": "Archive", "نشر": "Publish",
  "اعتماد": "Approve", "رفض": "Reject", "قبول": "Accept", "تجاهل": "Ignore", "إرسال": "Send", "إرسال الرد": "Send reply",
  "تعديل وإرسال": "Edit and send", "اعتماد وإرسال": "Approve and send", "تولي المحادثة": "Take over conversation",
  "استئناف الوكيل": "Resume agent", "إيقاف الوكيل مؤقتًا": "Pause agent", "توليد مسودة جديدة": "Generate a new draft",
  "محاكاة رسالة": "Simulate a message", "إضافة معاينة": "Add viewing", "إضافة وحدة": "Add listing", "إضافة عميل": "Add lead",
  "إضافة معرفة": "Add knowledge", "إضافة عضو": "Add member", "اختيار ملف": "Choose file", "معاينة جديدة": "New viewing",
  "مراجعة": "Review", "ملخص": "Summary", "تفاصيل": "Details", "حالة": "Status", "النوع": "Type", "الدور": "Role",
  "الإجراء": "Action", "النتيجة": "Result", "الاسم": "Name", "البريد الإلكتروني": "Email", "الهاتف": "Phone",
  "المصدر": "Source", "التاريخ": "Date", "الوقت": "Time", "الملاحظات": "Notes", "الوصف": "Description", "السعر": "Price",
  "المساحة": "Area", "الغرف": "Rooms", "الحمامات": "Bathrooms", "المدينة": "City", "المنطقة": "Area", "العنوان": "Title",
  "المحتوى": "Content", "الأولوية": "Priority", "المسؤول": "Assignee", "القناة": "Channel", "الرسالة": "Message", "الرد": "Reply",
  "العميل": "Lead", "عميل": "Lead", "وحدة": "Unit", "الوحدة": "Unit", "عضو الفريق": "Team member", "مدير النظام": "System admin",
  "مدير المبيعات": "Sales manager", "مسؤول مبيعات": "Sales agent", "النظام": "System", "أنت": "You", "(أنت)": "(you)",

  // Channels and providers
  "كل القنوات": "All channels", "المحاكي": "Simulator", "واتساب": "WhatsApp", "ماسنجر": "Messenger", "إنستغرام": "Instagram",
  "تيك توك": "TikTok", "يوتيوب": "YouTube", "مباشر": "Live", "متصل": "Connected", "غير متصل": "Not connected",
  "يحتاج إجراء": "Needs action", "غير مدعوم حاليًا": "Currently unsupported", "جاهز": "Ready", "قناة العرض متصلة": "Demo channel connected",

  // Listing / unit statuses and types
  "متاح": "Available", "محجوز": "Reserved", "مؤجر": "Rented", "مباع": "Sold", "تم البيع": "Sold", "غير نشط": "Inactive",
  "مسودة": "Draft", "بانتظار المراجعة": "Pending review", "معتمدة": "Approved", "مرفوضة": "Rejected", "قديمة": "Stale",
  "تم الإرسال": "Sent", "فشل الإرسال": "Send failed", "إرسال فاشل": "Delivery failed", "تسليم غير مؤكد": "Delivery unconfirmed",
  "تعارض تقويم": "Calendar conflict", "فشل مزامنة": "Sync failed", "غير متصل بـ Google": "Not connected to Google",
  "مؤكد": "Confirmed", "مقترح": "Proposed", "تمت": "Completed", "ملغاة": "Cancelled", "ملغي": "Cancelled",
  "إيجار": "Rent", "بيع": "Sale", "للإيجار": "For rent", "للبيع": "For sale", "إيجار وبيع": "Rent and sale",
  "شقة": "Apartment", "فيلا": "Villa", "دوبلكس": "Duplex", "ستوديو": "Studio", "تجاري": "Commercial",
  "مفروشة": "Furnished", "غير مفروشة": "Unfurnished", "مع الأثاث": "Furnished", "بدون أثاث": "Unfurnished",

  // Lead qualification
  "جديد": "New", "قيد التأهيل": "Qualifying", "مؤهل": "Qualified", "معاينة": "Viewing", "فوز": "Won", "مكسب": "Won",
  "خسارة": "Lost", "غير مهتم": "Not interested", "التأهيل": "Qualification", "عملاء مؤهلون": "Qualified leads",
  "العملاء المؤهلون": "Qualified leads", "العملاء الجدد والمؤهلون": "New and qualified leads",

  // Conversation / inbox
  "المحادثات": "Conversations", "محادثة": "Conversation", "المحادثة الحالية": "Current conversation", "محادثة تجريبية": "Test conversation",
  "رسائل خاصة": "Private messages", "تعليقات عامة": "Public comments", "خاص": "Private", "عام": "Public",
  "رسالة خاصة": "Private message", "تعليق عام": "Public comment", "رسالة واردة": "Inbound message", "رسالة صادرة": "Outbound message",
  "ملاحظة داخلية": "Internal note", "ملاحظة": "Note", "المسودات": "Drafts", "مسودات معلقة": "Pending drafts",
  "طابور المراجعة": "Review queue", "مسودة الوكيل": "Agent draft", "نص المسودة": "Draft text", "بانتظار قرار بشري": "Awaiting human decision",
  "رد العميل": "Customer reply", "رد يدوي": "Manual reply", "تولي بشري": "Human takeover", "متوقف": "Paused",
  "كل المحادثات": "All conversations", "محادثات مفتوحة": "Open conversations", "رسائل غير مقروءة": "Unread messages",
  "ابدأ محادثتك الأولى": "Start your first conversation", "تمت القراءة": "Marked as read", "سياق العميل": "Customer context",
  "سجل النشاط": "Activity log", "المعاينات المرتبطة": "Related viewings", "الوحدات المرتبطة": "Related units",

  // Filters and table headers
  "كل الحالات": "All statuses", "كل المسؤولين": "All assignees", "كل المناطق": "All areas", "مسح المرشحات": "Clear filters",
  "المرشحات": "Filters", "بحث في المحادثات": "Search conversations", "بحث سريع": "Quick search",
  "ابحث باسم العميل أو اسم المستخدم أو كود الوحدة أو المنطقة.": "Search by lead name, username, unit code, or area.",
  "ابحث بالكود أو العنوان أو المنطقة…": "Search by code, title, or area…", "لا توجد نتائج": "No results found",
  "لا توجد بيانات": "No data yet", "لا توجد رسائل": "No messages yet", "لا توجد محادثات": "No conversations yet",
  "لا توجد مسودات": "No drafts yet", "لا توجد مواعيد": "No appointments yet", "لا توجد وحدات": "No listings yet",
  "لا توجد نتائج مطابقة": "No matching results", "اختر…": "Select…", "اختر": "Select", "الكل": "All", "بدون": "None",
  "نعم": "Yes", "لا": "No", "مطلوب": "Required", "اختياري": "Optional",

  // Inventory / listing attributes
  "كود الوحدة": "Unit code", "عنوان الوحدة": "Listing title", "نوع العرض": "Listing type", "السعر بالجنيه": "Price (EGP)",
  "دورة الدفع": "Payment cycle", "التأمين": "Deposit", "أقل مدة إيجار بالشهور": "Minimum lease (months)",
  "المقدم": "Down payment", "تقسيط متاح": "Installments available", "مدة التقسيط بالشهور": "Installment term (months)",
  "تاريخ التسليم": "Delivery date", "المميزات": "Amenities", "مواقف": "Parking", "عدد الغرف": "Number of rooms",
  "الطابق": "Floor", "رابط الإعلان": "Listing URL", "ملاحظات": "Notes", "إجمالي الوحدات": "Total units",
  "الوحدات المتاحة": "Available units", "وحدات متاحة حاليًا": "currently available units", "سجل الوحدات جاهز": "Inventory record ready",
  "استيراد المخزون": "Inventory import", "استيراد Excel / CSV": "Import Excel / CSV", "اختر ملف Excel أو CSV أولًا.": "Choose an Excel or CSV file first.",
  "اختر ملف XLSX أو CSV": "Choose an XLSX or CSV file", "تصدير CSV": "Export CSV", "آخر عمليات الاستيراد": "Recent imports",
  "الأعمدة التي تم التعرف عليها": "Recognized columns", "معاينة الصفوف": "Preview rows", "اعتماد وتحديث المخزون": "Approve and update inventory",
  "اكتمل تحديث المخزون": "Inventory update complete", "العودة إلى الوحدات": "Back to listings",

  // Payment frequency and units
  "شهري": "Monthly", "شهريًا": "monthly", "سنوي": "Yearly", "سنويًا": "yearly", "ربع سنوي": "Quarterly", "شهريًا ": "monthly",
  "جنيه": "EGP", "جنيه مصري": "EGP", "ج.م.": "EGP", "متر مربع": "sqm", "م²": "sqm", "ألف": "thousand", "مليون": "million",

  // Neighborhoods, cities, country
  "القاهرة الجديدة": "New Cairo", "التجمع الخامس": "Fifth Settlement", "التجمع": "Settlement", "الشيخ زايد": "Sheikh Zayed", "زايد": "Zayed",
  "مدينة نصر": "Nasr City", "المعادي": "Maadi", "العاصمة الإدارية": "New Administrative Capital", "الحي الثامن": "8th District",
  "القاهرة": "Cairo", "الجيزة": "Giza", "مصر": "Egypt", "المنطقة غير محددة": "Area not specified",

  // Calendar / appointments
  "التقويم": "Calendar", "موعد": "Appointment", "الموعد": "Appointment", "المعاينة": "Viewing", "إضافة موعد": "Add appointment",
  "تأكيد المعاينة": "Confirm viewing", "إلغاء المعاينة": "Cancel viewing", "إتمام المعاينة": "Complete viewing",
  "المعاينات التي تمت": "Completed viewings", "المعاينات القادمة": "Upcoming viewings", "معاينات اليوم": "Today's viewings",
  "لا مواعيد اليوم": "No appointments today", "لا معاينات مسجلة اليوم.": "No viewings scheduled today.",
  "المعاينات حسب التوقيت المحلي": "Viewings by local time", "خط اليوم": "Today timeline", "فتح التقويم": "Open calendar",
  "أسبوع": "Week", "شهر": "Month", "يوم": "Day", "أجندة": "Agenda", "صباح الخير": "Good morning", "مساء الخير": "Good evening",

  // AI studio / knowledge / evaluations
  "المعرفة": "Knowledge", "المعرفة النشطة في السياق": "Active knowledge in context", "دليل البيع والنبرة": "Sales playbook & tone",
  "أسلوب البيع بالعربي المصري": "Egyptian Arabic sales style", "النسخ والتقييم": "Versions & evaluation", "مختبر الاختبار": "Test lab",
  "التحكم في التلقائي": "Automation controls", "سيناريو": "Scenario", "تقييمات الجودة": "Quality evaluations",
  "مثال معتمد": "Approved example", "درس من تصحيح": "Lesson from correction", "سؤال شائع": "FAQ", "سياسة": "Policy",
  "نشطة": "Active", "مؤرشفة": "Archived", "مؤرشف": "Archived", "مقترحة": "Proposed", "العناصر المقترحة": "Proposed items",
  "نسخة": "Version", "نشر نسخة جديدة": "Publish new version", "اعتماد المقترحات": "Approve proposals", "نشطة حالياً": "Currently active",
  "استرجاع": "Restore", "أرشفة العنصر": "Archive item", "تقييم محفوظ": "Saved evaluation",
  "تشغيل": "Run", "تسجيل نتيجة": "Record result", "آخر نتيجة": "Last result", "لم يُسجَّل": "Not recorded",
  "الاعتماد والنشر": "Approval and publishing", "إجابة السؤال أولًا، ثم سؤال أو سؤالان للتأهيل.": "Answer the question first, then one or two qualifying questions.",

  // Settings / organization / privacy
  "اسم المنظمة": "Organization name", "البريد الرسمي": "Official email", "هاتف المبيعات": "Sales phone", "المنطقة الزمنية": "Timezone",
  "بداية ساعات العمل": "Start of working hours", "نهاية ساعات العمل": "End of working hours", "مدة الاحتفاظ بالبيانات (يوم)": "Data retention (days)",
  "حفظ التغييرات": "Save changes", "الفريق والأدوار": "Team & roles", "إعدادات الحساب": "Account settings", "تسجيل الخروج": "Sign out",
  "البيانات والاحتفاظ": "Data & retention", "تنزيل نسخة JSON": "Download JSON", "حذف بيانات عميل": "Delete customer data",
  "إعادة ضبط العرض": "Reset demo", "تهيئة مساحة نظيفة": "Initialize clean workspace", "تهيئة بيانات الإنتاج": "Production data initialization",
  "التنبيهات": "Notifications", "قواعد التنبيهات": "Notification rules", "تعليم الكل كمقروء": "Mark all as read",
  "إدارة العملاء": "Manage leads", "إدارة الاتصالات": "Manage integrations", "صحة النظام والتكاملات": "System & integration health",
  "الإشراف ومفتاح الإيقاف": "Supervision & kill switch", "الوضع الآمن": "Safe mode", "كل ردود الذكاء الاصطناعي تحتاج مراجعة": "Every AI reply requires review",
  "الإرسال التلقائي متوقف": "Auto-send is off", "الإرسال التلقائي متوقف عالميًا ولجميع القنوات والأغراض.": "Auto-send is globally off for all channels and intents.",

  // Today page / dashboard
  "ملخص العمل": "Work summary", "ما الذي يحتاج قرارًا الآن": "What needs a decision now", "نظرة عامة على العمل": "Work overview",
  "أحدث النشاط": "Recent activity", "المهام العاجلة": "Urgent tasks", "كل الردود تحت إشرافك": "All replies are under your supervision",
  "الوضع تحت الإشراف": "Supervised mode", "بيئة تجريبية آمنة": "Safe demo environment", "قرارك مطلوب قبل إرسال أي رد": "Your decision is needed before any reply is sent",
  "ابدأ بالأقدم": "Start with the oldest", "مرتّب بالأقدم ونافذة الرد الأكثر إلحاحًا": "Sorted by oldest and most urgent reply window",
  "الطابور مكتمل": "Queue complete", "آخر تحديث": "Last updated", "· آخر تحديث": "· last updated", "منذ": "ago",

  // Common sentences / empty states / hints
  "لا توجد مسودات معلقة. جرّب رسالة عميل جديدة من صندوق الوارد.": "No pending drafts. Try a new customer message from the inbox.",
  "اختر مسودة من الطابور أو استقبل رسالة جديدة من المحاكي.": "Pick a draft from the queue or receive a new message from the simulator.",
  "اختر وحدة متاحة": "Choose an available unit", "اختر العميل": "Select lead", "اسم العميل": "Lead name", "عميل تجريبي": "Test customer",
  "اكتب ردًا…": "Write a reply…", "اكتب ملاحظة…": "Write a note…", "اكتب": "Write", "ابحث…": "Search…",
  "جارٍ الحفظ…": "Saving…", "جارٍ الإرسال…": "Sending…", "جارٍ التحميل…": "Loading…", "جارٍ تحميل مساحة العمل": "Loading workspace",
  "تم الحفظ": "Saved", "تم التحديث": "Updated", "تم الإنشاء": "Created", "تم النسخ": "Copied", "تم الرفض": "Rejected", "تم الاعتماد": "Approved",
  "غير محدد": "Not specified", "لا يوجد": "None", "توقيت الانتقال": "Move-in timing", "الشهر الجاي": "Next month",
  "نوع الطلب": "Request type", "الميزانية": "Budget", "المناطق المفضلة": "Preferred areas", "افصل بين المناطق بفاصلة": "Separate areas with a comma",
  "إنشاء العميل": "Create lead", "حفظ العميل": "Save lead", "حالة التأهيل": "Qualification status", "إضافة متابعة": "Add follow-up",
  "حفظ المتابعة": "Save follow-up", "المتابعة القادمة": "Next follow-up", "سجل المتابعة": "Follow-up log",
  "تواصل الآن": "Contact now", "مؤهل للتواصل": "Qualified to contact", "ربط بوحدة": "Link to listing", "حجز معاينة": "Book viewing",
  "تفضيلات": "Preferences", "المناطق": "Areas", "لم يتم ربطه بعد": "Not linked yet",

  // Login / auth
  "أهلًا بعودتك.": "Welcome back.", "دخول إلى مساحة العمل": "Sign in to workspace", "كلمة المرور": "Password",
  "إظهار كلمة المرور": "Show password", "إخفاء كلمة المرور": "Hide password", "الوضع التجريبي": "Demo mode",
  "بيانات العرض مملوءة لك مسبقًا.": "Demo credentials are prefilled for you.", "اتصال آمن · بياناتك داخل منظمتك فقط": "Secure connection · Your data stays inside your organization",
  "متابعة باستخدام Google": "Continue with Google", "رمز إعداد مدير النظام (اختياري)": "Admin setup code (optional)",
  "هذا البريد الإلكتروني غير صالح.": "Invalid email address.", "البريد الإلكتروني غير صالح.": "Invalid email address.",

  // Errors / validation (common)
  "تعذر": "Could not", "يجب": "Must", "يمكنك": "You can", "يمكن": "Can", "أعد": "Retry", "تحقق": "Check", "راجع": "Review",
  "أولًا": "first", "ثم": "then", "داخل": "within", "عبر": "via", "دون": "without", "حسب": "according to",
  "جديدة": "new", "الحالية": "current", "الأصلية": "original", "الأخرى": "other", "أخرى": "other", "هذه": "this", "هذا": "this",
  "مرة": "time", "عند": "when", "قبل": "before", "بعد": "after", "على": "on", "إلى": "to", "من": "from", "في": "in", "مع": "with",
  "أو": "or", "و": "and", "كل": "all", "فقط": "only", "تم": "done", "بيانات": "data", "البيانات": "data",

  // Inflected forms and common vocabulary (applied only at word boundaries)
  "متاحة": "Available", "متوفرة": "Available", "مفروش": "Furnished", "محجوزة": "Reserved", "مؤجرة": "Rented", "مباعة": "Sold",
  "نشط": "Active", "معطّل": "Disabled", "معطل": "Disabled", "مفعّل": "Enabled", "غير مفعّل": "Not enabled",
  "معلقة": "Pending", "معلق": "Pending", "مسجلة": "Registered", "مسجل": "Registered", "غير مسجلة": "Not registered", "غير مسجل": "Not registered",
  "تقسيط": "Installments", "بالتقسيط": "On installment", "قسط": "Installment",
  "شقق": "Apartments", "غرفة": "Room", "غرف": "Rooms", "حمام": "Bath", "حمامات": "Baths", "طابق": "Floor", "أدوار": "Floors", "ادوار": "Floors",
  "فريق": "Team", "فريق عقارينو": "the Akarino team", "تواصل مع": "Contact", "تواصل": "Contact",
  "البريد": "Email", "بريد": "Email", "حساب": "Account", "الحساب": "Account", "تسجيل الدخول": "Sign in", "الدخول": "Sign in", "التسجيل": "Registration",
  "مدير": "Manager", "عضو": "Member", "العضو": "Member", "الأعضاء": "Members",
  "الأحدث أولًا": "Newest first", "الأحدث": "Newest", "الأقدم": "Oldest", "قيد الانتظار": "Pending",
  "الأعمدة": "Columns", "الصفوف": "Rows", "الملف": "File", "ملف": "File", "كود": "Code",
  "النتائج": "Results", "النتيجة الإجمالية": "Total score", "النسبة": "Rate",
  "الوحدات المحجوزة": "Reserved units", "إجمالي": "Total", "الإجمالي": "Total",
  "منطقة": "Area", "حي": "District", "الحي": "District", "شارع": "Street",
  "سعر": "Price", "الأسعار": "Prices", "الأقل": "Lowest", "الأعلى": "Highest", "آخرها": "Lowest is",
  "توفّر": "Availability", "التوفر": "Availability", "حالة الوحدة": "Unit status", "تحديث المخزون": "Update inventory",
  "النسخة النشطة": "Active version", "أحمد": "Ahmed", "مقدم": "Down payment",
  "بدأت": "started", "بواسطة": "by", "التوقيت": "Time zone", "ساعات العمل": "Business hours",
  "المحادثة": "conversation",
  // Names and terms embedded in composed labels (assignee lines, history entries, source metadata).
  "أحمد سامي": "Ahmed Sami", "سارة منصور": "Sara Mansour", "يوسف كمال": "Youssef Kamal", "مريم عادل": "Mariam Adel",
  "مي خالد": "Mai Khaled", "عمر حسام": "Omar Hossam", "عمر حسam": "Omar Hossam", "منى عادل": "Mona Adel", "كريم سامح": "Karim Sameh", "نور علاء": "Nour Alaa",
  "آخر نشاط": "Last activity", "الاعتماد": "Approved", "الانتهاء": "Expires", "منتهي": "Expired", "ثقة": "confidence",
  "غير مسند": "Unassigned", "قائمة غير المسند": "unassigned list",
};
