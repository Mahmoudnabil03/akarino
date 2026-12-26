"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Bell, BrainCircuit, Building2, CalendarDays, ChartNoAxesCombined, ChevronDown, CircleAlert,
  ClipboardCheck, Inbox, LayoutDashboard, LogOut, Menu, Newspaper, PanelLeftClose, PanelLeftOpen, Play, PlugZap, Search, Settings, ShieldCheck, UsersRound, Wrench,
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
import { BrandLogo } from "@/components/brand/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const mainNav = [
  { href: "/today", label: "اليوم", icon: LayoutDashboard },
  { href: "/inbox", label: "الرسائل", icon: Inbox, count: "unread" },
  { href: "/review", label: "مراجعة الردود", icon: ClipboardCheck, count: "review" },
  { href: "/inventory", label: "الوحدات", icon: Building2 },
  { href: "/calendar", label: "المعاينات", icon: CalendarDays },
  { href: "/leads", label: "العملاء المحتملون", icon: UsersRound },
];
const intelligenceNav = [{ href: "/news", label: "الأخبار", icon: Newspaper }, { href: "/ai-studio", label: "تدريب الوكيل", icon: BrainCircuit }, { href: "/analytics", label: "التقارير", icon: ChartNoAxesCombined }];

export function AppShell({ children, state, user, isDemo = false }: { children: React.ReactNode; state: AppState; user: User; isDemo?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigation = useRef<HTMLDivElement>(null);
  // Desktop navigation rail can be minimized to icons only; the choice persists per browser.
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("akarino-sidebar-collapsed") === "1"; } catch { return false; }
  });
  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try { localStorage.setItem("akarino-sidebar-collapsed", next ? "1" : "0"); } catch { /* private mode */ }
      return next;
    });
  }
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const pending = state.drafts.filter((draft) => draft.status === "pending").length;
  const unread = state.conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
  const unreadNotifications = state.notifications.filter((item) => !item.read).length;
  const integrationWarnings = state.channels.filter((item) => item.status === "attention").length + state.appointments.filter((item) => item.syncStatus === "failed" || item.syncStatus === "conflict").length;
  const todayAppointments = state.appointments.filter((item) => new Date(item.start).toDateString() === new Date().toDateString() && !["cancelled", "completed"].includes(item.status)).length;

  useEffect(() => {
    const container = navigation.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (container && active) {
      const outer = container.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.top < outer.top) container.scrollTop -= outer.top - item.top;
      else if (item.bottom > outer.bottom) container.scrollTop += item.bottom - outer.bottom;
    }
  }, [pathname, collapsed, mobileOpen]);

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
    return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={cn("nav-link", active && "active")} aria-label={item.label} aria-current={active ? "page" : undefined} title={item.label}>
      <Icon size={18} strokeWidth={1.8} /><span className="nav-label">{item.label}</span>{count > 0 && <span className="nav-count">{formatNumber(count)}</span>}
    </Link>;
  }

  return <LocalizedTree><div className={cn("app-shell", collapsed && "sidebar-collapsed")}>
    {mobileOpen && <button className="fixed inset-0 z-30 bg-black/30 mobile-only" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة" />}
    <aside className={cn("sidebar", mobileOpen && "mobile-open")} aria-label="التنقل الرئيسي">
      <div className="brand">
        <Link href="/today" className="brand-link" title="عقارينو"><BrandLogo /><span className="brand-sub">مكتب المبيعات العقارية</span></Link>
        <button type="button" onClick={toggleCollapsed} className="icon-btn brand-toggle desktop-only" aria-label={collapsed ? "توسيع القائمة الجانبية" : "تصغير القائمة الجانبية"} title={collapsed ? "توسيع القائمة الجانبية" : "تصغير القائمة الجانبية"}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
      </div>
      <div className="nav-scroll" ref={navigation}>
        {/* Workspace and quality groups; Settings is pinned to the bottom of the rail so the
            whole navigation fits a 1366x650 screen without scrolling. */}
        <nav aria-label="مساحة العمل"><div className="nav-section"><div className="nav-section-label">مساحة العمل</div>{mainNav.map(navItem)}</div>
        <div className="nav-section"><div className="nav-section-label">الجودة والتحكم</div>{intelligenceNav.map(navItem)}</div>
        <div className="nav-pinned">{navItem({ href: "/settings", label: "الإعدادات", icon: Settings })}</div></nav>
      </div>
      <div className="sidebar-footer">
        <div className="supervised-card" title="كل رد ذكي يحتاج اعتمادًا بشريًا. الإرسال التلقائي متوقف.">
          <div className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={16} className="text-gold" />الوضع تحت الإشراف</div>
          <p>كل رد يحتاج اعتمادًا بشريًا.</p>
        </div>
        <div className="sidebar-demo"><span>بيئة تجريبية آمنة</span><span>{formatNumber(todayAppointments)} معاينات اليوم</span></div>
      </div>
    </aside>
    <div className="app-frame">
      <header className="topbar">
        <button className="icon-btn mobile-only" onClick={() => setMobileOpen(true)} aria-label="فتح القائمة"><Menu size={21} /></button>
        <button className="global-search" onClick={() => setSearchOpen(true)}><Search size={17} /><span>ابحث عن عميل أو وحدة…</span><kbd>Ctrl K</kbd></button>
        <div className="topbar-spacer" />
        <LanguageSwitch />
        <ThemeToggle />
        {/* Admin tools: low-prominence home for the demo simulator (development mode only;
            hidden in production where DEMO_MODE=false). */}
        {user.role === "admin" && isDemo && <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><button className="icon-btn" aria-label="أدوات المدير" title="أدوات المدير"><Wrench size={18} /></button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown-content" align="end" sideOffset={8}>
            <div className="dropdown-label">أدوات المدير</div>
            <DropdownMenu.Item asChild><Link href="/inbox?simulator=true" className="dropdown-item"><Play size={16} />محادثة تجريبية</Link></DropdownMenu.Item>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>}
        <Link href="/settings?tab=automation" className="top-supervised"><ShieldCheck size={16} />الإرسال التلقائي متوقف</Link>
        {integrationWarnings > 0 && <Link href="/settings?tab=integrations" className="icon-btn text-amber" aria-label="تحذيرات التكامل" title={`${integrationWarnings} تحذيرات تكامل`}><PlugZap size={19} /><span className="notification-dot" /></Link>}
        <DropdownMenu.Root open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <DropdownMenu.Trigger asChild><button className="icon-btn" aria-label="التنبيهات"><Bell size={19} />{unreadNotifications > 0 && <span className="notification-dot" />}</button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown-content w-[360px] max-w-[calc(100vw-24px)] p-0" align="end" sideOffset={8}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3"><h3>التنبيهات</h3><Badge tone={unreadNotifications ? "amber" : "neutral"}>{formatNumber(unreadNotifications)} غير مقروءة</Badge></div>
            <div className="max-h-[390px] overflow-y-auto">{state.notifications.slice(0, 8).map((notification) => <DropdownMenu.Item key={notification.id} className="dropdown-item items-start rounded-none border-b border-line px-4 py-3" onSelect={() => { setNotificationsOpen(false); router.push(notification.href); }}>
              <span className={cn("mt-1", notification.kind === "warning" ? "text-danger" : notification.kind === "review" ? "text-amber" : "text-accent")}>{notification.kind === "warning" ? <CircleAlert size={17} /> : notification.kind === "review" ? <ClipboardCheck size={17} /> : <CalendarDays size={17} />}</span>
              <span className="min-w-0 flex-1"><span className={cn("block text-sm", !notification.read && "font-semibold")}>{notification.title}</span><span className="mt-0.5 block text-xs text-muted">{notification.detail}</span><span className="mt-1 block text-xs text-faint">{relativeTime(notification.createdAt)}</span></span>{!notification.read && <span className="mt-2 h-1.5 w-1.5 rounded-full bg-amber" />}
            </DropdownMenu.Item>)}{!state.notifications.length && <p className="p-6 text-center text-sm text-muted">لا توجد تنبيهات.</p>}</div>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
        <DropdownMenu.Root><DropdownMenu.Trigger asChild><button className="user-trigger"><span className="avatar">{user.initials}</span><span className="user-meta"><span className="block truncate text-sm font-semibold leading-tight">{user.name}</span><span className="block truncate text-xs leading-tight text-muted">{user.title}</span></span><ChevronDown size={14} className="shrink-0 text-muted" /></button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="dropdown-content" align="end" sideOffset={8}>
            <div className="px-3 py-2"><p className="text-sm font-semibold">{user.name}</p><p className="text-xs text-muted" dir="ltr">{user.email}</p></div><DropdownMenu.Separator className="dropdown-separator" />
            <DropdownMenu.Item asChild><Link href="/settings?tab=organization" className="dropdown-item"><Settings size={16} />إعدادات المنظمة</Link></DropdownMenu.Item>
            <DropdownMenu.Item asChild><Link href="/settings?tab=privacy" className="dropdown-item"><ShieldCheck size={16} />البيانات والخصوصية</Link></DropdownMenu.Item>
            <DropdownMenu.Separator className="dropdown-separator" /><DropdownMenu.Item className="dropdown-item text-danger" onSelect={() => void handleLogout()}><LogOut size={16} />تسجيل الخروج</DropdownMenu.Item>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
      </header>
      <main className="app-main">{children}</main>
    </div>
    <Modal open={searchOpen} onOpenChange={setSearchOpen} title="بحث في مساحة العمل" description="ابحث باسم العميل أو اسم المستخدم أو كود الوحدة أو المنطقة.">
      <div className="relative"><Search size={18} className="absolute top-3 start-3 text-muted" /><input autoFocus className="field ps-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="مثال: مي خالد أو NC-104" /></div>
      {!query && <div className="py-8 text-center text-sm text-muted">اكتب كلمة للبحث في المحادثات والوحدات.</div>}
      {query && <div className="mt-4">
        <p className="mb-2 text-xs font-semibold text-muted">المحادثات</p>{results.conversations.map((conversation) => { const contact = state.contacts.find((item) => item.id === conversation.contactId); return <Link key={conversation.id} href={`/inbox?conversation=${conversation.id}`} onClick={() => setSearchOpen(false)} className="flex items-center gap-3 border-b border-line py-3 hover:bg-surface-2"><ChannelIcon provider={conversation.provider} /><span className="flex-1"><span className="block text-sm font-semibold">{contact?.name}</span><span className="block text-xs text-muted" dir="ltr">@{contact?.username}</span></span><Badge>{conversation.type === "comment" ? "تعليق" : "خاص"}</Badge></Link>; })}{!results.conversations.length && <p className="py-2 text-xs text-faint">لا توجد محادثات مطابقة.</p>}
        <p className="mb-2 mt-5 text-xs font-semibold text-muted">الوحدات</p>{results.listings.map((listing) => <Link key={listing.id} href={`/inventory?listing=${listing.id}`} onClick={() => setSearchOpen(false)} className="flex items-center gap-3 border-b border-line py-3 hover:bg-surface-2"><Building2 size={17} /><span className="flex-1"><span className="block text-sm font-semibold">{listing.title}</span><span className="block text-xs text-muted">{listing.externalId} — {listing.neighborhood}</span></span></Link>)}{!results.listings.length && <p className="py-2 text-xs text-faint">لا توجد وحدات مطابقة.</p>}
      </div>}
    </Modal>
  </div></LocalizedTree>;
}
