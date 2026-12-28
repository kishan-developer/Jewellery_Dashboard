"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProductImagesEditor } from "@/components/product-builder/ProductImagesEditor";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { categoriesApi, isAuthenticated, resolveMediaUrl, uploadsApi, useAuthSession } from "@/lib/apiClient";
import { adminScopedHref } from "@/lib/navigation";
import { formatPrice } from "@/lib/format";
import { imageGalleryPresets, type ManagedProduct, useManagedProducts } from "@/lib/productStore";
import { categories as defaultStoreCategories } from "@store/lib/products";

const LOCAL_CATEGORIES_KEY = "dj-dashboard-categories-v1";

export type ManagedCategoryItem = {
  _id?: string;
  slug: string;
  name: string;
  description: string;
  images: string[];
  active: boolean;
  backendProductCount?: number;
  isDatabaseBacked?: boolean;
};

const uniqueDefaultCategories: ManagedCategoryItem[] = defaultStoreCategories
  .filter((cat, index, list) => list.findIndex((item) => item.slug === cat.slug) === index)
  .map((cat) => ({
    slug: cat.slug,
    name: cat.name,
    description: cat.tagline,
    images: cat.image ? [cat.image] : ["/P1.jpeg"],
    active: true,
    isDatabaseBacked: false,
  }));

function loadSavedLocalCategories(): ManagedCategoryItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_CATEGORIES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as ManagedCategoryItem[];
  } catch {
    return null;
  }
}

