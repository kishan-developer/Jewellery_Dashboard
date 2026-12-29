"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import {
  isAuthenticated,
  productsApi,
  resolveMediaUrl,
  reviewsApi,
  useAuthSession,
  type AdminReviewItem,
} from "@/lib/apiClient";
import { adminScopedHref } from "@/lib/navigation";
import { formatCompact, formatDate, formatPercent, formatPrice } from "@/lib/format";
import { calcJewelleryCosting } from "@/lib/jewelleryCosting";
import { deleteManagedProduct, fetchBackendProductById, useManagedProducts } from "@/lib/productStore";
import { FormattedProductDescription } from "@store/components/FormattedProductDescription";
import initialGoldRates from "@store/data/gold-rates.json";
import type { GoldRatesInput } from "@store/lib/goldPricing";

export function ProductDetailPageView({ id }: { id: string }) {
  const router = useRouter();
  const auth = useAuthSession();
  const products = useManagedProducts();
  const product = products.find((p) => p.id === id);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [fetchedId, setFetchedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [productReviews, setProductReviews] = useState<AdminReviewItem[]>([]);
  const [reviewReplyId, setReviewReplyId] = useState<string | null>(null);
  const [reviewReplyText, setReviewReplyText] = useState("");
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    fetchBackendProductById(id)
      .catch(() => {})
      .finally(() => {
        if (active) setFetchedId(id);
      });
    return () => {
      active = false;
    };
  }, [auth, id]);

  useEffect(() => {
    if (!auth || !/^[0-9a-f]{24}$/i.test(id)) return;
    let active = true;
    reviewsApi
      .list(`?product=${encodeURIComponent(id)}&limit=50`)
      .then((res) => {
        if (!active) return;
        setProductReviews(Array.isArray(res.items) ? res.items : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth, id]);

  if (!product && auth && fetchedId !== id) {
    return (
      <section className="card max-w-xl">
        <p className="text-sm text-muted">Loading product from MongoDB…</p>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="card max-w-xl">
        <Badge tone="amber">Not found</Badge>
        <h1 className="mt-3 text-xl font-semibold">Product not found</h1>
        <p className="mt-1 text-sm text-muted">This product does not exist or was deleted.</p>
        <Link
          href={adminScopedHref("/products", auth?.user)}
          className="mt-4 inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
        >
          ← Back to Products
        </Link>
      </section>
    );
  }

  const gallery = product.images.length ? product.images : product.image ? [product.image] : [];
  const activeImage = gallery[selectedImageIdx] ?? gallery[0];
  const discountRatio =
    product.compareAtPrice && product.compareAtPrice > product.price ? 1 - product.price / product.compareAtPrice : 0;

  const detailCosting = calcJewelleryCosting({
    metalLabel: product.metal,
    purityPercentage: product.purityPercentage,
    grossWeightGrams: product.grossWeightGrams,
    netWeightGrams: product.netWeightGrams,
    components: product.metalComponents ?? [],
    rates: initialGoldRates as GoldRatesInput,
    makingChargeType: product.makingChargeType ?? "percentage",
    makingChargeValue: product.makingChargePercent,
    stoneCharges: product.stoneCharges,
    stoneSettingCharge: product.additionalCharges?.stoneSetting ?? 0,
    wastagePercent: product.additionalCharges?.wastagePercent ?? 0,
    wastageAmount: product.additionalCharges?.wastageAmount ?? 0,
    otherCharges: product.additionalCharges?.otherCharges ?? 0,
    discountAmount: product.additionalCharges?.discount ?? 0,
    gstPercent: product.gstPercent,
    manualSellingPrice: null,
    mrpPrice: product.compareAtPrice ?? null,
    costPrice: product.purchaseCost ?? null,
  });
  const estMetalValue = detailCosting.goldValue + detailCosting.otherMaterialValue;
  const estMaking = detailCosting.makingCharges;
  const estStone = detailCosting.diamondValue + detailCosting.stoneValue;
  const estGst = detailCosting.gstAmount;
  const makingLabelText =
    product.makingChargeType === "fixed"
      ? "Fixed"
      : product.makingChargeType === "per_gram"
        ? `₹${product.makingChargePercent.toLocaleString("en-IN")}/g`
        : `${product.makingChargePercent}%`;

  const handleDelete = async () => {
    setError(null);
    const isMongoProduct = product.isDatabaseBacked || /^[0-9a-f]{24}$/i.test(product.id);
    if (isAuthenticated() && isMongoProduct) {
      setDeleting(true);
      try {
        await productsApi.remove(product.id, { force: true });
        deleteManagedProduct(product.id);
        router.push(adminScopedHref("/products", auth?.user));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete product.");
        setConfirmDelete(false);
      } finally {
        setDeleting(false);
      }
      return;
    }
    deleteManagedProduct(product.id);
    router.push(adminScopedHref("/products", auth?.user));
  };

  return (
    <>
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-rose-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}
      <PageHeader
        title={product.name}
        subtitle={`${product.sku} · ${product.metal} · /products/${product.slug}`}
        badge={product.status}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={adminScopedHref("/products", auth?.user)}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-primary hover:text-ink"
            >
              ← All Products
            </Link>
            <Link
              href={adminScopedHref(`/products/${product.id}/edit`, auth?.user)}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              Edit Product
            </Link>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Delete
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 p-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Confirm Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg bg-white px-2.5 py-1 text-xs text-ink"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        }
      />

      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Selling Price"
          value={formatPrice(product.price)}
          hint={discountRatio > 0 ? `${formatPercent(discountRatio, 0)} off ${formatPrice(product.compareAtPrice!)}` : "inclusive of taxes"}
        />
        <StatCard
          label="Vault Stock"
          value={`${product.stockQty} pcs`}
          hint={product.stockQty <= product.reorderLevel ? `Low stock · reorder at ${product.reorderLevel}` : product.branch}
        />
        <StatCard label="Units Sold" value={`${product.units}`} hint={`Revenue ${formatCompact(product.units * product.price)}`} />
        <StatCard label="Customer Rating" value={`${product.rating.toFixed(1)} ★`} hint={`${product.reviewCount} verified reviews`} />
      </div>

      {/* Gallery + Details Grid */}
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-12">
        {/* Image Gallery */}
        <Card title={`Product Gallery (${gallery.length})`} subtitle="Click any thumbnail to inspect" className="lg:col-span-5">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-canvas">
            {activeImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={activeImage} alt={product.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted">No product image</div>
            )}
            {selectedImageIdx === 0 && (
              <span className="absolute top-3 left-3 rounded-full bg-obsidian/85 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-gold-light uppercase">
                Primary Image
              </span>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-2.5">
              {gallery.map((src, idx) => (
                <button
                  key={`${src.slice(0, 40)}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`relative aspect-square overflow-hidden rounded-xl border transition-all ${
                    idx === selectedImageIdx ? "border-primary ring-2 ring-primary/30" : "border-line opacity-75 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`${product.name} view ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {product.videos && product.videos.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2.5 text-xs font-semibold tracking-wider text-muted uppercase">
                Product Videos ({product.videos.length})
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {product.videos.map((src, idx) => (
                  <div key={`${src.slice(0, 40)}-${idx}`} className="overflow-hidden rounded-xl border border-line bg-black">
                    <video
                      src={resolveMediaUrl(src)}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video w-full object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Details & Breakdown */}
        <div className="space-y-5 lg:col-span-7">
          <Card title="Product Overview">
            <div className="flex flex-wrap gap-2">
              <Badge tone="gold">{product.category}</Badge>
              <Badge tone="slate">{product.collection}</Badge>
              <Badge tone="slate">{product.occasion}</Badge>
              {product.bisHallmarked && <Badge tone="green">BIS Hallmarked</Badge>}
              {product.isBestseller && <Badge tone="gold">Bestseller</Badge>}
              {product.isNew && <Badge tone="green">New Arrival</Badge>}
              {product.isFeatured && <Badge tone="gold">Featured</Badge>}
            </div>

            <FormattedProductDescription description={product.description} className="mt-4" />

            <dl className="mt-5 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">SKU</dt>
                <dd className="font-mono text-xs font-semibold text-primary-dark">{product.sku}</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">BIS HUID</dt>
                <dd className="font-mono text-xs font-semibold">{product.huid}</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Gross / Net Weight</dt>
                <dd className="font-semibold">
                  {product.grossWeightGrams}g / {product.netWeightGrams}g
                </dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Purity</dt>
                <dd className="font-semibold">{product.purityPercentage}%</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Size / Length</dt>
                <dd className="font-semibold">{product.sizeOrLength}</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Brand</dt>
                <dd className="font-semibold">{product.brand ?? "Dhammawat Jewellers"}</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Gold / Metal Colour</dt>
                <dd className="font-semibold">{product.goldColour ?? product.metal}</dd>
              </div>
              <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                <dt className="text-muted">Vault / Branch</dt>
                <dd className="font-semibold">{product.warehouse}</dd>
              </div>
              {product.certification?.agency && (
                <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                  <dt className="text-muted">Certification</dt>
                  <dd className="font-semibold">
                    {product.certification.agency}
                    {product.certification.certificateNo ? ` · ${product.certification.certificateNo}` : ""}
                  </dd>
                </div>
              )}
              {product.diamondDetails?.weightCarat != null && (
                <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                  <dt className="text-muted">Diamond</dt>
                  <dd className="font-semibold">
                    {product.diamondDetails.weightCarat} ct
                    {product.diamondDetails.quality ? ` · ${product.diamondDetails.quality}` : ""}
                    {product.diamondDetails.type ? ` (${product.diamondDetails.type})` : ""}
                  </dd>
                </div>
              )}
              {product.diamondDetails?.colorStone && (
                <div className="flex justify-between rounded-xl bg-canvas/70 px-3.5 py-2.5">
                  <dt className="text-muted">Color Stone</dt>
                  <dd className="font-semibold">{product.diamondDetails.colorStone}</dd>
                </div>
              )}
            </dl>
          </Card>

          {product.metalComponents && product.metalComponents.length > 0 && (
            <Card
              title={`Multi-Metal & Material Composition (${product.metalComponents.length})`}
              subtitle="Per-component weight, gross weight, purity, rate, and price breakdown"
            >
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Purity / Quality</th>
                      <th className="text-right">Gross Wt</th>
                      <th className="text-right">Net Wt</th>
                      <th className="text-right">Rate</th>
                      <th className="text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.metalComponents.map((comp) => (
                      <tr key={comp.id}>
                        <td>
                          <p className="font-semibold text-ink">{comp.name}</p>
                          <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-muted">
                            <span className="uppercase">{comp.customMaterialName || comp.materialType}</span>
                            {comp.colour && <span>· {comp.colour}</span>}
                            {comp.sizeOrLength && <span>· {comp.sizeOrLength}</span>}
                            {comp.diamondType && <span>· {comp.diamondType}</span>}
                          </div>
                        </td>
                        <td className="text-xs">
                          {comp.purity || comp.quality || "—"}
                          {comp.purityPercentage != null && ` (${comp.purityPercentage}%)`}
                          {comp.shapeCut && <p className="text-[11px] text-muted">{comp.shapeCut}</p>}
                        </td>
                        <td className="text-right text-xs">
                          {comp.grossWeight} {comp.weightUnit}
                        </td>
                        <td className="text-right text-xs font-medium">
                          {comp.netWeight} {comp.weightUnit}
                        </td>
                        <td className="text-right text-xs">
                          {comp.ratePerUnit ? `${formatPrice(comp.ratePerUnit)}/${comp.weightUnit}` : "—"}
                        </td>
                        <td className="text-right font-semibold text-primary-dark">
                          {formatPrice(comp.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {product.variants && product.variants.length > 0 && (
            <Card
              title={`Custom Variants (${product.variants.length})`}
              subtitle={
                product.variantOptions && product.variantOptions.length > 0
                  ? product.variantOptions.map((o) => `${o.name}: ${o.values.join(", ")}`).join(" · ")
                  : "Configured bullion, size & finish combinations"
              }
            >
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Variant</th>
                      <th>Bullion &amp; Size</th>
                      <th>SKU / HUID</th>
                      <th className="text-right">Gross / Net Wt</th>
                      <th className="text-right">Price</th>
                      <th className="text-right">Stock</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.variants.map((variant) => (
                      <tr key={variant.id}>
                        <td>
                          <p className="font-semibold text-ink">{variant.title}</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {Object.entries(variant.options).map(([k, v]) => (
                              <span key={`${k}-${v}`} className="rounded bg-canvas px-1.5 py-0.5 text-[10px] text-muted">
                                {k}: {v}
                              </span>
                            ))}
                            {variant.bisHallmarked && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                BIS Hallmarked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-xs">
                          <p className="font-medium text-ink">
                            {variant.metal ?? product.metal} ({variant.purityPercentage ?? product.purityPercentage}%)
                          </p>
                          {variant.sizeOrLength && <p className="text-[11px] text-muted">{variant.sizeOrLength}</p>}
                        </td>
                        <td className="font-mono text-xs">
                          <p className="font-semibold text-primary-dark">{variant.sku}</p>
                          {variant.huid && <p className="text-[11px] text-muted">{variant.huid}</p>}
                        </td>
                        <td className="text-right text-xs">
                          {variant.grossWeightGrams ?? variant.netWeightGrams}g / {variant.netWeightGrams}g
                        </td>
                        <td className="text-right">
                          <p className="font-semibold">{formatPrice(variant.price)}</p>
                          {variant.compareAtPrice && variant.compareAtPrice > variant.price && (
                            <p className="text-[11px] text-muted line-through">{formatPrice(variant.compareAtPrice)}</p>
                          )}
                        </td>
                        <td className="text-right">{variant.stockQty} pcs</td>
                        <td>
                          <Badge tone={variant.available ? "green" : "slate"}>
                            {variant.available ? "Active" : "Disabled"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Bullion Price Composition" subtitle="Based on live 24K benchmark">
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Est. Metal Value</dt>
                  <dd className="font-medium">{formatPrice(estMetalValue)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Making ({makingLabelText})</dt>
                  <dd className="font-medium">{formatPrice(estMaking)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Stone / Diamond Charges</dt>
                  <dd className="font-medium">{formatPrice(estStone)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Est. GST ({product.gstPercent}%)</dt>
                  <dd className="font-medium">{formatPrice(estGst)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5 font-semibold text-primary-dark">
                  <dt>Catalogue Price</dt>
                  <dd>{formatPrice(product.price)}</dd>
                </div>
              </dl>
            </Card>

            <Card title="Specifications & Tags">
              <ul className="space-y-2 text-sm text-ink">
                {product.details.map((detail) => (
                  <li key={detail} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
              {product.advancedAttributes && product.advancedAttributes.length > 0 && (
                <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs">
                  {product.advancedAttributes.map((attr) => (
                    <div key={`${attr.key}-${attr.value}`} className="flex justify-between gap-2">
                      <dt className="text-muted">{attr.key}</dt>
                      <dd className="font-medium text-ink">{attr.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {product.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
                  {product.tags.map((tag) => (
                    <span key={tag} className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-xs text-muted">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card
            title={`Customer Reviews (${productReviews.length})`}
            subtitle="Reviews submitted on the storefront product page"
          >
            <div className="mb-3 flex justify-end">
              <Link
                href={adminScopedHref("/product-reviews", auth?.user)}
                className="text-xs font-semibold text-primary-dark underline"
              >
                Manage All Reviews →
              </Link>
            </div>
            {productReviews.length === 0 ? (
              <p className="text-xs text-muted">No customer reviews submitted for this product yet.</p>
            ) : (
              <div className="space-y-3">
                {productReviews.map((rev) => (
                  <div key={rev._id} className="rounded-xl border border-line bg-canvas/35 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-amber-600">{"★".repeat(rev.rating)}</span>
                        <span className="font-semibold text-ink">{rev.reviewerName}</span>
                        <Badge tone={rev.status === "Approved" ? "green" : rev.status === "Pending" ? "amber" : "slate"}>
                          {rev.status}
                        </Badge>
                        {rev.verifiedPurchase && <Badge tone="gold">Verified Buyer</Badge>}
                        <span className="text-muted">{formatDate(rev.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={reviewBusyId === rev._id}
                          onClick={async () => {
                            const nextStatus = rev.status === "Approved" ? "Hidden" : "Approved";
                            setReviewBusyId(rev._id);
                            try {
                              const updated = await reviewsApi.update(rev._id, { status: nextStatus });
                              setProductReviews((prev) =>
                                prev.map((item) => (item._id === rev._id ? { ...item, ...updated, status: nextStatus } : item)),
                              );
                            } finally {
                              setReviewBusyId(null);
                            }
                          }}
                          className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-medium hover:border-primary"
                        >
                          {rev.status === "Approved" ? "Hide" : "Approve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewReplyId(reviewReplyId === rev._id ? null : rev._id);
                            setReviewReplyText(rev.adminReply ?? "");
                          }}
                          className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-medium hover:border-primary"
                        >
                          {rev.adminReply ? "Edit Reply" : "Reply"}
                        </button>
                        <button
                          type="button"
                          disabled={reviewBusyId === rev._id}
                          onClick={async () => {
                            setReviewBusyId(rev._id);
                            try {
                              await reviewsApi.remove(rev._id);
                              setProductReviews((prev) => prev.filter((item) => item._id !== rev._id));
                            } finally {
                              setReviewBusyId(null);
                            }
                          }}
                          className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    {rev.title && <p className="mt-1.5 font-semibold text-ink">{rev.title}</p>}
                    <p className="mt-1 text-ink/90 whitespace-pre-line">{rev.comment}</p>
                    {rev.adminReply && reviewReplyId !== rev._id && (
                      <p className="mt-2 rounded-lg border-l-2 border-primary bg-white px-2.5 py-1.5 text-[11px] text-ink">
                        <strong className="text-primary-dark">Showroom Reply:</strong> {rev.adminReply}
                      </p>
                    )}
                    {reviewReplyId === rev._id && (
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={reviewReplyText}
                          onChange={(e) => setReviewReplyText(e.target.value)}
                          placeholder="Write an official reply…"
                          className="h-8 flex-1 rounded-lg border border-line bg-white px-2.5 text-xs outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          disabled={reviewBusyId === rev._id}
                          onClick={async () => {
                            setReviewBusyId(rev._id);
                            try {
                              const updated = await reviewsApi.update(rev._id, { adminReply: reviewReplyText.trim() });
                              setProductReviews((prev) =>
                                prev.map((item) => (item._id === rev._id ? { ...item, ...updated } : item)),
                              );
                              setReviewReplyId(null);
                            } finally {
                              setReviewBusyId(null);
                            }
                          }}
                          className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-dark"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
