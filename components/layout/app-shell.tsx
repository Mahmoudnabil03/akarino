"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Bell, BrainCircuit, Building2, CalendarDays, ChartNoAxesCombined, ChevronDown, CircleAlert,
  ClipboardCheck, Inbox, LayoutDashboard, LogOut, Menu, PlugZap, Search, Settings, ShieldCheck, UsersRound,
} from "lucide-react";
import type { AppState, User } from "@/server/db/types";
import { cn, formatNumber, relativeTime } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Badge } from "@/components/ui/badge";
import { signOut } from "firebase/auth";
import { logoutAction } from "@/server/actions/auth";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase";
import { LanguageSwitch } from "@/components/i18n/language-switch";
import { LocalizedTree } from "@/components/i18n/localized-tree";

const mainNav = [
  { href: "/today", label: "اليوم", icon: LayoutDashboard },
  { href: "/inbox", label: "الرسائل", icon: Inbox, count: "unread" },
  { href: "/review", label: "مراجعة الردود", icon: ClipboardCheck, count: "review" },
  { href: "/inventory", label: "الوحدات", icon: Building2 },
  { href: "/calendar", label: "المعاينات", icon: CalendarDays },
  { href: "/leads", label: "العملاء المحتملون", icon: UsersRound },
];
const intelligenceNav = [{ href: "/ai-studio", label: "تدريب الوكيل", icon: BrainCircuit }, { href: "/analytics", label: "التقارير", icon: ChartNoAxesCombined }];

