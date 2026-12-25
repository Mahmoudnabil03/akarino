import { english } from "./english";
import { phrases } from "./phrases";
import { productEnglish } from "./product-english";
import type { Language } from "./types";

// Arabic letter class used for word-boundary lookarounds so replacements never fire
// inside a longer Arabic word (e.g. "و" within "مسؤول", or "بيع" within "مبيعات").
const AR = "[\\u0600-\\u06FF]";
const arabicPresent = /[\u0600-\u06FF]/;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// One lazily-compiled, longest-first, word-boundary-aware alternation regex. Building a
// single regex on first use (not at module load) keeps this work out of Worker startup and
// is faster per string than hundreds of individual patterns.
let combinedPhrases: RegExp | null = null;
function getCombinedPhrases(): RegExp {
  if (!combinedPhrases) {
    const ordered = Object.entries(phrases).sort((a, b) => b[0].length - a[0].length);
    combinedPhrases = new RegExp(`(?<!${AR})(?:${ordered.map(([arabic]) => escapeRegExp(arabic)).join("|")})(?!${AR})`, "g");
  }
  return combinedPhrases;
}

function applyPhrases(text: string): string {
  return text.replace(getCombinedPhrases(), (match) => phrases[match] ?? match);
}

const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const months: Record<string, string> = {
  "يناير": "January", "فبراير": "February", "مارس": "March", "أبريل": "April", "إبريل": "April", "مايو": "May", "يونيو": "June", "يوليو": "July",
  "أغسطس": "August", "اغسطس": "August", "سبتمبر": "September", "أكتوبر": "October", "اكتوبر": "October", "نوفمبر": "November", "ديسمبر": "December",
};
const weekdays: Record<string, string> = { "الأحد": "Sunday", "الاحد": "Sunday", "الاثنين": "Monday", "الإثنين": "Monday", "الثلاثاء": "Tuesday", "الأربعاء": "Wednesday", "الاربعاء": "Wednesday", "الخميس": "Thursday", "الجمعة": "Friday", "السبت": "Saturday" };
const fragments: Array<[RegExp, string]> = [
  [/القاهرة الجديدة/g, "New Cairo"], [/التجمع الخامس/g, "Fifth Settlement"], [/الشيخ زايد/g, "Sheikh Zayed"], [/مدينة نصر/g, "Nasr City"],
  [/المعادي/g, "Maadi"], [/العاصمة الإدارية/g, "New Administrative Capital"], [/الحي الثامن/g, "8th District"], [/القاهرة/g, "Cairo"], [/الجيزة/g, "Giza"], [/مصر/g, "Egypt"],
  [/ج\.م\./g, "EGP"], [/جنيه مصري/g, "EGP"], [/جنيهًا/g, "EGP"], [/جنيه/g, "EGP"], [/م²/g, "sqm"], [/متر مربع/g, "sqm"],
  [/شهريًا/g, "monthly"], [/سنويًا/g, "yearly"], [/ربع سنوي/g, "quarterly"], [/شهري/g, "monthly"], [/سنوي/g, "yearly"],
  [/مفروشة/g, "furnished"], [/غير مفروشة/g, "unfurnished"], [/متاح/g, "available"], [/محجوز/g, "reserved"], [/مؤجر/g, "rented"], [/مباع/g, "sold"],
  [/إيجار/g, "Rent"], [/بيع/g, "Sale"], [/شقة/g, "Apartment"], [/فيلا/g, "Villa"], [/دوبلكس/g, "Duplex"], [/ستوديو/g, "Studio"], [/تجاري/g, "Commercial"],
  [/واتساب/g, "WhatsApp"], [/ماسنجر/g, "Messenger"], [/إنستغرام/g, "Instagram"], [/تيك توك/g, "TikTok"], [/يوتيوب/g, "YouTube"],
];

function latinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)))
    .replace(/٬/g, ",")
    .replace(/٫/g, ".")
    .replace(/٪/g, "%");
}

