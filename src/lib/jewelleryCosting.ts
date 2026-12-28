import { getRatePerGramForCarat, inferCaratFromMetal, type GoldRatesInput } from "@store/lib/goldPricing";
import type { MakingChargeMode, MetalComponent } from "@store/lib/types";

export const MAX_JEWELLERY_WEIGHT = 10000;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Sanitizes weight inputs up to 3 decimal places (e.g. 1.756), rejecting NaN,
 * Infinity, negative numbers, and extreme overflow payloads.
 */
export function sanitizeWeightFloat(raw: unknown, maxWeight = MAX_JEWELLERY_WEIGHT): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return round3(Math.min(num, maxWeight));
}

export function isSafeWeightValue(val: number, maxWeight = MAX_JEWELLERY_WEIGHT): boolean {
  return (
    Number.isFinite(val) &&
    val >= 0 &&
    val <= maxWeight &&
    Math.abs(val * 1000 - Math.round(val * 1000)) < 1e-6
  );
}

export function roundRupees(value: number): number {
  return Math.round(value + Number.EPSILON);
}

/**
 * Precise decimal multiplication avoiding IEEE-754 drift (e.g. 0.45 * 80000 = 36000).
 */
export function mulMoney(a: number, b: number): number {
  const scaledA = Math.round(a * 10000);
  const scaledB = Math.round(b * 100);
  return Math.round((scaledA * scaledB) / 1_000_000);
}

export function getRateForPurity(
  purityOrLabel: string | undefined,
  purityPct: number | undefined,
  rates: GoldRatesInput,
): number {
  const txt = (purityOrLabel ?? "").toUpperCase();
  if (txt.includes("24K") || (purityPct ?? 0) >= 98) return roundRupees(rates.gold24kPer10g / 10);
  if (txt.includes("18K") || ((purityPct ?? 0) >= 70 && (purityPct ?? 0) < 88)) {
    return roundRupees(rates.gold18kPer10g / 10);
  }
  if (txt.includes("14K") || ((purityPct ?? 0) > 0 && (purityPct ?? 0) < 70)) {
    return roundRupees(rates.gold14kPer10g / 10);
  }
  // 22K rate derived from 24K (22/24)
  return roundRupees((rates.gold24kPer10g / 10) * (22 / 24));
}

export function findOtherRate(
  rates: GoldRatesInput,
  category: "diamond" | "silver" | "stone" | "platinum" | "custom",
  fallback: number,
  targetUnit: "g" | "ct",
): { rate: number; name?: string } {
  const match = rates.otherMetals?.find((m) => m.category === category);
  if (!match || !(match.rate > 0)) return { rate: fallback };
  const rate = match.unit === "per_10g" && targetUnit === "g" ? roundRupees(match.rate / 10) : roundRupees(match.rate);
  return { rate, name: match.name };
}

export type ComponentCostBreakdown = {
  autoPrice: number;
  effectivePrice: number;
  isOverridden: boolean;
  overrideDiff: number;
  makingAmount: number;
  netGrams: number;
  grossGrams: number;
};

export function calcComponentCost(comp: MetalComponent, rates: GoldRatesInput): ComponentCostBreakdown {
  const net = sanitizeWeightFloat(comp.netWeight);
  const gross = Math.max(net, sanitizeWeightFloat(comp.grossWeight));
  const gramFactor = comp.weightUnit === "ct" ? 0.2 : 1;

  const effectiveRate =
    comp.materialType === "gold" && comp.useLiveRate
      ? getRateForPurity(comp.purity, comp.purityPercentage, rates)
      : comp.materialType === "diamond" && comp.useLiveRate !== false
        ? findOtherRate(rates, "diamond", 65000, "ct").rate
        : comp.materialType === "gemstone" && comp.useLiveRate !== false
          ? findOtherRate(rates, "stone", 18000, "ct").rate
          : Math.max(0, Number(comp.ratePerUnit) || 0);

  const autoPrice = effectiveRate > 0 ? mulMoney(net, effectiveRate) : Math.max(0, roundRupees(Number(comp.price) || 0));
  const storedPrice = Math.max(0, roundRupees(Number(comp.price) || 0));
  const isOverridden = Boolean(comp.isManualPriceOverride) && effectiveRate > 0 && storedPrice !== autoPrice;
  const effectivePrice = comp.isManualPriceOverride ? storedPrice : effectiveRate > 0 ? autoPrice : storedPrice;

  const mcVal = Math.max(0, Number(comp.makingChargeValue) || 0);
  let makingAmount = 0;
  if (mcVal > 0) {
    if (comp.makingChargeType === "fixed") {
      makingAmount = roundRupees(mcVal);
    } else if (comp.makingChargeType === "per_gram") {
      makingAmount = mulMoney(net * gramFactor, mcVal);
    } else {
      makingAmount = roundRupees((effectivePrice * mcVal) / 100);
    }
  }

  return {
    autoPrice,
    effectivePrice,
    isOverridden,
    overrideDiff: effectivePrice - autoPrice,
    makingAmount,
    netGrams: round3(net * gramFactor),
    grossGrams: round3(gross * gramFactor),
  };
}

