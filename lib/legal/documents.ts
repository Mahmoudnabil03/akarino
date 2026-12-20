export interface LocalizedText {
  ar: string;
  en: string;
}

export interface LegalSection {
  heading: LocalizedText;
  paragraphs?: LocalizedText[];
  list?: LocalizedText[];
}

export interface LegalDocument {
  slug: "privacy" | "terms";
  title: LocalizedText;
  subtitle: LocalizedText;
  updated: LocalizedText;
  intro: LocalizedText;
  sections: LegalSection[];
}

const CONTACT = "mahmoudnabil03@gmail.com";
const UPDATED: LocalizedText = {
  ar: "آخر تحديث: ٢٠ ديسمبر ٢٠٢٦",
  en: "Last updated: December 20, 2026",
};

export const privacyDocument: LegalDocument = {
  slug: "privacy",
  title: { ar: "سياسة الخصوصية", en: "Privacy Policy" },
  subtitle: { ar: "منصة عقارينو لإدارة مبيعات العقارات", en: "The Akarino real-estate sales workspace" },
  updated: UPDATED,
  intro: {
    ar: "توضح سياسة الخصوصية هذه كيف تجمع منصة «عقارينو» (Akarino) البيانات وكيف تستخدمها وتحميها عند استخدام مساحة العمل لإدارة المبيعات العقارية، بما في ذلك تسجيل المستخدمين وإنشاء مساحات عمل متعددة وربط قنوات التواصل مثل ماسنجر وإنستغرام وواتساب يوتيوب وتقويمات Google. تشمل هذه السياسة بيانات أعضاء الفريق وبيانات عملائكم النهائيين الذين يتواصلون معكم عبر القنوات المتصلة. باستخدامكم الخدمة فإنكم تقرّون هذه السياسة.",
    en: "This Privacy Policy explains how the Akarino platform collects, uses, and protects data when you use the workspace for real-estate sales management, including user sign-up, the creation of multiple workspaces, and the connection of communication channels such as Facebook Messenger, Instagram, WhatsApp, YouTube, and Google Calendar. It covers both your team members' data and the data of your end customers who contact you through connected channels. By using the service you acknowledge this policy.",
  },
  sections: [
    {
      heading: { ar: "١. مسؤولية البيانات", en: "1. Data responsibility" },
      paragraphs: [
        {
          ar: "عند استخدامكم لعقارينو ضمن منظمتكم، تكون منظمتكم هي المسؤولة عن البيانات التي تجمعونها عن عملائكم النهائيين، وتكون منصة عقارينو المزوّد للخدمة (معالجًا) نيابةً عنكم. بالنسبة لبيانات حساباتكم وبيانات تشغيل المنصة، نكون نحن المعالج/المسؤول التشغيلي. للتواصل بشأن الخصوصية: " + CONTACT,
          en: "When you use Akarino within your organization, your organization is the controller of the data you collect about your end customers, and the Akarino platform acts as the service provider (processor) on your behalf. For your own account data and platform operation data, we act as the operator/processor. Privacy contact: " + CONTACT,
        },
      ],
    },
    {
      heading: { ar: "٢. البيانات التي نجمعها", en: "2. Data we collect" },
      paragraphs: [{ ar: "نجمع الفئات التالية من البيانات:", en: "We collect the following categories of data:" }],
      list: [
        { ar: "بيانات الحساب: الاسم والبريد الإلكتروني وصورة الملف الشخصي (عند تسجيل الدخول عبر Google) والدور داخل المنظمة (مدير نظام، مدير مبيعات، مسؤول مبيعات)، عبر خدمة المصادقة Firebase من Google.", en: "Account data: name, email address, profile picture (when signing in with Google), and role within the organization (admin, sales manager, sales agent), via Google Firebase Authentication." },
        { ar: "بيانات مساحة العمل: اسم المنظمة وهاتفها وبريدها ومنطقها الزمني وساعات العمل وسياسة الرد (playbook) وقاعدة المعرفة المعتمدة، بالإضافة إلى نسخ الوكيل وتقييماتها.", en: "Workspace data: organization name, phone, email, timezone, business hours, reply playbook and approved knowledge base, plus agent versions and their evaluations." },
        { ar: "بيانات المخزون: الوحدات العقارية التي تضيفونها (العناوين، الأسعار، المساحات، المرافق، الحالة) لأنها تُستخدم في توليد ردود الوكيل.", en: "Inventory data: the real-estate listings you add (addresses, prices, areas, amenities, status), because they are used to generate agent replies." },
        { ar: "بيانات التواصل مع العملاء النهائيين: جهات الاتصال والمحادثات والرسائل والتعليقات الواردة من القنوات المتصلة (ماسنجر، إنستغرام، واتساب، تعليقات يوتيوب)، ومعرّفات المنصة أو أرقام الهواتف الخاصة بالمرسلين، ومحتوى الرسائل، وحالة القراءة، والملاحظات الداخلية.", en: "End-customer communication data: contacts, conversations, messages, and comments received from connected channels (Messenger, Instagram, WhatsApp, YouTube comments), sender platform identifiers or phone numbers, message content, read state, and internal notes." },
        { ar: "بيانات العملاء المحتملين: بيانات التأهيل التي ينشئها الوكيل أو يعدّلها الفريق (الاحتياج، الميزانية، المناطق المفضلة، مصدر التواصل، حالة التأهيل) مرتبطة بالمحادثات.", en: "Lead data: qualification details created or edited by the agent or team (need, budget, preferred areas, source channel, qualification stage) linked to conversations." },
        { ar: "بيانات المواعيد: طلبات المعاينة والمواعيد المرتبطة بتقويم Google المتصل.", en: "Appointment data: viewing requests and appointments linked to connected Google Calendars." },
        { ar: "بيانات الاتصال ورموز الوصول: رموز OAuth لصفحات فيسبوك وإنستغرام ويوتيوب وتقويم Google، تُخزَّن مشفّرة (AES-256-GCM) ولا تظهر للمتصفح أبدًا.", en: "Connection credentials: OAuth tokens for Facebook Pages, Instagram, YouTube, and Google Calendar, stored encrypted (AES-256-GCM) and never exposed to the browser." },
        { ar: "البيانات التقنية: سجلات التدقيق (من فعل ماذا ومتى)، وسجلات أحداث الـ webhook الخام داخل منطقة محفوظة مقيّدة بحد أقصى، والتنبيهات الداخلية، وعلامات الوقت.", en: "Technical data: audit logs (who did what and when), raw webhook event records kept in a restricted area with a maximum cap, internal notifications, and timestamps." },
        { ar: "ملفات تعريف الارتباط: ملف جلسة دخول آمن (httpOnly) باسم akarino-firebase-session، وتفضيل اللغة، وملفات حالة مؤقتة قصيرة العمر أثناء ربط حسابات OAuth.", en: "Cookies: a secure httpOnly session cookie (akarino-firebase-session), a language preference, and short-lived state cookies during OAuth account linking." },
      ],
    },
    {
      heading: { ar: "٣. كيف نستخدم البيانات", en: "3. How we use data" },
      list: [
        { ar: "توفير الخدمة: تشغيل صندوق الوارد، وإدارة المخزون والعملاء المحتملين والمواعيد والتقارير داخل مساحة عمل منظمتكم.", en: "Providing the service: running the inbox, managing inventory, leads, appointments, and reporting inside your organization's workspace." },
        { ar: "توليد مسودات الرد: استخدام محتوى الرسائل وبيانات المخزون المعتمدة لتوليد ردود مقترحة بالذكاء الاصطناعي، مع بقاء الاعتماد بشريًا دائمًا.", en: "Generating reply drafts: using message content and approved inventory data to generate suggested replies with AI, while approval always remains human." },
        { ar: "الإرسال بعد الاعتماد: إرسال الردود المعتمدة إلى القنوات المتصلة نيابةً عنكم.", en: "Sending after approval: delivering approved replies to the connected channels on your behalf." },
        { ar: "المزامنة: قراءة وتحديث مواعيد التقويم لتفادي التعارض، وقراءة تعليقات يوتيوب للرد عليها.", en: "Synchronization: reading and updating calendar events to avoid conflicts, and reading YouTube comments to reply to them." },
        { ar: "الأمان والتشغيل: كشف إساءة الاستخدام، ومنع تكرار معالجة الأحداث، وحفظ سجلات تدقيق، وصيانة الخدمة.", en: "Security and operations: abuse detection, webhook de-duplication, audit logging, and service maintenance." },
        { ar: "الالتزامات القانونية: الاستجابة للطلبات القانونية المشروعة.", en: "Legal compliance: responding to lawful legal requests." },
      ],
    },
    {
      heading: { ar: "٤. المعالجة بالذكاء الاصطناعي", en: "4. AI processing" },
      paragraphs: [
        { ar: "تولّد المنصة مسودات ردود باستخدام نموذج ذكاء اصطناعي. إذا كانت منظمتكم مهيأة بمفتاح تشغيل لنموذج خارجي (مثل OpenAI) فقد تُرسل محتوى الرسالة وبيانات المخزون ذات الصلة إلى هذا المزوّد لتوليد المسودة؛ وإلا تُولَّد المسودات بواسطة قواعد محلية داخل المنصة دون إرسال محتوى إلى أي نموذج خارجي.", en: "The platform generates reply drafts using an AI model. If your organization is configured with an external model provider key (such as OpenAI), the message content and relevant inventory data may be sent to that provider to generate the draft; otherwise drafts are generated by local rules inside the platform without sending content to any external model." },
        { ar: "كل مسودة تحتاج اعتمادًا بشريًا قبل الإرسال، ولا ترسل المنصة أي رد تلقائيًا في الإصدار الحالي. تُستخدم تصحيحات المراجعين لاحقًا كمعرفة مقترحة داخل منظمتكم فقط، ولا تحدّث الوكيل تلقائيًا.", en: "Every draft requires human approval before sending; the platform sends no automatic replies in the current version. Reviewer corrections are later used as proposed knowledge within your organization only and never update the agent automatically." },
      ],
    },
    {
      heading: { ar: "٥. الأسس القانونية للمعالجة", en: "5. Legal bases for processing" },
      list: [
        { ar: "تنفيذ العقد: معالجة ضرورية لتقديم الخدمة المسجلة فيها (تشغيل المساحة، الردود، المواعيد).", en: "Contract performance: processing necessary to deliver the registered service (workspace operation, replies, appointments)." },
        { ar: "المصلحة المشروعة: تشغيل آمن، ومنع إساءة الاستخدام، وصيانة الجودة.", en: "Legitimate interest: secure operation, abuse prevention, and quality maintenance." },
        { ar: "الموافقة: عند طلبها صراحةً (مثل ربط حسابات خارجية أو منح أذونات المنصات).", en: "Consent: where explicitly requested (such as linking external accounts or granting platform permissions)." },
        { ar: "التزام قانوني: عند وجود طلب قانوني صحيح.", en: "Legal obligation: where a valid legal request exists." },
      ],
    },
    {
      heading: { ar: "٦. جهات المعالجة والشركاء", en: "6. Processors and partners" },
      list: [
        { ar: "Cloudflare: استضافة التطبيق (Workers) وتخزين البيانات (D1) وطوابير الرسائل (Queues).", en: "Cloudflare: application hosting (Workers), data storage (D1), and message queues (Queues)." },
        { ar: "Google Firebase: المصادقة وتسجيل الدخول (بريد/كلمة مرور أو Google).", en: "Google Firebase: authentication and sign-in (email/password or Google)." },
        { ar: "Meta (فيسبوك/إنستغرام/واتساب): منصات القنوات المتصلة؛ وتخضع بيانات المحادثات هناك لشروط منصة Meta.", en: "Meta (Facebook/Instagram/WhatsApp): the connected channel platforms; conversation data there is subject to Meta's platform terms." },
        { ar: "Google: تقويم Google وتعليقات يوتيوب عبر OAuth.", en: "Google: Google Calendar and YouTube comments via OAuth." },
        { ar: "OpenAI (اختياري): توليد المسودات فقط إذا هيأت منظمتكم مفتاحًا خارجيًا؛ وإلا فالمعالجة محلية بالكامل.", en: "OpenAI (optional): draft generation only if your organization configures an external key; otherwise processing is fully local." },
      ],
    },
    {
      heading: { ar: "٧. مشاركة البيانات والإفصاح", en: "7. Data sharing and disclosure" },
      paragraphs: [
        { ar: "لا نبيع بياناتكم الشخصية ولا نشاركها لإعلانات. تقتصر المشاركة على مزوّدي الخدمة السابقين لضرورات التشغيل، أو عند وجود التزام قانوني، أو لحماية الحقوق. قد تُنقل البيانات وتُعالج خارج بلد إقامتكم (بنية تحتية سحابية دولية)، ويبقى وصولكم مقيّدًا بمنظمتكم.", en: "We do not sell your personal data and do not share it for advertising. Sharing is limited to the service processors listed above for operational necessity, or where legally required, or to protect rights. Data may be transferred and processed outside your country (international cloud infrastructure), while access remains scoped to your organization." },
      ],
    },
    {
      heading: { ar: "٨. الاحتفاظ بالبيانات", en: "8. Data retention" },
      paragraphs: [
        { ar: "تحتفظ المنصة ببيانات عملائكم لمدة احتفاظ تحددها منظمتكم (الافتراضي ٧٣٠ يومًا)، وتنفّذ مهمة دورية تحذف سجلات العملاء والمحادثات والرسائل والأعمال المرتبطة التي تجاوزت المدة. تُحفظ سجلات أحداث الـ webhook داخل حد أقصى عددية، وتُقيد سجلات التدقيق بلا بيانات شخصية حساسة. عند طلب حذف عميل من داخل التطبيق (بصلاحية مدير النظام) تُحذف بياناته المرتبطة مع بقاء سجل تدقيق غير شخصي يثبت تنفيذ الطلب.", en: "We retain your customers' data for a retention period set by your organization (default 730 days). A scheduled job removes customer records, conversations, messages, and related business data older than that period. Webhook event records are kept within a numeric cap, and audit logs contain no sensitive personal data. When a customer is deleted from inside the app (by a system admin), their related data is removed while a non-personal audit record proves the deletion was executed." },
      ],
    },
    {
      heading: { ar: "٩. حقوقك وحقوق عملائكم", en: "9. Your rights and your customers' rights" },
      paragraphs: [
        { ar: "يمكنكم عبر التطبيق: تنزيل نسخة JSON من بيانات منظمتكم، وتعديل البيانات، وحذف بيانات عميل نهائيًا بإجراء موثق. يمكن لعملائكم النهائيين طلب الوصول أو التصحيح أو الحذف عن طريق التواصل مع منظمتكم (المسؤولة الأول) أو معنا نيابةً عنها. لممارسة أي من الحقوق راسلونا على " + CONTACT + " وسنستجيب خلال المدة المعقولة وبما تلزمه القوانين ذات الصلة.", en: "Through the app you can: download a JSON export of your organization's data, edit data, and permanently delete a customer's data via a documented action. Your end customers may request access, correction, or deletion by contacting your organization (the first-party controller) or contacting us on its behalf. To exercise any right, email " + CONTACT + " and we will respond within a reasonable period as required by applicable laws." },
      ],
    },
    {
      heading: { ar: "١٠. أمن المعلومات", en: "10. Security" },
      list: [
        { ar: "تشفير رموز الوصول المخزنة بخوارزمية AES-256-GCM، والأسرار لا تغادر خادم المنصة أبدًا.", en: "Stored access tokens are encrypted with AES-256-GCM; secrets never leave the platform server." },
        { ar: "جلسات عبر ملفات تعريف ارتباط httpOnly وآمنة، وتحقق بلا حالة من رموز Firebase.", en: "Sessions via secure httpOnly cookies and stateless verification of Firebase tokens." },
        { ar: "صلاحيات أدوار (مدير نظام/مدير مبيعات/مسؤول مبيعات) وعزل كامل بين المنظمات.", en: "Role-based permissions (admin/manager/agent) and complete isolation between organizations." },
        { ar: "تحقق من تواقيع الـ webhook (HMAC-SHA256) ومقارنة بزمن ثابت، ومنع التكرار.", en: "Webhook signature verification (HMAC-SHA256) with constant-time comparison and de-duplication." },
        { ar: "سجلات تدقيق للإجراءات الحساسة.", en: "Audit logs for sensitive actions." },
      ],
    },
    {
      heading: { ar: "١١. الأطفال", en: "11. Children" },
      paragraphs: [
        { ar: "الخدمة موجّهة لشركات وفرق مبيعات عقارية بالغة، ولا نجمع عن قصد بيانات أطفال دون سن السادسة عشرة. إذا علمنا بذلك نحذفها فورًا.", en: "The service is intended for adult real-estate companies and sales teams. We do not knowingly collect data about children under 16. If we learn we have, we delete it immediately." },
      ],
    },
    {
      heading: { ar: "١٢. النقل الدولي", en: "12. International transfers" },
      paragraphs: [
        { ar: "تُستضاف البيانات على بنية Cloudflare السحابية وقد تُعالج في مناطق جغرافية مختلفة. يظل نقل البيانات محميًا بالتعاقدات الأمنية نفسها المطبقة محليًا.", en: "Data is hosted on Cloudflare's cloud infrastructure and may be processed in different geographic regions. Transfers remain protected by the same security commitments applied locally." },
      ],
    },
    {
      heading: { ar: "١٣. تعديلات السياسة", en: "13. Policy changes" },
      paragraphs: [
        { ar: "قد نُحدّث هذه السياسة؛ عند وجود تغيير جوهري نُظهر تاريخ آخر تحديث أعلاه ونضيف إشعارًا داخل التطبيق عند الدخول التالي.", en: "We may update this policy. For material changes we show the revised last-updated date above and add an in-app notice on the next sign-in." },
      ],
    },
    {
      heading: { ar: "١٤. التواصل", en: "14. Contact" },
      paragraphs: [
        { ar: "لأي استفسار بخصوص الخصوصية: " + CONTACT, en: "Any privacy inquiry: " + CONTACT },
      ],
    },
  ],
};

