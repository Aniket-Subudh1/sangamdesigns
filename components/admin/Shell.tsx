"use client";

import {
  Activity,
  Bell,
  Blocks,
  ExternalLink,
  Globe,
  House,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  MoreHorizontal,
  Package,
  PanelLeft,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  UserCog,
  UserRound,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { signOut } from "@/app/admin/actions/account";
import { type Access, type AdminUser, can } from "@/lib/admin/types";
import { rememberChoice, SAVED_EVENT, type Theme, useAdmin } from "./AdminRoot";
import { CommandSearch } from "./CommandSearch";
import { Dialog } from "./Dialog";
import { useMoving, useMovingWatch } from "./moving";
import { Avatar, buttonClass, cn } from "./ui";

type BadgeKey = "orders" | "enquiries" | "stock";
export type Badges = Record<BadgeKey, number> & {
  /** Cancellations and returns waiting on the team. */
  requests: number;
  latest: { id: string; number: string; name: string } | null;
  latestRequest: { id: string; orderId: string; text: string } | null;
};
type NavItem = { href: string; label: string; icon: LucideIcon; access: Access; badge?: BadgeKey };

const MAIN: NavItem[] = [
  { href: "/admin", label: "Overview", icon: House, access: "any" },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag, access: "orders", badge: "orders" },
  { href: "/admin/products", label: "Products", icon: Blocks, access: "products" },
  { href: "/admin/stock", label: "Stock", icon: Package, access: "stock", badge: "stock" },
  { href: "/admin/customers", label: "Customers", icon: UsersRound, access: "customers" },
  { href: "/admin/enquiries", label: "Enquiries", icon: MessageCircle, access: "enquiries", badge: "enquiries" },
  { href: "/admin/money", label: "Money", icon: Wallet, access: "money" },
  { href: "/admin/website", label: "Website", icon: Globe, access: "website" },
];
const MANAGE: NavItem[] = [
  { href: "/admin/staff", label: "Staff", icon: UserCog, access: "owner" },
  { href: "/admin/activity", label: "Activity", icon: Activity, access: "owner" },
  { href: "/admin/settings", label: "Settings", icon: Settings, access: "owner" },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/products" && pathname.startsWith("/admin/categories")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Counts for the menu, checked every minute while the tab is open and after each save. New website orders and requests also show a message. */
function useBadges(initial: Badges) {
  const { notify } = useAdmin();
  const [badges, setBadges] = useState(initial);
  const lastOrder = useRef(initial.latest?.id ?? null);
  const lastRequest = useRef(initial.latestRequest?.id ?? null);
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/admin/api/badges", { cache: "no-store" });
        if (!response.ok || !live) return;
        const next = (await response.json()) as Badges;
        if (!live) return;
        setBadges(next);
        if (next.latest && next.latest.id !== lastOrder.current) {
          lastOrder.current = next.latest.id;
          notify(`New website order ${next.latest.number} from ${next.latest.name}`, "success", `/admin/orders/${next.latest.id}`);
        }
        if (next.latestRequest && next.latestRequest.id !== lastRequest.current) {
          lastRequest.current = next.latestRequest.id;
          notify(next.latestRequest.text, "success", `/admin/orders/${next.latestRequest.orderId}`);
        }
      } catch {
        /* Offline: the next check will catch up. */
      }
    };
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener(SAVED_EVENT, check);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(SAVED_EVENT, check);
    };
  }, [notify]);
  return badges;
}

function Count({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("grid h-[18px] min-w-[18px] place-items-center rounded-full bg-stitch px-1 text-[11px] font-semibold text-card tabular-nums", className)}>{n > 99 ? "99+" : n}</span>;
}

function RailLink({ item, active, collapsed, count }: { item: NavItem; active: boolean; collapsed: boolean; count: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn("relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors", collapsed && "justify-center", active ? "bg-accent-soft font-medium text-accent-deep" : "text-steel hover:bg-band hover:text-ink")}
    >
      <Icon size={18} strokeWidth={active ? 2 : 1.75} className="shrink-0" />
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
      <Count n={count} className={collapsed ? "absolute top-0.5 right-1.5" : undefined} />
    </Link>
  );
}

const THEMES: { key: Theme; label: string; icon: LucideIcon }[] = [
  { key: "light", label: "Light", icon: Sun },
  { key: "dark", label: "Dark", icon: Moon },
  { key: "system", label: "Match device", icon: Monitor },
];