export type JewelleryCostingInput = {
  metalLabel: string;
  purityPercentage: number;
  grossWeightGrams: number;
  netWeightGrams: number;
  components: MetalComponent[];
  rates: GoldRatesInput;
  makingChargeType: MakingChargeMode;
  makingChargeValue: number;
  stoneCharges: number;
  stoneSettingCharge: number;
  wastagePercent: number;
  wastageAmount: number;
  otherCharges: number;
  discountAmount: number;
  gstPercent: number;
  manualSellingPrice?: number | null;
  mrpPrice?: number | null;
  costPrice?: number | null;
};

export type JewelleryCostingResult = {
  grossWeightGrams: number;
  netMetalWeightGrams: number;
  totalDiamondCarats: number;
  totalStoneCarats: number;
  goldValue: number;
  diamondValue: number;
  stoneValue: number;
  silverValue: number;
  platinumValue: number;
  customMaterialValue: number;
  otherMaterialValue: number;
  totalMaterialCost: number;
  makingCharges: number;
  stoneSettingCharge: number;
  wastageCharge: number;
  otherCharges: number;
  discountAmount: number;
  totalAdditionalCharges: number;
  subtotalBeforeTax: number;
  gstAmount: number;
  calculatedFinalPrice: number;
  effectiveSellingPrice: number;
  isSellingPriceOverridden: boolean;
  sellingPriceOverrideDiff: number;
  mrpDiscountAmount: number;
  mrpDiscountPercent: number;
  profitAmount: number | null;
  profitMarginPercent: number | null;
};

