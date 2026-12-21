"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Live updates: listens for the server's nudge on this page's coded channel
 * (src/lib/live.ts) and reloads the page's data through the usual server checks. Nothing in the
 * nudge is shown; what appears is only what the page would show on a refresh.
 *
 * - What someone is typing stays (only the page's data reloads), and the page doesn't jump.
 * - In a tab that isn't showing, it waits, and catches up when the tab is shown again.
 * - Screen readers hear "1 new message" politely, without interrupting. `times` are when the
 *   page's items from other people were sent: anything newer than the newest one before counts as
 *   new (a count would miss it once a long chat shows only its latest messages, code review).
 * - If the connection drops, nothing breaks: "Check for new messages" and refreshing still work.
 */
const MESSAGES: [string, string] = ["new message", "new messages"];

function newest(times: string[]): number {
  return times.reduce((most, t) => Math.max(most, Date.parse(t) || 0), 0);
}

export function LiveRefresh({ topic, times, noun = MESSAGES }: { topic: string; times: string[]; noun?: [string, string] }) {
  const router = useRouter();
  const [said, setSaid] = useState("");
  const seen = useRef(newest(times));
  const waiting = useRef(false);
  const key = times.join("|");

  // Others' new messages, said politely once the page has them
  useEffect(() => {
    const before = seen.current;
    const list = key ? key.split("|") : [];
    const more = list.filter((t) => (Date.parse(t) || 0) > before).length;
    seen.current = Math.max(before, newest(list));
    if (more > 0) setSaid(`${more} ${more === 1 ? noun[0] : noun[1]}`);
  }, [key, noun]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const reload = () => {
      if (document.hidden) {
        waiting.current = true;
        return;
      }
      // A few nudges close together reload once
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const shown = () => {
      if (!document.hidden && waiting.current) {
        waiting.current = false;
        router.refresh();
      }
    };

    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    try {
      supabase = createClient();
      channel = supabase
        .channel(topic)
        .on("broadcast", { event: "changed" }, reload)
        .subscribe((status) => {
          // A dropped connection: anything missed meanwhile is caught up once it's back (or when
          // the tab is shown again)
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") waiting.current = true;
          if (status === "SUBSCRIBED" && waiting.current && !document.hidden) {
            waiting.current = false;
            router.refresh();
          }
        });
    } catch {
      // No live updates on this page; it still works as before
    }
    document.addEventListener("visibilitychange", shown);
    return () => {
      document.removeEventListener("visibilitychange", shown);
      if (timer) clearTimeout(timer);
      if (supabase && channel) supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [topic, router]);

  return (
    <p aria-live="polite" className="sr-only">
      {said}
    </p>
  );
}
