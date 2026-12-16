import { english } from "./english";
import type { Language } from "./types";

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

  const exactDynamic: Array<[RegExp, string]> = [
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*د(?:قيقة)?$/i, " min ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*س(?:اعة)?$/i, " hr ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*يوم$/i, " day ago"],
    [/^منذ\s+([0-9٠-٩۰-۹]+)\s*أيام$/i, " days ago"],
    [/^منذ\s+لحظات?$/i, "Just now"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*محادثات?$/i, " conversations"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*محادثة$/i, " conversation"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مسودات?$/i, " drafts"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مسودة$/i, " draft"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*نتائج?$/i, " results"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*نتيجة$/i, " result"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*عملاء?$/i, " leads"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*وحدات?$/i, " listings"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*وحدة$/i, " listing"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*مواعيد?$/i, " appointments"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*موعد$/i, " appointment"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*رسائل?$/i, " messages"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*رسالة$/i, " message"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*تعليقات?$/i, " comments"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*تعليق$/i, " comment"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*غرف?$/i, " rooms"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*غرفة$/i, " room"],
    [/^([0-9٠-٩۰-۹,٬]+)\s*حمام(?:ات)?$/i, " baths"],
    [/^ثقة\s*([0-9٠-٩۰-۹]+)\s*%$/i, "% confidence"],
    [/^ثقة\s*([0-9٠-٩۰-۹]+)\s*٪$/i, "% confidence"],
  ];
  for (const [pattern, replacement] of exactDynamic) {
    if (pattern.test(text)) return latinDigits(text.replace(pattern, replacement));
  }

  text = text.replace(/ثقة\s*([0-9٠-٩۰-۹]+)\s*[٪%]/g, "% confidence");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*دقيقة/g, " min ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*دقائق/g, " min ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*ساعة/g, " hr ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*ساعات/g, " hr ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*يوم/g, " days ago");
  text = text.replace(/منذ\s+([0-9٠-٩۰-۹]+)\s*أيام/g, " days ago");
  text = text.replace(/منذ\s+لحظات?/g, "Just now");
  text = text.replace(/\bص\s*$/g, "AM");
  text = text.replace(/\bم\s*$/g, "PM");
  text = text.replace(/(^|\s)ص(?=\s|$|:)/g, "");
  text = text.replace(/(^|\s)م(?=\s|$|:)/g, "");

  Object.entries(weekdays).forEach(([ar, en]) => { text = text.replace(new RegExp(ar, "g"), en); });
  Object.entries(months).forEach(([ar, en]) => { text = text.replace(new RegExp(ar, "g"), en); });
  fragments.forEach(([pattern, replacement]) => { text = text.replace(pattern, replacement); });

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
  text = text.replace(/\s+،/g, ",").replace(/،/g, ",").replace(/؛/g, ";");
  return text;
}

export function translateText(value: string, language: Language): string {
  if (language === "ar" || !value) return value;
  const match = value.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return value;
  const [, leading, core, trailing] = match;
  if (!core.trim()) return value;
  const mapped = english[core] ?? english[core.trim()];
  const translated = mapped ?? dynamicEnglish(core);
  return leading + translated + trailing;
}
