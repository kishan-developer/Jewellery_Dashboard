"use client";

import { useEffect, useState } from "react";
import { AreaChart, BarList, ColumnChart } from "@/components/charts";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { categorySales, monthly, totals } from "@/lib/analytics";
import { branchesApi, financeApi, metalRatesApi, settingsApi, useAuthSession } from "@/lib/apiClient";
import { bankAccountsData, branchesData, stockRecords, transactionsData } from "@/lib/dashboardData";
import { formatCompact, formatNumber, formatPrice } from "@/lib/format";
import { previewRepricedProduct, repriceAllManagedProducts, useManagedProducts } from "@/lib/productStore";
import initialGoldRates from "@store/data/gold-rates.json";
import type {
  GoldRateHistoryEntry,
  GoldRatesConfig,
  OtherMetalCategory,
  OtherMetalRate,
  OtherMetalRateUnit,
} from "@store/lib/goldPricing";
import { site } from "@store/lib/site";

export function FinanceLedgerView({
  mode,
}: {
  mode: "transactions" | "payments" | "expenses" | "expense-requests" | "cash-book" | "outstanding";
}) {
  const auth = useAuthSession();
  const [ledger, setLedger] = useState(transactionsData);
  const [party, setParty] = useState("");
  const [channel, setChannel] = useState("NEFT · HDFC");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("out");

  useEffect(() => {
    if (!auth) return;
    if (mode === "expenses" || mode === "expense-requests") {
      financeApi
        .listExpenses(mode === "expense-requests" ? "?kind=request" : "")
        .then((res) => {
          if (res.items?.length) {
            setLedger(
              res.items.map((e) => ({
                id: String(e.expenseCode ?? e._id),
                date: String(e.createdAt ?? "").slice(0, 10),
                party: String(e.party ?? ""),
                channel: String(e.channel ?? "NEFT"),
                type: "Expense",
                amount: -Math.abs(Number(e.amount ?? 0)),
                status: String(e.status ?? "Settled"),
              })),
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
                date: String(c.createdAt ?? "").slice(0, 10),
                party: String(c.party ?? ""),
                channel: "Cash Drawer",
                type: c.direction === "in" ? "Cash Receipt" : "Cash Outflow",
                amount: c.direction === "in" ? Number(c.amount ?? 0) : -Math.abs(Number(c.amount ?? 0)),
                status: "Settled",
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
          const combined = [
            ...rec.map((r) => ({
              id: String(r.id ?? "REC"),
              date: String(r.date ?? "").slice(0, 10),
              party: String(r.party ?? "Customer"),
              channel: "Customer Receivable",
              type: "Advance",
              amount: Number(r.amount ?? 0),
              status: "Pending Balance",
            })),
            ...pay.map((p) => ({
              id: String(p.id ?? "PAY"),
              date: new Date().toISOString().slice(0, 10),
              party: String(p.party ?? "Supplier"),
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
              res.items.map((t) => ({
                id: String(t.id ?? ""),
                date: String(t.date ?? ""),
                party: String(t.party ?? ""),
                channel: String(t.channel ?? ""),
                type: String(t.type ?? "Sale"),
                amount: Number(t.amount ?? 0),
                status: String(t.status ?? "Settled"),
              })),
            );
          }
        })
        .catch(() => {});
    }
  }, [auth, mode]);

  const titles: Record<typeof mode, { title: string; subtitle: string }> = {
    transactions: { title: "Transactions", subtitle: "Unified inflow and outflow ledger across showrooms & bullion settlement" },
    payments: { title: "Payments", subtitle: "Customer UPI, POS card, cash, and RTGS payment settlements" },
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

  const rows =
    mode === "expenses" || mode === "expense-requests"
      ? ledger.filter((t) => t.amount < 0)
      : mode === "payments"
        ? ledger.filter((t) => t.amount > 0)
        : mode === "outstanding"
          ? ledger.filter((t) => t.status !== "Settled" || t.type === "Purchase")
          : ledger;

  const inflow = ledger.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const outflow = Math.abs(ledger.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0));
  const showAddForm = mode === "expenses" || mode === "expense-requests" || mode === "cash-book";

  return (
    <>
      <PageHeader title={titles[mode].title} subtitle={titles[mode].subtitle} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Inflow" value={formatCompact(inflow)} hint="sales & advances" />
        <StatCard label="Total Outflow" value={formatCompact(outflow)} hint="bullion & expenses" />
        <StatCard label="Net Balance" value={formatCompact(inflow - outflow)} hint={`${rows.length} ledger rows`} />
      </div>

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
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Txn ID</th>
                <th>Date</th>
                <th>Party</th>
                <th>Channel</th>
                <th>Type</th>
                <th>Status</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((txn) => (
                <tr key={txn.id}>
                  <td className="font-mono text-xs text-primary-dark">{txn.id}</td>
                  <td className="text-muted">{txn.date}</td>
                  <td className="font-semibold">{txn.party}</td>
                  <td className="text-muted">{txn.channel}</td>
                  <td>
                    <Badge tone={txn.amount >= 0 ? "green" : "amber"}>{txn.type}</Badge>
                  </td>
                  <td>
                    <Badge tone={txn.status === "Settled" ? "green" : "amber"}>{txn.status}</Badge>
                  </td>
                  <td className={`text-right font-semibold ${txn.amount >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {txn.amount >= 0 ? `+${formatPrice(txn.amount)}` : `-${formatPrice(Math.abs(txn.amount))}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function BankAccountsView() {
  const auth = useAuthSession();
  const [accounts, setAccounts] = useState(bankAccountsData);
  const [bank, setBank] = useState("");
  const [accountMask, setAccountMask] = useState("");
  const [balance, setBalance] = useState("");

  useEffect(() => {
    if (!auth) return;
    financeApi
      .listBankAccounts()
      .then((res) => {
        if (res.items?.length) {
          setAccounts(
            res.items.map((b) => ({
              id: String(b._id ?? ""),
              bank: String(b.bank ?? ""),
              account: String(b.accountNumberMasked ?? "•••• 0000"),
              branch: String(b.branch ?? "Lucknow"),
              type: String(b.type ?? "Current Account"),
              balance: Number(b.balance ?? 0),
            })),
          );
        }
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
          branch: "Lucknow",
        });
        id = String(res._id ?? id);
      } catch {}
    }
    setAccounts((prev) => [
      ...prev,
      { id, bank: bank.trim(), account: accountMask.trim(), branch: "Lucknow", type: "Current Account", balance: bal },
    ]);
    setBank("");
    setAccountMask("");
    setBalance("");
  };

  const totalBalance = accounts.reduce((sum, b) => sum + b.balance, 0);
  return (
    <>
      <PageHeader title="Bank Accounts" subtitle="Connected Lucknow showroom settlement and bullion accounts" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Combined Balance" value={formatCompact(totalBalance)} hint={`across ${accounts.length} active accounts`} />
        <StatCard label="Primary POS Bank" value={accounts[0]?.bank ?? "ICICI Bank"} hint="instant T+0 settlement" />
        <StatCard label="Bullion RTGS Bank" value={accounts[1]?.bank ?? "SBI"} hint="Gomti Nagar corporate branch" />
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
  const fallbackTaxable = Math.round(totals.revenue / 1.03);
  const fallbackGst = totals.revenue - fallbackTaxable;
  const [report, setReport] = useState({
    taxableTurnover: fallbackTaxable,
    outputGst: fallbackGst,
    cgst: Math.round(fallbackGst / 2),
    sgst: fallbackGst - Math.round(fallbackGst / 2),
    inputTaxCredit: Math.round(fallbackGst * 0.62),
    netGstPayable: fallbackGst - Math.round(fallbackGst * 0.62),
  });

  useEffect(() => {
    if (!auth) return;
    financeApi
      .getGstReport()
      .then((res) => {
        if (Number(res.taxableTurnover ?? 0) > 0) {
          setReport({
            taxableTurnover: Number(res.taxableTurnover),
            outputGst: Number(res.outputGst),
            cgst: Number(res.cgst),
            sgst: Number(res.sgst),
            inputTaxCredit: Number(res.inputTaxCredit),
            netGstPayable: Number(res.netGstPayable),
          });
        }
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
    grossRevenue: totals.revenue,
    grossMargin: Math.round(totals.revenue * 0.19),
    operatingExpenses: Math.round(totals.revenue * 0.075),
    netProfit: Math.round(totals.revenue * 0.19) - Math.round(totals.revenue * 0.075),
  });

  useEffect(() => {
    if (!auth) return;
    financeApi
      .getPnl()
      .then((res) => {
        if ((res.grossRevenue ?? 0) > 0 || (res.operatingExpenses ?? 0) > 0) {
          setPnl({
            grossRevenue: res.grossRevenue ?? 0,
            grossMargin: res.grossMargin ?? 0,
            operatingExpenses: res.operatingExpenses ?? 0,
            netProfit: res.netProfit ?? 0,
          });
        }
      })
      .catch(() => {});
  }, [auth]);

  return (
    <>
      <PageHeader title="Profit & Loss" subtitle="Bullion cost of goods, making margin, and operating profitability" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Gross Revenue" value={formatCompact(pnl.grossRevenue)} change={totals.revenueChange} hint="sales total" />
        <StatCard label="Gross Margin" value={formatCompact(pnl.grossMargin)} hint="19% blended making margin" />
        <StatCard label="Operating Expenses" value={formatCompact(pnl.operatingExpenses)} hint="staff, rent, security, BIS" />
        <StatCard label="Net Profit" value={formatCompact(pnl.netProfit)} change={0.14} hint="net earnings" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Monthly Net Margin Trend" subtitle="Estimated monthly net earnings" className="xl:col-span-2">
          <AreaChart data={monthly.map((m) => ({ label: m.label, value: Math.round(m.revenue * 0.115) }))} format={formatCompact} />
        </Card>
        <Card title="Profit by Category" subtitle="Contribution by jewellery type">
          <BarList
            data={categorySales.map((c) => ({ label: c.label, value: Math.round(c.value * 0.19) }))}
            format={formatCompact}
          />
        </Card>
      </div>
    </>
  );
}

export function ReportsView({ kind }: { kind: "daily-closing" | "sales" | "stock" }) {
  const titles = {
    "daily-closing": { title: "Daily Closing Report", subtitle: "End-of-day cash drawer, UPI/card reconciliation, and vault count sign-off" },
    sales: { title: "Sales Reports", subtitle: "Monthly sales trends, category mix, and showroom performance" },
    stock: { title: "Stock Reports", subtitle: "Vault holdings by branch, purity weight, and valuation summary" },
  }[kind];

  const totalValue = stockRecords.reduce((s, r) => s + r.unitPrice * r.quantity, 0);

  return (
    <>
      <PageHeader title={titles.title} subtitle={titles.subtitle} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Revenue" value={formatCompact(totals.revenue)} hint="paid orders" />
        <StatCard label="Orders Closed" value={formatNumber(totals.orders)} hint="storefront + POS" />
        <StatCard label="Vault Valuation" value={formatCompact(totalValue)} hint={`${stockRecords.length} active SKUs`} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Monthly Orders" subtitle="12-month order trajectory">
          <ColumnChart data={monthly.map((m) => ({ label: m.label, value: m.orders }))} format={formatNumber} />
        </Card>
        <Card title="Category Performance" subtitle="Revenue contribution">
          <BarList data={categorySales} format={formatCompact} />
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
    fetch("/api/gold-rates", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GoldRatesConfig | null) => {
        if (!active || !data) return;
        setGold24k(data.gold24kPer10g);
        setGold18k(data.gold18kPer10g);
        setGold14k(data.gold14kPer10g);
        if (Array.isArray(data.otherMetals)) setOtherMetals(data.otherMetals);
        if (Array.isArray(data.history)) setHistory(data.history);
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

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (auth?.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
      const res = await fetch("/api/gold-rates", {
        method: "PUT",
        headers,
        body: JSON.stringify({
          gold24kPer10g: gold24k,
          gold18kPer10g: gold18k,
          gold14kPer10g: gold14k,
          otherMetals: cleanedOtherMetals,
          updatedBy: auth?.user.name ?? "Kishan Dhammawat",
        }),
      });
      const data = (await res.json()) as GoldRatesConfig & { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to save rates");

      let backendSynced = false;
      if (auth) {
        try {
          await metalRatesApi.setCaratRates({
            gold24kPer10g: gold24k,
            gold18kPer10g: gold18k,
            gold14kPer10g: gold14k,
            otherMetals: cleanedOtherMetals,
            city: "Lucknow",
          });
          backendSynced = true;
        } catch {}
      }

      if (Array.isArray(data.otherMetals)) setOtherMetals(data.otherMetals);
      if (Array.isArray(data.history)) setHistory(data.history);
      const count = repriceAllManagedProducts(currentRates);
      setNotice({
        tone: "success",
        text: `Published 24K / 18K / 14K${cleanedOtherMetals.length ? ` + ${cleanedOtherMetals.length} other metal/stone` : ""} rates and auto-updated ${count} product prices${backendSynced ? " + synced to Express Backend DB" : ""}!`,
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
                Add Diamond, Silver, Color Stone, Platinum, or custom material rates to publish alongside Gold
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
                      <option value="platinum">Platinum</option>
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

export function BranchManagementView() {
  const auth = useAuthSession();
  const [branches, setBranches] = useState(branchesData);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [manager, setManager] = useState("");

  useEffect(() => {
    if (!auth) return;
    branchesApi
      .list()
      .then((res) => {
        const list = (res.items ?? res.data ?? []) as Record<string, unknown>[];
        if (list.length > 0) {
          setBranches(
            list.map((b) => ({
              id: String(b.code ?? b._id),
              name: String(b.name ?? ""),
              city: "Lucknow",
              address: String(b.address ?? "Lucknow, Uttar Pradesh"),
              manager: "Assigned Manager",
              staffCount: 8,
              vaultItems: 120,
              status: "Open" as const,
            })),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const code = `BR-LKO-0${branches.length + 1}`;
    if (auth) {
      try {
        await branchesApi.create({
          name: name.trim(),
          code,
          address: address.trim() || "Lucknow, Uttar Pradesh",
        });
      } catch {}
    }
    setBranches((prev) => [
      ...prev,
      {
        id: code,
        name: name.trim(),
        city: "Lucknow",
        address: address.trim() || "Lucknow, Uttar Pradesh",
        manager: manager.trim() || "Unassigned",
        staffCount: 0,
        vaultItems: 0,
        status: "Open",
      },
    ]);
    setName("");
    setAddress("");
    setManager("");
  };

  return (
    <>
      <PageHeader title="Branch Management" subtitle="Manage Lucknow showrooms, vaults, and assigned branch managers" />

      <form onSubmit={addBranch} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New branch name (e.g. Alambagh)"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Street address"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="text"
          value={manager}
          onChange={(e) => setManager(e.target.value)}
          placeholder="Branch manager"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary text-xs font-semibold text-white hover:bg-primary-dark">
          + Add Branch
        </button>
      </form>

      <div className="grid gap-4 md:grid-cols-3">
        {branches.map((branch) => (
          <Card key={branch.id} title={branch.name} subtitle={branch.id}>
            <p className="text-xs text-muted">{branch.address}</p>
            <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Manager</dt>
                <dd className="font-semibold">{branch.manager}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Staff</dt>
                <dd>{branch.staffCount} members</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Vault Stock</dt>
                <dd>{branch.vaultItems} pieces</dd>
              </div>
            </dl>
          </Card>
        ))}
      </div>
    </>
  );
}

export function SettingsFormView({
  kind,
}: {
  kind: "store" | "invoice" | "tax" | "notification" | "backup";
}) {
  const auth = useAuthSession();
  const [saved, setSaved] = useState(false);

  const meta = {
    store: {
      title: "Store Settings",
      subtitle: "Brand identity, Lucknow flagship contact details, and storefront preferences",
      fields: [
        { key: "storeName", label: "Brand Name", defaultValue: site.name },
        { key: "supportEmail", label: "Support Email", defaultValue: site.email },
        { key: "city", label: "Flagship City", defaultValue: "Lucknow, Uttar Pradesh" },
        { key: "currency", label: "Currency & Locale", defaultValue: "INR (₹) · en-IN" },
      ],
    },
    invoice: {
      title: "Invoice Settings",
      subtitle: "GST tax invoice numbering, HUID printing, and return policy footer",
      fields: [
        { key: "invoicePrefix", label: "Invoice Prefix", defaultValue: "DJ-LKO-26-" },
        { key: "gstin", label: "GSTIN", defaultValue: "09AAACD4120F1Z5" },
        { key: "bisRegistration", label: "BIS Registration", defaultValue: "HM/C-81904421" },
        { key: "invoiceFooter", label: "Invoice Footer", defaultValue: "15-day return & lifetime exchange on BIS hallmarked jewellery." },
      ],
    },
    tax: {
      title: "Tax Settings",
      subtitle: "Standard Indian GST slabs applied across bullion, ornaments, and making charges",
      fields: [
        { key: "goldGstRate", label: "Gold & Silver Jewellery GST (%)", defaultValue: "3" },
        { key: "makingGstRate", label: "Making / Job Work GST (%)", defaultValue: "5" },
        { key: "defaultHsn", label: "Default HSN Code", defaultValue: "7113" },
        { key: "stateCode", label: "State Code (Uttar Pradesh)", defaultValue: "09 (CGST 1.5% + SGST 1.5%)" },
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
  }[kind];

  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(meta.fields.map((f) => [f.key, f.defaultValue])),
  );

  useEffect(() => {
    settingsApi
      .get()
      .then((res) => {
        setValues((prev) => {
          const next = { ...prev };
          for (const f of meta.fields) {
            if (res[f.key] !== undefined) next[f.key] = String(res[f.key]);
          }
          return next;
        });
      })
      .catch(() => {});
  }, [kind]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (auth) {
      try {
        await settingsApi.update({
          ...(values.storeName ? { storeName: values.storeName } : {}),
          ...(values.supportEmail ? { supportEmail: values.supportEmail } : {}),
          ...(values.invoicePrefix ? { invoicePrefix: values.invoicePrefix } : {}),
          ...(values.gstin ? { gstin: values.gstin } : {}),
          ...(values.goldGstRate ? { defaultGstRate: Number(values.goldGstRate) || 3 } : {}),
          ...(values.lowStockThreshold ? { lowStockThreshold: Number(values.lowStockThreshold) || 3 } : {}),
        });
      } catch {}
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <>
      <PageHeader title={meta.title} subtitle={meta.subtitle} />
      <form onSubmit={handleSave} className="card max-w-3xl">
        <div className="grid gap-4 sm:grid-cols-2">
          {meta.fields.map((field) => (
            <label key={field.key} className="text-xs font-medium text-muted uppercase">
              {field.label}
              <input
                type="text"
                value={values[field.key] ?? field.defaultValue}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-medium text-ink outline-none focus:border-primary"
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-end gap-3">
          {saved && <span className="text-xs font-medium text-emerald-700">Settings saved ✓</span>}
          <button type="submit" className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-dark">
            Save Changes
          </button>
        </div>
      </form>
    </>
  );
}
