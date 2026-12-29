"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui";
import {
  categoriesApi,
  inventoryApi,
  isAuthenticated,
  metalRatesApi,
  productsApi,
  resolveMediaUrl,
  useAuthSession,
  type BulkProductResultItem,
} from "@/lib/apiClient";
import {
  buildBackendBulkItemPayload,
  generateSampleProductCsv,
  hydrateBulkProductRows,
  parseProductCsvText,
  type CategoryRef,
  type HydratedBulkProductRow,
  type ParsedCsvRow,
} from "@/lib/csvProducts";
import { calcJewelleryCosting, round3 } from "@/lib/jewelleryCosting";
import { formatPrice } from "@/lib/format";
import { adminScopedHref } from "@/lib/navigation";
import {
  categoryOptions,
  mapBackendProductToManaged,
  syncManagedProductsFromBackend,
  upsertManagedProduct,
} from "@/lib/productStore";
import initialGoldRates from "@store/data/gold-rates.json";
import type { GoldRatesInput } from "@store/lib/goldPricing";

type WarehouseOption = {
  _id: string;
  name: string;
  code?: string;
};

type RowFilter = "all" | "ready" | "matched" | "errors";

export function ProductBulkUploadView() {
  const auth = useAuthSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ParsedCsvRow[]>([]);
  const [hydratedRows, setHydratedRows] = useState<HydratedBulkProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryRef[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseId, setWarehouseId] = useState<string>("");
  const [liveRates, setLiveRates] = useState<GoldRatesInput>(initialGoldRates as GoldRatesInput);

  const [onDuplicateSku, setOnDuplicateSku] = useState<"skip" | "update" | "error">("skip");
  const [fillFromExistingDb, setFillFromExistingDb] = useState(true);
  const [rowFilter, setRowFilter] = useState<RowFilter>("all");
  const [expandedRowNum, setExpandedRowNum] = useState<number | null>(null);
  const [showColumnGuide, setShowColumnGuide] = useState(false);

  const [skuLookupInput, setSkuLookupInput] = useState("");
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [importResults, setImportResults] = useState<BulkProductResultItem[] | null>(null);

  const loadReferenceData = useCallback(async (): Promise<{
    cats: CategoryRef[];
    rates: GoldRatesInput;
    whList: WarehouseOption[];
  }> => {
    const fallbackCats: CategoryRef[] = categoryOptions.map((c) => ({
      _id: c.slug,
      name: c.label,
      slug: c.slug,
    }));

    const [catRes, rateRes, whRes] = await Promise.all([
      categoriesApi.list().catch(() => ({ items: [], data: [] })),
      metalRatesApi.caratRates().catch(() => null),
      isAuthenticated() ? inventoryApi.listWarehouses().catch(() => ({ items: [], data: [] })) : Promise.resolve({ items: [], data: [] }),
    ]);

    const rawCats = ((catRes.items ?? catRes.data ?? []) as Record<string, unknown>[]).map((c) => ({
      _id: String(c._id ?? c.slug ?? ""),
      name: String(c.name ?? ""),
      slug: String(c.slug ?? ""),
    }));
    const cats = rawCats.length > 0 ? rawCats : fallbackCats;

    let rates = initialGoldRates as GoldRatesInput;
    if (rateRes && typeof rateRes === "object") {
      const payload = (rateRes.data && typeof rateRes.data === "object"
        ? rateRes.data
        : rateRes) as Record<string, unknown>;
      const g24 = Number(payload.gold24kPer10g);
      const g18 = Number(payload.gold18kPer10g);
      const g14 = Number(payload.gold14kPer10g);
      if (g24 > 0) {
        rates = {
          ...(initialGoldRates as GoldRatesInput),
          gold24kPer10g: g24,
          gold18kPer10g: g18 > 0 ? g18 : Math.round(g24 * 0.75),
          gold14kPer10g: g14 > 0 ? g14 : Math.round(g24 * 0.585),
          otherMetals: Array.isArray(payload.otherMetals)
            ? (payload.otherMetals as GoldRatesInput["otherMetals"])
            : (initialGoldRates as GoldRatesInput).otherMetals,
        };
      }
    }

    const whList = ((whRes.items ?? whRes.data ?? []) as Record<string, unknown>[]).map((w) => ({
      _id: String(w._id ?? ""),
      name: String(w.name ?? "Main Vault"),
      code: typeof w.code === "string" ? w.code : undefined,
    }));

    setCategories(cats);
    setLiveRates(rates);
    setWarehouses(whList);
    setWarehouseId((prev) => prev || whList[0]?._id || "");

    return { cats, rates, whList };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => (active ? loadReferenceData() : undefined))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadReferenceData]);

  const fetchAndHydrateRows = useCallback(
    async (
      sourceRows: ParsedCsvRow[],
      options?: { fillDb?: boolean; customLabel?: string },
    ) => {
      if (!sourceRows.length) {
        setHydratedRows([]);
        return;
      }

      setFetchingDetails(true);
      setErrorMsg(null);
      setImportResults(null);
      try {
        const { cats, rates } = await loadReferenceData();
        const codes = Array.from(
          new Set(
            sourceRows
              .flatMap((r) => [r.raw.sku, r.raw.barcode])
              .map((v) => String(v ?? "").trim().toUpperCase())
              .filter((v) => v.length >= 2 && v.length <= 40),
          ),
        ).slice(0, 300);

        const existingBySku = new Map<string, Record<string, unknown>>();
        if (isAuthenticated() && codes.length > 0) {
          const lookupRes = await productsApi.bulkLookup(codes).catch(() => ({ items: [] as Record<string, unknown>[] }));
          const foundItems = (lookupRes.items ?? []) as Record<string, unknown>[];
          for (const item of foundItems) {
            const skuKey = String(item.sku ?? "").trim().toUpperCase();
            if (skuKey) existingBySku.set(skuKey, item);
            const barKey = String(item.barcode ?? "").trim().toUpperCase();
            if (barKey && !existingBySku.has(barKey)) existingBySku.set(barKey, item);
          }
        }

        const nextHydrated = hydrateBulkProductRows(sourceRows, {
          categories: cats,
          rates,
          existingBySku,
          fillFromExistingDb: options?.fillDb ?? fillFromExistingDb,
        });
        setHydratedRows(nextHydrated);

        const matchedCount = nextHydrated.filter((r) => r.matchedDbProduct).length;
        const readyCount = nextHydrated.filter((r) => r.errors.length === 0).length;
        setStatusMsg(
          `${options?.customLabel ? `${options.customLabel}: ` : ""}Fetched details for ${nextHydrated.length} row(s) — ${readyCount} ready, ${matchedCount} matched in MongoDB.`,
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to fetch product details.");
      } finally {
        setFetchingDetails(false);
      }
    },
    [fillFromExistingDb, loadReferenceData],
  );

  const handleCsvText = async (text: string, label: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setImportResults(null);
    const parsed = parseProductCsvText(text);
    if (parsed.error || parsed.rows.length === 0) {
      setParsedRows([]);
      setHydratedRows([]);
      setErrorMsg(parsed.error ?? "No product rows found in the CSV file.");
      return;
    }
    setFileName(label);
    setParsedRows(parsed.rows);
    await fetchAndHydrateRows(parsed.rows, { customLabel: label });
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv" && !file.type.includes("csv")) {
      setErrorMsg("Please upload a valid .csv file.");
      return;
    }
    const text = await file.text();
    await handleCsvText(text, file.name);
  };

  const handleDownloadSample = () => {
    const csv = generateSampleProductCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dhammawat-products-bulk-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleRows = async () => {
    await handleCsvText(generateSampleProductCsv(), "sample-products.csv");
  };

  const handleFetchBySkus = async () => {
    const rawCodes = Array.from(
      new Set(
        skuLookupInput
          .split(/[\s,;|\n]+/)
          .map((c) => c.trim().toUpperCase())
          .filter((c) => c.length >= 2 && c.length <= 40),
      ),
    );
    if (!rawCodes.length) {
      setErrorMsg("Enter at least one SKU or barcode to fetch details.");
      return;
    }

    const startRow = parsedRows.length ? Math.max(...parsedRows.map((r) => r.rowNumber)) : 1;
    const newParsed: ParsedCsvRow[] = rawCodes.map((sku, idx) => ({
      rowNumber: startRow + idx + 1,
      raw: { sku },
    }));
    const merged = [...parsedRows, ...newParsed];
    setParsedRows(merged);
    if (!fileName) setFileName("Fetched by SKU");
    setSkuLookupInput("");
    await fetchAndHydrateRows(merged, { fillDb: true, customLabel: `Added ${rawCodes.length} SKU lookup(s)` });
  };

  const updateRowField = (
    rowNumber: number,
    patch: Partial<HydratedBulkProductRow>,
  ) => {
    setHydratedRows((prev) =>
      prev.map((row) => {
        if (row.rowNumber !== rowNumber) return row;
        const next = { ...row, ...patch };
        const errs: string[] = [];
        if (!next.sku || !/^[A-Z0-9-]{2,40}$/.test(next.sku)) {
          errs.push("Valid SKU required (2–40 chars, letters/numbers/hyphens).");
        }
        if (!next.name || next.name.trim().length < 2) {
          errs.push("Product name must be at least 2 characters.");
        }
        if (!next.categoryId) {
          errs.push("Select a valid category.");
        }
        if (next.netWeight <= 0) {
          errs.push("Net weight (g) must be greater than 0.");
        }
        if (next.grossWeight <= 0 || next.netWeight > next.grossWeight) {
          errs.push("Gross weight must be >= net weight and > 0.");
        }
        if (next.makingChargeType === "percentage" && next.makingChargeValue > 100) {
          errs.push("Percentage making charge cannot exceed 100%.");
        }
        next.estimatedPrice = calcJewelleryCosting({
          metalLabel: next.metalLabel,
          purityPercentage: next.purityPercentage,
          grossWeightGrams: next.grossWeight,
          netWeightGrams: next.netWeight,
          components: next.metalComponents,
          makingChargeType: next.makingChargeType,
          makingChargeValue: next.makingChargeValue,
          stoneCharges: next.stoneCharges,
          stoneSettingCharge: 0,
          wastagePercent: 0,
          wastageAmount: 0,
          otherCharges: 0,
          discountAmount: 0,
          gstPercent: next.gstRate,
          manualSellingPrice: next.sellingPrice,
          mrpPrice: next.compareAtPrice,
          costPrice: null,
          rates: liveRates,
        }).effectiveSellingPrice;
        next.errors = errs;
        if (errs.length > 0) next.selected = false;
        return next;
      }),
    );
  };

  const summary = useMemo(() => {
    const total = hydratedRows.length;
    const valid = hydratedRows.filter((r) => r.errors.length === 0).length;
    const matched = hydratedRows.filter((r) => Boolean(r.matchedDbProduct)).length;
    const invalid = hydratedRows.filter((r) => r.errors.length > 0).length;
    const selected = hydratedRows.filter((r) => r.selected && r.errors.length === 0).length;
    return { total, valid, matched, invalid, selected };
  }, [hydratedRows]);

  const visibleRows = useMemo(() => {
    return hydratedRows.filter((row) => {
      if (rowFilter === "ready") return row.errors.length === 0;
      if (rowFilter === "matched") return Boolean(row.matchedDbProduct);
      if (rowFilter === "errors") return row.errors.length > 0;
      return true;
    });
  }, [hydratedRows, rowFilter]);

  const handleBulkUpload = async () => {
    const selectedRows = hydratedRows.filter((r) => r.selected && r.errors.length === 0);
    if (!selectedRows.length) {
      setErrorMsg("Select at least one valid product row to upload.");
      return;
    }
    if (!isAuthenticated()) {
      setErrorMsg("Please sign in to upload products to MongoDB.");
      return;
    }

    setImporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setImportResults(null);

    try {
      const allResults: BulkProductResultItem[] = [];
      let totalCreated = 0;
      let totalUpdated = 0;
      let totalSkipped = 0;
      let totalFailed = 0;

      // Chunk into batches of 200 (matching backend batch limit)
      for (let offset = 0; offset < selectedRows.length; offset += 200) {
        const chunk = selectedRows.slice(offset, offset + 200);
        const items = chunk.map((row) => buildBackendBulkItemPayload(row));
        const res = await productsApi.bulkCreate({
          items,
          onDuplicateSku,
          ...(warehouseId && /^[0-9a-f]{24}$/i.test(warehouseId) ? { warehouseId } : {}),
        });

        totalCreated += Number(res.createdCount ?? 0);
        totalUpdated += Number(res.updatedCount ?? 0);
        totalSkipped += Number(res.skippedCount ?? 0);
        totalFailed += Number(res.failedCount ?? 0);

        for (const r of res.results ?? []) {
          allResults.push({ ...r, index: offset + r.index });
          if (r.product) {
            const mapped = mapBackendProductToManaged(r.product);
            upsertManagedProduct(mapped);
          }
        }
      }

      setImportResults(allResults);
      syncManagedProductsFromBackend().catch(() => {});
      setStatusMsg(
        `Bulk import complete: ${totalCreated} created, ${totalUpdated} updated, ${totalSkipped} skipped, ${totalFailed} failed.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Bulk product import failed.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Step 1: Upload CSV & Template Controls */}
      <div className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-widest text-[#8A6A39] uppercase">
              Step 1 · Upload CSV & Fetch Details
            </p>
            <h2 className="mt-1 text-base font-semibold text-[#0A0A0A]">
              Bulk Product CSV Importer
            </h2>
            <p className="mt-0.5 text-xs text-[#6A5F51]">
              Upload a CSV file to automatically fetch category matches, live bullion pricing, DB SKU conflicts, and preview every product before saving.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="rounded-xl border border-[#E5DEC9] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#D4AF37]"
            >
              Download Sample CSV
            </button>
            <button
              type="button"
              onClick={handleLoadSampleRows}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2 text-xs font-medium text-[#6A5F51] transition-colors hover:border-[#D4AF37] hover:text-[#0A0A0A]"
            >
              Load Sample Rows
            </button>
            <button
              type="button"
              onClick={() => setShowColumnGuide((v) => !v)}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-medium text-[#6A5F51] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
            >
              {showColumnGuide ? "Hide CSV Guide" : "CSV Columns Guide"}
            </button>
          </div>
        </div>

        {showColumnGuide && (
          <div className="mt-4 rounded-xl border border-[#E5DEC9] bg-[#FAF7F2]/80 p-3.5 text-xs text-[#6A5F51]">
            <p className="font-semibold text-[#0A0A0A]">Supported CSV Headers (case-insensitive):</p>
            <p className="mt-1 leading-relaxed">
              <strong className="text-[#0A0A0A]">Required for new items:</strong>{" "}
              <code>SKU</code>, <code>Name</code>, <code>Category</code> (slug, name, or ID),{" "}
              <code>Purity</code> (24K/22K/18K/14K/925/950/999), <code>Net Weight (g)</code>,{" "}
              <code>Gross Weight (g)</code> (defaults to net weight if blank).
            </p>
            <p className="mt-1 leading-relaxed">
              <strong className="text-[#0A0A0A]">Optional pricing & details:</strong>{" "}
              <code>Metal Label</code>, <code>Gold Colour</code>, <code>Making Charge Type</code> (percentage / fixed / per_gram),{" "}
              <code>Making Charge Value</code>, <code>Stone Charges</code>, <code>Selling Price</code> (leave blank for live metal rate calculation),{" "}
              <code>Compare At Price</code>, <code>GST (%)</code>, <code>Stock Qty</code>, <code>Size / Length</code>,{" "}
              <code>Collection</code>, <code>Occasion</code>, <code>HUID</code>, <code>BIS Hallmarked</code>,{" "}
              <code>Diamond Weight (ct)</code>, <code>Diamond Type</code>, <code>Diamond Quality</code>, <code>Diamond Cut</code>,{" "}
              <code>Diamond Clarity</code>, <code>Diamond Colour</code>, <code>Diamond Count</code>,{" "}
              <code>Images</code> (pipe <code>|</code> or comma separated), <code>Details</code> (pipe <code>|</code> separated),{" "}
              <code>Tags</code>, <code>Description</code>, <code>Status</code> (Published / Draft).
            </p>
          </div>
        )}

        {/* Dropzone + Quick SKU Fetch */}
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleFileChange(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D8CDAE] bg-[#FAF7F2]/60 px-5 py-6 text-center transition-colors hover:border-[#D4AF37] hover:bg-[#FAF7F2] lg:col-span-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                handleFileChange(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            <span className="rounded-full bg-[#0A0A0A] px-3 py-1 text-[10px] font-semibold tracking-wider text-[#D4AF37] uppercase">
              CSV File Upload
            </span>
            <p className="mt-2.5 text-sm font-semibold text-[#0A0A0A]">
              {fileName ? `Loaded: ${fileName}` : "Drop your product CSV here, or click to browse"}
            </p>
            <p className="mt-1 text-xs text-[#6A5F51]">
              Supports up to 200 items per batch · 3-decimal weights (e.g. 1.756 g) · UTF-8 CSV
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E5DEC9] bg-[#FAF7F2]/40 p-4">
            <div>
              <p className="text-xs font-semibold text-[#0A0A0A]">Fetch Existing Details by SKU</p>
              <p className="mt-0.5 text-[11px] text-[#6A5F51]">
                Enter SKUs or barcodes separated by commas to pull live DB details into the table.
              </p>
              <textarea
                rows={2}
                value={skuLookupInput}
                onChange={(e) => setSkuLookupInput(e.target.value)}
                placeholder="e.g. DJ-RIN-101, ER14-490"
                className="mt-2 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs outline-none focus:border-[#D4AF37]"
              />
            </div>
            <button
              type="button"
              disabled={fetchingDetails}
              onClick={handleFetchBySkus}
              className="mt-2 w-full rounded-xl border border-[#0A0A0A] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#0A0A0A] hover:text-[#D4AF37] disabled:opacity-50"
            >
              {fetchingDetails ? "Fetching Details…" : "Fetch SKU Details"}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Import Results Report */}
      {importResults && (
        <div className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0A0A0A]">Bulk Upload Report</h3>
              <p className="text-xs text-[#6A5F51]">
                Per-product import results from MongoDB
              </p>
            </div>
            <Link
              href={adminScopedHref("/products", auth?.user)}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              View All Products →
            </Link>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {importResults.map((res, idx) => (
              <div
                key={`${res.sku}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5DEC9] bg-[#FAF7F2]/50 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      res.status === "created" || res.status === "updated"
                        ? "green"
                        : res.status === "skipped"
                          ? "amber"
                          : "red"
                    }
                  >
                    {res.status}
                  </Badge>
                  <span className="font-mono font-semibold text-[#0A0A0A]">{res.sku}</span>
                  <span className="text-[#0A0A0A]">{res.name}</span>
                  {res.message && <span className="text-[#6A5F51]">· {res.message}</span>}
                </div>
                {res.id && (res.status === "created" || res.status === "updated") && (
                  <Link
                    href={adminScopedHref(`/products/${res.id}`, auth?.user)}
                    className="font-semibold text-[#8A6A39] underline"
                  >
                    Open Product
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Step 2 & 3: Batch Configuration + Fetched Product Details Preview */}
      {hydratedRows.length > 0 && (
        <div className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9] pb-4">
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-[#8A6A39] uppercase">
                Step 2 · Fetched Product Details ({summary.total} Rows)
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setRowFilter("all")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    rowFilter === "all" ? "bg-[#0A0A0A] text-[#D4AF37]" : "bg-[#FAF7F2] text-[#6A5F51]"
                  }`}
                >
                  All ({summary.total})
                </button>
                <button
                  type="button"
                  onClick={() => setRowFilter("ready")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    rowFilter === "ready" ? "bg-emerald-700 text-white" : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  Ready ({summary.valid})
                </button>
                <button
                  type="button"
                  onClick={() => setRowFilter("matched")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    rowFilter === "matched" ? "bg-amber-700 text-white" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  Existing DB SKU ({summary.matched})
                </button>
                {summary.invalid > 0 && (
                  <button
                    type="button"
                    onClick={() => setRowFilter("errors")}
                    className={`rounded-full px-3 py-1 font-medium transition-colors ${
                      rowFilter === "errors" ? "bg-rose-700 text-white" : "bg-rose-50 text-rose-800"
                    }`}
                  >
                    Needs Fix ({summary.invalid})
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={fetchingDetails}
                onClick={() => fetchAndHydrateRows(parsedRows, { customLabel: "Refreshed" })}
                className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37] disabled:opacity-50"
              >
                {fetchingDetails ? "Fetching…" : "Re-Fetch Details & Live Rates"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setParsedRows([]);
                  setHydratedRows([]);
                  setFileName("");
                  setImportResults(null);
                  setStatusMsg(null);
                  setErrorMsg(null);
                }}
                className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-medium text-[#6A5F51] hover:border-rose-300 hover:text-rose-700"
              >
                Clear List
              </button>
            </div>
          </div>

          {/* Batch settings bar */}
          <div className="mt-4 grid gap-3 rounded-xl border border-[#E5DEC9] bg-[#FAF7F2]/60 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#6A5F51]">If SKU Already Exists</label>
              <select
                value={onDuplicateSku}
                onChange={(e) => setOnDuplicateSku(e.target.value as "skip" | "update" | "error")}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
              >
                <option value="skip">Skip existing SKUs</option>
                <option value="update">Update existing products</option>
                <option value="error">Mark duplicate SKUs as failed</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#6A5F51]">Initial Stock Warehouse</label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
              >
                {warehouses.length === 0 ? (
                  <option value="">No warehouse selected</option>
                ) : (
                  warehouses.map((wh) => (
                    <option key={wh._id} value={wh._id}>
                      {wh.name} {wh.code ? `(${wh.code})` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#E5DEC9] bg-white px-3 text-xs font-medium text-[#0A0A0A]">
                <input
                  type="checkbox"
                  checked={fillFromExistingDb}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFillFromExistingDb(checked);
                    fetchAndHydrateRows(parsedRows, { fillDb: checked });
                  }}
                />
                Fill blank CSV columns from DB
              </label>
            </div>

            <div className="flex items-end justify-end">
              <button
                type="button"
                disabled={importing || summary.selected === 0}
                onClick={handleBulkUpload}
                className="h-9 w-full rounded-xl bg-[#0A0A0A] px-4 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {importing ? "Adding Products…" : `Add ${summary.selected} Selected Product${summary.selected === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>

          {/* Fetched Products Table */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5DEC9] text-[11px] font-semibold text-[#6A5F51] uppercase">
                  <th className="py-2.5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all valid rows"
                      checked={summary.valid > 0 && summary.selected === summary.valid}
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        setHydratedRows((prev) =>
                          prev.map((row) => ({
                            ...row,
                            selected: row.errors.length === 0 ? nextChecked : false,
                          })),
                        );
                      }}
                    />
                  </th>
                  <th className="py-2.5 pr-3">Product & SKU</th>
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 pr-3">Metal & Purity</th>
                  <th className="py-2.5 pr-3">Gross / Net Wt</th>
                  <th className="py-2.5 pr-3">Making</th>
                  <th className="py-2.5 pr-3">Live Price</th>
                  <th className="py-2.5 pr-3">Stock</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {visibleRows.map((row) => {
                  const thumb = resolveMediaUrl(row.images[0] ?? "/categorys/Ring.jpeg");
                  const isExpanded = expandedRowNum === row.rowNumber;
                  return (
                    <Fragment key={row.rowNumber}>
                      <tr className="align-top hover:bg-[#FAF7F2]/50">
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            disabled={row.errors.length > 0}
                            checked={row.selected}
                            onChange={(e) => updateRowField(row.rowNumber, { selected: e.target.checked })}
                          />
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#E5DEC9] bg-[#FAF7F2]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={thumb} alt={row.name || row.sku} className="h-full w-full object-cover" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0A0A0A]">{row.name || "Untitled Product"}</p>
                              <p className="font-mono text-[11px] text-[#6A5F51]">
                                {row.sku || "NO SKU"} · Row #{row.rowNumber}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={row.categoryId}
                            onChange={(e) => {
                              const picked = categories.find((c) => c._id === e.target.value);
                              updateRowField(row.rowNumber, {
                                categoryId: e.target.value,
                                categoryName: picked?.name ?? "Unmatched",
                              });
                            }}
                            className={`h-8 rounded-lg border bg-white px-2 text-xs outline-none ${
                              row.categoryId ? "border-[#E5DEC9]" : "border-rose-400 bg-rose-50"
                            }`}
                          >
                            {!row.categoryId && <option value="">Select category…</option>}
                            {categories.map((cat) => (
                              <option key={cat._id} value={cat._id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-[#0A0A0A]">{row.metalLabel}</p>
                          <p className="text-[11px] text-[#6A5F51]">
                            {row.purity} ({row.purityPercentage}%)
                            {row.diamondWeightCarat > 0 ? ` · ${row.diamondWeightCarat}ct Dia` : ""}
                          </p>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-medium text-[#0A0A0A]">
                            {row.grossWeight}g / {row.netWeight}g
                          </p>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {row.makingChargeType === "fixed"
                            ? formatPrice(row.makingChargeValue)
                            : row.makingChargeType === "per_gram"
                              ? `${formatPrice(row.makingChargeValue)}/g`
                              : `${row.makingChargeValue}%`}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap font-semibold text-[#0A0A0A]">
                          {formatPrice(row.estimatedPrice)}
                          {row.sellingPrice ? (
                            <span className="block text-[10px] font-normal text-[#6A5F51]">Fixed override</span>
                          ) : (
                            <span className="block text-[10px] font-normal text-[#6A5F51]">Live calc (incl. GST)</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">{row.stockQty} pcs</td>
                        <td className="py-3 pr-3">
                          {row.errors.length > 0 ? (
                            <div className="space-y-1">
                              <Badge tone="red">Needs Fix</Badge>
                              <p className="max-w-[180px] text-[11px] text-rose-700">{row.errors[0]}</p>
                            </div>
                          ) : row.matchedDbProduct ? (
                            <div className="space-y-1">
                              <Badge tone="amber">Exists in DB</Badge>
                              <p className="max-w-[180px] text-[11px] text-[#6A5F51]">
                                {onDuplicateSku === "update" ? "Will update DB record" : onDuplicateSku === "skip" ? "Will skip" : "Duplicate error"}
                              </p>
                            </div>
                          ) : (
                            <Badge tone="green">Ready</Badge>
                          )}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedRowNum(isExpanded ? null : row.rowNumber)}
                            className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                          >
                            {isExpanded ? "Close" : "Inspect / Edit"}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr key={`${row.rowNumber}-details`} className="bg-[#FAF7F2]/75">
                          <td colSpan={10} className="p-4">
                            <div className="grid gap-3 md:grid-cols-4">
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Product Name</label>
                                <input
                                  type="text"
                                  value={row.name}
                                  onChange={(e) => updateRowField(row.rowNumber, { name: e.target.value })}
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">SKU</label>
                                <input
                                  type="text"
                                  value={row.sku}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      sku: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Gross Weight (g)</label>
                                <input
                                  type="number"
                                  step="0.001"
                                  min="0"
                                  value={row.grossWeight}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      grossWeight: round3(Math.max(0, Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Net Weight (g)</label>
                                <input
                                  type="number"
                                  step="0.001"
                                  min="0"
                                  value={row.netWeight}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      netWeight: round3(Math.max(0, Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Making Charge Value</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={row.makingChargeValue}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      makingChargeValue: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Stock Qty</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={row.stockQty}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      stockQty: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">HUID</label>
                                <input
                                  type="text"
                                  value={row.huid}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, { huid: e.target.value.toUpperCase() })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Primary Image Path/URL</label>
                                <input
                                  type="text"
                                  value={row.images[0] ?? ""}
                                  onChange={(e) =>
                                    updateRowField(row.rowNumber, {
                                      images: [e.target.value, ...row.images.slice(1)].filter(Boolean),
                                    })
                                  }
                                  className="mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div className="md:col-span-4">
                                <label className="block text-[11px] font-medium text-[#6A5F51]">Description</label>
                                <textarea
                                  rows={2}
                                  value={row.description}
                                  onChange={(e) => updateRowField(row.rowNumber, { description: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                            </div>

                            {row.matchedDbProduct && (
                              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                                <span className="font-semibold">Fetched Existing MongoDB Record:</span>{" "}
                                {row.matchedDbProduct.name} ({row.matchedDbProduct.sku}) ·{" "}
                                {row.matchedDbProduct.metalLabel || "N/A"} · Gross{" "}
                                {row.matchedDbProduct.grossWeight ?? "-"}g / Net{" "}
                                {row.matchedDbProduct.netWeight ?? "-"}g · DB Price{" "}
                                {row.matchedDbProduct.price ? formatPrice(row.matchedDbProduct.price) : "Live"} · Vault Stock{" "}
                                {row.matchedDbProduct.stockQty ?? 0} pcs
                              </div>
                            )}

                            {row.warnings.length > 0 && (
                              <p className="mt-2 text-[11px] text-amber-700">
                                Note: {row.warnings.join(" · ")}
                              </p>
                            )}
                            {row.errors.length > 0 && (
                              <p className="mt-2 text-[11px] font-semibold text-rose-700">
                                Errors: {row.errors.join(" · ")}
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
