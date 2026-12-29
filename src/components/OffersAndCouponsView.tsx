"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import {
  categoriesApi,
  offersApi,
  productsApi,
  resolveMediaUrl,
  useAuthSession,
} from "@/lib/apiClient";
import { formatDate, formatPrice } from "@/lib/format";

type OfferRecord = {
  _id: string;
  title: string;
  code: string | null;
  kind: "coupon" | "offer";
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderValue: number;
  scope: "all" | "selected";
  productIds: string[];
  productPreviews: { _id: string; name: string; sku: string }[];
  categoryIds: string[];
  categoryPreviews: { _id: string; name: string }[];
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  startDate: string;
  endDate: string;
  highlightText: string;
  isActive: boolean;
};

type ProductOption = {
  _id: string;
  name: string;
  sku: string;
  metal: string;
  price: number;
  image: string;
  categoryId: string;
  categoryName: string;
};

type CategoryOption = {
  _id: string;
  name: string;
  slug: string;
};

const emptyForm = {
  kind: "coupon" as "coupon" | "offer",
  title: "",
  code: "",
  discountType: "percentage" as "percentage" | "fixed",
  discountValue: "10",
  maxDiscountAmount: "",
  minOrderValue: "0",
  scope: "all" as "all" | "selected",
  productIds: [] as string[],
  categoryIds: [] as string[],
  usageLimit: "",
  perUserLimit: "1",
  startDate: "",
  endDate: "",
  highlightText: "",
  isActive: true,
};

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-line bg-canvas/50 px-3 text-xs text-ink outline-none focus:border-primary focus:bg-white";
const labelCls = "block text-[11px] font-medium tracking-wide text-muted uppercase";

