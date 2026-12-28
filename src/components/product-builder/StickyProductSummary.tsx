"use client";

import { formatPrice } from "@/lib/format";
import type { JewelleryCostingResult } from "@/lib/jewelleryCosting";
import type { ProductStatus } from "@/lib/productStore";
import type { MakingChargeMode } from "@store/lib/types";

export function StickyProductSummary({
  mode,
  name,
  slug,
  sku,
  metalLabel,
  status,
  primaryImage,
  imageCount,
  gstPercent,
  makingChargeType = "percentage",
  makingChargeValue = 12,
  mrpPrice,
  costPrice,
  costing,
  variantCount,
  variantMinPrice,
  variantMaxPrice,
  hasUnsavedChanges,
  lastDraftSavedAt,
  saving,
}: {
  mode: "create" | "edit";
  name: string;
  slug?: string;
  sku: string;
  metalLabel: string;
  status: ProductStatus;
  primaryImage?: string;
  imageCount: number;
  gstPercent: number;
  makingChargeType?: MakingChargeMode;
  makingChargeValue?: number;
  mrpPrice: number;
  costPrice: number;
  costing: JewelleryCostingResult;
  variantCount: number;
  variantMinPrice: number;
  variantMaxPrice: number;
  hasUnsavedChanges: boolean;
  lastDraftSavedAt: string | null;
  saving: boolean;
}) {
  const statusTone =
    status === "Published"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : status === "Draft"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";

  return (
    <>
      <div className="space-y-3">
        {/* Luxury Obsidian Header Card */}
        <div className="overflow-hidden rounded-2xl border border-[#0A0A0A] bg-[#0A0A0A] text-white shadow-sm">
          <div className="flex items-center gap-3 p-3.5">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#D4AF37]/40 bg-[#1B1712]">
              {primaryImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={primaryImage} alt={name || "Product"} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-[10px] text-[#D4AF37]/70">No Photo</div>
              )}
              {imageCount > 1 && (
                <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-semibold text-[#D4AF37]">
                  +{imageCount - 1}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] font-semibold text-[#D4AF37]">
                  {sku || "NEW-SKU"}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusTone}`}>
                  {status}
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-white">
                {name.trim() || "Untitled Jewellery Design"}
              </p>
              <p className="truncate text-[11px] text-white/65">{metalLabel || "22K Yellow Gold"}</p>
              {slug && (
                <p className="mt-0.5 truncate font-mono text-[10px] text-[#D4AF37]/80">
                  PDP: /products/{slug}
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#14110D] px-3.5 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10px] tracking-wider text-white/65 uppercase">Active Selling Price</span>
              <span className="text-lg font-bold text-[#D4AF37]">{formatPrice(costing.effectiveSellingPrice)}</span>
            </div>
            {costing.isSellingPriceOverridden && (
              <p className="mt-0.5 text-right text-[10px] font-semibold text-amber-300">
                Manual Override (Calculated: {formatPrice(costing.calculatedFinalPrice)})
              </p>
            )}
            {variantCount > 0 && variantMinPrice > 0 && (
              <p className="mt-1 text-right text-[11px] text-white/70">
                {variantCount} variants:{" "}
                {variantMinPrice === variantMaxPrice
                  ? formatPrice(variantMinPrice)
                  : `${formatPrice(variantMinPrice)} – ${formatPrice(variantMaxPrice)}`}
              </p>
            )}
          </div>
        </div>

        {/* Live Weights & Cost Breakdown Card */}
        <div className="rounded-2xl border border-[#E6DFCF] bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EFE9DA] pb-2">
            <h3 className="text-[11px] font-semibold tracking-wider text-[#0A0A0A] uppercase">
              Live Product Summary
            </h3>
            {hasUnsavedChanges ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                Unsaved
              </span>
            ) : (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                Synced
              </span>
            )}
          </div>

          {/* Weights Grid */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-lg bg-[#FCFBF7] px-2.5 py-1.5">
              <span className="text-[10px] text-[#786D5E] uppercase">Gross Weight</span>
              <p className="font-semibold text-[#0A0A0A]">{costing.grossWeightGrams} g</p>
            </div>
            <div className="rounded-lg bg-[#FCFBF7] px-2.5 py-1.5">
              <span className="text-[10px] text-[#786D5E] uppercase">Net Metal Wt</span>
              <p className="font-semibold text-[#0A0A0A]">{costing.netMetalWeightGrams} g</p>
            </div>
            <div className="rounded-lg bg-[#FCFBF7] px-2.5 py-1.5">
              <span className="text-[10px] text-[#786D5E] uppercase">Diamond Weight</span>
              <p className="font-semibold text-[#0A0A0A]">{costing.totalDiamondCarats} ct</p>
            </div>
            <div className="rounded-lg bg-[#FCFBF7] px-2.5 py-1.5">
              <span className="text-[10px] text-[#786D5E] uppercase">Stone Weight</span>
              <p className="font-semibold text-[#0A0A0A]">{costing.totalStoneCarats} ct</p>
            </div>
          </div>

          {/* Material Breakdown */}
          <dl className="mt-3 space-y-1.5 border-t border-[#EFE9DA] pt-2.5 text-[11px]">
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Gold Value</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.goldValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Diamond Value</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.diamondValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Stone Value</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.stoneValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Other Material Value</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.otherMaterialValue)}</dd>
            </div>
            <div className="flex justify-between border-t border-dashed border-[#E6DFCF] pt-2">
              <dt className="text-[#786D5E]">
                Making Charges (
                {makingChargeType === "fixed"
                  ? "Fixed"
                  : makingChargeType === "per_gram"
                    ? `₹${makingChargeValue}/g`
                    : makingChargeType === "per_component"
                      ? "Per Component"
                      : `${makingChargeValue}%`}
                )
              </dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.makingCharges)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Additional Charges</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.totalAdditionalCharges)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">Subtotal (Pre-Tax)</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.subtotalBeforeTax)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#786D5E]">GST ({gstPercent}%)</dt>
              <dd className="font-semibold text-[#0A0A0A]">{formatPrice(costing.gstAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-[#E6DFCF] pt-2 font-semibold text-[#0A0A0A]">
              <dt>Final Calculated Price</dt>
              <dd>{formatPrice(costing.calculatedFinalPrice)}</dd>
            </div>
            <div className="flex justify-between font-bold text-[#7F5416]">
              <dt>Selling Price</dt>
              <dd>{formatPrice(costing.effectiveSellingPrice)}</dd>
            </div>
            {mrpPrice > 0 && (
              <div className="flex justify-between">
                <dt className="text-[#786D5E]">MRP</dt>
                <dd className="text-[#786D5E]">
                  <span className="line-through">{formatPrice(mrpPrice)}</span>
                  {costing.mrpDiscountPercent > 0 && (
                    <span className="ml-1.5 font-semibold text-emerald-700">
                      ({costing.mrpDiscountPercent}% off)
                    </span>
                  )}
                </dd>
              </div>
            )}
            {costPrice > 0 && costing.profitAmount !== null && (
              <div className="flex justify-between border-t border-[#EFE9DA] pt-2">
                <dt className="text-[#786D5E]">Profit Margin</dt>
                <dd className={`font-bold ${costing.profitAmount >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {formatPrice(costing.profitAmount)} ({costing.profitMarginPercent}%)
                </dd>
              </div>
            )}
          </dl>

          <button
            type="submit"
            disabled={saving}
            className="mt-4 w-full rounded-xl bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving
              ? mode === "edit"
                ? "Saving Changes..."
                : "Publishing Product..."
              : mode === "edit"
                ? "Save Changes"
                : "Publish Jewellery Product"}
          </button>

          {lastDraftSavedAt && (
            <p className="mt-2 text-center text-[10px] text-[#786D5E]">
              Draft auto-saved locally at {lastDraftSavedAt}
            </p>
          )}
        </div>
      </div>

      {/* Compact Sticky Mobile Price Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[#D4AF37]/40 bg-[#0A0A0A] px-4 py-3 text-white shadow-lg lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-white/70">
            {name.trim() || "New Product"} · {costing.netMetalWeightGrams}g net
          </p>
          <p className="text-sm font-bold text-[#D4AF37]">
            {formatPrice(costing.effectiveSellingPrice)}
            {costing.isSellingPriceOverridden && (
              <span className="ml-1.5 text-[10px] font-medium text-amber-300">(Manual)</span>
            )}
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="shrink-0 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A0A0A] disabled:opacity-50"
        >
          {saving ? "Saving..." : mode === "edit" ? "Save" : "Publish"}
        </button>
      </div>
    </>
  );
}
