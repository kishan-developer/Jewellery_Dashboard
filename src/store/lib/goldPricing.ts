import type { Product } from "./types";

export type OtherMetalCategory = "diamond" | "silver" | "stone" | "platinum" | "custom";
export type OtherMetalRateUnit = "per_10g" | "per_gram" | "per_carat" | "per_piece";

export type OtherMetalRate = {
  id: string;
  category: OtherMetalCategory;
  name: string;
  unit: OtherMetalRateUnit;
  rate: number;
};

export type GoldRateHistoryEntry = {
  date: string;
  gold24kPer10g: number;
  gold18kPer10g: number;
  gold14kPer10g: number;
  otherMetals?: OtherMetalRate[];
  updatedBy: string;
};

export type GoldRatesConfig = {
  city: string;
  gold24kPer10g: number;
  gold18kPer10g: number;
  gold14kPer10g: number;
  otherMetals?: OtherMetalRate[];
  updatedBy: string;
  updatedAt: string;
  history: GoldRateHistoryEntry[];
};

export type GoldRatesInput = {
  gold24kPer10g: number;
  gold18kPer10g: number;
  gold14kPer10g: number;
  otherMetals?: OtherMetalRate[];
};

export function inferCaratFromMetal(metal: string, purityPercentage?: number): number {
  const match = metal.match(/\b(24|22|18|14)\s*K\b/i);
  if (match) return Number(match[1]);
  if (typeof purityPercentage === "number") {
    if (purityPercentage >= 98) return 24;
    if (purityPercentage >= 88) return 22;
    if (purityPercentage >= 70) return 18;
    return 14;
  }
  return 22;
}

export function inferWeightGramsFromDetails(details: string[], fallback = 5.0): number {
  for (const detail of details) {
    const match = detail.match(/(\d+(?:\.\d+)?)\s*g\b/i);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return fallback;
}

export function getRatePerGramForCarat(carat: number, rates: GoldRatesInput): number {
  if (carat === 24) return rates.gold24kPer10g / 10;
  if (carat === 18) return rates.gold18kPer10g / 10;
  if (carat === 14) return rates.gold14kPer10g / 10;
  return (rates.gold24kPer10g / 10) * (carat / 24);
}

export function calculateJewelleryPrice({
  carat,
  weightGrams,
  rates,
  makingChargePercent = 12,
  stoneCharges = 0,
  gstPercent = 3,
}: {
  carat: number;
  weightGrams: number;
  rates: GoldRatesInput;
  makingChargePercent?: number;
  stoneCharges?: number;
  gstPercent?: number;
}) {
  const ratePerGram = getRatePerGramForCarat(carat, rates);
  const metalValue = Math.round(weightGrams * ratePerGram);
  const makingCharges = Math.round(metalValue * (makingChargePercent / 100));
  const subtotal = metalValue + makingCharges + stoneCharges;
  const gst = Math.round(subtotal * (gstPercent / 100));
  const totalPrice = subtotal + gst;

  return {
    ratePerGram,
    metalValue,
    makingCharges,
    subtotal,
    gst,
    totalPrice,
  };
}

export function getDynamicProductPrice(product: Product, rates: GoldRatesInput | null): {
  price: number;
  compareAtPrice?: number;
} {
  if (product.hasFixedPrice || !rates || (product.metalComponents && product.metalComponents.length > 0)) {
    return { price: product.price, compareAtPrice: product.compareAtPrice };
  }
  const carat = product.carat ?? inferCaratFromMetal(product.metal);
  const weightGrams = product.weightGrams ?? inferWeightGramsFromDetails(product.details, 0);
  if (!weightGrams || weightGrams <= 0) {
    return { price: product.price, compareAtPrice: product.compareAtPrice };
  }

  const { totalPrice } = calculateJewelleryPrice({
    carat,
    weightGrams,
    rates,
    makingChargePercent: product.makingChargePercent ?? 12,
    stoneCharges: product.stoneCharges ?? 0,
    gstPercent: product.gstPercent ?? 3,
  });

  let compareAtPrice = product.compareAtPrice;
  if (product.compareAtPrice && product.compareAtPrice > product.price && product.price > 0) {
    const markupRatio = product.compareAtPrice / product.price;
    compareAtPrice = Math.round(totalPrice * markupRatio);
  }

  return { price: totalPrice, compareAtPrice };
}