function toDateInput(value: unknown): string {
  if (!value) return "";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function mapOffer(raw: Record<string, unknown>): OfferRecord {
  const rawProds = Array.isArray(raw.productIds) ? raw.productIds : [];
  const productIds: string[] = [];
  const productPreviews: { _id: string; name: string; sku: string }[] = [];
  for (const item of rawProds) {
    if (typeof item === "string") {
      productIds.push(item);
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const id = String(obj._id ?? "");
      if (id) {
        productIds.push(id);
        productPreviews.push({ _id: id, name: String(obj.name ?? "Product"), sku: String(obj.sku ?? "") });
      }
    }
  }

  const rawCats = Array.isArray(raw.categoryIds) ? raw.categoryIds : [];
  const categoryIds: string[] = [];
  const categoryPreviews: { _id: string; name: string }[] = [];
  for (const item of rawCats) {
    if (typeof item === "string") {
      categoryIds.push(item);
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const id = String(obj._id ?? "");
      if (id) {
        categoryIds.push(id);
        categoryPreviews.push({ _id: id, name: String(obj.name ?? "Category") });
      }
    }
  }

  return {
    _id: String(raw._id ?? ""),
    title: String(raw.title ?? ""),
    code: raw.code ? String(raw.code).toUpperCase() : null,
    kind: raw.kind === "offer" ? "offer" : "coupon",
    discountType: raw.discountType === "fixed" ? "fixed" : "percentage",
    discountValue: Number(raw.discountValue ?? 0),
    maxDiscountAmount: raw.maxDiscountAmount != null ? Number(raw.maxDiscountAmount) : null,
    minOrderValue: Number(raw.minOrderValue ?? 0),
    scope: raw.scope === "selected" ? "selected" : "all",
    productIds,
    productPreviews,
    categoryIds,
    categoryPreviews,
    usageLimit: raw.usageLimit != null ? Number(raw.usageLimit) : null,
    usedCount: Number(raw.usedCount ?? 0),
    perUserLimit: Number(raw.perUserLimit ?? 1),
    startDate: toDateInput(raw.startDate),
    endDate: toDateInput(raw.endDate),
    highlightText: String(raw.highlightText ?? ""),
    isActive: typeof raw.isActive === "boolean" ? raw.isActive : true,
  };
}

export function OffersAndCouponsView() {
  const auth = useAuthSession();
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [searchList, setSearchList] = useState("");
  const [filterKind, setFilterKind] = useState<"all" | "coupon" | "offer" | "selected">("all");
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerCat, setPickerCat] = useState("all");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    if (!auth) return;
    try {
      const [offerRes, catRes, prodPage1] = await Promise.all([
        offersApi.listAll(),
        categoriesApi.list(),
        productsApi.list("?limit=100&page=1"),
      ]);

      const rawOffers = (offerRes.items ?? []) as Record<string, unknown>[];
      setOffers(rawOffers.map(mapOffer));

      const rawCats = (catRes.items ?? catRes.data ?? []) as Record<string, unknown>[];
      setCategories(
        rawCats.map((c) => ({
          _id: String(c._id ?? ""),
          name: String(c.name ?? ""),
          slug: String(c.slug ?? ""),
        })),
      );

      const allProds = [...(prodPage1.items ?? [])];
      const totalPages = Number((prodPage1 as { totalPages?: number }).totalPages ?? 1);
      if (totalPages > 1) {
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) => productsApi.list(`?limit=100&page=${i + 2}`)),
        );
        for (const p of rest) {
          if (Array.isArray(p.items)) allProds.push(...p.items);
        }
      }

      setProducts(
        allProds.map((p) => {
          const catObj = typeof p.category === "object" && p.category ? (p.category as Record<string, unknown>) : null;
          const imgs = Array.isArray(p.images) ? p.images.map(String) : [];
          const priceObj = typeof p.price === "object" && p.price ? (p.price as Record<string, unknown>) : null;
          return {
            _id: String(p._id ?? ""),
            name: String(p.name ?? ""),
            sku: String(p.sku ?? ""),
            metal: `${String(p.purity ?? "")} ${String(p.metalType ?? "")}`.trim(),
            price: Number(p.sellingPrice ?? priceObj?.total ?? 0),
            image: resolveMediaUrl(imgs[0] ?? ""),
            categoryId: String(catObj?._id ?? (typeof p.category === "string" ? p.category : "")),
            categoryName: String(catObj?.name ?? ""),
          };
        }),
      );
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load offers & coupons from Backend API.",
      });
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setLoading(true);
        void loadAll();
      }
    });
    return () => {
      active = false;
    };
  }, [auth, loadAll]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setPickerSearch("");
    setPickerCat("all");
    setFormOpen(true);
  };

  const openEdit = (offer: OfferRecord) => {
    setEditingId(offer._id);
    setForm({
      kind: offer.kind,
      title: offer.title,
      code: offer.code ?? "",
      discountType: offer.discountType,
      discountValue: String(offer.discountValue),
      maxDiscountAmount: offer.maxDiscountAmount != null ? String(offer.maxDiscountAmount) : "",
      minOrderValue: String(offer.minOrderValue ?? 0),
      scope: offer.scope,
      productIds: [...offer.productIds],
      categoryIds: [...offer.categoryIds],
      usageLimit: offer.usageLimit != null ? String(offer.usageLimit) : "",
      perUserLimit: String(offer.perUserLimit ?? 1),
      startDate: offer.startDate,
      endDate: offer.endDate,
      highlightText: offer.highlightText,
      isActive: offer.isActive,
    });
    setFormOpen(true);
  };

  const generateCouponCode = () => {
    const prefix = form.title
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 4) || "GOLD";
    const suffix = Math.floor(100 + Math.random() * 900);
    setForm((prev) => ({ ...prev, code: `${prefix}${suffix}` }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        kind: form.kind,
        title: form.title.trim(),
        code: form.code.trim() ? form.code.trim().toUpperCase() : null,
        discountType: form.discountType,
        discountValue: Number(form.discountValue || 0),
        maxDiscountAmount: form.maxDiscountAmount.trim() ? Number(form.maxDiscountAmount) : null,
        minOrderValue: Number(form.minOrderValue || 0),
        scope: form.scope,
        productIds: form.scope === "selected" ? form.productIds : [],
        categoryIds: form.scope === "selected" ? form.categoryIds : [],
        usageLimit: form.usageLimit.trim() ? Number(form.usageLimit) : null,
        perUserLimit: Number(form.perUserLimit || 1),
        startDate: form.startDate ? new Date(`${form.startDate}T00:00:00.000Z`).toISOString() : null,
        endDate: form.endDate ? new Date(`${form.endDate}T23:59:59.999Z`).toISOString() : null,
        highlightText: form.highlightText.trim(),
        isActive: form.isActive,
      };

      if (editingId) {
        const updated = await offersApi.update(editingId, payload);
        const mapped = mapOffer(updated);
        setOffers((prev) => prev.map((o) => (o._id === editingId ? mapped : o)));
        setNotice({ tone: "success", text: `Updated "${mapped.title}" in MongoDB.` });
      } else {
        const created = await offersApi.create(payload);
        const mapped = mapOffer(created);
        setOffers((prev) => [mapped, ...prev]);
        setNotice({ tone: "success", text: `Created "${mapped.title}" in MongoDB.` });
      }
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save offer/coupon.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (offer: OfferRecord) => {
    try {
      const updated = await offersApi.update(offer._id, { isActive: !offer.isActive });
      const mapped = mapOffer(updated);
      setOffers((prev) => prev.map((o) => (o._id === offer._id ? mapped : o)));
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update status.",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await offersApi.remove(id);
      setOffers((prev) => prev.filter((o) => o._id !== id));
      setPendingDeleteId(null);
      setNotice({ tone: "success", text: "Offer / coupon deleted." });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not delete offer.",
      });
    }
  };

  const toggleProductId = (id: string) => {
    setForm((prev) => ({
      ...prev,
      productIds: prev.productIds.includes(id)
        ? prev.productIds.filter((pid) => pid !== id)
        : [...prev.productIds, id],
    }));
  };

  const toggleCategoryId = (id: string) => {
    setForm((prev) => ({
      ...prev,
      categoryIds: prev.categoryIds.includes(id)
        ? prev.categoryIds.filter((cid) => cid !== id)
        : [...prev.categoryIds, id],
    }));
  };

  const pickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = pickerCat === "all" || p.categoryId === pickerCat;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.metal.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [pickerCat, pickerSearch, products]);

  const visibleOffers = useMemo(() => {
    const q = searchList.trim().toLowerCase();
    return offers.filter((o) => {
      if (filterKind === "coupon" && o.kind !== "coupon") return false;
      if (filterKind === "offer" && o.kind !== "offer") return false;
      if (filterKind === "selected" && o.scope !== "selected") return false;
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        (o.code ?? "").toLowerCase().includes(q) ||
        o.highlightText.toLowerCase().includes(q)
      );
    });
  }, [filterKind, offers, searchList]);

  const activeCount = offers.filter((o) => o.isActive).length;
  const selectedScopeCount = offers.filter((o) => o.scope === "selected").length;
  const totalUsed = offers.reduce((s, o) => s + o.usedCount, 0);

  return (
    <>
      <PageHeader
        title="Offers & Coupons"
        subtitle="Create storefront discount codes & festive promos for All Products or Selected Products"
        badge={`${activeCount} Active`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                void loadAll();
              }}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary disabled:opacity-50"
            >
              {loading ? "Syncing…" : "Refresh DB"}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
            >
              + New Offer / Coupon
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
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total Campaigns" value={`${offers.length}`} hint="coupons & festive offers" />
        <StatCard label="Active Now" value={`${activeCount}`} hint="live on /cart & /checkout" />
        <StatCard label="Product-Specific" value={`${selectedScopeCount}`} hint="targeted product selections" />
        <StatCard label="Total Redemptions" value={`${totalUsed}`} hint="applied on customer orders" />
      </div>

      {/* Create / Edit Offer & Coupon Builder */}
      {formOpen && (
        <form onSubmit={(e) => void handleSave(e)} className="card mt-4 border-primary/40">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {editingId ? "Edit Offer / Coupon" : "Create New Offer / Coupon"}
              </h2>
              <p className="text-xs text-muted">
                Configure discount value, validity, and All Products vs Selected Products targeting.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-line px-3 py-1 text-xs font-medium text-muted hover:text-ink"
            >
              Close
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelCls}>
              Campaign Type
              <select
                value={form.kind}
                onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value as "coupon" | "offer" }))}
                className={inputCls}
              >
                <option value="coupon">Coupon Code (Customer enters at Cart / Checkout)</option>
                <option value="offer">Festive Offer / Promo (Optional Code)</option>
              </select>
            </label>

            <label className={labelCls}>
              Campaign Title *
              <input
                required
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Bridal Gold 10% Off"
                className={inputCls}
              />
            </label>

            <div>
              <span className={labelCls}>
                Coupon Code {form.kind === "coupon" ? "*" : "(Optional)"}
              </span>
              <div className="mt-1 flex gap-1.5">
                <input
                  required={form.kind === "coupon"}
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="GOLD10"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-canvas/50 px-3 font-mono text-xs uppercase outline-none focus:border-primary focus:bg-white"
                />
                <button
                  type="button"
                  onClick={generateCouponCode}
                  className="h-9 shrink-0 rounded-xl border border-line bg-white px-2.5 text-[11px] font-semibold text-primary-dark hover:border-primary"
                >
                  Generate
                </button>
              </div>
            </div>

            <label className={labelCls}>
              Discount Type
              <select
                value={form.discountType}
                onChange={(e) => setForm((p) => ({ ...p, discountType: e.target.value as "percentage" | "fixed" }))}
                className={inputCls}
              >
                <option value="percentage">Percentage (% Off)</option>
                <option value="fixed">Flat Fixed Amount (₹ Off)</option>
              </select>
            </label>

            <label className={labelCls}>
              {form.discountType === "percentage" ? "Discount Percentage (%)" : "Discount Amount (₹)"} *
              <input
                required
                type="number"
                min={1}
                max={form.discountType === "percentage" ? 100 : undefined}
                step="any"
                value={form.discountValue}
                onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Max Discount Cap (₹, optional)
              <input
                type="number"
                min={0}
                value={form.maxDiscountAmount}
                onChange={(e) => setForm((p) => ({ ...p, maxDiscountAmount: e.target.value }))}
                placeholder="Unlimited"
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Minimum Order Value (₹)
              <input
                type="number"
                min={0}
                value={form.minOrderValue}
                onChange={(e) => setForm((p) => ({ ...p, minOrderValue: e.target.value }))}
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Total Usage Limit (optional)
              <input
                type="number"
                min={1}
                value={form.usageLimit}
                onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))}
                placeholder="Unlimited"
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Promo Highlight Text
              <input
                type="text"
                value={form.highlightText}
                onChange={(e) => setForm((p) => ({ ...p, highlightText: e.target.value }))}
                placeholder="Valid on orders above ₹25,000"
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Start Date
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              End Date
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className={inputCls}
              />
            </label>

            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 accent-primary"
                />
                Active on Storefront Immediately
              </label>
            </div>
          </div>

          {/* Product Scope: All Products vs Selected Products */}
          <div className="mt-5 rounded-2xl border border-line bg-canvas/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">Applicable Jewellery Products</p>
                <p className="text-[11px] text-muted">
                  Choose whether this coupon/offer applies to <strong>All Products</strong> or only{" "}
                  <strong>Selected Products / Categories</strong>.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-line bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, scope: "all" }))}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    form.scope === "all" ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                  }`}
                >
                  All Products
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, scope: "selected" }))}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    form.scope === "selected" ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                  }`}
                >
                  Selected Products ({form.productIds.length})
                </button>
              </div>
            </div>

            {form.scope === "selected" && (
              <div className="mt-4 space-y-4">
                {/* Optional Category Scope Pills */}
                {categories.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold text-muted uppercase">
                      Optional: Apply to Entire Categories ({form.categoryIds.length} selected)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => {
                        const checked = form.categoryIds.includes(cat._id);
                        return (
                          <button
                            key={cat._id}
                            type="button"
                            onClick={() => toggleCategoryId(cat._id)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                              checked
                                ? "border-primary bg-primary text-white"
                                : "border-line bg-white text-ink hover:border-primary"
                            }`}
                          >
                            {checked ? "✓ " : "+ "}
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Searchable Multi-Select Product Picker */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-muted uppercase">
                      Select Specific Jewellery Products ({form.productIds.length} selected)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            productIds: Array.from(
                              new Set([...p.productIds, ...pickerProducts.map((item) => item._id)]),
                            ),
                          }))
                        }
                        className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-primary"
                      >
                        Select Visible ({pickerProducts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, productIds: [] }))}
                        className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:border-rose-300"
                      >
                        Clear Products
                      </button>
                    </div>
                  </div>

                  <div className="mb-2 grid gap-2 sm:grid-cols-2">
                    <input
                      type="search"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="Search product name, SKU, or metal…"
                      className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
                    />
                    <select
                      value={pickerCat}
                      onChange={(e) => setPickerCat(e.target.value)}
                      className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
                    >
                      <option value="all">Filter picker by All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat._id} value={cat._id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid max-h-72 gap-2 overflow-y-auto rounded-xl border border-line bg-white p-2.5 sm:grid-cols-2">
                    {pickerProducts.map((prod) => {
                      const checked = form.productIds.includes(prod._id);
                      return (
                        <label
                          key={prod._id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 transition-colors ${
                            checked ? "border-primary bg-tint/40" : "border-line/70 hover:bg-canvas/50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProductId(prod._id)}
                            className="h-4 w-4 shrink-0 accent-primary"
                          />
                          {prod.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="h-10 w-10 shrink-0 rounded-lg border border-line object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-[10px] text-muted">
                              IMG
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-ink">{prod.name}</p>
                            <p className="truncate text-[10px] text-muted">
                              {prod.sku} · {prod.metal} · {formatPrice(prod.price)}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-[#D4AF37] disabled:opacity-50"
            >
              {saving ? "Saving…" : editingId ? "Save Changes" : "Publish Offer / Coupon"}
            </button>
          </div>
        </form>
      )}

      {/* Campaigns List */}
      <section className="card mt-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="card-title">All Campaigns ({visibleOffers.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchList}
              onChange={(e) => setSearchList(e.target.value)}
              placeholder="Search title or coupon code…"
              className="h-9 rounded-xl border border-line bg-canvas/50 px-3 text-xs outline-none focus:border-primary"
            />
            <select
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as typeof filterKind)}
              className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
            >
              <option value="all">All Types</option>
              <option value="coupon">Coupons Only</option>
              <option value="offer">Festive Offers Only</option>
              <option value="selected">Selected Products Only</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-muted">Loading offers &amp; coupons from MongoDB…</p>
        ) : visibleOffers.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted">
            No offers or coupons yet. Click <strong>+ New Offer / Coupon</strong> to create one.
          </p>
        ) : (
          <div className="space-y-3">
            {visibleOffers.map((offer) => (
              <div
                key={offer._id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-canvas/30 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{offer.title}</span>
                    {offer.code && (
                      <span className="rounded-lg border border-primary/40 bg-tint px-2 py-0.5 font-mono text-xs font-bold text-primary-dark">
                        {offer.code}
                      </span>
                    )}
                    <Badge tone={offer.isActive ? "green" : "slate"}>
                      {offer.isActive ? "Active" : "Paused"}
                    </Badge>
                    <Badge tone={offer.scope === "selected" ? "gold" : "slate"}>
                      {offer.scope === "all"
                        ? "All Products"
                        : `Selected (${offer.productIds.length} products${
                            offer.categoryIds.length ? `, ${offer.categoryIds.length} categories` : ""
                          })`}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted">
                    Discount:{" "}
                    <strong className="text-ink">
                      {offer.discountType === "percentage"
                        ? `${offer.discountValue}% Off`
                        : `${formatPrice(offer.discountValue)} Flat Off`}
                    </strong>
                    {offer.maxDiscountAmount ? ` · Max ${formatPrice(offer.maxDiscountAmount)}` : ""}
                    {offer.minOrderValue > 0 ? ` · Min order ${formatPrice(offer.minOrderValue)}` : ""}
                    {offer.startDate || offer.endDate
                      ? ` · ${offer.startDate ? formatDate(offer.startDate) : "Now"} → ${
                          offer.endDate ? formatDate(offer.endDate) : "No expiry"
                        }`
                      : ""}
                    {` · Used ${offer.usedCount}${offer.usageLimit ? `/${offer.usageLimit}` : ""} times`}
                  </p>

                  {offer.productPreviews.length > 0 && (
                    <p className="truncate text-[11px] text-primary-dark">
                      Products: {offer.productPreviews.map((p) => p.name).join(", ")}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(offer)}
                    className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary"
                  >
                    {offer.isActive ? "Pause" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(offer)}
                    className="rounded-lg bg-tint px-2.5 py-1.5 text-xs font-semibold text-primary-dark hover:bg-primary hover:text-white"
                  >
                    Edit
                  </button>
                  {pendingDeleteId === offer._id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDelete(offer._id)}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-muted"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(offer._id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
