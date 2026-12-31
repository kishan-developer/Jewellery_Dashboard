"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";
import {
  calcComponentCost,
  findOtherRate,
  getRateForPurity,
  mulMoney,
  round3,
} from "@/lib/jewelleryCosting";
import {
  builderCompactInputCls,
  builderLabelCls,
} from "@/components/product-builder/CollapsibleSection";
import { WeightInput } from "@/components/product-builder/WeightInput";
import type { GoldRatesInput } from "@store/lib/goldPricing";
import type { MakingChargeMode, MaterialComponentType, MetalComponent } from "@store/lib/types";

const DIAMOND_TYPE_OPTIONS = [
  "Natural",
  "Lab Grown",
  "CVD Lab Grown",
  "Solitaire",
  "Polki (Uncut)",
  "Rose Cut",
] as const;

const DIAMOND_QUALITY_OPTIONS = [
  "VVS-EF",
  "VVS1-D",
  "VS-GH",
  "FG-SI",
  "GH-SI",
  "IJ-SI",
] as const;

const MATERIAL_META: Record<
  MaterialComponentType,
  { label: string; badgeCls: string; defaultUnit: "g" | "ct" }
> = {
  gold: { label: "Gold", badgeCls: "border-amber-300 bg-amber-50 text-amber-900", defaultUnit: "g" },
  diamond: { label: "Diamond", badgeCls: "border-sky-300 bg-sky-50 text-sky-900", defaultUnit: "ct" },
  silver: { label: "Silver", badgeCls: "border-slate-300 bg-slate-100 text-slate-800", defaultUnit: "g" },
  platinum: { label: "Platinum", badgeCls: "border-indigo-200 bg-indigo-50 text-indigo-900", defaultUnit: "g" },
  gemstone: { label: "Color Stone", badgeCls: "border-emerald-300 bg-emerald-50 text-emerald-900", defaultUnit: "ct" },
  custom: { label: "Custom / Other", badgeCls: "border-[#D4AF37]/50 bg-[#F7F4EC] text-[#7F5416]", defaultUnit: "g" },
};

function uid() {
  return `mc-${Math.random().toString(36).slice(2, 8)}`;
}

export function getGoldRatePerGram(
  purityOrLabel: string | undefined,
  purityPct: number | undefined,
  rates: GoldRatesInput,
): number {
  return getRateForPurity(purityOrLabel, purityPct, rates);
}

export function summarizeMetalComponents(
  components: MetalComponent[],
  gstPercent: number,
  fallbackMakingPercent: number,
  rates: GoldRatesInput = { gold24kPer10g: 130550, gold18kPer10g: 94950, gold14kPer10g: 73850 },
  makingChargeType: MakingChargeMode = "percentage",
  makingChargeValue?: number,
) {
  let totalNetGrams = 0;
  let totalGrossGrams = 0;
  let totalDiamondCarats = 0;
  let goldValue = 0;
  let diamondValue = 0;
  let stoneValue = 0;
  let silverValue = 0;
  let otherMetalsValue = 0;
  let totalMetalAndStoneValue = 0;
  let totalMakingCharges = 0;
  let hasComponentMaking = false;

  for (const comp of components) {
    const breakdown = calcComponentCost(comp, rates);
    totalNetGrams += breakdown.netGrams;
    totalGrossGrams += breakdown.grossGrams;

    if (comp.materialType === "diamond") {
      totalDiamondCarats += comp.weightUnit === "ct" ? Number(comp.netWeight) || 0 : (Number(comp.netWeight) || 0) * 5;
    }

    const baseVal = breakdown.effectivePrice;
    totalMetalAndStoneValue += baseVal;

    if (comp.materialType === "gold") goldValue += baseVal;
    else if (comp.materialType === "diamond") diamondValue += baseVal;
    else if (comp.materialType === "gemstone") stoneValue += baseVal;
    else if (comp.materialType === "silver") silverValue += baseVal;
    else otherMetalsValue += baseVal;

    if (breakdown.makingAmount > 0) {
      hasComponentMaking = true;
      totalMakingCharges += breakdown.makingAmount;
    }
  }

  const effectiveMakingVal = makingChargeValue != null ? Math.max(0, Number(makingChargeValue) || 0) : Math.max(0, Number(fallbackMakingPercent) || 0);
  const preciousBase = goldValue + silverValue;
  if (makingChargeType === "fixed") {
    totalMakingCharges = Math.round(effectiveMakingVal);
  } else if (makingChargeType === "per_gram") {
    totalMakingCharges = mulMoney(totalNetGrams, effectiveMakingVal);
  } else if (makingChargeType === "per_component") {
    // Keep component sum
  } else if (!hasComponentMaking || effectiveMakingVal > 0) {
    totalMakingCharges = Math.round((preciousBase * effectiveMakingVal) / 100);
  }

  const subtotal = Math.round(totalMetalAndStoneValue + totalMakingCharges);
  const gst = Math.round((subtotal * (Number(gstPercent) || 0)) / 100);
  const totalWithGst = subtotal + gst;

  return {
    totalNetGrams: round3(totalNetGrams),
    totalGrossGrams: round3(totalGrossGrams),
    totalDiamondCarats: round3(totalDiamondCarats),
    goldValue: Math.round(goldValue),
    diamondValue: Math.round(diamondValue),
    stoneValue: Math.round(stoneValue),
    silverValue: Math.round(silverValue),
    otherMetalsValue: Math.round(otherMetalsValue),
    totalMetalAndStoneValue: Math.round(totalMetalAndStoneValue),
    totalMakingCharges: Math.round(totalMakingCharges),
    subtotal,
    gst,
    totalWithGst,
  };
}

