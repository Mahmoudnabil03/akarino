"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export function RealtimeRefresh({ initialRevision }: { initialRevision: number }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRevision = initialRevision;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 350); };
    const poll = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/revision", { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json() as { revision: number };
        if (payload.revision !== lastRevision) {
          lastRevision = payload.revision;
          refresh();
        }
      } catch {
        // A transient polling failure should not refresh or discard the current page.
      }
    }, 15_000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    const channel = supabase?.channel("akarino-workspace")
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "reply_drafts" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "listings" }, refresh)
        .subscribe();
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [router, initialRevision]);
  return null;
}
