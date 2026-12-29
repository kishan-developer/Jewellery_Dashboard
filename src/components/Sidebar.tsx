"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi, settingsApi, useAuthSession } from "@/lib/apiClient";
import { adminScopedHref, getRoleNavGroupsForUser, icons, parseAdminScopedPath } from "@/lib/navigation";
import { setSidebarCollapsed, useRole, useSidebarCollapsed } from "@/lib/session";
import { useStoreSettings } from "@/lib/useStoreSettings";
import logo from "../../public/Dhammawat_jewellers_logo.jpeg";

const Icon = ({ path, size = 18, className }: { path: string; size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden
  >
    <path d={path} />
  </svg>
);

const iconButton =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/70 transition-colors hover:bg-white/10 hover:text-white";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const role = useRole();
  const auth = useAuthSession();
  const storeSettings = useStoreSettings();
  const collapsed = useSidebarCollapsed();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const hideWhenCollapsed = collapsed ? "lg:hidden" : "";

  // Close mobile/tablet drawer on route change
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setDrawerOpen(false);
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  // Escape key & body scroll lock while mobile/tablet drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    await authApi.logout();
    setSigningOut(false);
    router.replace("/login");
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    setCacheNotice(null);
    try {
      const res = await settingsApi.clearCache();
      router.refresh();
      setCacheNotice(`Cleared (${res.clearedKeys})`);
    } catch {
      setCacheNotice("Failed");
    } finally {
      setClearingCache(false);
      window.setTimeout(() => setCacheNotice(null), 3500);
    }
  };

  const displayName = auth?.user.name || role.label;
  const displayEmail = auth?.user.email || "";
  const adminId = auth?.user._id ?? null;
  const { innerPath } = parseAdminScopedPath(pathname);
  const navGroups = getRoleNavGroupsForUser(auth?.user);

  const renderNavContent = (isDrawer: boolean) => (
    <>
      <nav aria-label={`${role.label} menu`} className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
        {navGroups.map((section) => {
          const hasActive = section.items.some((item) => item.href === innerPath);
          const open = toggled[section.title] ?? hasActive;
          const badges = section.items.reduce((total, item) => total + (item.badge ?? 0), 0);
          const labelVisibility = isDrawer ? "" : hideWhenCollapsed;

          return (
            <div key={section.title}>
              <button
                type="button"
                title={section.title}
                aria-expanded={open}
                onClick={() => {
                  setToggled({ ...toggled, [section.title]: (!isDrawer && collapsed) || !open });
                  if (!isDrawer && collapsed) setSidebarCollapsed(false);
                }}
                className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/5 hover:text-white ${
                  hasActive ? "text-gold-light" : ""
                } ${!isDrawer && collapsed ? "lg:justify-center" : ""}`}
              >
                <span className="relative shrink-0">
                  <Icon path={icons[section.icon]} />
                  {badges > 0 && !open && <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-gold-light" />}
                </span>
                <span className={`flex-1 truncate ${labelVisibility}`}>{section.title}</span>
                <Icon
                  path="m9 5 7 7-7 7"
                  size={14}
                  className={`shrink-0 transition-transform ${open ? "rotate-90" : ""} ${labelVisibility}`}
                />
              </button>
              {open && (
                <ul className={`mt-1 mb-2 ml-5 space-y-0.5 border-l border-white/10 pl-3 ${labelVisibility}`}>
                  {section.items.map((item) => {
                    const active = item.href === innerPath;
                    return (
                      <li key={item.label}>
                        <Link
                          href={adminScopedHref(item.href, adminId, role.id)}
                          prefetch={false}
                          onClick={() => setDrawerOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-9 items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] transition-colors ${
                            active ? "bg-primary font-semibold text-white" : "hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span
                              className={`rounded-full px-1.5 text-[11px] font-semibold ${
                                active ? "bg-white text-primary-dark" : "bg-gold-light text-obsidian"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className={`flex items-center gap-3 rounded-lg p-2 ${!isDrawer && collapsed ? "lg:justify-center" : ""}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
            {displayName.charAt(0).toUpperCase()}
          </span>
          <div className={`min-w-0 flex-1 ${isDrawer ? "" : hideWhenCollapsed}`}>
            <p className="truncate text-sm font-medium text-white">{displayName}</p>
            <p className="truncate text-[11px] text-gold-light">{role.label}</p>
            {displayEmail && <p className="truncate text-[10px] text-white/45">{displayEmail}</p>}
          </div>
        </div>

        {role.id === "admin" && (
          <button
            type="button"
            disabled={clearingCache}
            onClick={() => void handleClearCache()}
            title="Clear server & app cache"
            className="mt-2 flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-gold-light/30 bg-white/5 px-3 py-2 text-xs font-semibold text-gold-light transition-colors hover:bg-gold-light/15 disabled:opacity-50"
          >
            <Icon path="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5" size={14} />
            <span className={isDrawer ? "" : hideWhenCollapsed}>
              {clearingCache ? "Clearing cache…" : cacheNotice ? `Cache ${cacheNotice}` : "Clear Cache"}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={signingOut}
          onClick={handleLogout}
          title="Sign out"
          className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
        >
          <Icon path="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9" size={15} />
          <span className={isDrawer ? "" : hideWhenCollapsed}>{signingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile & Tablet Sticky Top Bar (< 1024px) */}
      <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between gap-3 border-b border-white/10 bg-obsidian px-3.5 text-white shadow-md sm:h-16 sm:px-5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-label="Open navigation menu"
            className={iconButton}
          >
            <Icon path="M4 7h16M4 12h16M4 17h16" size={20} />
          </button>
          <Image
            src={logo}
            alt="Dhammawat Jewellers"
            priority
            sizes="36px"
            className="h-9 w-9 shrink-0 rounded-xl object-contain"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold tracking-wide text-gold-light uppercase sm:text-sm">
              {storeSettings.brandName}
            </p>
            <p className="truncate text-[11px] text-white/55">{role.label} Portal</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-gold-light sm:inline-flex">
            {displayName}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
            {displayName.charAt(0).toUpperCase()}
          </span>
        </div>
      </header>

      {/* Mobile & Tablet Slide-Over Drawer Backdrop */}
      {drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] transition-opacity lg:hidden"
        />
      )}

      {/* Mobile & Tablet Slide-Over Drawer */}
      <aside
        aria-label={`${role.label} drawer navigation`}
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-obsidian text-white/75 shadow-2xl transition-transform duration-200 ease-out lg:hidden ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src={logo}
              alt="Dhammawat Jewellers"
              sizes="40px"
              className="h-10 w-10 shrink-0 rounded-xl object-contain"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-wide text-gold-light uppercase">{storeSettings.brandName}</p>
              <p className="text-xs text-white/50">{role.label} Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
            className={iconButton}
          >
            <Icon path="M6 6l12 12M18 6 6 18" size={20} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col pt-2">{renderNavContent(true)}</div>
      </aside>

      {/* Desktop Fixed Full-Height Sidebar (>= 1024px) */}
      <aside
        className={`hidden bg-obsidian text-white/65 transition-[width] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh lg:flex-col ${
          collapsed ? "lg:w-[76px]" : "lg:w-64"
        }`}
      >
        <div className={`flex shrink-0 items-center gap-3 p-4 ${collapsed ? "lg:flex-col" : ""}`}>
          <Image
            src={logo}
            alt="Dhammawat Jewellers"
            priority
            sizes="44px"
            className="h-11 w-11 shrink-0 rounded-xl object-contain"
          />
          <div className={`min-w-0 flex-1 ${hideWhenCollapsed}`}>
            <p className="truncate text-sm leading-tight font-semibold tracking-wide text-gold-light uppercase">
              {storeSettings.brandName}
            </p>
            <p className="text-xs text-white/50">{role.label} Portal</p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`hidden lg:flex ${iconButton}`}
          >
            <Icon path={collapsed ? "m9 5 7 7-7 7" : "m15 5-7 7 7 7"} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{renderNavContent(false)}</div>
      </aside>

      {/* Desktop Spacer matching fixed sidebar width */}
      <div
        aria-hidden="true"
        className={`hidden shrink-0 transition-[width] lg:block ${collapsed ? "lg:w-[76px]" : "lg:w-64"}`}
      />
    </>
  );
}
