"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { WeightInput } from "@/components/product-builder/WeightInput";
import { orders as fallbackOrders } from "@/lib/analytics";
import { ordersApi, procurementApi, useAuthSession, workshopApi } from "@/lib/apiClient";
import {
  exchangeRequestsData,
  purchaseOrdersData,
  repairOrdersData,
  suppliersData,
} from "@/lib/dashboardData";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { sanitizeWeightFloat } from "@/lib/jewelleryCosting";
import initialGoldRates from "@store/data/gold-rates.json";

function escapeCsvCell(val: string | number | undefined): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number | undefined)[][]) {
  const csv = [headers.join(","), ...rows.map((r) => r.map(escapeCsvCell).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ============================================================================
 * 1. SALES RETURNS & CANCELLATIONS
 * ========================================================================== */

type ReturnLineItem = {
  name: string;
  sku: string;
  purity: string;
  netWeight: number;
  quantity: number;
  lineTotal: number;
};

type ReturnOrderRow = {
  _id: string;
  id: string;
  date: string;
  customer: string;
  phone?: string;
  city: string;
  paymentMethod: string;
  paymentStatus: "Paid" | "Pending" | "Refunded";
  status: "Returned" | "Cancelled";
  note?: string;
  subtotal: number;
  gstTotal: number;
  total: number;
  lines: ReturnLineItem[];
  isDatabaseBacked: boolean;
};

function mapReturnOrder(raw: Record<string, unknown>): ReturnOrderRow {
  const rawLines = Array.isArray(raw.lines)
    ? (raw.lines as Record<string, unknown>[])
    : Array.isArray(raw.items)
      ? (raw.items as Record<string, unknown>[])
      : [];
  const grandTotal = Math.round(Number(raw.grandTotal ?? raw.total ?? 0));
  const gstTotal = Math.round(Number(raw.gstTotal ?? Math.round((grandTotal * 3) / 103)));
  return {
    _id: String(raw._id ?? raw.id ?? ""),
    id: String(raw.invoiceNumber ?? raw.orderNumber ?? raw._id ?? ""),
    date: String(raw.createdAt ?? "").slice(0, 10),
    customer: String(raw.customerName ?? "Customer"),
    phone: raw.customerPhone ? String(raw.customerPhone) : undefined,
    city: String(raw.customerCity ?? "Lucknow"),
    paymentMethod: String(raw.paymentMethod ?? "Razorpay"),
    paymentStatus: (["Paid", "Pending", "Refunded"].includes(String(raw.paymentStatus))
      ? String(raw.paymentStatus)
      : "Refunded") as "Paid" | "Pending" | "Refunded",
    status: raw.status === "Cancelled" ? "Cancelled" : "Returned",
    note: raw.note ? String(raw.note) : undefined,
    subtotal: Math.round(Number(raw.subtotal ?? Math.max(0, grandTotal - gstTotal))),
    gstTotal,
    total: grandTotal,
    lines: rawLines.map((l) => ({
      name: String(l.name ?? "Jewellery Item"),
      sku: String(l.sku ?? "—"),
      purity: String(l.purity ?? "22K"),
      netWeight: Number(l.netWeight ?? 0),
      quantity: Math.max(1, Math.round(Number(l.quantity ?? 1))),
      lineTotal: Math.round(Number(l.lineTotal ?? l.unitTotal ?? 0)),
    })),
    isDatabaseBacked: true,
  };
}

function getFallbackReturns(): ReturnOrderRow[] {
  return fallbackOrders
    .filter((o) => o.status === "Returned" || o.status === "Cancelled")
    .slice(0, 20)
    .map((o) => {
      const gst = Math.round((o.total * 3) / 103);
      return {
        _id: o.id,
        id: o.id,
        date: o.date,
        customer: o.customer.name,
        city: o.customer.city,
        paymentMethod: "Razorpay",
        paymentStatus: "Refunded",
        status: o.status === "Cancelled" ? "Cancelled" : "Returned",
        subtotal: o.total - gst,
        gstTotal: gst,
        total: o.total,
        lines: o.lines.map((l) => ({
          name: l.product.name,
          sku: l.product.sku || l.product.id.toUpperCase(),
          purity: l.product.metal || "22K",
          netWeight: l.product.weightGrams ?? 5.0,
          quantity: l.quantity,
          lineTotal: l.product.price * l.quantity,
        })),
        isDatabaseBacked: false,
      };
    });
}

export function SalesReturnsView() {
  const auth = useAuthSession();
  const [rows, setRows] = useState<ReturnOrderRow[]>(() => getFallbackReturns());
  const [eligibleOrders, setEligibleOrders] = useState<
    { _id: string; invoiceNumber: string; customerName: string; status: string; grandTotal: number }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Filters
  const [statusTab, setStatusTab] = useState<"all" | "Returned" | "Cancelled">("all");
  const [paymentTab, setPaymentTab] = useState<"all" | "Refunded" | "Paid" | "Pending">("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Inspect / Update Modal
  const [selected, setSelected] = useState<ReturnOrderRow | null>(null);
  const [editPaymentStatus, setEditPaymentStatus] = useState<"Paid" | "Pending" | "Refunded">("Refunded");
  const [editNote, setEditNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Log Return Modal
  const [showLogReturn, setShowLogReturn] = useState(false);
  const [targetOrderId, setTargetOrderId] = useState("");
  const [targetAction, setTargetAction] = useState<"Returned" | "Cancelled">("Returned");
  const [targetReason, setTargetReason] = useState("");

  const fetchReturns = useCallback(async () => {
    if (!auth) {
      setRows(getFallbackReturns());
      return;
    }
    setLoading(true);
    try {
      const res = await ordersApi.list("?limit=100");
      const all = Array.isArray(res.items) ? res.items : [];
      const closed = all.filter((o) => o.status === "Returned" || o.status === "Cancelled");
      const open = all
        .filter((o) => o.status === "Processing" || o.status === "Shipped" || o.status === "Delivered")
        .map((o) => ({
          _id: String(o._id ?? ""),
          invoiceNumber: String(o.invoiceNumber ?? o._id),
          customerName: String(o.customerName ?? "Customer"),
          status: String(o.status ?? "Delivered"),
          grandTotal: Math.round(Number(o.grandTotal ?? 0)),
        }))
        .filter((o) => o._id);

      setRows(closed.map(mapReturnOrder));
      setEligibleOrders(open);
      if (open.length > 0 && !targetOrderId) {
        setTargetOrderId(open[0]._id);
      }
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load sales returns.",
      });
    } finally {
      setLoading(false);
    }
  }, [auth, targetOrderId]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    ordersApi
      .list("?limit=100")
      .then((res) => {
        if (!active) return;
        const all = Array.isArray(res.items) ? res.items : [];
        const closed = all.filter((o) => o.status === "Returned" || o.status === "Cancelled");
        const open = all
          .filter((o) => o.status === "Processing" || o.status === "Shipped" || o.status === "Delivered")
          .map((o) => ({
            _id: String(o._id ?? ""),
            invoiceNumber: String(o.invoiceNumber ?? o._id),
            customerName: String(o.customerName ?? "Customer"),
            status: String(o.status ?? "Delivered"),
            grandTotal: Math.round(Number(o.grandTotal ?? 0)),
          }))
          .filter((o) => o._id);
        setRows(closed.map(mapReturnOrder));
        setEligibleOrders(open);
        if (open.length > 0) setTargetOrderId(open[0]._id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const openModal = (row: ReturnOrderRow) => {
    setSelected(row);
    setEditPaymentStatus(row.paymentStatus);
    setEditNote(row.note ?? "");
  };

  const handleSaveReturnUpdate = async () => {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    try {
      let nextRow: ReturnOrderRow = {
        ...selected,
        paymentStatus: editPaymentStatus,
        note: editNote.trim() || undefined,
      };
      if (auth && selected.isDatabaseBacked) {
        const res = await ordersApi.updateStatus(selected._id, {
          status: selected.status,
          paymentStatus: editPaymentStatus,
          ...(editNote.trim() ? { note: editNote.trim() } : { note: "" }),
        });
        nextRow = mapReturnOrder(res);
      }
      setRows((prev) => prev.map((r) => (r._id === nextRow._id ? nextRow : r)));
      setSelected(nextRow);
      setNotice({ tone: "success", text: `Updated refund & inspection details for ${nextRow.id}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update return record.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderId || !auth) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await ordersApi.updateStatus(targetOrderId, {
        status: targetAction,
        paymentStatus: "Refunded",
        ...(targetReason.trim() ? { note: targetReason.trim() } : {}),
      });
      const mapped = mapReturnOrder(res);
      setRows((prev) => [mapped, ...prev.filter((r) => r._id !== mapped._id)]);
      setEligibleOrders((prev) => prev.filter((o) => o._id !== targetOrderId));
      setShowLogReturn(false);
      setTargetReason("");
      setNotice({
        tone: "success",
        text: `Marked order ${mapped.id} as ${mapped.status} and restored assigned warehouse stock.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Cannot move selected order to Return/Cancel.",
      });
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusTab !== "all" && r.status !== statusTab) return false;
      if (paymentTab !== "all" && r.paymentStatus !== paymentTab) return false;
      if (dateFrom && r.date < dateFrom) return false;
      if (dateTo && r.date > dateTo) return false;
      if (q) {
        const hit =
          r.id.toLowerCase().includes(q) ||
          r.customer.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          (r.phone ?? "").toLowerCase().includes(q) ||
          r.lines.some((l) => l.name.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [dateFrom, dateTo, paymentTab, rows, search, statusTab]);

  const returnedCount = rows.filter((r) => r.status === "Returned").length;
  const cancelledCount = rows.filter((r) => r.status === "Cancelled").length;
  const totalRefundVal = rows.reduce((s, r) => s + r.total, 0);
  const refundedSum = rows.filter((r) => r.paymentStatus === "Refunded").reduce((s, r) => s + r.total, 0);

  return (
    <>
      <PageHeader
        title="Sales Returns & Cancellations"
        subtitle="15-day return inspections, BIS HUID verification, stock restoration & refund settlement"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `sales-returns-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Order", "Date", "Customer", "City", "Items", "Status", "Payment Status", "Refund Total"],
                  filtered.map((r) => [
                    r.id,
                    r.date,
                    r.customer,
                    r.city,
                    r.lines.map((l) => `${l.name} x${l.quantity}`).join(" | "),
                    r.status,
                    r.paymentStatus,
                    r.total,
                  ]),
                )
              }
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void fetchReturns()}
              disabled={loading}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            {auth && eligibleOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLogReturn((v) => !v)}
                className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
              >
                + Log Return / Cancel
              </button>
            )}
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Returns & Cancels" value={formatNumber(rows.length)} hint="all closed reversals" />
        <StatCard label="Total Reversal Value" value={formatPrice(totalRefundVal)} hint={`${formatPrice(refundedSum)} refunded`} />
        <StatCard label="Returned Orders" value={formatNumber(returnedCount)} hint="post-dispatch inspections" />
        <StatCard label="Cancelled Orders" value={formatNumber(cancelledCount)} hint="pre-shipment cancellations" />
      </div>

      {showLogReturn && (
        <form onSubmit={handleLogReturnSubmit} className="card mb-4 grid gap-3 border border-[#D4AF37]/40 bg-[#FAF7F0]/50 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold text-[#6A5F51]">
            Select Active Order
            <select
              value={targetOrderId}
              onChange={(e) => setTargetOrderId(e.target.value)}
              className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
            >
              {eligibleOrders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.invoiceNumber} · {o.customerName} ({o.status}) · {formatPrice(o.grandTotal)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-[#6A5F51]">
            Action Type
            <select
              value={targetAction}
              onChange={(e) => setTargetAction(e.target.value as "Returned" | "Cancelled")}
              className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
            >
              <option value="Returned">Returned (from Shipped / Delivered)</option>
              <option value="Cancelled">Cancelled (from Processing)</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold text-[#6A5F51]">
            BIS Inspection / Return Reason
            <input
              type="text"
              value={targetReason}
              onChange={(e) => setTargetReason(e.target.value)}
              placeholder="Size mismatch, seal intact, customer request..."
              className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs text-[#0A0A0A]"
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="h-9 flex-1 rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37]"
            >
              {saving ? "Processing..." : "Confirm Reversal"}
            </button>
            <button
              type="button"
              onClick={() => setShowLogReturn(false)}
              className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs text-[#6A5F51]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="card mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "Returned", "Cancelled"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusTab(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusTab === tab
                    ? "bg-[#0A0A0A] text-[#D4AF37]"
                    : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51]"
                }`}
              >
                {tab === "all" ? `All (${rows.length})` : `${tab} (${tab === "Returned" ? returnedCount : cancelledCount})`}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted">
            Showing <strong>{filtered.length}</strong> records · Value{" "}
            <strong className="text-[#7F5416]">{formatPrice(filtered.reduce((s, r) => s + r.total, 0))}</strong>
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order #, Customer, Phone, SKU..."
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <select
            value={paymentTab}
            onChange={(e) => setPaymentTab(e.target.value as typeof paymentTab)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
          >
            <option value="all">All Payment Statuses</option>
            <option value="Refunded">Refunded</option>
            <option value="Paid">Paid (Refund Due)</option>
            <option value="Pending">Pending</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
          />
        </div>
      </section>

      <section className="card">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E5DEC9] bg-[#FCFBF7] py-10 text-center text-xs text-muted">
            No sales returns or cancelled orders match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Order / Date</th>
                  <th>Customer</th>
                  <th>Returned Items</th>
                  <th>Status</th>
                  <th>Refund Status</th>
                  <th className="text-right">Refund Amount</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr key={o._id || o.id}>
                    <td>
                      <div className="font-mono text-xs font-bold text-[#7F5416]">{o.id}</div>
                      <div className="text-[11px] text-muted">{formatDate(o.date)}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-[#0A0A0A]">{o.customer}</div>
                      <div className="text-[11px] text-muted">
                        {o.city}
                        {o.phone ? ` · ${o.phone}` : ""}
                      </div>
                    </td>
                    <td className="max-w-xs truncate text-xs text-muted">
                      {o.lines.map((l) => `${l.name}${l.quantity > 1 ? ` ×${l.quantity}` : ""}`).join(", ")}
                    </td>
                    <td>
                      <Badge tone={o.status === "Returned" ? "amber" : "red"}>{o.status}</Badge>
                    </td>
                    <td>
                      <Badge tone={o.paymentStatus === "Refunded" ? "green" : "amber"}>
                        {o.paymentMethod} · {o.paymentStatus}
                      </Badge>
                    </td>
                    <td className="text-right font-semibold text-[#0A0A0A]">{formatPrice(o.total)}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => openModal(o)}
                        className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#7F5416]">{selected.id}</p>
                <h3 className="text-base font-bold text-[#0A0A0A]">
                  {selected.customer} · {selected.status}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 overflow-x-auto rounded-xl border border-[#E5DEC9]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DFCF] bg-[#F7F4EC] text-[10px] font-semibold text-[#786D5E] uppercase">
                    <th className="px-3 py-2">Item</th>
                    <th className="px-2 py-2 text-right">Net Wt</th>
                    <th className="px-2 py-2 text-center">Qty</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]">
                  {selected.lines.map((l, idx) => (
                    <tr key={`${l.sku}-${idx}`}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#0A0A0A]">{l.name}</p>
                        <p className="font-mono text-[10px] text-muted">{l.sku} · {l.purity}</p>
                      </td>
                      <td className="px-2 py-2 text-right text-muted">{l.netWeight}g</td>
                      <td className="px-2 py-2 text-center">{l.quantity}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatPrice(l.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end gap-5 border-t border-[#E5DEC9] bg-[#FCFBF7] px-4 py-2 text-xs">
                <span>Subtotal: <strong>{formatPrice(selected.subtotal)}</strong></span>
                <span>GST: <strong>{formatPrice(selected.gstTotal)}</strong></span>
                <span className="font-bold text-[#7F5416]">Total: {formatPrice(selected.total)}</span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Refund / Payment Status
                <select
                  value={editPaymentStatus}
                  onChange={(e) => setEditPaymentStatus(e.target.value as typeof editPaymentStatus)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
                >
                  <option value="Refunded">Refunded</option>
                  <option value="Paid">Paid (Pending Refund)</option>
                  <option value="Pending">Pending</option>
                </select>
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                BIS Inspection / Refund Reference Note
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="HUID verified, Razorpay refund ID, or condition remark..."
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveReturnUpdate()}
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37]"
              >
                {saving ? "Saving..." : "Save Refund Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================================
 * 2. PURCHASE ORDERS / REQUESTS / HISTORY
 * ========================================================================== */

type PoStatus = "Requested" | "Approved" | "In Transit" | "Received" | "Cancelled";

type PoRow = {
  _id: string;
  id: string;
  kind: "order" | "request";
  date: string;
  supplier: string;
  metal: string;
  weightGrams: number;
  amount: number;
  status: PoStatus;
  notes?: string;
};

const PO_STATUSES: PoStatus[] = ["Requested", "Approved", "In Transit", "Received", "Cancelled"];

export function PurchaseOrdersView({ title = "Purchase Orders" }: { title?: string }) {
  const auth = useAuthSession();
  const isRequestPage = title.toLowerCase().includes("request");
  const isHistoryPage = title.toLowerCase().includes("history");

  const [pos, setPos] = useState<PoRow[]>(() =>
    purchaseOrdersData.map((p) => ({
      _id: "",
      id: p.id,
      kind: isRequestPage ? "request" : "order",
      date: p.date,
      supplier: p.supplier,
      metal: p.metal,
      weightGrams: 0,
      amount: p.amount,
      status: (PO_STATUSES.includes(p.status as PoStatus) ? p.status : "Approved") as PoStatus,
    })),
  );
  const [supplierNames, setSupplierNames] = useState<string[]>(() => suppliersData.map((s) => s.name));
  const [showForm, setShowForm] = useState(!isHistoryPage);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Create form
  const [supplierName, setSupplierName] = useState("");
  const [itemsDesc, setItemsDesc] = useState("");
  const [weightGrams, setWeightGrams] = useState(0);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | PoStatus>(isHistoryPage ? "Received" : "all");
  const [search, setSearch] = useState("");

  // Modal
  const [selectedPo, setSelectedPo] = useState<PoRow | null>(null);
  const [editPoStatus, setEditPoStatus] = useState<PoStatus>("Approved");
  const [editPoNotes, setEditPoNotes] = useState("");
  const [updatingPo, setUpdatingPo] = useState(false);

  const loadPurchases = useCallback(async () => {
    if (!auth) return;
    try {
      const [poRes, supRes] = await Promise.all([
        procurementApi.listPurchases(),
        procurementApi.listSuppliers().catch(() => ({ items: [] as Record<string, unknown>[] })),
      ]);
      if (supRes.items?.length) {
        setSupplierNames(supRes.items.map((s) => String(s.name ?? "")).filter(Boolean));
      }
      if (poRes.items?.length) {
        setPos(
          poRes.items.map((po) => ({
            _id: String(po._id ?? ""),
            id: String(po.poNumber ?? po._id),
            kind: po.kind === "request" ? "request" : "order",
            date: String(po.createdAt ?? "").slice(0, 10),
            supplier: String(po.supplierName ?? ""),
            metal: String(po.itemsDescription ?? ""),
            weightGrams: Number(po.weightGrams ?? 0),
            amount: Number(po.amount ?? 0),
            status: (PO_STATUSES.includes(String(po.status) as PoStatus) ? String(po.status) : "Approved") as PoStatus,
            notes: po.notes ? String(po.notes) : undefined,
          })),
        );
      }
    } catch {}
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.all([
      procurementApi.listPurchases(),
      procurementApi.listSuppliers().catch(() => ({ items: [] as Record<string, unknown>[] })),
    ])
      .then(([poRes, supRes]) => {
        if (!active) return;
        if (supRes.items?.length) {
          setSupplierNames(supRes.items.map((s) => String(s.name ?? "")).filter(Boolean));
        }
        if (poRes.items?.length) {
          setPos(
            poRes.items.map((po) => ({
              _id: String(po._id ?? ""),
              id: String(po.poNumber ?? po._id),
              kind: po.kind === "request" ? "request" : "order",
              date: String(po.createdAt ?? "").slice(0, 10),
              supplier: String(po.supplierName ?? ""),
              metal: String(po.itemsDescription ?? ""),
              weightGrams: Number(po.weightGrams ?? 0),
              amount: Number(po.amount ?? 0),
              status: (PO_STATUSES.includes(String(po.status) as PoStatus) ? String(po.status) : "Approved") as PoStatus,
              notes: po.notes ? String(po.notes) : undefined,
            })),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const addPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierName.trim() || !itemsDesc.trim()) return;
    setCreating(true);
    setNotice(null);
    const amt = Number(amount) || 0;
    const wt = sanitizeWeightFloat(weightGrams);
    let mongoId = "";
    let code = `PO-${885 + pos.length}`;

    try {
      if (auth) {
        const created = await procurementApi.createPurchase({
          kind: isRequestPage ? "request" : "order",
          supplierName: supplierName.trim(),
          itemsDescription: itemsDesc.trim(),
          weightGrams: wt,
          amount: amt,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
        mongoId = String(created._id ?? "");
        code = String(created.poNumber ?? code);
      }
      setPos((prev) => [
        {
          _id: mongoId,
          id: code,
          kind: isRequestPage ? "request" : "order",
          date: new Date().toISOString().slice(0, 10),
          supplier: supplierName.trim(),
          metal: itemsDesc.trim(),
          weightGrams: wt,
          amount: amt,
          status: isRequestPage ? "Requested" : "Approved",
          notes: notes.trim() || undefined,
        },
        ...prev,
      ]);
      setSupplierName("");
      setItemsDesc("");
      setWeightGrams(0);
      setAmount("");
      setNotes("");
      setNotice({ tone: "success", text: `Created ${code} for ${supplierName.trim()}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not create purchase entry.",
      });
    } finally {
      setCreating(false);
    }
  };

  const updatePoStatus = async (row: PoRow, nextStatus: PoStatus, nextNotes?: string) => {
    setUpdatingPo(true);
    setNotice(null);
    try {
      if (auth && row._id) {
        await procurementApi.updatePurchaseStatus(row._id, {
          status: nextStatus,
          ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
        });
      }
      setPos((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? { ...r, status: nextStatus, notes: nextNotes !== undefined ? nextNotes || undefined : r.notes }
            : r,
        ),
      );
      if (selectedPo?.id === row.id) {
        setSelectedPo({
          ...row,
          status: nextStatus,
          notes: nextNotes !== undefined ? nextNotes || undefined : row.notes,
        });
      }
      setNotice({ tone: "success", text: `${row.id} moved to ${nextStatus}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to update purchase status.",
      });
    } finally {
      setUpdatingPo(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pos.filter((po) => {
      if (statusFilter !== "all" && po.status !== statusFilter) return false;
      if (q) {
        const hit =
          po.id.toLowerCase().includes(q) ||
          po.supplier.toLowerCase().includes(q) ||
          po.metal.toLowerCase().includes(q) ||
          (po.notes ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [pos, search, statusFilter]);

  const totalSpend = pos.reduce((sum, p) => sum + p.amount, 0);
  const totalWeight = Math.round(pos.reduce((sum, p) => sum + p.weightGrams, 0) * 1000) / 1000;
  const openCount = pos.filter((p) => p.status === "Requested" || p.status === "Approved" || p.status === "In Transit").length;

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Bullion & handcrafted jewellery procurement from registered karigars & bullion houses"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `purchase-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["PO Number", "Date", "Kind", "Supplier", "Items / Bullion", "Weight (g)", "Amount", "Status", "Notes"],
                  filtered.map((p) => [p.id, p.date, p.kind, p.supplier, p.metal, p.weightGrams, p.amount, p.status, p.notes]),
                )
              }
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadPurchases()}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              {showForm ? "Hide Form" : `+ Create ${isRequestPage ? "Request" : "PO"}`}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Entries" value={`${pos.length}`} hint="active & archived" />
        <StatCard label="Procurement Value" value={formatPrice(totalSpend)} hint="bullion & finished lots" />
        <StatCard label="Open / In Transit" value={`${openCount}`} hint="awaiting vault receipt" />
        <StatCard label="Logged Bullion Wt" value={`${totalWeight} g`} hint="tracked weight batches" />
      </div>

      {showForm && (
        <form onSubmit={addPurchase} className="card mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <input
              type="text"
              required
              list="po-suppliers-list"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="Supplier / Karigar name *"
              className="h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
            />
            <datalist id="po-suppliers-list">
              {supplierNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <input
            type="text"
            required
            value={itemsDesc}
            onChange={(e) => setItemsDesc(e.target.value)}
            placeholder="Bullion / ornament batch *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] lg:col-span-2"
          />
          <WeightInput
            value={weightGrams}
            onChange={setWeightGrams}
            placeholder="Weight (g)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="number"
            min={0}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹) *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery terms, purity lot ref, or assay note..."
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] sm:col-span-2 lg:col-span-5"
          />
          <button
            type="submit"
            disabled={creating}
            className="h-9 rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37]"
          >
            {creating ? "Saving..." : `+ Create ${isRequestPage ? "Request" : "PO"}`}
          </button>
        </form>
      )}

      <section className="card mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", ...PO_STATUSES] as const).map((st) => {
              const count = st === "all" ? pos.length : pos.filter((p) => p.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    statusFilter === st
                      ? "bg-[#0A0A0A] text-[#D4AF37]"
                      : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51]"
                  }`}
                >
                  {st === "all" ? `All (${count})` : `${st} (${count})`}
                </button>
              );
            })}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO #, Supplier, Items..."
            className="h-9 w-full max-w-xs rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
        </div>
      </section>

      <section className="card mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>PO Number</th>
                <th>Date</th>
                <th>Supplier</th>
                <th>Items / Bullion</th>
                <th className="text-right">Weight</th>
                <th className="text-right">Amount</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((po) => (
                <tr key={po.id}>
                  <td>
                    <div className="font-mono text-xs font-bold text-[#7F5416]">{po.id}</div>
                    <div className="text-[10px] text-muted uppercase">{po.kind}</div>
                  </td>
                  <td className="text-muted">{formatDate(po.date)}</td>
                  <td className="font-semibold text-[#0A0A0A]">{po.supplier}</td>
                  <td>
                    <div className="text-xs text-[#0A0A0A]">{po.metal}</div>
                    {po.notes && <div className="max-w-xs truncate text-[11px] text-muted">{po.notes}</div>}
                  </td>
                  <td className="text-right text-muted">{po.weightGrams > 0 ? `${po.weightGrams} g` : "—"}</td>
                  <td className="text-right font-semibold">{formatPrice(po.amount)}</td>
                  <td>
                    <Badge
                      tone={
                        po.status === "Received"
                          ? "green"
                          : po.status === "Approved" || po.status === "In Transit"
                            ? "gold"
                            : po.status === "Cancelled"
                              ? "red"
                              : "amber"
                      }
                    >
                      {po.status}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      {po.status !== "Received" && po.status !== "Cancelled" && (
                        <button
                          type="button"
                          onClick={() => void updatePoStatus(po, "Received")}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Receive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPo(po);
                          setEditPoStatus(po.status);
                          setEditPoNotes(po.notes ?? "");
                        }}
                        className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                      >
                        Manage
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedPo && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPo(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#7F5416]">{selectedPo.id}</p>
                <h3 className="text-base font-bold text-[#0A0A0A]">{selectedPo.supplier}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPo(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>
            <p className="mt-3 text-xs text-[#0A0A0A]">
              <strong>Items:</strong> {selectedPo.metal} ({formatPrice(selectedPo.amount)}
              {selectedPo.weightGrams > 0 ? ` · ${selectedPo.weightGrams} g` : ""})
            </p>
            <div className="mt-3 space-y-3">
              <label className="block text-[11px] font-semibold text-[#6A5F51]">
                PO Status
                <select
                  value={editPoStatus}
                  onChange={(e) => setEditPoStatus(e.target.value as PoStatus)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
                >
                  {PO_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-[#6A5F51]">
                Procurement / Assay Notes
                <input
                  type="text"
                  value={editPoNotes}
                  onChange={(e) => setEditPoNotes(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              <button
                type="button"
                onClick={() => setSelectedPo(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={updatingPo}
                onClick={() => void updatePoStatus(selectedPo, editPoStatus, editPoNotes)}
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37]"
              >
                {updatingPo ? "Saving..." : "Update PO"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================================
 * 3. SUPPLIER MANAGEMENT
 * ========================================================================== */

type SupplierRow = {
  _id: string;
  id: string;
  name: string;
  city: string;
  specialty: string;
  phone?: string;
  email?: string;
  gstin?: string;
  activeOrders: number;
  balance: number;
  rating: number;
  isActive: boolean;
};

export function SupplierManagementView() {
  const auth = useAuthSession();
  const [suppliers, setSuppliers] = useState<SupplierRow[]>(() =>
    suppliersData.map((s) => ({ _id: "", ...s, isActive: true })),
  );
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Add fields
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gstin, setGstin] = useState("");
  const [balance, setBalance] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"rating" | "balance" | "orders" | "name">("rating");

  // Edit modal
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadSuppliers = useCallback(async () => {
    if (!auth) return;
    try {
      const res = await procurementApi.listSuppliers();
      if (res.items?.length) {
        setSuppliers(
          res.items.map((s) => ({
            _id: String(s._id ?? ""),
            id: String(s.code ?? s._id),
            name: String(s.name ?? ""),
            city: String(s.city ?? "Lucknow"),
            specialty: String(s.specialty ?? "Gold & Jewellery"),
            phone: s.phone ? String(s.phone) : undefined,
            email: s.email ? String(s.email) : undefined,
            gstin: s.gstin ? String(s.gstin) : undefined,
            activeOrders: Number(s.activeOrders ?? 0),
            balance: Number(s.balance ?? 0),
            rating: Number(s.rating ?? 4.8),
            isActive: s.isActive !== false,
          })),
        );
      }
    } catch {}
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    procurementApi
      .listSuppliers()
      .then((res) => {
        if (!active || !res.items?.length) return;
        setSuppliers(
          res.items.map((s) => ({
            _id: String(s._id ?? ""),
            id: String(s.code ?? s._id),
            name: String(s.name ?? ""),
            city: String(s.city ?? "Lucknow"),
            specialty: String(s.specialty ?? "Gold & Jewellery"),
            phone: s.phone ? String(s.phone) : undefined,
            email: s.email ? String(s.email) : undefined,
            gstin: s.gstin ? String(s.gstin) : undefined,
            activeOrders: Number(s.activeOrders ?? 0),
            balance: Number(s.balance ?? 0),
            rating: Number(s.rating ?? 4.8),
            isActive: s.isActive !== false,
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setNotice(null);
    let mongoId = "";
    let code = `SUP-0${suppliers.length + 1}`;
    const bal = Math.max(0, Number(balance) || 0);

    try {
      if (auth) {
        const res = await procurementApi.createSupplier({
          name: name.trim(),
          city: city.trim() || "Lucknow",
          specialty: specialty.trim() || "Gold & Jewellery",
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(gstin.trim() ? { gstin: gstin.trim().toUpperCase() } : {}),
          balance: bal,
        });
        mongoId = String(res._id ?? "");
        code = String(res.code ?? code);
      }
      setSuppliers((prev) => [
        {
          _id: mongoId,
          id: code,
          name: name.trim(),
          city: city.trim() || "Lucknow",
          specialty: specialty.trim() || "Gold & Jewellery",
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          gstin: gstin.trim().toUpperCase() || undefined,
          activeOrders: 0,
          balance: bal,
          rating: 4.8,
          isActive: true,
        },
        ...prev,
      ]);
      setNotice({ tone: "success", text: `Added supplier ${name.trim()} (${code}).` });
      setName("");
      setCity("");
      setSpecialty("");
      setPhone("");
      setEmail("");
      setGstin("");
      setBalance("");
      setShowAdd(false);
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not create supplier.",
      });
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      if (auth && editing._id) {
        await procurementApi.updateSupplier(editing._id, {
          name: editing.name.trim(),
          city: editing.city.trim(),
          specialty: editing.specialty.trim(),
          ...(editing.phone ? { phone: editing.phone.trim() } : {}),
          ...(editing.email ? { email: editing.email.trim() } : {}),
          ...(editing.gstin ? { gstin: editing.gstin.trim().toUpperCase() } : {}),
          balance: Math.max(0, Number(editing.balance) || 0),
          rating: Math.max(0, Math.min(5, Number(editing.rating) || 4.8)),
          activeOrders: Math.max(0, Math.round(Number(editing.activeOrders) || 0)),
          isActive: editing.isActive,
        });
      }
      setSuppliers((prev) => prev.map((s) => (s.id === editing.id ? editing : s)));
      setEditing(null);
      setNotice({ tone: "success", text: `Updated supplier ${editing.name}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update supplier.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSupplier = async (sup: SupplierRow) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete supplier "${sup.name}"?`)) {
      return;
    }
    setNotice(null);
    try {
      if (auth && sup._id) {
        await procurementApi.deleteSupplier(sup._id);
      }
      setSuppliers((prev) => prev.filter((s) => s.id !== sup.id));
      if (editing?.id === sup.id) setEditing(null);
      setNotice({ tone: "success", text: `Removed supplier ${sup.name}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not delete supplier.",
      });
    }
  };

  const uniqueCities = useMemo(
    () => Array.from(new Set(suppliers.map((s) => s.city).filter(Boolean))).sort(),
    [suppliers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...suppliers]
      .filter((s) => {
        if (cityFilter !== "all" && s.city !== cityFilter) return false;
        if (q) {
          const hit =
            s.id.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.city.toLowerCase().includes(q) ||
            s.specialty.toLowerCase().includes(q) ||
            (s.gstin ?? "").toLowerCase().includes(q) ||
            (s.phone ?? "").toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "balance") return b.balance - a.balance;
        if (sortBy === "orders") return b.activeOrders - a.activeOrders;
        if (sortBy === "name") return a.name.localeCompare(b.name);
        return b.rating - a.rating;
      });
  }, [cityFilter, search, sortBy, suppliers]);

  const totalPayable = suppliers.reduce((s, x) => s + x.balance, 0);
  const totalOpenPos = suppliers.reduce((s, x) => s + x.activeOrders, 0);
  const avgRating =
    suppliers.length > 0 ? (suppliers.reduce((s, x) => s + x.rating, 0) / suppliers.length).toFixed(1) : "5.0";

  return (
    <>
      <PageHeader
        title="Supplier Management"
        subtitle="Registered bullion dealers, karigar workshops, GSTIN records & payable ledger"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `suppliers-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Code", "Name", "City", "Specialty", "Phone", "GSTIN", "Open POs", "Payable", "Rating"],
                  filtered.map((s) => [s.id, s.name, s.city, s.specialty, s.phone, s.gstin, s.activeOrders, s.balance, s.rating]),
                )
              }
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadSuppliers()}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              {showAdd ? "Close Form" : "+ Add Supplier"}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered Suppliers" value={`${suppliers.length}`} hint="active partners" />
        <StatCard label="Open POs" value={`${totalOpenPos}`} hint="in procurement pipeline" />
        <StatCard label="Payable Balance" value={formatPrice(totalPayable)} hint="outstanding dues" />
        <StatCard label="Average Rating" value={`${avgRating} ★`} hint="quality & delivery SLA" />
      </div>

      {showAdd && (
        <form onSubmit={addSupplier} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Supplier / Karigar name *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (e.g. Jaipur)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            placeholder="Specialty (e.g. 22K Chains)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
            placeholder="GSTIN (optional)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-xs text-[#0A0A0A]"
          />
          <input
            type="number"
            min={0}
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            placeholder="Opening Payable (₹)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <button type="submit" className="h-9 rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37]">
            + Save Supplier
          </button>
        </form>
      )}

      <section className="card mb-4 grid gap-2.5 sm:grid-cols-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Code, Name, City, Specialty, GSTIN..."
          className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
        />
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
        >
          <option value="all">All Cities</option>
          {uniqueCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A]"
        >
          <option value="rating">Sort: Highest Rating</option>
          <option value="balance">Sort: Highest Payable</option>
          <option value="orders">Sort: Most Open POs</option>
          <option value="name">Sort: Name (A–Z)</option>
        </select>
      </section>

      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Supplier &amp; Contact</th>
                <th>City</th>
                <th>Specialty</th>
                <th className="text-right">Open POs</th>
                <th className="text-right">Payable Balance</th>
                <th className="text-right">Rating</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((sup) => (
                <tr key={sup.id}>
                  <td className="font-mono text-xs font-semibold text-[#7F5416]">{sup.id}</td>
                  <td>
                    <div className="font-semibold text-[#0A0A0A]">{sup.name}</div>
                    {(sup.phone || sup.gstin) && (
                      <div className="text-[11px] text-muted">
                        {[sup.phone, sup.gstin ? `GSTIN ${sup.gstin}` : ""].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td className="text-muted">{sup.city}</td>
                  <td className="text-muted">{sup.specialty}</td>
                  <td className="text-right">{sup.activeOrders}</td>
                  <td className="text-right font-semibold">{formatPrice(sup.balance)}</td>
                  <td className="text-right">
                    <Badge tone="gold">{sup.rating.toFixed(1)} ★</Badge>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...sup })}
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setEditing(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#7F5416]">{editing.id}</p>
                <h3 className="text-base font-bold text-[#0A0A0A]">Edit Supplier</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Name
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                City
                <input
                  type="text"
                  value={editing.city}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                Specialty
                <input
                  type="text"
                  value={editing.specialty}
                  onChange={(e) => setEditing({ ...editing, specialty: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Phone
                <input
                  type="text"
                  value={editing.phone ?? ""}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                GSTIN
                <input
                  type="text"
                  value={editing.gstin ?? ""}
                  onChange={(e) => setEditing({ ...editing, gstin: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 font-mono text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Payable Balance (₹)
                <input
                  type="number"
                  min={0}
                  value={editing.balance}
                  onChange={(e) => setEditing({ ...editing, balance: Math.max(0, Number(e.target.value) || 0) })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Rating (0–5)
                <input
                  type="number"
                  min={0}
                  max={5}
                  step="0.1"
                  value={editing.rating}
                  onChange={(e) => setEditing({ ...editing, rating: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              <button
                type="button"
                onClick={() => void handleDeleteSupplier(editing)}
                className="mr-auto rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => void handleSaveEdit()}
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37]"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================================
 * 4. REPAIR ORDERS / MANAGEMENT
 * ========================================================================== */

type RepairStatus = "Received" | "In Workshop" | "Ready for Pickup" | "Delivered" | "Cancelled";

type RepairRow = {
  _id: string;
  id: string;
  customer: string;
  customerPhone?: string;
  item: string;
  goldsmith: string;
  dueDate: string;
  estimate: number;
  status: RepairStatus;
  notes?: string;
};

const REPAIR_STATUSES: RepairStatus[] = ["Received", "In Workshop", "Ready for Pickup", "Delivered", "Cancelled"];

export function RepairOrdersView({ title = "Repair Orders" }: { title?: string }) {
  const auth = useAuthSession();
  const [repairs, setRepairs] = useState<RepairRow[]>(() =>
    repairOrdersData.map((r) => ({
      _id: "",
      id: r.id,
      customer: r.customer,
      item: r.item,
      goldsmith: r.goldsmith,
      dueDate: r.dueDate,
      estimate: r.estimate,
      status: (REPAIR_STATUSES.includes(r.status as RepairStatus) ? r.status : "Received") as RepairStatus,
    })),
  );
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [showForm, setShowForm] = useState(true);

  // Create fields
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [item, setItem] = useState("");
  const [goldsmith, setGoldsmith] = useState("Master Karigar Rafiq");
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [estimate, setEstimate] = useState("");
  const [notes, setNotes] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | RepairStatus>("all");
  const [search, setSearch] = useState("");

  // Modal
  const [selectedRepair, setSelectedRepair] = useState<RepairRow | null>(null);
  const [savingRepair, setSavingRepair] = useState(false);

  const nextStage: Record<string, RepairStatus> = {
    Received: "In Workshop",
    "In Workshop": "Ready for Pickup",
    "Ready for Pickup": "Delivered",
  };

  const loadRepairs = useCallback(async () => {
    if (!auth) return;
    try {
      const res = await workshopApi.listRepairs();
      if (res.items?.length) {
        setRepairs(
          res.items.map((r) => ({
            _id: String(r._id ?? ""),
            id: String(r.jobCode ?? r._id),
            customer: String(r.customerName ?? ""),
            customerPhone: r.customerPhone ? String(r.customerPhone) : undefined,
            item: String(r.itemDescription ?? ""),
            goldsmith: String(r.goldsmith ?? "Workshop Desk"),
            dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : String(r.createdAt ?? "").slice(0, 10),
            estimate: Number(r.estimate ?? 0),
            status: (REPAIR_STATUSES.includes(String(r.status) as RepairStatus) ? String(r.status) : "Received") as RepairStatus,
            notes: r.notes ? String(r.notes) : undefined,
          })),
        );
      }
    } catch {}
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    workshopApi
      .listRepairs()
      .then((res) => {
        if (!active || !res.items?.length) return;
        setRepairs(
          res.items.map((r) => ({
            _id: String(r._id ?? ""),
            id: String(r.jobCode ?? r._id),
            customer: String(r.customerName ?? ""),
            customerPhone: r.customerPhone ? String(r.customerPhone) : undefined,
            item: String(r.itemDescription ?? ""),
            goldsmith: String(r.goldsmith ?? "Workshop Desk"),
            dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : String(r.createdAt ?? "").slice(0, 10),
            estimate: Number(r.estimate ?? 0),
            status: (REPAIR_STATUSES.includes(String(r.status) as RepairStatus) ? String(r.status) : "Received") as RepairStatus,
            notes: r.notes ? String(r.notes) : undefined,
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const addRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim() || !item.trim()) return;
    setNotice(null);
    const est = Math.max(0, Number(estimate) || 0);
    let mongoId = "";
    let code = `REP-${312 + repairs.length}`;

    try {
      if (auth) {
        const res = await workshopApi.createRepair({
          customerName: customer.trim(),
          ...(phone.trim() ? { customerPhone: phone.trim() } : {}),
          itemDescription: item.trim(),
          goldsmith: goldsmith.trim() || "Workshop Desk",
          ...(dueDate ? { dueDate } : {}),
          estimate: est,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
        mongoId = String(res._id ?? "");
        code = String(res.jobCode ?? code);
      }
      setRepairs((prev) => [
        {
          _id: mongoId,
          id: code,
          customer: customer.trim(),
          customerPhone: phone.trim() || undefined,
          item: item.trim(),
          goldsmith: goldsmith.trim() || "Workshop Desk",
          dueDate,
          estimate: est,
          status: "Received",
          notes: notes.trim() || undefined,
        },
        ...prev,
      ]);
      setCustomer("");
      setPhone("");
      setItem("");
      setEstimate("");
      setNotes("");
      setNotice({ tone: "success", text: `Logged repair job ${code}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not log repair job.",
      });
    }
  };

  const advance = async (job: RepairRow, targetStatus: RepairStatus) => {
    setNotice(null);
    try {
      if (auth && job._id) {
        await workshopApi.updateRepairStatus(job._id, { status: targetStatus });
      }
      setRepairs((prev) => prev.map((row) => (row.id === job.id ? { ...row, status: targetStatus } : row)));
      setNotice({ tone: "success", text: `Job ${job.id} updated to ${targetStatus}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update job stage.",
      });
    }
  };

  const handleSaveRepairModal = async () => {
    if (!selectedRepair) return;
    setSavingRepair(true);
    setNotice(null);
    try {
      if (auth && selectedRepair._id) {
        await workshopApi.updateRepairStatus(selectedRepair._id, {
          status: selectedRepair.status,
          goldsmith: selectedRepair.goldsmith.trim(),
          estimate: Math.max(0, Number(selectedRepair.estimate) || 0),
          ...(selectedRepair.notes ? { notes: selectedRepair.notes.trim() } : { notes: "" }),
        });
      }
      setRepairs((prev) => prev.map((r) => (r.id === selectedRepair.id ? selectedRepair : r)));
      setSelectedRepair(null);
      setNotice({ tone: "success", text: `Saved workshop details for ${selectedRepair.id}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save repair job.",
      });
    } finally {
      setSavingRepair(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q) {
        const hit =
          r.id.toLowerCase().includes(q) ||
          r.customer.toLowerCase().includes(q) ||
          r.item.toLowerCase().includes(q) ||
          r.goldsmith.toLowerCase().includes(q) ||
          (r.customerPhone ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [repairs, search, statusFilter]);

  const inWorkshop = repairs.filter((r) => r.status === "In Workshop").length;
  const readyPickup = repairs.filter((r) => r.status === "Ready for Pickup").length;
  const totalEst = repairs.reduce((s, r) => s + r.estimate, 0);

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Customer resizing, clasp soldering, stone tightening, karigar assignment & rhodium polishing"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `repair-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Job ID", "Customer", "Phone", "Work Description", "Goldsmith", "Due Date", "Estimate", "Status"],
                  filtered.map((r) => [r.id, r.customer, r.customerPhone, r.item, r.goldsmith, r.dueDate, r.estimate, r.status]),
                )
              }
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadRepairs()}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              {showForm ? "Hide Form" : "+ Log Repair Job"}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Repair Jobs" value={`${repairs.length}`} hint="showroom + online service" />
        <StatCard label="In Workshop" value={`${inWorkshop}`} hint="active bench work" />
        <StatCard label="Ready for Pickup" value={`${readyPickup}`} hint="awaiting customer collection" />
        <StatCard label="Estimated Charges" value={formatPrice(totalEst)} hint="service & restoration fees" />
      </div>

      {showForm && (
        <form onSubmit={addRepair} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            placeholder="Customer name *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            required
            value={item}
            onChange={(e) => setItem(e.target.value)}
            placeholder="Repair description *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] lg:col-span-2"
          />
          <input
            type="text"
            value={goldsmith}
            onChange={(e) => setGoldsmith(e.target.value)}
            placeholder="Assigned Karigar"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 text-xs text-[#0A0A0A]"
          />
          <input
            type="number"
            min={0}
            value={estimate}
            onChange={(e) => setEstimate(e.target.value)}
            placeholder="Estimate (₹)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Weight received, stone check, customer remarks..."
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] sm:col-span-2 lg:col-span-4"
          />
          <button type="submit" className="h-9 rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37]">
            + Log Repair Order
          </button>
        </form>
      )}

      <section className="card mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", ...REPAIR_STATUSES] as const).map((st) => {
            const count = st === "all" ? repairs.length : repairs.filter((r) => r.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === st
                    ? "bg-[#0A0A0A] text-[#D4AF37]"
                    : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51]"
                }`}
              >
                {st === "all" ? `All (${count})` : `${st} (${count})`}
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Job ID, Customer, Karigar..."
          className="h-9 w-full max-w-xs rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
        />
      </section>

      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Customer</th>
                <th>Work Description</th>
                <th>Workshop Lead</th>
                <th>Due Date</th>
                <th className="text-right">Estimate</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((job) => (
                <tr key={job.id}>
                  <td className="font-mono text-xs font-bold text-[#7F5416]">{job.id}</td>
                  <td>
                    <div className="font-semibold text-[#0A0A0A]">{job.customer}</div>
                    {job.customerPhone && <div className="text-[11px] text-muted">{job.customerPhone}</div>}
                  </td>
                  <td>
                    <div className="text-xs text-[#0A0A0A]">{job.item}</div>
                    {job.notes && <div className="max-w-xs truncate text-[11px] text-muted">{job.notes}</div>}
                  </td>
                  <td>{job.goldsmith}</td>
                  <td className="text-muted">{formatDate(job.dueDate)}</td>
                  <td className="text-right font-semibold">{formatPrice(job.estimate)}</td>
                  <td>
                    <Badge
                      tone={
                        job.status === "Delivered"
                          ? "green"
                          : job.status === "Ready for Pickup"
                            ? "gold"
                            : job.status === "Cancelled"
                              ? "red"
                              : "amber"
                      }
                    >
                      {job.status}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      {nextStage[job.status] && (
                        <button
                          type="button"
                          onClick={() => void advance(job, nextStage[job.status])}
                          className="rounded-lg border border-[#D4AF37]/50 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-semibold text-[#7F5416] hover:bg-[#D4AF37]/20"
                        >
                          {nextStage[job.status]} →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedRepair({ ...job })}
                        className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A]"
                      >
                        Manage
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedRepair && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedRepair(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#7F5416]">{selectedRepair.id}</p>
                <h3 className="text-base font-bold text-[#0A0A0A]">{selectedRepair.customer}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRepair(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>
            <p className="mt-2.5 text-xs text-muted">{selectedRepair.item}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Status
                <select
                  value={selectedRepair.status}
                  onChange={(e) => setSelectedRepair({ ...selectedRepair, status: e.target.value as RepairStatus })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
                >
                  {REPAIR_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Estimate (₹)
                <input
                  type="number"
                  min={0}
                  value={selectedRepair.estimate}
                  onChange={(e) => setSelectedRepair({ ...selectedRepair, estimate: Math.max(0, Number(e.target.value) || 0) })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                Assigned Karigar / Goldsmith
                <input
                  type="text"
                  value={selectedRepair.goldsmith}
                  onChange={(e) => setSelectedRepair({ ...selectedRepair, goldsmith: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                Workshop Notes
                <input
                  type="text"
                  value={selectedRepair.notes ?? ""}
                  onChange={(e) => setSelectedRepair({ ...selectedRepair, notes: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              <button
                type="button"
                onClick={() => setSelectedRepair(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingRepair}
                onClick={() => void handleSaveRepairModal()}
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37]"
              >
                {savingRepair ? "Saving..." : "Save Job Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================================
 * 5. EXCHANGE MANAGEMENT & OLD GOLD ASSAY
 * ========================================================================== */

type ExchangeStatus = "Pending Assay" | "Assay Verified" | "Completed" | "Cancelled";

type ExchangeRow = {
  _id: string;
  id: string;
  date: string;
  customer: string;
  oldGold: string;
  weightGrams: number;
  purity: string;
  evaluatedValue: number;
  newOrder: string;
  status: ExchangeStatus;
  notes?: string;
};

const EXCHANGE_STATUSES: ExchangeStatus[] = ["Pending Assay", "Assay Verified", "Completed", "Cancelled"];

export function ExchangeManagementView({ title = "Exchange Management" }: { title?: string }) {
  const auth = useAuthSession();
  const [exchanges, setExchanges] = useState<ExchangeRow[]>(() =>
    exchangeRequestsData.map((e) => ({
      _id: "",
      id: e.id,
      date: e.date,
      customer: e.customer,
      oldGold: e.oldGold,
      weightGrams: 0,
      purity: "22K",
      evaluatedValue: e.evaluatedValue,
      newOrder: e.newOrder,
      status: (EXCHANGE_STATUSES.includes(e.status as ExchangeStatus) ? e.status : "Pending Assay") as ExchangeStatus,
    })),
  );
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [showForm, setShowForm] = useState(true);

  // Create fields
  const [customer, setCustomer] = useState("");
  const [oldGold, setOldGold] = useState("");
  const [weightGrams, setWeightGrams] = useState(0);
  const [purity, setPurity] = useState("22K");
  const [value, setValue] = useState("");
  const [newOrder, setNewOrder] = useState("");
  const [notes, setNotes] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | ExchangeStatus>("all");
  const [search, setSearch] = useState("");

  // Modal
  const [selectedExc, setSelectedExc] = useState<ExchangeRow | null>(null);
  const [savingExc, setSavingExc] = useState(false);

  const loadExchanges = useCallback(async () => {
    if (!auth) return;
    try {
      const res = await workshopApi.listExchanges();
      if (res.items?.length) {
        setExchanges(
          res.items.map((e) => ({
            _id: String(e._id ?? ""),
            id: String(e.exchangeCode ?? e._id),
            date: String(e.createdAt ?? "").slice(0, 10),
            customer: String(e.customerName ?? ""),
            oldGold: String(e.oldGoldDescription ?? ""),
            weightGrams: Number(e.weightGrams ?? 0),
            purity: String(e.purity ?? "22K"),
            evaluatedValue: Number(e.evaluatedValue ?? 0),
            newOrder: String(e.newOrderDescription ?? "Store Credit"),
            status: (EXCHANGE_STATUSES.includes(String(e.status) as ExchangeStatus) ? String(e.status) : "Pending Assay") as ExchangeStatus,
            notes: e.notes ? String(e.notes) : undefined,
          })),
        );
      }
    } catch {}
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    workshopApi
      .listExchanges()
      .then((res) => {
        if (!active || !res.items?.length) return;
        setExchanges(
          res.items.map((e) => ({
            _id: String(e._id ?? ""),
            id: String(e.exchangeCode ?? e._id),
            date: String(e.createdAt ?? "").slice(0, 10),
            customer: String(e.customerName ?? ""),
            oldGold: String(e.oldGoldDescription ?? ""),
            weightGrams: Number(e.weightGrams ?? 0),
            purity: String(e.purity ?? "22K"),
            evaluatedValue: Number(e.evaluatedValue ?? 0),
            newOrder: String(e.newOrderDescription ?? "Store Credit"),
            status: (EXCHANGE_STATUSES.includes(String(e.status) as ExchangeStatus) ? String(e.status) : "Pending Assay") as ExchangeStatus,
            notes: e.notes ? String(e.notes) : undefined,
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth]);

  const estimateFromAssay = () => {
    const wt = sanitizeWeightFloat(weightGrams);
    if (wt <= 0) return;
    const rate24g = initialGoldRates.gold24kPer10g / 10;
    const pct = purity === "24K" ? 0.999 : purity === "22K" ? 0.916 : purity === "18K" ? 0.75 : 0.585;
    setValue(String(Math.round(wt * rate24g * pct)));
  };

  const addExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim() || !oldGold.trim()) return;
    setNotice(null);
    const wt = sanitizeWeightFloat(weightGrams);
    const val = Math.max(0, Math.round(Number(value) || 0));
    let mongoId = "";
    let code = `EXC-${119 + exchanges.length}`;

    try {
      if (auth) {
        const res = await workshopApi.createExchange({
          customerName: customer.trim(),
          oldGoldDescription: oldGold.trim(),
          weightGrams: wt,
          purity,
          evaluatedValue: val,
          newOrderDescription: newOrder.trim() || "Store Credit / Upgrade",
          status: "Assay Verified",
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
        mongoId = String(res._id ?? "");
        code = String(res.exchangeCode ?? code);
      }
      setExchanges((prev) => [
        {
          _id: mongoId,
          id: code,
          date: new Date().toISOString().slice(0, 10),
          customer: customer.trim(),
          oldGold: oldGold.trim(),
          weightGrams: wt,
          purity,
          evaluatedValue: val,
          newOrder: newOrder.trim() || "Store Credit / Upgrade",
          status: "Assay Verified",
          notes: notes.trim() || undefined,
        },
        ...prev,
      ]);
      setCustomer("");
      setOldGold("");
      setWeightGrams(0);
      setValue("");
      setNewOrder("");
      setNotes("");
      setNotice({ tone: "success", text: `Logged gold exchange ${code} (${formatPrice(val)}).` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not log gold exchange.",
      });
    }
  };

  const updateExcStatus = async (row: ExchangeRow, targetStatus: ExchangeStatus, evaluatedValue?: number, nextNotes?: string) => {
    setSavingExc(true);
    setNotice(null);
    try {
      if (auth && row._id) {
        await workshopApi.updateExchangeStatus(row._id, {
          status: targetStatus,
          ...(evaluatedValue != null ? { evaluatedValue } : {}),
          ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
        });
      }
      setExchanges((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                status: targetStatus,
                evaluatedValue: evaluatedValue ?? r.evaluatedValue,
                notes: nextNotes !== undefined ? nextNotes || undefined : r.notes,
              }
            : r,
        ),
      );
      if (selectedExc?.id === row.id) setSelectedExc(null);
      setNotice({ tone: "success", text: `Exchange ${row.id} marked ${targetStatus}.` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update exchange status.",
      });
    } finally {
      setSavingExc(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exchanges.filter((e) => {
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (q) {
        const hit =
          e.id.toLowerCase().includes(q) ||
          e.customer.toLowerCase().includes(q) ||
          e.oldGold.toLowerCase().includes(q) ||
          e.newOrder.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [exchanges, search, statusFilter]);

  const totalWt = Math.round(exchanges.reduce((s, e) => s + e.weightGrams, 0) * 1000) / 1000;
  const totalVal = exchanges.reduce((s, e) => s + e.evaluatedValue, 0);
  const completedCount = exchanges.filter((e) => e.status === "Completed").length;

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Old gold XRF karatmeter assay, live melt valuation & upgrade settlement slips"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `gold-exchanges-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Exchange ID", "Date", "Customer", "Old Gold", "Weight (g)", "Purity", "Assay Value", "New Piece", "Status"],
                  filtered.map((e) => [e.id, e.date, e.customer, e.oldGold, e.weightGrams, e.purity, e.evaluatedValue, e.newOrder, e.status]),
                )
              }
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadExchanges()}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              {showForm ? "Hide Form" : "+ Log Gold Exchange"}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Exchanges" value={`${exchanges.length}`} hint="old gold upgrades" />
        <StatCard label="Total Assay Valuation" value={formatPrice(totalVal)} hint="credited toward upgrades" />
        <StatCard label="Completed Settlements" value={`${completedCount}`} hint="closed invoices" />
        <StatCard label="Assayed Weight" value={`${totalWt} g`} hint="melted / XRF verified" />
      </div>

      {showForm && (
        <form onSubmit={addExchange} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            placeholder="Customer name *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <input
            type="text"
            required
            value={oldGold}
            onChange={(e) => setOldGold(e.target.value)}
            placeholder="Old gold piece (e.g. 22K Chain) *"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] lg:col-span-2"
          />
          <WeightInput
            value={weightGrams}
            onChange={setWeightGrams}
            placeholder="Weight (g)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
          />
          <select
            value={purity}
            onChange={(e) => setPurity(e.target.value)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
          >
            <option value="24K">24K (99.9%)</option>
            <option value="22K">22K (91.6%)</option>
            <option value="18K">18K (75.0%)</option>
            <option value="14K">14K (58.5%)</option>
          </select>
          <div className="flex gap-1.5">
            <input
              type="number"
              min={0}
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Assay ₹ *"
              className="h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
            />
            <button
              type="button"
              onClick={estimateFromAssay}
              title="Estimate from live rate, weight & purity"
              className="h-9 shrink-0 rounded-xl border border-[#D4AF37]/60 bg-[#FAF7F0] px-2.5 text-[11px] font-semibold text-[#7F5416]"
            >
              Auto
            </button>
          </div>
          <input
            type="text"
            value={newOrder}
            onChange={(e) => setNewOrder(e.target.value)}
            placeholder="New Piece / Store Credit (e.g. Bridal Necklace)"
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] lg:col-span-2"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="XRF report no., deduction remark..."
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] lg:col-span-3"
          />
          <button type="submit" className="h-9 rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37]">
            + Log Gold Exchange
          </button>
        </form>
      )}

      <section className="card mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", ...EXCHANGE_STATUSES] as const).map((st) => {
            const count = st === "all" ? exchanges.length : exchanges.filter((e) => e.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === st
                    ? "bg-[#0A0A0A] text-[#D4AF37]"
                    : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51]"
                }`}
              >
                {st === "all" ? `All (${count})` : `${st} (${count})`}
              </button>
            );
          })}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Exchange ID, Customer, Old Gold..."
          className="h-9 w-full max-w-xs rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A]"
        />
      </section>

      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Exchange ID</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Old Gold Submitted</th>
                <th className="text-right">Wt / Purity</th>
                <th className="text-right">Assay Value</th>
                <th>New Piece</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td className="font-mono text-xs font-bold text-[#7F5416]">{row.id}</td>
                  <td className="text-muted">{formatDate(row.date)}</td>
                  <td className="font-semibold text-[#0A0A0A]">{row.customer}</td>
                  <td className="text-xs text-[#0A0A0A]">{row.oldGold}</td>
                  <td className="text-right text-xs text-muted">
                    {row.weightGrams > 0 ? `${row.weightGrams} g · ` : ""}
                    {row.purity}
                  </td>
                  <td className="text-right font-semibold">{formatPrice(row.evaluatedValue)}</td>
                  <td className="text-muted">{row.newOrder}</td>
                  <td>
                    <Badge
                      tone={
                        row.status === "Completed"
                          ? "green"
                          : row.status === "Assay Verified"
                            ? "gold"
                            : row.status === "Cancelled"
                              ? "red"
                              : "amber"
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1">
                      {row.status !== "Completed" && row.status !== "Cancelled" && (
                        <button
                          type="button"
                          onClick={() => void updateExcStatus(row, "Completed")}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Complete
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedExc({ ...row })}
                        className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A]"
                      >
                        Manage
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedExc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedExc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#7F5416]">{selectedExc.id}</p>
                <h3 className="text-base font-bold text-[#0A0A0A]">{selectedExc.customer}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExc(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>
            <p className="mt-2.5 text-xs text-muted">
              {selectedExc.oldGold} ({selectedExc.weightGrams > 0 ? `${selectedExc.weightGrams} g · ` : ""}{selectedExc.purity}) →{" "}
              <strong className="text-[#0A0A0A]">{selectedExc.newOrder}</strong>
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Status
                <select
                  value={selectedExc.status}
                  onChange={(e) => setSelectedExc({ ...selectedExc, status: e.target.value as ExchangeStatus })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A]"
                >
                  {EXCHANGE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Evaluated Value (₹)
                <input
                  type="number"
                  min={0}
                  value={selectedExc.evaluatedValue}
                  onChange={(e) =>
                    setSelectedExc({ ...selectedExc, evaluatedValue: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                Assay / Settlement Notes
                <input
                  type="text"
                  value={selectedExc.notes ?? ""}
                  onChange={(e) => setSelectedExc({ ...selectedExc, notes: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] px-3 text-xs text-[#0A0A0A]"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              <button
                type="button"
                onClick={() => setSelectedExc(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingExc}
                onClick={() =>
                  void updateExcStatus(selectedExc, selectedExc.status, selectedExc.evaluatedValue, selectedExc.notes)
                }
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37]"
              >
                {savingExc ? "Saving..." : "Save Exchange"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
