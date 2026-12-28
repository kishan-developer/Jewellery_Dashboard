"use client";

import { useEffect, useState } from "react";
import { AreaChart, BarList, ColumnChart, DonutChart } from "@/components/charts";
import { OrdersTable } from "@/components/OrdersTable";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { categorySales, cities, funnel, monthly, orders, periodLabel, productSales, totals, trafficSources } from "@/lib/analytics";
import { analyticsApi, auditApi, notificationsApi, ordersApi, useAuthSession } from "@/lib/apiClient";
import { auditLogsData, branchesData, notificationsData } from "@/lib/dashboardData";
import { formatCompact, formatNumber, formatPercent, formatPrice } from "@/lib/format";

export function BusinessAnalyticsView() {
  const auth = useAuthSession();
  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [liveOverview, setLiveOverview] = useState<{ revenue?: number; activeBranches?: number } | null>(null);

  useEffect(() => {
    if (!auth) return;
    analyticsApi
      .overview()
      .then((res) => {
        const rev = Number((res.sales as Record<string, unknown> | undefined)?.totalRevenue ?? 0);
        const brs = Number((res.counts as Record<string, unknown> | undefined)?.branches ?? 0);
        if (rev > 0 || brs > 0) setLiveOverview({ revenue: rev || undefined, activeBranches: brs || undefined });
      })
      .catch(() => {});
  }, [auth]);

  const series = range === "6m" ? monthly.slice(-6) : monthly;
  const grossRev = liveOverview?.revenue ?? totals.revenue;
  const activeBranchCount = liveOverview?.activeBranches ?? branchesData.length;
  const branchRevenue = [
    { label: "Hazratganj Flagship", value: Math.round(grossRev * 0.48), note: "48% share" },
    { label: "Gomti Nagar Showroom", value: Math.round(grossRev * 0.32), note: "32% share" },
    { label: "Online Storefront", value: Math.round(grossRev * 0.12), note: "12% share" },
    { label: "Aminabad Heritage", value: Math.round(grossRev * 0.08), note: "8% share" },
  ];

  return (
    <>
      <PageHeader
        title="Business Analytics"
        subtitle={`Multi-branch revenue, conversion & category intelligence · ${periodLabel}`}
        actions={
          <div className="inline-flex rounded-xl border border-line bg-white p-1 text-xs">
            {(["6m", "12m"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  range === key ? "bg-primary text-white" : "text-muted hover:text-ink"
                }`}
              >
                {key === "6m" ? "Last 6 Months" : "Full 12 Months"}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Gross Revenue" value={formatCompact(grossRev)} change={totals.revenueChange} hint="vs prior month" />
        <StatCard label="Total Sessions" value={formatNumber(totals.sessions)} change={0.11} hint="storefront traffic" />
        <StatCard label="Avg. Ticket Size" value={formatPrice(Math.round(totals.averageOrder))} change={totals.averageOrderChange} hint="per paid invoice" />
        <StatCard label="Active Branches" value={`${activeBranchCount}`} hint="Lucknow showrooms & vault" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Revenue Trajectory" subtitle={`Showing ${range === "6m" ? "last 6" : "last 12"} months`} className="xl:col-span-2">
          <AreaChart data={series.map((m) => ({ label: m.label, value: m.revenue }))} format={formatCompact} />
        </Card>
        <Card title="Branch Performance" subtitle="Revenue split by channel">
          <BarList data={branchRevenue} format={formatCompact} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Order Volume" subtitle="Paid orders per month">
          <ColumnChart data={series.map((m) => ({ label: m.label, value: m.orders }))} format={formatNumber} />
        </Card>
        <Card title="Category Share" subtitle="By gross sales">
          <DonutChart data={categorySales} format={formatCompact} centerLabel="Sales" />
        </Card>
        <Card title="Top Cities" subtitle="Online buyers">
          <BarList data={cities.slice(0, 5)} format={formatCompact} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card title="Conversion Funnel" subtitle="Landing to completed checkout">
          <BarList
            data={funnel.map((step) => ({ ...step, note: formatPercent(step.value / funnel[0].value) }))}
            format={formatNumber}
          />
        </Card>
        <Card title="Acquisition Channels" subtitle="Share of sessions">
          <BarList data={trafficSources} format={(v) => `${v}%`} />
        </Card>
      </div>
    </>
  );
}

export function DailySalesOverviewView() {
  const auth = useAuthSession();
  const [liveOrders, setLiveOrders] = useState<Record<string, unknown>[] | null>(null);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    ordersApi
      .list("?limit=100")
      .then((res) => {
        if (active) setLiveOrders(Array.isArray(res.items) ? res.items : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const todaysOrders = orders.slice(0, 8);
  const usingLive = Boolean(auth && liveOrders && liveOrders.length > 0);
  const liveActive = (liveOrders ?? []).filter((o) => o.status !== "Cancelled" && o.status !== "Returned");
  const todaysTotal = usingLive
    ? liveActive.slice(0, 12).reduce((sum, o) => sum + Number(o.grandTotal ?? 0), 0)
    : todaysOrders.reduce((acc, o) => acc + o.total, 0);

  const totalGoldGrams = usingLive
    ? liveActive.slice(0, 12).reduce((sum, o) => {
        const lines = Array.isArray(o.lines) ? (o.lines as Record<string, unknown>[]) : [];
        return sum + lines.reduce((ls, l) => ls + Number(l.netWeight ?? 0) * Number(l.quantity ?? 1), 0);
      }, 0)
    : 68.4;

  const liveTopItems = (() => {
    if (!usingLive) {
      return productSales.slice(0, 5).map((item) => ({
        label: item.product.name,
        value: item.revenue,
        note: `${item.units} pcs`,
      }));
    }
    const tally = new Map<string, { value: number; units: number }>();
    for (const o of liveActive) {
      const lines = Array.isArray(o.lines) ? (o.lines as Record<string, unknown>[]) : [];
      for (const l of lines) {
        const label = String(l.name ?? "Jewellery");
        const prev = tally.get(label) ?? { value: 0, units: 0 };
        tally.set(label, {
          value: prev.value + Number(l.lineTotal ?? 0),
          units: prev.units + Number(l.quantity ?? 1),
        });
      }
    }
    return [...tally.entries()]
      .sort(([, a], [, b]) => b.value - a.value)
      .slice(0, 5)
      .map(([label, stat]) => ({ label, value: stat.value, note: `${stat.units} pcs` }));
  })();

  const invoiceCount = usingLive ? liveActive.slice(0, 12).length : todaysOrders.length;
  const paidCount = usingLive
    ? liveActive.filter((o) => o.paymentStatus === "Paid").length
    : 14;
  const convRate = usingLive && liveOrders && liveOrders.length > 0
    ? `${Math.round((paidCount / liveOrders.length) * 100)}%`
    : "64%";

  return (
    <>
      <PageHeader
        title="Daily Sales Overview"
        subtitle={usingLive ? "Live storefront & showroom orders synced from MongoDB" : "Today's counter invoices, online orders & top moving designs"}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Recent Billing" value={formatPrice(todaysTotal)} change={0.084} hint="active orders" />
        <StatCard label="Invoices Closed" value={`${invoiceCount}`} hint="showroom + online" />
        <StatCard label="Metal Weight Sold" value={`${Math.round(totalGoldGrams * 100) / 100} g`} hint="hallmarked weight" />
        <StatCard label="Paid Settlement Rate" value={convRate} hint={usingLive ? `${paidCount} paid orders` : "14 of 22 enquiries"} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h2 className="card-title mb-3">Recent Orders</h2>
          <OrdersTable orders={todaysOrders} />
        </section>
        <Card title="Fastest Moving Pieces" subtitle="Units sold">
          <BarList data={liveTopItems} format={formatCompact} />
        </Card>
      </div>
    </>
  );
}

export function NotificationsView() {
  const auth = useAuthSession();
  const [items, setItems] = useState(notificationsData.map((n) => ({ _id: "", ...n })));
  const [filter, setFilter] = useState<"all" | "unread">("all");

  useEffect(() => {
    if (!auth) return;
    notificationsApi
      .list()
      .then((res) => {
        if (res.items?.length) {
          setItems(
            res.items.map((n) => ({
              _id: String(n._id ?? ""),
              id: String(n._id ?? ""),
              title: String(n.title ?? ""),
              detail: String(n.detail ?? ""),
              time: String(n.createdAt ?? "").slice(0, 16).replace("T", " "),
              category: String(n.category ?? "System"),
              unread: !n.read,
            })),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const unreadCount = items.filter((i) => i.unread).length;
  const visible = filter === "unread" ? items.filter((i) => i.unread) : items;

  const markAllRead = async () => {
    if (auth) {
      try {
        await notificationsApi.markAllRead();
      } catch {}
    }
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
  };
  const toggleRead = async (id: string) => {
    const target = items.find((i) => i.id === id);
    if (auth && target?._id) {
      try {
        await notificationsApi.setRead(target._id, target.unread);
      } catch {}
    }
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, unread: !item.unread } : item)));
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={`${unreadCount} unread operational alerts across inventory, rates, and billing`}
        badge={`${unreadCount} unread`}
        actions={
          <button
            type="button"
            onClick={markAllRead}
            className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary hover:text-primary-dark"
          >
            Mark all as read
          </button>
        }
      />

      <div className="mb-4 flex gap-2">
        {(["all", "unread"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
              filter === tab ? "bg-primary text-white" : "border border-line bg-white text-muted hover:text-ink"
            }`}
          >
            {tab} ({tab === "all" ? items.length : unreadCount})
          </button>
        ))}
      </div>

      <section className="card divide-y divide-line p-0">
        {visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">You&apos;re all caught up — no unread alerts.</p>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-start justify-between gap-4 p-5 transition-colors ${
                item.unread ? "bg-tint/35" : "bg-white"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {item.unread && <span className="h-2 w-2 rounded-full bg-primary" />}
                  <h3 className="text-sm font-semibold">{item.title}</h3>
                  <Badge tone={item.category === "Inventory" ? "amber" : item.category === "Sales" ? "green" : "gold"}>
                    {item.category}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted">{item.detail}</p>
                <p className="mt-1.5 text-xs text-muted">{item.time}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleRead(item.id)}
                className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-muted hover:border-primary hover:text-ink"
              >
                {item.unread ? "Mark read" : "Mark unread"}
              </button>
            </div>
          ))
        )}
      </section>
    </>
  );
}

