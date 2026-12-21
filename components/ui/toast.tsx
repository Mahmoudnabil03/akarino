"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { LocalizedTree } from "@/components/i18n/localized-tree";

type Toast = { id: number; message: string; error?: boolean };
const ToastContext = createContext<{ toast: (message: string, error?: boolean) => void }>({ toast: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);
  const toast = useCallback((message: string, error = false) => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current.slice(-2), { id, message, error }]);
    setTimeout(() => dismiss(id), 5000);
  }, [dismiss]);
  const value = useMemo(() => ({ toast }), [toast]);
  return <LocalizedTree><ToastContext.Provider value={value}>{children}<div className="toast-viewport" aria-live="polite">{items.map((item) => <div className={`toast${item.error ? " error" : ""}`} key={item.id} role={item.error ? "alert" : "status"}>
    {item.error ? <CircleAlert size={19} /> : <CheckCircle2 size={19} />}<p>{item.message}</p><button onClick={() => dismiss(item.id)} aria-label="إغلاق التنبيه" className="text-on-brand/70 hover:text-on-brand"><X size={16} /></button>
  </div>)}</div></ToastContext.Provider></LocalizedTree>;
}

export function useToast() { return useContext(ToastContext); }
