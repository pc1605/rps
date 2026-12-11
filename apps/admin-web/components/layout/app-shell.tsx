"use client";

import { LogOut, Menu, Moon, Sun } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/features/auth/store";
import { LiveUpdates } from "@/lib/live";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "./global-search";
import { NavProgress } from "./nav-progress";
import { Brand, navItems, Sidebar, SidebarNav } from "./sidebar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Phone menu: a tap on a page hides the menu at once, with no slide, so the new page shows in the next
  // frame as it does on a computer (a slide-out stutters while the phone draws the new page). Closing it
  // with X or a tap outside still slides.
  const [instantClose, setInstantClose] = useState(false);
  const openMenu = (o: boolean) => {
    if (o) setInstantClose(false);
    setOpen(o);
  };
  const onNavigate = () => {
    setInstantClose(true);
    setOpen(false);
  };
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  // Mat pages (/units) belong to Batches in the nav.
  const navPath = pathname.startsWith("/units") ? "/batches" : pathname;
  const title = navItems.find((n) => navPath.startsWith(n.href))?.label ?? "RPS";

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen">
      <LiveUpdates />
      <NavProgress />
      <Sidebar />

      <Sheet open={open} onOpenChange={openMenu}>
        <SheetContent
          side="left"
          className={cn("w-72 p-0", instantClose && "data-closed:animate-none")}
          overlayClassName={cn(instantClose && "data-closed:animate-none")}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Brand />
          <SidebarNav onNavigate={onNavigate} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => openMenu(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="hidden text-body font-medium sm:block lg:text-muted-foreground">{title}</div>
          <GlobalSearch className="ml-2 w-full max-w-sm sm:ml-4" />

          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Toggle theme"
            >
              <Sun className="h-4 w-4 dark:hidden" />
              <Moon className="hidden h-4 w-4 dark:block" />
            </Button>
            <div className="hidden text-right sm:block">
              <div className="text-small leading-tight">{user?.name ?? "Owner"}</div>
              <div className="text-caption capitalize text-muted-foreground">{user?.role}</div>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {/* Keyed by page: each new page fades in (see .page-enter). */}
          <div key={pathname} className="page-enter mx-auto w-full max-w-6xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
