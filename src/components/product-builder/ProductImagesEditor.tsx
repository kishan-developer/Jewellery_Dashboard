"use client";

import { useState, type DragEvent } from "react";
import { builderLabelCls } from "./CollapsibleSection";

export type ImageGalleryPreset = {
  label: string;
  src: string;
};

type ProductImagesEditorProps = {
  images: string[];
  videos?: string[];
  supportsVideo?: boolean;
  presets: readonly ImageGalleryPreset[];
  uploadError: string | null;
  isUploading?: boolean;
  headingLabel?: string;
  helperText?: string;
  primaryBadgeLabel?: string;
  anglePrefix?: string;
  onUploadFiles: (files: FileList) => void | Promise<void>;
  onChangeImages: (nextImages: string[]) => void;
  onChangeVideos?: (nextVideos: string[]) => void;
};

function isVideoMediaUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) || url.includes("/uploads/videos/");
}

export function ProductImagesEditor({
  images,
  videos = [],
  supportsVideo = false,
  presets,
  uploadError,
  isUploading = false,
  headingLabel = "Product Media Gallery",
  helperText = "Drag & drop photos, paste URLs, or pick store assets. Index 1 renders as the primary storefront card.",
  primaryBadgeLabel = "Primary",
  anglePrefix = "Angle",
  onUploadFiles,
  onChangeImages,
  onChangeVideos,
}: ProductImagesEditorProps) {
  const [urlInput, setUrlInput] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [previewVideoIdx, setPreviewVideoIdx] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [urlFeedback, setUrlFeedback] = useState<string | null>(null);

  const addMediaUrls = () => {
    const rawTokens = urlInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawTokens.length === 0) return;

    const nextImages = [...images];
    const nextVideos = [...videos];
    let addedCount = 0;

    for (const url of rawTokens) {
      if (supportsVideo && onChangeVideos && isVideoMediaUrl(url)) {
        if (!nextVideos.includes(url) && nextVideos.length < 6) {
          nextVideos.push(url);
          addedCount += 1;
        }
      } else if (!nextImages.includes(url)) {
        nextImages.push(url);
        addedCount += 1;
      }
    }

    if (addedCount === 0) {
      setUrlFeedback("Entered URL(s) are already added (or max 6 videos reached).");
      return;
    }

    if (nextImages.length !== images.length) onChangeImages(nextImages);
    if (onChangeVideos && nextVideos.length !== videos.length) onChangeVideos(nextVideos);
    setUrlInput("");
    setUrlFeedback(null);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void onUploadFiles(e.dataTransfer.files);
    }
  };

  const moveImage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChangeImages(next);
  };

  const setPrimaryImage = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    const chosen = images[idx];
    onChangeImages([chosen, ...images.filter((_, i) => i !== idx)]);
  };

  const removeImage = (idx: number) => {
    onChangeImages(images.filter((_, i) => i !== idx));
    if (previewIdx === idx) {
      setPreviewIdx(null);
    } else if (previewIdx !== null && previewIdx > idx) {
      setPreviewIdx(previewIdx - 1);
    }
  };

  const togglePresetImage = (src: string) => {
    const exists = images.includes(src);
    onChangeImages(exists ? images.filter((img) => img !== src) : [...images, src]);
  };

  const copyMediaUrl = async (src: string, key: string) => {
    try {
      await navigator.clipboard.writeText(src);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const moveVideo = (idx: number, delta: -1 | 1) => {
    if (!onChangeVideos) return;
    const target = idx + delta;
    if (target < 0 || target >= videos.length) return;
    const next = [...videos];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChangeVideos(next);
  };

  const removeVideo = (idx: number) => {
    if (!onChangeVideos) return;
    onChangeVideos(videos.filter((_, i) => i !== idx));
    if (previewVideoIdx === idx) {
      setPreviewVideoIdx(null);
    } else if (previewVideoIdx !== null && previewVideoIdx > idx) {
      setPreviewVideoIdx(previewVideoIdx - 1);
    }
  };

  const activePreviewSrc = previewIdx !== null ? images[previewIdx] : null;
  const activePreviewVideoSrc = previewVideoIdx !== null ? videos[previewVideoIdx] : null;
  const totalCount = images.length + (supportsVideo ? videos.length : 0);

  return (
    <div className="mt-5 border-t border-[#EFE9DA] pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className={builderLabelCls}>
            {headingLabel} ({supportsVideo ? `${images.length} photos · ${videos.length} videos` : totalCount})
          </span>
          <p className="text-[11px] text-[#786D5E]">{helperText}</p>
        </div>
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeImages([images[0]])}
            className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#786D5E] transition-colors hover:border-rose-300 hover:text-rose-600"
          >
            Keep Only Primary Photo
          </button>
        )}
      </div>

      {/* Drag & Drop Upload Zone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-all ${
          isDragging
            ? "border-[#D4AF37] bg-[#F7F4EC] ring-4 ring-[#D4AF37]/15"
            : "border-[#D4AF37]/50 bg-[#F7F4EC]/50 hover:border-[#D4AF37] hover:bg-[#F7F4EC]"
        }`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A] text-[#D4AF37] shadow-xs">
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <span className="mt-2.5 text-xs font-semibold text-[#0A0A0A]">
          {isUploading
            ? "Uploading jewellery media..."
            : isDragging
              ? supportsVideo
                ? "Drop photos & videos to add to product"
                : "Drop images to add to gallery"
              : supportsVideo
                ? "Click to browse or drag & drop photos & videos (multiple)"
                : "Click to browse or drag & drop product photos"}
        </span>
        <span className="mt-1 text-[11px] text-[#786D5E]">
          {supportsVideo
            ? "Select multiple JPG/PNG/WEBP photos (up to 8 MB) and MP4/WebM/MOV videos (up to 50 MB, max 6 videos) together"
            : "Supports multiple high-res JPG, PNG, or WEBP files (up to 8 MB each)"}
        </span>
        <input
          type="file"
          accept={
            supportsVideo
              ? "image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.jpg,.jpeg,.png,.webp,.avif"
              : "image/*"
          }
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onUploadFiles(e.target.files);
              e.target.value = "";
            }
          }}
          className="sr-only"
        />
      </label>

      {uploadError && <p className="mt-2 text-xs font-medium text-rose-600">{uploadError}</p>}

      {/* Single or Multi-URL Paste */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            if (urlFeedback) setUrlFeedback(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addMediaUrls();
            }
          }}
          placeholder={
            supportsVideo
              ? "Paste photo or video URLs (comma-separated, e.g. /P1.jpeg, https://.../reel.mp4)"
              : "Paste one or comma-separated image URLs (e.g. /P1.jpeg, https://...)"
          }
          className="h-9 flex-1 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white sm:min-w-60"
        />
        <button
          type="button"
          onClick={addMediaUrls}
          className="h-9 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-4 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
        >
          + Add URL
        </button>
      </div>
      {urlFeedback && <p className="mt-1.5 text-[11px] text-amber-700">{urlFeedback}</p>}

      {/* Uploaded / Linked Media Grid */}
      {images.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((src, idx) => (
            <div
              key={`${src.slice(0, 48)}-${idx}`}
              className={`group overflow-hidden rounded-xl border bg-white transition-shadow ${
                idx === 0
                  ? "border-[#D4AF37] shadow-xs ring-1 ring-[#D4AF37]/40"
                  : "border-[#E6DFCF] hover:border-[#D4AF37]/60"
              }`}
            >
              <div className="relative aspect-square bg-[#FCFBF7]">
                <button
                  type="button"
                  onClick={() => setPreviewIdx(idx)}
                  aria-label={`Preview image ${idx + 1}`}
                  className="block h-full w-full cursor-zoom-in overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`Product angle ${idx + 1}`}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </button>
                <span
                  className={`pointer-events-none absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    idx === 0
                      ? "bg-[#0A0A0A] text-[#D4AF37]"
                      : "bg-white/90 text-[#4B4236] shadow-2xs"
                  }`}
                >
                  {idx === 0 ? primaryBadgeLabel : `${anglePrefix} ${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewIdx(idx)}
                  title="Zoom preview"
                  className="absolute right-2 bottom-2 rounded-lg bg-[#0A0A0A]/80 px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
                >
                  Preview
                </button>
              </div>
              <div className="flex items-center justify-between gap-1 border-t border-[#EFE9DA] p-1.5 text-[11px]">
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    title="Move earlier"
                    className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[#786D5E] hover:border-[#D4AF37] disabled:opacity-30"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    title="Move later"
                    className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[#786D5E] hover:border-[#D4AF37] disabled:opacity-30"
                  >
                    →
                  </button>
                  {!src.startsWith("data:") && (
                    <button
                      type="button"
                      onClick={() => void copyMediaUrl(src, `img-${idx}`)}
                      title="Copy image URL"
                      className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[10px] text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                    >
                      {copiedKey === `img-${idx}` ? "✓" : "Copy"}
                    </button>
                  )}
                </div>
                <div className="flex gap-1">
                  {idx !== 0 && (
                    <button
                      type="button"
                      onClick={() => setPrimaryImage(idx)}
                      className="rounded bg-[#F7F4EC] px-1.5 py-0.5 font-semibold text-[#7F5416] hover:bg-[#EFE6CE]"
                    >
                      Main
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(idx)}
                    title="Remove image"
                    className="rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-600 hover:bg-rose-100"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {images.length === 0 && (!supportsVideo || videos.length === 0) ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#E5DEC9] bg-[#FDFBF7] px-4 py-3 text-center text-xs text-[#786D5E]">
          {supportsVideo
            ? "No product photos or videos added yet. Upload files above, paste URLs, or pick library photos below."
            : "No product images added yet. Upload files above, paste URLs, or toggle quick library photos below."}
        </div>
      ) : null}

      {supportsVideo && videos.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[#786D5E] uppercase">
              Product Videos ({videos.length}/6)
            </span>
            {onChangeVideos && (
              <button
                type="button"
                onClick={() => onChangeVideos([])}
                className="text-[11px] font-medium text-rose-600 hover:underline"
              >
                Clear Videos
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {videos.map((src, idx) => (
              <div
                key={`vid-${src.slice(0, 48)}-${idx}`}
                className="group overflow-hidden rounded-xl border border-[#E6DFCF] bg-white transition-shadow hover:border-[#D4AF37]/70"
              >
                <div className="relative aspect-video bg-[#0A0A0A]">
                  <video
                    src={src}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-[#0A0A0A]/85 px-2 py-0.5 text-[10px] font-semibold text-[#D4AF37] uppercase">
                    Video {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewVideoIdx(idx)}
                    className="absolute top-2 right-2 rounded-lg bg-[#0A0A0A]/80 px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    Expand
                  </button>
                </div>
                <div className="flex items-center justify-between gap-1 border-t border-[#EFE9DA] p-1.5 text-[11px]">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveVideo(idx, -1)}
                      title="Move earlier"
                      className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[#786D5E] hover:border-[#D4AF37] disabled:opacity-30"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={idx === videos.length - 1}
                      onClick={() => moveVideo(idx, 1)}
                      title="Move later"
                      className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[#786D5E] hover:border-[#D4AF37] disabled:opacity-30"
                    >
                      →
                    </button>
                    {!src.startsWith("blob:") && (
                      <button
                        type="button"
                        onClick={() => void copyMediaUrl(src, `vid-${idx}`)}
                        title="Copy video URL"
                        className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[10px] text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                      >
                        {copiedKey === `vid-${idx}` ? "✓" : "Copy"}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeVideo(idx)}
                    title="Remove video"
                    className="rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-600 hover:bg-rose-100"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Video Lightbox Preview Modal */}
      {activePreviewVideoSrc && previewVideoIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product video preview"
          onClick={() => setPreviewVideoIdx(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between text-xs text-[#786D5E]">
              <span className="font-semibold text-[#0A0A0A]">
                Product Video {previewVideoIdx + 1} ({previewVideoIdx + 1} / {videos.length})
              </span>
              <button
                type="button"
                onClick={() => setPreviewVideoIdx(null)}
                className="rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-xs font-semibold text-[#D4AF37]"
              >
                Close ✕
              </button>
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
              <video src={activePreviewVideoSrc} controls autoPlay playsInline className="h-full w-full" />
            </div>
          </div>
        </div>
      )}

      {/* Store Media Library Quick Presets */}
      {presets.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#786D5E] uppercase">
            Store Library Quick Presets
          </p>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const selected = images.includes(preset.src);
              return (
                <button
                  key={preset.src}
                  type="button"
                  onClick={() => togglePresetImage(preset.src)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] transition-colors ${
                    selected
                      ? "border-[#D4AF37] bg-[#F7F4EC] font-semibold text-[#7F5416]"
                      : "border-[#E5DEC9] bg-white text-[#786D5E] hover:border-[#D4AF37]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preset.src} alt="" className="h-4 w-4 rounded object-cover" />
                  <span>{preset.label}</span>
                  <span>{selected ? "✓" : "+"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lightbox Image Preview Modal */}
      {activePreviewSrc && previewIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image preview"
          onClick={() => setPreviewIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setPreviewIdx(null);
            if (e.key === "ArrowLeft") setPreviewIdx((previewIdx - 1 + images.length) % images.length);
            if (e.key === "ArrowRight") setPreviewIdx((previewIdx + 1) % images.length);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between text-xs text-[#786D5E]">
              <span className="font-semibold text-[#0A0A0A]">
                {previewIdx === 0 ? "Primary Image" : `Angle ${previewIdx + 1}`} ({previewIdx + 1} / {images.length})
              </span>
              <button
                type="button"
                onClick={() => setPreviewIdx(null)}
                className="rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-xs font-semibold text-[#D4AF37]"
              >
                Close ✕
              </button>
            </div>
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#FCFBF7]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePreviewSrc}
                alt={`Preview ${previewIdx + 1}`}
                className="h-full w-full object-contain"
              />
            </div>
            {images.length > 1 && (
              <div className="mt-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPreviewIdx((previewIdx - 1 + images.length) % images.length)}
                  className="rounded-xl border border-[#E5DEC9] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewIdx((previewIdx + 1) % images.length)}
                  className="rounded-xl border border-[#E5DEC9] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37]"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
