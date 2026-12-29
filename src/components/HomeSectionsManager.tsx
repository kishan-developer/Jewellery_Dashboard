"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BannerSlideTextAndCtas } from "@/components/BannerSlideTextAndCtas";
import { Badge, PageHeader, StatCard } from "@/components/ui";
import {
  type BannerSlide,
  bannersApi,
  categoriesApi,
  mapBannerSlide,
  resolveMediaUrl,
  settingsApi,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import { adminScopedHref } from "@/lib/navigation";
import { syncManagedProductsFromBackend, useManagedProducts } from "@/lib/productStore";
import fallbackBanners from "@store/data/banners.json";
import {
  defaultHomePageConfig,
  type HomePageConfig,
  type HomeSectionId,
  normalizeHomeConfig,
} from "@store/lib/homeConfig";
import { categories as fallbackStoreCategories } from "@store/lib/products";

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white";
const labelCls = "block text-[11px] font-semibold tracking-wider text-[#6A5F51] uppercase";

const GRADIENT_PRESETS = [
  { label: "Warm Parchment", value: "from-[#ebeae4] to-[#cfcdbf]" },
  { label: "Champagne Gold", value: "from-[#f3e7d3] to-[#e2cba4]" },
  { label: "Rose Velvet", value: "from-[#f5e7e2] to-[#e3c3b7]" },
  { label: "Antique Bronze", value: "from-[#e2cba4] to-[#8a6a39]" },
  { label: "Obsidian Espresso", value: "from-[#cfcdbf] to-[#6f675c]" },
];

type QuickCategory = {
  _id?: string;
  slug: string;
  name: string;
  image: string;
};

export function HomeSectionsManager() {
  const auth = useAuthSession();
  const managedProducts = useManagedProducts();
  const [config, setConfig] = useState<HomePageConfig>(() => defaultHomePageConfig);
  const [library, setLibrary] = useState<string[]>([]);
  const [heroSlides, setHeroSlides] = useState<BannerSlide[]>([]);
  const [liveCategories, setLiveCategories] = useState<QuickCategory[]>(() =>
    fallbackStoreCategories
      .filter((c, i, a) => a.findIndex((x) => x.slug === c.slug) === i)
      .map((c) => ({ slug: c.slug, name: c.name, image: c.image })),
  );
  const [viewMode, setViewMode] = useState<"sections" | "images">("sections");
  const [selectedId, setSelectedId] = useState<HomeSectionId>("hero");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [heroDirty, setHeroDirty] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsApi.getHomePage().catch(() => null),
      (auth ? bannersApi.listAll() : bannersApi.listPublic()).catch(() => null),
      categoriesApi.list().catch(() => null),
      auth ? uploadsApi.list().catch(() => null) : Promise.resolve(null),
      auth ? syncManagedProductsFromBackend().catch(() => null) : Promise.resolve(null),
    ])
      .then(([homeData, bannersData, catData, uploadData]) => {
        if (!active) return;

        const remoteHome = homeData?.homePage;
        if (remoteHome && typeof remoteHome === "object") {
          setConfig(normalizeHomeConfig(remoteHome));
        }

        const rawSlides = (bannersData?.items ?? bannersData?.slides ?? []) as Record<string, unknown>[];
        const loadedSlides =
          rawSlides.length > 0
            ? rawSlides.map((item, idx) => mapBannerSlide(item, idx))
            : (fallbackBanners as BannerSlide[]);
        setHeroSlides(loadedSlides);

        const uploadedUrls = (uploadData?.items ?? []).map((u) => resolveMediaUrl(u.url)).filter(Boolean);
        const slideUrls = loadedSlides
          .flatMap((s) => [s.image, s.mobileImage])
          .filter((v): v is string => Boolean(v));
        setLibrary(Array.from(new Set([...uploadedUrls, ...slideUrls])));

        const rawCats = ((catData as { items?: Record<string, unknown>[]; data?: Record<string, unknown>[] } | null)
          ?.items ??
          (catData as { data?: Record<string, unknown>[] } | null)?.data ??
          []) as Record<string, unknown>[];
        if (Array.isArray(rawCats) && rawCats.length > 0) {
          setLiveCategories(
            rawCats.map((c) => {
              const imgs = Array.isArray(c.images) ? c.images.map(String).filter(Boolean) : [];
              const img = imgs[0] || (typeof c.image === "string" && c.image) || "/P1.jpeg";
              return {
                _id: c._id ? String(c._id) : undefined,
                slug: String(c.slug ?? ""),
                name: String(c.name ?? ""),
                image: resolveMediaUrl(img),
              };
            }),
          );
        }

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

  const patchConfig = (updater: (prev: HomePageConfig) => HomePageConfig) => {
    setConfig((prev) => updater(prev));
    setDirty(true);
  };

  const moveSection = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= config.sections.length) return;
    patchConfig((prev) => {
      const next = [...prev.sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, sections: next };
    });
  };

  const toggleSection = (id: HomeSectionId) => {
    patchConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    }));
  };

  const uploadMedia = async (key: string, file: File, onUrl: (url: string) => void) => {
    if (!file.type.startsWith("image/")) {
      flashNotice("error", "Please select a JPG, PNG, or WEBP image file.");
      return;
    }
    if (!auth) {
      flashNotice("error", "Please sign in as Admin to upload images to Backend API.");
      return;
    }
    setUploadingKey(key);
    try {
      const res = await uploadsApi.uploadFile(file, "banners");
      const url = resolveMediaUrl(res.url);
      onUrl(url);
      setLibrary((prev) => (prev.includes(url) ? prev : [url, ...prev]));
    } catch (err) {
      flashNotice("error", err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingKey(null);
    }
  };

  const updateHeroSlide = (slideId: string, patch: Partial<BannerSlide>) => {
    setHeroSlides((prev) => prev.map((s) => (s.id === slideId ? { ...s, ...patch } : s)));
    setHeroDirty(true);
  };

  const updateCategoryImage = async (cat: QuickCategory, nextImage: string) => {
    setLiveCategories((prev) => prev.map((c) => (c.slug === cat.slug ? { ...c, image: nextImage } : c)));
    if (auth && cat._id) {
      try {
        await categoriesApi.update(cat._id, { image: nextImage, images: [nextImage] });
        flashNotice("success", `Updated ${cat.name} cover image.`);
      } catch (err) {
        flashNotice("error", err instanceof Error ? err.message : `Could not save ${cat.name} image.`);
      }
    } else {
      flashNotice("success", `Updated ${cat.name} preview image (sign in or edit in Categories to persist to DB).`);
    }
  };

  const handlePublish = async () => {
    if (!auth) {
      flashNotice("error", "Authentication required — please sign in at /login as Admin to save changes.");
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await settingsApi.updateHomePage(config);

      if (heroDirty && heroSlides.length > 0) {
        const bRes = await bannersApi.sync(heroSlides, "hero");
        const nextSlides = (bRes.items ?? []).map((item, idx) => mapBannerSlide(item, idx));
        if (nextSlides.length > 0) setHeroSlides(nextSlides);
        setHeroDirty(false);
      }

      setDirty(false);
      flashNotice("success", "All homepage sections & images published to Backend API! Reload the storefront to preview.");
    } catch (err) {
      flashNotice("error", err instanceof Error ? err.message : "Could not save homepage configuration.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setConfig(defaultHomePageConfig);
    setDirty(true);
    flashNotice("success", "Loaded default homepage layout. Click Save & Publish Homepage to apply.");
  };

  const enabledCount = config.sections.filter((s) => s.enabled).length;
  const selectedSection = config.sections.find((s) => s.id === selectedId) ?? config.sections[0];

  const renderImagePicker = (key: string, currentValue: string, onChange: (val: string) => void) => (
    <div className="flex flex-col gap-2 rounded-xl border border-[#E6DFCF] bg-white p-2.5 sm:flex-row sm:items-center">
      <div className="relative h-20 w-full shrink-0 overflow-hidden rounded-lg border border-[#E5DEC9] bg-[#F7F4EC] sm:w-28">
        {currentValue ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={currentValue} alt="Section media" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] font-medium text-[#786D5E]">
            No image
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap gap-1.5">
          <input
            type="text"
            value={currentValue}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/Banners/a5.jpeg or https://..."
            className="h-8 min-w-44 flex-1 rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
          />
          <label className="inline-flex h-8 cursor-pointer items-center rounded-lg bg-[#0A0A0A] px-3 text-[11px] font-semibold text-[#D4AF37] hover:opacity-90">
            {uploadingKey === key ? "Uploading..." : "Upload Photo"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadMedia(key, file, onChange);
                e.target.value = "";
              }}
            />
          </label>
          {currentValue && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="h-8 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-medium text-rose-700"
            >
              Clear
            </button>
          )}
        </div>
        {library.length > 0 && (
          <select
            value={library.includes(currentValue) ? currentValue : ""}
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
            className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FCFBF7] px-2 text-[11px] text-[#6A5F51]"
          >
            <option value="">Pick from Store Media Library ({library.length} assets)…</option>
            {library.map((imgPath) => (
              <option key={imgPath} value={imgPath}>
                {imgPath}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Home Page Studio"
        subtitle="Section-wise management of homepage layout, images, banners, promos, collections, stories & FAQs"
        badge={dirty || heroDirty ? "Unsaved changes" : "Synced"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-line bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("sections")}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  viewMode === "sections" ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                }`}
              >
                Section-Wise Editor
              </button>
              <button
                type="button"
                onClick={() => setViewMode("images")}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  viewMode === "images" ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                }`}
              >
                All Section Images
              </button>
            </div>
            <button
              type="button"
              onClick={handleResetDefault}
              className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-medium text-muted hover:border-primary hover:text-ink"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => void handlePublish()}
              className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Publishing..." : "Save & Publish Homepage"}
            </button>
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Sections" value={String(config.sections.length)} hint="Full homepage layout" />
        <StatCard label="Visible Sections" value={String(enabledCount)} hint={`${config.sections.length - enabledCount} hidden`} />
        <StatCard label="Hero & Campaign Slides" value={`${heroSlides.length} / ${config.campaignBanners.length}`} hint="Hero / Mid-page banners" />
        <StatCard label="FAQs & Stories" value={`${config.faqs.items.length} / ${config.testimonials.items.length}`} hint="Q&As / Customer reels" />
      </div>

      {loading ? (
        <div className="card mt-5 py-12 text-center text-sm text-muted">Loading homepage builder...</div>
      ) : viewMode === "images" ? (
        /* ================= ALL HOMEPAGE IMAGES BY SECTION ================= */
        <div className="mt-5 space-y-5">
          {/* 1. Hero Banner Images */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">Section 1 — Hero Banner Carousel Images ({heroSlides.length})</h2>
                <p className="text-xs text-[#786D5E]">Update hero images directly here or open Home Banners for headlines &amp; gradients</p>
              </div>
              <Link
                href={adminScopedHref("/home-banners", auth?.user)}
                className="rounded-xl border border-[#E5DEC9] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
              >
                Full Hero Studio →
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {heroSlides.map((slide, idx) => (
                <div key={slide.id} className="space-y-3 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0A0A0A]">
                    <span>Slide #{idx + 1}: {slide.title || slide.eyebrow}</span>
                    <Badge tone={slide.active ? "green" : "slate"}>{slide.active ? "Active" : "Hidden"}</Badge>
                  </div>
                  <div>
                    <span className={labelCls}>Laptop / Desktop Banner Image</span>
                    <div className="mt-1">
                      {renderImagePicker(`all-hero-desk-${slide.id}`, slide.image ?? "", (url) =>
                        updateHeroSlide(slide.id, { image: url || undefined }),
                      )}
                    </div>
                  </div>
                  <div>
                    <span className={labelCls}>Mobile Device Banner Image</span>
                    <div className="mt-1">
                      {renderImagePicker(`all-hero-mob-${slide.id}`, slide.mobileImage ?? "", (url) =>
                        updateHeroSlide(slide.id, { mobileImage: url || undefined }),
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Categories Images */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">Section 2 &amp; 3 — Category Strip &amp; Grid Images ({liveCategories.length})</h2>
                <p className="text-xs text-[#786D5E]">Used in Quick Category Strip, Shop by Category Grid &amp; View All thumbnails</p>
              </div>
              <Link
                href={adminScopedHref("/categories", auth?.user)}
                className="rounded-xl border border-[#E5DEC9] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
              >
                Manage Full Categories →
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {liveCategories.map((cat) => (
                <div key={cat.slug} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <p className="text-xs font-semibold text-[#0A0A0A]">{cat.name} <span className="font-mono text-[10px] text-[#786D5E]">/{cat.slug}</span></p>
                  {renderImagePicker(`all-cat-${cat.slug}`, cat.image, (url) => void updateCategoryImage(cat, url))}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Promo Cards & Product Row Banner Images */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
            <h2 className="mb-3 border-b border-[#EFE9DA] pb-3 text-sm font-bold text-[#0A0A0A]">
              Section 4–8 — Promo Cards, Bestsellers, Price Bands &amp; New Arrivals Images
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {config.promos.map((promo, idx) => (
                <div key={promo.id} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <p className="text-xs font-semibold text-[#0A0A0A]">Promo #{idx + 1}: {promo.title}</p>
                  {renderImagePicker(`all-promo-${idx}`, promo.image ?? "", (url) =>
                    patchConfig((prev) => ({
                      ...prev,
                      promos: prev.promos.map((p, i) => (i === idx ? { ...p, image: url } : p)),
                    })),
                  )}
                </div>
              ))}
              <div className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                <p className="text-xs font-semibold text-[#0A0A0A]">Bestsellers Optional Banner Image</p>
                {renderImagePicker("all-best-banner", config.bestsellers.bannerImage ?? "", (url) =>
                  patchConfig((prev) => ({ ...prev, bestsellers: { ...prev.bestsellers, bannerImage: url } })),
                )}
              </div>
              <div className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                <p className="text-xs font-semibold text-[#0A0A0A]">New Arrivals Optional Banner Image</p>
                {renderImagePicker("all-new-banner", config.newArrivals.bannerImage ?? "", (url) =>
                  patchConfig((prev) => ({ ...prev, newArrivals: { ...prev.newArrivals, bannerImage: url } })),
                )}
              </div>
              <div className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                <p className="text-xs font-semibold text-[#0A0A0A]">Shop by Price Section Background Image</p>
                {renderImagePicker("all-price-bg", config.shopByPrice.backgroundImage ?? "", (url) =>
                  patchConfig((prev) => ({ ...prev, shopByPrice: { ...prev.shopByPrice, backgroundImage: url } })),
                )}
              </div>
            </div>
          </section>

          {/* 4. Signature, Bridal & Campaign Banner Images */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
            <h2 className="mb-3 border-b border-[#EFE9DA] pb-3 text-sm font-bold text-[#0A0A0A]">
              Section 9 &amp; 10 — Signature Collections, Bridal Showcase &amp; Campaign Slides
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {config.featuredCollections.items.map((col, idx) => (
                <div key={col.id} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <p className="text-xs font-semibold text-[#0A0A0A]">Signature Collection #{idx + 1}</p>
                  {renderImagePicker(`all-fc-${idx}`, col.image, (url) =>
                    patchConfig((prev) => ({
                      ...prev,
                      featuredCollections: {
                        ...prev.featuredCollections,
                        items: prev.featuredCollections.items.map((c, i) => (i === idx ? { ...c, image: url } : c)),
                      },
                    })),
                  )}
                </div>
              ))}
              {config.bridalCollections.items.map((col, idx) => (
                <div key={col.id} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <p className="text-xs font-semibold text-[#0A0A0A]">Bridal Collection #{idx + 1}</p>
                  {renderImagePicker(`all-bc-${idx}`, col.image, (url) =>
                    patchConfig((prev) => ({
                      ...prev,
                      bridalCollections: {
                        ...prev.bridalCollections,
                        items: prev.bridalCollections.items.map((c, i) => (i === idx ? { ...c, image: url } : c)),
                      },
                    })),
                  )}
                </div>
              ))}
              {config.campaignBanners.map((slide, idx) => (
                <div key={slide.id} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3 md:col-span-2">
                  <p className="text-xs font-semibold text-[#0A0A0A]">Campaign Slide #{idx + 1}</p>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <span className={labelCls}>Laptop / Desktop Image</span>
                      <div className="mt-1">
                        {renderImagePicker(`all-camp-${idx}`, slide.image, (url) =>
                          patchConfig((prev) => ({
                            ...prev,
                            campaignBanners: prev.campaignBanners.map((s, i) => (i === idx ? { ...s, image: url } : s)),
                          })),
                        )}
                      </div>
                    </div>
                    <div>
                      <span className={labelCls}>Mobile Device Image (optional)</span>
                      <div className="mt-1">
                        {renderImagePicker(`all-camp-mob-${idx}`, slide.mobileImage ?? "", (url) =>
                          patchConfig((prev) => ({
                            ...prev,
                            campaignBanners: prev.campaignBanners.map((s, i) =>
                              i === idx ? { ...s, mobileImage: url || undefined } : s,
                            ),
                          })),
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. View All CTA & Advantages Images */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs">
            <h2 className="mb-3 border-b border-[#EFE9DA] pb-3 text-sm font-bold text-[#0A0A0A]">
              Section 12 &amp; 13 — View All Collection Banner &amp; Advantage Images
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                <p className="text-xs font-semibold text-[#0A0A0A]">View All Banner — Laptop / Desktop Image</p>
                {renderImagePicker("all-viewall-bg", config.viewAllCta.backgroundImage, (url) =>
                  patchConfig((prev) => ({ ...prev, viewAllCta: { ...prev.viewAllCta, backgroundImage: url } })),
                )}
              </div>
              <div className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                <p className="text-xs font-semibold text-[#0A0A0A]">View All Banner — Mobile Device Image (optional)</p>
                {renderImagePicker("all-viewall-mob-bg", config.viewAllCta.mobileBackgroundImage ?? "", (url) =>
                  patchConfig((prev) => ({
                    ...prev,
                    viewAllCta: { ...prev.viewAllCta, mobileBackgroundImage: url || undefined },
                  })),
                )}
              </div>
              {config.advantages.items.map((adv, idx) => (
                <div key={`${adv.title}-${idx}`} className="space-y-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                  <p className="text-xs font-semibold text-[#0A0A0A]">Advantage Tile #{idx + 1}: {adv.title}</p>
                  {renderImagePicker(`all-adv-${idx}`, adv.image ?? "", (url) =>
                    patchConfig((prev) => ({
                      ...prev,
                      advantages: {
                        ...prev.advantages,
                        items: prev.advantages.items.map((a, i) => (i === idx ? { ...a, image: url } : a)),
                      },
                    })),
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        /* ================= SECTION-BY-SECTION STUDIO ================= */
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-12">
          {/* LEFT: Section Order & Visibility */}
          <aside className="rounded-2xl border border-[#E5DEC9] bg-white p-4 shadow-xs lg:col-span-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#EFE9DA] pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">Section Order &amp; Visibility</h2>
                <p className="text-[11px] text-[#786D5E]">Click any section to edit text, layout &amp; section images</p>
              </div>
            </div>

            <div className="space-y-2">
              {config.sections.map((sec, idx) => {
                const active = sec.id === selectedSection.id;
                return (
                  <div
                    key={sec.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-all ${
                      active
                        ? "border-[#D4AF37] bg-[#F7F4EC] ring-1 ring-[#D4AF37]/40"
                        : "border-[#E6DFCF] bg-[#FCFBF7] hover:border-[#D4AF37]/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(sec.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0A0A0A] text-[10px] font-bold text-[#D4AF37]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#0A0A0A]">{sec.label}</p>
                        <p className="font-mono text-[10px] text-[#786D5E]">{sec.id}</p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        title="Move up"
                        className="rounded border border-[#E5DEC9] bg-white px-1.5 py-0.5 text-[11px] text-[#6A5F51] disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === config.sections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        title="Move down"
                        className="rounded border border-[#E5DEC9] bg-white px-1.5 py-0.5 text-[11px] text-[#6A5F51] disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSection(sec.id)}
                        className={`rounded-lg px-2 py-1 text-[10px] font-semibold uppercase ${
                          sec.enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {sec.enabled ? "Visible" : "Hidden"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* RIGHT: Active Section Editor */}
          <section className="rounded-2xl border border-[#E5DEC9] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={selectedSection.enabled ? "green" : "slate"}>
                    {selectedSection.enabled ? "Visible" : "Hidden"}
                  </Badge>
                  <h2 className="text-base font-bold text-[#0A0A0A]">{selectedSection.label}</h2>
                </div>
                <p className="mt-0.5 text-xs text-[#786D5E]">Section ID: {selectedSection.id}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleSection(selectedSection.id)}
                className="rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
              >
                {selectedSection.enabled ? "Hide Section" : "Show Section"}
              </button>
            </div>

            {selectedSection.id === "hero" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
                  <p className="text-xs text-[#4B4236]">
                    Update hero banner images for <strong>Laptop/Desktop</strong> and <strong>Mobile</strong> inline below, or open{" "}
                    <Link
                      href={adminScopedHref("/home-banners", auth?.user)}
                      className="font-semibold text-[#7F5416] underline"
                    >
                      Home Banners Studio
                    </Link>{" "}
                    for live device preview &amp; ordering.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHeroSlides((prev) => [
                          ...prev,
                          {
                            id: `banner-${Date.now()}`,
                            eyebrow: "Featured Collection",
                            title: "New Festive Gold Banner",
                            text: "Handcrafted BIS hallmarked jewellery for every celebration.",
                            cta: "Explore collection",
                            href: "/products",
                            ctas: [{ label: "Explore collection", href: "/products" }],
                            showTextOverlay: false,
                            background: "from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]",
                            image: library[0] ?? "/Banners/Banner_1.jpeg",
                            active: true,
                          },
                        ]);
                        setHeroDirty(true);
                      }}
                      className="rounded-xl border border-[#D4AF37] bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#7F5416]"
                    >
                      + Add Hero Banner
                    </button>
                    <Link
                      href={adminScopedHref("/home-banners", auth?.user)}
                      className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                    >
                      Open Hero Studio →
                    </Link>
                  </div>
                </div>

                {heroSlides.map((slide, idx) => (
                  <div key={slide.id} className="space-y-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#0A0A0A]">
                      <span>Hero Slide #{idx + 1}: {slide.title || slide.eyebrow}</span>
                      <div className="flex items-center gap-2">
                        <Badge tone={slide.active ? "green" : "slate"}>{slide.active ? "Active" : "Hidden"}</Badge>
                        <button
                          type="button"
                          onClick={() => updateHeroSlide(slide.id, { active: !slide.active })}
                          className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-0.5 text-[11px] font-medium"
                        >
                          {slide.active ? "Hide" : "Show"}
                        </button>
                      </div>
                    </div>
                    <BannerSlideTextAndCtas
                      slide={slide}
                      onChange={(patch) => updateHeroSlide(slide.id, patch)}
                    />
                    <div>
                      <span className={labelCls}>1. Laptop / Desktop Banner Image (1600 × 708 px)</span>
                      <div className="mt-1">
                        {renderImagePicker(`hero-inline-desk-${slide.id}`, slide.image ?? "", (url) =>
                          updateHeroSlide(slide.id, { image: url || undefined }),
                        )}
                      </div>
                    </div>
                    <div>
                      <span className={labelCls}>2. Mobile Device Banner Image (800 × 1000 px, optional)</span>
                      <div className="mt-1">
                        {renderImagePicker(`hero-inline-mob-${slide.id}`, slide.mobileImage ?? "", (url) =>
                          updateHeroSlide(slide.id, { mobileImage: url || undefined }),
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "quick_links" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
                  <p className="text-xs text-[#4B4236]">
                    Update category circle photos right here, or edit titles &amp; multi-image galleries in Categories.
                  </p>
                  <Link
                    href={adminScopedHref("/categories", auth?.user)}
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    Full Category Manager →
                  </Link>
                </div>
                {liveCategories.map((cat) => (
                  <div key={cat.slug} className="space-y-2 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
                    <p className="text-xs font-bold text-[#0A0A0A]">{cat.name} <span className="font-mono text-[10px] text-[#786D5E]">/{cat.slug}</span></p>
                    {renderImagePicker(`quick-cat-${cat.slug}`, cat.image, (url) => void updateCategoryImage(cat, url))}
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "shop_by_category" && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelCls}>
                    Section Heading Title
                    <input
                      type="text"
                      value={config.shopByCategory.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByCategory: { ...prev.shopByCategory, title: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Desktop Columns
                    <select
                      value={config.shopByCategory.columns}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByCategory: {
                            ...prev.shopByCategory,
                            columns: Number(e.target.value) as 2 | 3 | 4,
                          },
                        }))
                      }
                      className={inputCls}
                    >
                      <option value={2}>2 Columns</option>
                      <option value={3}>3 Columns</option>
                      <option value={4}>4 Columns</option>
                    </select>
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>
                    Subtitle
                    <input
                      type="text"
                      value={config.shopByCategory.subtitle}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByCategory: { ...prev.shopByCategory, subtitle: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                </div>

                <div className="border-t border-[#EFE9DA] pt-3">
                  <p className="mb-2 text-xs font-bold text-[#0A0A0A]">Category Card Cover Photos</p>
                  <div className="space-y-3">
                    {liveCategories.map((cat) => (
                      <div key={cat.slug} className="space-y-1.5 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                        <p className="text-xs font-semibold text-[#0A0A0A]">{cat.name}</p>
                        {renderImagePicker(`grid-cat-${cat.slug}`, cat.image, (url) => void updateCategoryImage(cat, url))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {selectedSection.id === "promos" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[#786D5E]">Edit promo banner tiles &amp; custom card photos ({config.promos.length})</p>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        promos: [
                          ...prev.promos,
                          {
                            id: `promo-${Date.now()}`,
                            eyebrow: "New Offer",
                            title: "Handcrafted Festive Gold",
                            href: "/products",
                            background: GRADIENT_PRESETS[0].value,
                            image: "",
                            enabled: true,
                          },
                        ],
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Promo Card
                  </button>
                </div>

                {config.promos.map((promo, idx) => (
                  <div key={promo.id} className="space-y-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0A0A0A]">Promo Card #{idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-medium">
                          <input
                            type="checkbox"
                            checked={promo.enabled !== false}
                            onChange={(e) =>
                              patchConfig((prev) => ({
                                ...prev,
                                promos: prev.promos.map((p, i) => (i === idx ? { ...p, enabled: e.target.checked } : p)),
                              }))
                            }
                          />
                          Enabled
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelCls}>
                        Eyebrow
                        <input
                          type="text"
                          value={promo.eyebrow}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.map((p, i) => (i === idx ? { ...p, eyebrow: e.target.value } : p)),
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={labelCls}>
                        Title
                        <input
                          type="text"
                          value={promo.title}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.map((p, i) => (i === idx ? { ...p, title: e.target.value } : p)),
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={labelCls}>
                        Destination Link
                        <input
                          type="text"
                          value={promo.href}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.map((p, i) => (i === idx ? { ...p, href: e.target.value } : p)),
                            }))
                          }
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </label>
                      <label className={labelCls}>
                        Background Gradient
                        <select
                          value={promo.background}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.map((p, i) => (i === idx ? { ...p, background: e.target.value } : p)),
                            }))
                          }
                          className={inputCls}
                        >
                          {GRADIENT_PRESETS.map((g) => (
                            <option key={g.value} value={g.value}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="sm:col-span-2">
                        <span className={labelCls}>Card Photo (replaces default icon when set)</span>
                        <div className="mt-1">
                          {renderImagePicker(`promo-${idx}`, promo.image ?? "", (url) =>
                            patchConfig((prev) => ({
                              ...prev,
                              promos: prev.promos.map((p, i) => (i === idx ? { ...p, image: url } : p)),
                            })),
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(selectedSection.id === "featured_collections" || selectedSection.id === "bridal_collections") && (() => {
              const key = selectedSection.id === "featured_collections" ? "featuredCollections" : "bridalCollections";
              const groupData = config[key];
              return (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelCls}>
                      Eyebrow
                      <input
                        type="text"
                        value={groupData.eyebrow}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], eyebrow: e.target.value },
                          }))
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className={labelCls}>
                      Heading Title
                      <input
                        type="text"
                        value={groupData.title}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], title: e.target.value },
                          }))
                        }
                        className={inputCls}
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-semibold text-[#0A0A0A]">
                      Collection Spotlight Cards ({groupData.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        patchConfig((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            items: [
                              ...prev[key].items,
                              {
                                id: `col-${Date.now()}`,
                                name: "",
                                tagline: "Timeless handcrafted gold silhouettes.",
                                href: "/products",
                                image: library[0] ?? "/Signature_Collections_3.jpeg",
                                productSlugs: [],
                              },
                            ],
                          },
                        }))
                      }
                      className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                    >
                      + Add Card
                    </button>
                  </div>

                  {groupData.items.map((item, idx) => (
                    <div key={item.id} className="space-y-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0A0A0A]">Card #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchConfig((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], items: prev[key].items.filter((_, i) => i !== idx) },
                            }))
                          }
                          className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelCls}>
                          Collection Name (optional)
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              patchConfig((prev) => ({
                                ...prev,
                                [key]: {
                                  ...prev[key],
                                  items: prev[key].items.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                                },
                              }))
                            }
                            className={inputCls}
                          />
                        </label>
                        <label className={labelCls}>
                          Destination URL
                          <input
                            type="text"
                            value={item.href}
                            onChange={(e) =>
                              patchConfig((prev) => ({
                                ...prev,
                                [key]: {
                                  ...prev[key],
                                  items: prev[key].items.map((c, i) => (i === idx ? { ...c, href: e.target.value } : c)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono text-xs`}
                          />
                        </label>
                        <label className={`${labelCls} sm:col-span-2`}>
                          Tagline
                          <input
                            type="text"
                            value={item.tagline}
                            onChange={(e) =>
                              patchConfig((prev) => ({
                                ...prev,
                                [key]: {
                                  ...prev[key],
                                  items: prev[key].items.map((c, i) =>
                                    i === idx ? { ...c, tagline: e.target.value } : c,
                                  ),
                                },
                              }))
                            }
                            className={inputCls}
                          />
                        </label>
                        <div className="sm:col-span-2">
                          <span className={labelCls}>Section Cover Image</span>
                          <div className="mt-1">
                            {renderImagePicker(`${key}-${idx}`, item.image, (url) =>
                              patchConfig((prev) => ({
                                ...prev,
                                [key]: {
                                  ...prev[key],
                                  items: prev[key].items.map((c, i) => (i === idx ? { ...c, image: url } : c)),
                                },
                              })),
                            )}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <span className={labelCls}>
                            Featured Products ({item.productSlugs.length} selected)
                          </span>
                          {item.productSlugs.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {item.productSlugs.map((prodSlug) => {
                                const matched = managedProducts.find((p) => p.slug === prodSlug);
                                return (
                                  <span
                                    key={prodSlug}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-white px-2.5 py-1 text-xs font-medium text-[#0A0A0A]"
                                  >
                                    {matched?.images[0] && (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={matched.images[0]}
                                        alt=""
                                        className="h-4 w-4 rounded object-cover"
                                      />
                                    )}
                                    <span>{matched ? matched.name : prodSlug}</span>
                                    <button
                                      type="button"
                                      aria-label={`Remove ${matched ? matched.name : prodSlug}`}
                                      onClick={() =>
                                        patchConfig((prev) => ({
                                          ...prev,
                                          [key]: {
                                            ...prev[key],
                                            items: prev[key].items.map((c, i) =>
                                              i === idx
                                                ? { ...c, productSlugs: c.productSlugs.filter((s) => s !== prodSlug) }
                                                : c,
                                            ),
                                          },
                                        }))
                                      }
                                      className="ml-0.5 text-rose-600 hover:text-rose-800"
                                    >
                                      ✕
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          <select
                            value=""
                            onChange={(e) => {
                              const pickedSlug = e.target.value;
                              if (!pickedSlug || item.productSlugs.includes(pickedSlug)) return;
                              patchConfig((prev) => ({
                                ...prev,
                                [key]: {
                                  ...prev[key],
                                  items: prev[key].items.map((c, i) =>
                                    i === idx ? { ...c, productSlugs: [...c.productSlugs, pickedSlug] } : c,
                                  ),
                                },
                              }));
                            }}
                            className={inputCls}
                          >
                            <option value="">+ Select product to feature in this collection…</option>
                            {managedProducts
                              .filter((p) => !item.productSlugs.includes(p.slug))
                              .map((p) => (
                                <option key={p.id} value={p.slug}>
                                  {p.name} ({p.metal} · {p.category})
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {(selectedSection.id === "bestsellers" || selectedSection.id === "new_arrivals") && (() => {
              const key = selectedSection.id === "bestsellers" ? "bestsellers" : "newArrivals";
              const row = config[key];
              return (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelCls}>
                    Section Title
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({ ...prev, [key]: { ...prev[key], title: e.target.value } }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Max Products Shown
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={row.limit}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], limit: Math.max(1, Number(e.target.value) || 4) },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Subtitle
                    <input
                      type="text"
                      value={row.subtitle}
                      onChange={(e) =>
                        patchConfig((prev) => ({ ...prev, [key]: { ...prev[key], subtitle: e.target.value } }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    &ldquo;View All&rdquo; Link
                    <input
                      type="text"
                      value={row.href}
                      onChange={(e) =>
                        patchConfig((prev) => ({ ...prev, [key]: { ...prev[key], href: e.target.value } }))
                      }
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <span className={labelCls}>Optional Section Header Banner Image</span>
                    <div className="mt-1">
                      {renderImagePicker(`${key}-banner`, row.bannerImage ?? "", (url) =>
                        patchConfig((prev) => ({ ...prev, [key]: { ...prev[key], bannerImage: url } })),
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {selectedSection.id === "shop_by_price" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>
                    Heading Title
                    <input
                      type="text"
                      value={config.shopByPrice.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByPrice: { ...prev.shopByPrice, title: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Subtitle
                    <input
                      type="text"
                      value={config.shopByPrice.subtitle}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByPrice: { ...prev.shopByPrice, subtitle: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <span className={labelCls}>Optional Section Background Image</span>
                    <div className="mt-1">
                      {renderImagePicker("price-bg", config.shopByPrice.backgroundImage ?? "", (url) =>
                        patchConfig((prev) => ({
                          ...prev,
                          shopByPrice: { ...prev.shopByPrice, backgroundImage: url },
                        })),
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-semibold text-[#0A0A0A]">
                    Price Bands ({config.shopByPrice.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        shopByPrice: {
                          ...prev.shopByPrice,
                          items: [...prev.shopByPrice.items, { label: "Under ₹50,000", href: "/products?max=50000" }],
                        },
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Price Band
                  </button>
                </div>

                {config.shopByPrice.items.map((band, idx) => (
                  <div key={idx} className="grid items-end gap-2 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3 sm:grid-cols-12">
                    <label className={`${labelCls} sm:col-span-5`}>
                      Label
                      <input
                        type="text"
                        value={band.label}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            shopByPrice: {
                              ...prev.shopByPrice,
                              items: prev.shopByPrice.items.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b)),
                            },
                          }))
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className={`${labelCls} sm:col-span-5`}>
                      Link URL
                      <input
                        type="text"
                        value={band.href}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            shopByPrice: {
                              ...prev.shopByPrice,
                              items: prev.shopByPrice.items.map((b, i) => (i === idx ? { ...b, href: e.target.value } : b)),
                            },
                          }))
                        }
                        className={`${inputCls} font-mono text-xs`}
                      />
                    </label>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig((prev) => ({
                            ...prev,
                            shopByPrice: {
                              ...prev.shopByPrice,
                              items: prev.shopByPrice.items.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="h-9 w-full rounded-xl bg-rose-50 text-xs font-semibold text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "campaign_banners" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#786D5E]">Mid-page Campaign Slider ({config.campaignBanners.length} slides)</span>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        campaignBanners: [
                          ...prev.campaignBanners,
                          {
                            id: `campaign-${Date.now()}`,
                            href: "/products",
                            image: library[0] ?? "/Banners/a5.jpeg",
                            alt: "New campaign banner",
                          },
                        ],
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Campaign Slide
                  </button>
                </div>

                {config.campaignBanners.map((slide, idx) => (
                  <div key={slide.id} className="space-y-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0A0A0A]">Slide #{idx + 1}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            patchConfig((prev) => {
                              const next = [...prev.campaignBanners];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return { ...prev, campaignBanners: next };
                            })
                          }
                          className="rounded border border-[#E5DEC9] bg-white px-2 py-0.5 text-xs disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.campaignBanners.length - 1}
                          onClick={() =>
                            patchConfig((prev) => {
                              const next = [...prev.campaignBanners];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              return { ...prev, campaignBanners: next };
                            })
                          }
                          className="rounded border border-[#E5DEC9] bg-white px-2 py-0.5 text-xs disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchConfig((prev) => ({
                              ...prev,
                              campaignBanners: prev.campaignBanners.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelCls}>
                        Destination URL
                        <input
                          type="text"
                          value={slide.href}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              campaignBanners: prev.campaignBanners.map((s, i) =>
                                i === idx ? { ...s, href: e.target.value } : s,
                              ),
                            }))
                          }
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </label>
                      <label className={labelCls}>
                        Alt Text
                        <input
                          type="text"
                          value={slide.alt}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              campaignBanners: prev.campaignBanners.map((s, i) =>
                                i === idx ? { ...s, alt: e.target.value } : s,
                              ),
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <span className={labelCls}>1. Laptop / Desktop Slide Image</span>
                        <div className="mt-1">
                          {renderImagePicker(`campaign-${idx}`, slide.image, (url) =>
                            patchConfig((prev) => ({
                              ...prev,
                              campaignBanners: prev.campaignBanners.map((s, i) =>
                                i === idx ? { ...s, image: url } : s,
                              ),
                            })),
                          )}
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <span className={labelCls}>2. Mobile Device Slide Image (optional)</span>
                        <div className="mt-1">
                          {renderImagePicker(`campaign-mob-${idx}`, slide.mobileImage ?? "", (url) =>
                            patchConfig((prev) => ({
                              ...prev,
                              campaignBanners: prev.campaignBanners.map((s, i) =>
                                i === idx ? { ...s, mobileImage: url || undefined } : s,
                              ),
                            })),
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "testimonials" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>
                    Heading Title
                    <input
                      type="text"
                      value={config.testimonials.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          testimonials: { ...prev.testimonials, title: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Subtitle
                    <input
                      type="text"
                      value={config.testimonials.subtitle}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          testimonials: { ...prev.testimonials, subtitle: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-semibold text-[#0A0A0A]">
                    Customer Story Reels ({config.testimonials.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        testimonials: {
                          ...prev.testimonials,
                          items: [
                            ...prev.testimonials.items,
                            {
                              id: `t-${Date.now()}`,
                              name: "Customer Name",
                              location: "Lucknow",
                              quote: "Beautiful finishing and certified hallmark quality.",
                              productSlug: "aria-classic-gold-band",
                              rating: 5,
                              video: null,
                              poster: null,
                              background: GRADIENT_PRESETS[3].value,
                            },
                          ],
                        },
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Story
                  </button>
                </div>

                {config.testimonials.items.map((item, idx) => (
                  <div key={item.id} className="space-y-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0A0A0A]">Story #{idx + 1} — {item.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig((prev) => ({
                            ...prev,
                            testimonials: {
                              ...prev.testimonials,
                              items: prev.testimonials.items.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className={labelCls}>
                        Name
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, name: e.target.value } : t,
                                ),
                              },
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={labelCls}>
                        City
                        <input
                          type="text"
                          value={item.location}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, location: e.target.value } : t,
                                ),
                              },
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={labelCls}>
                        Linked Product
                        <select
                          value={item.productSlug}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, productSlug: e.target.value } : t,
                                ),
                              },
                            }))
                          }
                          className={inputCls}
                        >
                          <option value="">Select linked product…</option>
                          {item.productSlug && !managedProducts.some((p) => p.slug === item.productSlug) && (
                            <option value={item.productSlug}>{item.productSlug}</option>
                          )}
                          {managedProducts.map((p) => (
                            <option key={p.id} value={p.slug}>
                              {p.name} ({p.category})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={`${labelCls} sm:col-span-2`}>
                        Quote
                        <input
                          type="text"
                          value={item.quote}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, quote: e.target.value } : t,
                                ),
                              },
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={labelCls}>
                        Video Path / URL
                        <input
                          type="text"
                          value={item.video ?? ""}
                          placeholder="/v1.mp4"
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, video: e.target.value.trim() || null } : t,
                                ),
                              },
                            }))
                          }
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </label>
                      <div className="sm:col-span-3">
                        <span className={labelCls}>Poster / Thumbnail Image</span>
                        <div className="mt-1">
                          {renderImagePicker(`testi-poster-${idx}`, item.poster ?? "", (url) =>
                            patchConfig((prev) => ({
                              ...prev,
                              testimonials: {
                                ...prev.testimonials,
                                items: prev.testimonials.items.map((t, i) =>
                                  i === idx ? { ...t, poster: url || null } : t,
                                ),
                              },
                            })),
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "view_all_cta" && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelCls}>
                    Eyebrow (blank = live counts)
                    <input
                      type="text"
                      value={config.viewAllCta.eyebrow}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, eyebrow: e.target.value },
                        }))
                      }
                      placeholder="Leave empty to show dynamic design & category counts"
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Heading Title
                    <input
                      type="text"
                      value={config.viewAllCta.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, title: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Button Text
                    <input
                      type="text"
                      value={config.viewAllCta.ctaLabel}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, ctaLabel: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Button Link
                    <input
                      type="text"
                      value={config.viewAllCta.href}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, href: e.target.value },
                        }))
                      }
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>
                    Description
                    <input
                      type="text"
                      value={config.viewAllCta.description}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, description: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <span className={labelCls}>1. Laptop / Desktop Background Image</span>
                    <div className="mt-1">
                      {renderImagePicker("view-all-bg", config.viewAllCta.backgroundImage, (url) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, backgroundImage: url },
                        })),
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className={labelCls}>2. Mobile Device Background Image (optional)</span>
                    <div className="mt-1">
                      {renderImagePicker("view-all-mob-bg", config.viewAllCta.mobileBackgroundImage ?? "", (url) =>
                        patchConfig((prev) => ({
                          ...prev,
                          viewAllCta: { ...prev.viewAllCta, mobileBackgroundImage: url || undefined },
                        })),
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#EFE9DA] pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <span className={labelCls}>4 Right-Side Showcase Photos (optional override)</span>
                      <p className="text-[11px] text-[#786D5E]">Leave empty to auto-use first 4 category cover images</p>
                    </div>
                    {(config.viewAllCta.showcaseImages?.length ?? 0) < 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig((prev) => ({
                            ...prev,
                            viewAllCta: {
                              ...prev.viewAllCta,
                              showcaseImages: [
                                ...(prev.viewAllCta.showcaseImages ?? []),
                                library[0] ?? "/P1.jpeg",
                              ],
                            },
                          }))
                        }
                        className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                      >
                        + Add Showcase Photo
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {(config.viewAllCta.showcaseImages ?? []).map((imgSrc, idx) => (
                      <div key={idx} className="space-y-1.5 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-2.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#0A0A0A]">
                          <span>Showcase Tile #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              patchConfig((prev) => ({
                                ...prev,
                                viewAllCta: {
                                  ...prev.viewAllCta,
                                  showcaseImages: (prev.viewAllCta.showcaseImages ?? []).filter((_, i) => i !== idx),
                                },
                              }))
                            }
                            className="text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                        {renderImagePicker(`cta-tile-${idx}`, imgSrc, (url) =>
                          patchConfig((prev) => ({
                            ...prev,
                            viewAllCta: {
                              ...prev.viewAllCta,
                              showcaseImages: (prev.viewAllCta.showcaseImages ?? []).map((s, i) =>
                                i === idx ? url : s,
                              ),
                            },
                          })),
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {selectedSection.id === "advantages" && (
              <div className="space-y-4">
                <label className={labelCls}>
                  Section Title
                  <input
                    type="text"
                    value={config.advantages.title}
                    onChange={(e) =>
                      patchConfig((prev) => ({
                        ...prev,
                        advantages: { ...prev.advantages, title: e.target.value },
                      }))
                    }
                    className={inputCls}
                  />
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-[#0A0A0A]">
                    Advantage Tiles ({config.advantages.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        advantages: {
                          ...prev.advantages,
                          items: [
                            ...prev.advantages.items,
                            { title: "Lifetime Buyback", text: "100% transparent gold exchange value.", image: "" },
                          ],
                        },
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Tile
                  </button>
                </div>

                {config.advantages.items.map((adv, idx) => (
                  <div key={idx} className="space-y-3 rounded-xl border border-[#E6DFCF] bg-[#FCFBF7] p-3">
                    <div className="grid items-end gap-2 sm:grid-cols-12">
                      <label className={`${labelCls} sm:col-span-4`}>
                        Title
                        <input
                          type="text"
                          value={adv.title}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              advantages: {
                                ...prev.advantages,
                                items: prev.advantages.items.map((a, i) => (i === idx ? { ...a, title: e.target.value } : a)),
                              },
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className={`${labelCls} sm:col-span-6`}>
                        Description
                        <input
                          type="text"
                          value={adv.text}
                          onChange={(e) =>
                            patchConfig((prev) => ({
                              ...prev,
                              advantages: {
                                ...prev.advantages,
                                items: prev.advantages.items.map((a, i) => (i === idx ? { ...a, text: e.target.value } : a)),
                              },
                            }))
                          }
                          className={inputCls}
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={() =>
                            patchConfig((prev) => ({
                              ...prev,
                              advantages: {
                                ...prev.advantages,
                                items: prev.advantages.items.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          className="h-9 w-full rounded-xl bg-rose-50 text-xs font-semibold text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div>
                      <span className={labelCls}>Optional Tile Icon / Image</span>
                      <div className="mt-1">
                        {renderImagePicker(`adv-${idx}`, adv.image ?? "", (url) =>
                          patchConfig((prev) => ({
                            ...prev,
                            advantages: {
                              ...prev.advantages,
                              items: prev.advantages.items.map((a, i) => (i === idx ? { ...a, image: url } : a)),
                            },
                          })),
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedSection.id === "faqs" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>
                    Section Title
                    <input
                      type="text"
                      value={config.faqs.title}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          faqs: { ...prev.faqs, title: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className={labelCls}>
                    Subtitle
                    <input
                      type="text"
                      value={config.faqs.subtitle}
                      onChange={(e) =>
                        patchConfig((prev) => ({
                          ...prev,
                          faqs: { ...prev.faqs, subtitle: e.target.value },
                        }))
                      }
                      className={inputCls}
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-semibold text-[#0A0A0A]">
                    Questions ({config.faqs.items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchConfig((prev) => ({
                        ...prev,
                        faqs: {
                          ...prev.faqs,
                          items: [
                            ...prev.faqs.items,
                            {
                              question: "Do you provide IGI / BIS certificates?",
                              answer: "Yes, every gold and diamond piece includes original BIS HUID and lab certification.",
                            },
                          ],
                        },
                      }))
                    }
                    className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37]"
                  >
                    + Add Question
                  </button>
                </div>

                {config.faqs.items.map((faq, idx) => (
                  <div key={idx} className="space-y-2 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0A0A0A]">FAQ #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig((prev) => ({
                            ...prev,
                            faqs: {
                              ...prev.faqs,
                              items: prev.faqs.items.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                    <label className={labelCls}>
                      Question
                      <input
                        type="text"
                        value={faq.question}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            faqs: {
                              ...prev.faqs,
                              items: prev.faqs.items.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f)),
                            },
                          }))
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className={labelCls}>
                      Answer
                      <textarea
                        rows={2}
                        value={faq.answer}
                        onChange={(e) =>
                          patchConfig((prev) => ({
                            ...prev,
                            faqs: {
                              ...prev.faqs,
                              items: prev.faqs.items.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f)),
                            },
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
