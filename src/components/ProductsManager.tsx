"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarList, DonutChart } from "@/components/charts";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { isAuthenticated, productsApi, useAuthSession } from "@/lib/apiClient";
import { formatCompact, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { adminScopedHref } from "@/lib/navigation";
import {
  categoryOptions,
  deleteManagedProduct,
  type ManagedProduct,
  resetManagedProducts,
  syncManagedProductsFromBackend,
  useManagedProducts,
} from "@/lib/productStore";

const priceBands = [
  { id: "under-30k", label: "Under ₹30,000", min: 0, max: 30000 },
  { id: "30k-60k", label: "₹30,000 – ₹60,000", min: 30000, max: 60000 },
  { id: "60k-1l", label: "₹60,000 – ₹1,00,000", min: 60000, max: 100000 },
  { id: "above-1l", label: "Above ₹1,00,000", min: 100000, max: Infinity },
];

const metalOptions = [
  { key: "all", label: "All Metals" },
  { key: "gold", label: "Gold" },
  { key: "24k", label: "24K Gold" },
  { key: "22k", label: "22K Gold" },
  { key: "18k", label: "18K Gold" },
  { key: "14k", label: "14K Gold" },
  { key: "diamond", label: "Diamond" },
  { key: "silver", label: "Silver" },
  { key: "rose", label: "Rose Gold" },
];

type SortKey = "default" | "price-asc" | "price-desc" | "stock-asc" | "revenue-desc";

function matchesDashboardMetal(product: ManagedProduct, metalKey: string): boolean {
  if (metalKey === "all") return true;
  const comps = (product.metalComponents ?? [])
    .map((c) => `${c.materialType} ${c.purity ?? ""} ${c.colour ?? ""} ${c.name}`)
    .join(" ");
  const hasDiamond = Boolean(product.diamondDetails && (product.diamondDetails.weightCarat ?? 0) > 0);
  const haystack = `${product.metal} ${product.goldColour ?? ""} ${comps} ${hasDiamond ? "diamond" : ""}`.toLowerCase();
  if (metalKey === "gold") {
    return haystack.includes("gold") || haystack.includes("24k") || haystack.includes("22k") || haystack.includes("18k") || haystack.includes("14k");
  }
  return haystack.includes(metalKey);
}

export function ProductsManager() {
  const auth = useAuthSession();
  const items = useManagedProducts();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [metalFilter, setMetalFilter] = useState("all");
  const [priceFilter, setPriceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState<"all" | "bestseller" | "new" | "sale">("all");
  const [sortBy, setSortBy] = useState<SortKey>("default");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const params = new URLSearchParams(window.location.search);
        const cat = params.get("category")?.trim().toLowerCase();
        if (cat) setCategoryFilter(cat);
      } catch {
        // Ignore query parse failures
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const dynamicCategoryOptions = useMemo(() => {
    const map = new Map(categoryOptions.map((c) => [c.slug as string, c.label]));
    for (const p of items) {
      const slug = String(p.category || "").toLowerCase();
      if (slug && !map.has(slug)) {
        map.set(slug, p.categoryLabel || slug);
      }
    }
    return Array.from(map.entries()).map(([slug, label]) => ({ slug, label }));
  }, [items]);

  const showNotice = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 3500);
  };

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setSyncing(true);
      setDbError(null);
      return syncManagedProductsFromBackend()
        .catch((err) => {
          if (!active) return;
          setDbError(err instanceof Error ? err.message : "Could not load products from MongoDB.");
        })
        .finally(() => {
          if (active) setSyncing(false);
        });
    });
    return () => {
      active = false;
    };
  }, [auth]);

  const handleSyncNow = async () => {
    setSyncing(true);
    setDbError(null);
    try {
      const synced = await syncManagedProductsFromBackend();
      showNotice(`Synced ${synced.length} product(s) from MongoDB`);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not sync products from MongoDB.");
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (product: ManagedProduct) => {
    setDbError(null);
    if (isAuthenticated() && product.isDatabaseBacked) {
      setDeletingId(product.id);
      try {
        await productsApi.remove(product.id);
        deleteManagedProduct(product.id);
        setPendingDeleteId(null);
        showNotice(`Deleted "${product.name}" from database`);
      } catch (err) {
        setDbError(err instanceof Error ? err.message : `Failed to delete "${product.name}".`);
        setPendingDeleteId(null);
      } finally {
        setDeletingId(null);
      }
      return;
    }
    deleteManagedProduct(product.id);
    setPendingDeleteId(null);
    showNotice(`Deleted "${product.name}"`);
  };

  const handleReset = () => {
    resetManagedProducts();
    setPendingDeleteId(null);
    showNotice("Catalogue restored to default items");
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setMetalFilter("all");
    setPriceFilter("all");
    setStatusFilter("all");
    setTagFilter("all");
    setSortBy("default");
  };

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (metalFilter !== "all" ? 1 : 0) +
    (priceFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (tagFilter !== "all" ? 1 : 0);

  const stats = useMemo(() => {
    const count = items.length;
    const onSale = items.filter((p) => p.compareAtPrice && p.compareAtPrice > p.price).length;
    const avgPrice = count ? items.reduce((sum, p) => sum + p.price, 0) / count : 0;
    const totalStock = items.reduce((sum, p) => sum + p.stockQty, 0);
    const lowStock = items.filter((p) => p.stockQty <= p.reorderLevel).length;
    const avgRating = count ? items.reduce((sum, p) => sum + p.rating, 0) / count : 0;

    const byCategory = categoryOptions.map((cat) => ({
      label: cat.label,
      value: items.filter((p) => p.category === cat.slug).length,
    }));

    const bands = priceBands.map((band) => ({
      label: band.label,
      value: items.filter((p) => p.price >= band.min && p.price < band.max).length,
    }));

    const metals = [...new Set(items.map((p) => p.metal))]
      .map((metal) => ({ label: metal, value: items.filter((p) => p.metal === metal).length }))
      .sort((a, b) => b.value - a.value);

    return { count, onSale, avgPrice, totalStock, lowStock, avgRating, byCategory, bands, metals };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const activeBand = priceBands.find((b) => b.id === priceFilter);
    const matched = items.filter((product) => {
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        product.huid.toLowerCase().includes(q) ||
        product.metal.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q);
      const matchesCategory = categoryFilter === "all" || product.category === categoryFilter;
      const matchesMetal = matchesDashboardMetal(product, metalFilter);
      const matchesPrice = !activeBand || (product.price >= activeBand.min && product.price < activeBand.max);
      const matchesStatus = statusFilter === "all" || product.status === statusFilter;
      const matchesTag =
        tagFilter === "all" ||
        (tagFilter === "bestseller" && Boolean(product.isBestseller)) ||
        (tagFilter === "new" && Boolean(product.isNew)) ||
        (tagFilter === "sale" && Boolean(product.compareAtPrice && product.compareAtPrice > product.price));
      return matchesSearch && matchesCategory && matchesMetal && matchesPrice && matchesStatus && matchesTag;
    });

    if (sortBy === "price-asc") return [...matched].sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") return [...matched].sort((a, b) => b.price - a.price);
    if (sortBy === "stock-asc") return [...matched].sort((a, b) => a.stockQty - b.stockQty);
    if (sortBy === "revenue-desc") return [...matched].sort((a, b) => b.units * b.price - a.units * a.price);
    return matched;
  }, [items, search, categoryFilter, metalFilter, priceFilter, statusFilter, tagFilter, sortBy]);

  const filterSelects = (
    <>
      <select
        aria-label="Filter by category"
        value={categoryFilter}
        onChange={(e) => setCategoryFilter(e.target.value)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        <option value="all">All Categories</option>
        {dynamicCategoryOptions.map((cat) => (
          <option key={cat.slug} value={cat.slug}>
            {cat.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by metal"
        value={metalFilter}
        onChange={(e) => setMetalFilter(e.target.value)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        {metalOptions.map((opt) => (
          <option key={opt.key} value={opt.key}>
            {opt.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by price range"
        value={priceFilter}
        onChange={(e) => setPriceFilter(e.target.value)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        <option value="all">All Prices</option>
        {priceBands.map((band) => (
          <option key={band.id} value={band.id}>
            {band.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filter by status"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        <option value="all">All Statuses</option>
        <option value="Published">Published</option>
        <option value="Draft">Draft</option>
        <option value="Out of Stock">Out of Stock</option>
      </select>
      <select
        aria-label="Filter by tag"
        value={tagFilter}
        onChange={(e) => setTagFilter(e.target.value as typeof tagFilter)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        <option value="all">All Tags</option>
        <option value="bestseller">Bestsellers</option>
        <option value="new">New Arrivals</option>
        <option value="sale">On Sale</option>
      </select>
      <select
        aria-label="Sort products"
        value={sortBy}
        onChange={(e) => setSortBy(e.target.value as SortKey)}
        className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
      >
        <option value="default">Sort: Default</option>
        <option value="price-asc">Price: Low to High</option>
        <option value="price-desc">Price: High to Low</option>
        <option value="stock-asc">Lowest Stock First</option>
        <option value="revenue-desc">Highest Revenue</option>
      </select>
    </>
  );

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Manage jewellery designs, multi-image galleries, bullion pricing, and vault inventory"
        badge={auth ? (syncing ? "Syncing MongoDB…" : `${stats.count} in MongoDB`) : `${stats.count} designs`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {auth ? (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncNow}
                className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary hover:text-ink disabled:opacity-50"
              >
                {syncing ? "Syncing…" : "Refresh DB"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-primary hover:text-ink"
              >
                Reset Demo
              </button>
            )}
            <Link
              href={adminScopedHref("/products/new?mode=bulk", auth?.user)}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:border-[#D4AF37]"
            >
              Bulk Upload (CSV)
            </Link>
            <Link
              href={adminScopedHref("/products/new", auth?.user)}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              + Add Product
            </Link>
          </div>
        }
      />

      {dbError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          <span>{dbError}</span>
          <button type="button" onClick={() => setDbError(null)} className="text-rose-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Designs" value={formatNumber(stats.count)} hint={`${stats.onSale} on sale`} />
        <StatCard label="Average Price" value={formatPrice(Math.round(stats.avgPrice))} hint="across the catalogue" />
        <StatCard label="Vault Stock" value={`${stats.totalStock} pcs`} hint={`${stats.lowStock} low stock SKUs`} />
        <StatCard label="Average Rating" value={stats.avgRating.toFixed(2)} hint="out of 5" />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Designs by category">
          <DonutChart data={stats.byCategory} format={formatNumber} centerLabel="Designs" />
        </Card>
        <Card title="Price bands" subtitle="Designs per storefront price filter">
          <BarList data={stats.bands} format={formatNumber} />
        </Card>
        <Card title="Metals" subtitle="Designs per metal" className="md:col-span-2 xl:col-span-1">
          <BarList data={stats.metals.slice(0, 5)} format={formatNumber} />
        </Card>
      </div>

      <section className="card mt-4">
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="card-title">All Designs ({filtered.length})</h2>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-primary-dark hover:border-primary"
                >
                  Clear filters ({activeFilterCount})
                </button>
              )}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, SKU, HUID, metal..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-canvas/50 px-3 text-xs outline-none focus:border-primary md:w-64 md:flex-none"
              />
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink md:hidden"
              >
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
                <span>{mobileFiltersOpen ? "▲" : "▼"}</span>
              </button>
            </div>
          </div>

          {/* Mobile collapsible filter drawer */}
          {mobileFiltersOpen && (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-canvas/50 p-3 md:hidden">
              {filterSelects}
            </div>
          )}

          {/* Desktop always-visible filter controls */}
          <div className="hidden flex-wrap items-center gap-2 md:flex">{filterSelects}</div>
        </div>

        {/* Mobile Friendly Card List (< 768px) */}
        <div className="space-y-3 md:hidden">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">
              No products match your filters.{" "}
              <button type="button" onClick={clearFilters} className="font-semibold text-primary-dark underline">
                Clear filters
              </button>
            </p>
          ) : (
            filtered.map((product) => {
              const thumb = product.images[0] ?? product.image;
              const discount =
                product.compareAtPrice && product.compareAtPrice > product.price
                  ? formatPercent(1 - product.price / product.compareAtPrice, 0)
                  : null;
              return (
                <div key={product.id} className="rounded-2xl border border-line bg-canvas/35 p-3.5">
                  <div className="flex gap-3">
                    <Link
                      href={adminScopedHref(`/products/${product.id}`, auth?.user)}
                      className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-white"
                    >
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt={product.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[10px] text-muted">N/A</span>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={adminScopedHref(`/products/${product.id}`, auth?.user)}
                          className="truncate text-sm font-semibold text-ink hover:text-primary-dark"
                        >
                          {product.name}
                        </Link>
                        <Badge
                          tone={
                            product.status === "Published"
                              ? "green"
                              : product.status === "Draft"
                                ? "slate"
                                : "red"
                          }
                        >
                          {product.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {product.sku} · {product.metal} · {product.netWeightGrams}g
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          {formatPrice(product.price)}{" "}
                          {discount && <span className="ml-1 text-[11px] text-emerald-700">{discount} off</span>}
                        </span>
                        <span className={product.stockQty <= product.reorderLevel ? "font-semibold text-rose-600" : "text-muted"}>
                          Stock: {product.stockQty} pcs
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line/70 pt-2.5">
                    {pendingDeleteId === product.id ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingId === product.id}
                          onClick={() => handleDelete(product)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          {deletingId === product.id ? "Deleting…" : "Confirm Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs text-muted"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <Link
                          href={adminScopedHref(`/products/${product.id}`, auth?.user)}
                          className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink"
                        >
                          View
                        </Link>
                        <Link
                          href={adminScopedHref(`/products/${product.id}/edit`, auth?.user)}
                          className="rounded-lg bg-tint px-3 py-1.5 text-xs font-semibold text-primary-dark"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(product.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Management Table (>= 768px) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Metal &amp; Wt</th>
                <th className="text-right">Price</th>
                <th className="text-right">Stock</th>
                <th>Status</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted">
                    No products match your filters.{" "}
                    <Link href={adminScopedHref("/products/new", auth?.user)} className="font-semibold text-primary-dark underline">
                      Add a new product
                    </Link>
                  </td>
                </tr>
              ) : (
                filtered.map((product) => {
                  const thumb = product.images[0] ?? product.image;
                  const galleryCount = product.images.length;
                  const revenue = product.units * product.price;
                  const discount =
                    product.compareAtPrice && product.compareAtPrice > product.price
                      ? formatPercent(1 - product.price / product.compareAtPrice, 0)
                      : null;

                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Link
                            href={adminScopedHref(`/products/${product.id}`, auth?.user)}
                            className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-line bg-canvas"
                          >
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={thumb} alt={product.name} className="h-full w-full object-cover" />
                            ) : (
                              <span className="flex h-full items-center justify-center text-[10px] text-muted">N/A</span>
                            )}
                            {galleryCount > 1 && (
                              <span className="absolute right-0.5 bottom-0.5 rounded bg-obsidian/80 px-1 text-[9px] font-semibold text-white">
                                {galleryCount}
                              </span>
                            )}
                          </Link>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link href={adminScopedHref(`/products/${product.id}`, auth?.user)} className="font-semibold hover:text-primary-dark">
                                {product.name}
                              </Link>
                              {product.isBestseller && <Badge tone="gold">Bestseller</Badge>}
                              {product.isNew && <Badge tone="green">New</Badge>}
                              {product.variants && product.variants.length > 0 && (
                                <Badge tone="slate">{product.variants.length} variants</Badge>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-muted">
                              {product.sku} · {product.huid}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="capitalize">{product.category}</p>
                        <p className="text-xs text-muted">{product.collection}</p>
                      </td>
                      <td>
                        <p>{product.metal}</p>
                        <p className="text-xs text-muted">Net {product.netWeightGrams}g</p>
                      </td>
                      <td className="text-right">
                        <p className="font-semibold">{formatPrice(product.price)}</p>
                        {discount && <p className="text-[11px] text-emerald-700">{discount} off</p>}
                      </td>
                      <td className="text-right">
                        <span className={product.stockQty <= product.reorderLevel ? "font-semibold text-rose-600" : ""}>
                          {product.stockQty} pcs
                        </span>
                      </td>
                      <td>
                        <Badge
                          tone={
                            product.status === "Published"
                              ? "green"
                              : product.status === "Draft"
                                ? "slate"
                                : "red"
                          }
                        >
                          {product.status}
                        </Badge>
                      </td>
                      <td className="text-right font-semibold">{formatCompact(revenue)}</td>
                      <td className="text-right">
                        {pendingDeleteId === product.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === product.id}
                              onClick={() => handleDelete(product)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {deletingId === product.id ? "Deleting…" : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="rounded-lg border border-line bg-white px-2 py-1 text-xs text-muted hover:text-ink"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={adminScopedHref(`/products/${product.id}`, auth?.user)}
                              className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary-dark"
                            >
                              View
                            </Link>
                            <Link
                              href={adminScopedHref(`/products/${product.id}/edit`, auth?.user)}
                              className="rounded-lg bg-tint px-2.5 py-1 text-xs font-semibold text-primary-dark transition-colors hover:bg-primary hover:text-white"
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(product.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
