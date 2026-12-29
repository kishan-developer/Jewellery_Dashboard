"use client";

import type { BannerCta, BannerSlide } from "@/lib/apiClient";

const DESTINATION_PRESETS = [
  { label: "All Products", href: "/products" },
  { label: "New Arrivals", href: "/products?collection=new" },
  { label: "Bestsellers", href: "/products?collection=bestsellers" },
  { label: "Rings", href: "/products?category=rings" },
  { label: "Necklaces", href: "/products?category=necklaces" },
  { label: "Earrings", href: "/products?category=earrings" },
  { label: "Bracelets", href: "/products?category=bracelets" },
];

const inputCls =
  "mt-1 h-9 w-full rounded-xl border border-line bg-canvas/50 px-3 text-xs text-ink outline-none focus:border-primary focus:bg-white";
const labelCls = "block text-[11px] font-medium tracking-wide text-muted uppercase";

const TEXT_COLOR_PRESETS = ["#FFFFFF", "#0A0A0A", "#E7CB73", "#FAF7F2"];
const BTN_BG_PRESETS = ["#D4AF37", "#0A0A0A", "#FFFFFF", "#8A6A39"];
const BTN_TEXT_PRESETS = ["#0A0A0A", "#FFFFFF", "#D4AF37", "#1F1B16"];