function dynamicEnglish(value: string): string {
  let text = value.trim();
  if (!text) return value;

  // Organization settings description carries the organization name in the middle, so the
  // exact dictionary cannot match it; swap the frame around the name.
  text = text.replace(
    /^إدارة\s+(.+?)\s+والفريق والاتصالات والخصوصية\.\s*التغييرات الحساسة موثقة في سجل التدقيق\.?$/,
    (_match, organization: string) => `Managing ${organization === "عقارينو" ? "Akarino" : organization} and team, integrations, and privacy. Sensitive changes are documented in the audit log.`,
  );

  // Exact dictionary hits for " · "-separated segments and "label: value" prefixes, so
  // composed strings ("آخر نشاط · 5 min ago") use the same mapping as the standalone label.
  if (arabicPresent.test(text)) {
    text = text.split(/(\s+·\s+)/).map((segment) => {
      if (/^\s+·\s+$/.test(segment)) return segment;
      const exact = lookup(segment) ?? lookup(segment.trim());
      if (exact !== undefined) return exact;
      const colon = segment.match(/^([^:]+):(\s+)([\s\S]*)$/);
      if (colon) {
        const label = lookup(colon[1]) ?? lookup(colon[1].trim());
        if (label !== undefined) return `${label}:${colon[2]}${colon[3]}`;
      }
      return segment;
    }).join("");
    text = text.replace(/·\s*نافذة الرد حتى/g, "· Reply window until");
  }

  // Whole-string numeric patterns. "$1" preserves the captured number.
  const exactDynamic: Array<[RegExp, string]> = [
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*د(?:قيقة)?$/i, "$1 min ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*دقائق$/i, "$1 min ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*س(?:اعة)?$/i, "$1 hr ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*ساعات$/i, "$1 hr ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*يوم$/i, "$1 day ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*أيام$/i, "$1 days ago"],
    [/^منذ\s+لحظات?$/i, "Just now"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*محادثات?$/i, "$1 conversations"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*محادثة$/i, "$1 conversation"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مسودات?$/i, "$1 drafts"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مسودة$/i, "$1 draft"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*نتائج?$/i, "$1 results"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*نتيجة$/i, "$1 results"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*عملاء?$/i, "$1 leads"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*وحدات?$/i, "$1 listings"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*وحدة$/i, "$1 listing"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*خبر$/i, "$1 news items"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مواعيد?$/i, "$1 appointments"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*موعد$/i, "$1 appointment"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*رسائل?$/i, "$1 messages"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*رسالة$/i, "$1 message"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*تعليقات?$/i, "$1 comments"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*تعليق$/i, "$1 comment"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*غرف?$/i, "$1 rooms"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*غرفة$/i, "$1 room"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*حمام(?:ات)?$/i, "$1 baths"],
    [/^ثقة\s*([0-9٠-٩۰-۹]+)\s*%$/i, "$1% confidence"],
    [/^ثقة\s*([0-9٠-٩۰-۹]+)\s*٪$/i, "$1% confidence"],
    [/^التالية\s+(.+)$/i, "Next $1"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مفعّلة$/i, "$1 active"],
    [/^آخر تقييم\s+(.+)$/i, "Last evaluation $1"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*دروس مقترحة$/i, "$1 proposed lessons"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*تشغيلات موثقة$/i, "$1 recorded runs"],
    [/^غير مسند\s*\(([0-9٠-٩۰-۹,٬]+)\)$/i, "Unassigned ($1)"],
    [/^بداية المحادثة\s*·\s*(.+)$/i, "Conversation started · $1"],
    [/^إسناد\s+(.+?)\s+إلى\s+(.+)$/i, "Assign $1 to $2"],
    [/^إسناد إلى\s+(.+)$/i, "Assigned to $1"],
    [/^إلغاء إسناد — كان إلى\s+(.+)$/i, "Unassigned — was assigned to $1"],
    [/^سيعود\s+(.+?)\s+إلى قائمة غير المسند لدى المدير\.?$/i, "Will return $1 to the manager's unassigned list."],
    [/^([0-9٠-٩۰-۹,٬]+)\s+من\s+([0-9٠-٩۰-۹,٬]+)\s+قرارات?$/i, "$1 of $2 decisions"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*د$/i, "$1 min"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*س$/i, "$1 hr"],
    // AI learning loop toasts (dynamic frames the phrase dictionary cannot compose).
    [/^اقتُرح\s+([0-9٠-٩]+)\s+درسًا من المكسبات بانتظار اعتمادك\.?$/i, "$1 proposed lessons from wins await your approval."],
    [/^حُدّثت تضمينات\s+([0-9٠-٩]+)\s+عنصرًا\.?$/i, "Refreshed embeddings for $1 entries."],
    [/^اكتمل التقييم الحي بدرجة\s+([0-9٠-٩]+)٪\s*على النموذج\s+(.+)$/i, "Live evaluation completed at $1% on model $2"],
    [/^اكتمل التقييم الحي بدرجة\s+([0-9٠-٩]+)٪\s*— أقل من ٩٠٪\s*المطلوبة للتفعيل\.?$/i, "Live evaluation completed at $1% — below the 90% required for activation."],
  ];
  for (const [pattern, replacement] of exactDynamic) {
    if (pattern.test(text)) return latinDigits(text.replace(pattern, replacement));
  }

  text = text.replace(/ثقة\s*([0-9٠-٩۰-۹]+)\s*[٪%]/g, "$1% confidence");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*دقيقة/g, "$1 min ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*دقائق/g, "$1 min ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*ساعة/g, "$1 hr ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*ساعات/g, "$1 hr ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*يوم/g, "$1 days ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*أيام/g, "$1 days ago");
  text = text.replace(/منذ\s+لحظات?/g, "Just now");
  text = text.replace(/(^|\s)ص(?=\s|$|:)/g, "$1AM");
  text = text.replace(/(^|\s)م(?=\s|$|:)/g, "$1PM");

  // Translate general text via the word-boundary phrase dictionary before the narrower
  // fragment/count rules so full phrases (e.g. "تقسيط متاح", "غير مفروشة") win over single words.
  if (arabicPresent.test(text)) text = applyPhrases(text);

  Object.entries(weekdays).forEach(([ar, en]) => { text = text.replace(new RegExp(`(?<!${AR})${escapeRegExp(ar)}(?!${AR})`, "g"), en); });
  Object.entries(months).forEach(([ar, en]) => { text = text.replace(new RegExp(`(?<!${AR})${escapeRegExp(ar)}(?!${AR})`, "g"), en); });
  fragments.forEach(([pattern, replacement]) => {
    text = text.replace(new RegExp(`(?<!${AR})(?:${pattern.source})(?!${AR})`, "g"), replacement);
  });

  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+محادثات?/g, (_m, n) => latinDigits(n) + " conversations");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+مسودات?/g, (_m, n) => latinDigits(n) + " drafts");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+نتائج?/g, (_m, n) => latinDigits(n) + " results");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+عملاء?/g, (_m, n) => latinDigits(n) + " leads");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+وحدات?(?=\s|$|[.,)])/g, (_m, n) => latinDigits(n) + " listings");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+مواعيد?/g, (_m, n) => latinDigits(n) + " appointments");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+رسائل?/g, (_m, n) => latinDigits(n) + " messages");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+غرف(?:ة)?/g, (_m, n) => latinDigits(n) + " rooms");
  text = text.replace(/([0-9٠-٩۰-۹,٬]+)\s+حمام(?:ات)?/g, (_m, n) => latinDigits(n) + " baths");

  text = latinDigits(text);
  text = text.replace(/\s+،/g, ",").replace(/،/g, ",").replace(/؛/g, ";").replace(/؟/g, "?");
  // Fallback: translate any remaining Arabic via the word-boundary phrase dictionary so the
  // English UI is not left with stray Arabic words. Only runs when Arabic would remain.
  if (arabicPresent.test(text)) text = applyPhrases(text).replace(/\s{2,}/g, " ").trim();
  return text;
}