function ThemeChoice() {
  const { theme, setTheme } = useAdmin();
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-band p-1" role="group" aria-label="Colours">
      {THEMES.map(({ key, label, icon: Icon }) => (
        <button key={key} type="button" aria-pressed={theme === key} onClick={() => setTheme(key)} className="grid justify-items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted aria-pressed:bg-card aria-pressed:text-ink aria-pressed:shadow-card">
          <Icon size={15} /> {label}
        </button>
      ))}
    </div>
  );
}

function AccountMenu({ user }: { user: AdminUser }) {
  const menu = useRef<HTMLDivElement>(null);
  const row = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-steel hover:bg-band hover:text-ink";
  return (
    <>
      <button type="button" popoverTarget="account-menu" className="flex items-center gap-2 rounded-full p-0.5 hover:bg-band lg:pr-3" aria-label="Your account">
        <Avatar name={user.name} size={36} />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-32 truncate text-[13px] font-medium text-ink">{user.name}</span>
          <span className="block text-xs text-muted">{user.role === "owner" ? "Owner" : "Staff"}</span>
        </span>
      </button>
      <div ref={menu} id="account-menu" popover="auto" className="fixed inset-auto top-16 right-3 m-0 w-64 rounded-2xl border border-line bg-card p-2 text-ink shadow-pop md:right-4 md:top-19" onClick={(e) => (e.target as HTMLElement).closest("a") && menu.current?.hidePopover()}>
        <div className="px-2.5 py-2">
          <p className="m-0 truncate text-sm font-medium">{user.name}</p>
          <p className="m-0 truncate text-xs text-muted">{user.email}</p>
        </div>
        <div className="mb-1">
          <ThemeChoice />
        </div>
        <Link href="/admin/account" className={row}>
          <UserRound size={16} /> Name and password
        </Link>
        <a href="/" target="_blank" className={row}>
          <ExternalLink size={16} /> Open the shop
        </a>
        <form action={signOut}>
          <button type="submit" className={row}>
            <LogOut size={16} /> Sign out
          </button>
        </form>
      </div>
    </>
  );
}

/**
 * Layout: a floating bar and menu card on
 * larger screens, and a rounded menu at the bottom of the screen on phones.
 */
