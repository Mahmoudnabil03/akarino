"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LocalizedTree } from "@/components/i18n/localized-tree";

export function Modal({ open, onOpenChange, title, description, children, footer, wide = false }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return <LocalizedTree><Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className={cn("dialog-content", wide && "dialog-wide")} dir="rtl">
        <div className="dialog-header"><div><Dialog.Title className="dialog-title">{title}</Dialog.Title>{description && <Dialog.Description className="dialog-description">{description}</Dialog.Description>}</div><Dialog.Close className="icon-btn" aria-label="إغلاق"><X size={19} /></Dialog.Close></div>
        <div className="dialog-body">{children}</div>{footer && <div className="dialog-footer">{footer}</div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root></LocalizedTree>;
}

export function Drawer({ open, onOpenChange, title, description, children, footer, className }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return <LocalizedTree><Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className={cn("drawer-content", className)} dir="rtl">
      <div className="dialog-header"><div><Dialog.Title className="dialog-title">{title}</Dialog.Title>{description && <Dialog.Description className="dialog-description">{description}</Dialog.Description>}</div><Dialog.Close className="icon-btn" aria-label="إغلاق"><X size={19} /></Dialog.Close></div>
      <div className="dialog-body">{children}</div>{footer && <div className="dialog-footer">{footer}</div>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root></LocalizedTree>;
}