export const termsDocument: LegalDocument = {
  slug: "terms",
  title: { ar: "شروط الاستخدام", en: "Terms of Use" },
  subtitle: { ar: "منصة عقارينو لإدارة مبيعات العقارات", en: "The Akarino real-estate sales workspace" },
  updated: UPDATED,
  intro: {
    ar: "بإنشاء حساب أو استخدام منصة «عقارينو» فإنكم توافقون على شروط الاستخدام هذه. تحكم هذه الشروط مساحات العمل متعددة المنظمات، وتسجيل المستخدمين، وربط قنوات التواصل، واستخدام مسودات الرد المولدة بالذكاء الاصطناعي التي يعتمدونها قبل الإرسال.",
    en: "By creating an account or using the Akarino platform you agree to these Terms of Use. They govern multi-organization workspaces, user sign-up, communication channel connections, and the use of AI-generated reply drafts that you approve before sending.",
  },
  sections: [
    {
      heading: { ar: "١. قبول الشروط والأهلية", en: "1. Acceptance and eligibility" },
      paragraphs: [
        { ar: "يجب أن يكون عمركم ١٨ عامًا فأكثر، وأهلًا قانونيًا بتحمّل الالتزامات نيابةً عن منظمتكم. إذا كنتم تستخدمون الخدمة لحساب شركة، تقرّون بأنكم تملكون صلاحية التزام منظمتكم بهذه الشروط.", en: "You must be at least 18 years old and legally able to accept these obligations on behalf of your organization. If you use the service for a company account, you represent that you are authorized to bind your organization to these terms." },
      ],
    },
    {
      heading: { ar: "٢. وصف الخدمة", en: "2. Description of the service" },
      paragraphs: [
        { ar: "عقارينو مساحة عمل للمبيعات العقارية: صندوق وارد موحّد للقنوات المتصلة (ماسنجر، إنستغرام، واتساب، تعليقات يوتيوب)، وإدارة مخزون الوحدات والعملاء المحتملين والمواعيد، ووكيل ذكاء اصطناعي يولّد مسودات ردود بالعامية المصرية. في الإصدار الحالي كل ردود الذكاء الاصطناعي خاضعة لمراجعة واعتماد بشري، ولا يوجد إرسال تلقائي.", en: "Akarino is a real-estate sales workspace: a unified inbox for connected channels (Messenger, Instagram, WhatsApp, YouTube comments), management of listing inventory, leads, and appointments, and an AI agent that drafts replies in Egyptian Arabic. In the current version every AI reply is subject to human review and approval; there is no auto-send." },
      ],
    },
    {
      heading: { ar: "٣. الحسابات وتسجيل الدخول", en: "3. Accounts and sign-in" },
      list: [
        { ar: "التسجيل عبر Firebase (البريد الإلكتروني/كلمة المرور أو حساب Google). يجب أن يكون بريدكم مسجلًا في فريق منظمتكم، أو تُدخل رمز إعداد مدير النظام لإنشاء أول حساب مدير.", en: "Sign-up via Firebase (email/password or Google account). Your email must be registered in your organization's team, or you enter the admin setup code to create the first admin account." },
        { ar: "أنتم مسؤولون عن الحفاظ على سرية بيانات الدخول وعن كل نشاط يتم عبر حسابكم.", en: "You are responsible for keeping your sign-in credentials confidential and for all activity under your account." },
        { ar: "يدير مدير النظام أعضاء الفريق والأدوار؛ قد تُعطَّل حسابات عند مغادرة الأعضاء أو المخالفة.", en: "The system admin manages team members and roles; accounts may be disabled when members leave or upon violations." },
      ],
    },
    {
      heading: { ar: "٤. مساحات العمل والعزل بين المنظمات", en: "4. Workspaces and organization isolation" },
      paragraphs: [
        { ar: "كل منظمة مساحة عمل مستقلة تمامًا: البيانات والمخزون والمحادثات والفريق لا يظهر لأي منظمة أخرى، والوصول يُطابق البريد المسجل مع عضوية المنظمة ودورها. أنتم مسؤولون عن دقة بيانات مخزونكم وعن صلاحيات أعضائكم.", en: "Each organization is a fully isolated workspace: data, inventory, conversations, and team are never visible to another organization, and access matches registered email against organization membership and role. You are responsible for the accuracy of your inventory data and for your members' permissions." },
      ],
    },
    {
      heading: { ar: "٥. الاستخدام المقبول", en: "5. Acceptable use" },
      paragraphs: [{ ar: "تلتزمون بما يلي:", en: "You agree not to:" }],
      list: [
        { ar: "إرسال رسائل غير مرغوبة أو مخالفة لقوانين التجارة أو لقواعد منصات Meta/Google/واتساب/يوتيوب.", en: "Send unsolicited messages or content violating commerce laws or the policies of Meta/Google/WhatsApp/YouTube platforms." },
        { ar: "استخدام الخدمة لمحتوى غير قانوني أو احتيالي أو مضلل، أو للتواصل باسم جهات لا تملكون صفة التمثيل عنها.", en: "Use the service for unlawful, fraudulent, or misleading content, or to communicate on behalf of parties you are not authorized to represent." },
        { ar: "محاولة اختراق أو تجاوز الصلاحيات أو عزل المنظمات أو تعطيل الخدمة.", en: "Attempt to breach security, bypass permissions or organization isolation, or disrupt the service." },
        { ar: "استخراج بيانات المنصة آليًا (scraping) أو إعادة بيع الخدمة أو ترخيصها دون إذن.", en: "Scrape the platform or resell/sublicense the service without permission." },
        { ar: "تحميل برمجيات ضارة أو إساءة استخدام قدرات الذكاء الاصطناعي لتوليد محتوى مضلل.", en: "Upload malware or abuse AI capabilities to generate misleading content." },
      ],
    },
    {
      heading: { ar: "٦. محتواكم وبيانات عملائكم", en: "6. Your content and your customers' data" },
      paragraphs: [
        { ar: "تحتفظون بملكية بياناتكم ومحتواكم. تمنحون المنصة ترخيصًا محدودًا المعالجة هذه البيانات فقط لتشغيل الخدمة (توليد المسودات، المزامنة، النسخ الاحتياطي، سجلات التدقيق). أنتم تقرّون بأنكم تملكون الحق أو الأساس القانوني لمعالجة البيانات الشخصية لعملائكم الذين يتواصلون معكم عبر القنوات المتصلة، وبأنكم ستحترمون طلباتهم المتعلقة ببياناتهم.", en: "You retain ownership of your data and content. You grant the platform a limited license to process this data solely to operate the service (draft generation, synchronization, backups, audit logs). You represent that you hold the right or legal basis to process the personal data of your customers who contact you through connected channels, and that you will honor their data-related requests." },
      ],
    },
    {
      heading: { ar: "٧. مخرجات الذكاء الاصطناعي", en: "7. AI outputs" },
      paragraphs: [
        { ar: "المسودات اقتراحات آلية قد تحتوي أخطاء أو معلومات غير دقيقة. الاعتماد بشروط: لا يُرسل أي رد قبل مراجعة بشرية واعتماده، وأنتم تتحملون كامل المسؤولية عن الردود التي تعتمدونها أو ترسلونها يدويًا. لا تشكّل المخرجات استشارة قانونية أو مالية أو تسويقية، ولا ضمان لتوفر وحدات أو أسعار.", en: "Drafts are automated suggestions that may contain errors or inaccurate information. Approval is mandatory: no reply is sent before human review and approval, and you bear full responsibility for replies you approve or send manually. Outputs are not legal, financial, or marketing advice, and there is no guarantee of unit availability or prices." },
      ],
    },
    {
      heading: { ar: "٨. الخدمات المتصلة الطرف الثالث", en: "8. Third-party connected services" },
      paragraphs: [
        { ar: "يعتمد ربط ماسنجر/إنستغرام/واتساب ويوتيوب وتقويم Google على منصات الطرف الثالث وشروطها وسياساتها وتوافرها. قد تُغيّر هذه المنصات سياساتها أو تتعطّل خدماتها؛ لا نتحمل المسؤولية عن ذلك، وتلتزمون بأن تكونوا مهيئين حساباتكم وصلاحياتكم بما يتوافق مع شروط تلك المنصات.", en: "Connecting Messenger/Instagram/WhatsApp, YouTube, and Google Calendar depends on third-party platforms, their terms, policies, and availability. These platforms may change policies or suffer outages; we are not responsible for that, and you must configure your accounts and permissions in compliance with those platforms' terms." },
      ],
    },
    {
      heading: { ar: "٩. الرسوم", en: "9. Fees" },
      paragraphs: [
        { ar: "الخدمة مجانية في مرحلتها الحالية. أي خطط مدفوعة مستقبلًا ستُعلَن مسبقًا مع إشعار قبل بدء أي رسوم، ولن تُفرض رسوم بأثر رجعي.", en: "The service is free in its current phase. Any future paid plans will be announced in advance with notice before any charges begin; no retroactive charges will be applied." },
      ],
    },
    {
      heading: { ar: "١٠. الملكية الفكرية", en: "10. Intellectual property" },
      paragraphs: [
        { ar: "التطبيق والشعارات وقواعد التشغيل مملوكة لعقارينو. بياناتكم ومحتواكم وملكية عملائكم تبقى مملوكة لكم. لا يُمنح أي ترخيص خارج ترخيص تشغيل الخدمة.", en: "The application, logos, and operating rules are owned by Akarino. Your data, content, and customer ownership remain yours. No license is granted beyond operating the service." },
      ],
    },
    {
      heading: { ar: "١١. التعديل والإيقاف والإنهاء", en: "11. Modification, suspension, and termination" },
      paragraphs: [
        { ar: "قد نطور الخدمة أو نوقف ميزات مع إشعار معقول. يمكنكم التوقف عن استخدام الخدمة في أي وقت؛ وبنهائه يُحذف الوصول وتُطبق سياسة الاحتفاظ على البيانات المتبقية. يجوز لنا تعليق أو إنهاء الوصول عند مخالفة هذه الشروط أو الأسرار أو عند وجود طلب قانوني، مع تصدير البيانات متى أمكن.", en: "We may develop the service or discontinue features with reasonable notice. You may cease use at any time; upon termination, access is removed and the retention policy applies to remaining data. We may suspend or terminate access for violations of these terms, for security reasons, or upon legal request, with data export where possible." },
      ],
    },
    {
      heading: { ar: "١٢. إخلاء المسؤولية", en: "12. Disclaimers" },
      paragraphs: [
        { ar: "تُقدم الخدمة «كما هي» وفق الحالة المتاحة، دون ضمانات صريحة أو ضمنية بشأن دقة مخرجات الذكاء الاصطناعي أو توقف المنصات الطرف الثالث أو ملاءمتها لغرض محدد.", en: "The service is provided \"as is\" and \"as available\", without express or implied warranties regarding AI output accuracy, third-party platform uptime, or fitness for a particular purpose." },
      ],
    },
    {
      heading: { ar: "١٣. تحديد المسؤولية", en: "13. Limitation of liability" },
      paragraphs: [
        { ar: "إلى أقصى حد يسمح به القانون، لا تتحمل المنصة عن أضرار غير مباشرة أو خسارة أرباح أو بيانات ناتجة عن استخدام الخدمة أو عن الردود التي اعتمدتموها، ولا تتجاوز مسؤوليتنا الإجمالية الحد المدفوع فعليًا (إن وُجد) خلال ١٢ شهرًا سابقة للمطالبة.", en: "To the maximum extent permitted by law, the platform is not liable for indirect damages, lost profits, or data loss arising from use of the service or from replies you approved, and our aggregate liability does not exceed the amount actually paid (if any) in the 12 months preceding the claim." },
      ],
    },
    {
      heading: { ar: "١٤. التعويض", en: "14. Indemnification" },
      paragraphs: [
        { ar: "تتعهدون بتعويض المنصة ضد مطالبات ناتجة عن استخدامكم الخدمة أو محتواكم أو مخالفةكم لشروط منصات الطرف الثالث أو لحقوق الغير.", en: "You agree to indemnify the platform against claims arising from your use of the service, your content, or your violation of third-party platform terms or third-party rights." },
      ],
    },
    {
      heading: { ar: "١٥. القانون المطبق وحل النزاعات", en: "15. Governing law and disputes" },
      paragraphs: [
        { ar: "تخضع هذه الشروط لقانون جمهورية مصر العربية. يُسعى للتسلسل الودّي أولًا؛ عند التعثر تُختص محاكم القاهرة التجارية/المدنية المختصة.", en: "These terms are governed by the laws of the Arab Republic of Egypt. Amicable settlement is attempted first; failing that, the competent commercial/civil courts of Cairo have jurisdiction." },
      ],
    },
    {
      heading: { ar: "١٦. تعديلات الشروط", en: "16. Changes to the terms" },
      paragraphs: [
        { ar: "قد نُحدّث هذه الشروط؛ يستمر استخدامكم بعد التحديث موافقةً عليها. وتُبلَّغ التغييرات الجوهرية عبر تاريخ «آخر تحديث» وإشعار داخل التطبيق.", en: "We may update these terms; continued use after an update constitutes acceptance. Material changes are signaled by the \"last updated\" date and an in-app notice." },
      ],
    },
    {
      heading: { ar: "١٧. التواصل", en: "17. Contact" },
      paragraphs: [
        { ar: "استفسارات الشروط والدعم: " + CONTACT, en: "Terms and support inquiries: " + CONTACT },
      ],
    },
  ],
};
