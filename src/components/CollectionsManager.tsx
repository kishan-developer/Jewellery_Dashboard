"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProductImagesEditor } from "@/components/product-builder/ProductImagesEditor";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import { collectionsApi, isAuthenticated, resolveMediaUrl, uploadsApi, useAuthSession } from "@/lib/apiClient";
import { formatPrice } from "@/lib/format";
import { adminScopedHref } from "@/lib/navigation";
import { imageGalleryPresets, type ManagedProduct, useManagedProducts } from "@/lib/productStore";

const LOCAL_COLLECTIONS_KEY = "dj-dashboard-collections-v1";

export type ManagedCollectionItem = {
  _id?: string;
  slug: string;
  name: string;
  description: string;
  images: string[];
  featured: boolean;
  active: boolean;
  backendProductCount?: number;
  isDatabaseBacked?: boolean;
};

const defaultCollections: ManagedCollectionItem[] = [
  {
    slug: "swarna",
    name: "Swarna",
    description: "Heirloom 22K gold pieces crafted for everyday grace and timeless bridal wear.",
    images: ["/Signature_Collections_3.jpeg"],
    featured: true,
    active: true,
  },
  {
    slug: "noor",
    name: "Noor",
    description: "Hand-worked filigree, delicate drops, and festive luminous gold silhouettes.",
    images: ["/Signature_Collections_4.jpeg"],
    featured: true,
    active: true,
  },
  {
    slug: "bridal-heritage",
    name: "Bridal Heritage",
    description: "Royal chokers, necklaces, and statement heirloom sets for wedding celebrations.",
    images: ["/C_4.jpeg"],
    featured: true,
    active: true,
  },
  {
    slug: "everyday-gold",
    name: "Everyday Gold",
    description: "Lightweight modern 18K & 22K rings, pendants, and daily-wear classics.",
    images: ["/P1.jpeg"],
    featured: false,
    active: true,
  },
  {
    slug: "festive-edition",
    name: "Festive Edition",
    description: "Curated festive releases accented with natural diamonds and gemstones.",
    images: ["/P2.jpeg"],
    featured: true,
    active: true,
  },
];

function loadSavedLocalCollections(): ManagedCollectionItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_COLLECTIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as ManagedCollectionItem[];
  } catch {
    return null;
  }
}

function saveLocalCollections(items: ManagedCollectionItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_COLLECTIONS_KEY, JSON.stringify(items));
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

