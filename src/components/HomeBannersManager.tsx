"use client";

import { useEffect, useState } from "react";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import type { BannerSlide } from "@/app/api/banners/route";
import { bannersApi, resolveMediaUrl, uploadsApi, useAuthSession } from "@/lib/apiClient";

const destinationPresets = [
  { label: "All Products", href: "/products" },
  { label: "New Arrivals", href: "/products?collection=new" },
  { label: "Bestsellers", href: "/products?collection=bestsellers" },
  { label: "Rings", href: "/products?category=rings" },
  { label: "Necklaces", href: "/products?category=necklaces" },
  { label: "Earrings", href: "/products?category=earrings" },
  { label: "Bracelets", href: "/products?category=bracelets" },
];

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink outline-none focus:border-primary focus:bg-white";
const labelCls = "block text-[11px] font-medium tracking-wide text-muted uppercase";

export function HomeBannersManager() {
  const auth = useAuthSession();
  const [slides, setSlides] = useState<BannerSlide[]>([]);
  const [library, setLibrary] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/banners", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to fetch"))))
      .then((data: { slides: BannerSlide[]; library: string[] }) => {
        if (!active) return;
        setSlides(data.slides ?? []);
        setLibrary(data.library ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setNotice({ tone: "error", text: "Could not load banner settings." });
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const flashNotice = (tone: "success" | "error", text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const updateSlide = (id: string, patch: Partial<BannerSlide>) => {
    setSlides((prev) => prev.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)));
    setDirty(true);
  };

  const moveSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setDirty(true);
  };

  const addSlide = () => {
    const created: BannerSlide = {
      id: `banner-${Date.now()}`,
      eyebrow: "Featured Collection",
      title: "New Festive Gold Banner",
      text: "Handcrafted BIS hallmarked jewellery for every celebration.",
      cta: "Explore collection",
      href: "/products",
      background: "from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]",
      image: library[0] ?? "/Banners/Banner_1.jpeg",
      active: true,
    };
    setSlides((prev) => [...prev, created]);
    setDirty(true);
  };

  const deleteSlide = (id: string) => {
    setSlides((prev) => prev.filter((slide) => slide.id !== id));
    setPendingDeleteId(null);
    setDirty(true);
  };

  const handleUploadImage = async (slideId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingId(slideId);
    try {
      let uploadedUrl: string | undefined;
      if (auth) {
        try {
          const uploaded = await uploadsApi.uploadFile(file, "banners");
          uploadedUrl = resolveMediaUrl(uploaded.url);
        } catch {
          // Fallback to local Next.js upload route
        }
      }
      if (!uploadedUrl) {
        const body = new FormData();
        body.append("file", file);
        const headers: Record<string, string> = {};
        if (auth?.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
        const res = await fetch("/api/banners/upload", { method: "POST", headers, body });
        const data = (await res.json()) as { image?: string; error?: string };
        if (!res.ok || !data.image) {
          throw new Error(data.error || "Upload failed");
        }
        uploadedUrl = data.image;
      }
      updateSlide(slideId, { image: uploadedUrl });
      setLibrary((prev) => (prev.includes(uploadedUrl!) ? prev : [uploadedUrl!, ...prev]));
      flashNotice("success", `Uploaded ${uploadedUrl} — click "Save Banners" to publish live.`);
    } catch (error) {
      flashNotice("error", error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploadingId(null);
    }
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (auth?.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
      const res = await fetch("/api/banners", {
        method: "PUT",
        headers,
        body: JSON.stringify({ slides }),
      });
      const data = (await res.json()) as { slides?: BannerSlide[]; library?: string[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (data.slides) setSlides(data.slides);
      if (data.library) setLibrary(data.library);

      let backendSynced = false;
      if (auth && data.slides) {
        try {
          const existing = await bannersApi.listAll();
          const existingList = (existing.items ?? existing.slides ?? []) as Record<string, unknown>[];
          if (existingList.length === 0) {
            for (let i = 0; i < data.slides.length; i++) {
              const s = data.slides[i];
              await bannersApi.create({
                eyebrow: s.eyebrow || "Featured",
                title: s.title || `Banner ${i + 1}`,
                text: s.text || "",
                cta: s.cta || "Shop now",
                href: s.href || "/products",
                background: s.background,
                image: s.image,
                active: s.active,
                order: i,
              });
            }
          }
          backendSynced = true;
        } catch {}
      }

      setDirty(false);
      flashNotice(
        "success",
        `Home page banners saved and published live${backendSynced ? " + synced to Backend API" : ""}!`,
      );
    } catch (error) {
      flashNotice("error", error instanceof Error ? error.message : "Could not save banners");
    } finally {
      setSaving(false);
    }
  };

  const activeSlides = slides.filter((s) => s.active);
  const safePreviewIndex = activeSlides.length > 0 ? previewIdx % activeSlides.length : 0;
  const currentPreview = activeSlides[safePreviewIndex];

  return (
    <>
      <PageHeader
        title="Home Banners"
        subtitle="Upload, replace, reorder, and publish live hero carousel banners on your storefront home page"
        badge={dirty ? "Unsaved changes" : `${activeSlides.length} live slides`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addSlide}
              className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-primary hover:text-primary-dark"
            >
              + Add Banner Slide
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={saveAll}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save & Publish Live"}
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

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Slides" value={`${slides.length}`} hint="configured in carousel" />
        <StatCard label="Active on Storefront" value={`${activeSlides.length}`} hint="visible on home page" />
        <StatCard label="Banner Library" value={`${library.length} images`} hint="stored in /public/Banners" />
      </div>

      {/* Live Storefront Hero Preview */}
      <Card
        title="Live Storefront Carousel Preview"
        subtitle="Recommended banner resolution: 1600 × 708 px (JPG, PNG, or WEBP)"
        className="mt-4"
      >
        {loading ? (
          <div className="flex aspect-[1600/708] items-center justify-center rounded-2xl bg-canvas text-sm text-muted">
            Loading banners…
          </div>
        ) : currentPreview ? (
          <div>
            <div className="relative aspect-[1600/708] overflow-hidden rounded-2xl border border-line bg-canvas">
              {currentPreview.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentPreview.image}
                  alt={currentPreview.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className={`flex h-full items-center bg-gradient-to-r p-8 ${currentPreview.background}`}>
                  <div>
                    <p className="text-xs tracking-[0.25em] text-primary-dark uppercase">{currentPreview.eyebrow}</p>
                    <p className="mt-2 text-2xl font-semibold sm:text-4xl">{currentPreview.title}</p>
                    <p className="mt-2 text-sm text-muted">{currentPreview.text}</p>
                  </div>
                </div>
              )}
              <span className="absolute top-3 left-3 rounded-full bg-obsidian/80 px-3 py-1 text-[11px] font-medium text-gold-light">
                Slide {safePreviewIndex + 1} of {activeSlides.length} · Links to {currentPreview.href}
              </span>
            </div>

            {activeSlides.length > 1 && (
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex gap-1.5">
                  {activeSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setPreviewIdx(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === safePreviewIndex ? "w-6 bg-primary" : "w-2 bg-line hover:bg-primary/50"
                      }`}
                      aria-label={`Preview slide ${idx + 1}`}
                    />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewIdx((i) => (i - 1 + activeSlides.length) % activeSlides.length)}
                    className="rounded-lg border border-line bg-white px-3 py-1 text-xs font-medium hover:border-primary"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewIdx((i) => (i + 1) % activeSlides.length)}
                    className="rounded-lg border border-line bg-white px-3 py-1 text-xs font-medium hover:border-primary"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-canvas p-8 text-center text-sm text-muted">
            No active banners. Enable at least one slide below and save.
          </p>
        )}
      </Card>

      {/* Banner Slides Editor List */}
      <div className="mt-5 space-y-4">
        {slides.map((slide, index) => (
          <section key={slide.id} className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-tint text-xs font-semibold text-primary-dark">
                  {index + 1}
                </span>
                <h2 className="text-sm font-semibold">{slide.title || `Banner Slide ${index + 1}`}</h2>
                <Badge tone={slide.active ? "green" : "slate"}>{slide.active ? "Active" : "Hidden"}</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveSlide(index, -1)}
                  className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs text-muted hover:text-ink disabled:opacity-30"
                >
                  ↑ Up
                </button>
                <button
                  type="button"
                  disabled={index === slides.length - 1}
                  onClick={() => moveSlide(index, 1)}
                  className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs text-muted hover:text-ink disabled:opacity-30"
                >
                  ↓ Down
                </button>
                <button
                  type="button"
                  onClick={() => updateSlide(slide.id, { active: !slide.active })}
                  className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink hover:border-primary hover:text-primary-dark"
                >
                  {slide.active ? "Hide Slide" : "Activate Slide"}
                </button>
                {pendingDeleteId === slide.id ? (
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={() => deleteSlide(slide.id)}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(null)}
                      className="rounded-lg border border-line bg-white px-2 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(slide.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-12">
              {/* Banner Image Upload & Library */}
              <div className="lg:col-span-5">
                <div className="relative aspect-[1600/708] overflow-hidden rounded-xl border border-line bg-canvas">
                  {slide.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={slide.image} alt={slide.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted">
                      Text-only banner (no image)
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center rounded-xl bg-tint px-3.5 py-2 text-xs font-semibold text-primary-dark transition-colors hover:bg-primary hover:text-white">
                    {uploadingId === slide.id ? "Uploading…" : "Upload New Image"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadingId === slide.id}
                      onChange={(e) => {
                        handleUploadImage(slide.id, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                  {slide.image && (
                    <button
                      type="button"
                      onClick={() => updateSlide(slide.id, { image: undefined })}
                      className="rounded-xl border border-line px-3 py-2 text-xs text-muted hover:text-ink"
                    >
                      Clear Image
                    </button>
                  )}
                </div>

                {library.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[11px] font-medium text-muted uppercase">Or choose from existing banners</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {library.map((imgPath) => {
                        const selected = slide.image === imgPath;
                        return (
                          <button
                            key={imgPath}
                            type="button"
                            onClick={() => updateSlide(slide.id, { image: imgPath })}
                            className={`overflow-hidden rounded-lg border transition-all ${
                              selected ? "border-primary ring-2 ring-primary/30" : "border-line opacity-75 hover:opacity-100"
                            }`}
                            title={imgPath}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imgPath} alt={imgPath} className="h-10 w-20 object-cover" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Banner Metadata Fields */}
              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                <label className={labelCls}>
                  Banner Title (Alt Text / Heading)
                  <input
                    type="text"
                    value={slide.title}
                    onChange={(e) => updateSlide(slide.id, { title: e.target.value })}
                    className={inputCls}
                  />
                </label>

                <label className={labelCls}>
                  Destination Link
                  <input
                    type="text"
                    list={`banner-links-${slide.id}`}
                    value={slide.href}
                    onChange={(e) => updateSlide(slide.id, { href: e.target.value })}
                    placeholder="/products"
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <datalist id={`banner-links-${slide.id}`}>
                    {destinationPresets.map((preset) => (
                      <option key={preset.href} value={preset.href}>
                        {preset.label}
                      </option>
                    ))}
                  </datalist>
                </label>

                <label className={labelCls}>
                  Eyebrow Label
                  <input
                    type="text"
                    value={slide.eyebrow}
                    onChange={(e) => updateSlide(slide.id, { eyebrow: e.target.value })}
                    className={inputCls}
                  />
                </label>

                <label className={labelCls}>
                  CTA Button Text (Fallback)
                  <input
                    type="text"
                    value={slide.cta}
                    onChange={(e) => updateSlide(slide.id, { cta: e.target.value })}
                    className={inputCls}
                  />
                </label>

                <label className={`${labelCls} sm:col-span-2`}>
                  Subtitle / Accessibility Description
                  <input
                    type="text"
                    value={slide.text}
                    onChange={(e) => updateSlide(slide.id, { text: e.target.value })}
                    className={inputCls}
                  />
                </label>

                <label className={`${labelCls} sm:col-span-2`}>
                  Image Path / URL
                  <input
                    type="text"
                    value={slide.image ?? ""}
                    onChange={(e) => updateSlide(slide.id, { image: e.target.value })}
                    placeholder="/Banners/Banner_1.jpeg"
                    className={`${inputCls} font-mono text-xs`}
                  />
                </label>
              </div>
            </div>
          </section>
        ))}
      </div>

      {dirty && (
        <div className="sticky bottom-4 z-20 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-obsidian px-5 py-3.5 text-white shadow-xl">
          <p className="text-xs font-medium text-gold-light">You have unsaved home banner changes.</p>
          <button
            type="button"
            disabled={saving}
            onClick={saveAll}
            className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
          >
            {saving ? "Publishing…" : "Save & Publish Live"}
          </button>
        </div>
      )}
    </>
  );
}
