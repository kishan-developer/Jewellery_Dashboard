"use client";

import { useEffect, useState } from "react";
import { AreaChart, BarList, ColumnChart, DonutChart } from "@/components/charts";
import { type LiveOverviewPayload } from "@/components/OverviewHeaderAndCards";
import { OrdersTable } from "@/components/OrdersTable";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { analyticsApi, auditApi, notificationsApi, ordersApi, useAuthSession } from "@/lib/apiClient";
import { formatCompact, formatNumber, formatPrice } from "@/lib/format";

export function BusinessAnalyticsView() {
  const auth = useAuthSession();
  const [range, setRange] = useState<"6m" | "12m">("12m");
  const [overview, setOverview] = useState<LiveOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return analyticsApi.overview();
      })
      .then((res) => {
        if (active && res) setOverview(res as unknown as LiveOverviewPayload);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auth]);

  const rawMonthly = overview?.monthly ?? [];
  const series = range === "6m" ? rawMonthly.slice(-6) : rawMonthly;
  const grossRev = overview?.totals?.revenue ?? 0;
  const totalOrders = overview?.totals?.orders ?? 0;
  const avgOrder = overview?.totals?.averageOrder ?? 0;
  const activeBranchCount = overview?.operations?.activeBranches ?? 0;

  return (
    <>
      <PageHeader
        title="Business Analytics"
        subtitle="Real-time revenue, category split, city demand & order intelligence from MongoDB"
        badge={loading ? "Syncing…" : "Live MongoDB"}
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
        <StatCard label="Gross Revenue" value={formatCompact(grossRev)} hint="from paid &amp; successful orders" />
        <StatCard label="Paid Orders" value={formatNumber(totalOrders)} hint={`${overview?.totals?.allOrdersCount ?? 0} total recorded`} />
        <StatCard label="Avg. Ticket Size" value={formatPrice(Math.round(avgOrder))} hint="per active order" />
        <StatCard label="Active Branches" value={`${activeBranchCount}`} hint="configured showrooms & vaults" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Revenue Trajectory" subtitle={`Showing ${range === "6m" ? "last 6" : "last 12"} active months`} className="xl:col-span-2">
          <AreaChart data={series.map((m) => ({ label: m.month, value: m.revenue }))} format={formatCompact} />
        </Card>
        <Card title="Top Products" subtitle="Highest revenue pieces">
          <BarList
            data={(overview?.topProducts ?? []).map((p) => ({
              label: p.name,
              value: p.revenue,
              note: `${p.units} sold`,
            }))}
            format={formatCompact}
          />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Order Volume" subtitle="Paid orders per month">
          <ColumnChart data={series.map((m) => ({ label: m.month, value: m.orders }))} format={formatNumber} />
        </Card>
        <Card title="Category Share" subtitle="By gross sales">
          <DonutChart data={overview?.byCategory ?? []} format={formatCompact} centerLabel="Sales" />
        </Card>
        <Card title="Top Cities" subtitle="Online & showroom buyers">
          <BarList
            data={(overview?.byCity ?? []).map((c) => ({
              label: c.label,
              value: c.value,
              note: c.orders ? `${c.orders} orders` : undefined,
            }))}
            format={formatCompact}
          />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card title="Order Status Breakdown" subtitle="Lifecycle across all orders">
          <BarList
            data={(overview?.byStatus ?? []).map((s) => ({
              label: s.label,
              value: s.value,
              note: s.revenue ? formatCompact(s.revenue) : undefined,
            }))}
            format={formatNumber}
          />
        </Card>
        <Card title="Payment Methods" subtitle="Revenue split by tender type">
          <BarList
            data={(overview?.byPaymentMethod ?? []).map((p) => ({
              label: p.label,
              value: p.value,
              note: p.orders ? `${p.orders} orders` : undefined,
            }))}
            format={formatCompact}
          />
        </Card>
      </div>
    </>
  );
}

