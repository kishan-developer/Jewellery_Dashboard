"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import {
  isAuthenticated,
  resolveMediaUrl,
  reviewsApi,
  useAuthSession,
  type AdminReviewItem,
} from "@/lib/apiClient";
import { formatDate } from "@/lib/format";
import { adminScopedHref } from "@/lib/navigation";

type ReviewStatusFilter = "all" | "Approved" | "Pending" | "Hidden";

export function ProductReviewsManager() {
  const auth = useAuthSession();
  const [items, setItems] = useState<AdminReviewItem[]>([]);
  const [stats, setStats] = useState({ total: 0, approved: 0, pending: 0, hidden: 0, avgRating: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>("all");
  const [ratingFilter, setRatingFilter] = useState<string>("all");

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const fetchReviews = useCallback(async () => {
    if (!isAuthenticated()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await reviewsApi.list("?limit=100");
      setItems(Array.isArray(res.items) ? res.items : []);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customer reviews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    Promise.resolve()
      .then(() => (active ? fetchReviews() : undefined))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [auth, fetchReviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (ratingFilter !== "all" && String(item.rating) !== ratingFilter) return false;
      if (!q) return true;
      const prodObj = item.product && typeof item.product === "object" ? item.product : null;
      const hay = [
        item.reviewerName,
        item.reviewerEmail ?? "",
        item.title ?? "",
        item.comment,
        prodObj?.name ?? "",
        prodObj?.sku ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, search, statusFilter, ratingFilter]);

  const handleStatusChange = async (review: AdminReviewItem, status: "Approved" | "Pending" | "Hidden") => {
    setBusyId(review._id);
    setError(null);
    try {
      const updated = await reviewsApi.update(review._id, { status });
      setItems((prev) => prev.map((r) => (r._id === review._id ? { ...r, ...updated, status } : r)));
      fetchReviews().catch(() => {});
      showNotice(`Review marked as ${status}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update review status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReply = async (review: AdminReviewItem) => {
    const text = (replyDrafts[review._id] ?? review.adminReply ?? "").trim();
    setBusyId(review._id);
    setError(null);
    try {
      const updated = await reviewsApi.update(review._id, { adminReply: text });
      setItems((prev) => prev.map((r) => (r._id === review._id ? { ...r, ...updated } : r)));
      setReplyingId(null);
      showNotice(text ? "Admin reply saved and published" : "Admin reply cleared");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save reply.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (review: AdminReviewItem) => {
    setBusyId(review._id);
    setError(null);
    try {
      await reviewsApi.remove(review._id);
      setItems((prev) => prev.filter((r) => r._id !== review._id));
      setConfirmDeleteId(null);
      fetchReviews().catch(() => {});
      showNotice("Review deleted and product rating recalculated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete review.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Product Reviews"
        subtitle="Moderate customer feedback, reply as Dhammawat Jewellers, and sync product star ratings"
        badge={loading ? "Loading…" : `${stats.total} reviews`}
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => fetchReviews()}
            className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-primary hover:text-ink disabled:opacity-50"
          >
            {loading ? "Refreshing…" : "Refresh Reviews"}
          </button>
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total Reviews" value={String(stats.total)} hint="all products" />
        <StatCard label="Average Rating" value={`${stats.avgRating.toFixed(1)} ★`} hint="across feedback" />
        <StatCard label="Published" value={String(stats.approved)} hint="visible on storefront" />
        <StatCard label="Hidden / Pending" value={String(stats.hidden + stats.pending)} hint="moderated" />
      </div>

      <Card title="Customer Reviews Queue" className="mt-5">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, comment, product name, or SKU…"
            className="h-9 min-w-[240px] flex-1 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ReviewStatusFilter)}
            className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
          >
            <option value="all">All Statuses</option>
            <option value="Approved">Approved (Live)</option>
            <option value="Pending">Pending</option>
            <option value="Hidden">Hidden</option>
          </select>
          <select
            aria-label="Filter by star rating"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
          >
            <option value="all">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="2">2 Stars</option>
            <option value="1">1 Star</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-canvas/40 px-4 py-10 text-center">
            <p className="text-sm font-medium text-ink">
              {loading ? "Loading product reviews…" : "No customer reviews match your filters"}
            </p>
            <p className="mt-1 text-xs text-muted">
              Reviews submitted by customers on any product page will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((review) => {
              const prod = review.product && typeof review.product === "object" ? review.product : null;
              const prodId = prod?._id ? String(prod._id) : typeof review.product === "string" ? review.product : "";
              const thumb = prod?.images?.[0] ? resolveMediaUrl(prod.images[0]) : "";
              const isReplying = replyingId === review._id;
              const isBusy = busyId === review._id;

              return (
                <div
                  key={review._id}
                  className="rounded-2xl border border-line bg-canvas/30 p-4 transition-colors hover:bg-canvas/50"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {thumb && (
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-line bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={thumb} alt={prod?.name ?? "Product"} className="h-full w-full object-cover" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-amber-600">
                            {"★".repeat(review.rating)}
                            <span className="text-slate-300">{"★".repeat(5 - review.rating)}</span>
                          </span>
                          {review.title && <h3 className="text-sm font-semibold text-ink">{review.title}</h3>}
                          <Badge
                            tone={
                              review.status === "Approved"
                                ? "green"
                                : review.status === "Pending"
                                  ? "amber"
                                  : "slate"
                            }
                          >
                            {review.status}
                          </Badge>
                          {review.verifiedPurchase && <Badge tone="gold">Verified Buyer</Badge>}
                        </div>

                        <p className="mt-1 text-xs text-muted">
                          <span className="font-medium text-ink">{review.reviewerName}</span>
                          {review.reviewerEmail ? ` (${review.reviewerEmail})` : ""} · {formatDate(review.createdAt)}
                          {prod?.name && (
                            <>
                              {" "}
                              · Product:{" "}
                              <Link
                                href={adminScopedHref(`/products/${prodId}`, auth?.user)}
                                className="font-semibold text-primary-dark underline"
                              >
                                {prod.name} ({prod.sku})
                              </Link>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {review.status !== "Approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(review, "Approved")}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          Approve
                        </button>
                      )}
                      {review.status !== "Hidden" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(review, "Hidden")}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                        >
                          Hide
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [review._id]: prev[review._id] ?? review.adminReply ?? "",
                          }));
                          setReplyingId(isReplying ? null : review._id);
                        }}
                        className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-primary disabled:opacity-50"
                      >
                        {review.adminReply ? "Edit Reply" : "Reply"}
                      </button>

                      {confirmDeleteId === review._id ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(review)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] text-muted"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(review._id)}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2.5 text-sm leading-relaxed text-ink whitespace-pre-line">{review.comment}</p>

                  {review.adminReply && !isReplying && (
                    <div className="mt-3 rounded-xl border-l-2 border-primary bg-white px-3.5 py-2.5 text-xs">
                      <p className="font-semibold text-primary-dark">
                        Showroom Reply
                        {review.adminRepliedAt ? ` · ${formatDate(review.adminRepliedAt)}` : ""}
                      </p>
                      <p className="mt-0.5 text-ink">{review.adminReply}</p>
                    </div>
                  )}

                  {isReplying && (
                    <div className="mt-3 rounded-xl border border-line bg-white p-3">
                      <label className="block text-[11px] font-semibold text-muted">
                        Official Showroom Reply (shown publicly under this review)
                      </label>
                      <textarea
                        rows={2}
                        value={replyDrafts[review._id] ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [review._id]: e.target.value }))
                        }
                        placeholder="Thank you for choosing Dhammawat Jewellers..."
                        className="mt-1.5 w-full rounded-lg border border-line bg-canvas/40 px-3 py-2 text-xs outline-none focus:border-primary"
                      />
                      <div className="mt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReplyingId(null)}
                          className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveReply(review)}
                          className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
                        >
                          {isBusy ? "Saving…" : "Save Reply"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </>
  );
}