export function ActivityLogsView() {
  const auth = useAuthSession();
  const [logs, setLogs] = useState(auditLogsData);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");

  useEffect(() => {
    if (!auth) return;
    auditApi
      .list()
      .then((res) => {
        if (res.items?.length) {
          setLogs(
            res.items.map((l) => {
              const actor = (l.actor as Record<string, unknown> | null) ?? {};
              return {
                id: String(l._id ?? "").slice(-6).toUpperCase(),
                timestamp: String(l.createdAt ?? "").slice(0, 16).replace("T", " "),
                actor: String(actor.name ?? actor.email ?? "System"),
                role: "Staff",
                action: String(l.action ?? ""),
                target: `${String(l.entity ?? "")}${l.entityId ? ` #${String(l.entityId).slice(-5)}` : ""}`,
                ip: "API",
              };
            }),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const rolesList = ["All", ...new Set(logs.map((l) => l.role))];

  const filtered = logs.filter((log) => {
    const matchesRole = roleFilter === "All" || log.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      log.actor.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.target.toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });

  return (
    <>
      <PageHeader title="Activity Logs" subtitle="Immutable audit trail for rate updates, vault transfers, and user actions" />

      <section className="card">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, or target..."
            className="h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary sm:min-w-60 sm:flex-1"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
          >
            {rolesList.map((r) => (
              <option key={r} value={r}>
                Role: {r}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Log ID</th>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Action</th>
                <th>Target</th>
                <th>IP Address</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((log) => (
                <tr key={log.id}>
                  <td className="font-mono text-xs text-muted">{log.id}</td>
                  <td className="text-muted">{log.timestamp}</td>
                  <td className="font-semibold">{log.actor}</td>
                  <td>
                    <Badge tone="gold">{log.role}</Badge>
                  </td>
                  <td className="font-mono text-xs text-primary-dark">{log.action}</td>
                  <td>{log.target}</td>
                  <td className="font-mono text-xs text-muted">{log.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
