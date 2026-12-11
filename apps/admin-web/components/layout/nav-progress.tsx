"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Phase = "idle" | "loading" | "done";

const starters = new Set<() => void>();

/** Call right before a `router.push` so the bar shows; link taps start it on their own. */
export function startNavigation() {
  for (const start of starters) start();
}

/**
 * Thin bar at the top of the screen while the next page loads, so a tap is never met with nothing
 * (a slow tablet can take a second or two). It fades in only after 400 ms, so a quick page change
 * never flashes it.
 */
export function NavProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}

function Bar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState<Phase>("idle");

  // Taps on links to another page of this app.
  useEffect(() => {
    const start = () => setPhase("loading");
    starters.add(start);
    // Capture phase: Next's Link cancels the browser's own navigation, and some links stop the event.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (
        !(a instanceof HTMLAnchorElement) ||
        (a.target && a.target !== "_self") ||
        a.hasAttribute("download")
      )
        return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start();
    };
    document.addEventListener("click", onClick, true);
    return () => {
      starters.delete(start);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  // The address changed: the new page is here.
  const url = `${pathname}?${search}`;
  const [shownUrl, setShownUrl] = useState(url);
  if (url !== shownUrl) {
    setShownUrl(url);
    if (phase === "loading") setPhase("done");
  }

  useEffect(() => {
    if (phase === "idle") return;
    // "done": let the bar fill and fade, then reset. "loading": never stick if a navigation is cancelled.
    const t = setTimeout(() => setPhase(phase === "done" ? "idle" : "done"), phase === "done" ? 300 : 10_000);
    return () => clearTimeout(t);
  }, [phase]);

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-muted-foreground",
        phase === "idle" && "scale-x-0 opacity-0",
        phase === "loading" &&
          "scale-x-[0.8] opacity-100 transition-[transform,opacity] delay-400 duration-[8000ms,300ms] ease-out",
        phase === "done" && "scale-x-100 opacity-0 transition-[transform,opacity] duration-300",
      )}
    />
  );
}