export function Shell({ user, badges: initial, collapsed: startCollapsed, children }: { user: AdminUser; badges: Badges; collapsed: boolean; children: ReactNode }) {
  useMovingWatch();
  const moving = useMoving();
  const here = usePathname();
  /* The menu follows the click, not the page that's still on its way. */
  const pathname = moving?.pathname ?? here;
  const badges = useBadges(initial);
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const [searching, setSearching] = useState(false);
  const [more, setMore] = useState(false);
  const main = MAIN.filter((i) => can(user, i.access));
  const manage = MANAGE.filter((i) => can(user, i.access));
  const countOf = (item: NavItem) => (item.badge ? badges[item.badge] + (item.badge === "orders" ? badges.requests : 0) : 0);
  const waiting = [
    { show: can(user, "orders") && badges.orders > 0, href: "/admin/orders?status=new" },
    { show: can(user, "orders") && badges.requests > 0, href: "/admin/orders/requests" },
    { show: can(user, "enquiries") && badges.enquiries > 0, href: "/admin/enquiries?status=new" },
  ];
  const attention = (can(user, "orders") ? badges.orders + badges.requests : 0) + (can(user, "enquiries") ? badges.enquiries : 0);

  /* Five fit on a phone: the first four, then everything else under More. */
  const phone = main.length + manage.length <= 5 ? main : main.slice(0, 4);
  const hidden = [...main, ...manage].filter((i) => !phone.includes(i));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh md:flex md:h-dvh md:flex-col md:gap-3 md:overflow-hidden md:p-3">
      <a href="#content" className="sr-only z-50 rounded-lg bg-ink px-3 py-2 text-sm text-card focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      {moving ? <span data-pending className="admin-progress" aria-hidden="true" /> : null}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-card px-3 md:static md:shrink-0 md:gap-3 md:rounded-2xl md:border md:px-4 md:shadow-card">
        <button
          type="button"
          aria-label={collapsed ? "Show menu names" : "Hide menu names"}
          className={cn(buttonClass("ghost", "icon"), "hidden! md:inline-flex!")}
          onClick={() => {
            rememberChoice("sangam_menu", collapsed ? "open" : "closed");
            setCollapsed(!collapsed);
          }}
        >
          <PanelLeft size={18} />
        </button>
        <Link href="/admin" className="flex min-h-10 min-w-0 items-center gap-2.5 md:shrink-0" aria-label="Sangam Designs admin">
          <span className="relative size-9 shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-line">
            <Image src="/brand/logo.jpg" alt="" fill sizes="72px" className="object-cover" preload />
          </span>
          <span className="leading-none">
            <span className="block font-display text-[15px] font-medium tracking-[0.18em] text-ink uppercase">Sangam</span>
            <span className="mt-1 block text-[11px] tracking-[0.08em] text-muted">Shop admin</span>
          </span>
        </Link>
        <button type="button" onClick={() => setSearching(true)} className="mx-auto hidden h-10 w-full max-w-md min-w-0 items-center gap-2 rounded-xl border border-line bg-band px-3 text-[13px] text-muted transition-colors hover:border-accent md:flex">
          <Search size={15} /> <span className="min-w-0 flex-1 truncate text-left">Search orders, products, customers…</span>
          <kbd className="rounded border border-line bg-card px-1.5 font-sans text-[11px]">⌘K</kbd>
        </button>
        <span className="flex-1 md:hidden" />
        <button type="button" onClick={() => setSearching(true)} aria-label="Search" className={cn(buttonClass("ghost", "icon"), "md:hidden!")}>
          <Search size={19} />
        </button>
        <Link href={waiting.find((w) => w.show)?.href ?? "/admin"} aria-label={attention ? `${attention} new orders, requests and enquiries` : "Nothing new"} className={cn(buttonClass("ghost", "icon"), "relative")}>
          <Bell size={19} />
          <Count n={attention} className="absolute -top-0.5 -right-0.5" />
        </Link>
        <AccountMenu user={user} />
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 md:gap-3">
        <nav aria-label="Main menu" className={cn("hidden shrink-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-line bg-card p-2.5 shadow-card transition-[width] duration-200 md:flex", collapsed ? "w-[64px]" : "w-[210px] lg:w-[228px]")}>
          {main.map((item) => (
            <RailLink key={item.href} item={item} active={isActive(pathname, item.href)} collapsed={collapsed} count={countOf(item)} />
          ))}
          {manage.length ? (
            <>
              {collapsed ? <hr className="mx-2 my-2 border-0 border-t border-line" /> : <p className="m-0 px-3 pt-4 pb-1 text-xs font-medium text-muted">Manage</p>}
              {manage.map((item) => (
                <RailLink key={item.href} item={item} active={isActive(pathname, item.href)} collapsed={collapsed} count={0} />
              ))}
            </>
          ) : null}
        </nav>
        <main id="content" tabIndex={-1} aria-busy={moving ? true : undefined} className="min-h-0 min-w-0 flex-1 outline-none md:overflow-y-auto">
          {children}
        </main>
      </div>

      <nav aria-label="Main menu" className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 flex h-16 items-stretch rounded-full border border-line bg-card px-2 shadow-pop md:hidden">
        {phone.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px]", active ? "font-medium text-accent" : "text-muted")}>
              <Icon size={20} strokeWidth={active ? 2.1 : 1.75} />
              <span className="max-w-full truncate">{item.label}</span>
              <Count n={countOf(item)} className="absolute top-1.5 left-1/2 ml-1" />
            </Link>
          );
        })}
        {hidden.length ? (
          <button type="button" onClick={() => setMore(true)} className={cn("relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px]", hidden.some((i) => isActive(pathname, i.href)) ? "font-medium text-accent" : "text-muted")}>
            <MoreHorizontal size={20} />
            More
            <Count n={hidden.reduce((n, i) => n + countOf(i), 0)} className="absolute top-1.5 left-1/2 ml-1" />
          </button>
        ) : null}
      </nav>

      <Dialog open={more} onClose={() => setMore(false)} title="More">
        <div className="grid grid-cols-3 gap-2">
          {hidden.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} onClick={() => setMore(false)} className="relative grid justify-items-center gap-2 rounded-2xl bg-band px-2 py-4 text-xs font-medium text-ink">
                <Icon size={20} strokeWidth={1.75} className="text-accent" /> {item.label}
                <Count n={countOf(item)} className="absolute top-2 right-2" />
              </Link>
            );
          })}
          <Link href="/admin/account" onClick={() => setMore(false)} className="grid justify-items-center gap-2 rounded-2xl bg-band px-2 py-4 text-xs font-medium text-ink">
            <UserRound size={20} strokeWidth={1.75} className="text-accent" /> My account
          </Link>
          <a href="/" target="_blank" className="grid justify-items-center gap-2 rounded-2xl bg-band px-2 py-4 text-xs font-medium text-ink">
            <ExternalLink size={20} strokeWidth={1.75} className="text-accent" /> Open shop
          </a>
        </div>
      </Dialog>
      <CommandSearch open={searching} onClose={() => setSearching(false)} user={user} />
    </div>
  );
}
