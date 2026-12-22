"use client";

import { useMemo, useState } from "react";
import type { KnowledgeEntry } from "@/server/db/types";
import { searchKnowledge } from "@/lib/knowledge-search";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { formatDate } from "@/lib/utils";

export function LaunchFields({ entry }: { entry?: KnowledgeEntry }) {
  const launch = entry?.launch;
  const fields = [
    ["developer", "المطور", launch?.developer], ["compound", "المشروع", launch?.compound], ["name", "اسم الإطلاق", launch?.name],
    ["location", "الموقع", launch?.location], ["unitType", "نوع الوحدة", launch?.unitType],
    ["price", "السعر الابتدائي بالجنيه", launch?.startingPrice], ["year", "سنة التسليم", launch?.deliveryYear],
    ["source", "اسم ملف المصدر", launch?.sourceName], ["snippet", "اقتباس المصدر", launch?.sourceSnippet],
  ] as const;
  return <LocalizedTree><details className="mt-4 rounded border border-line p-3"><summary className="cursor-pointer text-sm font-semibold">بيانات إطلاق المشروع</summary>
    <p className="my-2 text-xs text-muted">أكمل المطور والمشروع واسم الإطلاق لإظهار العنصر في المكتبة.</p>
    <div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, label, value]) => <label key={key} className="block"><span className="field-label">{label}</span>
      <input className="field" name={`launch-${key}`} defaultValue={value ?? ""} type={key === "price" || key === "year" ? "number" : "text"}
        min={key === "year" ? 2000 : key === "price" ? 0 : undefined} max={key === "year" ? 2100 : undefined} step={key === "year" ? 1 : key === "price" ? "any" : undefined} />
    </label>)}</div></details></LocalizedTree>;
}

export function KnowledgeLibrary({ entries }: { entries: KnowledgeEntry[] }) {
  const [query, setQuery] = useState(""); const [location, setLocation] = useState(""); const [developer, setDeveloper] = useState("");
  const [unit, setUnit] = useState(""); const [price, setPrice] = useState(""); const [year, setYear] = useState("");
  const [showExpired, setShowExpired] = useState(false);
  const published = useMemo(() => entries.filter(entry => entry.status === "approved" && entry.launch && (showExpired || !entry.expiresAt || Date.parse(entry.expiresAt) > Date.now())), [entries, showExpired]);
  const options = (key: "location" | "developer" | "unitType" | "deliveryYear") => [...new Set(published.map(entry => String(entry.launch?.[key] || "")).filter(Boolean))].sort();
  const matches = searchKnowledge(published, query).filter(entry => {
    const item = entry.launch!;
    return (!location || item.location === location) && (!developer || item.developer === developer) && (!unit || item.unitType === unit)
      && (!year || String(item.deliveryYear) === year) && (!price || (item.startingPrice !== undefined && item.startingPrice <= Number(price)));
  });
  const groups = new Map<string, Map<string, KnowledgeEntry[]>>();
  for (const entry of matches) {
    const item = entry.launch!; if (!groups.has(item.developer)) groups.set(item.developer, new Map());
    const compounds = groups.get(item.developer)!; compounds.set(item.compound, [...(compounds.get(item.compound) || []), entry]);
  }
  const select = (label: string, value: string, change: (value: string) => void, values: string[]) => <label><span className="field-label">{label}</span>
    <select className="field" value={value} onChange={event => change(event.target.value)}><option value="">الكل</option>{values.map(option => <option key={option}>{option}</option>)}</select></label>;
  return <LocalizedTree><div className="space-y-4 p-5"><div><h2>مكتبة المشروعات</h2><p className="mt-1 text-sm text-muted">الإطلاقات المعتمدة غير المنتهية.</p></div>
    <input className="field" placeholder="بحث بالعربي أو الإنجليزي" value={query} onChange={event => setQuery(event.target.value)} />
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showExpired} onChange={event => setShowExpired(event.target.checked)} />عرض العروض المنتهية</label>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{select("الموقع", location, setLocation, options("location"))}{select("المطور", developer, setDeveloper, options("developer"))}
      {select("نوع الوحدة", unit, setUnit, options("unitType"))}{select("سنة التسليم", year, setYear, options("deliveryYear"))}
      <label><span className="field-label">أقصى سعر ابتدائي</span><input className="field" type="number" min="0" value={price} onChange={event => setPrice(event.target.value)} /></label></div>
    {[...groups].map(([dev, compounds]) => <section key={dev} className="rounded border border-line p-4"><h3>{dev}</h3>
      {[...compounds].map(([compound, items]) => <div key={compound} className="mt-3 border-s-2 border-line ps-3"><h4 className="font-semibold">{compound}</h4>
        {items.map(entry => <details key={entry.id} className="mt-2 rounded bg-surface-2 p-3"><summary className="cursor-pointer font-semibold">{entry.launch?.name} · {entry.launch?.unitType || entry.title}{entry.expiresAt && Date.parse(entry.expiresAt) <= Date.now() ? " · منتهي" : ""}</summary>
          <p className="mt-2 whitespace-pre-wrap text-sm" dir="auto">{entry.content}</p><p className="mt-2 text-xs text-muted">{[entry.launch?.location, entry.launch?.startingPrice, entry.launch?.deliveryYear].filter(value => value !== undefined).join(" · ")}</p>
          <p className="mt-1 text-xs text-muted">{`المصدر ${entry.launch?.sourceName || "غير محدد"} · الاعتماد ${entry.approvedAt ? formatDate(entry.approvedAt) : "غير مسجل"} · الانتهاء ${entry.expiresAt ? formatDate(new Date(Date.parse(entry.expiresAt) - 1).toISOString()) : "غير محدد"}`}</p>
          {entry.launch?.sourceSnippet && <p className="mt-1 text-xs" dir="auto">{entry.launch.sourceSnippet}</p>}</details>)}
      </div>)}</section>)}
    {!matches.length && <p className="text-sm text-muted">لا توجد إطلاقات مطابقة.</p>}
  </div></LocalizedTree>;
}