export function CollectionsManager() {
  const auth = useAuthSession();
  const allProducts = useManagedProducts();
  const editorRef = useRef<HTMLFormElement | null>(null);

  const [list, setList] = useState<ManagedCollectionItem[]>(() => defaultCollections);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");

  // Create / Edit Collection form state
  const [editorOpen, setEditorOpen] = useState(true);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<string[]>(["/Signature_Collections_3.jpeg"]);
  const [isFeatured, setIsFeatured] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // View Products modal state
  const [viewingSlug, setViewingSlug] = useState<string | null>(null);
  const [productModalSearch, setProductModalSearch] = useState("");
  const [activeThumbBySlug, setActiveThumbBySlug] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const saved = loadSavedLocalCollections();
      if (saved && saved.length > 0) {
        setList(saved);
      }
      collectionsApi
        .list()
        .then((res) => {
          if (!active) return;
          const items = (res.items ?? res.data ?? []) as Record<string, unknown>[];
          if (items.length === 0) return;

          const fallbackBySlug = new Map(defaultCollections.map((c) => [c.slug, c]));
          const mapped: ManagedCollectionItem[] = items.map((c) => {
            const colSlug = String(c.slug ?? "").toLowerCase().trim();
            const fallback = fallbackBySlug.get(colSlug);
            const rawImages = Array.isArray(c.images)
              ? c.images.map((s) => resolveMediaUrl(String(s))).filter((s): s is string => Boolean(s))
              : [];
            const singleImage = typeof c.image === "string" && c.image.trim() ? resolveMediaUrl(c.image) : undefined;
            const resolvedImages =
              rawImages.length > 0
                ? rawImages
                : singleImage
                  ? [singleImage]
                  : fallback?.images ?? ["/Signature_Collections_3.jpeg"];

            return {
              _id: c._id ? String(c._id) : undefined,
              slug: colSlug,
              name: String(c.name ?? fallback?.name ?? colSlug),
              description: String(c.description ?? fallback?.description ?? "Curated hallmarked jewellery collection"),
              images: resolvedImages,
              featured: c.isFeatured !== false,
              active: c.isActive !== false,
              backendProductCount: Number(c.productCount ?? 0),
              isDatabaseBacked: true,
            };
          });
          setList(mapped);
          saveLocalCollections(mapped);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [auth]);

  const productsByCollectionKey = useMemo(() => {
    const map = new Map<string, ManagedProduct[]>();
    for (const p of allProducts) {
      const colName = String(p.collection || "").trim();
      if (!colName) continue;
      const key = slugify(colName);
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    return map;
  }, [allProducts]);

  const stats = useMemo(() => {
    const total = list.length;
    const activeCount = list.filter((c) => c.active).length;
    const featuredCount = list.filter((c) => c.featured).length;
    const totalPhotos = list.reduce((sum, c) => sum + c.images.length, 0);
    return { total, activeCount, featuredCount, totalPhotos };
  }, [list]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((col) => {
      const matchesSearch =
        !q ||
        col.name.toLowerCase().includes(q) ||
        col.slug.toLowerCase().includes(q) ||
        col.description.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" || (statusFilter === "active" && col.active) || (statusFilter === "hidden" && !col.active);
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
    setImages(["/Signature_Collections_3.jpeg"]);
    setIsFeatured(true);
    setIsActive(true);
    setUploadError(null);
  };

  const startEditingCollection = (col: ManagedCollectionItem) => {
    setEditorOpen(true);
    setEditingSlug(col.slug);
    setEditingId(col._id);
    setName(col.name);
    setSlug(col.slug);
    setSlugTouched(true);
    setDescription(col.description);
    setImages(col.images.length > 0 ? [...col.images] : ["/Signature_Collections_3.jpeg"]);
    setIsFeatured(col.featured);
    setIsActive(col.active);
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

  const handleUploadCollectionFiles = async (files: FileList) => {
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
            setUploadError("Please upload collection images smaller than 8 MB each.");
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

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const cleanedSlug = slugify(slug || trimmedName);
    if (!trimmedName || !cleanedSlug) {
      setNotice({ tone: "error", text: "Please provide a valid collection title and slug." });
      return;
    }

    if (!editingSlug && list.some((c) => c.slug === cleanedSlug)) {
      setNotice({ tone: "error", text: `Collection slug "${cleanedSlug}" already exists. Click Edit on it instead.` });
      return;
    }

    setSaving(true);
    setNotice(null);

    const cleanedImages = images.map((s) => s.trim()).filter(Boolean);
    const finalImages = cleanedImages.length > 0 ? cleanedImages : ["/Signature_Collections_3.jpeg"];
    const payload = {
      name: trimmedName,
      slug: cleanedSlug,
      description: description.trim() || "Curated BIS hallmarked jewellery collection",
      image: finalImages[0],
      images: finalImages,
      isFeatured,
      isActive,
    };

    try {
      let savedId = editingId;
      let isDb = false;

      if (auth) {
        if (editingId) {
          const updated = await collectionsApi.update(editingId, payload);
          savedId = String(updated._id ?? editingId);
          isDb = true;
        } else {
          const created = await collectionsApi.create(payload);
          savedId = String(created._id ?? "");
          isDb = true;
        }
      }

      const nextItem: ManagedCollectionItem = {
        _id: savedId,
        slug: cleanedSlug,
        name: trimmedName,
        description: payload.description,
        images: finalImages,
        featured: isFeatured,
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
        saveLocalCollections(nextList);
        return nextList;
      });

      setNotice({
        tone: "success",
        text: editingSlug
          ? `Updated collection "${trimmedName}" with ${finalImages.length} image(s).`
          : `Created collection "${trimmedName}" with ${finalImages.length} image(s).`,
      });
      resetEditor();
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save collection changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleCollectionVisibility = async (col: ManagedCollectionItem) => {
    const nextActive = !col.active;
    if (auth && col._id) {
      try {
        await collectionsApi.update(col._id, { isActive: nextActive });
      } catch (err) {
        setNotice({
          tone: "error",
          text: err instanceof Error ? err.message : `Could not update status for ${col.name}.`,
        });
        return;
      }
    }
    setList((prev) => {
      const nextList = prev.map((item) => (item.slug === col.slug ? { ...item, active: nextActive } : item));
      saveLocalCollections(nextList);
      return nextList;
    });
  };

  const handleDeleteCollection = async (col: ManagedCollectionItem) => {
    setDeletingSlug(col.slug);
    try {
      if (auth && col._id) {
        await collectionsApi.remove(col._id);
      }
      setList((prev) => {
        const nextList = prev.filter((item) => item.slug !== col.slug);
        saveLocalCollections(nextList);
        return nextList;
      });
      if (editingSlug === col.slug) resetEditor();
      setConfirmDeleteSlug(null);
      setNotice({ tone: "success", text: `Deleted collection "${col.name}".` });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : `Could not delete "${col.name}".`,
      });
    } finally {
      setDeletingSlug(null);
    }
  };

  const viewingCollection = useMemo(
    () => (viewingSlug ? list.find((c) => c.slug === viewingSlug) ?? null : null),
    [list, viewingSlug],
  );

  const viewingCollectionProducts = useMemo(() => {
    if (!viewingCollection) return [];
    const items = productsByCollectionKey.get(viewingCollection.slug) ?? [];
    const q = productModalSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.metal.toLowerCase().includes(q) ||
        p.huid.toLowerCase().includes(q),
    );
  }, [viewingCollection, productsByCollectionKey, productModalSearch]);

  return (
    <>
      <PageHeader
        title="Collections"
        subtitle="Create & manage curated editorial collections with images, descriptions, and linked jewellery designs"
        badge={`${list.length} collections`}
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
              + Create Collection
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
        <StatCard label="Total Collections" value={String(stats.total)} hint={`${stats.activeCount} active`} />
        <StatCard label="Featured on Store" value={String(stats.featuredCount)} hint="Highlighted collections" />
        <StatCard label="Collection Photos" value={String(stats.totalPhotos)} hint="Cover & gallery images" />
        <StatCard label="Hidden Collections" value={String(stats.total - stats.activeCount)} hint="Saved drafts" />
      </div>

      {/* Create / Edit Collection Studio Builder */}
      <form
        ref={editorRef}
        onSubmit={handleSaveCollection}
        className="mt-5 overflow-hidden rounded-2xl border border-[#E5DEC9] bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] bg-[#FCFBF7] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 items-center rounded-full bg-[#0A0A0A] px-2.5 text-[10px] font-semibold tracking-wider text-[#D4AF37] uppercase">
                {editingSlug ? "Editing Collection" : "Create Collection"}
              </span>
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                {editingSlug ? `Edit "${name || editingSlug}"` : "Add New Jewellery Collection"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#786D5E]">
              Set collection title, URL slug, editorial description, and upload cover/gallery images.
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
              <label className="text-xs font-semibold text-[#4B4236] lg:col-span-4">
                Collection Title *
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Royal Polki, Swarna..."
                  className="mt-1.5 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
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
                  placeholder="e.g. royal-polki"
                  className="mt-1.5 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white disabled:opacity-60"
                />
              </label>

              <label className="flex items-end lg:col-span-2">
                <span className="flex h-9 w-full cursor-pointer items-center justify-between rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-[11px] font-semibold text-[#0A0A0A]">
                  <span>Featured</span>
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0A0A0A]"
                  />
                </span>
              </label>

              <label className="flex items-end lg:col-span-2">
                <span className="flex h-9 w-full cursor-pointer items-center justify-between rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-[11px] font-semibold text-[#0A0A0A]">
                  <span>Active</span>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0A0A0A]"
                  />
                </span>
              </label>

              <label className="text-xs font-semibold text-[#4B4236] sm:col-span-2 lg:col-span-12">
                Collection Description *
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the inspiration, metal purity, and signature craftsmanship of this collection..."
                  className="mt-1.5 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 py-2 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>
            </div>

            <ProductImagesEditor
              images={images}
              presets={imageGalleryPresets}
              uploadError={uploadError}
              isUploading={isUploading}
              headingLabel="Collection Images"
              helperText="Upload photos, drag & drop, or paste URLs. Image 1 acts as the primary collection cover photo."
              primaryBadgeLabel="Cover"
              anglePrefix="Photo"
              onUploadFiles={handleUploadCollectionFiles}
              onChangeImages={setImages}
            />

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE9DA] pt-4">
              {editingSlug && (
                <Link
                  href={adminScopedHref(`/products/new?collection=${encodeURIComponent(name || editingSlug)}`, auth?.user._id)}
                  className="mr-auto rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3.5 py-2 text-xs font-semibold text-[#7F5416] hover:bg-[#EFE6CE]"
                >
                  + Add Product in {name || editingSlug}
                </Link>
              )}
              <button
                type="submit"
                disabled={saving || isUploading}
                className="h-9 rounded-xl bg-[#0A0A0A] px-5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? "Saving Collection..."
                  : editingSlug
                    ? "Save Collection Changes"
                    : "+ Create Collection with Images"}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Filter Toolbar & Collection Cards */}
      <section className="card mt-5">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <h2 className="card-title mr-auto">All Collections ({filteredList.length})</h2>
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
            No collections match your search criteria.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredList.map((col) => {
              const colProducts = productsByCollectionKey.get(col.slug) ?? [];
              const displayCount = Math.max(colProducts.length, col.backendProductCount ?? 0);
              const activeImgIdx = activeThumbBySlug[col.slug] ?? 0;
              const coverSrc = col.images[activeImgIdx] ?? col.images[0] ?? "/Signature_Collections_3.jpeg";

              return (
                <article
                  key={col.slug}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DFCF] bg-white transition-shadow hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] w-full bg-[#F7F4EC]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverSrc} alt={col.name} className="h-full w-full object-cover" />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <Badge tone={col.active ? "green" : "slate"}>{col.active ? "Active" : "Hidden"}</Badge>
                      {col.featured && <Badge tone="gold">Featured</Badge>}
                      <span className="rounded-full bg-[#0A0A0A]/80 px-2.5 py-0.5 text-[10px] font-semibold text-[#D4AF37]">
                        {col.images.length} {col.images.length === 1 ? "photo" : "photos"}
                      </span>
                    </div>
                    <span className="absolute right-2.5 bottom-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0A0A] shadow-2xs">
                      {displayCount} {displayCount === 1 ? "design" : "designs"}
                    </span>
                  </div>

                  {col.images.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto border-b border-[#EFE9DA] bg-[#FCFBF7] px-3 py-2">
                      {col.images.map((imgSrc, idx) => (
                        <button
                          key={`${col.slug}-img-${idx}`}
                          type="button"
                          onClick={() => setActiveThumbBySlug((prev) => ({ ...prev, [col.slug]: idx }))}
                          className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border transition-all ${
                            idx === activeImgIdx ? "border-[#D4AF37] ring-1 ring-[#D4AF37]/50" : "border-[#E5DEC9] opacity-75"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={imgSrc} alt={`${col.name} ${idx + 1}`} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[#0A0A0A]">{col.name}</h3>
                        <p className="font-mono text-[11px] text-[#786D5E]">/{col.slug}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditingCollection(col)}
                        className="shrink-0 rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                      >
                        Edit / Images
                      </button>
                    </div>

                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#6A5F51]">
                      {col.description || "No description provided yet."}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#EFE9DA] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingSlug(col.slug);
                          setProductModalSearch("");
                        }}
                        className="flex-1 rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#F7F4EC]"
                      >
                        View Designs ({displayCount})
                      </button>
                      <Link
                        href={adminScopedHref(`/products/new?collection=${encodeURIComponent(col.name)}`, auth?.user._id)}
                        className="flex-1 rounded-xl bg-[#0A0A0A] px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#D4AF37] hover:bg-[#1E1E1E]"
                      >
                        + Add Product
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleCollectionVisibility(col)}
                        className="rounded-xl border border-line px-2.5 py-1.5 text-[11px] font-medium text-muted hover:border-primary hover:text-ink"
                      >
                        {col.active ? "Hide" : "Show"}
                      </button>
                      {confirmDeleteSlug === col.slug ? (
                        <div className="flex w-full items-center justify-end gap-1.5 pt-1">
                          <span className="mr-auto text-[11px] text-rose-700">Delete collection?</span>
                          <button
                            type="button"
                            disabled={deletingSlug === col.slug}
                            onClick={() => void handleDeleteCollection(col)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            {deletingSlug === col.slug ? "Deleting..." : "Confirm"}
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
                            onClick={() => setConfirmDeleteSlug(col.slug)}
                            title="Delete empty collection"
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

      {/* Collection Designs Modal */}
      {viewingCollection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Designs in ${viewingCollection.name}`}
          onClick={() => setViewingSlug(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9DA] bg-[#FCFBF7] px-5 py-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={viewingCollection.images[0] ?? "/Signature_Collections_3.jpeg"}
                  alt={viewingCollection.name}
                  className="h-12 w-12 rounded-xl border border-[#E5DEC9] object-cover"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#0A0A0A]">{viewingCollection.name} Collection</h3>
                    <Badge tone={viewingCollection.active ? "green" : "slate"}>
                      {viewingCollection.active ? "Active" : "Hidden"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#786D5E]">{viewingCollection.description}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={adminScopedHref(`/products/new?collection=${encodeURIComponent(viewingCollection.name)}`, auth?.user._id)}
                  className="rounded-xl bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#1E1E1E]"
                >
                  + Add Product in {viewingCollection.name}
                </Link>
                <button
                  type="button"
                  onClick={() => setViewingSlug(null)}
                  className="rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#786D5E] hover:text-[#0A0A0A]"
                >
                  Close ✕
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-[#EFE9DA] px-5 py-3">
              <span className="text-xs font-medium text-[#786D5E]">
                Showing {viewingCollectionProducts.length} design(s) in{" "}
                <strong className="text-[#0A0A0A]">{viewingCollection.name}</strong>
              </span>
              <input
                type="search"
                value={productModalSearch}
                onChange={(e) => setProductModalSearch(e.target.value)}
                placeholder={`Filter ${viewingCollection.name} by name, SKU, metal...`}
                className="h-9 w-64 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {viewingCollectionProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E5DEC9] bg-[#FCFBF7] px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-[#0A0A0A]">
                    No products found in {viewingCollection.name}
                  </p>
                  <p className="mt-1 text-xs text-[#786D5E]">
                    Add your first jewellery design under this collection.
                  </p>
                  <Link
                    href={adminScopedHref(`/products/new?collection=${encodeURIComponent(viewingCollection.name)}`, auth?.user._id)}
                    className="mt-4 inline-flex rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Product to {viewingCollection.name}
                  </Link>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {viewingCollectionProducts.map((product) => (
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