function ColorField({
  label,
  value,
  presets,
  onSelect,
}: {
  label: string;
  value: string;
  presets: string[];
  onSelect: (hex: string) => void;
}) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div className="mt-1 flex items-center gap-1.5">
        <input
          type="color"
          aria-label={label}
          value={/^#[0-9a-fA-F]{6}$/i.test(value) ? value : "#FFFFFF"}
          onChange={(e) => onSelect(e.target.value.toUpperCase())}
          className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-0.5"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onSelect(e.target.value)}
          placeholder="#FFFFFF"
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 font-mono text-[11px] uppercase outline-none focus:border-primary"
        />
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        {presets.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => onSelect(hex)}
            style={{ backgroundColor: hex }}
            className={`h-4 w-4 rounded-full border transition-transform ${
              value.toUpperCase() === hex.toUpperCase()
                ? "scale-110 border-primary ring-2 ring-primary/30"
                : "border-line hover:scale-105"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function normalizeSlideCtas(slide: BannerSlide): BannerCta[] {
  if (Array.isArray(slide.ctas) && slide.ctas.length > 0) {
    return slide.ctas.slice(0, 3);
  }
  return slide.cta ? [{ label: slide.cta, href: slide.href || "/products" }] : [];
}

export function BannerSlideTextAndCtas({
  slide,
  onChange,
}: {
  slide: BannerSlide;
  onChange: (patch: Partial<BannerSlide>) => void;
}) {
  const ctas = normalizeSlideCtas(slide);
  const showText = Boolean(slide.showTextOverlay);
  const textAlign = slide.textAlign ?? "center";
  const fontStyle = slide.fontStyle ?? "sans";
  const textColor = slide.textColor ?? "#FFFFFF";
  const buttonBgColor = slide.buttonBgColor ?? "#D4AF37";
  const buttonTextColor = slide.buttonTextColor ?? "#0A0A0A";
  const hasSavedTextOrExtraCtas = Boolean(slide.eyebrow.trim() || slide.text.trim() || ctas.length > 1);

  const commitCtas = (next: BannerCta[]) => {
    const trimmed = next.slice(0, 3);
    onChange({
      ctas: trimmed,
      cta: trimmed[0]?.label || slide.cta || "Shop now",
      href: trimmed[0]?.href || slide.href || "/products",
    });
  };

  return (
    <div className="space-y-3">
      {/* With Text vs Image-Only Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas/60 px-3 py-2.5">
        <div>
          <p className="text-xs font-semibold text-ink">Banner Display Mode</p>
          <p className="text-[11px] text-muted">
            {showText
              ? "Shows Title, Subtitle, Description & 1–3 CTA buttons over the banner"
              : "Image only — Title, Description & CTAs are hidden on the storefront"}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-line bg-white p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onChange({ showTextOverlay: false })}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
              !showText ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
            }`}
          >
            Without Text (Image Only)
          </button>
          <button
            type="button"
            onClick={() => onChange({ showTextOverlay: true })}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
              showText ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
            }`}
          >
            With Text &amp; CTAs
          </button>
        </div>
      </div>

      {!showText ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          {hasSavedTextOrExtraCtas && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <span>
                You added text/CTAs on this slide, but <strong>Without Text</strong> is active so they will not display on FrontEnd.
              </span>
              <button
                type="button"
                onClick={() => onChange({ showTextOverlay: true })}
                className="rounded-md bg-[#0A0A0A] px-2.5 py-1 font-semibold text-[#D4AF37]"
              >
                Enable With Text &amp; CTAs
              </button>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              Image Alt Text (SEO / Accessibility)
              <input
                type="text"
                value={slide.title}
                onChange={(e) => onChange({ title: e.target.value })}
                placeholder="e.g. Royal Bridal Gold Collection"
                className={inputCls}
              />
            </label>
            <label className={labelCls}>
              Banner Click Link
              <input
                type="text"
                list={`banner-links-${slide.id}`}
                value={slide.href}
                onChange={(e) => onChange({ href: e.target.value })}
                placeholder="/products"
                className={`${inputCls} font-mono`}
              />
            </label>
          </div>
          <datalist id={`banner-links-${slide.id}`}>
            {DESTINATION_PRESETS.map((preset) => (
              <option key={preset.href} value={preset.href}>
                {preset.label}
              </option>
            ))}
          </datalist>
        </div>
      ) : (
        <>
          {/* Text Alignment Setup: Left / Center / Right */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2">
            <div>
              <p className="text-xs font-semibold text-ink">Text &amp; CTA Alignment</p>
              <p className="text-[11px] text-muted">Choose where Title, Description &amp; CTA buttons align on the banner</p>
            </div>
            <div className="inline-flex rounded-lg border border-line bg-canvas/60 p-0.5 text-[11px]">
              {(
                [
                  { id: "left", label: "Left" },
                  { id: "center", label: "Center" },
                  { id: "right", label: "Right" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChange({ textAlign: option.id })}
                  className={`rounded-md px-3 py-1 font-semibold transition-colors ${
                    textAlign === option.id ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Font Style & Colors Setup */}
          <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">Font &amp; Color Styling</p>
                <p className="text-[11px] text-muted">Customize banner font family, text color, button fill &amp; button text color</p>
              </div>
              <div className="inline-flex rounded-lg border border-line bg-white p-0.5 text-[11px]">
                {(
                  [
                    { id: "sans", label: "Modern Sans" },
                    { id: "serif", label: "Luxury Serif" },
                    { id: "display", label: "Bold Display" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ fontStyle: opt.id })}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      fontStyle === opt.id ? "bg-[#0A0A0A] text-[#D4AF37]" : "text-muted hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <ColorField
                label="Banner Text Color"
                value={textColor}
                presets={TEXT_COLOR_PRESETS}
                onSelect={(hex) => onChange({ textColor: hex })}
              />
              <ColorField
                label="Button Fill Color"
                value={buttonBgColor}
                presets={BTN_BG_PRESETS}
                onSelect={(hex) => onChange({ buttonBgColor: hex })}
              />
              <ColorField
                label="Button Text Color"
                value={buttonTextColor}
                presets={BTN_TEXT_PRESETS}
                onSelect={(hex) => onChange({ buttonTextColor: hex })}
              />
            </div>
          </div>

          {/* Title, Subtitle, Description */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              Title
              <input
                type="text"
                value={slide.title}
                onChange={(e) => onChange({ title: e.target.value })}
                placeholder="e.g. Royal Bridal Gold Collection"
                className={inputCls}
              />
            </label>

            <label className={labelCls}>
              Subtitle / Eyebrow
              <input
                type="text"
                value={slide.eyebrow}
                onChange={(e) => onChange({ eyebrow: e.target.value })}
                placeholder="e.g. 22K BIS Hallmarked Gold"
                className={inputCls}
              />
            </label>

            <label className={`${labelCls} sm:col-span-2`}>
              Description
              <textarea
                rows={2}
                value={slide.text}
                onChange={(e) => onChange({ text: e.target.value })}
                placeholder="Short banner description shown beneath the title…"
                className="mt-1 w-full rounded-xl border border-line bg-canvas/50 px-3 py-2 text-xs text-ink outline-none focus:border-primary focus:bg-white"
              />
            </label>
          </div>

          <datalist id={`banner-links-${slide.id}`}>
            {DESTINATION_PRESETS.map((preset) => (
              <option key={preset.href} value={preset.href}>
                {preset.label}
              </option>
            ))}
          </datalist>

          {/* Up to 3 CTA Options with Links */}
          <div className="rounded-xl border border-line bg-canvas/40 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">CTA Buttons ({ctas.length} / 3)</p>
                <p className="text-[11px] text-muted">Add 1, 2, or 3 call-to-action buttons with separate links.</p>
              </div>
              {ctas.length < 3 && (
                <button
                  type="button"
                  onClick={() =>
                    commitCtas([
                      ...ctas,
                      {
                        label:
                          ctas.length === 0 ? "Shop Now" : ctas.length === 1 ? "Explore Collection" : "Book Appointment",
                        href: "/products",
                      },
                    ])
                  }
                  className="rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-semibold text-[#D4AF37]"
                >
                  + Add CTA ({ctas.length}/3)
                </button>
              )}
            </div>

            {ctas.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line bg-white px-3 py-2 text-[11px] text-muted">
                No CTA buttons added yet. Click &quot;+ Add CTA&quot; to add up to 3 buttons.
              </p>
            ) : (
              <div className="space-y-2">
                {ctas.map((ctaItem, ctaIdx) => (
                  <div
                    key={ctaIdx}
                    className="grid items-end gap-2 rounded-lg border border-line bg-white p-2.5 sm:grid-cols-12"
                  >
                    <label className={`${labelCls} sm:col-span-5`}>
                      CTA #{ctaIdx + 1} Label
                      <input
                        type="text"
                        value={ctaItem.label}
                        onChange={(e) =>
                          commitCtas(ctas.map((item, i) => (i === ctaIdx ? { ...item, label: e.target.value } : item)))
                        }
                        placeholder="e.g. Shop Rings"
                        className={inputCls}
                      />
                    </label>
                    <label className={`${labelCls} sm:col-span-5`}>
                      CTA #{ctaIdx + 1} Link
                      <input
                        type="text"
                        list={`banner-links-${slide.id}`}
                        value={ctaItem.href}
                        onChange={(e) =>
                          commitCtas(ctas.map((item, i) => (i === ctaIdx ? { ...item, href: e.target.value } : item)))
                        }
                        placeholder="/products?category=rings"
                        className={`${inputCls} font-mono`}
                      />
                    </label>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => commitCtas(ctas.filter((_, i) => i !== ctaIdx))}
                        className="h-9 w-full rounded-xl border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
