"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { authApi, getAuthSession, setAuthSession, useAuthSession } from "@/lib/apiClient";
import { adminScopedHref, getRoleConfig, getScopedHomePath, isPathAllowedForRole, parseAdminScopedPath } from "@/lib/navigation";
import { getAuthRoleName } from "@/lib/session";
import { useStoreSettings } from "@/lib/useStoreSettings";

function DashboardFooter() {
  const [year, setYear] = useState(2026);
  const { brandName } = useStoreSettings();

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setYear(new Date().getFullYear());
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="mt-auto border-t border-line bg-canvas/70 px-3 py-4 text-xs text-muted sm:px-5 lg:px-8">
      <div className="flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
        <p>
          © {year} {brandName}. All rights reserved.
        </p>
        <p>
          Made with <span aria-hidden="true" className="text-primary">♥</span> by{" "}
          <a
            href="https://www.mediafleetblue.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary-dark underline underline-offset-4 transition-colors hover:text-ink"
          >
            Media FleetBlue
          </a>
        </p>
      </div>
    </footer>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuthSession();
  const [verified, setVerified] = useState(false);

  const isLoginRoute = pathname === "/login";

  // Verify live Backend API session on initial mount so expired/revoked tokens cannot access routes
  useEffect(() => {
    let active = true;
    const current = getAuthSession();
    if (!current?.accessToken) {
      Promise.resolve().then(() => {
        if (active) setVerified(true);
      });
      return () => {
        active = false;
      };
    }

    authApi
      .me()
      .then((res) => {
        if (!active) return;
        const fresh = getAuthSession();
        const resolvedUser = res.user ?? res.data ?? (res._id ? res : undefined);
        if (fresh && resolvedUser) {
          setAuthSession({ accessToken: fresh.accessToken, user: resolvedUser });
        }
        setVerified(true);
      })
      .catch(() => {
        if (!active) return;
        setAuthSession(null);
        setVerified(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const roleName = getAuthRoleName(auth?.user.role);
  const roleConfig = getRoleConfig(roleName);
  const adminId = auth?.user._id ?? null;
  const homePath = getScopedHomePath(roleName, adminId, auth?.user);
  const { urlRole, adminId: urlAdminId, innerPath } = parseAdminScopedPath(pathname);
  const isBareRolePath = pathname === "/admin" || pathname === "/manager" || pathname === "/customer";
  const needsRoleScopeUpgrade = Boolean(
    verified &&
      auth &&
      !isLoginRoute &&
      adminId &&
      (!urlAdminId || isBareRolePath || (urlAdminId === adminId && urlRole !== roleConfig.id)),
  );
  const adminIdMismatch = Boolean(verified && auth && urlAdminId && adminId && urlAdminId !== adminId);

  useEffect(() => {
    if (!verified) return;

    if (!auth && !isLoginRoute) {
      router.replace("/login");
      return;
    }

    if (auth && isLoginRoute) {
      router.replace(homePath);
      return;
    }

    // Upgrade flat routes (e.g. /products/new), bare role routes (/manager), or mismatched role prefixes to /<role>/<id>/...
    if (
      auth &&
      adminId &&
      !isLoginRoute &&
      (!urlAdminId || isBareRolePath || (urlAdminId === adminId && urlRole !== roleConfig.id))
    ) {
      if (isBareRolePath) {
        router.replace(homePath);
        return;
      }
      const search = typeof window !== "undefined" ? window.location.search : "";
      const targetInner = urlAdminId ? innerPath : pathname;
      const scopedTarget = isPathAllowedForRole(roleName, targetInner, auth.user)
        ? `${adminScopedHref(targetInner, adminId, roleName)}${search}`
        : homePath;
      router.replace(scopedTarget);
      return;
    }

    // Redirect root /<role>/<id> when role's first allowed page is not "/" (e.g. customer or restricted manager)
    if (auth && innerPath === "/" && homePath !== pathname && urlAdminId === adminId) {
      if (!isPathAllowedForRole(roleName, "/", auth.user) || getRoleConfig(roleName).id === "customer") {
        router.replace(homePath);
      }
    }
  }, [
    verified,
    auth,
    isLoginRoute,
    isBareRolePath,
    pathname,
    homePath,
    router,
    adminId,
    urlAdminId,
    urlRole,
    innerPath,
    roleName,
    roleConfig.id,
  ]);

  if (isLoginRoute) {
    return (
      <div className="flex min-h-screen w-full flex-col">
        <main className="flex-1">{children}</main>
        <DashboardFooter />
      </div>
    );
  }

  if (!verified || !auth || needsRoleScopeUpgrade) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-canvas text-sm text-muted">
        {verified
          ? needsRoleScopeUpgrade
            ? `Routing to ${roleConfig.label} workspace…`
            : "Redirecting to sign in…"
          : "Verifying your session…"}
      </div>
    );
  }

  if (adminIdMismatch) {
    return (
      <>
        <Sidebar />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <main className="min-w-0 flex-1 overflow-x-clip px-3 py-4 sm:px-5 sm:py-6 lg:p-8">
            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
              <p className="text-xs font-semibold tracking-widest text-rose-600 uppercase">403 · User ID Mismatch</p>
              <h1 className="mt-2 text-xl font-semibold text-ink">Unauthorized Workspace URL Scope</h1>
              <p className="mt-2 text-sm text-muted">
                This URL targets user ID <code className="rounded bg-canvas px-1.5 py-0.5 text-xs">{urlAdminId}</code>,
                which does not match your signed-in session ID.
              </p>
              <Link
                href={homePath}
                className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-xs font-semibold text-white hover:bg-primary-dark"
              >
                Open My Verified Workspace
              </Link>
            </div>
          </main>
          <DashboardFooter />
        </div>
      </>
    );
  }

  const allowed = isPathAllowedForRole(roleName, pathname, auth.user);

  return (
    <>
      <Sidebar />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <main className="min-w-0 flex-1 overflow-x-clip px-3 py-4 sm:px-5 sm:py-6 lg:p-8">
          {allowed ? (
            <div key={pathname}>{children}</div>
          ) : (
            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-sm">
              <p className="text-xs font-semibold tracking-widest text-rose-600 uppercase">403 · Access Restricted</p>
              <h1 className="mt-2 text-xl font-semibold text-ink">Role Permission Required</h1>
              <p className="mt-2 text-sm text-muted">
                Your account is signed in as <strong className="text-ink">{roleConfig.label}</strong>, which does not have
                access to <code className="rounded bg-canvas px-1.5 py-0.5 text-xs">{pathname}</code>.
              </p>
              <Link
                href={homePath}
                className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-xs font-semibold text-white hover:bg-primary-dark"
              >
                Go to {roleConfig.label} Home
              </Link>
            </div>
          )}
        </main>
        <DashboardFooter />
      </div>
    </>
  );
}