export function DailySalesOverviewView() {
  const auth = useAuthSession();
  const [liveOrders, setLiveOrders] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return ordersApi.list("?limit=100");
      })
      .then((res) => {
        if (active) setLiveOrders(Array.isArray(res.items) ? res.items : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auth]);

  const liveActive = liveOrders.filter(
    (o) => o.status !== "Cancelled" && o.status !== "Returned" && o.paymentStatus === "Paid",
  );
  const failedOrUnpaidOrders = liveOrders.filter(
    (o) =>
      o.paymentStatus === "Failed" ||
      (o.paymentStatus === "Pending" && o.status !== "Cancelled" && o.status !== "Returned"),
  );
  const todaysTotal = liveActive.slice(0, 12).reduce((sum, o) => sum + Number(o.grandTotal ?? 0), 0);

  const totalGoldGrams = liveActive.slice(0, 12).reduce((sum, o) => {
    const lines = Array.isArray(o.lines) ? (o.lines as Record<string, unknown>[]) : [];
    return sum + lines.reduce((ls, l) => ls + Number(l.netWeight ?? 0) * Number(l.quantity ?? 1), 0);
  }, 0);

  const liveTopItems = (() => {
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

  const invoiceCount = liveActive.slice(0, 12).length;
  const paidCount = liveActive.filter((o) => o.paymentStatus === "Paid").length;
  const convRate = liveOrders.length > 0 ? `${Math.round((paidCount / liveOrders.length) * 100)}%` : "0%";

  return (
    <>
      <PageHeader
        title="Daily Sales Overview"
        subtitle="Live storefront & showroom orders synced from MongoDB"
        badge={loading ? "Syncing…" : `${liveOrders.length} orders`}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Recent Billing (Paid)" value={formatPrice(todaysTotal)} hint="paid successful orders" />
        <StatCard label="Invoices Closed" value={`${invoiceCount}`} hint="paid orders only" />
        <StatCard label="Metal Weight Sold" value={`${Math.round(totalGoldGrams * 100) / 100} g`} hint="hallmarked weight" />
        <StatCard label="Failed / Unpaid" value={`${failedOrUnpaidOrders.length}`} hint={`${convRate} paid settlement rate`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <h2 className="card-title mb-3">Recent Orders</h2>
          <OrdersTable limit={8} />
        </section>
        <Card title="Fastest Moving Pieces" subtitle="Paid units sold">
          <BarList data={liveTopItems} format={formatCompact} />
        </Card>
      </div>

      {failedOrUnpaidOrders.length > 0 && (
        <section className="card mt-4 border-rose-200/80">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="card-title">Payment Failed / Unpaid Orders</h2>
              <p className="text-xs text-muted">Excluded from Total Revenue until payment succeeds</p>
            </div>
            <Badge tone="red">{failedOrUnpaidOrders.length} orders</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {failedOrUnpaidOrders.map((o) => (
                  <tr key={String(o._id ?? o.invoiceNumber)}>
                    <td className="font-mono text-xs font-semibold text-rose-700">
                      {String(o.invoiceNumber ?? o._id ?? "")}
                    </td>
                    <td className="text-xs text-muted">{String(o.createdAt ?? "").slice(0, 10)}</td>
                    <td className="text-xs font-medium">{String(o.customerName ?? "Customer")}</td>
                    <td>
                      <Badge tone={o.paymentStatus === "Failed" ? "red" : "amber"}>
                        {String(o.paymentMethod ?? "Razorpay")} · {String(o.paymentStatus ?? "Pending")}
                      </Badge>
                    </td>
                    <td className="text-xs text-muted">{String(o.status ?? "Processing")}</td>
                    <td className="text-right font-semibold">{formatPrice(Number(o.grandTotal ?? 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

type NotificationRow = {
  _id: string;
  id: string;
  title: string;
  detail: string;
  time: string;
  category: string;
  unread: boolean;
};

export function NotificationsView() {
  const auth = useAuthSession();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return notificationsApi.list();
      })
      .then((res) => {
        if (!active) return;
        const raw = Array.isArray(res.items) ? res.items : [];
        setItems(
          raw.map((n) => ({
            _id: String(n._id ?? ""),
            id: String(n._id ?? ""),
            title: String(n.title ?? ""),
            detail: String(n.detail ?? ""),
            time: String(n.createdAt ?? "").slice(0, 16).replace("T", " "),
            category: String(n.category ?? "System"),
            unread: !n.read && n.unread !== false,
          })),
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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
        badge={loading ? "Loading…" : `${unreadCount} unread`}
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
          <p className="p-8 text-center text-sm text-muted">
            {loading ? "Loading notifications from MongoDB…" : "You're all caught up — no operational alerts."}
          </p>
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

type AuditLogRow = {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  ip: string;
};

export function ActivityLogsView() {
  const auth = useAuthSession();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return auditApi.list();
      })
      .then((res) => {
        if (!active) return;
        const raw = Array.isArray(res.items) ? res.items : [];
        setLogs(
          raw.map((l) => {
            const actor = (l.actor as Record<string, unknown> | null) ?? {};
            const actorRole = actor.role && typeof actor.role === "object" ? (actor.role as Record<string, unknown>) : null;
            return {
              id: String(l._id ?? "").slice(-6).toUpperCase(),
              timestamp: String(l.createdAt ?? "").slice(0, 16).replace("T", " "),
              actor: String(actor.name ?? actor.email ?? "System"),
              role: String(actorRole?.label ?? actorRole?.name ?? "Staff"),
              action: String(l.action ?? ""),
              target: `${String(l.entity ?? "")}${l.entityId ? ` #${String(l.entityId).slice(-5)}` : ""}`,
              ip: String(l.ip ?? "API"),
            };
          }),
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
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
      <PageHeader
        title="Activity Logs"
        subtitle="Immutable audit trail for rate updates, vault transfers, and user actions"
        badge={loading ? "Loading…" : `${logs.length} logs`}
      />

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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-muted">
                    {loading ? "Loading activity logs from MongoDB…" : "No audit logs recorded yet."}
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