export function calcJewelleryCosting(input: JewelleryCostingInput): JewelleryCostingResult {
  const hasComponents = input.components.length > 0;

  let grossWeightGrams = sanitizeWeightFloat(input.grossWeightGrams);
  let netMetalWeightGrams = sanitizeWeightFloat(input.netWeightGrams);
  let totalDiamondCarats = 0;
  let totalStoneCarats = 0;

  let goldValue = 0;
  let diamondValue = 0;
  let stoneValue = 0;
  let silverValue = 0;
  let platinumValue = 0;
  let customMaterialValue = 0;
  let componentMakingTotal = 0;
  let hasComponentMaking = false;

  if (hasComponents) {
    let compGrossSum = 0;
    let compNetMetalSum = 0;
    for (const comp of input.components) {
      const breakdown = calcComponentCost(comp, input.rates);
      compGrossSum += breakdown.grossGrams;

      if (comp.materialType === "gold") {
        goldValue += breakdown.effectivePrice;
        compNetMetalSum += breakdown.netGrams;
      } else if (comp.materialType === "diamond") {
        diamondValue += breakdown.effectivePrice;
        totalDiamondCarats += comp.weightUnit === "ct" ? Number(comp.netWeight) || 0 : (Number(comp.netWeight) || 0) * 5;
      } else if (comp.materialType === "gemstone") {
        stoneValue += breakdown.effectivePrice;
        totalStoneCarats += comp.weightUnit === "ct" ? Number(comp.netWeight) || 0 : (Number(comp.netWeight) || 0) * 5;
      } else if (comp.materialType === "silver") {
        silverValue += breakdown.effectivePrice;
        compNetMetalSum += breakdown.netGrams;
      } else if (comp.materialType === "platinum") {
        platinumValue += breakdown.effectivePrice;
        compNetMetalSum += breakdown.netGrams;
      } else {
        customMaterialValue += breakdown.effectivePrice;
        compNetMetalSum += breakdown.netGrams;
      }

      if (breakdown.makingAmount > 0) {
        hasComponentMaking = true;
        componentMakingTotal += breakdown.makingAmount;
      }
    }
    if (compGrossSum > 0) grossWeightGrams = round3(compGrossSum);
    if (compNetMetalSum > 0) netMetalWeightGrams = round3(compNetMetalSum);
    if (input.stoneCharges > 0 && diamondValue + stoneValue === 0) {
      stoneValue = roundRupees(input.stoneCharges);
    }
  } else {
    const carat = inferCaratFromMetal(input.metalLabel, input.purityPercentage);
    const ratePerGram = getRatePerGramForCarat(carat, input.rates);
    const singleMetalVal = mulMoney(netMetalWeightGrams, ratePerGram);
    const lower = input.metalLabel.toLowerCase();
    if (lower.includes("silver")) {
      silverValue = singleMetalVal;
    } else if (lower.includes("platinum")) {
      platinumValue = singleMetalVal;
    } else {
      goldValue = singleMetalVal;
    }
    stoneValue = Math.max(0, roundRupees(input.stoneCharges || 0));
  }

  const otherMaterialValue = roundRupees(silverValue + platinumValue + customMaterialValue);
  const totalMaterialCost = roundRupees(goldValue + diamondValue + stoneValue + otherMaterialValue);

  const preciousMetalBase = roundRupees(goldValue + silverValue + platinumValue);
  let makingCharges = 0;
  if (input.makingChargeType === "per_component" || (hasComponents && hasComponentMaking && input.makingChargeType === "percentage" && input.makingChargeValue === 0)) {
    makingCharges = roundRupees(componentMakingTotal);
  } else if (input.makingChargeType === "fixed") {
    makingCharges = Math.max(0, roundRupees(input.makingChargeValue || 0));
  } else if (input.makingChargeType === "per_gram") {
    makingCharges = mulMoney(netMetalWeightGrams, Math.max(0, Number(input.makingChargeValue) || 0));
  } else {
    makingCharges =
      hasComponents && hasComponentMaking && input.makingChargeValue <= 0
        ? roundRupees(componentMakingTotal)
        : roundRupees((preciousMetalBase * Math.max(0, Number(input.makingChargeValue) || 0)) / 100);
  }

  const stoneSettingCharge = Math.max(0, roundRupees(input.stoneSettingCharge || 0));
  const wastageCharge =
    (input.wastageAmount || 0) > 0
      ? roundRupees(input.wastageAmount)
      : roundRupees((preciousMetalBase * Math.max(0, Number(input.wastagePercent) || 0)) / 100);
  const otherCharges = Math.max(0, roundRupees(input.otherCharges || 0));
  const discountAmount = Math.max(0, roundRupees(input.discountAmount || 0));
  const totalAdditionalCharges = roundRupees(stoneSettingCharge + wastageCharge + otherCharges - discountAmount);

  const subtotalBeforeTax = Math.max(0, roundRupees(totalMaterialCost + makingCharges + totalAdditionalCharges));
  const gstPct = Math.max(0, Number(input.gstPercent) || 0);
  const gstAmount = roundRupees((subtotalBeforeTax * gstPct) / 100);
  const calculatedFinalPrice = roundRupees(subtotalBeforeTax + gstAmount);

  const hasManualSelling = input.manualSellingPrice != null && input.manualSellingPrice > 0;
  const effectiveSellingPrice = hasManualSelling
    ? roundRupees(input.manualSellingPrice!)
    : calculatedFinalPrice;
  const isSellingPriceOverridden = hasManualSelling && effectiveSellingPrice !== calculatedFinalPrice;
  const sellingPriceOverrideDiff = effectiveSellingPrice - calculatedFinalPrice;

  const mrp = Math.max(0, roundRupees(input.mrpPrice || 0));
  const mrpDiscountAmount = mrp > effectiveSellingPrice ? mrp - effectiveSellingPrice : 0;
  const mrpDiscountPercent = mrp > effectiveSellingPrice && mrp > 0 ? round2((mrpDiscountAmount / mrp) * 100) : 0;

  const hasCost = input.costPrice != null && input.costPrice > 0;
  const profitAmount = hasCost ? roundRupees(effectiveSellingPrice - input.costPrice!) : null;
  const profitMarginPercent =
    hasCost && effectiveSellingPrice > 0 ? round2((profitAmount! / effectiveSellingPrice) * 100) : null;

  return {
    grossWeightGrams: round3(grossWeightGrams),
    netMetalWeightGrams: round3(netMetalWeightGrams),
    totalDiamondCarats: round3(totalDiamondCarats),
    totalStoneCarats: round3(totalStoneCarats),
    goldValue: roundRupees(goldValue),
    diamondValue: roundRupees(diamondValue),
    stoneValue: roundRupees(stoneValue),
    silverValue: roundRupees(silverValue),
    platinumValue: roundRupees(platinumValue),
    customMaterialValue: roundRupees(customMaterialValue),
    otherMaterialValue,
    totalMaterialCost,
    makingCharges,
    stoneSettingCharge,
    wastageCharge,
    otherCharges,
    discountAmount,
    totalAdditionalCharges,
    subtotalBeforeTax,
    gstAmount,
    calculatedFinalPrice,
    effectiveSellingPrice,
    isSellingPriceOverridden,
    sellingPriceOverrideDiff,
    mrpDiscountAmount,
    mrpDiscountPercent,
    profitAmount,
    profitMarginPercent,
  };
}
