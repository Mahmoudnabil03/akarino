"use client";

import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { CAPI_STAGE_NAMES } from "@/lib/meta-crm-events";

export function MetaCapiOverview({ configured, datasetId, testMode }: { configured: boolean; datasetId: string; testMode: boolean }) {
  const { language } = useI18n();
  const ar = language === "ar";
  const rows = [
    [CAPI_STAGE_NAMES.new, ar ? "عميل جديد" : "New lead"],
    [CAPI_STAGE_NAMES.qualifying, ar ? "قيد التأهيل" : "Qualifying"],
    [CAPI_STAGE_NAMES.qualified, ar ? "عميل مؤهل" : "Qualified"],
    [CAPI_STAGE_NAMES.viewing, ar ? "مرحلة المعاينة" : "Viewing stage"],
    [CAPI_STAGE_NAMES.won, ar ? "تم التحويل" : "Converted"],
    [CAPI_STAGE_NAMES.lost, ar ? "غير مهتم" : "Disqualified"],
    ["Contact", ar ? "رسالة واردة فعلية" : "Incoming customer message"],
    ["Schedule", ar ? "موعد مؤكد" : "Confirmed appointment"],
    ["PropertyViewingCompleted", ar ? "اكتمال معاينة عقار" : "Property viewing completed"],
    ["OfficeVisitCompleted", ar ? "اكتمال زيارة المكتب" : "Office visit completed"],
  ];
  return <section className="surface"><div className="panel-header"><div><h2>Meta Conversions API</h2><p className="mt-1 text-xs text-muted">{ar ? "أحداث نتائج العملاء من نظام CRM" : "CRM customer outcome events"}</p></div>
    <Badge tone={configured ? "green" : "amber"}>{configured ? (ar ? "الإعدادات موجودة" : "Configured") : (ar ? "الإعدادات ناقصة" : "Not configured")}</Badge></div>
    <div className="space-y-3 p-5"><p className="text-sm text-muted">{ar ? "وجود الإعدادات لا يؤكد الاستلام من Meta. راجع مدير الأحداث للتحقق." : "Configuration does not confirm receipt by Meta. Verify in Events Manager."}</p>
      {datasetId && <p className="text-xs" dir="ltr">Dataset ID · {datasetId}</p>}
      {testMode && <p className="text-sm text-amber">{ar ? "وضع أحداث الاختبار مفعّل." : "Test event mode is enabled."}</p>}
      <div className="grid gap-2 sm:grid-cols-2">{rows.map(([name, label]) => <div key={name} className="rounded border border-line p-2 text-xs"><span className="font-semibold" dir="ltr">{name}</span><span className="ms-2 text-muted">{label}</span></div>)}</div>
      <a className="link text-sm" href="https://business.facebook.com/events_manager2/" target="_blank" rel="noreferrer">{ar ? "فتح مدير أحداث Meta" : "Open Meta Events Manager"}</a>
    </div></section>;
}
