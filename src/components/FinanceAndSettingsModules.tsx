"use client";

import { useEffect, useState } from "react";
import { AreaChart, BarList, ColumnChart } from "@/components/charts";
import { ProductImagesEditor } from "@/components/product-builder/ProductImagesEditor";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import {
  analyticsApi,
  financeApi,
  inventoryApi,
  isAuthenticated,
  metalRatesApi,
  paymentsApi,
  resolveMediaUrl,
  settingsApi,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import { formatCompact, formatNumber, formatPrice } from "@/lib/format";
import { previewRepricedProduct, repriceAllManagedProducts, useManagedProducts } from "@/lib/productStore";
import initialGoldRates from "@store/data/gold-rates.json";
import type {
  GoldRateHistoryEntry,
  OtherMetalCategory,
  OtherMetalRate,
  OtherMetalRateUnit,
} from "@store/lib/goldPricing";
import { site } from "@store/lib/site";
import { publishStoreSettings } from "@/lib/useStoreSettings";

type LedgerPaymentMethod = "Razorpay" | "Cash" | "UPI" | "Card" | "Bank";
type LedgerTxnType = "Sale" | "Advance" | "Cash Receipt" | "Cash Outflow" | "Purchase" | "Expense" | "Refund";
type LedgerTxnStatus = "Settled" | "Pending Balance" | "Pending" | "Refunded" | "Failed";

type LedgerRow = {
  id: string;
  recordId?: string;
  source?: string;
  date: string;
  party: string;
  paymentMethod: LedgerPaymentMethod;
  channel: string;
  type: string;
  amount: number;
  status: string;
  referenceId?: string;
  notes?: string;
  isManual?: boolean;
  receiptImage?: string;
  receiptImages?: string[];
};

function inferMethodFromText(channel: string): LedgerPaymentMethod {
  const lower = channel.toLowerCase();
  if (lower.includes("razorpay")) return "Razorpay";
  if (lower.includes("cash")) return "Cash";
  if (lower.includes("upi")) return "UPI";
  if (lower.includes("card") || lower.includes("pos")) return "Card";
  return "Bank";
}

export function FinanceLedgerView({
  mode,
}: {
  mode: "transactions" | "payments" | "expenses" | "expense-requests" | "cash-book" | "outstanding";
}) {
  const auth = useAuthSession();
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  // Legacy add state for cash-book / expenses / expense-requests
  const [party, setParty] = useState("");
  const [channel, setChannel] = useState("NEFT · HDFC");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("out");

  // Enhanced Transactions Filters & Manual Transaction Builder
  const [methodTab, setMethodTab] = useState<"all" | "Razorpay" | "Cash" | "other" | "manual">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState<"all" | "in" | "out">("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [showManualForm, setShowManualForm] = useState(false);
  const [mParty, setMParty] = useState("");
  const [mPaymentMethod, setMPaymentMethod] = useState<LedgerPaymentMethod>("Razorpay");
  const [mType, setMType] = useState<LedgerTxnType>("Sale");
  const [mDirection, setMDirection] = useState<"in" | "out">("in");
  const [mAmount, setMAmount] = useState("");
  const [mStatus, setMStatus] = useState<LedgerTxnStatus>("Settled");
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mRefId, setMRefId] = useState("");
  const [mChannel, setMChannel] = useState("");
  const [mNotes, setMNotes] = useState("");
  const [mReceiptImages, setMReceiptImages] = useState<string[]>([]);
  const [mReceiptError, setMReceiptError] = useState<string | null>(null);
  const [isUploadingCreateReceipt, setIsUploadingCreateReceipt] = useState(false);
  const [creatingManual, setCreatingManual] = useState(false);
  const [txnNotice, setTxnNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [selectedRow, setSelectedRow] = useState<LedgerRow | null>(null);
  const [editReceipts, setEditReceipts] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState("");
  const [editRefId, setEditRefId] = useState("");
  const [editReceiptError, setEditReceiptError] = useState<string | null>(null);
  const [isUploadingEditReceipt, setIsUploadingEditReceipt] = useState(false);
  const [savingReceipts, setSavingReceipts] = useState(false);

  useEffect(() => {
    if (!auth) return;
    if (mode === "expenses" || mode === "expense-requests") {
      financeApi
        .listExpenses(mode === "expense-requests" ? "?kind=request" : "")
        .then((res) => {
          if (res.items?.length) {
            setLedger(
              res.items.map((e) => {
                const ch = String(e.channel ?? "NEFT");
                return {
                  id: String(e.expenseCode ?? e._id),
                  recordId: String(e._id ?? ""),
                  source: "expense",
                  date: String(e.createdAt ?? "").slice(0, 10),
                  party: String(e.party ?? ""),
                  paymentMethod: inferMethodFromText(ch),
                  channel: ch,
                  type: "Expense",
                  amount: -Math.abs(Number(e.amount ?? 0)),
                  status: String(e.status ?? "Settled"),
                  notes: String(e.notes ?? ""),
                };
              }),
            );
          }
        })
        .catch(() => {});
    } else if (mode === "cash-book") {
      financeApi
        .listCashBook()
        .then((res) => {
          if (res.items?.length) {
            setLedger(
              res.items.map((c) => ({
                id: String(c.entryCode ?? c._id),
                recordId: String(c._id ?? ""),
                source: "cashbook",
                date: String(c.createdAt ?? "").slice(0, 10),
                party: String(c.party ?? ""),
                paymentMethod: "Cash",
                channel: "Cash Drawer",
                type: c.direction === "in" ? "Cash Receipt" : "Cash Outflow",
                amount: c.direction === "in" ? Number(c.amount ?? 0) : -Math.abs(Number(c.amount ?? 0)),
                status: "Settled",
                notes: String(c.description ?? ""),
              })),
            );
          }
        })
        .catch(() => {});
    } else if (mode === "outstanding") {
      financeApi
        .getOutstanding()
        .then((res) => {
          const rec = (res.receivables as Record<string, unknown>[] | undefined) ?? [];
          const pay = (res.payables as Record<string, unknown>[] | undefined) ?? [];
          const combined: LedgerRow[] = [
            ...rec.map((r) => ({
              id: String(r.id ?? "REC"),
              date: String(r.date ?? "").slice(0, 10),
              party: String(r.party ?? "Customer"),
              paymentMethod: "Bank" as const,
              channel: "Customer Receivable",
              type: "Advance",
              amount: Number(r.amount ?? 0),
              status: "Pending Balance",
            })),
            ...pay.map((p) => ({
              id: String(p.id ?? "PAY"),
              date: new Date().toISOString().slice(0, 10),
              party: String(p.party ?? "Supplier"),
              paymentMethod: "Bank" as const,
              channel: "Supplier Payable",
              type: "Purchase",
              amount: -Math.abs(Number(p.amount ?? 0)),
              status: "Pending Balance",
            })),
          ];
          if (combined.length > 0) setLedger(combined);
        })
        .catch(() => {});
    } else {
      financeApi
        .listTransactions()
        .then((res) => {
          if (res.items?.length) {
            setLedger(
              res.items.map((t) => {
                const ch = String(t.channel ?? "");
                const methodRaw = String(t.paymentMethod ?? "");
                const method = (["Razorpay", "Cash", "UPI", "Card", "Bank"].includes(methodRaw)
                  ? methodRaw
                  : inferMethodFromText(ch)) as LedgerPaymentMethod;
                const receiptImagesRaw = Array.isArray(t.receiptImages)
                  ? t.receiptImages.map((u) => String(u ?? "").trim()).filter(Boolean)
                  : [];
                const receiptImage = t.receiptImage
                  ? String(t.receiptImage).trim()
                  : receiptImagesRaw[0];
                const receiptImages =
                  receiptImagesRaw.length > 0
                    ? receiptImagesRaw
                    : receiptImage
                      ? [receiptImage]
                      : [];
                return {
                  id: String(t.id ?? ""),
                  recordId: t.recordId ? String(t.recordId) : undefined,
                  source: t.source ? String(t.source) : undefined,
                  date: String(t.date ?? ""),
                  party: String(t.party ?? ""),
                  paymentMethod: method,
                  channel: ch,
                  type: String(t.type ?? "Sale"),
                  amount: Number(t.amount ?? 0),
                  status: String(t.status ?? "Settled"),
                  referenceId: t.referenceId ? String(t.referenceId) : undefined,
                  notes: t.notes ? String(t.notes) : undefined,
                  isManual: Boolean(t.isManual),
                  receiptImage: receiptImage || undefined,
                  receiptImages,
                };
              }),
            );
          }
        })
        .catch(() => {});
    }
  }, [auth, mode]);

  const titles: Record<typeof mode, { title: string; subtitle: string }> = {
    transactions: {
      title: "Transactions",
      subtitle: "Unified Razorpay, Cash, UPI, Card & Bank ledger with manual entry creation",
    },
    payments: { title: "Payments", subtitle: "Customer UPI, Razorpay, POS card, cash, and RTGS payment settlements" },
    expenses: { title: "Expenses", subtitle: "Hallmarking, vault insurance, showroom rent, and operational outflows" },
    "expense-requests": { title: "Expense Requests", subtitle: "Branch petty-cash & vendor reimbursement approvals" },
    "cash-book": { title: "Cash Book", subtitle: "Daily counter cash receipts, drawer opening & closing balance" },
    outstanding: { title: "Outstanding Payments", subtitle: "Pending customer advances and supplier credit payables" },
  };

  const addEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!party.trim() || !num || num <= 0) return;

    if (mode === "cash-book") {
      let id = `CSH-${Date.now().toString().slice(-4)}`;
      if (auth) {
        try {
          const created = await financeApi.createCashBookEntry({ direction, party: party.trim(), amount: num });
          id = String(created.entryCode ?? id);
        } catch {}
      }
      setLedger((prev) => [
        {
          id,
          date: new Date().toISOString().slice(0, 10),
          party: party.trim(),
          paymentMethod: "Cash",
          channel: "Cash Drawer",
          type: direction === "in" ? "Cash Receipt" : "Cash Outflow",
          amount: direction === "in" ? num : -num,
          status: "Settled",
        },
        ...prev,
      ]);
    } else {
      let id = `EXP-${Date.now().toString().slice(-4)}`;
      const isReq = mode === "expense-requests";
      if (auth) {
        try {
          const created = await financeApi.createExpense({
            kind: isReq ? "request" : "expense",
            party: party.trim(),
            channel: channel.trim() || "NEFT",
            amount: num,
          });
          id = String(created.expenseCode ?? id);
        } catch {}
      }
      setLedger((prev) => [
        {
          id,
          date: new Date().toISOString().slice(0, 10),
          party: party.trim(),
          paymentMethod: inferMethodFromText(channel),
          channel: channel.trim() || "NEFT",
          type: "Expense",
          amount: -num,
          status: isReq ? "Pending" : "Settled",
        },
        ...prev,
      ]);
    }
    setParty("");
    setAmount("");
  };

  const getRowReceipts = (row: LedgerRow): string[] => {
    const list = [...(row.receiptImages ?? []), ...(row.receiptImage ? [row.receiptImage] : [])]
      .map((u) => u.trim())
      .filter(Boolean);
    return Array.from(new Set(list));
  };

  const openRowModal = (row: LedgerRow) => {
    setEditReceipts(getRowReceipts(row));
    setEditNotes(row.notes ?? "");
    setEditRefId(row.referenceId ?? "");
    setEditReceiptError(null);
    setSelectedRow(row);
  };

  const uploadReceiptFiles = async (
    files: FileList | null,
    appendUrls: (urls: string[]) => void,
    setError: (msg: string | null) => void,
    setBusy: (busy: boolean) => void,
  ) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);

    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 8 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds 8 MB limit.`);
        }
        if (isAuthenticated()) {
          const { url } = await uploadsApi.uploadFile(file, "general");
          if (url) uploaded.push(url);
        } else {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
            reader.readAsDataURL(file);
          });
          if (dataUrl) uploaded.push(dataUrl);
        }
      }
      if (uploaded.length > 0) appendUrls(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload bill / receipt image.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateManualTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(mAmount) || 0);
    if (!mParty.trim() || num <= 0) {
      setTxnNotice({ tone: "error", text: "Please enter a valid party name and positive INR amount." });
      return;
    }

    setCreatingManual(true);
    setTxnNotice(null);
    const resolvedChannel = mChannel.trim() || `${mPaymentMethod} · Manual`;
    const normalizedReceipts = Array.from(new Set(mReceiptImages.map((u) => u.trim()).filter(Boolean)));

    try {
      let createdRow: LedgerRow = {
        id: `TXN-${Date.now().toString().slice(-4)}`,
        date: mDate || new Date().toISOString().slice(0, 10),
        party: mParty.trim(),
        paymentMethod: mPaymentMethod,
        channel: resolvedChannel,
        type: mType,
        amount: mDirection === "in" ? num : -num,
        status: mStatus,
        referenceId: mRefId.trim() || undefined,
        notes: mNotes.trim() || undefined,
        source: "manual",
        isManual: true,
        receiptImage: normalizedReceipts[0] || undefined,
        receiptImages: normalizedReceipts,
      };

      if (auth) {
        const res = await financeApi.createTransaction({
          date: createdRow.date,
          party: createdRow.party,
          paymentMethod: mPaymentMethod,
          channel: resolvedChannel,
          type: mType,
          direction: mDirection,
          amount: num,
          status: mStatus,
          referenceId: mRefId.trim() || undefined,
          notes: mNotes.trim() || undefined,
          receiptImage: normalizedReceipts[0] || undefined,
          receiptImages: normalizedReceipts,
        });
        const savedList = Array.isArray(res.receiptImages)
          ? res.receiptImages.map((u) => String(u ?? "").trim()).filter(Boolean)
          : normalizedReceipts;
        const savedPrimary = res.receiptImage ? String(res.receiptImage).trim() : savedList[0];
        createdRow = {
          ...createdRow,
          id: String(res.id ?? createdRow.id),
          recordId: res.recordId ? String(res.recordId) : undefined,
          receiptImage: savedPrimary || undefined,
          receiptImages: savedList,
        };
      }

      setLedger((prev) => [createdRow, ...prev]);
      setTxnNotice({ tone: "success", text: `Recorded manual ${mPaymentMethod} transaction ${createdRow.id}.` });
      setMParty("");
      setMAmount("");
      setMRefId("");
      setMChannel("");
      setMNotes("");
      setMReceiptImages([]);
      setMReceiptError(null);
      setShowManualForm(false);
    } catch (err) {
      setTxnNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save manual transaction.",
      });
    } finally {
      setCreatingManual(false);
    }
  };

  const handleSaveManualDetails = async () => {
    if (!selectedRow) return;
    setSavingReceipts(true);
    setEditReceiptError(null);

    const normalizedReceipts = Array.from(new Set(editReceipts.map((u) => u.trim()).filter(Boolean)));
    const nextPrimaryReceipt = normalizedReceipts[0] || "";
    const nextNotes = editNotes.trim();
    const nextRef = editRefId.trim();

    try {
      if (auth && selectedRow.recordId && selectedRow.isManual) {
        await financeApi.updateTransaction(selectedRow.recordId, {
          notes: nextNotes,
          referenceId: nextRef,
          receiptImage: nextPrimaryReceipt,
          receiptImages: normalizedReceipts,
        });
      }

      const updatedRow: LedgerRow = {
        ...selectedRow,
        notes: nextNotes || undefined,
        referenceId: nextRef || undefined,
        receiptImage: nextPrimaryReceipt || undefined,
        receiptImages: normalizedReceipts,
      };
      setLedger((prev) => prev.map((r) => (r.id === updatedRow.id ? updatedRow : r)));
      setSelectedRow(updatedRow);
      setTxnNotice({
        tone: "success",
        text: `Updated bill & receipt details for ${updatedRow.id}.`,
      });
    } catch (err) {
      setEditReceiptError(err instanceof Error ? err.message : "Could not update bill & receipt.");
    } finally {
      setSavingReceipts(false);
    }
  };

  const handleUpdateManualStatus = async (row: LedgerRow, nextStatus: LedgerTxnStatus) => {
    if (auth && row.recordId && row.isManual) {
      try {
        await financeApi.updateTransactionStatus(row.recordId, { status: nextStatus });
      } catch (err) {
        setTxnNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Could not update status.",
        });
        return;
      }
    }
    setLedger((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: nextStatus } : r)));
    if (selectedRow?.id === row.id) {
      setSelectedRow({ ...selectedRow, status: nextStatus });
    }
  };

  const handleDeleteManualRow = async (row: LedgerRow) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete manual transaction ${row.id} (${row.party})?`)
    ) {
      return;
    }
    if (auth && row.recordId && row.isManual) {
      try {
        await financeApi.deleteTransaction(row.recordId);
      } catch (err) {
        setTxnNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Could not delete transaction.",
        });
        return;
      }
    }
    setLedger((prev) => prev.filter((r) => r.id !== row.id));
    if (selectedRow?.id === row.id) setSelectedRow(null);
    setTxnNotice({ tone: "success", text: `Deleted manual transaction ${row.id}.` });
  };

  const baseRows =
    mode === "expenses" || mode === "expense-requests"
      ? ledger.filter((t) => t.amount < 0)
      : mode === "payments"
        ? ledger.filter((t) => t.amount > 0)
        : mode === "outstanding"
          ? ledger.filter((t) => t.status !== "Settled" || t.type === "Purchase")
          : ledger;

  const isTransactionsMode = mode === "transactions" || mode === "payments";

  const rows = baseRows.filter((t) => {
    if (!isTransactionsMode) return true;
    if (methodTab === "Razorpay" && t.paymentMethod !== "Razorpay") return false;
    if (methodTab === "Cash" && t.paymentMethod !== "Cash") return false;
    if (methodTab === "other" && (t.paymentMethod === "Razorpay" || t.paymentMethod === "Cash")) return false;
    if (methodTab === "manual" && !t.isManual) return false;
    if (typeFilter !== "all" && t.type !== typeFilter) return false;
    if (directionFilter === "in" && t.amount < 0) return false;
    if (directionFilter === "out" && t.amount >= 0) return false;
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (dateFrom && t.date < dateFrom) return false;
    if (dateTo && t.date > dateTo) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const text = `${t.id} ${t.party} ${t.channel} ${t.referenceId ?? ""} ${t.notes ?? ""} ${t.type}`.toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });

  const exportCsv = () => {
    const header = ["Txn ID", "Date", "Party", "Method", "Channel", "Type", "Status", "Amount (INR)", "Reference", "Notes"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.date,
          r.party,
          r.paymentMethod,
          r.channel,
          r.type,
          r.status,
          String(r.amount),
          r.referenceId ?? "",
          r.notes ?? "",
        ]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setMethodTab("all");
    setSearchQuery("");
    setTypeFilter("all");
    setDirectionFilter("all");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
  };

  const inflow = rows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const outflow = Math.abs(rows.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0));
  const razorpayRows = baseRows.filter((t) => t.paymentMethod === "Razorpay");
  const razorpaySum = razorpayRows.reduce((s, t) => s + t.amount, 0);
  const cashRows = baseRows.filter((t) => t.paymentMethod === "Cash");
  const cashSum = cashRows.reduce((s, t) => s + t.amount, 0);
  const showAddForm = mode === "expenses" || mode === "expense-requests" || mode === "cash-book";

  return (
    <>
      <PageHeader
        title={titles[mode].title}
        subtitle={titles[mode].subtitle}
        badge={`${rows.length} entries`}
        actions={
          isTransactionsMode ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportCsv}
                className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:border-primary"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm((prev) => !prev)}
                className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90"
              >
                {showManualForm ? "Close Entry Form" : "+ Manual Transaction"}
              </button>
            </div>
          ) : undefined
        }
      />

      {txnNotice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            txnNotice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{txnNotice.text}</span>
          <button type="button" onClick={() => setTxnNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {isTransactionsMode ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Filtered Inflow" value={formatCompact(inflow)} hint="receipts & sales" />
          <StatCard label="Filtered Outflow" value={formatCompact(outflow)} hint="bullion & expenses" />
          <StatCard label="Net Balance" value={formatCompact(inflow - outflow)} hint={`${rows.length} matching rows`} />
          <StatCard label="Razorpay Ledger" value={formatCompact(razorpaySum)} hint={`${razorpayRows.length} Razorpay txn(s)`} />
          <StatCard label="Cash Ledger" value={formatCompact(cashSum)} hint={`${cashRows.length} Cash txn(s)`} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Total Inflow" value={formatCompact(inflow)} hint="sales & advances" />
          <StatCard label="Total Outflow" value={formatCompact(outflow)} hint="bullion & expenses" />
          <StatCard label="Net Balance" value={formatCompact(inflow - outflow)} hint={`${rows.length} ledger rows`} />
        </div>
      )}

      {/* Manual Transaction Creation Panel (Razorpay, Cash, UPI, Card, Bank) */}
      {isTransactionsMode && showManualForm && (
        <form
          onSubmit={handleCreateManualTransaction}
          className="mt-4 overflow-hidden rounded-2xl border border-[#D4AF37]/50 bg-white shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] bg-[#FCFBF7] px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0A0A0A]">Record Manual Transaction</h2>
              <p className="text-[11px] text-[#786D5E]">
                Add Razorpay settlement, counter Cash receipt/outflow, UPI, Card POS, or Bank NEFT/RTGS entry
              </p>
            </div>
            <span className="rounded-full bg-[#F7F4EC] px-2.5 py-0.5 text-[10px] font-semibold text-[#7F5416]">
              Manual Ledger Entry
            </span>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Party / Customer / Vendor *
              <input
                type="text"
                required
                value={mParty}
                onChange={(e) => setMParty(e.target.value)}
                placeholder="e.g. Aarav Shah / Kashi Bullion"
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Payment Method *
              <select
                value={mPaymentMethod}
                onChange={(e) => setMPaymentMethod(e.target.value as LedgerPaymentMethod)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              >
                <option value="Razorpay">Razorpay (Online / Link)</option>
                <option value="Cash">Cash (Showroom Drawer)</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card / POS</option>
                <option value="Bank">Bank (NEFT / RTGS / IMPS)</option>
              </select>
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Transaction Type
              <select
                value={mType}
                onChange={(e) => {
                  const nextType = e.target.value as LedgerTxnType;
                  setMType(nextType);
                  if (["Purchase", "Expense", "Cash Outflow", "Refund"].includes(nextType)) {
                    setMDirection("out");
                  } else {
                    setMDirection("in");
                  }
                }}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              >
                <option value="Sale">Sale</option>
                <option value="Advance">Customer Advance</option>
                <option value="Cash Receipt">Cash Receipt</option>
                <option value="Cash Outflow">Cash Outflow</option>
                <option value="Purchase">Bullion / Stock Purchase</option>
                <option value="Expense">Expense</option>
                <option value="Refund">Refund</option>
              </select>
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Direction
              <select
                value={mDirection}
                onChange={(e) => setMDirection(e.target.value as "in" | "out")}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              >
                <option value="in">Inflow (+ Credit / Receipt)</option>
                <option value="out">Outflow (− Debit / Payout)</option>
              </select>
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Amount (₹ INR) *
              <input
                type="number"
                min={1}
                step="1"
                required
                value={mAmount}
                onChange={(e) => setMAmount(e.target.value)}
                placeholder="e.g. 45000"
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Status
              <select
                value={mStatus}
                onChange={(e) => setMStatus(e.target.value as LedgerTxnStatus)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              >
                <option value="Settled">Settled</option>
                <option value="Pending Balance">Pending Balance</option>
                <option value="Pending">Pending</option>
                <option value="Refunded">Refunded</option>
                <option value="Failed">Failed</option>
              </select>
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              Date
              <input
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              />
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
              {mPaymentMethod === "Razorpay" ? "Razorpay Payment / Order ID" : "Reference / Receipt No."}
              <input
                type="text"
                value={mRefId}
                onChange={(e) => setMRefId(e.target.value)}
                placeholder={mPaymentMethod === "Razorpay" ? "e.g. pay_Q8x... / order_..." : "e.g. RCP-2026-104"}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase sm:col-span-2">
              Channel / Branch Label (Optional)
              <input
                type="text"
                value={mChannel}
                onChange={(e) => setMChannel(e.target.value)}
                placeholder={`Defaults to "${mPaymentMethod} · Manual" (e.g. Cash · Hazratganj)`}
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>

            <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase sm:col-span-2">
              Notes / Remarks
              <input
                type="text"
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                placeholder="Order invoice, customer advance note, or settlement remark..."
                className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
              />
            </label>
          </div>

          <div className="border-t border-[#EFE9DA] bg-[#FCFBF7]/60 p-4">
            <ProductImagesEditor
              images={mReceiptImages}
              presets={[]}
              uploadError={mReceiptError}
              isUploading={isUploadingCreateReceipt}
              headingLabel="Bill & Receipt Images"
              helperText="Upload tax invoice, customer bill, UPI screenshot, or payment receipt (optional)."
              primaryBadgeLabel="Primary Bill"
              anglePrefix="Receipt"
              onUploadFiles={(files) =>
                uploadReceiptFiles(
                  files,
                  (urls) => setMReceiptImages((prev) => Array.from(new Set([...prev, ...urls])).slice(0, 12)),
                  setMReceiptError,
                  setIsUploadingCreateReceipt,
                )
              }
              onChangeImages={setMReceiptImages}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#EFE9DA] bg-[#FCFBF7] px-4 py-3">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-medium text-[#6A5F51] hover:text-[#0A0A0A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingManual || isUploadingCreateReceipt}
              className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {creatingManual ? "Saving..." : "+ Save Manual Transaction"}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Filter Bar for Transactions & Payments */}
      {isTransactionsMode && (
        <section className="card mt-4 space-y-3">
          {/* Payment Channel Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${baseRows.length})` },
                  { id: "Razorpay", label: `Razorpay (${razorpayRows.length})` },
                  { id: "Cash", label: `Cash (${cashRows.length})` },
                  {
                    id: "other",
                    label: `UPI / Card / Bank (${baseRows.filter((t) => t.paymentMethod !== "Razorpay" && t.paymentMethod !== "Cash").length})`,
                  },
                  { id: "manual", label: `Manual (${baseRows.filter((t) => t.isManual).length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMethodTab(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    methodTab === tab.id
                      ? "bg-[#0A0A0A] text-[#D4AF37]"
                      : "border border-[#E5DEC9] bg-[#FCFBF7] text-[#6A5F51] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(methodTab !== "all" ||
              searchQuery ||
              typeFilter !== "all" ||
              directionFilter !== "all" ||
              statusFilter !== "all" ||
              dateFrom ||
              dateTo) && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#7F5416] hover:underline"
              >
                Reset All Filters
              </button>
            )}
          </div>

          {/* Search & Attribute Filters */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Txn ID, party, Razorpay ID..."
              className="h-9 rounded-xl border border-line bg-canvas/50 px-3 text-xs outline-none focus:border-primary lg:col-span-2"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-xl border border-line bg-white px-2.5 text-xs outline-none focus:border-primary"
            >
              <option value="all">All Types</option>
              <option value="Sale">Sale</option>
              <option value="Advance">Advance</option>
              <option value="Cash Receipt">Cash Receipt</option>
              <option value="Cash Outflow">Cash Outflow</option>
              <option value="Purchase">Purchase</option>
              <option value="Expense">Expense</option>
              <option value="Refund">Refund</option>
            </select>
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as "all" | "in" | "out")}
              className="h-9 rounded-xl border border-line bg-white px-2.5 text-xs outline-none focus:border-primary"
            >
              <option value="all">All Flows</option>
              <option value="in">Inflow (+)</option>
              <option value="out">Outflow (−)</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-xl border border-line bg-white px-2.5 text-xs outline-none focus:border-primary"
            >
              <option value="all">All Statuses</option>
              <option value="Settled">Settled</option>
              <option value="Pending Balance">Pending Balance</option>
              <option value="Pending">Pending</option>
              <option value="Refunded">Refunded</option>
              <option value="Failed">Failed</option>
            </select>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                aria-label="From date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-full rounded-xl border border-line bg-white px-2 text-[11px] outline-none focus:border-primary"
              />
              <input
                type="date"
                aria-label="To date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-full rounded-xl border border-line bg-white px-2 text-[11px] outline-none focus:border-primary"
              />
            </div>
          </div>
        </section>
      )}

      {showAddForm && (
        <form onSubmit={addEntry} className="card mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            value={party}
            onChange={(e) => setParty(e.target.value)}
            placeholder={mode === "cash-book" ? "Customer / Counter party" : "Vendor / Expense party"}
            className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
          />
          {mode === "cash-book" ? (
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as "in" | "out")}
              className="h-10 rounded-xl border border-line bg-white px-3 text-sm"
            >
              <option value="in">Cash Receipt (+)</option>
              <option value="out">Cash Outflow (-)</option>
            </select>
          ) : (
            <input
              type="text"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              placeholder="Channel (NEFT / Cash)"
              className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
            />
          )}
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹)"
            className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
          />
          <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
            + Record Entry
          </button>
        </form>
      )}

      <section className="card mt-4">
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-canvas/40 py-10 text-center text-xs text-muted">
            No transactions match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Txn ID</th>
                  <th>Date</th>
                  <th>Party</th>
                  <th>Method &amp; Channel</th>
                  <th>Type</th>
                  <th>Status</th>
                  {isTransactionsMode && <th>Bill / Receipt</th>}
                  <th className="text-right">Amount</th>
                  {isTransactionsMode && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((txn) => (
                  <tr key={`${txn.id}-${txn.date}-${txn.amount}`}>
                    <td>
                      <div className="font-mono text-xs text-primary-dark">{txn.id}</div>
                      {txn.referenceId && txn.referenceId !== txn.id && (
                        <div className="font-mono text-[10px] text-muted">{txn.referenceId}</div>
                      )}
                    </td>
                    <td className="text-muted">{txn.date}</td>
                    <td>
                      <div className="font-semibold text-ink">{txn.party}</div>
                      {txn.notes && <div className="max-w-48 truncate text-[11px] text-muted">{txn.notes}</div>}
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            txn.paymentMethod === "Razorpay"
                              ? "gold"
                              : txn.paymentMethod === "Cash"
                                ? "green"
                                : "slate"
                          }
                        >
                          {txn.paymentMethod}
                        </Badge>
                        <span className="text-xs text-muted">{txn.channel}</span>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Badge tone={txn.amount >= 0 ? "green" : "amber"}>{txn.type}</Badge>
                        {txn.isManual && <Badge tone="slate">Manual</Badge>}
                      </div>
                    </td>
                    <td>
                      {isTransactionsMode && txn.isManual ? (
                        <select
                          aria-label={`Status for ${txn.id}`}
                          value={txn.status}
                          onChange={(e) => void handleUpdateManualStatus(txn, e.target.value as LedgerTxnStatus)}
                          className="h-7 rounded-lg border border-[#E5DEC9] bg-white px-2 text-[11px] font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                        >
                          <option value="Settled">Settled</option>
                          <option value="Pending Balance">Pending Balance</option>
                          <option value="Pending">Pending</option>
                          <option value="Refunded">Refunded</option>
                          <option value="Failed">Failed</option>
                        </select>
                      ) : (
                        <Badge tone={txn.status === "Settled" ? "green" : txn.status === "Failed" ? "red" : "amber"}>
                          {txn.status}
                        </Badge>
                      )}
                    </td>
                    {isTransactionsMode && (
                      <td>
                        {(() => {
                          const receipts = getRowReceipts(txn);
                          if (receipts.length > 0) {
                            return (
                              <button
                                type="button"
                                onClick={() => openRowModal(txn)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={resolveMediaUrl(receipts[0])}
                                  alt={`Bill for ${txn.id}`}
                                  className="h-5 w-5 rounded border border-[#E5DEC9] object-cover"
                                />
                                <span>{receipts.length === 1 ? "1 Bill" : `${receipts.length} Bills`}</span>
                              </button>
                            );
                          }
                          return txn.isManual ? (
                            <button
                              type="button"
                              onClick={() => openRowModal(txn)}
                              className="rounded-lg border border-dashed border-[#D4AF37]/60 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-semibold text-[#7F5416] hover:bg-[#D4AF37]/15"
                            >
                              + Bill
                            </button>
                          ) : (
                            <span className="text-[11px] text-muted">—</span>
                          );
                        })()}
                      </td>
                    )}
                    <td className={`text-right font-semibold ${txn.amount >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {txn.amount >= 0 ? `+${formatPrice(txn.amount)}` : `-${formatPrice(Math.abs(txn.amount))}`}
                    </td>
                    {isTransactionsMode && (
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openRowModal(txn)}
                            className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                          >
                            Details
                          </button>
                          {txn.isManual && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteManualRow(txn)}
                              title="Delete manual entry"
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Transaction Detail Modal */}
      {selectedRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Transaction ${selectedRow.id}`}
          onClick={() => setSelectedRow(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4AF37]/40 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#7F5416]">{selectedRow.id}</p>
                <h3 className="mt-0.5 text-base font-bold text-[#0A0A0A]">{selectedRow.party}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-lg border border-[#E5DEC9] px-2.5 py-1 text-xs font-semibold text-[#6A5F51] hover:text-[#0A0A0A]"
              >
                ✕
              </button>
            </div>

            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted">Amount</dt>
                <dd className={`font-bold ${selectedRow.amount >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {selectedRow.amount >= 0
                    ? `+${formatPrice(selectedRow.amount)}`
                    : `-${formatPrice(Math.abs(selectedRow.amount))}`}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Payment Method</dt>
                <dd className="font-semibold text-ink">{selectedRow.paymentMethod}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Channel</dt>
                <dd className="text-ink">{selectedRow.channel}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Type / Source</dt>
                <dd className="text-ink">
                  {selectedRow.type} {selectedRow.isManual ? "(Manual Entry)" : selectedRow.source ? `(${selectedRow.source})` : ""}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Date</dt>
                <dd className="text-ink">{selectedRow.date}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd className="font-semibold text-ink">{selectedRow.status}</dd>
              </div>
              {!selectedRow.isManual && selectedRow.referenceId && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Reference / Gateway ID</dt>
                  <dd className="font-mono text-[11px] text-[#7F5416]">{selectedRow.referenceId}</dd>
                </div>
              )}
              {!selectedRow.isManual && selectedRow.notes && (
                <div className="border-t border-[#EFE9DA] pt-2">
                  <dt className="text-muted">Notes</dt>
                  <dd className="mt-1 text-ink">{selectedRow.notes}</dd>
                </div>
              )}
            </dl>

            {selectedRow.isManual ? (
              <div className="mt-4 space-y-3 border-t border-[#EFE9DA] pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
                    Reference / Bill No.
                    <input
                      type="text"
                      value={editRefId}
                      onChange={(e) => setEditRefId(e.target.value)}
                      placeholder="INV-2026-104 / UTR"
                      className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                    />
                  </label>
                  <label className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
                    Notes / Remarks
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Invoice or settlement remarks..."
                      className="mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                    />
                  </label>
                </div>

                <ProductImagesEditor
                  images={editReceipts}
                  presets={[]}
                  uploadError={editReceiptError}
                  isUploading={isUploadingEditReceipt}
                  headingLabel="Bill & Receipt Images"
                  helperText="Attach, reorder, replace, or remove bills & payment receipts for this manual entry."
                  primaryBadgeLabel="Primary Bill"
                  anglePrefix="Receipt"
                  onUploadFiles={(files) =>
                    uploadReceiptFiles(
                      files,
                      (urls) => setEditReceipts((prev) => Array.from(new Set([...prev, ...urls])).slice(0, 12)),
                      setEditReceiptError,
                      setIsUploadingEditReceipt,
                    )
                  }
                  onChangeImages={setEditReceipts}
                />
              </div>
            ) : (
              getRowReceipts(selectedRow).length > 0 && (
                <div className="mt-4 border-t border-[#EFE9DA] pt-3">
                  <p className="text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
                    Bill &amp; Receipt Images ({getRowReceipts(selectedRow).length})
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {getRowReceipts(selectedRow).map((url, idx) => (
                      <a
                        key={`${url}-${idx}`}
                        href={resolveMediaUrl(url)}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative aspect-square overflow-hidden rounded-xl border border-[#E5DEC9] bg-[#FDFBF7]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(url)}
                          alt={`Bill ${idx + 1}`}
                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )
            )}

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE9DA] pt-3">
              {selectedRow.isManual && (
                <button
                  type="button"
                  onClick={() => void handleDeleteManualRow(selectedRow)}
                  className="mr-auto rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Delete Entry
                </button>
              )}
              {selectedRow.isManual && (
                <button
                  type="button"
                  disabled={savingReceipts || isUploadingEditReceipt}
                  onClick={() => void handleSaveManualDetails()}
                  className="rounded-xl border border-[#D4AF37]/60 bg-[#FAF7F0] px-4 py-1.5 text-xs font-semibold text-[#7F5416] hover:bg-[#D4AF37]/20 disabled:opacity-50"
                >
                  {savingReceipts ? "Saving..." : "Save Bill & Receipt"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="rounded-xl bg-[#0A0A0A] px-4 py-1.5 text-xs font-semibold text-[#D4AF37]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BankAccountsView() {
  const auth = useAuthSession();
  const [accounts, setAccounts] = useState<
    { id: string; bank: string; account: string; branch: string; type: string; balance: number }[]
  >([]);
  const [bank, setBank] = useState("");
  const [accountMask, setAccountMask] = useState("");
  const [balance, setBalance] = useState("");

  useEffect(() => {
    if (!auth) return;
    financeApi
      .listBankAccounts()
      .then((res) => {
        setAccounts(
          (res.items ?? []).map((b) => ({
            id: String(b._id ?? ""),
            bank: String(b.bank ?? ""),
            account: String(b.accountNumberMasked ?? "•••• 0000"),
            branch: String(b.branch ?? "Main"),
            type: String(b.type ?? "Current Account"),
            balance: Number(b.balance ?? 0),
          })),
        );
      })
      .catch(() => {});
  }, [auth]);

  const addBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bank.trim() || !accountMask.trim()) return;
    const bal = Number(balance) || 0;
    let id = `BNK-0${accounts.length + 1}`;
    if (auth) {
      try {
        const res = await financeApi.createBankAccount({
          bank: bank.trim(),
          accountNumberMasked: accountMask.trim(),
          balance: bal,
          branch: "Main",
        });
        id = String(res._id ?? id);
      } catch {}
    }
    setAccounts((prev) => [
      ...prev,
      { id, bank: bank.trim(), account: accountMask.trim(), branch: "Main", type: "Current Account", balance: bal },
    ]);
    setBank("");
    setAccountMask("");
    setBalance("");
  };

  const totalBalance = accounts.reduce((sum, b) => sum + b.balance, 0);
  return (
    <>
      <PageHeader title="Bank Accounts" subtitle="Connected showroom settlement and bullion accounts" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Combined Balance" value={formatCompact(totalBalance)} hint={`across ${accounts.length} active account${accounts.length === 1 ? "" : "s"}`} />
        <StatCard label="Primary POS Bank" value={accounts[0]?.bank ?? "—"} hint="settlement account" />
        <StatCard label="Bullion RTGS Bank" value={accounts[1]?.bank ?? "—"} hint="corporate account" />
      </div>

      <form onSubmit={addBank} className="card mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          required
          value={bank}
          onChange={(e) => setBank(e.target.value)}
          placeholder="Bank name (e.g. Axis Bank)"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="text"
          required
          value={accountMask}
          onChange={(e) => setAccountMask(e.target.value)}
          placeholder="Account (e.g. •••• 9912)"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="number"
          value={balance}
          onChange={(e) => setBalance(e.target.value)}
          placeholder="Balance (₹)"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          + Add Bank Account
        </button>
      </form>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {accounts.map((acc) => (
          <Card key={acc.id} title={acc.bank} subtitle={`${acc.type} · ${acc.account}`}>
            <p className="text-2xl font-semibold text-primary-dark">{formatPrice(acc.balance)}</p>
            <p className="mt-2 text-xs text-muted">{acc.branch}</p>
          </Card>
        ))}
      </div>
    </>
  );
}

export function GstReportsView() {
  const auth = useAuthSession();
  const [report, setReport] = useState({
    taxableTurnover: 0,
    outputGst: 0,
    cgst: 0,
    sgst: 0,
    inputTaxCredit: 0,
    netGstPayable: 0,
  });

  useEffect(() => {
    if (!auth) return;
    financeApi
      .getGstReport()
      .then((res) => {
        setReport({
          taxableTurnover: Number(res.taxableTurnover ?? 0),
          outputGst: Number(res.outputGst ?? 0),
          cgst: Number(res.cgst ?? 0),
          sgst: Number(res.sgst ?? 0),
          inputTaxCredit: Number(res.inputTaxCredit ?? 0),
          netGstPayable: Number(res.netGstPayable ?? 0),
        });
      })
      .catch(() => {});
  }, [auth]);

  return (
    <>
      <PageHeader title="GST Reports" subtitle="GSTR-1 & GSTR-3B summary for 3% bullion GST and 5% making charges" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Taxable Turnover" value={formatCompact(report.taxableTurnover)} hint="HSN 7113 gold jewellery" />
        <StatCard
          label="Output GST (3%)"
          value={formatCompact(report.outputGst)}
          hint={`CGST ${formatCompact(report.cgst)} + SGST ${formatCompact(report.sgst)}`}
        />
        <StatCard label="Input Tax Credit" value={formatCompact(report.inputTaxCredit)} hint="bullion & hallmarking ITC" />
        <StatCard label="Net GST Payable" value={formatCompact(report.netGstPayable)} hint="due 20th of next month" />
      </div>
      <section className="card mt-4">
        <h2 className="card-title mb-3">HSN-Wise GST Breakdown</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>HSN Code</th>
                <th>Description</th>
                <th>GST Rate</th>
                <th className="text-right">Taxable Value</th>
                <th className="text-right">CGST</th>
                <th className="text-right">SGST</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-mono text-xs font-semibold text-primary-dark">7113</td>
                <td className="font-semibold">Articles of Gold Jewellery (22K &amp; 18K)</td>
                <td>
                  <Badge tone="gold">3%</Badge>
                </td>
                <td className="text-right">{formatPrice(Math.round(report.taxableTurnover * 0.92))}</td>
                <td className="text-right">{formatPrice(Math.round(report.cgst * 0.92))}</td>
                <td className="text-right">{formatPrice(Math.round(report.sgst * 0.92))}</td>
              </tr>
              <tr>
                <td className="font-mono text-xs font-semibold text-primary-dark">9988</td>
                <td className="font-semibold">Jewellery Making &amp; Job Work Charges</td>
                <td>
                  <Badge tone="gold">5%</Badge>
                </td>
                <td className="text-right">{formatPrice(Math.round(report.taxableTurnover * 0.08))}</td>
                <td className="text-right">{formatPrice(Math.round(report.cgst * 0.08))}</td>
                <td className="text-right">{formatPrice(Math.round(report.sgst * 0.08))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function ProfitLossView() {
  const auth = useAuthSession();
  const [pnl, setPnl] = useState({
    grossRevenue: 0,
    grossMargin: 0,
    operatingExpenses: 0,
    netProfit: 0,
  });
  const [monthlySeries, setMonthlySeries] = useState<{ label: string; value: number }[]>([]);
  const [categorySeries, setCategorySeries] = useState<{ label: string; value: number }[]>([]);

  useEffect(() => {
    if (!auth) return;
    Promise.all([
      financeApi.getPnl().catch(() => null),
      analyticsApi.overview().catch(() => null),
    ]).then(([pnlRes, ovRes]) => {
      if (pnlRes) {
        setPnl({
          grossRevenue: Number(pnlRes.grossRevenue ?? 0),
          grossMargin: Number(pnlRes.grossMargin ?? 0),
          operatingExpenses: Number(pnlRes.operatingExpenses ?? 0),
          netProfit: Number(pnlRes.netProfit ?? 0),
        });
      }
      if (ovRes) {
        const mRaw = Array.isArray((ovRes as Record<string, unknown>).monthly)
          ? ((ovRes as Record<string, unknown>).monthly as { month: string; revenue: number }[])
          : [];
        setMonthlySeries(mRaw.map((m) => ({ label: m.month, value: Math.round(Number(m.revenue ?? 0) * 0.19) })));
        const cRaw = Array.isArray((ovRes as Record<string, unknown>).byCategory)
          ? ((ovRes as Record<string, unknown>).byCategory as { label: string; value: number }[])
          : [];
        setCategorySeries(cRaw.map((c) => ({ label: c.label, value: Math.round(Number(c.value ?? 0) * 0.19) })));
      }
    });
  }, [auth]);

  return (
    <>
      <PageHeader title="Profit & Loss" subtitle="Bullion cost of goods, making margin, and operating profitability" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Gross Revenue" value={formatCompact(pnl.grossRevenue)} hint="sales total" />
        <StatCard label="Gross Margin" value={formatCompact(pnl.grossMargin)} hint="estimated margin" />
        <StatCard label="Operating Expenses" value={formatCompact(pnl.operatingExpenses)} hint="recorded expenses" />
        <StatCard label="Net Profit" value={formatCompact(pnl.netProfit)} hint="net earnings" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Monthly Net Margin Trend" subtitle="Estimated monthly earnings from MongoDB" className="xl:col-span-2">
          <AreaChart data={monthlySeries} format={formatCompact} />
        </Card>
        <Card title="Profit by Category" subtitle="Contribution by jewellery type">
          <BarList data={categorySeries} format={formatCompact} />
        </Card>
      </div>
    </>
  );
}

export function ReportsView({ kind }: { kind: "daily-closing" | "sales" | "stock" }) {
  const auth = useAuthSession();
  const [summary, setSummary] = useState({ revenue: 0, orders: 0, stockValue: 0, stockSkus: 0 });
  const [monthlyOrders, setMonthlyOrders] = useState<{ label: string; value: number }[]>([]);
  const [categoryPerf, setCategoryPerf] = useState<{ label: string; value: number }[]>([]);

  useEffect(() => {
    if (!auth) return;
    Promise.all([
      analyticsApi.overview().catch(() => null),
      inventoryApi.listStock("?limit=200").catch(() => null),
    ]).then(([ovRes, stockRes]) => {
      const ov = ovRes as Record<string, unknown> | null;
      const tot = (ov?.totals as Record<string, unknown> | undefined) ?? {};
      const mRaw = Array.isArray(ov?.monthly) ? (ov.monthly as { month: string; orders: number }[]) : [];
      const cRaw = Array.isArray(ov?.byCategory) ? (ov.byCategory as { label: string; value: number }[]) : [];
      const stocks = Array.isArray(stockRes?.items) ? stockRes.items : [];
      const stockValue = stocks.reduce((sum, s) => {
        const prod = (s.product as Record<string, unknown> | null) ?? {};
        const priceObj = prod.price && typeof prod.price === "object" ? (prod.price as Record<string, unknown>) : null;
        const unit = Number(priceObj?.total ?? prod.sellingPrice ?? 0);
        return sum + unit * Number(s.quantity ?? 0);
      }, 0);

      setSummary({
        revenue: Number(tot.revenue ?? 0),
        orders: Number(tot.orders ?? 0),
        stockValue,
        stockSkus: stocks.length,
      });
      setMonthlyOrders(mRaw.map((m) => ({ label: m.month, value: Number(m.orders ?? 0) })));
      setCategoryPerf(cRaw.map((c) => ({ label: c.label, value: Number(c.value ?? 0) })));
    });
  }, [auth]);

  const titles = {
    "daily-closing": { title: "Daily Closing Report", subtitle: "End-of-day cash drawer, UPI/card reconciliation, and vault count sign-off" },
    sales: { title: "Sales Reports", subtitle: "Monthly sales trends, category mix, and showroom performance" },
    stock: { title: "Stock Reports", subtitle: "Vault holdings by branch, purity weight, and valuation summary" },
  }[kind];

  return (
    <>
      <PageHeader title={titles.title} subtitle={titles.subtitle} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Revenue" value={formatCompact(summary.revenue)} hint="active orders" />
        <StatCard label="Orders Closed" value={formatNumber(summary.orders)} hint="storefront + POS" />
        <StatCard label="Vault Valuation" value={formatCompact(summary.stockValue)} hint={`${summary.stockSkus} stocked SKUs`} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Monthly Orders" subtitle="Order trajectory from MongoDB">
          <ColumnChart data={monthlyOrders} format={formatNumber} />
        </Card>
        <Card title="Category Performance" subtitle="Revenue contribution">
          <BarList data={categoryPerf} format={formatCompact} />
        </Card>
      </div>
    </>
  );
}

const OTHER_METAL_PRESETS: Record<OtherMetalCategory, Omit<OtherMetalRate, "id">> = {
  diamond: { category: "diamond", name: "Natural Diamond (VVS-EF)", unit: "per_carat", rate: 65000 },
  silver: { category: "silver", name: "999 Fine Silver", unit: "per_10g", rate: 1200 },
  stone: { category: "stone", name: "Natural Emerald Stone", unit: "per_carat", rate: 18000 },
  platinum: { category: "platinum", name: "950 Platinum", unit: "per_10g", rate: 35000 },
  custom: { category: "custom", name: "Custom Metal / Stone", unit: "per_gram", rate: 2500 },
};

const OTHER_UNIT_LABELS: Record<OtherMetalRateUnit, string> = {
  per_10g: "per 10g",
  per_gram: "per gram",
  per_carat: "per carat",
  per_piece: "per piece",
};

const OTHER_CATEGORY_BADGES: Record<OtherMetalCategory, string> = {
  diamond: "bg-sky-100 text-sky-800 border-sky-200",
  silver: "bg-slate-100 text-slate-800 border-slate-200",
  stone: "bg-emerald-100 text-emerald-800 border-emerald-200",
  platinum: "bg-indigo-100 text-indigo-800 border-indigo-200",
  custom: "bg-purple-100 text-purple-800 border-purple-200",
};

export function GoldRateSettingsView() {
  const auth = useAuthSession();
  const products = useManagedProducts();
  const [gold24k, setGold24k] = useState<number>(initialGoldRates.gold24kPer10g);
  const [gold18k, setGold18k] = useState<number>(initialGoldRates.gold18kPer10g);
  const [gold14k, setGold14k] = useState<number>(initialGoldRates.gold14kPer10g);
  const [otherMetals, setOtherMetals] = useState<OtherMetalRate[]>(
    Array.isArray(initialGoldRates.otherMetals) ? (initialGoldRates.otherMetals as OtherMetalRate[]) : [],
  );
  const [history, setHistory] = useState<GoldRateHistoryEntry[]>(
    initialGoldRates.history as GoldRateHistoryEntry[],
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    metalRatesApi
      .caratRates()
      .then((raw) => {
        if (!active || !raw) return;
        const g24 = Number(raw.gold24kPer10g);
        const g18 = Number(raw.gold18kPer10g);
        const g14 = Number(raw.gold14kPer10g);
        if (g24 > 0) setGold24k(g24);
        if (g18 > 0) setGold18k(g18);
        if (g14 > 0) setGold14k(g14);
        if (Array.isArray(raw.otherMetals)) setOtherMetals(raw.otherMetals as OtherMetalRate[]);
        if (Array.isArray(raw.history)) setHistory(raw.history as GoldRateHistoryEntry[]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const addOtherMetal = (category: OtherMetalCategory) => {
    const preset = OTHER_METAL_PRESETS[category];
    setOtherMetals((prev) => [
      ...prev,
      {
        id: `${category}-${Math.random().toString(36).slice(2, 7)}`,
        ...preset,
      },
    ]);
  };

  const updateOtherMetal = (id: string, patch: Partial<OtherMetalRate>) => {
    setOtherMetals((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeOtherMetal = (id: string) => {
    const target = otherMetals.find((item) => item.id === id);
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Remove metal/stone rate "${target?.name || id}"?`)
    ) {
      return;
    }
    setOtherMetals((prev) => prev.filter((item) => item.id !== id));
  };

  const currentRates = {
    gold24kPer10g: gold24k,
    gold18kPer10g: gold18k,
    gold14kPer10g: gold14k,
    otherMetals,
  };

  const autoDeriveFrom24k = () => {
    setGold18k(Math.round(gold24k * (18 / 24)));
    setGold14k(Math.round(gold24k * (14 / 24)));
  };

  const previews = products.map((product) => ({
    product,
    calc: previewRepricedProduct(product, currentRates),
  }));

  const publishRatesAndReprice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);

    const cleanedOtherMetals = otherMetals
      .map((item) => ({
        ...item,
        name: item.name.trim(),
        rate: Math.round(Number(item.rate) || 0),
      }))
      .filter((item) => item.name.length > 0 && item.rate > 0);

    if (!auth) {
      setNotice({ tone: "error", text: "Please sign in as Admin to publish bullion rates to Backend API." });
      setSaving(false);
      return;
    }

    try {
      const data = await metalRatesApi.setCaratRates({
        gold24kPer10g: gold24k,
        gold18kPer10g: gold18k,
        gold14kPer10g: gold14k,
        otherMetals: cleanedOtherMetals,
        city: "Lucknow",
      });

      if (Array.isArray(data.otherMetals)) setOtherMetals(data.otherMetals as OtherMetalRate[]);
      if (Array.isArray(data.history)) setHistory(data.history as GoldRateHistoryEntry[]);
      const count = repriceAllManagedProducts(currentRates);
      setNotice({
        tone: "success",
        text: `Published 24K / 18K / 14K${cleanedOtherMetals.length ? ` + ${cleanedOtherMetals.length} other metal/stone` : ""} rates to Backend DB and auto-updated ${count} product prices!`,
      });
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not save gold rates",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Gold & Metal Rate Settings"
        subtitle="Set carat-wise gold rates (24K, 18K, 14K) plus Diamond, Silver, Stone & custom metal prices"
        badge={`${products.length} products linked`}
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="24K Gold (999)" value={formatPrice(gold24k)} hint={`${formatPrice(Math.round(gold24k / 10))} per gram · per 10g`} />
        <StatCard label="18K Gold (750)" value={formatPrice(gold18k)} hint={`${formatPrice(Math.round(gold18k / 10))} per gram · per 10g`} />
        <StatCard label="14K Gold (585)" value={formatPrice(gold14k)} hint={`${formatPrice(Math.round(gold14k / 10))} per gram · per 10g`} />
      </div>

      {otherMetals.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {otherMetals.map((item) => (
            <StatCard
              key={item.id}
              label={item.name || item.category}
              value={formatPrice(item.rate)}
              hint={`${OTHER_UNIT_LABELS[item.unit]}${item.unit === "per_10g" ? ` · ${formatPrice(Math.round(item.rate / 10))} / gram` : ""}`}
            />
          ))}
        </div>
      )}

      <form onSubmit={publishRatesAndReprice} className="card mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="card-title">Set Carat-Wise Gold Prices (per 10 grams)</h2>
            <p className="mt-0.5 text-xs text-muted">
              Formula per product: (Net Weight × Carat Rate/g) + Making Charges + Stone Charges + 3% GST
            </p>
          </div>
          <button
            type="button"
            onClick={autoDeriveFrom24k}
            className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary-dark"
          >
            Auto-fill 18K &amp; 14K from 24K
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-medium text-muted uppercase">
            24K Gold Rate / 10g (₹)
            <input
              type="number"
              required
              min={1000}
              step={50}
              value={gold24k}
              onChange={(e) => setGold24k(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink outline-none focus:border-primary focus:bg-white"
            />
            <span className="mt-1 block text-[11px] font-normal text-muted normal-case">
              = {formatPrice(Math.round(gold24k / 10))} / gram
            </span>
          </label>

          <label className="text-xs font-medium text-muted uppercase">
            18K Gold Rate / 10g (₹)
            <input
              type="number"
              required
              min={1000}
              step={50}
              value={gold18k}
              onChange={(e) => setGold18k(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink outline-none focus:border-primary focus:bg-white"
            />
            <span className="mt-1 block text-[11px] font-normal text-muted normal-case">
              = {formatPrice(Math.round(gold18k / 10))} / gram
            </span>
          </label>

          <label className="text-xs font-medium text-muted uppercase">
            14K Gold Rate / 10g (₹)
            <input
              type="number"
              required
              min={1000}
              step={50}
              value={gold14k}
              onChange={(e) => setGold14k(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink outline-none focus:border-primary focus:bg-white"
            />
            <span className="mt-1 block text-[11px] font-normal text-muted normal-case">
              = {formatPrice(Math.round(gold14k / 10))} / gram
            </span>
          </label>
        </div>

        {/* Other Metal & Stone Rates (Diamond, Silver, Stone, Custom) */}
        <div className="mt-6 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Other Metal &amp; Stone Rates ({otherMetals.length})
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Add Diamond, Silver, Color Stone, or custom material rates to publish alongside Gold
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => addOtherMetal("diamond")}
                className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100"
              >
                + Add Diamond
              </button>
              <button
                type="button"
                onClick={() => addOtherMetal("silver")}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200"
              >
                + Add Silver
              </button>
              <button
                type="button"
                onClick={() => addOtherMetal("stone")}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
              >
                + Add Stone
              </button>
              <button
                type="button"
                onClick={() => addOtherMetal("custom")}
                className="rounded-xl border border-primary/40 bg-tint px-3 py-1.5 text-xs font-semibold text-primary-dark transition-colors hover:bg-primary hover:text-white"
              >
                + Add Other Metal
              </button>
            </div>
          </div>

          {otherMetals.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas/50 px-4 py-5 text-center text-xs text-muted">
              No extra metals or stones added. Use <strong>+ Add Diamond</strong>, <strong>+ Add Silver</strong>,{" "}
              <strong>+ Add Stone</strong>, or <strong>+ Add Other Metal</strong> above.
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {otherMetals.map((item) => (
                <div
                  key={item.id}
                  className="grid items-end gap-3 rounded-2xl border border-line bg-canvas/50 p-3.5 sm:grid-cols-12"
                >
                  <label className="text-[11px] font-medium text-muted uppercase sm:col-span-2">
                    <span className="flex items-center gap-1.5">
                      <span>Type</span>
                      <span
                        className={`rounded-full border px-1.5 py-0.2 text-[9px] font-semibold uppercase ${OTHER_CATEGORY_BADGES[item.category]}`}
                      >
                        {item.category}
                      </span>
                    </span>
                    <select
                      value={item.category}
                      onChange={(e) =>
                        updateOtherMetal(item.id, { category: e.target.value as OtherMetalCategory })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-medium text-ink outline-none focus:border-primary"
                    >
                      <option value="diamond">Diamond</option>
                      <option value="silver">Silver</option>
                      <option value="stone">Stone</option>
                      <option value="custom">Other / Custom</option>
                    </select>
                  </label>

                  <label className="text-[11px] font-medium text-muted uppercase sm:col-span-4">
                    Metal / Stone Name *
                    <input
                      type="text"
                      required
                      value={item.name}
                      onChange={(e) => updateOtherMetal(item.id, { name: e.target.value })}
                      placeholder="e.g. Natural Diamond (VVS-EF) / 999 Silver"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink outline-none focus:border-primary"
                    />
                  </label>

                  <label className="text-[11px] font-medium text-muted uppercase sm:col-span-2">
                    Unit
                    <select
                      value={item.unit}
                      onChange={(e) =>
                        updateOtherMetal(item.id, { unit: e.target.value as OtherMetalRateUnit })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-2.5 text-xs font-medium text-ink outline-none focus:border-primary"
                    >
                      <option value="per_10g">Per 10g</option>
                      <option value="per_gram">Per Gram</option>
                      <option value="per_carat">Per Carat</option>
                      <option value="per_piece">Per Piece</option>
                    </select>
                  </label>

                  <label className="text-[11px] font-medium text-muted uppercase sm:col-span-3">
                    Rate (₹ {OTHER_UNIT_LABELS[item.unit]}) *
                    <input
                      type="number"
                      required
                      min={1}
                      step={1}
                      value={item.rate}
                      onChange={(e) => updateOtherMetal(item.id, { rate: Number(e.target.value) || 0 })}
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold text-primary-dark outline-none focus:border-primary"
                    />
                    {item.unit === "per_10g" && item.rate > 0 && (
                      <span className="mt-0.5 block text-[10px] font-normal normal-case text-muted">
                        = {formatPrice(Math.round(item.rate / 10))} / gram
                      </span>
                    )}
                  </label>

                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeOtherMetal(item.id)}
                      title="Remove rate"
                      className="h-9 w-full rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-muted">
            Saving updates the storefront top price bar and recalculates all {products.length} product prices immediately.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-50"
          >
            {saving ? "Updating Prices…" : "Save Rates & Auto-Update All Products"}
          </button>
        </div>
      </form>

      <section className="card mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="card-title">Live Product Auto-Price Preview</h2>
            <p className="mt-0.5 text-xs text-muted">
              Real-time calculation for every product using its carat, net gram weight, making %, and 3% GST
            </p>
          </div>
          <Badge tone="gold">{previews.length} products</Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Carat</th>
                <th className="text-right">Net Weight</th>
                <th className="text-right">Metal Value</th>
                <th className="text-right">Current Price</th>
                <th className="text-right">New Price</th>
                <th className="text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {previews.map(({ product, calc }) => (
                <tr key={product.id}>
                  <td>
                    <p className="font-semibold">{product.name}</p>
                    <p className="font-mono text-[11px] text-muted">{product.sku}</p>
                  </td>
                  <td>
                    <Badge tone="gold">{calc.carat}K</Badge>
                  </td>
                  <td className="text-right font-medium">{product.netWeightGrams.toFixed(2)} g</td>
                  <td className="text-right text-muted">{formatPrice(calc.metalValue)}</td>
                  <td className="text-right text-muted">{formatPrice(product.price)}</td>
                  <td className="text-right font-semibold text-primary-dark">{formatPrice(calc.newPrice)}</td>
                  <td className="text-right text-xs font-semibold">
                    {calc.diff === 0 ? (
                      <span className="text-muted">No change</span>
                    ) : (
                      <span className={calc.diff > 0 ? "text-emerald-700" : "text-rose-600"}>
                        {calc.diff > 0 ? `+${formatPrice(calc.diff)}` : `-${formatPrice(Math.abs(calc.diff))}`}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card mt-4">
        <h2 className="card-title mb-3">Rate History (Append-Only)</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="text-right">24K / 10g</th>
                <th className="text-right">18K / 10g</th>
                <th className="text-right">14K / 10g</th>
                <th>Other Metals &amp; Stones</th>
                <th>Published By</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row, idx) => (
                <tr key={`${row.date}-${idx}`}>
                  <td className="font-semibold">{row.date}</td>
                  <td className="text-right font-semibold text-primary-dark">{formatPrice(row.gold24kPer10g)}</td>
                  <td className="text-right">{formatPrice(row.gold18kPer10g)}</td>
                  <td className="text-right text-muted">{formatPrice(row.gold14kPer10g)}</td>
                  <td className="text-xs text-muted">
                    {row.otherMetals && row.otherMetals.length > 0
                      ? row.otherMetals.map((m) => `${m.name}: ${formatPrice(m.rate)}`).join(" · ")
                      : "—"}
                  </td>
                  <td className="text-muted">{row.updatedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const SETTINGS_META: Record<
  "store" | "invoice" | "notification" | "backup",
  {
    title: string;
    subtitle: string;
    fields: { key: string; label: string; defaultValue: string; group?: string; span?: "full" }[];
  }
> = {
  store: {
    title: "Store Settings",
    subtitle: "Brand profile, showroom address, Google Maps pin, GST & BIS compliance, and Razorpay keys",
    fields: [
      { key: "brandName", label: "Brand / Company Name", defaultValue: site.name, group: "Brand & Contact" },
      { key: "tagline", label: "Brand Tagline", defaultValue: site.description, group: "Brand & Contact" },
      { key: "email", label: "Support & Admin Alert Email", defaultValue: site.email, group: "Brand & Contact" },
      { key: "phone", label: "Contact Phone Number", defaultValue: site.phone, group: "Brand & Contact" },
      { key: "whatsapp", label: "WhatsApp Business Number (with country code)", defaultValue: site.whatsapp, group: "Brand & Contact" },
      { key: "hours", label: "Showroom Opening Hours", defaultValue: "Mon – Sun · 11:00 AM – 8:30 PM", group: "Brand & Contact" },

      { key: "city", label: "Flagship City", defaultValue: "Lucknow", group: "Showroom Location & Map Pin" },
      { key: "address", label: "Full Showroom Address", defaultValue: "Flagship Showroom, Mahatma Gandhi Marg, Hazratganj, Lucknow, Uttar Pradesh 226001", group: "Showroom Location & Map Pin", span: "full" },
      { key: "gmbMapUrl", label: "Google Business Map Pin URL (gmbMapUrl)", defaultValue: "https://www.google.com/maps/search/?api=1&query=Hazratganj+Lucknow+Uttar+Pradesh+226001", group: "Showroom Location & Map Pin", span: "full" },
      { key: "gmbEmbedUrl", label: "Google Maps Embed Iframe URL (gmbEmbedUrl)", defaultValue: "https://maps.google.com/maps?q=Hazratganj%2C+Lucknow%2C+Uttar+Pradesh+226001&t=&z=15&ie=UTF8&iwloc=&output=embed", group: "Showroom Location & Map Pin", span: "full" },

      { key: "gstin", label: "GSTIN Number", defaultValue: "09AAACD4120F1Z5", group: "GST, Hallmark & Operations" },
      { key: "stateCode", label: "GST State Code", defaultValue: "09", group: "GST, Hallmark & Operations" },
      { key: "bisRegistration", label: "BIS Hallmark Reg. No.", defaultValue: "HM/C-81904421", group: "GST, Hallmark & Operations" },
      { key: "invoicePrefix", label: "Tax Invoice Prefix", defaultValue: "DJ-LKO-", group: "GST, Hallmark & Operations" },
      { key: "defaultGoldGstPercent", label: "Default Gold / Silver GST (%)", defaultValue: "3", group: "GST, Hallmark & Operations" },
      { key: "makingGstPercent", label: "Making Charge GST (%)", defaultValue: "5", group: "GST, Hallmark & Operations" },
      { key: "lowStockThreshold", label: "Low Stock Alert Threshold (pcs)", defaultValue: "3", group: "GST, Hallmark & Operations" },

      { key: "razorpayKeyId", label: "Razorpay API Key ID (rzp_test_... / rzp_live_...)", defaultValue: "", group: "Payment Gateway (Razorpay)" },
      { key: "razorpayKeySecret", label: "Razorpay Secret Key (leave blank to keep existing)", defaultValue: "", group: "Payment Gateway (Razorpay)" },
    ],
  },
  invoice: {
    title: "Invoice Settings",
    subtitle: "GST tax invoice numbering, HUID printing, and return policy footer",
    fields: [
      { key: "invoicePrefix", label: "Invoice Prefix", defaultValue: "DJ-LKO-" },
      { key: "gstin", label: "GSTIN", defaultValue: "09AAACD4120F1Z5" },
      { key: "bisRegistration", label: "BIS Registration", defaultValue: "HM/C-81904421" },
      { key: "invoiceFooter", label: "Invoice Footer", defaultValue: "15-day return & lifetime exchange on BIS hallmarked jewellery." },
    ],
  },
  notification: {
    title: "Notification Settings",
    subtitle: "WhatsApp, SMS, and email triggers for orders, low stock, and daily rate updates",
    fields: [
      { key: "lowStockThreshold", label: "Low Stock Threshold", defaultValue: "3" },
      { key: "rateBroadcast", label: "Rate Update Broadcast", defaultValue: "Enabled (WhatsApp + Dashboard)" },
      { key: "invoiceEmail", label: "Order Invoice Email", defaultValue: "Automatic PDF attachment" },
      { key: "closingDigest", label: "Daily Closing Digest", defaultValue: "08:30 PM IST to Admin" },
    ],
  },
  backup: {
    title: "Backup & Security",
    subtitle: "JWT rotation, single-use refresh tokens, and encrypted MongoDB replica snapshots",
    fields: [
      { key: "accessTokenTtl", label: "Access Token TTL", defaultValue: "15 minutes" },
      { key: "refreshPolicy", label: "Refresh Token Policy", defaultValue: "Single-use HTTP-only cookie with reuse revocation" },
      { key: "dbSnapshot", label: "Automated DB Snapshot", defaultValue: "Daily at 02:00 AM IST (30-day retention)" },
      { key: "auditRetention", label: "Audit Log Retention", defaultValue: "Immutable (7 years for GST compliance)" },
    ],
  },
};

export function SettingsFormView({
  kind,
}: {
  kind: "store" | "invoice" | "notification" | "backup";
}) {
  const auth = useAuthSession();
  const meta = SETTINGS_META[kind];

  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(SETTINGS_META[kind].fields.map((f) => [f.key, f.defaultValue])),
  );
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [razorpaySecretSet, setRazorpaySecretSet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingRazorpay, setTestingRazorpay] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const fields = SETTINGS_META[kind].fields;
    settingsApi
      .get()
      .then((res) => {
        if (!active) return;
        setValues((prev) => {
          const next = { ...prev };
          for (const f of fields) {
            if (f.key === "razorpayKeySecret") continue;
            if (res[f.key] !== undefined && res[f.key] !== null) {
              next[f.key] = String(res[f.key]);
            }
          }
          return next;
        });
        setRazorpayConfigured(Boolean(res.razorpayConfigured));
        setRazorpaySecretSet(Boolean(res.razorpayKeySecretSet || res.razorpayConfigured));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kind]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!auth) {
      setNotice({ tone: "error", text: "Please sign in as Admin to save settings to the database." });
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        ...(kind === "store"
          ? {
              ...(values.brandName?.trim() ? { brandName: values.brandName.trim() } : {}),
              ...(values.tagline?.trim() ? { tagline: values.tagline.trim() } : {}),
              ...(values.email?.trim() ? { email: values.email.trim() } : {}),
              ...(values.phone?.trim() ? { phone: values.phone.trim() } : {}),
              ...(values.whatsapp?.trim() ? { whatsapp: values.whatsapp.trim() } : {}),
              ...(values.hours?.trim() ? { hours: values.hours.trim() } : {}),
              ...(values.city?.trim() ? { city: values.city.trim() } : {}),
              ...(values.address?.trim() ? { address: values.address.trim() } : {}),
              ...(values.gmbMapUrl?.trim() ? { gmbMapUrl: values.gmbMapUrl.trim() } : {}),
              ...(values.gmbEmbedUrl?.trim() ? { gmbEmbedUrl: values.gmbEmbedUrl.trim() } : {}),
              ...(values.gstin?.trim() ? { gstin: values.gstin.trim().toUpperCase() } : {}),
              ...(values.stateCode?.trim() ? { stateCode: values.stateCode.trim().slice(0, 10) } : {}),
              ...(values.bisRegistration?.trim()
                ? { bisRegistration: values.bisRegistration.trim() }
                : {}),
              ...(values.invoicePrefix?.trim() ? { invoicePrefix: values.invoicePrefix.trim() } : {}),
              defaultGoldGstPercent: Math.max(0, Math.min(28, Number(values.defaultGoldGstPercent) || 3)),
              makingGstPercent: Math.max(0, Math.min(28, Number(values.makingGstPercent) || 5)),
              lowStockThreshold: Math.max(0, Math.round(Number(values.lowStockThreshold) || 3)),
              razorpayKeyId: (values.razorpayKeyId ?? "").trim(),
              ...(values.razorpayKeySecret?.trim()
                ? { razorpayKeySecret: values.razorpayKeySecret.trim() }
                : {}),
            }
          : {}),
        ...(kind === "invoice"
          ? {
              ...(values.invoicePrefix?.trim() ? { invoicePrefix: values.invoicePrefix.trim() } : {}),
              ...(values.gstin?.trim() ? { gstin: values.gstin.trim() } : {}),
              ...(values.bisRegistration?.trim()
                ? { bisRegistration: values.bisRegistration.trim() }
                : {}),
            }
          : {}),
        ...(kind === "notification" && values.lowStockThreshold !== undefined
          ? { lowStockThreshold: Math.max(0, Math.round(Number(values.lowStockThreshold) || 3)) }
          : {}),
      };

      const res = await settingsApi.update(payload);
      publishStoreSettings(res);
      setRazorpayConfigured(Boolean(res.razorpayConfigured));
      setRazorpaySecretSet(Boolean(res.razorpayKeySecretSet || res.razorpayConfigured));
      if (kind === "store") {
        setValues((prev) => ({
          ...prev,
          razorpayKeyId: String(res.razorpayKeyId ?? prev.razorpayKeyId ?? ""),
          razorpayKeySecret: "",
        }));
      }
      setNotice({
        tone: "success",
        text:
          kind === "store" && res.razorpayConfigured
            ? "Store Settings saved ✓ Razorpay checkout is now active on the website."
            : "Settings saved to database ✓",
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestRazorpay = async () => {
    if (!auth) {
      setNotice({ tone: "error", text: "Please sign in as Admin to verify Razorpay credentials." });
      return;
    }
    setTestingRazorpay(true);
    setNotice(null);
    try {
      const res = await paymentsApi.testRazorpay({
        keyId: values.razorpayKeyId?.trim() || undefined,
        keySecret: values.razorpayKeySecret?.trim() || undefined,
      });
      setNotice({
        tone: "success",
        text: `Razorpay connected successfully (${res.mode === "live" ? "Live Mode" : "Test Mode"} · ${res.keyId}) ✓`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Razorpay verification failed.",
      });
    } finally {
      setTestingRazorpay(false);
    }
  };

  const handleClearAllCache = async () => {
    if (!auth) {
      setNotice({ tone: "error", text: "Please sign in as Admin to clear server cache." });
      return;
    }
    setClearingCache(true);
    setNotice(null);
    try {
      const res = await settingsApi.clearCache();
      setNotice({
        tone: "success",
        text: `Cleared backend cache (${res.clearedKeys} key(s)) and dashboard API state cache ✓`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not clear cache.",
      });
    } finally {
      setClearingCache(false);
    }
  };

  const keyIdDraft = (values.razorpayKeyId ?? "").trim();
  const keyModeLabel = keyIdDraft.startsWith("rzp_live_")
    ? "Live Mode"
    : keyIdDraft.startsWith("rzp_test_")
      ? "Test Mode"
      : null;

  return (
    <>
      <PageHeader title={meta.title} subtitle={meta.subtitle} />

      {kind === "store" && (
        <div className="card mb-4 max-w-3xl border border-[#D4AF37]/40 bg-[#FCFBF7]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#0A0A0A]">Razorpay Payment Gateway</h2>
                <Badge tone={razorpayConfigured ? "green" : "amber"}>
                  {razorpayConfigured
                    ? `Active${keyModeLabel ? ` · ${keyModeLabel}` : ""}`
                    : "Not Configured"}
                </Badge>
                {razorpaySecretSet && (
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    Secret Key Saved
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                Enter your Razorpay Key ID and Secret Key below and click Save Changes to enable online UPI, Card &amp; NetBanking checkout on the storefront.
              </p>
            </div>
            <button
              type="button"
              disabled={testingRazorpay}
              onClick={() => void handleTestRazorpay()}
              className="rounded-xl border border-[#D4AF37]/60 bg-white px-3.5 py-2 text-xs font-semibold text-[#7F5416] hover:bg-[#FAF7F0] disabled:opacity-50"
            >
              {testingRazorpay ? "Testing..." : "Test Razorpay Connection"}
            </button>
          </div>
        </div>
      )}

      {kind === "backup" && (
        <div className="card mb-4 max-w-3xl border border-[#D4AF37]/40 bg-[#FCFBF7]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0A0A0A]">Application &amp; API Cache</h2>
              <p className="mt-1 text-xs text-muted">
                Clear the Express backend in-memory TTL cache (rates, banners, categories, settings) and Dashboard RTK Query client cache immediately.
              </p>
            </div>
            <button
              type="button"
              disabled={clearingCache}
              onClick={() => void handleClearAllCache()}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-black disabled:opacity-50"
            >
              {clearingCache ? "Clearing Cache…" : "Clear Cache"}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`mb-4 max-w-3xl rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <form onSubmit={handleSave} className="card max-w-4xl space-y-6">
        {Array.from(new Set(meta.fields.map((f) => f.group || "General"))).map((groupName) => {
          const groupFields = meta.fields.filter((f) => (f.group || "General") === groupName);
          return (
            <div key={groupName} className="space-y-3 border-b border-line/70 pb-5 last:border-b-0 last:pb-0">
              {meta.fields.some((f) => Boolean(f.group)) && (
                <h3 className="text-xs font-bold tracking-wider text-primary-dark uppercase">{groupName}</h3>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {groupFields.map((field) => (
                  <label
                    key={field.key}
                    className={`text-xs font-medium text-muted uppercase ${
                      field.span === "full" ? "sm:col-span-2" : ""
                    }`}
                  >
                    {field.label}
                    <input
                      type={field.key === "razorpayKeySecret" ? "password" : "text"}
                      autoComplete={field.key === "razorpayKeySecret" ? "new-password" : undefined}
                      placeholder={
                        field.key === "razorpayKeySecret"
                          ? razorpaySecretSet
                            ? "•••••••••••• (saved — leave blank to keep)"
                            : "Enter Razorpay Secret Key"
                          : undefined
                      }
                      value={values[field.key] ?? field.defaultValue}
                      onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-medium text-ink outline-none focus:border-primary"
                    />
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0A0A0A] px-5 py-2.5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </>
  );
}
