"use client";

import { useState, type DragEvent } from "react";
import { builderLabelCls } from "./CollapsibleSection";

type ProductVideosEditorProps = {
  videos: string[];
  uploadError: string | null;
  isUploading?: boolean;
  onUploadVideos: (files: FileList) => void | Promise<void>;
  onChangeVideos: (nextVideos: string[]) => void;
};

export function ProductVideosEditor({
  videos,
  uploadError,
  isUploading = false,
  onUploadVideos,
  onChangeVideos,
}: ProductVideosEditorProps) {
  const [urlInput, setUrlInput] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [urlFeedback, setUrlFeedback] = useState<string | null>(null);

  const addVideoUrls = () => {
    const rawTokens = urlInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawTokens.length === 0) return;

    const uniqueToAdd = rawTokens.filter((url) => !videos.includes(url));
    if (uniqueToAdd.length === 0) {
      setUrlFeedback("Entered video URL(s) are already in the gallery.");
      return;
    }

    onChangeVideos([...videos, ...uniqueToAdd].slice(0, 6));
    setUrlInput("");
    setUrlFeedback(null);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void onUploadVideos(e.dataTransfer.files);
    }
  };

  const moveVideo = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= videos.length) return;
    const next = [...videos];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChangeVideos(next);
  };

  const removeVideo = (idx: number) => {
    onChangeVideos(videos.filter((_, i) => i !== idx));
    if (previewIdx === idx) {
      setPreviewIdx(null);
    } else if (previewIdx !== null && previewIdx > idx) {
      setPreviewIdx(previewIdx - 1);
    }
  };

  const copyVideoUrl = async (src: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(src);
      setCopiedIdx(idx);
      setTimeout(() => {
        setCopiedIdx((current) => (current === idx ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const activePreviewSrc = previewIdx !== null ? videos[previewIdx] : null;

  return (
    <div className="mt-5 border-t border-[#EFE9DA] pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className={builderLabelCls}>Product Videos ({videos.length}/6)</span>
          <p className="text-[11px] text-[#786D5E]">
            Upload showcase reels, 360° spin clips, or paste MP4/WebM/MOV video URLs.
          </p>
        </div>
        {videos.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeVideos([])}
            className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#786D5E] transition-colors hover:border-rose-300 hover:text-rose-600"
          >
            Clear Videos
          </button>
        )}
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-all ${
          isDragging
            ? "border-[#D4AF37] bg-[#F7F4EC] ring-4 ring-[#D4AF37]/15"
            : "border-[#D4AF37]/40 bg-[#FDFBF7] hover:border-[#D4AF37] hover:bg-[#F7F4EC]"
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
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
          </svg>
        </div>
        <span className="mt-2.5 text-xs font-semibold text-[#0A0A0A]">
          {isUploading
            ? "Uploading jewellery video..."
            : isDragging
              ? "Drop video to add to product"
              : "Click to browse or drag & drop product videos"}
        </span>
        <span className="mt-1 text-[11px] text-[#786D5E]">
          Supports MP4, WebM, or MOV video clips (up to 50 MB each, max 6 videos)
        </span>
        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onUploadVideos(e.target.files);
              e.target.value = "";
            }
          }}
          className="sr-only"
        />
      </label>

      {uploadError && <p className="mt-2 text-xs font-medium text-rose-600">{uploadError}</p>}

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
              addVideoUrls();
            }
          }}
          placeholder="Paste MP4/WebM video URL (e.g. https://... or /uploads/products/...)"
          className="h-9 flex-1 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white sm:min-w-60"
        />
        <button
          type="button"
          onClick={addVideoUrls}
          className="h-9 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-4 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
        >
          + Add Video URL
        </button>
      </div>
      {urlFeedback && <p className="mt-1.5 text-[11px] text-amber-700">{urlFeedback}</p>}

      {videos.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {videos.map((src, idx) => (
            <div
              key={`${src.slice(0, 48)}-${idx}`}
              className="group overflow-hidden rounded-xl border border-[#E6DFCF] bg-white transition-shadow hover:border-[#D4AF37]/60"
            >
              <div className="relative aspect-video bg-[#0A0A0A]">
                <video
                  src={src}
                  controls
                  playsInline
                  muted
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
                <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-[#0A0A0A]/85 px-2 py-0.5 text-[10px] font-semibold text-[#D4AF37] uppercase">
                  Video {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewIdx(idx)}
                  className="absolute top-2 right-2 rounded-lg bg-[#0A0A0A]/80 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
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
                  {!src.startsWith("data:") && !src.startsWith("blob:") && (
                    <button
                      type="button"
                      onClick={() => void copyVideoUrl(src, idx)}
                      title="Copy video URL"
                      className="rounded border border-[#E5DEC9] px-1.5 py-0.5 text-[10px] text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                    >
                      {copiedIdx === idx ? "✓" : "Copy"}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeVideo(idx)}
                  title="Remove video"
                  className="rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-600 hover:bg-rose-100"
                >
                  ✕ Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-[#E5DEC9] bg-[#FDFBF7] px-4 py-3 text-center text-xs text-[#786D5E]">
          No product videos added yet. Upload a clip above or paste a video URL.
        </div>
      )}

      {activePreviewSrc && previewIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product video preview"
          onClick={() => setPreviewIdx(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between text-xs text-[#786D5E]">
              <span className="font-semibold text-[#0A0A0A]">
                Product Video {previewIdx + 1} / {videos.length}
              </span>
              <button
                type="button"
                onClick={() => setPreviewIdx(null)}
                className="rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-xs font-semibold text-[#D4AF37]"
              >
                Close ✕
              </button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <video src={activePreviewSrc} controls autoPlay playsInline className="h-full w-full object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
