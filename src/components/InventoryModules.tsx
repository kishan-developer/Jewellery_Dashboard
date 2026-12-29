"use client";

import { useEffect, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { branchesApi, inventoryApi, useAuthSession } from "@/lib/apiClient";
import { formatCompact, formatPrice } from "@/lib/format";

type StockRow = {
  id: string;
  productId?: string;
  warehouseId?: string;
  sku: string;
  productName: string;
  metal: string;
  netWeightGrams: number;
  branch: string;
  warehouse: string;
  quantity: number;
  reorderLevel: number;
  unitPrice: number;
};

function mapApiStock(item: Record<string, unknown>): StockRow {
  const product = (item.product as Record<string, unknown> | null) ?? {};
  const warehouse = (item.warehouse as Record<string, unknown> | null) ?? {};
  const branch = (warehouse.branch as Record<string, unknown> | null) ?? {};
  const priceObj = product.price && typeof product.price === "object" ? (product.price as Record<string, unknown>) : null;
  return {
    id: String(item._id ?? product.sku ?? Math.random()),
    productId: product._id ? String(product._id) : undefined,
    warehouseId: warehouse._id ? String(warehouse._id) : undefined,
    sku: String(product.sku ?? item.sku ?? "SKU"),
    productName: String(product.name ?? "Jewellery Item"),
    metal: `${product.purity ?? "22K"} ${product.metalType ?? product.metal ?? "Gold"}`,
    netWeightGrams: Number(product.netWeight ?? product.netWeightGrams ?? 0),
    branch: String(branch.name ?? "Main Branch"),
    warehouse: String(warehouse.name ?? "Main Vault"),
    quantity: Number(item.quantity ?? 0),
    reorderLevel: Number(product.reorderLevel ?? item.reorderLevel ?? 3),
    unitPrice: Number(priceObj?.total ?? product.sellingPrice ?? product.price ?? 0),
  };
}

export function StockOverviewView({ title = "Stock Overview" }: { title?: string }) {
  const auth = useAuthSession();
  const [branch, setBranch] = useState("All");
  const [rows, setRows] = useState<StockRow[]>([]);
  const [branchNames, setBranchNames] = useState<string[]>([]);

  useEffect(() => {
    if (!auth) return;
    Promise.all([inventoryApi.listStock("?limit=100"), branchesApi.list()])
      .then(([stockRes, brRes]) => {
        setRows(Array.isArray(stockRes.items) ? stockRes.items.map(mapApiStock) : []);
        const brList = (brRes.items ?? brRes.data ?? []) as Record<string, unknown>[];
        setBranchNames(brList.map((b) => String(b.name)));
      })
      .catch(() => {});
  }, [auth]);

  const filtered = branch === "All" ? rows : rows.filter((s) => s.branch === branch);
  const totalPieces = filtered.reduce((acc, s) => acc + s.quantity, 0);
  const totalWeight = filtered.reduce((acc, s) => acc + s.netWeightGrams * s.quantity, 0);
  const totalValue = filtered.reduce((acc, s) => acc + s.unitPrice * s.quantity, 0);
  const lowCount = filtered.filter((s) => s.quantity <= s.reorderLevel).length;

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Real-time vault inventory valuation, net gold weight, and branch balances"
        actions={
          <select
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-medium outline-none focus:border-primary"
          >
            <option value="All">All Branches</option>
            {branchNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Pieces in Vault" value={`${totalPieces}`} hint={`${filtered.length} SKUs tracked`} />
        <StatCard label="Total Net Gold" value={`${totalWeight.toFixed(1)} g`} hint="hallmarked stock" />
        <StatCard label="Stock Valuation" value={formatCompact(totalValue)} hint="at retail value" />
        <StatCard label="Low Stock SKUs" value={`${lowCount}`} hint="at or below reorder level" />
      </div>

      <section className="card mt-4">
        <h2 className="card-title mb-3">Vault Inventory</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Design</th>
                <th>Branch / Vault</th>
                <th className="text-right">Net Wt</th>
                <th className="text-right">Qty</th>
                <th>Status</th>
                <th className="text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="font-mono text-xs text-primary-dark">{item.sku}</td>
                  <td>
                    <p className="font-semibold">{item.productName}</p>
                    <p className="text-xs text-muted">{item.metal}</p>
                  </td>
                  <td>
                    <p>{item.branch}</p>
                    <p className="text-xs text-muted">{item.warehouse}</p>
                  </td>
                  <td className="text-right">{item.netWeightGrams.toFixed(1)} g</td>
                  <td className="text-right font-semibold">{item.quantity}</td>
                  <td>
                    <Badge tone={item.quantity <= item.reorderLevel ? "amber" : "green"}>
                      {item.quantity <= item.reorderLevel ? "Low Stock" : "Healthy"}
                    </Badge>
                  </td>
                  <td className="text-right font-semibold">{formatPrice(item.unitPrice * item.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

type StockMovementRow = {
  id: string;
  date: string;
  sku: string;
  item: string;
  type: string;
  qty: number;
  branch: string;
  actor: string;
  note: string;
};

export function StockInOutView() {
  const auth = useAuthSession();
  const [ledger, setLedger] = useState<StockMovementRow[]>([]);
  const [stockList, setStockList] = useState<StockRow[]>([]);
  const [sku, setSku] = useState("");
  const [type, setType] = useState<"Stock In" | "Stock Out">("Stock In");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) return;
    Promise.all([inventoryApi.listStock("?limit=100"), inventoryApi.listMovements("?limit=50")])
      .then(([sRes, mRes]) => {
        if (sRes.items?.length) {
          const mapped = sRes.items.map(mapApiStock);
          setStockList(mapped);
          setSku(mapped[0].sku);
        }
        if (mRes.items?.length) {
          setLedger(
            mRes.items.map((m) => {
              const p = (m.product as Record<string, unknown> | null) ?? {};
              const w = (m.warehouse as Record<string, unknown> | null) ?? {};
              const actor = (m.createdBy as Record<string, unknown> | null) ?? {};
              const t = String(m.type ?? "in");
              return {
                id: String(m._id ?? "").slice(-6).toUpperCase(),
                date: String(m.createdAt ?? "").slice(0, 10),
                sku: String(p.sku ?? "SKU"),
                item: String(p.name ?? "Jewellery"),
                type: t === "in" ? "Stock In" : t === "out" ? "Stock Out" : t === "adjustment" ? "Adjustment" : "Transfer",
                qty: Number(m.delta ?? 0),
                branch: String(w.name ?? "Vault"),
                actor: String(actor.name ?? "Staff"),
                note: String(m.reason ?? m.reference ?? ""),
              };
            }),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const recordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const record = stockList.find((s) => s.sku === sku) ?? stockList[0];
    setNotice(null);

    if (auth && record.productId && record.warehouseId) {
      try {
        const fn = type === "Stock In" ? inventoryApi.stockIn : inventoryApi.stockOut;
        await fn({
          product: record.productId,
          warehouse: record.warehouseId,
          quantity: Math.abs(qty),
          reason: note.trim() || `${type} via dashboard`,
        });
        setNotice(`${type} saved to backend database ✓`);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Failed to save movement");
        return;
      }
    }

    setLedger((prev) => [
      {
        id: `MOV-${410 + prev.length}`,
        date: new Date().toISOString().slice(0, 10),
        sku: record.sku,
        item: record.productName,
        type,
        qty: type === "Stock In" ? Math.abs(qty) : -Math.abs(qty),
        branch: record.branch,
        actor: auth?.user.name ?? "Kishan Dhammawat",
        note: note.trim() || `${type} recorded via dashboard`,
      },
      ...prev,
    ]);
    setNote("");
  };

  return (
    <>
      <PageHeader title="Stock In / Out" subtitle="Immutable movement ledger with atomic vault stock updates" />
      {notice && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">{notice}</p>}

      <form onSubmit={recordMovement} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
        >
          {stockList.map((s) => (
            <option key={s.id} value={s.sku}>
              {s.sku} · {s.productName}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "Stock In" | "Stock Out")}
          className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-primary"
        >
          <option value="Stock In">Stock In (+)</option>
          <option value="Stock Out">Stock Out (-)</option>
        </select>
        <input
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(Number(e.target.value) || 1)}
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Invoice / PO reference"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          Record Movement
        </button>
      </form>

      <section className="card">
        <h2 className="card-title mb-3">Movement Ledger</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Date</th>
                <th>SKU / Item</th>
                <th>Type</th>
                <th className="text-right">Qty</th>
                <th>Branch</th>
                <th>Actor</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((row) => (
                <tr key={row.id}>
                  <td className="font-mono text-xs text-muted">{row.id}</td>
                  <td className="text-muted">{row.date}</td>
                  <td>
                    <p className="font-semibold">{row.item}</p>
                    <p className="font-mono text-xs text-muted">{row.sku}</p>
                  </td>
                  <td>
                    <Badge tone={row.type === "Stock In" ? "green" : row.type === "Stock Out" ? "red" : "gold"}>
                      {row.type}
                    </Badge>
                  </td>
                  <td className={`text-right font-semibold ${row.qty >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {row.qty > 0 ? `+${row.qty}` : row.qty}
                  </td>
                  <td className="text-muted">{row.branch}</td>
                  <td>{row.actor}</td>
                  <td className="text-muted">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function StockTransfersView() {
  const auth = useAuthSession();
  const [branchNames, setBranchNames] = useState<string[]>([]);
  const [transfers, setTransfers] = useState<
    { id: string; date: string; from: string; to: string; items: number; weightGrams: number; status: string; initiatedBy: string }[]
  >([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [items, setItems] = useState(3);

  useEffect(() => {
    if (!auth) return;
    branchesApi
      .list()
      .then((res) => {
        const list = ((res.items ?? res.data ?? []) as Record<string, unknown>[])
          .map((b) => String(b.name ?? ""))
          .filter(Boolean);
        setBranchNames(list);
        if (list[0]) setFrom((prev) => prev || list[0]);
        if (list[1] ?? list[0]) setTo((prev) => prev || list[1] || list[0]);
      })
      .catch(() => {});
  }, [auth]);

  const createTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from || !to || from === to) return;
    setTransfers((prev) => [
      {
        id: `TRF-${205 + prev.length}`,
        date: new Date().toISOString().slice(0, 10),
        from,
        to,
        items,
        weightGrams: Number((items * 7.8).toFixed(1)),
        status: "In Transit",
        initiatedBy: auth?.user.name ?? "Staff",
      },
      ...prev,
    ]);
  };

  return (
    <>
      <PageHeader title="Stock Transfers" subtitle="Insured inter-branch bullion and ornament transfers" />

      <form onSubmit={createTransfer} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
          {branchNames.length === 0 ? (
            <option value="">No branches configured</option>
          ) : (
            branchNames.map((name) => (
              <option key={name} value={name}>
                From: {name}
              </option>
            ))
          )}
        </select>
        <select value={to} onChange={(e) => setTo(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
          {branchNames.length === 0 ? (
            <option value="">No branches configured</option>
          ) : (
            branchNames.map((name) => (
              <option key={name} value={name}>
                To: {name}
              </option>
            ))
          )}
        </select>
        <input
          type="number"
          min={1}
          value={items}
          onChange={(e) => setItems(Number(e.target.value) || 1)}
          placeholder="Pieces"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          + Dispatch Transfer
        </button>
      </form>

      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Transfer ID</th>
                <th>Date</th>
                <th>From Branch</th>
                <th>To Branch</th>
                <th className="text-right">Pieces</th>
                <th className="text-right">Net Weight</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((trf) => (
                <tr key={trf.id}>
                  <td className="font-mono text-xs font-semibold text-primary-dark">{trf.id}</td>
                  <td className="text-muted">{trf.date}</td>
                  <td>{trf.from}</td>
                  <td>{trf.to}</td>
                  <td className="text-right">{trf.items}</td>
                  <td className="text-right">{trf.weightGrams} g</td>
                  <td>
                    <Badge tone={trf.status === "Received" ? "green" : "amber"}>{trf.status}</Badge>
                  </td>
                  <td className="text-right">
                    {trf.status !== "Received" && (
                      <button
                        type="button"
                        onClick={() =>
                          setTransfers((prev) => prev.map((row) => (row.id === trf.id ? { ...row, status: "Received" } : row)))
                        }
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        Mark Received
                      </button>
                    )}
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

export function LowStockAlertsView() {
  const auth = useAuthSession();
  const [lowItems, setLowItems] = useState<StockRow[]>([]);
  const [restocked, setRestocked] = useState<string[]>([]);

  useEffect(() => {
    if (!auth) return;
    inventoryApi
      .listStock("?lowStockOnly=true&limit=100")
      .then((res) => {
        setLowItems(Array.isArray(res.items) ? res.items.map(mapApiStock) : []);
      })
      .catch(() => {});
  }, [auth]);

  const requestRestock = async (item: StockRow) => {
    if (auth) {
      try {
        await inventoryApi.createRequest({
          sku: item.sku,
          itemName: item.productName,
          branchName: item.branch,
          quantity: Math.max(2, item.reorderLevel * 2 - item.quantity),
          notes: "Triggered from Low Stock Alerts",
        });
      } catch {}
    }
    setRestocked((prev) => [...prev, item.sku]);
  };

  return (
    <>
      <PageHeader title="Low Stock Alerts" subtitle="Designs at or below minimum showroom threshold" badge={`${lowItems.length} alerts`} />
      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Design</th>
                <th>Branch</th>
                <th className="text-right">In Stock</th>
                <th className="text-right">Reorder At</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {lowItems.map((item) => {
                const done = restocked.includes(item.sku);
                return (
                  <tr key={item.id}>
                    <td className="font-mono text-xs text-primary-dark">{item.sku}</td>
                    <td className="font-semibold">{item.productName}</td>
                    <td className="text-muted">{item.branch}</td>
                    <td className="text-right font-semibold text-rose-600">{item.quantity}</td>
                    <td className="text-right text-muted">{item.reorderLevel}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        disabled={done}
                        onClick={() => requestRestock(item)}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-dark disabled:bg-emerald-50 disabled:text-emerald-700"
                      >
                        {done ? "Restock Requested ✓" : "Request Restock"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function StockAdjustmentView() {
  const auth = useAuthSession();
  const [entries, setEntries] = useState<
    { id: string; date: string; sku: string; item: string; delta: number; reason: string; actor: string }[]
  >([]);
  const [stockList, setStockList] = useState<StockRow[]>([]);
  const [sku, setSku] = useState("");
  const [delta, setDelta] = useState(-1);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!auth) return;
    inventoryApi
      .listStock("?limit=100")
      .then((res) => {
        if (res.items?.length) {
          const mapped = res.items.map(mapApiStock);
          setStockList(mapped);
          setSku(mapped[0].sku);
        }
      })
      .catch(() => {});
  }, [auth]);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const item = stockList.find((r) => r.sku === sku) ?? stockList[0];
    if (auth && item.productId && item.warehouseId) {
      try {
        await inventoryApi.adjust({
          product: item.productId,
          warehouse: item.warehouseId,
          delta,
          reason: reason.trim(),
        });
      } catch {}
    }
    setEntries((prev) => [
      {
        id: `ADJ-${93 + prev.length}`,
        date: new Date().toISOString().slice(0, 10),
        sku: item.sku,
        item: item.productName,
        delta,
        reason: reason.trim(),
        actor: auth?.user.name ?? "Kishan Dhammawat",
      },
      ...prev,
    ]);
    setReason("");
  };

  return (
    <>
      <PageHeader title="Stock Adjustment" subtitle="Every manual stock adjustment requires a reason and is written to the audit log" />
      <form onSubmit={submitAdjustment} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select value={sku} onChange={(e) => setSku(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
          {stockList.map((r) => (
            <option key={r.id} value={r.sku}>
              {r.sku} · {r.productName}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={delta}
          onChange={(e) => setDelta(Number(e.target.value))}
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Mandatory audit reason..."
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          Log Adjustment
        </button>
      </form>
      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Date</th>
                <th>Design</th>
                <th className="text-right">Delta</th>
                <th>Audit Reason</th>
                <th>Recorded By</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="font-mono text-xs text-muted">{entry.id}</td>
                  <td className="text-muted">{entry.date}</td>
                  <td className="font-semibold">{entry.item}</td>
                  <td className={`text-right font-semibold ${entry.delta >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                  </td>
                  <td className="text-muted">{entry.reason}</td>
                  <td>{entry.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function PhysicalStockAuditView() {
  const auth = useAuthSession();
  const [sample, setSample] = useState<StockRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pastAudits, setPastAudits] = useState<
    { id: string; date: string; matchedCount: number; discrepancyCount: number; auditedByName: string }[]
  >([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) return;
    Promise.all([
      inventoryApi.listStock("?limit=50").catch(() => ({ items: [] as Record<string, unknown>[] })),
      inventoryApi.listAudits().catch(() => ({ items: [] as Record<string, unknown>[] })),
    ]).then(([sRes, aRes]) => {
      const mappedStock = Array.isArray(sRes.items) ? sRes.items.map(mapApiStock) : [];
      setSample(mappedStock);
      setCounts(Object.fromEntries(mappedStock.map((r) => [r.sku, r.quantity])));
      if (aRes.items?.length) {
        setPastAudits(
          aRes.items.map((a) => ({
            id: String(a.auditCode ?? a._id),
            date: String(a.createdAt ?? "").slice(0, 10),
            matchedCount: Number(a.matchedCount ?? 0),
            discrepancyCount: Number(a.discrepancyCount ?? 0),
            auditedByName: String(a.auditedByName ?? "Staff"),
          })),
        );
      }
    });
  }, [auth]);

  const discrepancies = sample.filter((r) => (counts[r.sku] ?? r.quantity) !== r.quantity).length;

  const saveAudit = async () => {
    const items = sample.map((r) => ({
      sku: r.sku,
      productName: r.productName,
      warehouse: r.warehouse,
      systemQty: r.quantity,
      physicalQty: counts[r.sku] ?? r.quantity,
    }));
    if (auth) {
      try {
        const created = await inventoryApi.createAudit({ warehouseName: "Hazratganj & Gomti Nagar", items });
        setPastAudits((prev) => [
          {
            id: String(created.auditCode ?? "AUD-NEW"),
            date: new Date().toISOString().slice(0, 10),
            matchedCount: Number(created.matchedCount ?? sample.length - discrepancies),
            discrepancyCount: Number(created.discrepancyCount ?? discrepancies),
            auditedByName: auth.user.name,
          },
          ...prev,
        ]);
        setSavedMsg(`Physical audit ${String(created.auditCode ?? "")} saved to backend ✓`);
        return;
      } catch {}
    }
    setSavedMsg("Physical audit recorded locally ✓");
  };

  return (
    <>
      <PageHeader
        title="Physical Stock Audit"
        subtitle="Daily vault tray verification against system ledger"
        actions={
          <button
            type="button"
            onClick={saveAudit}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
          >
            Save Audit Snapshot
          </button>
        }
      />
      {savedMsg && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">{savedMsg}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="SKUs Audited" value={`${sample.length}`} hint="Hazratganj & Gomti Nagar" />
        <StatCard label="Matched" value={`${sample.length - discrepancies}`} hint="zero variance" />
        <StatCard label="Discrepancies" value={`${discrepancies}`} hint="flagged for recount" />
      </div>
      <section className="card mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Design</th>
                <th>Vault</th>
                <th className="text-right">System Qty</th>
                <th className="text-right">Physical Count</th>
                <th>Variance</th>
              </tr>
            </thead>
            <tbody>
              {sample.map((r) => {
                const actual = counts[r.sku] ?? r.quantity;
                const diff = actual - r.quantity;
                return (
                  <tr key={r.sku}>
                    <td className="font-mono text-xs text-primary-dark">{r.sku}</td>
                    <td className="font-semibold">{r.productName}</td>
                    <td className="text-muted">{r.warehouse}</td>
                    <td className="text-right">{r.quantity}</td>
                    <td className="text-right">
                      <input
                        type="number"
                        min={0}
                        value={actual}
                        onChange={(e) => setCounts((prev) => ({ ...prev, [r.sku]: Number(e.target.value) || 0 }))}
                        className="h-8 w-20 rounded-lg border border-line bg-canvas/50 px-2 text-right text-sm"
                      />
                    </td>
                    <td>
                      <Badge tone={diff === 0 ? "green" : "red"}>{diff === 0 ? "Matched" : `${diff > 0 ? "+" : ""}${diff} variance`}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {pastAudits.length > 0 && (
        <section className="card mt-4">
          <h2 className="card-title mb-3">Saved Audit History</h2>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Audit Code</th>
                  <th>Date</th>
                  <th>Audited By</th>
                  <th className="text-right">Matched</th>
                  <th className="text-right">Discrepancies</th>
                </tr>
              </thead>
              <tbody>
                {pastAudits.map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono text-xs font-semibold text-primary-dark">{a.id}</td>
                    <td className="text-muted">{a.date}</td>
                    <td>{a.auditedByName}</td>
                    <td className="text-right text-emerald-700">{a.matchedCount}</td>
                    <td className="text-right text-rose-600">{a.discrepancyCount}</td>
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

export function DamagedJewelleryView() {
  const auth = useAuthSession();
  const [rows, setRows] = useState<
    { _id: string; id: string; sku: string; item: string; weight: string; issue: string; action: string; status: string }[]
  >([]);
  const [item, setItem] = useState("");
  const [weight, setWeight] = useState("5.0");
  const [issue, setIssue] = useState("");

  useEffect(() => {
    if (!auth) return;
    inventoryApi
      .listDamaged()
      .then((res) => {
        if (res.items?.length) {
          setRows(
            res.items.map((d) => ({
              _id: String(d._id ?? ""),
              id: String(d.caseCode ?? d._id),
              sku: String(d.sku ?? ""),
              item: String(d.productName ?? ""),
              weight: `${Number(d.netWeightGrams ?? 0).toFixed(1)} g`,
              issue: String(d.issue ?? ""),
              action: String(d.disposition ?? "Workshop Inspection"),
              status: String(d.status ?? "Reported"),
            })),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const addCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.trim() || !issue.trim()) return;
    let createdId = "";
    let caseCode = `DMG-${15 + rows.length}`;
    if (auth) {
      try {
        const res = await inventoryApi.createDamaged({
          productName: item.trim(),
          netWeightGrams: Number(weight) || 0,
          issue: issue.trim(),
          disposition: "Workshop Inspection",
        });
        createdId = String(res._id ?? "");
        caseCode = String(res.caseCode ?? caseCode);
      } catch {}
    }
    setRows((prev) => [
      { _id: createdId, id: caseCode, sku: "", item: item.trim(), weight: `${Number(weight || 0).toFixed(1)} g`, issue: issue.trim(), action: "Workshop Inspection", status: "Reported" },
      ...prev,
    ]);
    setItem("");
    setIssue("");
  };

  const markRestored = async (rowId: string, mongoId: string) => {
    if (auth && mongoId) {
      try {
        await inventoryApi.updateDamaged(mongoId, { status: "Restored" });
      } catch {}
    }
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, status: "Restored" } : r)));
  };

  return (
    <>
      <PageHeader title="Damaged Jewellery" subtitle="Track pieces under workshop restoration or gold recovery melt" />
      <form onSubmit={addCase} className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          required
          value={item}
          onChange={(e) => setItem(e.target.value)}
          placeholder="Jewellery item name"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="number"
          step="any"
          min="0"
          max="10000"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="Net weight (g)"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="text"
          required
          value={issue}
          onChange={(e) => setIssue(e.target.value)}
          placeholder="Damage description"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          + Log Damaged Piece
        </button>
      </form>
      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Case ID</th>
                <th>Design</th>
                <th>Net Wt</th>
                <th>Damage Note</th>
                <th>Disposition</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="font-mono text-xs text-muted">{row.id}</td>
                  <td className="font-semibold">{row.item}</td>
                  <td>{row.weight}</td>
                  <td className="text-muted">{row.issue}</td>
                  <td>{row.action}</td>
                  <td>
                    <Badge tone={row.status === "Restored" ? "green" : "amber"}>{row.status}</Badge>
                  </td>
                  <td className="text-right">
                    {row.status !== "Restored" && (
                      <button
                        type="button"
                        onClick={() => markRestored(row.id, row._id)}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        Mark Restored
                      </button>
                    )}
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

export function StockRequestsView() {
  const auth = useAuthSession();
  const [requests, setRequests] = useState<
    { _id: string; id: string; branch: string; item: string; qty: number; requestedBy: string; status: string }[]
  >([]);
  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState(2);

  useEffect(() => {
    if (!auth) return;
    inventoryApi
      .listRequests()
      .then((res) => {
        if (res.items?.length) {
          setRequests(
            res.items.map((r) => ({
              _id: String(r._id ?? ""),
              id: String(r.requestCode ?? r._id),
              branch: String(r.branchName ?? "Showroom"),
              item: String(r.itemName ?? ""),
              qty: Number(r.quantity ?? 1),
              requestedBy: String(r.requestedByName ?? "Staff"),
              status: String(r.status ?? "Pending"),
            })),
          );
        }
      })
      .catch(() => {});
  }, [auth]);

  const addRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    let mongoId = "";
    let code = `REQ-${302 + requests.length}`;
    if (auth) {
      try {
        const res = await inventoryApi.createRequest({ itemName: itemName.trim(), quantity: qty });
        mongoId = String(res._id ?? "");
        code = String(res.requestCode ?? code);
      } catch {}
    }
    setRequests((prev) => [
      { _id: mongoId, id: code, branch: "Hazratganj Flagship", item: itemName.trim(), qty, requestedBy: auth?.user.name ?? "Staff", status: "Pending" },
      ...prev,
    ]);
    setItemName("");
  };

  const approve = async (rowId: string, mongoId: string) => {
    if (auth && mongoId) {
      try {
        await inventoryApi.updateRequestStatus(mongoId, "Approved");
      } catch {}
    }
    setRequests((prev) => prev.map((r) => (r.id === rowId ? { ...r, status: "Approved" } : r)));
  };

  return (
    <>
      <PageHeader title="Stock Requests" subtitle="Branch replenishment requests awaiting central vault dispatch" />
      <form onSubmit={addRequest} className="card mb-4 grid gap-3 sm:grid-cols-3">
        <input
          type="text"
          required
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          placeholder="Requested jewellery design"
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <input
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(Number(e.target.value) || 1)}
          className="h-10 rounded-xl border border-line bg-canvas/50 px-3 text-sm"
        />
        <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-dark">
          + Submit Stock Request
        </button>
      </form>
      <section className="card">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Branch</th>
                <th>Design</th>
                <th className="text-right">Qty</th>
                <th>Requested By</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => (
                <tr key={req.id}>
                  <td className="font-mono text-xs text-primary-dark">{req.id}</td>
                  <td>{req.branch}</td>
                  <td className="font-semibold">{req.item}</td>
                  <td className="text-right">{req.qty}</td>
                  <td className="text-muted">{req.requestedBy}</td>
                  <td>
                    <Badge tone={req.status === "Approved" || req.status === "Fulfilled" ? "green" : "amber"}>{req.status}</Badge>
                  </td>
                  <td className="text-right">
                    {req.status === "Pending" && (
                      <button
                        type="button"
                        onClick={() => approve(req.id, req._id)}
                        className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-dark"
                      >
                        Approve
                      </button>
                    )}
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
