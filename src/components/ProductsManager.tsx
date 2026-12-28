"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarList, DonutChart } from "@/components/charts";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { isAuthenticated, productsApi, useAuthSession } from "@/lib/apiClient";
import { adminScopedHref } from "@/lib/navigation";
import { formatCompact, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import {
  categoryOptions,
  deleteManagedProduct,
  type ManagedProduct,
  resetManagedProducts,
  syncManagedProductsFromBackend,
  useManagedProducts,
} from "@/lib/productStore";

const priceBands = [
  { label: "Under ₹30,000", min: 0, max: 30000 },
  { label: "₹30,000 – ₹60,000", min: 30000, max: 60000 },
  { label: "₹60,000 – ₹1,00,000", min: 60000, max: 100000 },
  { label: "Above ₹1,00,000", min: 100000, max: Infinity },
];

export function ProductsManager() {
  const auth = useAuthSession();
  const items = useManagedProducts();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState<"all" | "bestseller" | "new" | "sale">("all");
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
    return items.filter((product) => {
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q) ||
        product.huid.toLowerCase().includes(q) ||
        product.metal.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q);
      const matchesCategory = categoryFilter === "all" || product.category === categoryFilter;
      const matchesStatus = statusFilter === "all" || product.status === statusFilter;
      const matchesTag =
        tagFilter === "all" ||
        (tagFilter === "bestseller" && Boolean(product.isBestseller)) ||
        (tagFilter === "new" && Boolean(product.isNew)) ||
        (tagFilter === "sale" && Boolean(product.compareAtPrice && product.compareAtPrice > product.price));
      return matchesSearch && matchesCategory && matchesStatus && matchesTag;
    });
  }, [items, search, categoryFilter, statusFilter, tagFilter]);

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
              href={adminScopedHref("/products/new", auth?.user._id)}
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <h2 className="card-title mr-auto">All Designs ({filtered.length})</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU, HUID, metal..."
            className="h-9 min-w-52 rounded-xl border border-line bg-canvas/50 px-3 text-xs outline-none focus:border-primary"
          />
          <select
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
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value as typeof tagFilter)}
            className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
          >
            <option value="all">All Tags</option>
            <option value="bestseller">Bestsellers</option>
            <option value="new">New Arrivals</option>
            <option value="sale">On Sale</option>
          </select>
        </div>

        <div className="overflow-x-auto">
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
                    <Link href={adminScopedHref("/products/new", auth?.user._id)} className="font-semibold text-primary-dark underline">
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
                            href={adminScopedHref(`/products/${product.id}`, auth?.user._id)}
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
                              <Link href={adminScopedHref(`/products/${product.id}`, auth?.user._id)} className="font-semibold hover:text-primary-dark">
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
                              href={adminScopedHref(`/products/${product.id}`, auth?.user._id)}
                              className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary-dark"
                            >
                              View
                            </Link>
                            <Link
                              href={adminScopedHref(`/products/${product.id}/edit`, auth?.user._id)}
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
