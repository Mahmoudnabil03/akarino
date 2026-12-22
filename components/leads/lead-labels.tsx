"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lead, Message } from "@/server/db/types";
import { leadLabelNames, leadSuggestions, visibleLeadLabels, type LabelDecision, type LeadLabel } from "@/lib/lead-labels";
import { decideLeadLabelAction, refreshLeadLabelsAction } from "@/server/actions/lead-labels";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { useI18n } from "@/components/i18n/i18n-provider";

export function LeadLabels({ lead, messages, version, compact = false }: { lead: Lead; messages: Message[]; version?: number; compact?: boolean }) {
  const currentAnalysis = lead.labelAnalysis?.version === version && lead.labelAnalysis?.intent === lead.intent ? lead.labelAnalysis : undefined;
  const suggestions = currentAnalysis ? currentAnalysis.suggestions : leadSuggestions(lead, messages);
  const decisions = lead.labelDecisions || {};
  const router = useRouter();
  const { language } = useI18n();
  const requested = useRef("");
  useEffect(() => {
    const key = `${lead.id}:${version}:${lead.intent}`;
    if (compact || version === undefined || currentAnalysis || requested.current === key) return;
    requested.current = key;
    void refreshLeadLabelsAction(lead.id).then(result => { if (result.ok) router.refresh(); }).catch(() => undefined);
  }, [compact, lead.id, lead.intent, currentAnalysis, version, router]);
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const labels = visibleLeadLabels(suggestions, decisions);
  async function decide(label: LeadLabel, decision: LabelDecision | null) {
    setBusy(true);
    try {
      const result = await decideLeadLabelAction(lead.id, label, decision);
      toast(result.message, !result.ok);
      if (result.ok) router.refresh();
    } catch { toast("تعذر حفظ التسمية.", true); }
    finally { setBusy(false); }
  }
  return <LocalizedTree><div>
    {compact ? <div className="flex flex-wrap gap-1">{labels.length ? labels.map(label => <Badge key={label} tone={decisions[label] === "confirmed" ? "green" : "neutral"}>{leadLabelNames[label]} · {decisions[label] === "confirmed" ? "مؤكدة" : "مقترحة"}</Badge>) : <span className="text-xs text-muted">لا توجد تسميات</span>}</div> : <>
      {!labels.length && <p className="text-xs text-muted">لا توجد تسميات للمراجعة.</p>}
      <div className="space-y-3">{labels.map(label => {
        const suggestion = suggestions.find(item => item.label === label);
        return <div key={label} className="rounded border border-line p-3">
          <div className="flex flex-wrap items-center gap-2"><Badge tone={decisions[label] === "confirmed" ? "green" : "neutral"}>{leadLabelNames[label]}</Badge><span className="text-xs text-muted">{decisions[label] === "confirmed" ? "مؤكدة" : "مقترحة"}</span></div>
          {suggestion && <p className="mt-2 text-xs text-muted">{suggestion.reasonEn ? <span data-no-translate>{language === "en" ? suggestion.reasonEn : suggestion.reason}</span> : suggestion.reason}{` · ثقة ${Math.round(suggestion.confidence * 100)}٪`}</p>}
          <div className="mt-2 flex flex-wrap gap-3 text-xs">{decisions[label] === "confirmed" ? <button disabled={busy} className="link" onClick={() => void decide(label, null)}>إلغاء التأكيد</button> : <><button disabled={busy} className="link" onClick={() => void decide(label, "confirmed")}>تأكيد</button><button disabled={busy} className="link" onClick={() => void decide(label, "dismissed")}>استبعاد</button></>}</div>
        </div>;
      })}</div>
      <label className="mt-3 block text-xs text-muted">إضافة تسمية يدويًا
        <select className="field mt-1" value="" disabled={busy} onChange={event => { if (event.target.value) void decide(event.target.value as LeadLabel, "confirmed"); }}>
          <option value="">اختر تسمية</option>
          {(Object.keys(leadLabelNames) as LeadLabel[]).filter(label => decisions[label] !== "confirmed").map(label => <option key={label} value={label}>{leadLabelNames[label]}</option>)}
        </select>
      </label>
    </>}
  </div></LocalizedTree>;
}