function createPresetComponent(type: MaterialComponentType, rates: GoldRatesInput): MetalComponent {
  if (type === "gold") {
    const rate = getGoldRatePerGram("18K", 75, rates);
    const netWeight = 4.0;
    return {
      id: uid(),
      materialType: "gold",
      name: "18K Yellow Gold",
      purity: "18K",
      purityPercentage: 75,
      colour: "Yellow Gold",
      grossWeight: 4.2,
      netWeight,
      weightUnit: "g",
      ratePerUnit: rate,
      price: mulMoney(netWeight, rate),
      isManualPriceOverride: false,
      useLiveRate: true,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      finish: "High Polish",
    };
  }
  if (type === "diamond") {
    const live = findOtherRate(rates, "diamond", 65000, "ct");
    const netWeight = 0.45;
    const basePrice = mulMoney(netWeight, live.rate);
    return {
      id: uid(),
      materialType: "diamond",
      name: live.name || "Natural Diamond",
      diamondType: "Natural",
      purity: "VVS-EF",
      quality: "VVS-EF",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "ct",
      ratePerUnit: live.rate,
      price: basePrice,
      isManualPriceOverride: false,
      useLiveRate: true,
      makingChargeType: "fixed",
      makingChargeValue: 0,
    };
  }
  if (type === "silver") {
    const live = findOtherRate(rates, "silver", 120, "g");
    const netWeight = 2.0;
    return {
      id: uid(),
      materialType: "silver",
      name: live.name || "925 Sterling Silver",
      purity: "925",
      purityPercentage: 92.5,
      colour: "Silver",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "g",
      ratePerUnit: live.rate,
      price: mulMoney(netWeight, live.rate),
      isManualPriceOverride: false,
      useLiveRate: false,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      finish: "Rhodium Plated",
    };
  }
  if (type === "platinum") {
    const live = findOtherRate(rates, "platinum", 3500, "g");
    const netWeight = 3.0;
    return {
      id: uid(),
      materialType: "platinum",
      name: live.name || "950 Platinum",
      purity: "950",
      purityPercentage: 95,
      colour: "White Platinum",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "g",
      ratePerUnit: live.rate,
      price: mulMoney(netWeight, live.rate),
      isManualPriceOverride: false,
      useLiveRate: false,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      finish: "High Polish",
    };
  }
  if (type === "gemstone") {
    const live = findOtherRate(rates, "stone", 18000, "ct");
    const netWeight = 0.25;
    return {
      id: uid(),
      materialType: "gemstone",
      name: live.name || "Color Stone",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "ct",
      ratePerUnit: live.rate,
      price: mulMoney(netWeight, live.rate),
      isManualPriceOverride: false,
      useLiveRate: true,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      colorStone: "Emerald",
    };
  }
  return {
    id: uid(),
    materialType: "custom",
    name: "Custom Metal / Material",
    customMaterialName: "Custom Alloy / Kundan Foil",
    purity: "Custom",
    purityPercentage: 100,
    colour: "Antique Gold",
    grossWeight: 1.0,
    netWeight: 1.0,
    weightUnit: "g",
    ratePerUnit: 2500,
    price: 2500,
    isManualPriceOverride: false,
    useLiveRate: false,
    makingChargeType: "fixed",
    makingChargeValue: 0,
  };
}

