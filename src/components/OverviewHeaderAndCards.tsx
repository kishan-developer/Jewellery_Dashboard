"use client";

import { useEffect, useState } from "react";
import { ScopedLink } from "@/components/ScopedLink";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { metalRatesApi } from "@/lib/apiClient";
import { periodLabel, totals } from "@/lib/analytics";
import { initialUsers, notificationsData, stockRecords } from "@/lib/dashboardData";
import { formatCompact, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { useRole } from "@/lib/session";
import { useStoreSettings } from "@/lib/useStoreSettings";
import goldRates from "@store/data/gold-rates.json";

export function OverviewHeaderAndCards() {
  const role = useRole();
  const storeSettings = useStoreSettings();
  const isAdmin = role.id === "admin";

  const [rates, setRates] = useState({
    city: storeSettings.city || goldRates.city,
    gold24kPer10g: goldRates.gold24kPer10g,
    gold18kPer10g: goldRates.gold18kPer10g,
    gold14kPer10g: goldRates.gold14kPer10g,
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
          gold24kPer10g: g24 > 0 ? g24 : prev.gold24kPer10g,
          gold18kPer10g: g18 > 0 ? g18 : prev.gold18kPer10g,
          gold14kPer10g: g14 > 0 ? g14 : prev.gold14kPer10g,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const lowStockCount = stockRecords.filter((item) => item.quantity <= item.reorderLevel).length;
  const activeStaff = initialUsers.filter((user) => user.role !== "customer" && user.status === "Active").length;
  const unreadAlerts = notificationsData.filter((item) => item.unread).length;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={`${storeSettings.brandName} · ${storeSettings.city} operations & storefront · ${periodLabel}`}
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
            {storeSettings.city || rates.city} Gold Board
          </span>
          <span>
            24K: <strong className="text-white">{formatPrice(rates.gold24kPer10g)}</strong>/10g
          </span>
          <span>
            18K: <strong className="text-white">{formatPrice(rates.gold18kPer10g)}</strong>/10g
          </span>
          <span>
            14K: <strong className="text-white">{formatPrice(rates.gold14kPer10g)}</strong>/10g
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
        <StatCard label="Revenue" value={formatCompact(totals.revenue)} change={totals.revenueChange} hint="vs previous month" />
        <StatCard label="Orders" value={formatNumber(totals.orders)} change={totals.ordersChange} hint="vs previous month" />
        <StatCard
          label="Average order"
          value={formatCompact(totals.averageOrder)}
          change={totals.averageOrderChange}
          hint="vs previous month"
        />
        <StatCard
          label="Conversion rate"
          value={formatPercent(totals.conversion, 2)}
          change={totals.conversionChange}
          hint="vs previous month"
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <ScopedLink
          href={isAdmin ? "/all-users" : "/customers"}
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">
              {isAdmin ? "Admins & Managers" : "Customers"}
            </p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">
              {isAdmin ? `${activeStaff} active` : "Manage buyers"}
            </p>
          </div>
          <Badge tone="gold">{isAdmin ? "Users" : "Directory"}</Badge>
        </ScopedLink>

        <ScopedLink
          href="/low-stock-alerts"
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">Low Stock Vault</p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">{lowStockCount} designs</p>
          </div>
          <Badge tone="amber">Action</Badge>
        </ScopedLink>

        <ScopedLink
          href="/notifications"
          className="card flex flex-col justify-between gap-2 transition-colors hover:border-primary sm:flex-row sm:items-center"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted uppercase sm:text-xs">Unread Alerts</p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">{unreadAlerts} alerts</p>
          </div>
          <Badge tone="red">Inbox</Badge>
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
              {isAdmin ? "3 Lucknow" : "Daily reports"}
            </p>
          </div>
          <Badge tone="green">Live</Badge>
        </ScopedLink>
      </div>
    </>
  );
}
