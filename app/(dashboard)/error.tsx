"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LocalizedTree><div className="page"><div className="empty-state surface"><CircleAlert size={36} className="text-[#a13e3e]" /><h1 className="text-xl">تعذر تحميل هذه الصفحة</h1><p>لم تُنفّذ أي تغييرات. أعد المحاولة، وإن استمرت المشكلة راجع سجل التدقيق وصحة الاتصالات.</p><Button onClick={reset}>إعادة المحاولة</Button></div></div></LocalizedTree>;
}
