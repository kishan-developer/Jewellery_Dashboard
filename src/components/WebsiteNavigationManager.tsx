"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import {
  categoriesApi,
  resolveMediaUrl,
  settingsApi,
  type StoreNavFeaturedCard,
  type StoreNavMenuItem,
  type StoreNavSubLink,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import { categoryHref, megaMenuItems, priceRanges } from "@store/lib/navigation";

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white";
const labelCls = "block text-[11px] font-semibold tracking-wider text-[#6A5F51] uppercase";

function TrashIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

function buildDefaultMenu(): StoreNavMenuItem[] {
  const allJewellery: StoreNavMenuItem = {
    id: "all",
    label: "All Jewellery",
    href: "/products",
    enabled: true,
    styles: [
      { label: "All Jewellery", href: "/products" },
      ...megaMenuItems.map((m) => ({ label: m.label, href: m.href })),
    ],
    curated: priceRanges.map((p) => ({ label: p.label, href: p.href })),
    featured: [
      { title: "Signature Rings", href: "/products?category=rings", image: "/categorys/Ring.jpeg" },
      { title: "Bridal Necklaces", href: "/products?category=necklaces", image: "/Banners/Banner_1.jpeg" },
    ],
  };

  return [
    allJewellery,
    ...megaMenuItems.map((m) => ({
      id: m.id,
      label: m.label,
      href: m.href,
      enabled: true,
      styles: m.styles.map((s) => ({ ...s })),
      curated: m.curated.map((c) => ({ ...c })),
      featured: m.featured.map((f) => ({ ...f })),
    })),
  ];
}

function slugifyId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `menu-${Date.now()}`;
}

