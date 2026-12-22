"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";
import { findOtherRate, type JewelleryCostingResult } from "@/lib/jewelleryCosting";
import {
  builderCompactInputCls,
  builderInputCls,
  builderLabelCls,
  FieldHint,
} from "@/components/product-builder/CollapsibleSection";
import type { GoldRatesInput } from "@store/lib/goldPricing";
import type { MakingChargeMode } from "@store/lib/types";

export function PricingCalculatorSection({
  rates,
  costing,
  makingChargeType,
  makingChargeValue,
  stoneCharges,
  stoneSettingCharge,
  wastagePercent,
  wastageAmount,
  otherCharges,
  discountAmount,
  gstPercent,
  manualSellingPrice,
  mrpPrice,
  costPrice,
  hasComponents,
  onFieldChange,
  onClearManualSellingPrice,
  onUpdateBullionRates,
}: {
  rates: GoldRatesInput;
  costing: JewelleryCostingResult;
  makingChargeType: MakingChargeMode;
  makingChargeValue: string;
  stoneCharges: string;
  stoneSettingCharge: string;
  wastagePercent: string;
  wastageAmount: string;
  otherCharges: string;
  discountAmount: string;
  gstPercent: string;
  manualSellingPrice: string;
  mrpPrice: string;
  costPrice: string;
  hasComponents: boolean;
  onFieldChange: (field: string, value: string) => void;
  onClearManualSellingPrice: () => void;
  onUpdateBullionRates?: (nextRates: GoldRatesInput) => Promise<void>;
}) {
  const [editingRates, setEditingRates] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [draft24k, setDraft24k] = useState(String(rates.gold24kPer10g));
  const [draft18k, setDraft18k] = useState(String(rates.gold18kPer10g));
  const [draft14k, setDraft14k] = useState(String(rates.gold14kPer10g));
  const [draftSilver10g, setDraftSilver10g] = useState(String(findOtherRate(rates, "silver", 120, "g").rate * 10));
  const [draftPlatinum10g, setDraftPlatinum10g] = useState(String(findOtherRate(rates, "platinum", 3500, "g").rate * 10));
  const [draftDiamondCt, setDraftDiamondCt] = useState(String(findOtherRate(rates, "diamond", 65000, "ct").rate));

  const gold22kPer10g = Math.round(rates.gold24kPer10g * (22 / 24));
  const silver10g = findOtherRate(rates, "silver", 120, "g").rate * 10;
  const platinum10g = findOtherRate(rates, "platinum", 3500, "g").rate * 10;
  const diamondPerCt = findOtherRate(rates, "diamond", 65000, "ct").rate;

  const openRateEditor = () => {
    setDraft24k(String(rates.gold24kPer10g));
    setDraft18k(String(rates.gold18kPer10g));
    setDraft14k(String(rates.gold14kPer10g));
    setDraftSilver10g(String(silver10g));
    setDraftPlatinum10g(String(platinum10g));
    setDraftDiamondCt(String(diamondPerCt));
    setRateMsg(null);
    setEditingRates((prev) => !prev);
  };

  const handleSaveRates = async () => {
    if (!onUpdateBullionRates) return;
    setSavingRates(true);
    setRateMsg(null);
    try {
      const otherMetals = [...(rates.otherMetals ?? [])].filter(
        (m) => m.category !== "silver" && m.category !== "platinum" && m.category !== "diamond",
      );
      const sRate = Math.round(Number(draftSilver10g) || 0);
      const pRate = Math.round(Number(draftPlatinum10g) || 0);
      const dRate = Math.round(Number(draftDiamondCt) || 0);
      if (sRate > 0) {
        otherMetals.push({ id: "silver-999", category: "silver", name: "999 Fine Silver", unit: "per_10g", rate: sRate });
      }
      if (pRate > 0) {
        otherMetals.push({ id: "platinum-950", category: "platinum", name: "950 Platinum", unit: "per_10g", rate: pRate });
      }
      if (dRate > 0) {
        otherMetals.push({
          id: "diamond-vvs-ef",
          category: "diamond",
          name: "Natural Diamond (VVS-EF)",
          unit: "per_carat",
          rate: dRate,
        });
      }
      await onUpdateBullionRates({
        gold24kPer10g: Math.max(1000, Math.round(Number(draft24k) || rates.gold24kPer10g)),
        gold18kPer10g: Math.max(1000, Math.round(Number(draft18k) || rates.gold18kPer10g)),
        gold14kPer10g: Math.max(1000, Math.round(Number(draft14k) || rates.gold14kPer10g)),
        otherMetals,
      });
      setRateMsg("Bullion rates updated.");
      setEditingRates(false);
    } catch (err) {
      setRateMsg(err instanceof Error ? err.message : "Could not update rates.");
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* A. Live Bullion Rates Strip */}
      <div className="rounded-2xl border border-[#E5DEC9] bg-[#F7F4EC]/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#0A0A0A]">A. Live Bullion &amp; Metal Rates</p>
            <p className="text-[11px] text-[#786D5E]">Used automatically for dynamic gold, silver &amp; platinum costing</p>
          </div>
          {onUpdateBullionRates && (
            <button
              type="button"
              onClick={openRateEditor}
              className="rounded-xl border border-[#D4AF37]/60 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#7F5416] hover:bg-[#0A0A0A] hover:text-[#D4AF37]"
            >
              {editingRates ? "Close Rate Editor" : "Update Bullion Rates"}
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4 lg:grid-cols-7">
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">24K / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(rates.gold24kPer10g)}</p>
          </div>
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">22K / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(gold22kPer10g)}</p>
          </div>
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">18K / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(rates.gold18kPer10g)}</p>
          </div>
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">14K / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(rates.gold14kPer10g)}</p>
          </div>
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">Silver / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(silver10g)}</p>
          </div>
          <div className="rounded-xl border border-[#E6DFCF] bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#786D5E] uppercase">Platinum / 10g</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(platinum10g)}</p>
          </div>
          <div className="rounded-xl border border-[#D4AF37]/40 bg-white px-3 py-2">
            <span className="text-[10px] font-semibold text-[#7F5416] uppercase">Diamond / ct</span>
            <p className="mt-0.5 font-bold text-[#0A0A0A]">{formatPrice(diamondPerCt)}</p>
          </div>
        </div>

        {editingRates && (
          <div className="mt-3 grid gap-3 rounded-xl border border-[#D4AF37]/40 bg-white p-3.5 sm:grid-cols-3 lg:grid-cols-7">
            <label className={builderLabelCls}>
              24K / 10g (₹)
              <input
                type="number"
                value={draft24k}
                onChange={(e) => setDraft24k(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <label className={builderLabelCls}>
              18K / 10g (₹)
              <input
                type="number"
                value={draft18k}
                onChange={(e) => setDraft18k(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <label className={builderLabelCls}>
              14K / 10g (₹)
              <input
                type="number"
                value={draft14k}
                onChange={(e) => setDraft14k(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <label className={builderLabelCls}>
              Silver / 10g (₹)
              <input
                type="number"
                value={draftSilver10g}
                onChange={(e) => setDraftSilver10g(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <label className={builderLabelCls}>
              Platinum / 10g (₹)
              <input
                type="number"
                value={draftPlatinum10g}
                onChange={(e) => setDraftPlatinum10g(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <label className={builderLabelCls}>
              Diamond / ct (₹)
              <input
                type="number"
                value={draftDiamondCt}
                onChange={(e) => setDraftDiamondCt(e.target.value)}
                className={builderCompactInputCls}
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                disabled={savingRates}
                onClick={handleSaveRates}
                className="h-9 w-full rounded-lg bg-[#0A0A0A] px-3 text-xs font-semibold text-[#D4AF37] hover:opacity-90 disabled:opacity-50"
              >
                {savingRates ? "Saving..." : "Save Rates"}
              </button>
            </div>
          </div>
        )}
        {rateMsg && <p className="mt-2 text-xs font-medium text-emerald-700">{rateMsg}</p>}
      </div>

      {/* B. Automatic Material Calculation */}
      <div className="grid gap-3 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4 sm:grid-cols-5">
        <div>
          <span className="text-[11px] font-medium text-[#786D5E] uppercase">Gold Value</span>
          <p className="mt-1 text-sm font-semibold text-[#0A0A0A]">{formatPrice(costing.goldValue)}</p>
        </div>
        <div>
          <span className="text-[11px] font-medium text-[#786D5E] uppercase">Diamond Value</span>
          <p className="mt-1 text-sm font-semibold text-[#0A0A0A]">{formatPrice(costing.diamondValue)}</p>
        </div>
        <div>
          <span className="text-[11px] font-medium text-[#786D5E] uppercase">Stone Value</span>
          <p className="mt-1 text-sm font-semibold text-[#0A0A0A]">{formatPrice(costing.stoneValue)}</p>
        </div>
        <div>
          <span className="text-[11px] font-medium text-[#786D5E] uppercase">Silver &amp; Other</span>
          <p className="mt-1 text-sm font-semibold text-[#0A0A0A]">{formatPrice(costing.otherMaterialValue)}</p>
        </div>
        <div className="border-t border-[#E6DFCF] pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
          <span className="text-[11px] font-semibold text-[#7F5416] uppercase">Total Material Cost</span>
          <p className="mt-1 text-base font-bold text-[#0A0A0A]">{formatPrice(costing.totalMaterialCost)}</p>
        </div>
      </div>

      {/* C, D, E. Making Charges, Additional Charges & Tax */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={builderLabelCls}>
          Making Charge Mode
          <select
            value={makingChargeType}
            onChange={(e) => onFieldChange("makingChargeType", e.target.value)}
            className={builderInputCls}
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount (₹)</option>
            <option value="per_gram">Per Gram (₹/g)</option>
            {hasComponents && <option value="per_component">Per Component Sum</option>}
          </select>
        </label>

        <label className={builderLabelCls}>
          Making Value ({makingChargeType === "percentage" ? "%" : makingChargeType === "per_gram" ? "₹/g" : "₹"})
          <input
            type="number"
            min={0}
            step={makingChargeType === "percentage" ? "0.5" : "50"}
            disabled={makingChargeType === "per_component"}
            value={makingChargeValue}
            onChange={(e) => onFieldChange("makingChargePercent", e.target.value)}
            className={`${builderInputCls} disabled:opacity-60`}
          />
        </label>

        <label className={builderLabelCls}>
          Stone / Gem Charges (₹)
          <FieldHint text="Additional base stone charges when not using individual stone components" />
          <input
            type="number"
            min={0}
            step={500}
            value={stoneCharges}
            onChange={(e) => onFieldChange("stoneCharges", e.target.value)}
            className={builderInputCls}
          />
        </label>

        <label className={builderLabelCls}>
          Stone Setting Charge (₹)
          <input
            type="number"
            min={0}
            step={100}
            value={stoneSettingCharge}
            onChange={(e) => onFieldChange("stoneSettingCharge", e.target.value)}
            className={builderInputCls}
          />
        </label>

        <label className={builderLabelCls}>
          Wastage (%)
          <input
            type="number"
            min={0}
            max={50}
            step="0.5"
            value={wastagePercent}
            onChange={(e) => onFieldChange("wastagePercent", e.target.value)}
            className={builderInputCls}
          />
        </label>

        <label className={builderLabelCls}>
          Wastage Override (₹)
          <FieldHint text="Optional fixed wastage amount; overrides Wastage % when > 0" />
          <input
            type="number"
            min={0}
            step={100}
            value={wastageAmount}
            onChange={(e) => onFieldChange("wastageAmount", e.target.value)}
            placeholder="0"
            className={builderInputCls}
          />
        </label>

        <label className={builderLabelCls}>
          Other Charges (₹)
          <input
            type="number"
            min={0}
            step={100}
            value={otherCharges}
            onChange={(e) => onFieldChange("otherCharges", e.target.value)}
            className={builderInputCls}
          />
        </label>

        <label className={builderLabelCls}>
          Pre-Tax Discount (₹)
          <input
            type="number"
            min={0}
            step={100}
            value={discountAmount}
            onChange={(e) => onFieldChange("discountAmount", e.target.value)}
            className={builderInputCls}
          />
        </label>
      </div>

      {/* F. Selling Price, Manual Override, MRP, Tax & Profit Margin */}
      <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#FCFBF7] p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-[#E6DFCF] bg-white p-3">
            <span className="text-[11px] font-semibold text-[#786D5E] uppercase">Calculated Final Price</span>
            <p className="mt-1 text-lg font-bold text-[#0A0A0A]">{formatPrice(costing.calculatedFinalPrice)}</p>
            <p className="mt-0.5 text-[11px] text-[#786D5E]">
              Incl. {gstPercent}% GST ({formatPrice(costing.gstAmount)})
            </p>
          </div>

          <label className={builderLabelCls}>
            Manual Selling Price (₹)
            <FieldHint text="Leave blank or click Use Calculated to follow automatic pricing. Never overwritten silently." />
            <div className="mt-1.5 flex gap-1.5">
              <input
                type="number"
                min={0}
                value={manualSellingPrice}
                onChange={(e) => onFieldChange("manualSellingPrice", e.target.value)}
                placeholder={String(costing.calculatedFinalPrice)}
                className="h-10 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-sm font-bold text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
              />
              {costing.isSellingPriceOverridden && (
                <button
                  type="button"
                  onClick={onClearManualSellingPrice}
                  title="Clear manual override and use calculated price"
                  className="h-10 shrink-0 rounded-xl border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  Auto
                </button>
              )}
            </div>
            {costing.isSellingPriceOverridden ? (
              <span className="mt-1 block text-[10px] font-semibold normal-case text-amber-700">
                Manual Override (
                {costing.sellingPriceOverrideDiff > 0
                  ? `+${formatPrice(costing.sellingPriceOverrideDiff)}`
                  : `-${formatPrice(Math.abs(costing.sellingPriceOverrideDiff))}`}
                )
              </span>
            ) : (
              <span className="mt-1 block text-[10px] font-normal normal-case text-emerald-700">
                Following calculated price
              </span>
            )}
          </label>

          <label className={builderLabelCls}>
            MRP / Compare-at (₹)
            <input
              type="number"
              min={0}
              value={mrpPrice}
              onChange={(e) => onFieldChange("compareAtPrice", e.target.value)}
              placeholder="Optional MRP"
              className={builderInputCls}
            />
            {costing.mrpDiscountPercent > 0 && (
              <span className="mt-1 block text-[10px] font-semibold normal-case text-emerald-700">
                {costing.mrpDiscountPercent}% off ({formatPrice(costing.mrpDiscountAmount)} saved)
              </span>
            )}
          </label>

          <label className={builderLabelCls}>
            GST (%)
            <input
              type="number"
              min={0}
              max={28}
              step="0.5"
              value={gstPercent}
              onChange={(e) => onFieldChange("gstPercent", e.target.value)}
              className={builderInputCls}
            />
            <span className="mt-1 block text-[10px] font-normal normal-case text-[#786D5E]">
              Tax: {formatPrice(costing.gstAmount)}
            </span>
          </label>

          <label className={builderLabelCls}>
            Cost Price (₹ Internal)
            <input
              type="number"
              min={0}
              value={costPrice}
              onChange={(e) => onFieldChange("purchaseCost", e.target.value)}
              placeholder="Optional cost"
              className={builderInputCls}
            />
            {costing.profitAmount !== null && (
              <span
                className={`mt-1 block text-[10px] font-semibold normal-case ${
                  costing.profitAmount >= 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                Margin: {formatPrice(costing.profitAmount)} ({costing.profitMarginPercent}%)
              </span>
            )}
          </label>
        </div>

        {/* Complete 6-part Costing Breakdown */}
        <div className="mt-4 grid gap-2 border-t border-[#E6DFCF] pt-3 text-xs sm:grid-cols-6">
          <div>
            <span className="text-[#786D5E]">1. Material Cost</span>
            <p className="font-semibold text-[#0A0A0A]">{formatPrice(costing.totalMaterialCost)}</p>
          </div>
          <div>
            <span className="text-[#786D5E]">2. Making Charges</span>
            <p className="font-semibold text-[#0A0A0A]">{formatPrice(costing.makingCharges)}</p>
          </div>
          <div>
            <span className="text-[#786D5E]">3. Additional / Net</span>
            <p className="font-semibold text-[#0A0A0A]">{formatPrice(costing.totalAdditionalCharges)}</p>
          </div>
          <div>
            <span className="text-[#786D5E]">4. Tax (GST)</span>
            <p className="font-semibold text-[#0A0A0A]">{formatPrice(costing.gstAmount)}</p>
          </div>
          <div>
            <span className="text-[#786D5E]">5. Calculated Price</span>
            <p className="font-semibold text-[#0A0A0A]">{formatPrice(costing.calculatedFinalPrice)}</p>
          </div>
          <div>
            <span className="text-[#786D5E]">6. Active Selling Price</span>
            <p className="font-bold text-[#7F5416]">
              {formatPrice(costing.effectiveSellingPrice)}
              {costing.isSellingPriceOverridden ? " (Manual)" : ""}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
