"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";
import {
  calcComponentCost,
  findOtherRate,
  getRateForPurity,
  mulMoney,
  round2,
} from "@/lib/jewelleryCosting";
import {
  builderCompactInputCls,
  builderLabelCls,
} from "@/components/product-builder/CollapsibleSection";
import type { GoldRatesInput } from "@store/lib/goldPricing";
import type { MaterialComponentType, MetalComponent } from "@store/lib/types";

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

  if (!hasComponentMaking && fallbackMakingPercent > 0) {
    const preciousBase = goldValue + silverValue + (otherMetalsValue > 0 ? 0 : 0);
    totalMakingCharges = Math.round((preciousBase * fallbackMakingPercent) / 100);
  }

  const subtotal = Math.round(totalMetalAndStoneValue + totalMakingCharges);
  const gst = Math.round((subtotal * (Number(gstPercent) || 0)) / 100);
  const totalWithGst = subtotal + gst;

  return {
    totalNetGrams: round2(totalNetGrams),
    totalGrossGrams: round2(totalGrossGrams),
    totalDiamondCarats: round2(totalDiamondCarats),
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
    const rate = getGoldRatePerGram("22K", 91.6, rates);
    const netWeight = 4.0;
    return {
      id: uid(),
      materialType: "gold",
      name: "22K Yellow Gold",
      purity: "22K",
      purityPercentage: 91.6,
      colour: "Yellow Gold",
      grossWeight: 4.2,
      netWeight,
      weightUnit: "g",
      ratePerUnit: rate,
      price: mulMoney(netWeight, rate),
      isManualPriceOverride: false,
      useLiveRate: true,
      makingChargeType: "percentage",
      makingChargeValue: 12,
      finish: "High Polish",
    };
  }
  if (type === "diamond") {
    const live = findOtherRate(rates, "diamond", 65000, "ct");
    const netWeight = 0.45;
    return {
      id: uid(),
      materialType: "diamond",
      name: live.name || "Natural Solitaire & Accent Diamonds",
      purity: "VVS-EF",
      colour: "D-F",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "ct",
      ratePerUnit: live.rate,
      price: mulMoney(netWeight, live.rate),
      isManualPriceOverride: false,
      useLiveRate: false,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      quality: "VVS-EF",
      diamondType: "Natural",
      diamondCut: "Excellent",
      diamondClarity: "VVS1",
      diamondColour: "E",
      shapeCut: "Round Brilliant",
      stoneCount: 1,
      certificate: "IGI",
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
      makingChargeValue: 250,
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
      makingChargeType: "percentage",
      makingChargeValue: 14,
      finish: "High Polish",
    };
  }
  if (type === "gemstone") {
    const live = findOtherRate(rates, "stone", 18000, "ct");
    const netWeight = 0.25;
    return {
      id: uid(),
      materialType: "gemstone",
      name: live.name || "Natural Zambian Emerald",
      purity: "AAA",
      colour: "Emerald Green",
      grossWeight: netWeight,
      netWeight,
      weightUnit: "ct",
      ratePerUnit: live.rate,
      price: mulMoney(netWeight, live.rate),
      isManualPriceOverride: false,
      useLiveRate: false,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      quality: "AAA",
      colorStone: "Emerald",
      stoneType: "Natural Gemstone",
      shapeCut: "Oval",
      stoneCount: 1,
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
  autoSync = false,
  onToggleAutoSync,
  onChange,
  onSyncTotals,
}: {
  components: MetalComponent[];
  liveRates: GoldRatesInput;
  gstPercent: number;
  fallbackMakingPercent: number;
  autoSync?: boolean;
  onToggleAutoSync?: (enabled: boolean) => void;
  onChange: (next: MetalComponent[]) => void;
  onSyncTotals: (summary: ReturnType<typeof summarizeMetalComponents>) => void;
}) {
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<string, boolean>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const summary = summarizeMetalComponents(components, gstPercent, fallbackMakingPercent, liveRates);

  const addComponent = (type: MaterialComponentType) => {
    const created = createPresetComponent(type, liveRates);
    if (type === "diamond" || type === "gemstone" || type === "custom") {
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
            onClick={() => addComponent("platinum")}
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100"
          >
            + Platinum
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
            className="rounded-xl border border-[#0A0A0A] bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90"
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
            const netGramsEquiv = comp.weightUnit === "ct" ? round2((Number(comp.netWeight) || 0) * 0.2) : null;
            const grossInvalid = (Number(comp.grossWeight) || 0) > 0 && (Number(comp.netWeight) || 0) > (Number(comp.grossWeight) || 0);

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
                    <button
                      type="button"
                      onClick={() => setExpandedAdvanced((prev) => ({ ...prev, [comp.id]: !prev[comp.id] }))}
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
                    >
                      {isAdvOpen ? "Hide Advanced" : "Advanced Fields"}
                    </button>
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

                {/* Row 1 & Row 2: Component Identity, Finish, Size & Unit */}
                <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Material Type
                    <select
                      value={comp.materialType}
                      onChange={(e) => {
                        const nextType = e.target.value as MaterialComponentType;
                        updateComponent(comp.id, {
                          materialType: nextType,
                          weightUnit: MATERIAL_META[nextType].defaultUnit,
                          useLiveRate: nextType === "gold",
                          isManualPriceOverride: false,
                        });
                      }}
                      className={builderCompactInputCls}
                    >
                      <option value="gold">Gold</option>
                      <option value="diamond">Diamond</option>
                      <option value="silver">Silver</option>
                      <option value="platinum">Platinum</option>
                      <option value="gemstone">Color Stone</option>
                      <option value="custom">Custom / Other Material</option>
                    </select>
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-5`}>
                    {comp.materialType === "gemstone" ? "Stone Name *" : "Component Title *"}
                    <input
                      type="text"
                      value={comp.name}
                      onChange={(e) => updateComponent(comp.id, { name: e.target.value })}
                      placeholder="e.g. 18K Rose Gold Base"
                      className={builderCompactInputCls}
                    />
                  </label>

                  {comp.materialType === "custom" ? (
                    <label className={`${builderLabelCls} sm:col-span-2 lg:col-span-4`}>
                      Custom Material Name
                      <input
                        type="text"
                        value={comp.customMaterialName ?? ""}
                        onChange={(e) => updateComponent(comp.id, { customMaterialName: e.target.value })}
                        placeholder="e.g. Palladium, Titanium, Kundan"
                        className={builderCompactInputCls}
                      />
                    </label>
                  ) : (
                    <label className={`${builderLabelCls} sm:col-span-2 lg:col-span-4`}>
                      Purity / Grade
                      <input
                        type="text"
                        value={comp.purity ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          const upper = val.toUpperCase();
                          const inferredPct = upper.includes("24K")
                            ? 99.9
                            : upper.includes("22K")
                              ? 91.6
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
                        placeholder="22K / 18K / 925 / VVS-EF"
                        className={builderCompactInputCls}
                      />
                    </label>
                  )}

                  <label className={`${builderLabelCls} lg:col-span-4`}>
                    Colour / Tone
                    <input
                      type="text"
                      value={comp.colour ?? ""}
                      onChange={(e) => updateComponent(comp.id, { colour: e.target.value })}
                      placeholder="Yellow Gold / D-F / Emerald"
                      className={builderCompactInputCls}
                    />
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-5`}>
                    Size / Length
                    <input
                      type="text"
                      value={comp.sizeOrLength ?? ""}
                      onChange={(e) => updateComponent(comp.id, { sizeOrLength: e.target.value })}
                      placeholder="Size 14 / 45 cm / 2.5 mm"
                      className={builderCompactInputCls}
                    />
                  </label>

                  <label className={`${builderLabelCls} sm:col-span-2 lg:col-span-3`}>
                    Weight Unit
                    <select
                      value={comp.weightUnit}
                      onChange={(e) => updateComponent(comp.id, { weightUnit: e.target.value as "g" | "ct" })}
                      className={builderCompactInputCls}
                    >
                      <option value="g">Grams (g)</option>
                      <option value="ct">Carats (ct)</option>
                    </select>
                  </label>
                </div>

                {/* Row 3 & Row 4: Weights, Rate, Component Price & Making Charges */}
                <div className="mt-3 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Gross Wt ({comp.weightUnit})
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={comp.grossWeight}
                      onChange={(e) => updateComponent(comp.id, { grossWeight: Number(e.target.value) || 0 })}
                      className={`${builderCompactInputCls} ${grossInvalid ? "border-rose-400" : ""}`}
                    />
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    {comp.materialType === "diamond" ? "Carat / Net Wt" : `Net Wt (${comp.weightUnit})`}
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={comp.netWeight}
                      onChange={(e) => updateComponent(comp.id, { netWeight: Number(e.target.value) || 0 })}
                      className={`${builderCompactInputCls} ${grossInvalid ? "border-rose-400" : ""}`}
                    />
                    {grossInvalid && (
                      <span className="mt-1 block text-[10px] font-medium normal-case text-rose-600">
                        Net wt exceeds gross wt
                      </span>
                    )}
                    {!grossInvalid && netGramsEquiv != null && (
                      <span className="mt-1 block text-[10px] font-normal normal-case text-[#786D5E]">
                        = {netGramsEquiv} g
                      </span>
                    )}
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Rate (₹/{comp.weightUnit})
                    <input
                      type="number"
                      step="1"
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
                    {comp.materialType === "gold" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateComponent(comp.id, {
                            useLiveRate: true,
                            isManualPriceOverride: false,
                            ratePerUnit: getGoldRatePerGram(comp.purity, comp.purityPercentage, liveRates),
                          })
                        }
                        className="mt-1 block text-left text-[10px] font-semibold normal-case text-[#7F5416] hover:underline"
                      >
                        Use live {comp.purity || "gold"} rate
                      </button>
                    )}
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Component Price (₹)
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={comp.price}
                      onChange={(e) =>
                        updateComponent(comp.id, {
                          price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className={`${builderCompactInputCls} font-bold text-[#7F5416]`}
                    />
                    <span className="mt-1 block text-[10px] font-normal normal-case text-[#786D5E]">
                      Auto: {formatPrice(cost.autoPrice)}
                    </span>
                  </label>

                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Making Mode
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

                  <label className={`${builderLabelCls} lg:col-span-3`}>
                    Making Value ({comp.makingChargeType === "fixed" ? "₹" : comp.makingChargeType === "per_gram" ? "₹/g" : "%"})
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={comp.makingChargeValue ?? 0}
                      onChange={(e) =>
                        updateComponent(comp.id, { makingChargeValue: Number(e.target.value) || 0 })
                      }
                      className={builderCompactInputCls}
                    />
                  </label>

                  <div className="sm:col-span-2 lg:col-span-6 lg:self-end">
                    <div className="flex h-9 items-center justify-between rounded-xl border border-[#E6DFCF] bg-white px-3 text-xs">
                      <span className="text-[#786D5E]">
                        Material + Making
                      </span>
                      <span className="font-bold text-[#0A0A0A]">
                        {formatPrice(cost.effectivePrice)} + {formatPrice(cost.makingAmount)} ={" "}
                        <span className="text-[#7F5416]">
                          {formatPrice(cost.effectivePrice + cost.makingAmount)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Material-Aware Collapsible Advanced Fields */}
                {isAdvOpen && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-[#E6DFCF] bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                    {comp.materialType === "diamond" ? (
                      <>
                        <label className={builderLabelCls}>
                          Natural / Lab-Grown
                          <select
                            value={comp.diamondType ?? "Natural"}
                            onChange={(e) => updateComponent(comp.id, { diamondType: e.target.value })}
                            className={builderCompactInputCls}
                          >
                            <option value="Natural">Natural</option>
                            <option value="Lab-Grown (CVD)">Lab-Grown (CVD)</option>
                            <option value="Polki / Uncut">Polki / Uncut</option>
                            <option value="Moissanite">Moissanite</option>
                          </select>
                        </label>
                        <label className={builderLabelCls}>
                          Diamond Shape
                          <input
                            type="text"
                            value={comp.shapeCut ?? ""}
                            onChange={(e) => updateComponent(comp.id, { shapeCut: e.target.value })}
                            placeholder="Round Brilliant / Oval / Princess"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Diamond Cut
                          <input
                            type="text"
                            value={comp.diamondCut ?? ""}
                            onChange={(e) => updateComponent(comp.id, { diamondCut: e.target.value })}
                            placeholder="Ideal / Excellent / Very Good"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Diamond Clarity
                          <input
                            type="text"
                            value={comp.diamondClarity ?? ""}
                            onChange={(e) => updateComponent(comp.id, { diamondClarity: e.target.value })}
                            placeholder="IF / VVS1 / VVS2 / VS1 / SI1"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Diamond Colour
                          <input
                            type="text"
                            value={comp.diamondColour ?? comp.colour ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, { diamondColour: e.target.value, colour: e.target.value })
                            }
                            placeholder="D / E / F / G-H"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Piece / Stone Count
                          <input
                            type="number"
                            min="0"
                            value={comp.stoneCount ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, {
                                stoneCount: e.target.value ? Math.max(0, Math.round(Number(e.target.value))) : undefined,
                              })
                            }
                            placeholder="e.g. 15"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Certification Agency
                          <input
                            type="text"
                            value={comp.certificate ?? ""}
                            onChange={(e) => updateComponent(comp.id, { certificate: e.target.value })}
                            placeholder="IGI / GIA / SGL"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Certificate Number
                          <input
                            type="text"
                            value={comp.certificateNo ?? ""}
                            onChange={(e) => updateComponent(comp.id, { certificateNo: e.target.value })}
                            placeholder="IGI-8834120"
                            className={`${builderCompactInputCls} font-mono`}
                          />
                        </label>
                      </>
                    ) : comp.materialType === "gemstone" ? (
                      <>
                        <label className={builderLabelCls}>
                          Stone Type
                          <input
                            type="text"
                            value={comp.stoneType ?? ""}
                            onChange={(e) => updateComponent(comp.id, { stoneType: e.target.value })}
                            placeholder="Natural / Treated / Synthetic"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Color Stone Name
                          <input
                            type="text"
                            value={comp.colorStone ?? ""}
                            onChange={(e) => updateComponent(comp.id, { colorStone: e.target.value })}
                            placeholder="Emerald / Ruby / Sapphire"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Shape
                          <input
                            type="text"
                            value={comp.shapeCut ?? ""}
                            onChange={(e) => updateComponent(comp.id, { shapeCut: e.target.value })}
                            placeholder="Oval / Cushion / Pear"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Quantity (pcs)
                          <input
                            type="number"
                            min="0"
                            value={comp.stoneCount ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, {
                                stoneCount: e.target.value ? Math.max(0, Math.round(Number(e.target.value))) : undefined,
                              })
                            }
                            placeholder="e.g. 2"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Quality / Origin
                          <input
                            type="text"
                            value={comp.quality ?? ""}
                            onChange={(e) => updateComponent(comp.id, { quality: e.target.value })}
                            placeholder="AAA / Zambian / Burmese"
                            className={builderCompactInputCls}
                          />
                        </label>
                        <label className={builderLabelCls}>
                          Certificate
                          <input
                            type="text"
                            value={comp.certificate ?? ""}
                            onChange={(e) => updateComponent(comp.id, { certificate: e.target.value })}
                            placeholder="SGL / GII / IGI"
                            className={builderCompactInputCls}
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label className={builderLabelCls}>
                          Purity (%)
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="100"
                            value={comp.purityPercentage ?? ""}
                            onChange={(e) =>
                              updateComponent(comp.id, {
                                purityPercentage: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            placeholder="e.g. 91.6 or 75"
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
                      </>
                    )}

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

            <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-8">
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
                <span className="text-[#786D5E]">Making</span>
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
                className="rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90"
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