export function WebsiteNavigationManager() {
  const auth = useAuthSession();
  const [items, setItems] = useState<StoreNavMenuItem[]>(() => buildDefaultMenu());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [library, setLibrary] = useState<string[]>([
    "/categorys/Ring.jpeg",
    "/categorys/Necklaces.jpeg",
    "/categorys/Earrings_3.jpeg",
    "/categorys/Bracelets.jpeg",
    "/Banners/Banner_1.jpeg",
    "/Banners/Banner_3.jpeg",
    "/P1.jpeg",
    "/P2.jpeg",
    "/Signature_Collections_3.jpeg",
    "/Signature_Collections_4.jpeg",
  ]);
  const [categoryOptions, setCategoryOptions] = useState<{ slug: string; name: string; image: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsApi.getNavigation().catch(() => null),
      categoriesApi.list().catch(() => null),
      auth ? uploadsApi.list().catch(() => null) : Promise.resolve(null),
    ])
      .then(([navRes, catRes, uploadRes]) => {
        if (!active) return;

        if (Array.isArray(navRes?.items) && navRes.items.length > 0) {
          setItems(
            navRes.items.map((raw, i) => ({
              id: String(raw.id || `nav-${i + 1}`),
              label: String(raw.label || `Menu ${i + 1}`),
              href: String(raw.href || "/products"),
              enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
              styles: Array.isArray(raw.styles) ? raw.styles : [],
              curated: Array.isArray(raw.curated) ? raw.curated : [],
              featured: Array.isArray(raw.featured) ? raw.featured : [],
            })),
          );
        }

        const rawCats = ((catRes as { items?: Record<string, unknown>[]; data?: Record<string, unknown>[] } | null)
          ?.items ??
          (catRes as { data?: Record<string, unknown>[] } | null)?.data ??
          []) as Record<string, unknown>[];
        const parsedCats = rawCats
          .map((c) => {
            const imgs = Array.isArray(c.images) ? c.images.map(String).filter(Boolean) : [];
            const img = imgs[0] || (typeof c.image === "string" && c.image) || "/P1.jpeg";
            return {
              slug: String(c.slug ?? ""),
              name: String(c.name ?? ""),
              image: resolveMediaUrl(img),
            };
          })
          .filter((c) => c.slug && c.name);
        setCategoryOptions(parsedCats);

        const uploadedUrls = (uploadRes?.items ?? []).map((u) => resolveMediaUrl(u.url)).filter(Boolean);
        const catUrls = parsedCats.map((c) => c.image).filter(Boolean);
        setLibrary((prev) => Array.from(new Set([...uploadedUrls, ...catUrls, ...prev])));
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [auth]);

  const flashNotice = (tone: "success" | "error", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const safeIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const current = items[safeIdx] ?? items[0];

  const updateCurrent = (patch: Partial<StoreNavMenuItem>) => {
    setItems((prev) => prev.map((item, i) => (i === safeIdx ? { ...item, ...patch } : item)));
    setDirty(true);
  };

  const addTopMenuItem = () => {
    const nextIdx = items.length + 1;
    const created: StoreNavMenuItem = {
      id: `menu-${Date.now()}`,
      label: `New Menu ${nextIdx}`,
      href: "/products",
      enabled: true,
      styles: [{ label: "All Items", href: "/products" }],
      curated: [{ label: "Under ₹30,000", href: "/products?max=30000" }],
      featured: [
        { title: "Featured Collection", href: "/products", image: library[0] || "/P1.jpeg" },
        { title: "Best Sellers", href: "/products", image: library[1] || "/Banners/Banner_1.jpeg" },
      ],
    };
    setItems((prev) => [...prev, created]);
    setSelectedIdx(items.length);
    setDirty(true);
  };

  const moveTopMenuItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
    if (safeIdx === idx) setSelectedIdx(target);
    else if (safeIdx === target) setSelectedIdx(idx);
    setDirty(true);
  };

  const deleteTopMenuItem = (idx: number) => {
    if (items.length <= 1) {
      flashNotice("error", "At least one navigation menu item is required.");
      return;
    }
    const target = items[idx];
    setPendingConfirm({
      title: `Remove "${target?.label ?? "Menu Item"}"?`,
      message: "This will remove this navigation tab along with its sub-pages and featured image cards.",
      onConfirm: () => {
        setItems((prev) => prev.filter((_, i) => i !== idx));
        setSelectedIdx((prevIdx) => Math.max(0, prevIdx >= idx ? prevIdx - 1 : prevIdx));
        setDirty(true);
      },
    });
  };

  const syncFromCategories = () => {
    if (categoryOptions.length === 0) {
      flashNotice("error", "No live categories found yet. Create categories first or edit menus manually.");
      return;
    }
    const existingById = new Map(items.map((m) => [m.id, m]));
    const allNav: StoreNavMenuItem = existingById.get("all") ?? {
      id: "all",
      label: "All Jewellery",
      href: "/products",
      enabled: true,
      styles: [
        { label: "All Jewellery", href: "/products" },
        ...categoryOptions.map((c) => ({ label: c.name, href: categoryHref(c.slug) })),
      ],
      curated: priceRanges.map((p) => ({ ...p })),
      featured: [
        {
          title: categoryOptions[0]?.name || "All Jewellery",
          href: categoryHref(categoryOptions[0]?.slug || "rings"),
          image: categoryOptions[0]?.image || "/categorys/Ring.jpeg",
        },
        {
          title: categoryOptions[1]?.name || "Signature",
          href: categoryHref(categoryOptions[1]?.slug || "necklaces"),
          image: categoryOptions[1]?.image || "/Banners/Banner_1.jpeg",
        },
      ],
    };

    const syncedCats: StoreNavMenuItem[] = categoryOptions.map((c) => {
      const prev = existingById.get(c.slug);
      if (prev) return prev;
      return {
        id: c.slug,
        label: c.name,
        href: categoryHref(c.slug),
        enabled: true,
        styles: [{ label: `All ${c.name}`, href: categoryHref(c.slug) }],
        curated: [
          { label: "Under ₹30,000", href: `/products?category=${c.slug}&max=30000` },
          { label: "₹30,000 – ₹60,000", href: `/products?category=${c.slug}&min=30000&max=60000` },
          { label: "Above ₹60,000", href: `/products?category=${c.slug}&min=60000` },
        ],
        featured: [
          { title: c.name, href: categoryHref(c.slug), image: c.image || "/P1.jpeg" },
          { title: "All Jewellery", href: "/products", image: "/Banners/Banner_1.jpeg" },
        ],
      };
    });

    setItems([allNav, ...syncedCats]);
    setSelectedIdx(0);
    setDirty(true);
    flashNotice("success", `Synced ${syncedCats.length} categories into navigation. Click Save & Publish to go live.`);
  };

  const updateSubLinkList = (
    field: "styles" | "curated",
    updater: (list: StoreNavSubLink[]) => StoreNavSubLink[],
  ) => {
    if (!current) return;
    updateCurrent({ [field]: updater(current[field]) });
  };

  const updateFeaturedCards = (updater: (list: StoreNavFeaturedCard[]) => StoreNavFeaturedCard[]) => {
    if (!current) return;
    updateCurrent({ featured: updater(current.featured) });
  };

  const handleUploadCardImage = async (cardIdx: number, file: File | undefined) => {
    if (!file) return;
    if (!auth) {
      flashNotice("error", "Please sign in as Admin to upload images to Backend API.");
      return;
    }
    setUploadingKey(`card-${safeIdx}-${cardIdx}`);
    try {
      const uploaded = await uploadsApi.uploadFile(file, "banners");
      const url = resolveMediaUrl(uploaded.url);
      updateFeaturedCards((list) => list.map((c, idx) => (idx === cardIdx ? { ...c, image: url } : c)));
      setLibrary((prev) => (prev.includes(url) ? prev : [url, ...prev]));
      flashNotice("success", "Uploaded navigation card image to Backend API.");
    } catch (err) {
      flashNotice("error", err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSavePublish = async () => {
    if (!auth) {
      flashNotice("error", "Please sign in at /login as Admin to publish navigation changes.");
      return;
    }
    const sanitized: StoreNavMenuItem[] = items
      .map((item, idx) => ({
        id: slugifyId(item.id || item.label || `menu-${idx + 1}`),
        label: item.label.trim() || `Menu ${idx + 1}`,
        href: item.href.trim() || "/products",
        enabled: item.enabled !== false,
        styles: item.styles
          .map((s) => ({ label: s.label.trim(), href: s.href.trim() || "/products" }))
          .filter((s) => s.label),
        curated: item.curated
          .map((s) => ({ label: s.label.trim(), href: s.href.trim() || "/products" }))
          .filter((s) => s.label),
        featured: item.featured
          .map((f) => ({
            title: f.title.trim(),
            href: f.href.trim() || "/products",
            image: f.image.trim() || "/P1.jpeg",
          }))
          .filter((f) => f.title && f.image)
          .slice(0, 4),
      }))
      .filter((item) => item.label);

    if (sanitized.length === 0) {
      flashNotice("error", "Add at least one top navigation menu item.");
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const res = await settingsApi.updateNavigation(sanitized);
      if (Array.isArray(res?.items) && res.items.length > 0) {
        setItems(res.items);
      } else {
        setItems(sanitized);
      }
      setDirty(false);
      flashNotice("success", "Website navigation, sub-pages & images published live to Storefront!");
    } catch (err) {
      flashNotice("error", err instanceof Error ? err.message : "Could not save navigation menu.");
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const activeCount = items.filter((i) => i.enabled !== false).length;
    const subPagesCount = items.reduce((s, i) => s + i.styles.length + i.curated.length, 0);
    const cardsCount = items.reduce((s, i) => s + i.featured.length, 0);
    return { activeCount, subPagesCount, cardsCount };
  }, [items]);

  return (
    <>
      <PageHeader
        title="Website Navigation & Mega Menu"
        subtitle="Manage storefront top navbar items, sub-pages (Shop Styles & Curated By), and featured visual cards"
        badge={dirty ? "Unsaved changes" : `${stats.activeCount} Active Tabs`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={syncFromCategories}
              className="rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3 py-2 text-xs font-semibold text-[#7F5416] hover:border-[#D4AF37]"
            >
              Sync From Categories
            </button>
            <button
              type="button"
              onClick={() => {
                setItems(buildDefaultMenu());
                setSelectedIdx(0);
                setDirty(true);
              }}
              className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={addTopMenuItem}
              className="rounded-xl border border-[#D4AF37] bg-[#F7F4EC] px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] hover:bg-[#EFE6D2]"
            >
              + Add Menu Item
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={handleSavePublish}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] shadow-sm transition hover:bg-black disabled:opacity-50"
            >
              {saving ? "Publishing..." : "Save & Publish Navigation"}
            </button>
          </div>
        }
      />

      {notice && (
        <div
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

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Top Menu Tabs" value={String(items.length)} hint={`${stats.activeCount} visible on website`} />
        <StatCard label="Sub-Page Links" value={String(stats.subPagesCount)} hint="Shop Styles + Curated filters" />
        <StatCard label="Featured Cards" value={String(stats.cardsCount)} hint="Images inside mega menus" />
        <StatCard label="Media Library" value={String(library.length)} hint="Uploaded & store images" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[20rem_1fr]">
        {/* Left: Ordered Top Menu Rail */}
        <section className="rounded-2xl border border-[#E6DFCF] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-wider text-[#0A0A0A] uppercase">Navbar Items</h2>
            <span className="text-[11px] text-muted">Click to edit</span>
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => {
              const selected = idx === safeIdx;
              return (
                <div
                  key={`${item.id}-${idx}`}
                  className={`rounded-xl border p-3 transition ${
                    selected
                      ? "border-[#D4AF37] bg-[#F7F4EC] shadow-xs"
                      : "border-[#E6DFCF] bg-white hover:border-[#D4AF37]/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-[#0A0A0A]">{item.label}</span>
                        <Badge tone={item.enabled !== false ? "green" : "slate"}>
                          {item.enabled !== false ? "Live" : "Hidden"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-[#786D5E]">{item.href}</p>
                      <p className="mt-1 text-[10px] text-muted">
                        {item.styles.length + item.curated.length} sub-pages · {item.featured.length} images
                      </p>
                    </button>

                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTopMenuItem(idx, -1)}
                        title="Move up"
                        className="rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-35"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => moveTopMenuItem(idx, 1)}
                        title="Move down"
                        className="rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold disabled:opacity-35"
                      >
                        ↓
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-[#E6DFCF]/70 pt-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setItems((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, enabled: m.enabled === false } : m)),
                        );
                        setDirty(true);
                      }}
                      className="font-semibold text-[#7F5416] hover:underline"
                    >
                      {item.enabled !== false ? "Hide from Nav" : "Show in Nav"}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteTopMenuItem(idx)}
                      aria-label={`Remove ${item.label}`}
                      title={`Remove ${item.label}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Selected Menu + Sub-Pages + Featured Images Editor */}
        {current && (
          <div className="space-y-5">
            {/* Top Menu Basic Settings */}
            <section className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8D8] pb-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#7F5416] uppercase">
                    Selected Top Menu Item
                  </p>
                  <h3 className="text-base font-semibold text-[#0A0A0A]">{current.label}</h3>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                  <input
                    type="checkbox"
                    checked={current.enabled !== false}
                    onChange={(e) => updateCurrent({ enabled: e.target.checked })}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  Visible on FrontEnd Navbar
                </label>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelCls}>Menu Label *</label>
                  <input
                    type="text"
                    value={current.label}
                    onChange={(e) => updateCurrent({ label: e.target.value })}
                    placeholder="e.g., Bridal Jewellery"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Menu Key / Slug</label>
                  <input
                    type="text"
                    value={current.id}
                    onChange={(e) => updateCurrent({ id: slugifyId(e.target.value) })}
                    placeholder="e.g., bridal-jewellery"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Destination URL *</label>
                  <input
                    type="text"
                    value={current.href}
                    onChange={(e) => updateCurrent({ href: e.target.value })}
                    placeholder="/products?category=rings"
                    className={inputCls}
                  />
                </div>
              </div>

              {categoryOptions.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-muted">Quick Category Link:</span>
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => updateCurrent({ href: categoryHref(cat.slug) })}
                      className="rounded-full border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 py-0.5 font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Sub-Pages Columns */}
            <div className="grid gap-5 xl:grid-cols-2">
              {/* Shop Styles Sub-Pages */}
              <section className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0A0A0A]">Sub-Pages · Shop Styles</h3>
                    <p className="text-[11px] text-muted">Left column links inside dropdown</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSubLinkList("styles", (list) => [
                        ...list,
                        { label: "New Sub-Page", href: current.href || "/products" },
                      ])
                    }
                    className="rounded-lg border border-[#D4AF37] bg-[#F7F4EC] px-2.5 py-1 text-xs font-semibold text-[#0A0A0A]"
                  >
                    + Add Sub-Page
                  </button>
                </div>

                <div className="space-y-2">
                  {current.styles.length === 0 ? (
                    <p className="rounded-xl bg-[#F7F4EC]/60 p-3 text-center text-xs text-muted">
                      No Shop Styles sub-pages yet. Click &ldquo;+ Add Sub-Page&rdquo;.
                    </p>
                  ) : (
                    current.styles.map((sub, sIdx) => (
                      <div key={`style-${sIdx}`} className="grid gap-2 rounded-xl border border-[#EFE8D8] bg-[#FDFBF7] p-2.5 sm:grid-cols-[1fr_1.15fr_auto]">
                        <input
                          type="text"
                          value={sub.label}
                          onChange={(e) =>
                            updateSubLinkList("styles", (list) =>
                              list.map((x, i) => (i === sIdx ? { ...x, label: e.target.value } : x)),
                            )
                          }
                          placeholder="Sub-page title"
                          className="h-8 rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          value={sub.href}
                          onChange={(e) =>
                            updateSubLinkList("styles", (list) =>
                              list.map((x, i) => (i === sIdx ? { ...x, href: e.target.value } : x)),
                            )
                          }
                          placeholder="/products?category=..."
                          className="h-8 rounded-lg border border-[#E5DEC9] bg-white px-2.5 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              title: `Remove "${sub.label || "Sub-Page"}"?`,
                              message: `Remove this Shop Styles sub-page from "${current.label}".`,
                              onConfirm: () =>
                                updateSubLinkList("styles", (list) => list.filter((_, i) => i !== sIdx)),
                            })
                          }
                          aria-label={`Remove ${sub.label || "sub-page"}`}
                          title="Remove sub-page"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Curated By Sub-Pages */}
              <section className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0A0A0A]">Sub-Pages · Curated By</h3>
                    <p className="text-[11px] text-muted">Price bands, occasion &amp; metal links</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSubLinkList("curated", (list) => [
                          ...list,
                          ...priceRanges.filter((p) => !list.some((x) => x.label === p.label)),
                        ])
                      }
                      className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-ink"
                    >
                      + Price Bands
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSubLinkList("curated", (list) => [
                          ...list,
                          { label: "New Curated Link", href: current.href || "/products" },
                        ])
                      }
                      className="rounded-lg border border-[#D4AF37] bg-[#F7F4EC] px-2.5 py-1 text-xs font-semibold text-[#0A0A0A]"
                    >
                      + Add Link
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {current.curated.length === 0 ? (
                    <p className="rounded-xl bg-[#F7F4EC]/60 p-3 text-center text-xs text-muted">
                      No Curated By links yet.
                    </p>
                  ) : (
                    current.curated.map((sub, cIdx) => (
                      <div key={`curated-${cIdx}`} className="grid gap-2 rounded-xl border border-[#EFE8D8] bg-[#FDFBF7] p-2.5 sm:grid-cols-[1fr_1.15fr_auto]">
                        <input
                          type="text"
                          value={sub.label}
                          onChange={(e) =>
                            updateSubLinkList("curated", (list) =>
                              list.map((x, i) => (i === cIdx ? { ...x, label: e.target.value } : x)),
                            )
                          }
                          placeholder="Label"
                          className="h-8 rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          value={sub.href}
                          onChange={(e) =>
                            updateSubLinkList("curated", (list) =>
                              list.map((x, i) => (i === cIdx ? { ...x, href: e.target.value } : x)),
                            )
                          }
                          placeholder="/products?max=30000"
                          className="h-8 rounded-lg border border-[#E5DEC9] bg-white px-2.5 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              title: `Remove "${sub.label || "Curated Link"}"?`,
                              message: `Remove this Curated By sub-page link from "${current.label}".`,
                              onConfirm: () =>
                                updateSubLinkList("curated", (list) => list.filter((_, i) => i !== cIdx)),
                            })
                          }
                          aria-label={`Remove ${sub.label || "curated link"}`}
                          title="Remove curated link"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Featured Visual Cards with Images */}
            <section className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0A0A0A]">Featured Mega-Menu Image Cards</h3>
                  <p className="text-[11px] text-muted">
                    Up to 4 visual showcase cards rendered on the right side of this menu dropdown
                  </p>
                </div>
                {current.featured.length < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateFeaturedCards((list) => [
                        ...list,
                        {
                          title: `${current.label} Highlight`,
                          href: current.href || "/products",
                          image: library[0] || "/P1.jpeg",
                        },
                      ])
                    }
                    className="rounded-lg border border-[#D4AF37] bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A]"
                  >
                    + Add Image Card
                  </button>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {current.featured.map((card, cardIdx) => (
                  <div key={`feat-${cardIdx}`} className="rounded-xl border border-[#E6DFCF] bg-[#FDFBF7] p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-bold tracking-wider text-[#7F5416] uppercase">
                        Featured Card #{cardIdx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingConfirm({
                            title: `Remove "${card.title || `Featured Card #${cardIdx + 1}`}"?`,
                            message: `Remove this featured image card from "${current.label}".`,
                            onConfirm: () =>
                              updateFeaturedCards((list) => list.filter((_, i) => i !== cardIdx)),
                          })
                        }
                        aria-label={`Remove ${card.title || `card ${cardIdx + 1}`}`}
                        title="Remove image card"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                      >
                        <TrashIcon />
                      </button>
                    </div>

                    <div className="relative mb-3 aspect-[4/3] overflow-hidden rounded-xl border border-[#E5DEC9] bg-white">
                      {card.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={resolveMediaUrl(card.image)}
                          alt={card.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-muted">No image</div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div>
                        <label className={labelCls}>Card Title</label>
                        <input
                          type="text"
                          value={card.title}
                          onChange={(e) =>
                            updateFeaturedCards((list) =>
                              list.map((c, i) => (i === cardIdx ? { ...c, title: e.target.value } : c)),
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Click URL</label>
                        <input
                          type="text"
                          value={card.href}
                          onChange={(e) =>
                            updateFeaturedCards((list) =>
                              list.map((c, i) => (i === cardIdx ? { ...c, href: e.target.value } : c)),
                            )
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Image URL or Upload</label>
                        <div className="mt-1 flex gap-2">
                          <input
                            type="text"
                            value={card.image}
                            onChange={(e) =>
                              updateFeaturedCards((list) =>
                                list.map((c, i) => (i === cardIdx ? { ...c, image: e.target.value } : c)),
                              )
                            }
                            placeholder="/uploads/banners/..."
                            className="h-9 flex-1 rounded-xl border border-[#E5DEC9] bg-white px-3 font-mono text-[11px]"
                          />
                          <label className="inline-flex h-9 cursor-pointer items-center rounded-xl bg-[#0A0A0A] px-3 text-xs font-semibold text-[#D4AF37]">
                            {uploadingKey === `card-${safeIdx}-${cardIdx}` ? "Uploading..." : "Upload"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleUploadCardImage(cardIdx, e.target.files?.[0])}
                            />
                          </label>
                        </div>
                      </div>

                      {library.length > 0 && (
                        <div>
                          <p className="mb-1 text-[10px] font-semibold text-muted uppercase">Pick from Library</p>
                          <div className="flex gap-1.5 overflow-x-auto pb-1">
                            {library.slice(0, 10).map((imgUrl) => (
                              <button
                                key={imgUrl}
                                type="button"
                                onClick={() =>
                                  updateFeaturedCards((list) =>
                                    list.map((c, i) => (i === cardIdx ? { ...c, image: imgUrl } : c)),
                                  )
                                }
                                className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg border-2 ${
                                  card.image === imgUrl ? "border-[#D4AF37]" : "border-transparent"
                                }`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={resolveMediaUrl(imgUrl)} alt="" className="h-full w-full object-cover" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingConfirm(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#E6DFCF] bg-white p-5 shadow-2xl"
          >
            <p className="text-[11px] font-semibold tracking-wider text-rose-600 uppercase">
              Confirm Deletion
            </p>
            <h3 className="mt-1 text-base font-semibold text-[#0A0A0A]">{pendingConfirm.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6A5F51]">{pendingConfirm.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-4 text-xs font-semibold text-[#6A5F51] hover:text-[#0A0A0A]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  pendingConfirm.onConfirm();
                  setPendingConfirm(null);
                }}
                className="h-9 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
