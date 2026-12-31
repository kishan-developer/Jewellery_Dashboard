"use client";

import { useEffect, useState } from "react";
import { ScopedLink } from "@/components/ScopedLink";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { analyticsApi, metalRatesApi, useAuthSession } from "@/lib/apiClient";
import { formatCompact, formatNumber, formatPrice } from "@/lib/format";
import { useRole } from "@/lib/session";
import { useStoreSettings } from "@/lib/useStoreSettings";

export type LiveOverviewPayload = {
  totals: {
    revenue: number;
    gstCollected: number;
    orders: number;
    allOrdersCount: number;
    averageOrder: number;
  };
  operations: {
    totalProducts: number;
    activeBranches: number;
    activeUsers: number;
    activeStaff: number;
    activeCustomers: number;
    lowStockCount: number;
    unreadNotifications: number;
  };
  monthly: { month: string; revenue: number; orders: number }[];
  topProducts: { _id?: string; name: string; sku?: string; units: number; revenue: number }[];
  byCategory: { label: string; value: number; units?: number }[];
  byCity: { label: string; value: number; orders?: number }[];
  byStatus: { label: string; value: number; revenue?: number }[];
  byPaymentMethod: { label: string; value: number; orders?: number }[];
};

const EMPTY_OVERVIEW: LiveOverviewPayload = {
  totals: { revenue: 0, gstCollected: 0, orders: 0, allOrdersCount: 0, averageOrder: 0 },
  operations: {
    totalProducts: 0,
    activeBranches: 0,
    activeUsers: 0,
    activeStaff: 0,
    activeCustomers: 0,
    lowStockCount: 0,
    unreadNotifications: 0,
  },
  monthly: [],
  topProducts: [],
  byCategory: [],
  byCity: [],
  byStatus: [],
  byPaymentMethod: [],
};

export function OverviewHeaderAndCards({ overview }: { overview?: LiveOverviewPayload | null }) {
  const auth = useAuthSession();
  const role = useRole();
  const storeSettings = useStoreSettings();
  const isAdmin = role.id === "admin";

  const [fetchedOverview, setFetchedOverview] = useState<LiveOverviewPayload | null>(null);
  const [rates, setRates] = useState({
    city: storeSettings.city || "",
    gold24kPer10g: 0,
    gold18kPer10g: 0,
    gold14kPer10g: 0,
  });

  useEffect(() => {
    let active = true;
    metalRatesApi
      .caratRates()
      .then((res) => {
        if (!active || !res) return;
        const g24 = Number(res.gold24kPer10g || 0);
        const g18 = Number(res.gold18kPer10g || 0);
        const g14 = Number(res.gold14kPer10g || 0);
        setRates((prev) => ({
          city: String(res.city || prev.city),
          gold24kPer10g: g24,
          gold18kPer10g: g18,
          gold14kPer10g: g14,
        }));
      })
      .catch(() => {});

    if (auth && overview === undefined) {
      analyticsApi
        .overview()
        .then((res) => {
          if (!active || !res) return;
          setFetchedOverview(res as unknown as LiveOverviewPayload);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [auth, overview]);

  const data = overview ?? fetchedOverview ?? EMPTY_OVERVIEW;
  const activeStaff = data.operations.activeStaff ?? 0;
  const activeCustomers = data.operations.activeCustomers ?? 0;
  const lowStockCount = data.operations.lowStockCount ?? 0;
  const unreadAlerts = data.operations.unreadNotifications ?? 0;
  const activeBranches = data.operations.activeBranches ?? 0;
  const totalProducts = data.operations.totalProducts ?? 0;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={`${storeSettings.brandName}${storeSettings.city ? ` · ${storeSettings.city}` : ""} · live operations & storefront metrics`}
        badge="Live MongoDB"
        actions={
          <div className="flex flex-wrap gap-2">
            <ScopedLink
              href="/products/new"
              className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              + Add Product
            </ScopedLink>
            <ScopedLink
              href={isAdmin ? "/all-users" : "/orders"}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-primary hover:text-primary-dark"
            >
              {isAdmin ? "Manage Users" : "Sales Orders"}
            </ScopedLink>
          </div>
        }
      />

      <section className="mb-4 flex flex-col gap-2.5 rounded-2xl bg-obsidian px-4 py-3.5 text-xs text-white/80 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-x-5">
          <span className="inline-flex items-center gap-2 font-semibold tracking-wider text-gold-light uppercase">
            <span className="h-2 w-2 rounded-full bg-gold-light" />
            {storeSettings.city || rates.city} Live Gold Board
          </span>
          <span>
            24K: <strong className="text-white">{rates.gold24kPer10g > 0 ? formatPrice(rates.gold24kPer10g) : "—"}</strong>/10g
          </span>
          <span>
            18K: <strong className="text-white">{rates.gold18kPer10g > 0 ? formatPrice(rates.gold18kPer10g) : "—"}</strong>/10g
          </span>
          <span>
            14K: <strong className="text-white">{rates.gold14kPer10g > 0 ? formatPrice(rates.gold14kPer10g) : "—"}</strong>/10g
          </span>
        </div>
        {isAdmin ? (
          <ScopedLink
            href="/gold-rate-settings"
            className="w-fit font-medium text-gold-light underline underline-offset-4 hover:text-white"
          >
            Set rates &amp; auto-price
          </ScopedLink>
        ) : (
          <ScopedLink
            href="/daily-sales-overview"
            className="w-fit font-medium text-gold-light underline underline-offset-4 hover:text-white"
          >
            Daily sales overview
          </ScopedLink>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Revenue" value={formatCompact(data.totals.revenue)} hint="from paid &amp; successful orders" />
        <StatCard label="Paid Orders" value={formatNumber(data.totals.orders)} hint={`${data.totals.allOrdersCount} total orders`} />
        <StatCard
          label="Average Order"
          value={formatCompact(data.totals.averageOrder)}
          hint="average bill value"
        />
        <StatCard
          label="Active Catalogue"
          value={formatNumber(totalProducts)}
          hint={`GST ${formatCompact(data.totals.gstCollected)} collected`}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <ScopedLink
          href={isAdmin ? "/all-users" : "/customers"}
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">
              {isAdmin ? "Admins & Managers" : "Active Customers"}
            </p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">
              {isAdmin ? `${activeStaff} active` : `${activeCustomers} buyers`}
            </p>
          </div>
          <Badge tone="gold">{isAdmin ? "Staff" : "Directory"}</Badge>
        </ScopedLink>

        <ScopedLink
          href="/low-stock-alerts"
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">Low Stock Vault</p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">{lowStockCount} SKUs</p>
          </div>
          <Badge tone={lowStockCount > 0 ? "amber" : "green"}>{lowStockCount > 0 ? "Action" : "Healthy"}</Badge>
        </ScopedLink>

        <ScopedLink
          href="/notifications"
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">Unread Alerts</p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">{unreadAlerts} alerts</p>
          </div>
          <Badge tone={unreadAlerts > 0 ? "red" : "slate"}>Inbox</Badge>
        </ScopedLink>

        <ScopedLink
          href={isAdmin ? "/business-analytics" : "/sales-reports"}
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">
              {isAdmin ? "Business Analytics" : "Sales & Stock"}
            </p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">
              {isAdmin ? `${activeBranches} branches` : "Live reports"}
            </p>
          </div>
          <Badge tone="green">Live</Badge>
        </ScopedLink>
      </div>
    </>
  );
}