export function MultiMetalEditor({
  components,
  liveRates,
  gstPercent,
  fallbackMakingPercent,
  makingChargeType = "percentage",
  makingChargeValue,
  autoSync = false,
  onToggleAutoSync,
  onChange,
  onSyncTotals,
}: {
  components: MetalComponent[];
  liveRates: GoldRatesInput;
  gstPercent: number;
  fallbackMakingPercent: number;
  makingChargeType?: MakingChargeMode;
  makingChargeValue?: number;
  autoSync?: boolean;
  onToggleAutoSync?: (enabled: boolean) => void;
  onChange: (next: MetalComponent[]) => void;
  onSyncTotals: (summary: ReturnType<typeof summarizeMetalComponents>) => void;
}) {
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<string, boolean>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const summary = summarizeMetalComponents(
    components,
    gstPercent,
    fallbackMakingPercent,
    liveRates,
    makingChargeType,
    makingChargeValue,
  );
  const card5MakingLabel =
    makingChargeType === "fixed"
      ? "Fixed"
      : makingChargeType === "per_gram"
        ? `₹${Number(makingChargeValue ?? 0).toLocaleString("en-IN")}/g`
        : makingChargeType === "per_component"
          ? "Per Component"
          : `${makingChargeValue ?? fallbackMakingPercent}%`;

  const addComponent = (type: MaterialComponentType) => {
    const created = createPresetComponent(type, liveRates);
    if (type === "custom") {
      setExpandedAdvanced((prev) => ({ ...prev, [created.id]: true }));
    }
    onChange([...components, created]);
  };

  const updateComponent = (id: string, patch: Partial<MetalComponent>) => {
    onChange(
      components.map((comp) => {
        if (comp.id !== id) return comp;
        const next: MetalComponent = { ...comp, ...patch };

        const priceEditedDirectly =
          "price" in patch && !("netWeight" in patch) && !("ratePerUnit" in patch) && !("isManualPriceOverride" in patch);

        if (priceEditedDirectly) {
          next.isManualPriceOverride = true;
          return next;
        }

        if (next.materialType === "gold" && next.useLiveRate) {
          next.ratePerUnit = getGoldRatePerGram(next.purity, next.purityPercentage, liveRates);
        } else if (next.materialType === "diamond" && next.useLiveRate !== false) {
          next.ratePerUnit = findOtherRate(liveRates, "diamond", 65000, "ct").rate;
        } else if (next.materialType === "gemstone" && next.useLiveRate !== false) {
          next.ratePerUnit = findOtherRate(liveRates, "stone", 18000, "ct").rate;
        }

        if (!next.isManualPriceOverride && (next.ratePerUnit ?? 0) > 0) {
          next.price = mulMoney(Number(next.netWeight) || 0, Number(next.ratePerUnit) || 0);
        }

        return next;
      }),
    );
  };

  const resetComponentOverride = (id: string) => {
    onChange(
      components.map((comp) => {
        if (comp.id !== id) return comp;
        const breakdown = calcComponentCost({ ...comp, isManualPriceOverride: false }, liveRates);
        return {
          ...comp,
          isManualPriceOverride: false,
          price: breakdown.autoPrice,
        };
      }),
    );
  };

  const moveComponent = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= components.length) return;
    const next = [...components];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  const duplicateComponent = (comp: MetalComponent) => {
    const copy: MetalComponent = {
      ...comp,
      id: uid(),
      name: `${comp.name} (Copy)`,
    };
    onChange([...components, copy]);
  };

  const confirmRemoveComponent = (id: string) => {
    onChange(components.filter((c) => c.id !== id));
    setPendingDeleteId(null);
  };

  const switchMaterialType = (id: string, nextType: MaterialComponentType) => {
    const preset = createPresetComponent(nextType, liveRates);
    onChange(
      components.map((comp) => {
        if (comp.id !== id) return comp;
        return {
          ...preset,
          id: comp.id,
        };
      }),
    );
  };

  return (
    <div className="space-y-4">
      {/* Quick-add Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DEC9] bg-[#F7F4EC]/70 p-3.5">
        <div>
          <p className="text-xs font-semibold text-[#0A0A0A]">Add Metals, Diamonds &amp; Stones</p>
          <p className="text-[11px] text-[#786D5E]">
            Build multi-material jewellery with per-component weight, rate, making charge &amp; manual price overrides
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => addComponent("gold")}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
          >
            + Gold
          </button>
          <button
            type="button"
            onClick={() => addComponent("diamond")}
            className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100"
          >
            + Diamond
          </button>
          <button
            type="button"
            onClick={() => addComponent("silver")}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200"
          >
            + Silver
          </button>
          <button
            type="button"
            onClick={() => addComponent("gemstone")}
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
          >
            + Color Stone
          </button>
          <button
            type="button"
            onClick={() => addComponent("custom")}
            className="rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
          >
            + Custom Metal / Material
          </button>
        </div>
      </div>

      {components.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DFD7C4] bg-[#FCFBF7] px-4 py-6 text-center text-xs text-[#786D5E]">
          No multi-metal components added yet. Use the quick buttons above to combine <strong>Gold</strong>,{" "}
          <strong>Diamond</strong>, <strong>Silver</strong>, <strong>Color Stones</strong>, or{" "}
          <strong>Custom Materials</strong> in this product.
        </div>
      ) : (
        <div className="space-y-3">
          {components.map((comp, idx) => {
            const meta = MATERIAL_META[comp.materialType] ?? MATERIAL_META.custom;
            const isAdvOpen = Boolean(expandedAdvanced[comp.id]);
            const cost = calcComponentCost(comp, liveRates);
            const netGramsEquiv = comp.weightUnit === "ct" ? round3((Number(comp.netWeight) || 0) * 0.2) : null;

            return (
              <div
                key={comp.id}
                className="rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-4 transition-colors hover:border-[#D4AF37]/60"
              >
                {/* Component Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#0A0A0A] text-[10px] font-semibold text-[#D4AF37]">
                      {idx + 1}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeCls}`}>
                      {comp.materialType === "custom" && comp.customMaterialName
                        ? comp.customMaterialName
                        : meta.label}
                    </span>
                    <span className="text-xs font-semibold text-[#0A0A0A]">{comp.name || "Untitled Component"}</span>
                    {comp.materialType === "diamond" && comp.diamondType && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200">
                        {comp.diamondType}
                      </span>
                    )}
                    {comp.materialType === "diamond" && (comp.quality || comp.purity) && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200">
                        {comp.quality || comp.purity}
                      </span>
                    )}
                    <span className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-bold text-[#7F5416] ring-1 ring-[#E6DFCF]">
                      {formatPrice(cost.effectivePrice)}
                    </span>
                    {cost.isOverridden && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Manual Override ({cost.overrideDiff > 0 ? `+${formatPrice(cost.overrideDiff)}` : `-${formatPrice(Math.abs(cost.overrideDiff))}`} vs auto {formatPrice(cost.autoPrice)})
                        <button
                          type="button"
                          onClick={() => resetComponentOverride(comp.id)}
                          className="underline hover:text-amber-950"
                        >
                          Reset
                        </button>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {comp.materialType !== "diamond" && comp.materialType !== "gemstone" && (
                      <button
                        type="button"
                        onClick={() => setExpandedAdvanced((prev) => ({ ...prev, [comp.id]: !prev[comp.id] }))}
                        className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
                      >
                        {isAdvOpen ? "Hide Advanced" : "Advanced Fields"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveComponent(idx, -1)}
                      title="Move up"
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-1 text-[11px] text-[#786D5E] hover:text-[#0A0A0A] disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === components.length - 1}
                      onClick={() => moveComponent(idx, 1)}
                      title="Move down"
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-1 text-[11px] text-[#786D5E] hover:text-[#0A0A0A] disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateComponent(comp)}
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-1 text-[11px] text-[#786D5E] hover:text-[#0A0A0A]"
                    >
                      Duplicate
                    </button>
                    {pendingDeleteId === comp.id ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => confirmRemoveComponent(comp.id)}
                          className="text-[11px] font-semibold text-rose-700 hover:underline"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="text-[11px] text-[#786D5E] hover:text-[#0A0A0A]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(comp.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {comp.materialType === "diamond" || comp.materialType === "gemstone" ? (() => {
                  const isStone = comp.materialType === "gemstone";
                  const liveUnitRate = findOtherRate(
                    liveRates,
                    isStone ? "stone" : "diamond",
                    isStone ? 18000 : 65000,
                    "ct",
                  ).rate;
                  const isManual = Boolean(comp.isManualPriceOverride);
                  const currentDisplayPrice = isManual
                    ? Math.max(0, Math.round(Number(comp.price) || 0))
                    : cost.effectivePrice;

                  return (
                    <div
                      className={`mt-3 grid items-start gap-2.5 sm:grid-cols-2 ${
                        isStone ? "lg:grid-cols-5" : "lg:grid-cols-3"
                      }`}
                    >
                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                          Material Type
                        </span>
                        <select
                          value={comp.materialType}
                          onChange={(e) =>
                            switchMaterialType(comp.id, e.target.value as MaterialComponentType)
                          }
                          className={builderCompactInputCls}
                        >
                          <option value="gold">Gold</option>
                          <option value="diamond">Diamond</option>
                          <option value="silver">Silver</option>
                          <option value="gemstone">Color Stone</option>
                          <option value="custom">Custom / Other</option>
                        </select>
                      </label>

                      {!isStone && (
                        <>
                          <label className="flex flex-col">
                            <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                              Diamond Type
                            </span>
                            <input
                              type="text"
                              list={`diamond-type-list-${comp.id}`}
                              maxLength={60}
                              value={comp.diamondType ?? ""}
                              onChange={(e) => {
                                const nextType = e.target.value;
                                const trimmed = nextType.trim();
                                const isDefaultName =
                                  !comp.name ||
                                  comp.name === "Diamond" ||
                                  comp.name === "Natural Diamond" ||
                                  DIAMOND_TYPE_OPTIONS.some(
                                    (opt) => comp.name === opt || comp.name === `${opt} Diamond`,
                                  );
                                updateComponent(comp.id, {
                                  diamondType: nextType,
                                  ...(isDefaultName
                                    ? { name: trimmed ? `${trimmed} Diamond` : "Diamond" }
                                    : {}),
                                });
                              }}
                              placeholder="Natural / Lab Grown"
                              className={builderCompactInputCls}
                            />
                            <datalist id={`diamond-type-list-${comp.id}`}>
                              {DIAMOND_TYPE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt} />
                              ))}
                            </datalist>
                          </label>

                          <label className="flex flex-col">
                            <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                              Purity / Quality
                            </span>
                            <input
                              type="text"
                              list={`diamond-quality-list-${comp.id}`}
                              maxLength={60}
                              value={comp.quality ?? comp.purity ?? ""}
                              onChange={(e) => {
                                const nextQuality = e.target.value;
                                updateComponent(comp.id, {
                                  quality: nextQuality,
                                  purity: nextQuality,
                                });
                              }}
                              placeholder="e.g. VVS-EF / FG-SI"
                              className={builderCompactInputCls}
                            />
                            <datalist id={`diamond-quality-list-${comp.id}`}>
                              {DIAMOND_QUALITY_OPTIONS.map((opt) => (
                                <option key={opt} value={opt} />
                              ))}
                            </datalist>
                          </label>
                        </>
                      )}

                      {isStone && (
                        <label className="flex flex-col">
                          <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                            Stone Name *
                          </span>
                          <input
                            type="text"
                            value={comp.name}
                            onChange={(e) =>
                              updateComponent(comp.id, { name: e.target.value, colorStone: e.target.value })
                            }
                            placeholder="Emerald / Coral"
                            className={builderCompactInputCls}
                          />
                        </label>
                      )}

                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                          <span>{isStone ? "Weight (ct) *" : "Diamond Wt (ct) *"}</span>
                          {netGramsEquiv != null && (
                            <span className="font-normal normal-case text-[#786D5E]">{netGramsEquiv}g</span>
                          )}
                        </span>
                        <WeightInput
                          value={comp.netWeight}
                          onChange={(weight) => {
                            updateComponent(comp.id, {
                              netWeight: weight,
                              grossWeight: weight,
                              weightUnit: "ct",
                              ratePerUnit: liveUnitRate,
                              useLiveRate: true,
                              makingChargeValue: 0,
                            });
                          }}
                          placeholder="e.g. 1.756"
                          className={builderCompactInputCls}
                        />
                      </label>

                      <div className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                          Price Mode
                        </span>
                        <div className="mt-1 grid h-8 grid-cols-2 gap-1 rounded-lg border border-[#E5DEC9] bg-white p-0.5">
                          <button
                            type="button"
                            aria-pressed={!isManual}
                            onClick={() => resetComponentOverride(comp.id)}
                            className={`rounded-md text-[10px] font-semibold transition-colors ${
                              !isManual
                                ? "bg-[#F7F4EC] text-[#7F5416] ring-1 ring-[#D4AF37]/60"
                                : "text-[#786D5E] hover:text-[#0A0A0A]"
                            }`}
                          >
                            Auto
                          </button>
                          <button
                            type="button"
                            aria-pressed={isManual}
                            onClick={() =>
                              updateComponent(comp.id, {
                                isManualPriceOverride: true,
                                price: currentDisplayPrice,
                              })
                            }
                            className={`rounded-md text-[10px] font-semibold transition-colors ${
                              isManual
                                ? "bg-[#F7F4EC] text-[#7F5416] ring-1 ring-[#D4AF37]/60"
                                : "text-[#786D5E] hover:text-[#0A0A0A]"
                            }`}
                          >
                            Manual
                          </button>
                        </div>
                      </div>

                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                          <span>{isStone ? "Stone Price (₹)" : "Diamond Price (₹)"}</span>
                          <span className="font-normal normal-case text-[#786D5E]">
                            {formatPrice(liveUnitRate)}/ct
                          </span>
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          readOnly={!isManual}
                          value={currentDisplayPrice}
                          onChange={(e) => {
                            if (!isManual) return;
                            updateComponent(comp.id, {
                              isManualPriceOverride: true,
                              price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            });
                          }}
                          className={`${builderCompactInputCls} font-bold text-[#7F5416] ${
                            !isManual ? "cursor-not-allowed bg-[#F7F4EC]/60" : ""
                          }`}
                        />
                      </label>
                    </div>
                  );
                })() : (
                  <>
                {/* Row 1: Identity & Purity */}
                <div className="mt-3 grid items-start gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                      Material Type
                    </span>
                    <select
                      value={comp.materialType}
                      onChange={(e) =>
                        switchMaterialType(comp.id, e.target.value as MaterialComponentType)
                      }
                      className={builderCompactInputCls}
                    >
                      <option value="gold">Gold</option>
                      <option value="diamond">Diamond</option>
                      <option value="silver">Silver</option>
                      <option value="gemstone">Color Stone</option>
                      <option value="custom">Custom / Other</option>
                    </select>
                  </label>

                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                      Component Title *
                    </span>
                    <input
                      type="text"
                      value={comp.name}
                      onChange={(e) => updateComponent(comp.id, { name: e.target.value })}
                      placeholder="e.g. 18K Yellow Gold"
                      className={builderCompactInputCls}
                    />
                  </label>

                  {comp.materialType === "custom" ? (
                    <label className="flex flex-col">
                      <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                        Custom Material
                      </span>
                      <input
                        type="text"
                        value={comp.customMaterialName ?? ""}
                        onChange={(e) => updateComponent(comp.id, { customMaterialName: e.target.value })}
                        placeholder="e.g. Palladium, Kundan"
                        className={builderCompactInputCls}
                      />
                    </label>
                  ) : comp.materialType === "gold" ? (
                    <label className="flex flex-col">
                      <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                        Purity / Grade
                      </span>
                      <select
                        value={comp.purity ?? "18K"}
                        onChange={(e) => {
                          const val = e.target.value;
                          const pctMap: Record<string, number> = {
                            "24K": 99.9,
                            "18K": 75,
                            "14K": 58.5,
                          };
                          updateComponent(comp.id, {
                            purity: val,
                            purityPercentage: pctMap[val] ?? comp.purityPercentage,
                          });
                        }}
                        className={builderCompactInputCls}
                      >
                        {!["24K", "18K", "14K"].includes(comp.purity ?? "") && comp.purity && (
                          <option value={comp.purity}>{comp.purity}</option>
                        )}
                        <option value="24K">24K (99.9%)</option>
                        <option value="18K">18K (75.0%)</option>
                        <option value="14K">14K (58.5%)</option>
                      </select>
                    </label>
                  ) : (
                    <label className="flex flex-col">
                      <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                        Purity / Grade
                      </span>
                      <input
                        type="text"
                        value={comp.purity ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          const upper = val.toUpperCase();
                          const inferredPct = upper.includes("24K")
                            ? 99.9
                            : upper.includes("18K")
                              ? 75
                              : upper.includes("14K")
                                ? 58.5
                                : upper.includes("925")
                                  ? 92.5
                                  : upper.includes("950")
                                    ? 95
                                    : upper.includes("999")
                                      ? 99.9
                                      : comp.purityPercentage;
                          updateComponent(comp.id, { purity: val, purityPercentage: inferredPct });
                        }}
                        placeholder="999 / 925 / Natural"
                        className={builderCompactInputCls}
                      />
                    </label>
                  )}

                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                      Colour / Tone
                    </span>
                    <input
                      type="text"
                      value={comp.colour ?? ""}
                      onChange={(e) => updateComponent(comp.id, { colour: e.target.value })}
                      placeholder="Yellow Gold / Silver"
                      className={builderCompactInputCls}
                    />
                  </label>
                </div>

                {/* Row 2: Size, Weight(s) & Rate */}
                <div
                  className={`mt-2.5 grid items-start gap-2.5 sm:grid-cols-2 ${
                    comp.materialType === "gold" ? "lg:grid-cols-5" : "lg:grid-cols-4"
                  }`}
                >
                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                      Size / Length
                    </span>
                    <input
                      type="text"
                      value={comp.sizeOrLength ?? ""}
                      onChange={(e) => updateComponent(comp.id, { sizeOrLength: e.target.value })}
                      placeholder="Size 14 / 45 cm"
                      className={builderCompactInputCls}
                    />
                  </label>

                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                      Weight Unit
                    </span>
                    <select
                      value={comp.weightUnit}
                      onChange={(e) => updateComponent(comp.id, { weightUnit: e.target.value as "g" | "ct" })}
                      className={builderCompactInputCls}
                    >
                      <option value="g">Grams (g)</option>
                      <option value="ct">Carats (ct)</option>
                    </select>
                  </label>

                  {comp.materialType === "gold" ? (
                    <>
                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                          Gross Wt ({comp.weightUnit})
                        </span>
                        <WeightInput
                          value={comp.grossWeight}
                          onChange={(weight) =>
                            updateComponent(comp.id, {
                              grossWeight: weight,
                            })
                          }
                          className={`${builderCompactInputCls} ${
                            (Number(comp.grossWeight) || 0) > 0 && (Number(comp.netWeight) || 0) > (Number(comp.grossWeight) || 0)
                              ? "border-rose-400"
                              : ""
                          }`}
                        />
                      </label>

                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                          <span>Net Wt ({comp.weightUnit})</span>
                          {(Number(comp.grossWeight) || 0) > 0 &&
                          (Number(comp.netWeight) || 0) > (Number(comp.grossWeight) || 0) ? (
                            <span className="font-semibold normal-case text-rose-600">Net &gt; Gross</span>
                          ) : (
                            netGramsEquiv != null && (
                              <span className="font-normal normal-case text-[#786D5E]">= {netGramsEquiv}g</span>
                            )
                          )}
                        </span>
                        <WeightInput
                          value={comp.netWeight}
                          onChange={(weight) =>
                            updateComponent(comp.id, {
                              netWeight: weight,
                            })
                          }
                          className={`${builderCompactInputCls} ${
                            (Number(comp.grossWeight) || 0) > 0 && (Number(comp.netWeight) || 0) > (Number(comp.grossWeight) || 0)
                              ? "border-rose-400"
                              : ""
                          }`}
                        />
                      </label>
                    </>
                  ) : (
                    <label className="flex flex-col">
                      <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                        <span>Weight ({comp.weightUnit})</span>
                        {netGramsEquiv != null && (
                          <span className="font-normal normal-case text-[#786D5E]">= {netGramsEquiv}g</span>
                        )}
                      </span>
                      <WeightInput
                        value={comp.netWeight}
                        onChange={(weight) => {
                          updateComponent(comp.id, {
                            netWeight: weight,
                            grossWeight: weight,
                          });
                        }}
                        className={builderCompactInputCls}
                      />
                    </label>
                  )}

                  <div className="flex flex-col">
                    <div className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                      <label htmlFor={`rate-${comp.id}`}>Rate (₹/{comp.weightUnit})</label>
                      {(comp.materialType === "gold" || comp.materialType === "silver") && (
                        <button
                          type="button"
                          onClick={() =>
                            updateComponent(comp.id, {
                              useLiveRate: comp.materialType === "gold",
                              isManualPriceOverride: false,
                              ratePerUnit:
                                comp.materialType === "gold"
                                  ? getGoldRatePerGram(comp.purity, comp.purityPercentage, liveRates)
                                  : findOtherRate(liveRates, "silver", 120, "g").rate,
                            })
                          }
                          className="font-semibold normal-case text-[#7F5416] hover:underline"
                        >
                          Live {comp.materialType === "gold" ? comp.purity || "gold" : "silver"}
                        </button>
                      )}
                    </div>
                    <input
                      id={`rate-${comp.id}`}
                      type="number"
                      step="any"
                      min="0"
                      value={comp.ratePerUnit ?? 0}
                      onChange={(e) =>
                        updateComponent(comp.id, {
                          ratePerUnit: Number(e.target.value) || 0,
                          useLiveRate: false,
                          isManualPriceOverride: false,
                        })
                      }
                      className={builderCompactInputCls}
                    />
                  </div>
                </div>

                {/* Row 3: Price, Making & Subtotal */}
                <div
                  className={`mt-2.5 grid items-start gap-2.5 sm:grid-cols-2 ${
                    makingChargeType === "per_component" && comp.materialType !== "gold" ? "lg:grid-cols-4" : ""
                  }`}
                >
                  <label className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                      <span>Price (₹)</span>
                      <span className="font-normal normal-case text-[#786D5E]">
                        Auto: {formatPrice(cost.autoPrice)}
                      </span>
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={comp.price}
                      onChange={(e) =>
                        updateComponent(comp.id, {
                          price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className={`${builderCompactInputCls} font-bold text-[#7F5416]`}
                    />
                  </label>

                  {makingChargeType === "per_component" && comp.materialType !== "gold" && (
                    <>
                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                          Making Mode
                        </span>
                        <select
                          value={comp.makingChargeType ?? "percentage"}
                          onChange={(e) =>
                            updateComponent(comp.id, {
                              makingChargeType: e.target.value as "percentage" | "fixed" | "per_gram",
                            })
                          }
                          className={builderCompactInputCls}
                        >
                          <option value="percentage">Percentage (%)</option>
                          <option value="fixed">Fixed Amount (₹)</option>
                          <option value="per_gram">Per Gram (₹/g)</option>
                        </select>
                      </label>

                      <label className="flex flex-col">
                        <span className={`${builderLabelCls} flex h-4 items-center whitespace-nowrap`}>
                          Making ({comp.makingChargeType === "fixed" ? "₹" : comp.makingChargeType === "per_gram" ? "₹/g" : "%"})
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={comp.makingChargeValue ?? 0}
                          onChange={(e) =>
                            updateComponent(comp.id, { makingChargeValue: Number(e.target.value) || 0 })
                          }
                          className={builderCompactInputCls}
                        />
                      </label>
                    </>
                  )}

                  <div className="flex flex-col">
                    <span className={`${builderLabelCls} flex h-4 items-center justify-between gap-1 whitespace-nowrap`}>
                      <span>Total</span>
                      {makingChargeType === "per_component" && comp.materialType !== "gold" && (
                        <span className="truncate font-normal normal-case text-[#786D5E]">
                          +{formatPrice(cost.makingAmount)} mk
                        </span>
                      )}
                    </span>
                    <div className="mt-1 flex h-8 items-center justify-between rounded-lg border border-[#E6DFCF] bg-[#F7F4EC]/50 px-2.5 text-[11px]">
                      <span className="text-[#786D5E]">
                        {makingChargeType === "per_component" && comp.materialType !== "gold" ? "Net + Mk" : "Metal Value"}
                      </span>
                      <span className="font-bold text-[#7F5416]">
                        {formatPrice(
                          makingChargeType === "per_component" && comp.materialType !== "gold"
                            ? cost.effectivePrice + cost.makingAmount
                            : cost.effectivePrice,
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Material-Aware Collapsible Advanced Fields */}
                {isAdvOpen && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-[#E6DFCF] bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className={builderLabelCls}>
                          Purity (%)
                          <input
                            type="number"
                            step="any"
                            min="0"
                            max="100"
                            value={comp.purityPercentage ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, {
                                purityPercentage: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            placeholder="e.g. 75 or 58.5"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Surface Finish
                          <input
                            type="text"
                            value={comp.finish ?? ""}
                            onChange={(e) => updateComponent(comp.id, { finish: e.target.value })}
                            placeholder="High Polish / Matte / Antique"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Hallmark / Certificate
                          <input
                            type="text"
                            value={comp.certificate ?? ""}
                            onChange={(e) => updateComponent(comp.id, { certificate: e.target.value })}
                            placeholder="BIS 916 HUID / 925 Stamp"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Piece Count
                          <input
                            type="number"
                            min="0"
                            value={comp.stoneCount ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, {
                                stoneCount: e.target.value ? Math.max(0, Math.round(Number(e.target.value))) : undefined,
                              })
                            }
                            placeholder="Optional"
                            className={builderCompactInputCls}
                          />
                        </label>

                    <label className={`${builderLabelCls} sm:col-span-2 lg:col-span-4`}>
                      Component Notes
                      <input
                        type="text"
                        value={comp.notes ?? ""}
                        onChange={(e) => updateComponent(comp.id, { notes: e.target.value })}
                        placeholder="Setting style, hallmark details, or custom alloy specifications"
                        className={builderCompactInputCls}
                      />
                    </label>
                  </div>
                )}
                  </>
                )}
              </div>
            );
          })}

          {/* Multi-Metal Summary & Exact Totals Bar */}
          <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#F7F4EC]/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DEC9] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#0A0A0A]">
                  Combined Multi-Metal Totals ({components.length} components)
                </p>
                <p className="text-[11px] text-[#786D5E]">
                  Gold + Diamond + Stone + Silver / Custom + Making + {gstPercent}% GST
                </p>
              </div>
              {onToggleAutoSync && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A0A0A]">
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => onToggleAutoSync(e.target.checked)}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  Auto-sync weights &amp; calculated price
                </label>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <span className="text-[#786D5E]">Gold</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">{formatPrice(summary.goldValue)}</p>
              </div>
              <div>
                <span className="text-[#786D5E]">Diamond</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">{formatPrice(summary.diamondValue)}</p>
              </div>
              <div>
                <span className="text-[#786D5E]">Stones</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">{formatPrice(summary.stoneValue)}</p>
              </div>
              <div>
                <span className="text-[#786D5E]">Silver &amp; Other</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">
                  {formatPrice(summary.silverValue + summary.otherMetalsValue)}
                </p>
              </div>
              <div>
                <span className="text-[#786D5E]">Making ({card5MakingLabel})</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">{formatPrice(summary.totalMakingCharges)}</p>
              </div>
              <div>
                <span className="text-[#786D5E]">GST ({gstPercent}%)</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">{formatPrice(summary.gst)}</p>
              </div>
              <div>
                <span className="text-[#786D5E]">Gross / Net Wt</span>
                <p className="mt-0.5 font-semibold text-[#0A0A0A]">
                  {summary.totalGrossGrams}g / {summary.totalNetGrams}g
                </p>
              </div>
              <div>
                <span className="text-[#786D5E]">Calculated Total</span>
                <p className="mt-0.5 text-sm font-bold text-[#7F5416]">{formatPrice(summary.totalWithGst)}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DEC9] pt-3">
              <span className="text-[11px] text-[#786D5E]">
                Diamond Total: <strong>{summary.totalDiamondCarats} ct</strong> · Pre-GST Subtotal:{" "}
                <strong>{formatPrice(summary.subtotal)}</strong>
              </span>
              <button
                type="button"
                onClick={() => onSyncTotals(summary)}
                className="rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-4 py-2 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
              >
                Sync Weights &amp; Price ({formatPrice(summary.totalWithGst)})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