export function AppShell({ children, state, user }: { children: React.ReactNode; state: AppState; user: User }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const pending = state.drafts.filter((draft) => draft.status === "pending").length;
  const unread = state.conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
  const unreadNotifications = state.notifications.filter((item) => !item.read).length;
  const integrationWarnings = state.channels.filter((item) => item.status === "attention").length + state.appointments.filter((item) => item.syncStatus === "failed" || item.syncStatus === "conflict").length;
  const todayAppointments = state.appointments.filter((item) => new Date(item.start).toDateString() === new Date().toDateString() && !["cancelled", "completed"].includes(item.status)).length;

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return { conversations: [], listings: [] };
    const conversations = state.conversations.filter((conversation) => {
      const contact = state.contacts.find((item) => item.id === conversation.contactId);
      return `${contact?.name} ${contact?.username} ${conversation.externalThreadId}`.toLowerCase().includes(normalized);
    }).slice(0, 5);
    const listings = state.listings.filter((listing) => `${listing.title} ${listing.externalId} ${listing.neighborhood}`.toLowerCase().includes(normalized)).slice(0, 5);
    return { conversations, listings };
  }, [query, state.conversations, state.contacts, state.listings]);

  async function handleLogout() {
    try {
      if (firebaseConfigured) {
        const auth = getFirebaseAuth();
        if (auth?.currentUser) await signOut(auth);
      }
    } catch {
      // Continue with the server-side logout even if the Firebase sign-out fails.
    }
    await logoutAction();
  }

  function navItem(item: typeof mainNav[number]) {
    const Icon = item.icon;
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const count = item.count === "review" ? pending : item.count === "unread" ? unread : 0;
    return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={cn("nav-link", active && "active")} aria-current={active ? "page" : undefined}>
      <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{count > 0 && <span className="nav-count">{formatNumber(count)}</span>}
    </Link>;
  }

  return <LocalizedTree><div className="app-shell">
    {mobileOpen && <button className="fixed inset-0 z-30 bg-black/30 mobile-only" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة" />}
    <aside className={cn("sidebar", mobileOpen && "mobile-open")} aria-label="التنقل الرئيسي">
      <Link href="/today" className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span><span className="brand-name">عقارينو</span><span className="brand-sub">مكتب المبيعات العقارية</span></span></Link>
      <div className="nav-scroll">
        <nav className="nav-section">{mainNav.map(navItem)}</nav>
        <div className="nav-section"><div className="nav-section-label">الجودة والتحكم</div>{intelligenceNav.map(navItem)}</div>
        <div className="nav-section"><div className="nav-section-label">المنظمة</div>{navItem({ href: "/settings", label: "الإعدادات", icon: Settings })}</div>
      </div>
      <div className="sidebar-footer"><div className="supervised-card"><div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} className="text-[#f1d49e]" />الوضع تحت الإشراف</div><p>كل رد ذكي يحتاج اعتمادًا بشريًا. الإرسال التلقائي متوقف.</p></div><div className="mt-3 flex items-center justify-between text-[11px] text-[#88aaa1]"><span>بيئة تجريبية آمنة</span><span>{formatNumber(todayAppointments)} معاينات اليوم</span></div></div>
    </aside>
    <div className="app-frame">
      <header className="topbar">
        <button className="icon-btn mobile-only" onClick={() => setMobileOpen(true)} aria-label="فتح القائمة"><Menu size={21} /></button>
        <button className="global-search" onClick={() => setSearchOpen(true)}><Search size={17} /><span>ابحث عن عميل أو وحدة…</span><kbd>Ctrl K</kbd></button>
        <div className="topbar-spacer" />
        <LanguageSwitch />
        <Link href="/settings?tab=automation" className="top-supervised"><ShieldCheck size={16} />الإرسال التلقائي متوقف</Link>
        {integrationWarnings > 0 && <Link href="/settings?tab=integrations" className="icon-btn text-[#9a681f]" aria-label="تحذيرات التكامل" title={`${integrationWarnings} تحذيرات تكامل`}><PlugZap size={19} /><span className="notification-dot" /></Link>}
        <DropdownMenu.Root open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <DropdownMenu.Trigger asChild><button className="icon-btn" aria-label="التنبيهات"><Bell size={19} />{unreadNotifications > 0 && <span className="notification-dot" />}</button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown-content w-[360px] max-w-[calc(100vw-24px)] p-0" align="end" sideOffset={8}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3"><h3>التنبيهات</h3><Badge tone={unreadNotifications ? "amber" : "neutral"}>{formatNumber(unreadNotifications)} غير مقروءة</Badge></div>
            <div className="max-h-[390px] overflow-y-auto">{state.notifications.slice(0, 8).map((notification) => <DropdownMenu.Item key={notification.id} className="dropdown-item items-start rounded-none border-b border-line px-4 py-3" onSelect={() => { setNotificationsOpen(false); router.push(notification.href); }}>
              <span className={cn("mt-1", notification.kind === "warning" ? "text-[#a13e3e]" : notification.kind === "review" ? "text-[#b77b27]" : "text-[#247568]")}>{notification.kind === "warning" ? <CircleAlert size={17} /> : notification.kind === "review" ? <ClipboardCheck size={17} /> : <CalendarDays size={17} />}</span>
              <span className="min-w-0 flex-1"><span className={cn("block text-[13px]", !notification.read && "font-semibold")}>{notification.title}</span><span className="mt-0.5 block text-xs text-[#63716d]">{notification.detail}</span><span className="mt-1 block text-[11px] text-[#89948f]">{relativeTime(notification.createdAt)}</span></span>{!notification.read && <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#b77b27]" />}
            </DropdownMenu.Item>)}{!state.notifications.length && <p className="p-6 text-center text-sm text-[#63716d]">لا توجد تنبيهات.</p>}</div>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
        <DropdownMenu.Root><DropdownMenu.Trigger asChild><button className="user-trigger"><span className="avatar">{user.initials}</span><span className="user-meta"><span className="block truncate text-[13px] font-semibold leading-tight">{user.name}</span><span className="block truncate text-[11px] leading-tight text-[#63716d]">{user.title}</span></span><ChevronDown size={14} className="shrink-0 text-[#63716d]" /></button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown-content" align="end" sideOffset={8}>
            <div className="px-3 py-2"><p className="text-sm font-semibold">{user.name}</p><p className="text-xs text-[#63716d]" dir="ltr">{user.email}</p></div><DropdownMenu.Separator className="dropdown-separator" />
            <DropdownMenu.Item asChild><Link href="/settings?tab=organization" className="dropdown-item"><Settings size={16} />إعدادات المنظمة</Link></DropdownMenu.Item>
            <DropdownMenu.Item asChild><Link href="/settings?tab=privacy" className="dropdown-item"><ShieldCheck size={16} />البيانات والخصوصية</Link></DropdownMenu.Item>
            <DropdownMenu.Separator className="dropdown-separator" /><DropdownMenu.Item className="dropdown-item text-[#a13e3e]" onSelect={() => void handleLogout()}><LogOut size={16} />تسجيل الخروج</DropdownMenu.Item>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
      </header>
      <main className="app-main">{children}</main>
    </div>
    <Modal open={searchOpen} onOpenChange={setSearchOpen} title="بحث في مساحة العمل" description="ابحث باسم العميل أو اسم المستخدم أو كود الوحدة أو المنطقة.">
      <div className="relative"><Search size={18} className="absolute top-3 right-3 text-[#63716d]" /><input autoFocus className="field pr-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="مثال: مي خالد أو NC-104" /></div>
      {!query && <div className="py-8 text-center text-sm text-[#63716d]">اكتب كلمة للبحث في المحادثات والوحدات.</div>}
      {query && <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-[#63716d]">المحادثات</p>{results.conversations.map((conversation) => { const contact = state.contacts.find((item) => item.id === conversation.contactId); return <Link key={conversation.id} href={`/inbox?conversation=${conversation.id}`} onClick={() => setSearchOpen(false)} className="flex items-center gap-3 border-b border-line py-3 hover:bg-[#f5f8f6]"><ChannelIcon provider={conversation.provider} /><span className="flex-1"><span className="block text-sm font-semibold">{contact?.name}</span><span className="block text-xs text-[#63716d]" dir="ltr">@{contact?.username}</span></span><Badge>{conversation.type === "comment" ? "تعليق" : "خاص"}</Badge></Link>; })}{!results.conversations.length && <p className="py-2 text-xs text-[#89948f]">لا توجد محادثات مطابقة.</p>}
        <p className="mb-2 mt-5 text-xs font-semibold text-[#63716d]">الوحدات</p>{results.listings.map((listing) => <Link key={listing.id} href={`/inventory?listing=${listing.id}`} onClick={() => setSearchOpen(false)} className="flex items-center gap-3 border-b border-line py-3 hover:bg-[#f5f8f6]"><Building2 size={17} /><span className="flex-1"><span className="block text-sm font-semibold">{listing.title}</span><span className="block text-xs text-[#63716d]">{listing.externalId} — {listing.neighborhood}</span></span></Link>)}{!results.listings.length && <p className="py-2 text-xs text-[#89948f]">لا توجد وحدات مطابقة.</p>}
      </div>}
    </Modal>
  </div></LocalizedTree>;
}
