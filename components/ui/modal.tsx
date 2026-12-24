"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { useI18n } from "@/components/i18n/i18n-provider";

export function Modal({ open, onOpenChange, title, description, children, footer, wide = false }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  // Dialogs follow the active UI language: RTL in Arabic, LTR in English.
  const { language } = useI18n();
  const dir = language === "ar" ? "rtl" : "ltr";
  return <LocalizedTree><Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className={cn("dialog-content", wide && "dialog-wide")} dir={dir}>
        <div className="dialog-header"><div><Dialog.Title className="dialog-title">{title}</Dialog.Title>{description && <Dialog.Description className="dialog-description">{description}</Dialog.Description>}</div><Dialog.Close className="icon-btn" aria-label="إغلاق"><X size={19} /></Dialog.Close></div>
        <div className="dialog-body">{children}</div>{footer && <div className="dialog-footer">{footer}</div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root></LocalizedTree>;
}

export function Drawer({ open, onOpenChange, title, description, children, footer, className }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  const { language } = useI18n();
  const dir = language === "ar" ? "rtl" : "ltr";
  return <LocalizedTree><Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className={cn("drawer-content", className)} dir={dir}>
      <div className="dialog-header"><div><Dialog.Title className="dialog-title">{title}</Dialog.Title>{description && <Dialog.Description className="dialog-description">{description}</Dialog.Description>}</div><Dialog.Close className="icon-btn" aria-label="إغلاق"><X size={19} /></Dialog.Close></div>
      <div className="dialog-body">{children}</div>{footer && <div className="dialog-footer">{footer}</div>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root></LocalizedTree>;
}