function lookup(core: string): string | undefined {
  return productEnglish[core] ?? english[core] ?? english[core.trim()];
}

export function translateExact(value: string, language: Language): string {
  if (language === "ar" || !value) return value;
  const core = value.trim();
  if (!core) return value;
  return lookup(core) ?? value;
}

// Avatar initials for a person's name. In English mode use the English name's
// initial (or the Latin username initial for names without a dictionary entry)
// so avatars never show Arabic letters in the English interface.
export function localizedInitial(name: string | undefined, language: Language, fallback?: string): string {
  if (!name) return "";
  let source = name.trim();
  if (language === "en") {
    const exact = lookup(source);
    if (exact !== undefined) source = exact;
    else if (fallback && !arabicPresent.test(fallback)) source = fallback;
    else if (arabicPresent.test(source)) source = source.match(/[A-Za-z0-9]/)?.[0] ?? "?";
  }
  return source.slice(0, 1).toUpperCase();
}

export function translateText(value: string, language: Language): string {
  if (language === "ar" || !value) return value;
  const match = value.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return value;
  const [, leading, core, trailing] = match;
  if (!core.trim()) return value;
  let translated = lookup(core);
  if (translated === undefined) {
    // Count-prefixed phrases ("3 مسودات تنتظر…") reuse the exact mapping of the phrase
    // without the count, so dynamic counters keep the full English sentence.
    const counted = core.match(/^([0-9٠-٩۰-۹,٬]+)\s+(.+)$/);
    if (counted) {
      const rest = lookup(counted[2]);
      if (rest !== undefined) translated = `${latinDigits(counted[1])} ${rest}`;
    }
  }
  if (translated === undefined) {
    // Count-suffixed labels ("قيد المراجعة (3)") reuse the exact mapping of the label so
    // dropdown options and status counters stay translated instead of falling back word-by-word.
    const suffixed = core.match(/^(.+?)\s*\(([0-9٠-٩۰-۹,٬]+)\)$/);
    if (suffixed) {
      const label = lookup(suffixed[1]) ?? lookup(suffixed[1].trim());
      if (label !== undefined) translated = `${label} (${latinDigits(suffixed[2])})`;
    }
  }
  if (translated === undefined) translated = dynamicEnglish(core);
  return leading + translated + trailing;
}
