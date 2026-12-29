"use client";

import { useEffect, useState } from "react";
import { BannerSlideTextAndCtas, normalizeSlideCtas } from "@/components/BannerSlideTextAndCtas";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import {
  type BannerSlide,
  bannersApi,
  mapBannerSlide,
  resolveMediaUrl,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import fallbackBanners from "@store/data/banners.json";

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm text-ink outline-none focus:border-primary focus:bg-white";
const labelCls = "block text-[11px] font-medium tracking-wide text-muted uppercase";

export function HomeBannersManager() {
  const auth = useAuthSession();
  const [slides, setSlides] = useState<BannerSlide[]>([]);
  const [library, setLibrary] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadBanners = auth ? bannersApi.listAll() : bannersApi.listPublic();
    Promise.all([
      loadBanners.catch(() => null),
      auth ? uploadsApi.list("banners").catch(() => null) : Promise.resolve(null),
    ])
      .then(([bannerRes, uploadRes]) => {
        if (!active) return;
        const rawItems = (bannerRes?.items ?? bannerRes?.slides ?? []) as Record<string, unknown>[];
        const loadedSlides =
          rawItems.length > 0
            ? rawItems.map((item, idx) => mapBannerSlide(item, idx))
            : (fallbackBanners as BannerSlide[]);
        setSlides(loadedSlides);

        const uploadedUrls = (uploadRes?.items ?? []).map((u) => resolveMediaUrl(u.url)).filter(Boolean);
        const slideUrls = loadedSlides
          .flatMap((s) => [s.image, s.mobileImage])
          .filter((v): v is string => Boolean(v));
        setLibrary(Array.from(new Set([...uploadedUrls, ...slideUrls])));
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setSlides(fallbackBanners as BannerSlide[]);
          setNotice({ tone: "error", text: "Could not load banner settings from Backend API." });
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [auth]);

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
      ctas: [{ label: "Explore collection", href: "/products" }],
      showTextOverlay: false,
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

  const handleUploadImage = async (slideId: string, field: "image" | "mobileImage", file: File | undefined) => {
    if (!file) return;
    if (!auth) {
      flashNotice("error", "Please sign in at /login as Admin to publish banner images.");
      return;
    }
    const key = `${slideId}:${field}`;
    setUploadingKey(key);
    try {
      const uploaded = await uploadsApi.uploadFile(file, "banners");
      const uploadedUrl = resolveMediaUrl(uploaded.url);
      updateSlide(slideId, { [field]: uploadedUrl });
      setLibrary((prev) => (prev.includes(uploadedUrl) ? prev : [uploadedUrl, ...prev]));
      flashNotice(
        "success",
        `Uploaded ${field === "mobileImage" ? "Mobile" : "Laptop"} image — click "Save & Publish Live" to sync.`,
      );
    } catch (error) {
      flashNotice("error", error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploadingKey(null);
    }
  };

  const saveAll = async () => {
    if (!auth) {
      flashNotice("error", "Please sign in at /login as Admin to publish banners.");
      return;
    }
    setSaving(true);
    try {
      const res = await bannersApi.sync(slides, "hero");
      const nextSlides = (res.items ?? []).map((item, idx) => mapBannerSlide(item, idx));
      if (nextSlides.length > 0) setSlides(nextSlides);
      setDirty(false);
      flashNotice("success", "Home page banners saved and synced to Backend API!");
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
        subtitle="Laptop/Desktop recommended: 1600 × 708 px · Mobile recommended: 800 × 1000 px (or 4:5 portrait)"
        className="mt-4"
      >
        <div className="mb-3 flex justify-end">
          <div className="inline-flex rounded-xl border border-line bg-canvas/60 p-1 text-xs">
            {(
              [
                { id: "desktop", label: "Laptop / Desktop" },
                { id: "mobile", label: "Mobile View" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewDevice(tab.id)}
                className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                  previewDevice === tab.id ? "bg-primary text-white" : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="flex aspect-[1600/708] items-center justify-center rounded-2xl bg-canvas text-sm text-muted">
            Loading banners…
          </div>
        ) : currentPreview ? (
          <div>
            {(() => {
              const previewImg =
                previewDevice === "mobile"
                  ? currentPreview.mobileImage || currentPreview.image
                  : currentPreview.image || currentPreview.mobileImage;
              const previewCtas = normalizeSlideCtas(currentPreview);
              const showOverlay = Boolean(currentPreview.showTextOverlay) || !previewImg;
              const align = currentPreview.textAlign ?? "center";
              const fontCls =
                currentPreview.fontStyle === "serif"
                  ? "font-serif"
                  : currentPreview.fontStyle === "display"
                    ? "font-sans uppercase tracking-wide"
                    : "font-sans";
              const resolvedTextColor = currentPreview.textColor || (previewImg ? "#FFFFFF" : "#1F1B16");
              const resolvedBtnBg = currentPreview.buttonBgColor || "#D4AF37";
              const resolvedBtnText = currentPreview.buttonTextColor || "#0A0A0A";
              const containerAlignCls =
                align === "left"
                  ? "items-end justify-start text-left md:items-center"
                  : align === "right"
                    ? "items-end justify-end text-right md:items-center"
                    : "items-center justify-center text-center";
              const ctaAlignCls =
                align === "left" ? "justify-start" : align === "right" ? "justify-end" : "justify-center";
              const scrimCls = !previewImg
                ? ""
                : align === "left"
                  ? "bg-gradient-to-t from-black/75 via-black/40 to-transparent md:bg-gradient-to-r md:from-black/75 md:via-black/45 md:to-transparent"
                  : align === "right"
                    ? "bg-gradient-to-t from-black/75 via-black/40 to-transparent md:bg-gradient-to-l md:from-black/75 md:via-black/45 md:to-transparent"
                    : "bg-black/45 bg-gradient-to-t from-black/75 via-black/35 to-black/25";
              return (
                <div
                  className={`relative overflow-hidden rounded-2xl border border-line bg-canvas ${
                    previewDevice === "mobile" ? "mx-auto aspect-[4/5] max-w-xs" : "aspect-[1600/708]"
                  }`}
                >
                  {previewImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewImg}
                      alt={currentPreview.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className={`h-full w-full bg-gradient-to-r ${currentPreview.background}`} />
                  )}

                  {showOverlay && (
                    <div className={`absolute inset-0 flex ${containerAlignCls} ${scrimCls} p-5 sm:p-8`}>
                      <div className={`max-w-lg ${fontCls}`} style={{ color: resolvedTextColor }}>
                        {currentPreview.eyebrow && (
                          <p
                            className="text-[11px] font-semibold tracking-[0.22em] uppercase opacity-90"
                            style={{ color: resolvedBtnBg }}
                          >
                            {currentPreview.eyebrow}
                          </p>
                        )}
                        {currentPreview.title && (
                          <p className="mt-1.5 text-xl leading-tight font-semibold sm:text-3xl">
                            {currentPreview.title}
                          </p>
                        )}
                        {currentPreview.text && (
                          <p className="mt-1.5 text-xs opacity-90 sm:text-sm">
                            {currentPreview.text}
                          </p>
                        )}
                        {previewCtas.length > 0 && (
                          <div className={`mt-3 flex flex-wrap gap-2 ${ctaAlignCls}`}>
                            {previewCtas.map((btn, btnIdx) => (
                              <span
                                key={btnIdx}
                                style={
                                  btnIdx === 0
                                    ? { backgroundColor: resolvedBtnBg, color: resolvedBtnText }
                                    : btnIdx === 1
                                      ? {
                                          borderColor: resolvedBtnBg,
                                          color: resolvedTextColor,
                                          backgroundColor: "rgba(10,10,10,0.35)",
                                        }
                                      : {
                                          borderColor: resolvedTextColor,
                                          color: resolvedTextColor,
                                          backgroundColor: "rgba(10,10,10,0.25)",
                                        }
                                }
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                                  btnIdx === 0 ? "shadow" : "border"
                                }`}
                              >
                                {btn.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <span className="absolute top-3 left-3 rounded-full bg-obsidian/80 px-3 py-1 text-[11px] font-medium text-gold-light">
                    {previewDevice === "mobile" ? "Mobile" : "Laptop"} ·{" "}
                    {showOverlay ? "With Text & CTAs" : "Image Only"} · Slide {safePreviewIndex + 1} of{" "}
                    {activeSlides.length}
                  </span>
                </div>
              );
            })()}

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
              {/* Dual Banner Images: Laptop/Desktop & Mobile Device */}
              <div className="space-y-4 lg:col-span-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      {
                        field: "image" as const,
                        title: "Laptop / Desktop Image",
                        hint: "Wide ratio 1600 × 708 px",
                        aspectCls: "aspect-[1600/708]",
                        value: slide.image,
                      },
                      {
                        field: "mobileImage" as const,
                        title: "Mobile Device Image",
                        hint: "Portrait 4:5 (falls back to laptop if empty)",
                        aspectCls: "aspect-[4/5] max-h-40 mx-auto",
                        value: slide.mobileImage,
                      },
                    ] as const
                  ).map((slot) => {
                    const uploadKey = `${slide.id}:${slot.field}`;
                    return (
                      <div key={slot.field} className="rounded-xl border border-line bg-canvas/40 p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">{slot.title}</span>
                          <span className="text-[10px] text-muted">{slot.hint}</span>
                        </div>
                        <div className={`relative overflow-hidden rounded-lg border border-line bg-canvas ${slot.aspectCls}`}>
                          {slot.value ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={slot.value} alt={`${slide.title} ${slot.title}`} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full min-h-24 items-center justify-center px-2 text-center text-[11px] text-muted">
                              {slot.field === "mobileImage" ? "Uses laptop image on mobile" : "No laptop image"}
                            </div>
                          )}
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <label className="inline-flex cursor-pointer items-center rounded-lg bg-tint px-2.5 py-1.5 text-[11px] font-semibold text-primary-dark transition-colors hover:bg-primary hover:text-white">
                            {uploadingKey === uploadKey ? "Uploading…" : `Upload ${slot.field === "mobileImage" ? "Mobile" : "Laptop"}`}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/avif"
                              disabled={uploadingKey === uploadKey}
                              onChange={(e) => {
                                void handleUploadImage(slide.id, slot.field, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                              className="sr-only"
                            />
                          </label>
                          {slot.value && (
                            <button
                              type="button"
                              onClick={() => updateSlide(slide.id, { [slot.field]: undefined })}
                              className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] text-muted hover:text-ink"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {library.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {library.slice(0, 6).map((imgPath) => {
                              const selected = slot.value === imgPath;
                              return (
                                <button
                                  key={`${slot.field}-${imgPath}`}
                                  type="button"
                                  onClick={() => updateSlide(slide.id, { [slot.field]: imgPath })}
                                  className={`overflow-hidden rounded border transition-all ${
                                    selected ? "border-primary ring-2 ring-primary/30" : "border-line opacity-75 hover:opacity-100"
                                  }`}
                                  title={`Use for ${slot.title}`}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={imgPath} alt={imgPath} className="h-7 w-11 object-cover" />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Banner Text, Overlay Mode & Multiple CTAs + Image URLs */}
              <div className="space-y-3 lg:col-span-6">
                <BannerSlideTextAndCtas
                  slide={slide}
                  onChange={(patch) => updateSlide(slide.id, patch)}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>
                    Laptop Image Path / URL
                    <input
                      type="text"
                      value={slide.image ?? ""}
                      onChange={(e) => updateSlide(slide.id, { image: e.target.value || undefined })}
                      placeholder="/Banners/Banner_1.jpeg"
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>

                  <label className={labelCls}>
                    Mobile Image Path / URL
                    <input
                      type="text"
                      value={slide.mobileImage ?? ""}
                      onChange={(e) => updateSlide(slide.id, { mobileImage: e.target.value || undefined })}
                      placeholder="/Banners/mobile_banner.jpeg (optional)"
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>
                </div>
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
