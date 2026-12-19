import fs from "node:fs";
import path from "node:path";

const roots = ["app", "components", "lib", "server"];
const skipDirs = new Set(["node_modules", ".next", ".open-next", "i18n"]);
const exts = new Set([".ts", ".tsx"]);
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!skipDirs.has(entry.name)) walk(full); }
    else if (exts.has(path.extname(entry.name))) files.push(full);
  }
}
roots.filter((r) => fs.existsSync(r)).forEach(walk);

const arabicRe = /[\u0600-\u06FF]/;
const candidates = new Map(); // string -> Set(files)

function addCandidate(text, file) {
  const t = text.trim();
  if (t.length < 2 || !arabicRe.test(t)) return;
  // Skip obvious code/noise tokens
  if (/^[{}[\]();,.<>=]+$/.test(t)) return;
  if (!candidates.has(t)) candidates.set(t, new Set());
  candidates.get(t).add(file);
}

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  // Double-quoted and single-quoted literals containing Arabic
  for (const m of src.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
    const raw = m[1];
    if (arabicRe.test(raw)) addCandidate(raw.replace(/\\"/g, '"').replace(/\\n/g, " ").replace(/\\t/g, " "), file);
  }
  for (const m of src.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
    const raw = m[1];
    if (arabicRe.test(raw)) addCandidate(raw.replace(/\\'/g, "'").replace(/\\n/g, " "), file);
  }
  // Template literals: capture static segments between ${}
  for (const m of src.matchAll(/`([^`]*)`/gs)) {
    const segments = m[1].split(/\$\{[^}]*\}/g);
    for (const seg of segments) if (arabicRe.test(seg)) addCandidate(seg, file);
  }
  // JSX text nodes: >text< containing Arabic
  for (const m of src.matchAll(/>([^<>{}]+)</g)) {
    const seg = m[1];
    if (arabicRe.test(seg) && seg.trim().length >= 2) addCandidate(seg, file);
  }
}

// Load english map keys
const englishSrc = fs.readFileSync("lib/i18n/english.ts", "utf8");
const mapKeys = new Set();
for (const m of englishSrc.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*:/gm)) {
  mapKeys.add(m[1].replace(/\\"/g, '"').replace(/\\n/g, " "));
}

// dynamicEnglish-aware fragments/patterns that legitimately translate without a map entry
const dynamicHandled = [
  /^منذ\s/, /^ثقة\s/, /^\d+\s*(محادثات?|محادثة|مسودات?|مسودة|نتائج?|نتيجة|عملاء?|وحدات?|وحدة|مواعيد?|موعد|رسائل?|رسالة|تعليقات?|تعليق|غرف?|غرفة|حمام)/,
  /(يناير|فبراير|مارس|أبريل|إبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)/,
  /(الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|السبت)/,
];
function isDynamicHandled(s) {
  const core = s.trim();
  return dynamicHandled.some((re) => re.test(core));
}

const missing = [];
for (const [text, where] of candidates) {
  if (mapKeys.has(text)) continue;
  if (mapKeys.has(text.trim())) continue;
  if (isDynamicHandled(text)) continue;
  missing.push({ text, files: [...where] });
}
missing.sort((a, b) => b.files.length - a.files.length || a.text.localeCompare(b.text));

fs.mkdirSync("artifacts", { recursive: true });
fs.writeFileSync("artifacts/i18n-missing.json", JSON.stringify({ total: candidates.size, mapped: mapKeys.size, missing: missing.length, items: missing }, null, 2));
console.log(JSON.stringify({ totalArabicCandidates: candidates.size, englishMapKeys: mapKeys.size, missing: missing.length }));
console.log("Top missing by file spread:");
for (const item of missing.slice(0, 40)) console.log(`- [${item.files.length}] ${item.text.slice(0, 80)}`);
