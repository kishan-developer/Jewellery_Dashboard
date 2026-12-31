"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnChart } from "@/components/charts";
import { Badge, Card, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import {
  branchesApi,
  inventoryApi,
  ordersApi,
  productsApi,
  useAuthSession,
} from "@/lib/apiClient";
import type { OrderStatus } from "@/lib/analytics";
import { formatDate, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { useStoreSettings } from "@/lib/useStoreSettings";
import logo from "../../public/Dhammawat_jewellers_logo.jpeg";

type PaymentMethod = "Razorpay" | "UPI" | "Card" | "Cash" | "NetBanking";
type PaymentStatus = "Paid" | "Pending" | "Failed" | "Refunded";

type OrderLineItem = {
  productId: string;
  name: string;
  sku: string;
  metalType: string;
  purity: string;
  netWeight: number;
  quantity: number;
  ratePerGram: number;
  metalValue: number;
  makingCharges: number;
  stoneCharges: number;
  taxableAmount: number;
  gstRate: number;
  gst: number;
  unitTotal: number;
  lineTotal: number;
};

type ManagedOrderRow = {
  _id: string;
  invoiceNumber: string;
  createdAt: string;
  date: string;
  channel: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  verifiedAt?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCity: string;
  shippingAddress?: string;
  branchName?: string;
  warehouseName?: string;
  lines: OrderLineItem[];
  subtotal: number;
  gstTotal: number;
  grandTotal: number;
  note?: string;
  isDatabaseBacked: boolean;
};

type SelectableProduct = {
  _id: string;
  name: string;
  sku: string;
  metalLabel: string;
  netWeight: number;
  price: number;
};

const ALL_STATUSES: OrderStatus[] = ["Processing", "Shipped", "Delivered", "Returned", "Cancelled"];
const PAYMENT_METHODS: PaymentMethod[] = ["Razorpay", "UPI", "Card", "Cash", "NetBanking"];
const PAYMENT_STATUSES: PaymentStatus[] = ["Paid", "Pending", "Failed", "Refunded"];

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Processing: ["Shipped", "Delivered", "Cancelled"],
  Shipped: ["Delivered", "Returned"],
  Delivered: ["Returned"],
  Returned: [],
  Cancelled: [],
};

function toOrderStatus(raw: unknown): OrderStatus {
  const val = String(raw ?? "Processing") as OrderStatus;
  return ALL_STATUSES.includes(val) ? val : "Processing";
}

function toPaymentMethod(raw: unknown): PaymentMethod {
  const val = String(raw ?? "UPI") as PaymentMethod;
  return PAYMENT_METHODS.includes(val) ? val : "UPI";
}

function toPaymentStatus(raw: unknown): PaymentStatus {
  const val = String(raw ?? "Paid") as PaymentStatus;
  return PAYMENT_STATUSES.includes(val) ? val : "Paid";
}

function mapApiOrder(raw: Record<string, unknown>): ManagedOrderRow {
  const branchObj = raw.branch && typeof raw.branch === "object" ? (raw.branch as Record<string, unknown>) : null;
  const whObj = raw.warehouse && typeof raw.warehouse === "object" ? (raw.warehouse as Record<string, unknown>) : null;
  const pg =
    raw.paymentGateway && typeof raw.paymentGateway === "object"
      ? (raw.paymentGateway as Record<string, unknown>)
      : null;

  const rawLines = Array.isArray(raw.lines)
    ? (raw.lines as Record<string, unknown>[])
    : Array.isArray(raw.items)
      ? (raw.items as Record<string, unknown>[])
      : [];

  const lines: OrderLineItem[] = rawLines.map((l) => {
    const qty = Math.max(1, Math.round(Number(l.quantity ?? 1)));
    const lineTotal = Math.round(Number(l.lineTotal ?? l.unitTotal ?? l.price ?? 0));
    const unitTotal = Math.round(Number(l.unitTotal ?? lineTotal / qty));
    const gst = Math.round(Number(l.gst ?? 0));
    const taxable = Math.round(Number(l.taxableAmount ?? Math.max(0, lineTotal - gst)));
    return {
      productId: String(l.product ?? ""),
      name: String(l.name ?? "Jewellery Item"),
      sku: String(l.sku ?? "—"),
      metalType: String(l.metalType ?? "gold"),
      purity: String(l.purity ?? "22K"),
      netWeight: Number(l.netWeight ?? 0),
      quantity: qty,
      ratePerGram: Number(l.ratePerGram ?? 0),
      metalValue: Math.round(Number(l.metalValue ?? 0)),
      makingCharges: Math.round(Number(l.makingCharges ?? 0)),
      stoneCharges: Math.round(Number(l.stoneCharges ?? 0)),
      taxableAmount: taxable,
      gstRate: Number(l.gstRate ?? 3),
      gst,
      unitTotal,
      lineTotal,
    };
  });

  const createdAt = String(raw.createdAt ?? new Date().toISOString());
  const grandTotal = Math.round(Number(raw.grandTotal ?? raw.total ?? 0));
  const gstTotal = Math.round(Number(raw.gstTotal ?? Math.round((grandTotal * 3) / 103)));
  const subtotal = Math.round(Number(raw.subtotal ?? Math.max(0, grandTotal - gstTotal)));

  return {
    _id: String(raw._id ?? raw.id ?? ""),
    invoiceNumber: String(raw.invoiceNumber ?? raw.orderNumber ?? raw._id ?? "ORD"),
    createdAt,
    date: createdAt.slice(0, 10),
    channel: String(raw.channel ?? "online"),
    status: toOrderStatus(raw.status),
    paymentMethod: toPaymentMethod(raw.paymentMethod),
    paymentStatus: toPaymentStatus(raw.paymentStatus),
    razorpayOrderId: pg?.razorpayOrderId ? String(pg.razorpayOrderId) : undefined,
    razorpayPaymentId: pg?.razorpayPaymentId ? String(pg.razorpayPaymentId) : undefined,
    verifiedAt: pg?.verifiedAt ? String(pg.verifiedAt) : undefined,
    customerName: String(raw.customerName ?? "Customer"),
    customerEmail: raw.customerEmail ? String(raw.customerEmail) : undefined,
    customerPhone: raw.customerPhone ? String(raw.customerPhone) : undefined,
    customerCity: String(raw.customerCity ?? ""),
    shippingAddress: raw.shippingAddress ? String(raw.shippingAddress) : undefined,
    branchName: branchObj?.name ? String(branchObj.name) : undefined,
    warehouseName: whObj?.name ? String(whObj.name) : undefined,
    lines,
    subtotal,
    gstTotal,
    grandTotal,
    note: raw.note ? String(raw.note) : undefined,
    isDatabaseBacked: true,
  };
}

function escapeCsvCell(val: string | number | undefined): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inrAmountInWords(amount: number): string {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  if (n === 0) return "Rupees Zero Only";
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const twoDigits = (v: number): string =>
    v < 20 ? ones[v] : `${tens[Math.floor(v / 10)]}${v % 10 ? ` ${ones[v % 10]}` : ""}`.trim();
  const threeDigits = (v: number): string => {
    const h = Math.floor(v / 100);
    const rem = v % 100;
    return `${h ? `${ones[h]} Hundred` : ""}${h && rem ? " " : ""}${rem ? twoDigits(rem) : ""}`.trim();
  };
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const rest = n % 1_000;
  const parts = [
    crore ? `${twoDigits(crore)} Crore` : "",
    lakh ? `${twoDigits(lakh)} Lakh` : "",
    thousand ? `${twoDigits(thousand)} Thousand` : "",
    rest ? threeDigits(rest) : "",
  ].filter(Boolean);
  return `Rupees ${parts.join(" ")} Only`;
}

export function OrdersManager() {
  const auth = useAuthSession();

  const [orders, setOrders] = useState<ManagedOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const companyProfile = useStoreSettings();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<"all" | PaymentMethod>("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<"all" | PaymentStatus | "unsuccessful">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "highest" | "lowest">("newest");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  // Detail / Manage modal
  const [selectedOrder, setSelectedOrder] = useState<ManagedOrderRow | null>(null);
  const [editStatus, setEditStatus] = useState<OrderStatus>("Processing");
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>("Paid");
  const [editNote, setEditNote] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  // Create order modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<SelectableProduct[]>([]);
  const [warehouses, setWarehouses] = useState<{ _id: string; name: string; branchId: string }[]>([]);
  const [branches, setBranches] = useState<{ _id: string; name: string }[]>([]);
  const [cCustomerName, setCCustomerName] = useState("");
  const [cCustomerPhone, setCCustomerPhone] = useState("");
  const [cCustomerEmail, setCCustomerEmail] = useState("");
  const [cCustomerCity, setCCustomerCity] = useState("");
  const [cShippingAddress, setCShippingAddress] = useState("");
  const [cPaymentMethod, setCPaymentMethod] = useState<PaymentMethod>("Cash");
  const [cPaymentStatus, setCPaymentStatus] = useState<"Paid" | "Pending">("Paid");
  const [cWarehouseId, setCWarehouseId] = useState("");
  const [cBranchId, setCBranchId] = useState("");
  const [cNote, setCNote] = useState("");
  const [cItems, setCItems] = useState<{ productId: string; quantity: number }[]>([]);
  const [creatingOrder, setCreatingOrder] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!auth) return;
    setLoading(true);
    try {
      const res = await ordersApi.list("?limit=100");
      const items = Array.isArray(res.items) ? res.items : [];
      setOrders(items.map(mapApiOrder));
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load live orders from server.",
      });
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    ordersApi
      .list("?limit=100")
      .then((res) => {
        if (!active) return;
        const items = Array.isArray(res.items) ? res.items : [];
        setOrders(items.map(mapApiOrder));
      })
      .catch((err) => {
        if (!active) return;
        setNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Could not load live orders from server.",
        });
      });
    return () => {
      active = false;
    };
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.all([
      productsApi.list("?limit=100").catch(() => ({ items: [] as Record<string, unknown>[] })),
      branchesApi.list().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
      inventoryApi.listWarehouses().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
    ]).then(([pRes, bRes, wRes]) => {
      if (!active) return;
      const pList = (Array.isArray(pRes.items) ? pRes.items : []).map((p) => {
        const priceObj = p.price && typeof p.price === "object" ? (p.price as Record<string, unknown>) : null;
        return {
          _id: String(p._id ?? ""),
          name: String(p.name ?? "Jewellery"),
          sku: String(p.sku ?? ""),
          metalLabel: String(p.metalLabel ?? `${p.purity ?? ""} ${p.metalType ?? "gold"}`).trim(),
          netWeight: Number(p.netWeight ?? 0),
          price: Math.round(Number(priceObj?.total ?? p.sellingPrice ?? 0)),
        };
      }).filter((p) => p._id);

      const bRaw = (bRes.items ?? bRes.data ?? []) as Record<string, unknown>[];
      const bList = bRaw.map((b) => ({ _id: String(b._id ?? ""), name: String(b.name ?? "") })).filter((b) => b._id);

      const wRaw = (wRes.items ?? wRes.data ?? []) as Record<string, unknown>[];
      const wList = wRaw
        .map((w) => ({
          _id: String(w._id ?? ""),
          name: String(w.name ?? ""),
          branchId: String(w.branch ?? ""),
        }))
        .filter((w) => w._id);

      setCatalogProducts(pList);
      setBranches(bList);
      setWarehouses(wList);
      if (pList.length > 0 && cItems.length === 0) {
        setCItems([{ productId: pList[0]._id, quantity: 1 }]);
      }
    });
    return () => {
      active = false;
    };
  }, [auth, cItems.length]);

  const openOrderModal = async (order: ManagedOrderRow) => {
    setSelectedOrder(order);
    setEditStatus(order.status);
    setEditPaymentStatus(order.paymentStatus);
    setEditNote(order.note ?? "");

    if (auth && order.isDatabaseBacked && /^[0-9a-f]{24}$/i.test(order._id)) {
      try {
        const detailed = await ordersApi.get(order._id);
        const mapped = mapApiOrder(detailed);
        setSelectedOrder(mapped);
        setEditStatus(mapped.status);
        setEditPaymentStatus(mapped.paymentStatus);
        setEditNote(mapped.note ?? "");
      } catch {
        // Keep row snapshot if detail endpoint fails
      }
    }
  };

  const handleSaveOrderUpdate = async () => {
    if (!selectedOrder) return;
    setSavingStatus(true);
    setNotice(null);

    try {
      let nextOrder: ManagedOrderRow = {
        ...selectedOrder,
        status: editStatus,
        paymentStatus: editPaymentStatus,
        note: editNote.trim() || undefined,
      };

      if (auth && selectedOrder.isDatabaseBacked) {
        const updated = await ordersApi.updateStatus(selectedOrder._id, {
          status: editStatus,
          paymentStatus: editPaymentStatus,
          ...(editNote.trim() ? { note: editNote.trim() } : { note: "" }),
        });
        nextOrder = mapApiOrder(updated);
      }

      setOrders((prev) => prev.map((o) => (o._id === nextOrder._id ? nextOrder : o)));
      setSelectedOrder(nextOrder);
      setNotice({
        tone: "success",
        text: `Updated order ${nextOrder.invoiceNumber} → ${nextOrder.status} (${nextOrder.paymentStatus}).`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update order status.",
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleQuickStatusChange = async (order: ManagedOrderRow, nextStatus: OrderStatus) => {
    if (nextStatus === order.status) return;
    setNotice(null);
    try {
      let nextOrder: ManagedOrderRow = { ...order, status: nextStatus };
      if (auth && order.isDatabaseBacked) {
        const updated = await ordersApi.updateStatus(order._id, { status: nextStatus });
        nextOrder = mapApiOrder(updated);
      }
      setOrders((prev) => prev.map((o) => (o._id === nextOrder._id ? nextOrder : o)));
      if (selectedOrder?._id === nextOrder._id) setSelectedOrder(nextOrder);
      setNotice({
        tone: "success",
        text: `Order ${nextOrder.invoiceNumber} moved to ${nextOrder.status}.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : `Cannot move order to ${nextStatus}.`,
      });
    }
  };

  const handleQuickPaymentUpdate = async (order: ManagedOrderRow, nextPaymentStatus: PaymentStatus) => {
    if (nextPaymentStatus === order.paymentStatus) return;
    setNotice(null);
    try {
      let nextOrder: ManagedOrderRow = { ...order, paymentStatus: nextPaymentStatus };
      if (auth && order.isDatabaseBacked) {
        const updated = await ordersApi.updateStatus(order._id, {
          status: order.status,
          paymentStatus: nextPaymentStatus,
        });
        nextOrder = mapApiOrder(updated);
      }
      setOrders((prev) => prev.map((o) => (o._id === nextOrder._id ? nextOrder : o)));
      if (selectedOrder?._id === nextOrder._id) setSelectedOrder(nextOrder);
      setNotice({
        tone: "success",
        text: `Order ${nextOrder.invoiceNumber} payment updated to ${nextOrder.paymentStatus}.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : `Cannot update payment status to ${nextPaymentStatus}.`,
      });
    }
  };

  const handleCreateOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cCustomerName.trim() || cItems.length === 0) {
      setNotice({ tone: "error", text: "Customer name and at least one jewellery item are required." });
      return;
    }

    setCreatingOrder(true);
    setNotice(null);

    try {
      const validItems = cItems.filter((i) => i.productId && i.quantity > 0);
      if (validItems.length === 0) {
        throw new Error("Select at least one valid product and quantity.");
      }

      if (!auth) {
        throw new Error("Please sign in as Admin to create live orders in MongoDB.");
      }

      const payload: Record<string, unknown> = {
        channel: "online",
        customerName: cCustomerName.trim(),
        customerCity: cCustomerCity.trim(),
        paymentMethod: cPaymentMethod,
        paymentStatus: cPaymentStatus,
        items: validItems.map((i) => ({ product: i.productId, quantity: i.quantity })),
        ...(cCustomerPhone.trim() ? { customerPhone: cCustomerPhone.trim() } : {}),
        ...(cCustomerEmail.trim() ? { customerEmail: cCustomerEmail.trim() } : {}),
        ...(cShippingAddress.trim() ? { shippingAddress: cShippingAddress.trim() } : {}),
        ...(cWarehouseId ? { warehouse: cWarehouseId } : {}),
        ...(cBranchId ? { branch: cBranchId } : {}),
        ...(cNote.trim() ? { note: cNote.trim() } : {}),
      };

      const created = await ordersApi.create(payload);
      const mapped = mapApiOrder(created);
      setOrders((prev) => [mapped, ...prev]);
      setShowCreateModal(false);
      setCCustomerName("");
      setCCustomerPhone("");
      setCCustomerEmail("");
      setCShippingAddress("");
      setCNote("");
      setNotice({
        tone: "success",
        text: `Created order ${mapped.invoiceNumber} (${formatPrice(mapped.grandTotal)}).`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to create order.",
      });
    } finally {
      setCreatingOrder(false);
    }
  };

  // KPI metrics (only active + Paid orders contribute to Total Revenue)
  const metrics = useMemo(() => {
    const successfulOrders = orders.filter(
      (o) => o.status !== "Cancelled" && o.status !== "Returned" && o.paymentStatus === "Paid",
    );
    const revenue = successfulOrders.reduce((sum, o) => sum + o.grandTotal, 0);
    const failedOrUnpaidCount = orders.filter(
      (o) => o.paymentStatus === "Failed" || (o.paymentStatus === "Pending" && o.status !== "Cancelled" && o.status !== "Returned"),
    ).length;
    const processing = orders.filter((o) => o.status === "Processing").length;
    const shipped = orders.filter((o) => o.status === "Shipped").length;
    const delivered = orders.filter((o) => o.status === "Delivered").length;
    const cancelledOrReturned = orders.filter((o) => o.status === "Cancelled" || o.status === "Returned").length;
    const aov = successfulOrders.length > 0 ? Math.round(revenue / successfulOrders.length) : 0;

    return {
      total: orders.length,
      paidCount: successfulOrders.length,
      failedOrUnpaidCount,
      revenue,
      aov,
      processing,
      shipped,
      pipeline: processing + shipped,
      delivered,
      deliveryRate: orders.length > 0 ? delivered / orders.length : 0,
      cancelledOrReturned,
    };
  }, [orders]);

  const failedPaymentOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.paymentStatus === "Failed" ||
          (o.paymentStatus === "Pending" && o.status !== "Cancelled" && o.status !== "Returned"),
      ),
    [orders],
  );

  const statusBreakdown = useMemo(
    () =>
      ALL_STATUSES.map((status) => ({
        status,
        count: orders.filter((o) => o.status === status).length,
      })),
    [orders],
  );

  const monthlyChartData = useMemo(() => {
    const countsByMonth = new Map<string, number>();
    let latestYm = "";
    for (const o of orders) {
      if (o.status === "Cancelled" || o.status === "Returned" || o.paymentStatus !== "Paid") continue;
      const ym = o.date.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;
      countsByMonth.set(ym, (countsByMonth.get(ym) ?? 0) + 1);
      if (!latestYm || ym > latestYm) latestYm = ym;
    }

    const now = new Date();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const anchorYm = latestYm && latestYm > currentYm ? latestYm : currentYm;
    const [anchorYear, anchorMonth] = anchorYm.split("-").map(Number);

    const points: { label: string; value: number }[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const dt = new Date(anchorYear, anchorMonth - 1 - offset, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const label = dt.toLocaleString("en-IN", { month: "short", year: "numeric" });
      points.push({ label, value: countsByMonth.get(key) ?? 0 });
    }
    return points;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (paymentMethodFilter !== "all" && o.paymentMethod !== paymentMethodFilter) return false;
      if (paymentStatusFilter === "unsuccessful") {
        if (o.paymentStatus !== "Failed" && o.paymentStatus !== "Pending") return false;
      } else if (paymentStatusFilter !== "all" && o.paymentStatus !== paymentStatusFilter) {
        return false;
      }
      if (dateFrom && o.date < dateFrom) return false;
      if (dateTo && o.date > dateTo) return false;
      if (q) {
        const matchInvoice = o.invoiceNumber.toLowerCase().includes(q);
        const matchCustomer = o.customerName.toLowerCase().includes(q);
        const matchCity = o.customerCity.toLowerCase().includes(q);
        const matchPhone = (o.customerPhone ?? "").toLowerCase().includes(q);
        const matchEmail = (o.customerEmail ?? "").toLowerCase().includes(q);
        const matchRzp =
          (o.razorpayPaymentId ?? "").toLowerCase().includes(q) ||
          (o.razorpayOrderId ?? "").toLowerCase().includes(q);
        const matchItems = o.lines.some(
          (l) => l.name.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q),
        );
        if (!matchInvoice && !matchCustomer && !matchCity && !matchPhone && !matchEmail && !matchRzp && !matchItems) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "oldest") return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === "highest") return b.grandTotal - a.grandTotal;
      if (sortBy === "lowest") return a.grandTotal - b.grandTotal;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    dateFrom,
    dateTo,
    orders,
    paymentMethodFilter,
    paymentStatusFilter,
    searchQuery,
    sortBy,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedOrders = useMemo(
    () => filteredOrders.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredOrders, safePage],
  );

  const filteredSummary = useMemo(() => {
    const total = filteredOrders.reduce((s, o) => s + o.grandTotal, 0);
    const gst = filteredOrders.reduce((s, o) => s + o.gstTotal, 0);
    return { total, gst };
  }, [filteredOrders]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    paymentMethodFilter !== "all" ||
    paymentStatusFilter !== "all" ||
    Boolean(searchQuery.trim()) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setStatusFilter("all");
    setPaymentMethodFilter("all");
    setPaymentStatusFilter("all");
    setSearchQuery("");
    setDateFrom("");
    setDateTo("");
    setSortBy("newest");
    setPage(1);
  };

  const exportCsv = () => {
    const header = [
      "Invoice No",
      "Date",
      "Customer",
      "Phone",
      "City",
      "Items",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Subtotal (INR)",
      "GST (INR)",
      "Grand Total (INR)",
      "Razorpay Payment ID",
    ].join(",");

    const lines = filteredOrders.map((o) =>
      [
        escapeCsvCell(o.invoiceNumber),
        escapeCsvCell(o.date),
        escapeCsvCell(o.customerName),
        escapeCsvCell(o.customerPhone),
        escapeCsvCell(o.customerCity),
        escapeCsvCell(o.lines.map((l) => `${l.name} (${l.sku}) x${l.quantity}`).join(" | ")),
        escapeCsvCell(o.paymentMethod),
        escapeCsvCell(o.paymentStatus),
        escapeCsvCell(o.status),
        o.subtotal,
        o.gstTotal,
        o.grandTotal,
        escapeCsvCell(o.razorpayPaymentId),
      ].join(","),
    );

    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dhammawat-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printOrderInvoice = (order: ManagedOrderRow) => {
    const win = window.open("", "_blank", "width=920,height=980");
    if (!win) return;

    const origin = window.location.origin;
    const logoUrl = `${origin}/Dhammawat_jewellers_logo.jpeg`;
    const totalNetWeight = order.lines.reduce((s, l) => s + (l.netWeight || 0) * l.quantity, 0);
    const totalQty = order.lines.reduce((s, l) => s + l.quantity, 0);
    const cgst = Math.round(order.gstTotal / 2);
    const sgst = order.gstTotal - cgst;

    const lineRows = order.lines
      .map(
        (l, idx) => `
        <tr>
          <td style="text-align:center;color:#6A5F51">${idx + 1}</td>
          <td>
            <div style="font-weight:600;color:#0A0A0A">${escapeHtml(l.name)}</div>
            <div style="font-size:11px;color:#6A5F51;margin-top:2px">SKU: ${escapeHtml(l.sku)} · ${escapeHtml(l.purity)} ${escapeHtml(l.metalType)}</div>
          </td>
          <td style="text-align:center;font-family:monospace;font-size:11px;color:#6A5F51">7113</td>
          <td style="text-align:right">${l.netWeight > 0 ? `${l.netWeight.toFixed(3).replace(/\.?0+$/, "")} g` : "—"}</td>
          <td style="text-align:center;font-weight:600">${l.quantity}</td>
          <td style="text-align:right">${formatPrice(l.metalValue)}</td>
          <td style="text-align:right">${formatPrice(l.makingCharges)}</td>
          <td style="text-align:right">${formatPrice(l.stoneCharges)}</td>
          <td style="text-align:right">${formatPrice(l.gst)}</td>
          <td style="text-align:right;font-weight:700;color:#0A0A0A">${formatPrice(l.lineTotal)}</td>
        </tr>`,
      )
      .join("");

    win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice ${escapeHtml(order.invoiceNumber)} — ${escapeHtml(companyProfile.brandName)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0A0A0A; margin: 0; padding: 24px; background: #fff; font-size: 12.5px; line-height: 1.5; }
    .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #E5DEC9; border-radius: 12px; overflow: hidden; }
    .topbar { height: 5px; background: linear-gradient(90deg, #0A0A0A 0%, #D4AF37 50%, #0A0A0A 100%); }
    .content { padding: 24px 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 1.5px solid #E5DEC9; padding-bottom: 18px; }
    .brand-wrap { display: flex; align-items: flex-start; gap: 14px; }
    .brand-logo { width: 68px; height: 68px; object-fit: contain; border: 1px solid #E5DEC9; border-radius: 10px; background: #fff; padding: 4px; }
    .brand-name { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #0A0A0A; }
    .brand-sub { font-size: 11px; color: #7F5416; font-weight: 600; margin-top: 2px; }
    .brand-meta { font-size: 11px; color: #5C5245; margin-top: 4px; max-width: 390px; }
    .inv-box { text-align: right; min-width: 215px; }
    .inv-pill { display: inline-block; background: #0A0A0A; color: #D4AF37; padding: 4px 12px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
    .inv-num { margin-top: 8px; font-family: monospace; font-size: 15px; font-weight: 700; color: #0A0A0A; }
    .inv-meta { font-size: 11.5px; color: #5C5245; margin-top: 2px; }
    .meta-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 16px; margin: 18px 0; }
    .meta-card { background: #FCFBF7; border: 1px solid #E6DFCF; border-radius: 10px; padding: 12px 14px; }
    .meta-title { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #7F5416; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; border: 1px solid #E6DFCF; }
    th, td { border-bottom: 1px solid #EFE9DA; padding: 9px 8px; text-align: left; font-size: 11.5px; vertical-align: top; }
    th { background: #F7F4EC; color: #5C5245; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; border-bottom: 1.5px solid #D4AF37; }
    .bottom-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 18px; margin-top: 18px; align-items: start; }
    .words-box { background: #FCFBF7; border: 1px solid #E6DFCF; border-radius: 10px; padding: 12px 14px; font-size: 11.5px; }
    .totals-box { border: 1px solid #E6DFCF; border-radius: 10px; overflow: hidden; }
    .totals-row { display: flex; justify-content: space-between; padding: 7px 14px; font-size: 12px; border-bottom: 1px solid #EFE9DA; }
    .totals-grand { display: flex; justify-content: space-between; padding: 11px 14px; background: #0A0A0A; color: #F7F4EC; font-size: 14px; font-weight: 700; }
    .totals-grand span:last-child { color: #D4AF37; }
    .signatures { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 30px; padding-top: 18px; border-top: 1px dashed #D8CEB8; font-size: 11px; color: #5C5245; }
    .sign-line { width: 190px; border-top: 1px solid #998E7D; padding-top: 6px; text-align: center; }
    .footer-note { margin-top: 14px; text-align: center; font-size: 10.5px; color: #786D5E; }
    @media print {
      body { padding: 0; }
      .sheet { border: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar"></div>
    <div class="content">
      <div class="header">
        <div class="brand-wrap">
          <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(companyProfile.brandName)}" class="brand-logo" />
          <div>
            <h1 class="brand-name">${escapeHtml(companyProfile.brandName)}</h1>
            <div class="brand-sub">BIS Hallmarked Gold &amp; Certified Diamond Jewellery</div>
            <div class="brand-meta">
              ${companyProfile.address ? `${escapeHtml(companyProfile.address)}<br/>` : companyProfile.city ? `${escapeHtml(companyProfile.city)}<br/>` : ""}
              ${[
                companyProfile.phone ? `Phone: ${escapeHtml(companyProfile.phone)}` : "",
                companyProfile.email ? `Email: ${escapeHtml(companyProfile.email)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}${companyProfile.phone || companyProfile.email ? "<br/>" : ""}
              ${[
                companyProfile.gstin
                  ? `<strong>GSTIN:</strong> ${escapeHtml(companyProfile.gstin)}${companyProfile.stateCode ? ` (State Code: ${escapeHtml(companyProfile.stateCode)})` : ""}`
                  : "",
                companyProfile.bisRegistration ? `<strong>BIS Reg:</strong> ${escapeHtml(companyProfile.bisRegistration)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        </div>
        <div class="inv-box">
          <span class="inv-pill">Tax Invoice</span>
          <div class="inv-num">${escapeHtml(order.invoiceNumber)}</div>
          <div class="inv-meta"><strong>Date:</strong> ${escapeHtml(order.date)}</div>
          <div class="inv-meta"><strong>Channel:</strong> ${escapeHtml(order.channel.toUpperCase())}</div>
          <div class="inv-meta"><strong>Status:</strong> ${escapeHtml(order.status)} · ${escapeHtml(order.paymentStatus)}</div>
        </div>
      </div>

      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-title">Billed &amp; Shipped To</div>
          <div style="font-weight:700;font-size:13px">${escapeHtml(order.customerName)}</div>
          ${order.customerPhone ? `<div>Phone: ${escapeHtml(order.customerPhone)}</div>` : ""}
          ${order.customerEmail ? `<div>Email: ${escapeHtml(order.customerEmail)}</div>` : ""}
          <div style="margin-top:3px;color:#4B4236">${escapeHtml(order.shippingAddress || order.customerCity)}</div>
        </div>
        <div class="meta-card">
          <div class="meta-title">Payment &amp; Order Summary</div>
          <div><strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod)}</div>
          <div><strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus)}</div>
          ${order.razorpayOrderId ? `<div><strong>Razorpay Order:</strong> <span style="font-family:monospace">${escapeHtml(order.razorpayOrderId)}</span></div>` : ""}
          ${order.razorpayPaymentId ? `<div><strong>Razorpay Txn:</strong> <span style="font-family:monospace">${escapeHtml(order.razorpayPaymentId)}</span></div>` : ""}
          ${order.branchName ? `<div><strong>Fulfilment Branch:</strong> ${escapeHtml(order.branchName)}${order.warehouseName ? ` (${escapeHtml(order.warehouseName)})` : ""}</div>` : ""}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="text-align:center;width:32px">#</th>
            <th>Jewellery Item &amp; Purity</th>
            <th style="text-align:center">HSN</th>
            <th style="text-align:right">Net Wt</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Metal</th>
            <th style="text-align:right">Making</th>
            <th style="text-align:right">Stones</th>
            <th style="text-align:right">GST</th>
            <th style="text-align:right">Total</th>
          </tr>
        </thead>
        <tbody>${lineRows}</tbody>
      </table>

      <div class="bottom-grid">
        <div class="words-box">
          <div class="meta-title">Amount Chargeable (In Words)</div>
          <div style="font-weight:700;color:#0A0A0A">${escapeHtml(inrAmountInWords(order.grandTotal))}</div>
          <div style="margin-top:10px;padding-top:8px;border-top:1px solid #EFE9DA;font-size:11px;color:#5C5245">
            <strong>Purity &amp; Exchange Declaration:</strong><br/>
            All gold articles carry verified BIS Hallmark purity marks. Total Qty: ${totalQty} pc(s) · Net Weight: ${totalNetWeight.toFixed(3).replace(/\.?0+$/, "")} g.${companyProfile.city ? ` Subject to ${escapeHtml(companyProfile.city)} jurisdiction.` : ""}
          </div>
        </div>
        <div class="totals-box">
          <div class="totals-row"><span>Taxable Value</span><span>${formatPrice(order.subtotal)}</span></div>
          <div class="totals-row"><span>CGST (1.5%)</span><span>${formatPrice(cgst)}</span></div>
          <div class="totals-row"><span>SGST (1.5%)</span><span>${formatPrice(sgst)}</span></div>
          <div class="totals-grand"><span>Grand Total</span><span>${formatPrice(order.grandTotal)}</span></div>
        </div>
      </div>

      <div class="signatures">
        <div class="sign-line">Customer Signature</div>
        <div style="text-align:right">
          <div style="font-weight:700;color:#0A0A0A;margin-bottom:26px">For ${escapeHtml(companyProfile.brandName)}</div>
          <div class="sign-line" style="margin-left:auto">Authorised Signatory</div>
        </div>
      </div>

      <div class="footer-note">
        This is a computer-generated GST Tax Invoice from ${escapeHtml(companyProfile.brandName)} · Thank you for choosing craftsmanship that endures.
      </div>
    </div>
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`);
    win.document.close();
  };

  const createEstimateTotal = useMemo(() => {
    return cItems.reduce((sum, line) => {
      const prod = catalogProducts.find((p) => p._id === line.productId);
      return sum + (prod?.price ?? 0) * Math.max(1, line.quantity);
    }, 0);
  }, [cItems, catalogProducts]);

  return (
    <>
      <PageHeader
        title="Orders & Fulfilment"
        subtitle={`${formatNumber(orders.length)} orders · ${auth ? "Live MongoDB synced" : "Demo snapshot"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAnalytics((v) => !v)}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              {showAnalytics ? "Hide Charts" : "Show Charts"}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={loading}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37] disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90"
            >
              + Create Order
            </button>
          </div>
        }
      />

      {notice && (
        <div
          role="status"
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

      {/* KPI Strip */}
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Orders"
          value={formatNumber(metrics.total)}
          hint={`${metrics.paidCount} paid · ${metrics.failedOrUnpaidCount} payment failed/pending`}
        />
        <StatCard
          label="Total Revenue (Paid Orders)"
          value={formatPrice(metrics.revenue)}
          hint={`Avg paid bill ${formatPrice(metrics.aov)}`}
        />
        <StatCard
          label="Fulfilment Pipeline"
          value={formatNumber(metrics.pipeline)}
          hint="Orders awaiting dispatch or delivery"
        />
        <StatCard
          label="Delivered"
          value={formatNumber(metrics.delivered)}
          hint={`${formatPercent(metrics.deliveryRate)} delivery rate · ${metrics.cancelledOrReturned} closed/returned`}
        />
      </div>

      {/* Collapsible Analytics Row */}
      {showAnalytics && (
        <div className="mb-4 grid gap-4 xl:grid-cols-3">
          <Card title="Orders per month" subtitle="Active & paid orders" className="xl:col-span-2">
            <ColumnChart data={monthlyChartData} format={formatNumber} />
          </Card>
          <Card title="Fulfilment & Status Breakdown" subtitle="Click any status to filter table">
            <ul className="space-y-2.5 text-sm">
              {statusBreakdown.map(({ status, count }) => (
                <li key={status}>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter((prev) => (prev === status ? "all" : status));
                      setPage(1);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 transition-colors ${
                      statusFilter === status ? "bg-[#F7F4EC] ring-1 ring-[#D4AF37]" : "hover:bg-[#FCFBF7]"
                    }`}
                  >
                    <StatusBadge status={status} />
                    <span className="font-medium text-[#0A0A0A]">
                      {count}
                      <span className="ml-2 text-xs text-muted">
                        {formatPercent(metrics.total > 0 ? count / metrics.total : 0)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {/* Multi-Filter & Search Bar */}
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", ...ALL_STATUSES] as const).map((tab) => {
              const count =
                tab === "all" ? orders.length : orders.filter((o) => o.status === tab).length;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab);
                    if (paymentStatusFilter === "unsuccessful") setPaymentStatusFilter("all");
                    setPage(1);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab && paymentStatusFilter !== "unsuccessful"
                      ? "bg-[#0A0A0A] text-[#D4AF37]"
                      : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                  }`}
                >
                  {tab === "all" ? "All Orders" : tab} ({count})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setPaymentStatusFilter((prev) => (prev === "unsuccessful" ? "all" : "unsuccessful"));
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                paymentStatusFilter === "unsuccessful"
                  ? "bg-rose-700 text-white"
                  : "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
              }`}
            >
              Failed / Unpaid ({failedPaymentOrders.length})
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search Invoice, Customer, Phone, SKU, Razorpay ID..."
            className="h-9 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white lg:col-span-2"
          />

          <select
            aria-label="Filter by payment method"
            value={paymentMethodFilter}
            onChange={(e) => {
              setPaymentMethodFilter(e.target.value as "all" | PaymentMethod);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
          >
            <option value="all">All Payment Methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by payment status"
            value={paymentStatusFilter}
            onChange={(e) => {
              setPaymentStatusFilter(e.target.value as "all" | PaymentStatus | "unsuccessful");
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
          >
            <option value="all">All Payment Statuses</option>
            <option value="unsuccessful">Payment Failed / Pending</option>
            {PAYMENT_STATUSES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2 text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
            />
            <input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2 text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
            />
          </div>

          <select
            aria-label="Sort orders"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="highest">Sort: Highest Value</option>
            <option value="lowest">Sort: Lowest Value</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE9DA] pt-2.5 text-xs text-[#6A5F51]">
          <span>
            Showing <strong>{paginatedOrders.length}</strong> of <strong>{filteredOrders.length}</strong> matching orders
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Filtered GST: <strong className="text-[#0A0A0A]">{formatPrice(filteredSummary.gst)}</strong>
            </span>
            <span>
              Filtered Total: <strong className="text-[#7F5416]">{formatPrice(filteredSummary.total)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Orders Table */}
      <section className="card mt-4">
        {paginatedOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E5DEC9] bg-[#FCFBF7] py-12 text-center text-xs text-muted">
            No orders match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice / Date</th>
                  <th>Customer</th>
                  <th>Jewellery Items</th>
                  <th>Payment</th>
                  <th>Fulfilment</th>
                  <th className="text-right">Total (Incl. GST)</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedOrders.map((order) => {
                  const totalGrams = order.lines.reduce((s, l) => s + l.netWeight * l.quantity, 0);
                  const nextTransitions = ALLOWED_TRANSITIONS[order.status] ?? [];
                  return (
                    <tr key={order._id || order.invoiceNumber}>
                      <td>
                        <div className="font-mono text-xs font-bold text-[#7F5416]">{order.invoiceNumber}</div>
                        <div className="text-[11px] text-muted">{formatDate(order.date)}</div>
                        {order.branchName && (
                          <div className="text-[10px] text-muted">{order.branchName}</div>
                        )}
                      </td>
                      <td>
                        <div className="font-semibold text-[#0A0A0A]">{order.customerName}</div>
                        <div className="text-[11px] text-muted">
                          {order.customerCity}
                          {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                        </div>
                      </td>
                      <td>
                        <div className="max-w-xs truncate text-xs font-medium text-[#0A0A0A]">
                          {order.lines
                            .map((l) => `${l.name}${l.quantity > 1 ? ` ×${l.quantity}` : ""}`)
                            .join(", ") || "Jewellery Order"}
                        </div>
                        <div className="text-[11px] text-muted">
                          {order.lines.reduce((s, l) => s + l.quantity, 0)} pc(s)
                          {totalGrams > 0 ? ` · ${Math.round(totalGrams * 1000) / 1000} g net` : ""}
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            tone={
                              order.paymentMethod === "Razorpay"
                                ? "gold"
                                : order.paymentMethod === "Cash"
                                  ? "green"
                                  : "slate"
                            }
                          >
                            {order.paymentMethod}
                          </Badge>
                          <Badge
                            tone={
                              order.paymentStatus === "Paid"
                                ? "green"
                                : order.paymentStatus === "Failed"
                                  ? "red"
                                  : order.paymentStatus === "Refunded"
                                    ? "slate"
                                    : "amber"
                            }
                          >
                            {order.paymentStatus}
                          </Badge>
                        </div>
                        {order.razorpayPaymentId && (
                          <div className="mt-0.5 font-mono text-[10px] text-muted">
                            {order.razorpayPaymentId}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={order.status} />
                          {nextTransitions.length > 0 && (
                            <select
                              aria-label={`Change status for ${order.invoiceNumber}`}
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  void handleQuickStatusChange(order, e.target.value as OrderStatus);
                                }
                              }}
                              className="h-7 rounded-lg border border-[#E5DEC9] bg-white px-1.5 text-[11px] font-medium text-[#6A5F51] outline-none hover:border-[#D4AF37]"
                            >
                              <option value="">Move to…</option>
                              {nextTransitions.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="font-bold text-[#0A0A0A]">{formatPrice(order.grandTotal)}</div>
                        <div className="text-[10px] text-muted">GST {formatPrice(order.gstTotal)}</div>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openOrderModal(order)}
                            className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                          >
                            Manage
                          </button>
                          <button
                            type="button"
                            onClick={() => printOrderInvoice(order)}
                            title="Print Tax Invoice"
                            className="rounded-lg border border-[#D4AF37]/50 bg-[#FAF7F0] px-2 py-1 text-[11px] font-semibold text-[#7F5416] hover:bg-[#D4AF37]/20"
                          >
                            Invoice
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-[#EFE9DA] pt-3 text-xs">
            <span className="text-muted">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#E5DEC9] bg-white px-3 py-1 font-semibold text-[#0A0A0A] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[#E5DEC9] bg-white px-3 py-1 font-semibold text-[#0A0A0A] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Failed / Unsuccessful Payment Order List */}
      <section className="card mt-4 border-rose-200/80">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0A0A0A]">
              Failed &amp; Unpaid Orders ({failedPaymentOrders.length})
            </h2>
            <p className="text-xs text-muted">
              Orders whose payment failed or has not completed are excluded from Total Revenue until payment is confirmed.
            </p>
          </div>
          {failedPaymentOrders.length > 0 && (
            <Badge tone="red">
              {formatPrice(failedPaymentOrders.reduce((s, o) => s + o.grandTotal, 0))} uncollected
            </Badge>
          )}
        </div>

        {failedPaymentOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5DEC9] bg-[#FCFBF7] px-4 py-6 text-center text-xs text-muted">
            No failed or unpaid orders right now. Every active order has a verified Paid payment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice / Date</th>
                  <th>Customer</th>
                  <th>Payment</th>
                  <th>Order Status</th>
                  <th className="text-right">Order Amount</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {failedPaymentOrders.map((order) => (
                  <tr key={`fail-${order._id || order.invoiceNumber}`}>
                    <td>
                      <div className="font-mono text-xs font-bold text-rose-700">{order.invoiceNumber}</div>
                      <div className="text-[11px] text-muted">{formatDate(order.date)}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-[#0A0A0A]">{order.customerName}</div>
                      <div className="text-[11px] text-muted">
                        {order.customerPhone || order.customerEmail || order.customerCity || "—"}
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge tone="slate">{order.paymentMethod}</Badge>
                        <Badge tone={order.paymentStatus === "Failed" ? "red" : "amber"}>
                          {order.paymentStatus}
                        </Badge>
                      </div>
                      {order.note && (
                        <div className="mt-0.5 max-w-xs truncate text-[10px] text-rose-700">{order.note}</div>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="text-right font-semibold text-[#0A0A0A]">
                      {formatPrice(order.grandTotal)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openOrderModal(order)}
                          className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickPaymentUpdate(order, "Paid")}
                          className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Mark Paid
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Order Detail, Fulfilment & Invoice Modal */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${selectedOrder.invoiceNumber}`}
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            {/* Brand Letterhead + Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] p-3.5">
              <div className="flex items-center gap-3">
                <Image
                  src={logo}
                  alt={companyProfile.brandName}
                  width={48}
                  height={48}
                  className="h-12 w-12 shrink-0 rounded-lg border border-[#E5DEC9] bg-white object-contain p-0.5"
                />
                <div>
                  <p className="text-sm font-bold tracking-wide text-[#0A0A0A] uppercase">
                    {companyProfile.brandName}
                  </p>
                  <p className="text-[11px] text-[#7F5416]">
                    GSTIN: {companyProfile.gstin} · BIS Reg: {companyProfile.bisRegistration}
                  </p>
                  <p className="text-[10px] text-muted">{companyProfile.address}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printOrderInvoice(selectedOrder)}
                  className="rounded-xl bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-black"
                >
                  Print Tax Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#6A5F51] hover:text-[#0A0A0A]"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Order Invoice Identity */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE9DA] pb-3.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#7F5416]">
                    {selectedOrder.invoiceNumber}
                  </span>
                  <StatusBadge status={selectedOrder.status} />
                  <Badge
                    tone={
                      selectedOrder.paymentStatus === "Paid"
                        ? "green"
                        : selectedOrder.paymentStatus === "Failed"
                          ? "red"
                          : selectedOrder.paymentStatus === "Refunded"
                            ? "slate"
                            : "amber"
                    }
                  >
                    {selectedOrder.paymentMethod} · {selectedOrder.paymentStatus}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Placed on {formatDate(selectedOrder.date)}
                  {selectedOrder.branchName ? ` · Branch: ${selectedOrder.branchName}` : ""}
                  {selectedOrder.warehouseName ? ` · Vault: ${selectedOrder.warehouseName}` : ""}
                </p>
              </div>
            </div>

            {/* Fulfilment Timeline */}
            <div className="mt-4 rounded-xl border border-[#EFE9DA] bg-[#FCFBF7] p-3">
              <p className="text-[10px] font-semibold tracking-wider text-[#786D5E] uppercase">
                Fulfilment Progress
              </p>
              {selectedOrder.status === "Cancelled" || selectedOrder.status === "Returned" ? (
                <p className="mt-1.5 text-xs font-semibold text-rose-700">
                  Order marked as {selectedOrder.status}.{" "}
                  {selectedOrder.warehouseName
                    ? "Assigned warehouse stock is automatically restored."
                    : ""}
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
                  {(["Processing", "Shipped", "Delivered"] as const).map((step, i) => {
                    const currentIdx = ["Processing", "Shipped", "Delivered"].indexOf(selectedOrder.status);
                    const reached = currentIdx >= i;
                    return (
                      <div
                        key={step}
                        className={`rounded-lg border px-2 py-1.5 font-semibold ${
                          reached
                            ? "border-[#D4AF37] bg-[#F7F4EC] text-[#0A0A0A]"
                            : "border-[#EFE9DA] bg-white text-muted"
                        }`}
                      >
                        {i + 1}. {step}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Customer & Payment Metadata */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E5DEC9] p-3 text-xs">
                <p className="text-[10px] font-semibold tracking-wider text-[#786D5E] uppercase">
                  Customer &amp; Delivery
                </p>
                <p className="mt-1.5 font-bold text-[#0A0A0A]">{selectedOrder.customerName}</p>
                {selectedOrder.customerPhone && (
                  <p className="mt-0.5 text-muted">Phone: {selectedOrder.customerPhone}</p>
                )}
                {selectedOrder.customerEmail && (
                  <p className="mt-0.5 text-muted">Email: {selectedOrder.customerEmail}</p>
                )}
                <p className="mt-1 text-[#0A0A0A]">
                  {selectedOrder.shippingAddress || selectedOrder.customerCity}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5DEC9] p-3 text-xs">
                <p className="text-[10px] font-semibold tracking-wider text-[#786D5E] uppercase">
                  Payment &amp; Gateway Verification
                </p>
                <div className="mt-1.5 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted">Method</span>
                    <span className="font-semibold text-[#0A0A0A]">{selectedOrder.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Status</span>
                    <span className="font-semibold text-[#0A0A0A]">{selectedOrder.paymentStatus}</span>
                  </div>
                  {selectedOrder.razorpayOrderId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Razorpay Order</span>
                      <span className="font-mono text-[11px] text-[#7F5416]">{selectedOrder.razorpayOrderId}</span>
                    </div>
                  )}
                  {selectedOrder.razorpayPaymentId && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Razorpay Payment</span>
                      <span className="font-mono text-[11px] text-[#7F5416]">{selectedOrder.razorpayPaymentId}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Jewellery Line Items Table */}
            <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5DEC9]">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DFCF] bg-[#F7F4EC] text-[10px] font-semibold tracking-wider text-[#786D5E] uppercase">
                    <th className="px-3 py-2">Jewellery Piece</th>
                    <th className="px-2 py-2 text-right">Net Wt</th>
                    <th className="px-2 py-2 text-center">Qty</th>
                    <th className="px-2 py-2 text-right">Metal</th>
                    <th className="px-2 py-2 text-right">Making</th>
                    <th className="px-2 py-2 text-right">Stones</th>
                    <th className="px-2 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]">
                  {selectedOrder.lines.map((line, i) => (
                    <tr key={`${line.sku}-${i}`}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#0A0A0A]">{line.name}</p>
                        <p className="font-mono text-[10px] text-muted">
                          {line.sku} · {line.purity} {line.metalType}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-right text-muted">
                        {line.netWeight > 0 ? `${line.netWeight}g` : "—"}
                      </td>
                      <td className="px-2 py-2 text-center font-semibold">{line.quantity}</td>
                      <td className="px-2 py-2 text-right">{formatPrice(line.metalValue)}</td>
                      <td className="px-2 py-2 text-right">{formatPrice(line.makingCharges)}</td>
                      <td className="px-2 py-2 text-right">{formatPrice(line.stoneCharges)}</td>
                      <td className="px-2 py-2 text-right text-muted">{formatPrice(line.gst)}</td>
                      <td className="px-3 py-2 text-right font-bold text-[#0A0A0A]">
                        {formatPrice(line.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center justify-end gap-6 border-t border-[#E5DEC9] bg-[#FCFBF7] px-4 py-2.5 text-xs">
                <span>
                  Subtotal: <strong>{formatPrice(selectedOrder.subtotal)}</strong>
                </span>
                <span>
                  GST Total: <strong>{formatPrice(selectedOrder.gstTotal)}</strong>
                </span>
                <span className="text-sm font-bold text-[#7F5416]">
                  Grand Total: {formatPrice(selectedOrder.grandTotal)}
                </span>
              </div>
            </div>

            {/* Admin Fulfilment & Note Update Controls */}
            <div className="mt-4 rounded-xl border border-[#D4AF37]/40 bg-[#FAF7F0]/60 p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#0A0A0A] uppercase">
                Update Fulfilment Status &amp; Dispatch Note
              </p>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-4">
                <label className="text-[11px] font-semibold text-[#6A5F51]">
                  Order Status
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                  >
                    <option value={selectedOrder.status}>{selectedOrder.status} (Current)</option>
                    {(ALLOWED_TRANSITIONS[selectedOrder.status] ?? []).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-semibold text-[#6A5F51]">
                  Payment Status
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                  >
                    {PAYMENT_STATUSES.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                  Courier AWB / Dispatch Remark
                  <input
                    type="text"
                    maxLength={300}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="BlueDart AWB, insured hand-delivery, or showroom remark..."
                    className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                  />
                </label>
              </div>

              {(editStatus === "Cancelled" || editStatus === "Returned") &&
                selectedOrder.status !== editStatus && (
                  <p className="mt-2 text-[11px] font-medium text-amber-800">
                    Note: Moving to {editStatus} will automatically mark Paid orders as Refunded (unless changed) and restore warehouse stock if assigned.
                  </p>
                )}

              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51] hover:text-[#0A0A0A]"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={savingStatus}
                  onClick={() => void handleSaveOrderUpdate()}
                  className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {savingStatus ? "Updating..." : "Save Order Update"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Order Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create New Order"
          onClick={() => setShowCreateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateOrderSubmit}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#EFE9DA] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0A0A0A]">Create Showroom / Phone Order</h3>
                <p className="text-xs text-muted">
                  Calculates live bullion pricing &amp; GST automatically from backend catalog
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Customer Name *
                <input
                  type="text"
                  required
                  value={cCustomerName}
                  onChange={(e) => setCCustomerName(e.target.value)}
                  placeholder="Full customer name"
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Phone Number
                <input
                  type="tel"
                  value={cCustomerPhone}
                  onChange={(e) => setCCustomerPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Email
                <input
                  type="email"
                  value={cCustomerEmail}
                  onChange={(e) => setCCustomerEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51]">
                City
                <input
                  type="text"
                  value={cCustomerCity}
                  onChange={(e) => setCCustomerCity(e.target.value)}
                  placeholder="City"
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51] sm:col-span-2">
                Shipping / Billing Address
                <input
                  type="text"
                  value={cShippingAddress}
                  onChange={(e) => setCShippingAddress(e.target.value)}
                  placeholder="House / Street / Landmark / Pincode"
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Payment Method
                <select
                  value={cPaymentMethod}
                  onChange={(e) => setCPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[11px] font-semibold text-[#6A5F51]">
                Payment Status
                <select
                  value={cPaymentStatus}
                  onChange={(e) => setCPaymentStatus(e.target.value as "Paid" | "Pending")}
                  className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
              </label>

              {branches.length > 0 && (
                <label className="text-[11px] font-semibold text-[#6A5F51]">
                  Showroom Branch (Optional)
                  <select
                    value={cBranchId}
                    onChange={(e) => setCBranchId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                  >
                    <option value="">Default Branch</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {warehouses.length > 0 && (
                <label className="text-[11px] font-semibold text-[#6A5F51]">
                  Deduct Stock From Vault (Optional)
                  <select
                    value={cWarehouseId}
                    onChange={(e) => setCWarehouseId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                  >
                    <option value="">Do not deduct warehouse stock</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {/* Line Items */}
            <div className="mt-4 rounded-xl border border-[#E5DEC9] bg-[#FCFBF7] p-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wider text-[#0A0A0A] uppercase">
                  Jewellery Items ({cItems.length})
                </p>
                {catalogProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCItems((prev) => [...prev, { productId: catalogProducts[0]._id, quantity: 1 }])
                    }
                    className="rounded-lg border border-[#D4AF37]/60 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7F5416]"
                  >
                    + Add Item
                  </button>
                )}
              </div>

              {catalogProducts.length === 0 ? (
                <p className="mt-2 text-xs text-muted">
                  Sign in as Admin with live MongoDB products available to place an order.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {cItems.map((line, idx) => {
                    const selectedProd = catalogProducts.find((p) => p._id === line.productId);
                    return (
                      <div key={`${line.productId}-${idx}`} className="flex flex-wrap items-center gap-2">
                        <select
                          value={line.productId}
                          onChange={(e) =>
                            setCItems((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, productId: e.target.value } : item)),
                            )
                          }
                          className="h-9 min-w-[220px] flex-1 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                        >
                          {catalogProducts.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} ({p.sku}) · {formatPrice(p.price)}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={line.quantity}
                          onChange={(e) =>
                            setCItems((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, quantity: Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1))) }
                                  : item,
                              ),
                            )
                          }
                          className="h-9 w-16 rounded-xl border border-[#E5DEC9] bg-white px-2 text-center text-xs font-semibold text-[#0A0A0A]"
                        />
                        <span className="w-24 text-right text-xs font-bold text-[#7F5416]">
                          {formatPrice((selectedProd?.price ?? 0) * line.quantity)}
                        </span>
                        {cItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-700"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <label className="mt-3 block text-[11px] font-semibold text-[#6A5F51]">
              Order Note
              <input
                type="text"
                maxLength={300}
                value={cNote}
                onChange={(e) => setCNote(e.target.value)}
                placeholder="Gift packaging, ring engraving size, or showroom instructions..."
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>

            <div className="mt-4 flex items-center justify-between border-t border-[#EFE9DA] pt-3">
              <div className="text-xs">
                <span className="text-muted">Estimated Total: </span>
                <strong className="text-sm text-[#7F5416]">{formatPrice(createEstimateTotal)}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingOrder || catalogProducts.length === 0}
                  className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37] disabled:opacity-50"
                >
                  {creatingOrder ? "Creating..." : "Create Order"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
