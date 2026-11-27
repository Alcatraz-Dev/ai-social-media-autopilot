"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand";
import { NAV_GROUPS, NAV_ITEMS } from "@/components/app-shell/nav-config";
import { CommandPalette } from "@/components/command-palette";
import { signOutAction } from "@/app/(auth)/actions";
import { relativeTime } from "@/lib/format";

export interface ShellUser {
  name: string;
  email: string;
  plan: string;
}

export interface ShellNotification {
  id: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

interface AppShellProps {
  user: ShellUser;
  workspaceName: string;
  counts: { inbox: number; scheduled: number };
  notifications: ShellNotification[];
  defaultCollapsed: boolean;
  children: React.ReactNode;
}

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  user,
  workspaceName,
  counts,
  notifications,
  defaultCollapsed,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  // Keying the drawer to the current route closes it on navigation without an
  // effect and the extra render that comes with one.
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const setMobileOpen = (next: boolean) => setMobileOpenPath(next ? pathname : null);
  const unread = notifications.filter((notification) => !notification.readAt).length;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `socialiq_rail=${next ? "collapsed" : "expanded"}; path=/; max-age=${60 * 60 * 24 * 365}`;
  };

  const railWidth = collapsed ? "4.25rem" : "15.5rem";

  return (
    <div className="min-h-svh bg-background" style={{ ["--rail" as string]: railWidth }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Desktop rail */}
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out md:flex"
        style={{ width: railWidth }}
        aria-label="Main navigation"
      >
        <div className={cn("flex h-14 items-center border-b border-sidebar-border", collapsed ? "justify-center px-2" : "px-4")}>
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden" aria-label="SchedulAl home">
            <BrandMark size={26} />
            {!collapsed && (
              <span className="text-[13.5px] font-semibold tracking-[0.14em] whitespace-nowrap">
                SchedulAl
              </span>
            )}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 scroll-thin">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group} className="mb-4">
                {!collapsed && <p className="px-2 pb-1.5 label-caps">{group}</p>}
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const active = isActivePath(pathname, item.href);
                    const badge = item.badgeKey ? counts[item.badgeKey] : 0;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          title={collapsed ? item.label : undefined}
                          className={cn(
                            "group relative flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors",
                            collapsed ? "justify-center px-0" : "px-2",
                            active
                              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                              : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                          )}
                        >
                          {active && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--accent-ink)]" aria-hidden />
                          )}
                          <item.icon
                            className={cn("size-4 shrink-0", active ? "text-[var(--accent-ink)]" : "text-sidebar-foreground/60")}
                            aria-hidden
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                          {!collapsed && badge > 0 && (
                            <span className="ml-auto rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)] numeral">
                              {badge > 99 ? "99+" : badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-2">
          <div className={cn("mb-2 rounded-lg bg-sidebar-accent/50 p-2.5", collapsed && "hidden")}>
            <p className="label-caps">Plan</p>
            <p className="mt-0.5 text-[12.5px] font-medium capitalize">{user.plan} plan</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Billing is not enabled in this build.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[12.5px] text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <div className={cn("fixed inset-0 z-40 md:hidden", mobileOpen ? "" : "pointer-events-none")}>
        <div
          className={cn(
            "absolute inset-0 bg-black/35 transition-opacity duration-200",
            mobileOpen ? "opacity-100" : "opacity-0",
          )}
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
        <aside
          className={cn(
            "absolute inset-y-0 left-0 flex w-[17rem] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 ease-out",
            mobileOpen ? "translate-x-0" : "-translate-x-full",
          )}
          aria-label="Mobile navigation"
          aria-hidden={!mobileOpen}
        >
          <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <BrandMark size={26} />
              <span className="text-[13.5px] font-semibold tracking-[0.14em]">SchedulAl</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent"
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-2 py-3 scroll-thin">
            {NAV_GROUPS.map((group) => {
              const items = NAV_ITEMS.filter((item) => item.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="mb-4">
                  <p className="px-2 pb-1.5 label-caps">{group}</p>
                  <ul className="space-y-0.5">
                    {items.map((item) => {
                      const active = isActivePath(pathname, item.href);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            className={cn(
                              "flex h-9 items-center gap-2.5 rounded-md px-2 text-[13.5px]",
                              active
                                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                                : "text-sidebar-foreground/80",
                            )}
                          >
                            <item.icon className="size-4" aria-hidden />
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>
        </aside>
      </div>

      <div className="transition-[padding] duration-200 ease-out md:pl-[var(--rail)]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted md:hidden"
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </button>

          <div className="hidden min-w-0 items-center gap-2 text-[12.5px] text-muted-foreground sm:flex">
            <span className="truncate font-medium text-foreground">{workspaceName}</span>
            <span aria-hidden>/</span>
            <span className="truncate">
              {NAV_ITEMS.find((item) => isActivePath(pathname, item.href))?.label ?? "Workspace"}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <CommandPalette />
            <ThemeToggle />
            <NotificationCenter notifications={notifications} unread={unread} />
            <UserMenu user={user} />
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) {
    return <span className="size-8" aria-hidden />;
  }

  const next = resolvedTheme === "dark" ? "light" : "dark";

  return (
    <div className="flex items-center rounded-lg border border-border">
      <button
        type="button"
        onClick={() => setTheme(next)}
        className="rounded-l-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={`Switch to ${next} theme`}
      >
        {resolvedTheme === "dark" ? <Moon className="size-4" /> : <Sun className="size-4" />}
      </button>
      <button
        type="button"
        onClick={() => setTheme("system")}
        className={cn(
          "rounded-r-lg border-l border-border p-1.5 transition-colors hover:bg-muted",
          theme === "system" ? "text-foreground" : "text-muted-foreground",
        )}
        aria-label="Use system theme"
        aria-pressed={theme === "system"}
      >
        <Monitor className="size-4" />
      </button>
    </div>
  );
}

function NotificationCenter({
  notifications,
  unread,
}: {
  notifications: ShellNotification[];
  unread: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = async () => {
    const response = await fetch("/api/notifications/read", { method: "POST" });
    if (response.ok) {
      router.refresh();
    } else {
      toast.error("Could not update notifications.");
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative rounded-lg border border-border p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[var(--accent-ink)] text-[9px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl bg-popover shadow-xl ring-1 ring-foreground/10">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-[13px] font-medium">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markRead}
                className="flex items-center gap-1 text-[11.5px] text-muted-foreground hover:text-foreground"
              >
                <Check className="size-3" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto scroll-thin">
            {notifications.length === 0 && (
              <div className="px-4 py-8 text-center">
                <p className="text-[13px] font-medium">Nothing yet</p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  Publish results and automation events appear here.
                </p>
              </div>
            )}
            {notifications.map((notification) => (
              <Link
                key={notification.id}
                href={notification.href ?? "/dashboard"}
                onClick={() => setOpen(false)}
                className={cn(
                  "block border-b border-border/60 px-3 py-2.5 last:border-0 hover:bg-muted/60",
                  !notification.readAt && "bg-[var(--accent-soft)]/40",
                )}
              >
                <p className="text-[12.5px] font-medium leading-snug">{notification.title}</p>
                {notification.body && (
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] text-muted-foreground">{notification.body}</p>
                )}
                <p className="mt-1 text-[10.5px] uppercase tracking-wide text-muted-foreground">
                  {relativeTime(notification.createdAt)}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const label = user.name?.trim() || user.email;
  const initial = label.slice(0, 1).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1.5 rounded-lg border border-border p-0.5 pr-1.5 transition-colors hover:bg-muted"
        aria-label="Account menu"
        aria-expanded={open}
      >
        <span className="flex size-6 items-center justify-center rounded-md bg-foreground text-[11px] font-semibold text-background">
          {initial}
        </span>
        <ChevronDown className="size-3 text-muted-foreground" aria-hidden />
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 overflow-hidden rounded-xl bg-popover shadow-xl ring-1 ring-foreground/10">
          <div className="border-b border-border px-3 py-3">
            <p className="truncate text-[13px] font-medium">{label}</p>
            <p className="truncate text-[11.5px] text-muted-foreground">{user.email}</p>
            <p className="mt-2 inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {user.plan} plan
            </p>
          </div>
          <div className="p-1">
            <Link
              href="/dashboard/settings/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-muted"
            >
              <Settings className="size-3.5 text-muted-foreground" /> Profile settings
            </Link>
            <Link
              href="/dashboard/publisher"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-muted"
            >
              <Plus className="size-3.5 text-muted-foreground" /> New post
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-destructive hover:bg-destructive/10"
              >
                <LogOut className="size-3.5" /> Sign out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