function saveLocalCategories(items: ManagedCategoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_CATEGORIES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CategoriesManager() {
  const auth = useAuthSession();
  const allProducts = useManagedProducts();
  const editorRef = useRef<HTMLFormElement | null>(null);

  const [list, setList] = useState<ManagedCategoryItem[]>(() => uniqueDefaultCategories);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");

  // Form / editor state (supports both Create & Edit of any category)
  const [editorOpen, setEditorOpen] = useState(true);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>(["/P1.jpeg"]);
  const [isActive, setIsActive] = useState(true);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // View Products modal state
  const [viewingCategorySlug, setViewingCategorySlug] = useState<string | null>(null);
  const [productModalSearch, setProductModalSearch] = useState("");

  // Card thumbnail switcher (per category slug)
  const [activeThumbBySlug, setActiveThumbBySlug] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const saved = loadSavedLocalCategories();
      if (saved && saved.length > 0) {
        setList(saved);
      }
      categoriesApi
        .list()
        .then((res) => {
          if (!active) return;
          const items = (res.items ?? res.data ?? []) as Record<string, unknown>[];
          if (items.length === 0) return;

          const fallbackBySlug = new Map(uniqueDefaultCategories.map((c) => [c.slug, c]));
          const mapped: ManagedCategoryItem[] = items.map((c) => {
            const catSlug = String(c.slug ?? "").toLowerCase().trim();
            const fallback = fallbackBySlug.get(catSlug);
            const rawImages = Array.isArray(c.images)
              ? c.images.map((s) => resolveMediaUrl(String(s))).filter((s): s is string => Boolean(s))
              : [];
            const singleImage = typeof c.image === "string" && c.image.trim() ? resolveMediaUrl(c.image) : undefined;
            const resolvedImages =
              rawImages.length > 0
                ? rawImages
                : singleImage
                  ? [singleImage]
                  : fallback?.images ?? ["/P1.jpeg"];

            return {
              _id: c._id ? String(c._id) : undefined,
              slug: catSlug,
              name: String(c.name ?? fallback?.name ?? catSlug),
              description: String(c.description ?? fallback?.description ?? "Handcrafted hallmarked jewellery"),
              images: resolvedImages,
              active: c.isActive !== false,
              backendProductCount: Number(c.productCount ?? 0),
              isDatabaseBacked: true,
            };
          });
          setList(mapped);
          saveLocalCategories(mapped);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [auth]);

  const productsBySlug = useMemo(() => {
    const map = new Map<string, ManagedProduct[]>();
    for (const p of allProducts) {
      const key = String(p.category || "").toLowerCase();
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    return map;
  }, [allProducts]);

  const stats = useMemo(() => {
    const total = list.length;
    const activeCount = list.filter((c) => c.active).length;
    const totalPhotos = list.reduce((sum, c) => sum + c.images.length, 0);
    const totalLinkedProducts = list.reduce((sum, c) => {
      const localCount = productsBySlug.get(c.slug)?.length ?? 0;
      return sum + Math.max(localCount, c.backendProductCount ?? 0);
    }, 0);
    return { total, activeCount, totalPhotos, totalLinkedProducts };
  }, [list, productsBySlug]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((cat) => {
      const matchesSearch =
        !q ||
        cat.name.toLowerCase().includes(q) ||
        cat.slug.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" || (statusFilter === "active" && cat.active) || (statusFilter === "hidden" && !cat.active);
      return matchesSearch && matchesStatus;
    });
  }, [list, search, statusFilter]);

  const resetEditor = () => {
    setEditingSlug(null);
    setEditingId(undefined);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setDescription("");
    setImages(["/P1.jpeg"]);
    setIsActive(true);
    setUploadError(null);
  };

  const startEditingCategory = (cat: ManagedCategoryItem) => {
    setEditorOpen(true);
    setEditingSlug(cat.slug);
    setEditingId(cat._id);
    setName(cat.name);
    setSlug(cat.slug);
    setSlugTouched(true);
    setDescription(cat.description);
    setImages(cat.images.length > 0 ? [...cat.images] : ["/P1.jpeg"]);
    setIsActive(cat.active);
    setUploadError(null);
    setNotice(null);
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched && !editingSlug) {
      setSlug(slugify(value));
    }
  };

  const handleUploadCategoryFiles = async (files: FileList) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setIsUploading(true);

    try {
      await Promise.all(
        Array.from(files).map(async (file) => {
          if (!file.type.startsWith("image/")) {
            setUploadError("Only image files (JPG, PNG, WEBP) are supported.");
            return;
          }
          if (file.size > 8 * 1024 * 1024) {
            setUploadError("Please upload category images smaller than 8 MB each.");
            return;
          }
          if (isAuthenticated()) {
            try {
              const uploaded = await uploadsApi.uploadFile(file, "general");
              const url = resolveMediaUrl(uploaded.url);
              setImages((prev) => (prev.includes(url) ? prev : [...prev, url]));
              return;
            } catch {
              // Fallback to local preview if API is offline
            }
          }
          await new Promise<void>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = reader.result;
              if (typeof res === "string") {
                setImages((prev) => (prev.includes(res) ? prev : [...prev, res]));
              }
              resolve();
            };
            reader.onerror = () => resolve();
            reader.readAsDataURL(file);
          });
        }),
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const cleanedSlug = slugify(slug || trimmedName);
    if (!trimmedName || !cleanedSlug) {
      setNotice({ tone: "error", text: "Please provide a valid category title and slug." });
      return;
    }

    if (!editingSlug && list.some((c) => c.slug === cleanedSlug)) {
      setNotice({ tone: "error", text: `Category slug "${cleanedSlug}" already exists. Click Edit on it instead.` });
      return;
    }

    setSaving(true);
    setNotice(null);

    const cleanedImages = images.map((s) => s.trim()).filter(Boolean);
    const finalImages = cleanedImages.length > 0 ? cleanedImages : ["/P1.jpeg"];
    const payload = {
      name: trimmedName,
      slug: cleanedSlug,
      description: description.trim() || "Handcrafted BIS hallmarked jewellery designs",
      image: finalImages[0],
      images: finalImages,
      isActive,
    };

    try {
      let savedId = editingId;
      let isDb = false;

      if (auth) {
        if (editingId) {
          const updated = await categoriesApi.update(editingId, payload);
          savedId = String(updated._id ?? editingId);
          isDb = true;
        } else {
          try {
            const created = await categoriesApi.create(payload);
            savedId = String(created._id ?? "");
            isDb = true;
          } catch (err) {
            throw err;
          }
        }
      }

      const nextItem: ManagedCategoryItem = {
        _id: savedId,
        slug: cleanedSlug,
        name: trimmedName,
        description: payload.description,
        images: finalImages,
        active: isActive,
        backendProductCount: editingSlug
          ? list.find((c) => c.slug === editingSlug)?.backendProductCount
          : 0,
        isDatabaseBacked: isDb || Boolean(editingSlug && list.find((c) => c.slug === editingSlug)?.isDatabaseBacked),
      };

      setList((prev) => {
        const nextList = editingSlug
          ? prev.map((c) => (c.slug === editingSlug ? nextItem : c))
          : [...prev, nextItem];
        saveLocalCategories(nextList);
        return nextList;
      });

      setNotice({
        tone: "success",
        text: editingSlug
          ? `Updated category "${trimmedName}" with ${finalImages.length} image(s).`
          : `Created category "${trimmedName}" with ${finalImages.length} image(s).`,
      });
      resetEditor();
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save category changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleCategoryVisibility = async (cat: ManagedCategoryItem) => {
    const nextActive = !cat.active;
    if (auth && cat._id) {
      try {
        await categoriesApi.update(cat._id, { isActive: nextActive });
      } catch (err) {
        setNotice({
          tone: "error",
          text: err instanceof Error ? err.message : `Could not update status for ${cat.name}.`,
        });
        return;
      }
    }
    setList((prev) => {
      const nextList = prev.map((item) => (item.slug === cat.slug ? { ...item, active: nextActive } : item));
      saveLocalCategories(nextList);
      return nextList;
    });
  };

  const handleDeleteCategory = async (cat: ManagedCategoryItem) => {
    setDeletingSlug(cat.slug);
    try {
      if (auth && cat._id) {
        await categoriesApi.remove(cat._id);
      }
      setList((prev) => {
        const nextList = prev.filter((item) => item.slug !== cat.slug);
        saveLocalCategories(nextList);
        return nextList;
      });
      if (editingSlug === cat.slug) resetEditor();
      setConfirmDeleteSlug(null);
      setNotice({ tone: "success", text: `Deleted category "${cat.name}".` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : `Could not delete "${cat.name}".`,
      });
    } finally {
      setDeletingSlug(null);
    }
  };

  const viewingCategory = useMemo(
    () => (viewingCategorySlug ? list.find((c) => c.slug === viewingCategorySlug) ?? null : null),
    [list, viewingCategorySlug],
  );

  const viewingCategoryProducts = useMemo(() => {
    if (!viewingCategory) return [];
    const catItems = productsBySlug.get(viewingCategory.slug) ?? [];
    const q = productModalSearch.trim().toLowerCase();
    if (!q) return catItems;
    return catItems.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.metal.toLowerCase().includes(q) ||
        p.huid.toLowerCase().includes(q),
    );
  }, [viewingCategory, productsBySlug, productModalSearch]);

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="Create & customize every category with titles, multi-image galleries, descriptions, and direct product actions"
        badge={`${list.length} categories`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetEditor();
                setEditorOpen(true);
                editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] transition-colors hover:bg-[#1E1E1E]"
            >
              + Create Category
            </button>
            <Link
              href={adminScopedHref("/products/new", auth?.user._id)}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary"
            >
              + Add Product
            </Link>
          </div>
        }
      />

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Categories" value={String(stats.total)} hint={`${stats.activeCount} active on storefront`} />
        <StatCard label="Category Photos" value={String(stats.totalPhotos)} hint="Across all category galleries" />
        <StatCard label="Linked Designs" value={String(stats.totalLinkedProducts)} hint="Available to view or add" />
        <StatCard
          label="Hidden Categories"
          value={String(stats.total - stats.activeCount)}
          hint="Saved drafts / internal"
        />
      </div>

      {/* Create / Edit Category Studio Builder */}
      <form
        ref={editorRef}
        onSubmit={handleSaveCategory}
        className="mt-5 overflow-hidden rounded-2xl border border-[#E5DEC9] bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] bg-[#FCFBF7] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 items-center rounded-full bg-[#0A0A0A] px-2.5 text-[10px] font-semibold tracking-wider text-[#D4AF37] uppercase">
                {editingSlug ? "Editing Category" : "Create Category"}
              </span>
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                {editingSlug ? `Edit "${name || editingSlug}"` : "Add New Jewellery Category"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#786D5E]">
              Set category title, slug, description, and upload multiple category gallery images.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editingSlug && (
              <button
                type="button"
                onClick={resetEditor}
                className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-1.5 text-xs font-medium text-[#786D5E] hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditorOpen((prev) => !prev)}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-1.5 text-xs font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
            >
              {editorOpen ? "Collapse" : "Expand Form"}
            </button>
          </div>
        </div>

        {editorOpen && (
          <div className="p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
              <label className="text-xs font-semibold text-[#4B4236] lg:col-span-5">
                Category Title *
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Diamond Solitaires, Bridal Mangalsutra..."
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>

              <label className="text-xs font-semibold text-[#4B4236] lg:col-span-4">
                URL Slug *
                <input
                  type="text"
                  required
                  disabled={Boolean(editingSlug)}
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. diamond-solitaires"
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white disabled:opacity-60"
                />
              </label>

              <label className="flex items-end lg:col-span-3">
                <span className="flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs font-semibold text-[#0A0A0A]">
                  <span>Storefront Visibility</span>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                </span>
              </label>

              <label className="text-xs font-semibold text-[#4B4236] sm:col-span-2 lg:col-span-12">
                Category Description *
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the craftsmanship, purity highlights, and occasion fit for this jewellery category..."
                  className="mt-1.5 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>
            </div>

            {/* Category Multi-Image Upload, URL Paste, Reorder & Preview */}
            <ProductImagesEditor
              images={images}
              presets={imageGalleryPresets}
              uploadError={uploadError}
              isUploading={isUploading}
              headingLabel="Category Images"
              helperText="Upload photos, drag & drop, or paste URLs. Image 1 acts as the primary category cover photo."
              primaryBadgeLabel="Cover"
              anglePrefix="Photo"
              onUploadFiles={handleUploadCategoryFiles}
              onChangeImages={setImages}
            />

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE9DA] pt-4">
              {editingSlug && (
                <Link
                  href={adminScopedHref(`/products/new?category=${editingSlug}`, auth?.user._id)}
                  className="mr-auto rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3.5 py-2 text-xs font-semibold text-[#7F5416] hover:bg-[#EFE6CE]"
                >
                  + Add Product in {name || editingSlug}
                </Link>
              )}
              <button
                type="submit"
                disabled={saving || isUploading}
                className="h-10 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? "Saving Category..."
                  : editingSlug
                    ? "Save Category Changes"
                    : "+ Create Category with Images"}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Filter Toolbar & Category Cards */}
      <section className="card mt-5">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <h2 className="card-title mr-auto">All Categories ({filteredList.length})</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, slug, description..."
            className="h-9 min-w-52 rounded-xl border border-line bg-canvas/50 px-3 text-xs outline-none focus:border-primary"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-9 rounded-xl border border-line bg-white px-3 text-xs outline-none focus:border-primary"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="hidden">Hidden Only</option>
          </select>
        </div>

        {filteredList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-canvas/40 py-10 text-center text-xs text-muted">
            No categories match your search criteria.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredList.map((cat) => {
              const catProducts = productsBySlug.get(cat.slug) ?? [];
              const displayCount = Math.max(catProducts.length, cat.backendProductCount ?? 0);
              const activeImgIdx = activeThumbBySlug[cat.slug] ?? 0;
              const coverSrc = cat.images[activeImgIdx] ?? cat.images[0] ?? "/P1.jpeg";

              return (
                <article
                  key={cat.slug}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DFCF] bg-white transition-shadow hover:shadow-md"
                >
                  {/* Cover Photo + Overlay Badges */}
                  <div className="relative aspect-[16/10] w-full bg-[#F7F4EC]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverSrc} alt={cat.name} className="h-full w-full object-cover" />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <Badge tone={cat.active ? "green" : "slate"}>{cat.active ? "Active" : "Hidden"}</Badge>
                      <span className="rounded-full bg-[#0A0A0A]/80 px-2.5 py-0.5 text-[10px] font-semibold text-[#D4AF37]">
                        {cat.images.length} {cat.images.length === 1 ? "photo" : "photos"}
                      </span>
                    </div>
                    <span className="absolute right-2.5 bottom-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A] shadow-2xs">
                      {displayCount} {displayCount === 1 ? "product" : "products"}
                    </span>
                  </div>

                  {/* Multi-Image Thumbnail Strip */}
                  {cat.images.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto border-b border-[#EFE9DA] bg-[#FCFBF7] px-3 py-2">
                      {cat.images.map((imgSrc, idx) => (
                        <button
                          key={`${cat.slug}-img-${idx}`}
                          type="button"
                          onClick={() => setActiveThumbBySlug((prev) => ({ ...prev, [cat.slug]: idx }))}
                          className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border transition-all ${
                            idx === activeImgIdx ? "border-[#D4AF37] ring-1 ring-[#D4AF37]/50" : "border-[#E5DEC9] opacity-75"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={imgSrc} alt={`${cat.name} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Title, Slug & Description */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[#0A0A0A]">{cat.name}</h3>
                        <p className="font-mono text-[11px] text-[#786D5E]">/{cat.slug}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditingCategory(cat)}
                        className="shrink-0 rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                      >
                        Edit / Images
                      </button>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#6A5F51]">
                      {cat.description || "No description provided yet."}
                    </p>

                    {/* Product Actions & Admin Controls */}
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#EFE9DA] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingCategorySlug(cat.slug);
                          setProductModalSearch("");
                        }}
                        className="flex-1 rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#F7F4EC]"
                      >
                        View Products ({displayCount})
                      </button>
                      <Link
                        href={adminScopedHref(`/products/new?category=${cat.slug}`, auth?.user._id)}
                        className="flex-1 rounded-xl bg-[#0A0A0A] px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#D4AF37] hover:bg-[#1E1E1E]"
                      >
                        + Add Product
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleCategoryVisibility(cat)}
                        className="rounded-xl border border-line px-2.5 py-1.5 text-[11px] font-medium text-muted hover:border-primary hover:text-ink"
                      >
                        {cat.active ? "Hide" : "Show"}
                      </button>
                      {confirmDeleteSlug === cat.slug ? (
                        <div className="flex w-full items-center justify-end gap-1.5 pt-1">
                          <span className="mr-auto text-[11px] text-rose-700">Delete category?</span>
                          <button
                            type="button"
                            disabled={deletingSlug === cat.slug}
                            onClick={() => void handleDeleteCategory(cat)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            {deletingSlug === cat.slug ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(null)}
                            className="rounded-lg border border-line px-2 py-1 text-[11px] text-muted"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        displayCount === 0 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(cat.slug)}
                            title="Delete empty category"
                            className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                          >
                            ✕
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Category Products Drawer / Modal */}
      {viewingCategory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Products in ${viewingCategory.name}`}
          onClick={() => setViewingCategorySlug(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9DA] bg-[#FCFBF7] px-5 py-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={viewingCategory.images[0] ?? "/P1.jpeg"}
                  alt={viewingCategory.name}
                  className="h-12 w-12 rounded-xl border border-[#E5DEC9] object-cover"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#0A0A0A]">{viewingCategory.name} Products</h3>
                    <Badge tone={viewingCategory.active ? "green" : "slate"}>
                      {viewingCategory.active ? "Active" : "Hidden"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#786D5E]">{viewingCategory.description}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={adminScopedHref(`/products/new?category=${viewingCategory.slug}`, auth?.user._id)}
                  className="rounded-xl bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#1E1E1E]"
                >
                  + Add Product in {viewingCategory.name}
                </Link>
                <Link
                  href={adminScopedHref(`/products?category=${viewingCategory.slug}`, auth?.user._id)}
                  className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                >
                  Open in Products Table
                </Link>
                <button
                  type="button"
                  onClick={() => setViewingCategorySlug(null)}
                  className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#786D5E] hover:text-[#0A0A0A]"
                >
                  Close ✕
                </button>
              </div>
            </div>

            {/* Search Filter */}
            <div className="flex items-center justify-between gap-3 border-b border-[#EFE9DA] px-5 py-3">
              <span className="text-xs font-medium text-[#786D5E]">
                Showing {viewingCategoryProducts.length} design(s) in{" "}
                <strong className="text-[#0A0A0A]">{viewingCategory.name}</strong>
              </span>
              <input
                type="search"
                value={productModalSearch}
                onChange={(e) => setProductModalSearch(e.target.value)}
                placeholder={`Filter ${viewingCategory.name} by name, SKU, metal...`}
                className="h-9 w-64 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Product List */}
            <div className="flex-1 overflow-y-auto p-5">
              {viewingCategoryProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E5DEC9] bg-[#FCFBF7] px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    No products found in {viewingCategory.name}
                  </p>
                  <p className="mt-1 text-xs text-[#786D5E]">
                    Add your first jewellery design under this category to display it on the storefront.
                  </p>
                  <Link
                    href={adminScopedHref(`/products/new?category=${viewingCategory.slug}`, auth?.user._id)}
                    className="mt-4 inline-flex rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Product to {viewingCategory.name}
                  </Link>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {viewingCategoryProducts.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7]/70 p-3 transition-colors hover:border-[#D4AF37]"
                    >
                      <Link
                        href={adminScopedHref(`/products/${product.id}`, auth?.user._id)}
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5DEC9] bg-white"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={product.images[0] ?? product.image ?? "/P1.jpeg"}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={adminScopedHref(`/products/${product.id}`, auth?.user._id)}
                          className="block truncate text-sm font-semibold text-[#0A0A0A] hover:text-[#9A6B16]"
                        >
                          {product.name}
                        </Link>
                        <p className="truncate font-mono text-[11px] text-[#786D5E]">
                          {product.sku} · {product.metal} ({product.netWeightGrams}g)
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-xs">
                          <span className="font-bold text-[#0A0A0A]">{formatPrice(product.price)}</span>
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
                          <span className="text-[11px] text-[#786D5E]">{product.stockQty} pcs</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <Link
                          href={adminScopedHref(`/products/${product.id}`, auth?.user._id)}
                          className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-center text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                        >
                          View
                        </Link>
                        <Link
                          href={adminScopedHref(`/products/${product.id}/edit`, auth?.user._id)}
                          className="rounded-lg bg-[#F7F4EC] px-2.5 py-1 text-center text-[11px] font-semibold text-[#7F5416] hover:bg-[#EFE6CE]"
                        >
                          Edit
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
