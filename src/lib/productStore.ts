"use client";

import {
  setProductsError,
  setProductsState,
  setProductsSyncing,
} from "@/store/slices/productsSlice";
import { dashboardStore, useDashboardSelector } from "@/store/store";
import { productSales } from "@/lib/analytics";
import { branchesApi, inventoryApi, isAuthenticated, productsApi } from "@/lib/apiClient";
import { branchesData, stockRecords } from "@/lib/dashboardData";
import initialGoldRates from "@store/data/gold-rates.json";
import {
  calculateJewelleryPrice,
  type GoldRatesInput,
  inferCaratFromMetal,
} from "@store/lib/goldPricing";
import { getCategory } from "@store/lib/products";
import type {
  CategorySlug,
  MakingChargeMode,
  MetalComponent,
  Product,
  ProductAdditionalCharges,
  ProductAdvancedAttribute,
  ProductCertification,
  ProductDiamondDetails,
  ProductGemstoneDetails,
} from "@store/lib/types";

export type ProductStatus = "Published" | "Draft" | "Out of Stock";

export type ProductVariantOption = {
  id: string;
  name: string;
  values: string[];
};

export type ProductVariant = {
  id: string;
  title: string;
  options: Record<string, string>;
  isCustom?: boolean;
  metal?: string;
  metalColour?: string;
  purityPercentage?: number;
  sizeOrLength?: string;
  grossWeightGrams?: number;
  netWeightGrams: number;
  sku: string;
  huid: string;
  image?: string;
  bisHallmarked?: boolean;
  price: number;
  compareAtPrice?: number;
  stockQty: number;
  available: boolean;
};

export type ManagedProduct = Omit<Product, "variants"> & {
  brand?: string;
  productType?: string;
  designer?: string;
  goldColour?: string;
  finish?: string;
  hallmarkStatus?: string;
  sku: string;
  huid: string;
  images: string[];
  grossWeightGrams: number;
  netWeightGrams: number;
  purityPercentage: number;
  makingChargeType?: MakingChargeMode;
  makingChargePercent: number;
  stoneCharges: number;
  additionalCharges?: ProductAdditionalCharges;
  purchaseCost?: number;
  gstPercent: number;
  stockQty: number;
  reorderLevel: number;
  branch: string;
  warehouse: string;
  warehouseId?: string;
  categoryId?: string;
  categoryLabel?: string;
  collection: string;
  occasion: string;
  sizeOrLength: string;
  bisHallmarked: boolean;
  isFeatured: boolean;
  status: ProductStatus;
  tags: string[];
  units: number;
  updatedAt: string;
  certification?: ProductCertification;
  diamondDetails?: ProductDiamondDetails;
  gemstoneDetails?: ProductGemstoneDetails;
  advancedAttributes?: ProductAdvancedAttribute[];
  metalComponents?: MetalComponent[];
  variantOptions?: ProductVariantOption[];
  variants?: ProductVariant[];
  isDatabaseBacked?: boolean;
};

export const MANAGED_PRODUCTS_STORAGE_KEY = "dj-dashboard-products-v2";

const categoryDefaults: Record<CategorySlug, { collection: string; occasion: string; size: string }> = {
  rings: { collection: "Swarna", occasion: "Daily Wear", size: "Indian Size 14 (Adjustable)" },
  necklaces: { collection: "Swarna", occasion: "Wedding & Bridal", size: "Length 42–45 cm" },
  earrings: { collection: "Noor", occasion: "Festive", size: "Standard Drop / Stud" },
  bracelets: { collection: "Swarna", occasion: "Gifting", size: "Inner Diameter 58 mm / 17.5 cm" },
  pendants: { collection: "Everyday Gold", occasion: "Daily Wear", size: "16 mm Pendant" },
  bangles: { collection: "Bridal Heritage", occasion: "Wedding & Bridal", size: "Size 2-4 (57 mm)" },
  mangalsutra: { collection: "Swarna", occasion: "Daily Wear", size: "Length 44 cm" },
  chains: { collection: "Everyday Gold", occasion: "Daily Wear", size: "Length 50 cm" },
};

const purityFromMetal = (metal: string) => {
  if (metal.includes("24K")) return 99.9;
  if (metal.includes("22K")) return 91.6;
  if (metal.includes("18K")) return 75.0;
  if (metal.includes("14K")) return 58.5;
  return 99.9;
};

export const defaultManagedProducts: ManagedProduct[] = productSales.map(({ product, units }, index) => {
  const stock = stockRecords.find((r) => r.productName === product.name);
  const categoryImg = getCategory(product.category)?.image;
  const primaryImg = product.image ?? categoryImg ?? "/categorys/Ring.jpeg";
  const secondaryImgs = [categoryImg, "/categorys/Necklaces.jpeg", "/categorys/Earrings.jpeg"]
    .filter((img): img is string => Boolean(img) && img !== primaryImg)
    .slice(0, 1);

  const defaults = categoryDefaults[product.category] ?? categoryDefaults.rings;
  const netWt = product.weightGrams ?? stock?.netWeightGrams ?? 5.2;
  const carat = product.carat ?? inferCaratFromMetal(product.metal);
  const makingPct = product.makingChargePercent ?? 12;
  const { totalPrice } = calculateJewelleryPrice({
    carat,
    weightGrams: netWt,
    rates: initialGoldRates as GoldRatesInput,
    makingChargePercent: makingPct,
    stoneCharges: 0,
    gstPercent: 3,
  });
  const compareAtPrice =
    product.compareAtPrice && product.compareAtPrice > product.price && product.price > 0
      ? Math.round(totalPrice * (product.compareAtPrice / product.price))
      : undefined;

  return {
    ...product,
    price: totalPrice,
    compareAtPrice,
    carat: carat as 24 | 22 | 18 | 14,
    weightGrams: netWt,
    image: primaryImg,
    images: [primaryImg, ...secondaryImgs],
    sku: stock?.sku ?? `DJ-${product.category.slice(0, 3).toUpperCase()}-${101 + index}`,
    huid: `HUID${String(84210 + index * 37).slice(0, 6)}`,
    grossWeightGrams: Number((netWt + 0.35).toFixed(2)),
    netWeightGrams: netWt,
    purityPercentage: purityFromMetal(product.metal),
    makingChargePercent: makingPct,
    stoneCharges: 0,
    gstPercent: 3,
    stockQty: stock?.quantity ?? 5,
    reorderLevel: stock?.reorderLevel ?? 3,
    branch: stock?.branch ?? branchesData[0].name,
    warehouse: stock?.warehouse ?? "Hazratganj Main Vault",
    collection: defaults.collection,
    occasion: defaults.occasion,
    sizeOrLength: defaults.size,
    bisHallmarked: true,
    isFeatured: Boolean(product.isBestseller),
    status: (stock?.quantity ?? 5) > 0 ? "Published" : "Out of Stock",
    tags: [product.metal.split(" ")[0], product.category, product.isBestseller ? "Bestseller" : "Handcrafted"],
    units,
    variants: undefined,
    updatedAt: "2026-12-01",
  };
});

export const categoryOptions: { slug: CategorySlug; label: string }[] = [
  { slug: "rings", label: "Rings" },
  { slug: "necklaces", label: "Necklaces" },
  { slug: "earrings", label: "Earrings" },
  { slug: "bracelets", label: "Bracelets" },
  { slug: "pendants", label: "Pendants" },
  { slug: "bangles", label: "Bangles" },
  { slug: "mangalsutra", label: "Mangalsutra" },
  { slug: "chains", label: "Chains" },
];

export const metalPresets = ["22K Yellow Gold", "18K Rose Gold", "18K Yellow Gold", "24K Yellow Gold", "999 Fine Silver"];
export const collectionOptions = ["Swarna", "Noor", "Bridal Heritage", "Everyday Gold", "Festive Edition"];
export const occasionOptions = ["Daily Wear", "Wedding & Bridal", "Festive", "Gifting", "Office & Minimal"];

export const imageGalleryPresets = [
  { label: "Bestseller 1", src: "/P1.jpeg" },
  { label: "Bestseller 2", src: "/P2.jpeg" },
  { label: "Bestseller 3", src: "/P3.jpeg" },
  { label: "Bestseller 4", src: "/P4.jpeg" },
  { label: "Ring", src: "/categorys/Ring.jpeg" },
  { label: "Necklace", src: "/categorys/Necklaces.jpeg" },
  { label: "Earrings", src: "/categorys/Earrings.jpeg" },
  { label: "Earrings 2", src: "/categorys/Earrings_2_2.jpeg" },
  { label: "Jhumkas", src: "/categorys/Earrings_3.jpeg" },
  { label: "Bracelets", src: "/categorys/Bracelets.jpeg" },
];

export const toSlug = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function readStoredManagedProducts(): ManagedProduct[] {
  if (typeof window === "undefined") return defaultManagedProducts;
  try {
    const raw = window.localStorage.getItem(MANAGED_PRODUCTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ManagedProduct[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return defaultManagedProducts;
}

function getSnapshot(): ManagedProduct[] {
  const { hydrated, items } = dashboardStore.getState().products;
  return hydrated ? items : readStoredManagedProducts();
}

export function useManagedProducts(): ManagedProduct[] {
  return useDashboardSelector((state) =>
    state.products.hydrated ? state.products.items : defaultManagedProducts,
  );
}

function persist(next: ManagedProduct[] | null) {
  try {
    if (typeof window !== "undefined") {
      if (next === null) {
        window.localStorage.removeItem(MANAGED_PRODUCTS_STORAGE_KEY);
      } else {
        window.localStorage.setItem(MANAGED_PRODUCTS_STORAGE_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // Ignore storage write errors
  }
  dashboardStore.dispatch(setProductsState(next ?? defaultManagedProducts));
}

export function createManagedProduct(product: ManagedProduct) {
  const current = getSnapshot();
  persist([product, ...current]);
}

export function updateManagedProduct(id: string, updated: ManagedProduct) {
  const current = getSnapshot();
  persist(current.map((item) => (item.id === id ? updated : item)));
}

export function deleteManagedProduct(id: string) {
  const current = getSnapshot();
  persist(current.filter((item) => item.id !== id));
}

export function upsertManagedProduct(product: ManagedProduct) {
  const current = getSnapshot();
  const idx = current.findIndex((item) => item.id === product.id);
  if (idx >= 0) {
    persist(current.map((item) => (item.id === product.id ? product : item)));
  } else {
    persist([product, ...current]);
  }
}

export function resetManagedProducts() {
  persist(null);
}

const VALID_CATEGORY_SLUGS = new Set<CategorySlug>([
  "rings",
  "necklaces",
  "earrings",
  "bracelets",
  "pendants",
  "bangles",
  "mangalsutra",
  "chains",
]);

function toCategorySlug(rawSlug?: unknown): CategorySlug {
  const s = String(rawSlug ?? "").toLowerCase();
  if (VALID_CATEGORY_SLUGS.has(s as CategorySlug)) return s as CategorySlug;
  return "rings";
}

function formatBackendMetalLabel(raw: Record<string, unknown>): string {
  if (typeof raw.metalLabel === "string" && raw.metalLabel.trim()) {
    return raw.metalLabel.trim();
  }
  const purity = String(raw.purity ?? "22K").trim();
  const metalType = String(raw.metalType ?? "gold").toLowerCase();
  if (metalType === "silver") return `${purity} Silver`;
  if (metalType === "platinum") return `${purity} Platinum`;
  return `${purity} Yellow Gold`;
}

export function inferMetalTypeForBackend(metalLabel: string): "gold" | "silver" | "platinum" {
  const lower = metalLabel.toLowerCase();
  if (lower.includes("silver") || lower.includes("925") || lower.includes("999")) return "silver";
  if (lower.includes("platinum") || lower.includes("950")) return "platinum";
  return "gold";
}

export function inferPurityMarkForBackend(metalLabel: string, purityPercentage: number): string {
  const kMatch = metalLabel.match(/\b(24|22|18|14)\s*K\b/i);
  if (kMatch) return `${kMatch[1]}K`;
  const silverMatch = metalLabel.match(/\b(999|950|925)\b/);
  if (silverMatch) return silverMatch[1];
  if (purityPercentage >= 98) return "24K";
  if (purityPercentage >= 88) return "22K";
  if (purityPercentage >= 70) return "18K";
  return "14K";
}

export function mapBackendProductToManaged(
  raw: Record<string, unknown>,
  stockRows: Record<string, unknown>[] = [],
  branchMap = new Map<string, string>(),
): ManagedProduct {
  const id = String(raw._id ?? raw.id ?? "");
  const catObj = raw.category && typeof raw.category === "object" ? (raw.category as Record<string, unknown>) : null;
  const categoryId = catObj ? String(catObj._id ?? "") : typeof raw.category === "string" ? raw.category : "";
  const categoryLabel = catObj ? String(catObj.name ?? "") : undefined;
  const category = toCategorySlug(catObj?.slug);

  const images = Array.isArray(raw.images)
    ? raw.images.map((item) => String(item)).filter(Boolean)
    : [];
  const primaryImg = images[0] ?? getCategory(category)?.image ?? "/categorys/Ring.jpeg";

  const priceObj = raw.price && typeof raw.price === "object" ? (raw.price as Record<string, unknown>) : null;
  const totalPrice = Math.round(Number(priceObj?.total ?? raw.sellingPrice ?? 0));
  const compareAt = Number(raw.compareAtPrice ?? 0);

  const purityPct = Number(raw.purityPercentage ?? 91.6);
  const metalLabel = formatBackendMetalLabel(raw);
  const netWeight = Number(raw.netWeight ?? 0);
  const grossWeight = Number(raw.grossWeight ?? netWeight);
  const makingObj = raw.makingCharge && typeof raw.makingCharge === "object"
    ? (raw.makingCharge as Record<string, unknown>)
    : null;
  const makingChargeType: MakingChargeMode =
    makingObj?.type === "fixed"
      ? "fixed"
      : makingObj?.type === "per_gram"
        ? "per_gram"
        : "percentage";
  const makingPct =
    makingObj?.value != null
      ? Number(makingObj.value)
      : Number(raw.makingChargePercent ?? 12);

  const rawComponents = Array.isArray(raw.metalComponents)
    ? (raw.metalComponents as Record<string, unknown>[]).map((c, idx) => ({
        id: String(c.id ?? `mc-${idx}`),
        materialType: (String(c.materialType ?? "gold") as MetalComponent["materialType"]),
        name: String(c.name ?? ""),
        customMaterialName: typeof c.customMaterialName === "string" ? c.customMaterialName : undefined,
        purity: typeof c.purity === "string" ? c.purity : undefined,
        purityPercentage: c.purityPercentage != null ? Number(c.purityPercentage) : undefined,
        colour: typeof c.colour === "string" ? c.colour : undefined,
        sizeOrLength: typeof c.sizeOrLength === "string" ? c.sizeOrLength : undefined,
        grossWeight: Number(c.grossWeight ?? 0),
        netWeight: Number(c.netWeight ?? 0),
        weightUnit: c.weightUnit === "ct" ? ("ct" as const) : ("g" as const),
        ratePerUnit: c.ratePerUnit != null ? Number(c.ratePerUnit) : undefined,
        price: Number(c.price ?? 0),
        originalPrice: c.originalPrice != null ? Number(c.originalPrice) : undefined,
        isManualPriceOverride: Boolean(c.isManualPriceOverride),
        useLiveRate: Boolean(c.useLiveRate),
        makingChargeType:
          c.makingChargeType === "fixed"
            ? ("fixed" as const)
            : c.makingChargeType === "per_gram"
              ? ("per_gram" as const)
              : ("percentage" as const),
        makingChargeValue: c.makingChargeValue != null ? Number(c.makingChargeValue) : undefined,
        quality: typeof c.quality === "string" ? c.quality : undefined,
        diamondType: typeof c.diamondType === "string" ? c.diamondType : undefined,
        diamondCut: typeof c.diamondCut === "string" ? c.diamondCut : undefined,
        diamondClarity: typeof c.diamondClarity === "string" ? c.diamondClarity : undefined,
        diamondColour: typeof c.diamondColour === "string" ? c.diamondColour : undefined,
        shapeCut: typeof c.shapeCut === "string" ? c.shapeCut : undefined,
        stoneCount: c.stoneCount != null ? Number(c.stoneCount) : undefined,
        colorStone: typeof c.colorStone === "string" ? c.colorStone : undefined,
        stoneType: typeof c.stoneType === "string" ? c.stoneType : undefined,
        certificate: typeof c.certificate === "string" ? c.certificate : undefined,
        certificateNo: typeof c.certificateNo === "string" ? c.certificateNo : undefined,
        finish: typeof c.finish === "string" ? c.finish : undefined,
        notes: typeof c.notes === "string" ? c.notes : undefined,
      }))
    : undefined;

  const certObj =
    raw.certification && typeof raw.certification === "object"
      ? (raw.certification as Record<string, unknown>)
      : null;
  const certification: ProductCertification | undefined = certObj
    ? {
        agency: typeof certObj.agency === "string" ? certObj.agency : undefined,
        certificateNo: typeof certObj.certificateNo === "string" ? certObj.certificateNo : undefined,
        certificateUrl: typeof certObj.certificateUrl === "string" ? certObj.certificateUrl : undefined,
      }
    : undefined;

  const diaObj =
    raw.diamondDetails && typeof raw.diamondDetails === "object"
      ? (raw.diamondDetails as Record<string, unknown>)
      : null;
  const diamondDetails: ProductDiamondDetails | undefined = diaObj
    ? {
        weightCarat: diaObj.weightCarat != null ? Number(diaObj.weightCarat) : undefined,
        quality: typeof diaObj.quality === "string" ? diaObj.quality : undefined,
        type: typeof diaObj.type === "string" ? diaObj.type : undefined,
        colorStone: typeof diaObj.colorStone === "string" ? diaObj.colorStone : undefined,
        shapeCut: typeof diaObj.shapeCut === "string" ? diaObj.shapeCut : undefined,
        cut: typeof diaObj.cut === "string" ? diaObj.cut : undefined,
        clarity: typeof diaObj.clarity === "string" ? diaObj.clarity : undefined,
        colour: typeof diaObj.colour === "string" ? diaObj.colour : undefined,
        stoneCount: diaObj.stoneCount != null ? Number(diaObj.stoneCount) : undefined,
      }
    : undefined;

  const gemObj =
    raw.gemstoneDetails && typeof raw.gemstoneDetails === "object"
      ? (raw.gemstoneDetails as Record<string, unknown>)
      : null;
  const gemstoneDetails: ProductGemstoneDetails | undefined = gemObj
    ? {
        stoneName: typeof gemObj.stoneName === "string" ? gemObj.stoneName : undefined,
        stoneType: typeof gemObj.stoneType === "string" ? gemObj.stoneType : undefined,
        stoneColour: typeof gemObj.stoneColour === "string" ? gemObj.stoneColour : undefined,
        shape: typeof gemObj.shape === "string" ? gemObj.shape : undefined,
        weightCarat: gemObj.weightCarat != null ? Number(gemObj.weightCarat) : undefined,
        quantity: gemObj.quantity != null ? Number(gemObj.quantity) : undefined,
        rate: gemObj.rate != null ? Number(gemObj.rate) : undefined,
        totalPrice: gemObj.totalPrice != null ? Number(gemObj.totalPrice) : undefined,
      }
    : undefined;

  const addChargesObj =
    raw.additionalCharges && typeof raw.additionalCharges === "object"
      ? (raw.additionalCharges as Record<string, unknown>)
      : null;
  const additionalCharges: ProductAdditionalCharges | undefined = addChargesObj
    ? {
        stoneSetting: addChargesObj.stoneSetting != null ? Number(addChargesObj.stoneSetting) : 0,
        wastagePercent: addChargesObj.wastagePercent != null ? Number(addChargesObj.wastagePercent) : 0,
        wastageAmount: addChargesObj.wastageAmount != null ? Number(addChargesObj.wastageAmount) : 0,
        otherCharges: addChargesObj.otherCharges != null ? Number(addChargesObj.otherCharges) : 0,
        discount: addChargesObj.discount != null ? Number(addChargesObj.discount) : 0,
      }
    : undefined;

  const advancedAttributes: ProductAdvancedAttribute[] | undefined = Array.isArray(raw.advancedAttributes)
    ? (raw.advancedAttributes as Record<string, unknown>[])
        .map((a) => ({ key: String(a.key ?? "").trim(), value: String(a.value ?? "").trim() }))
        .filter((a) => a.key && a.value)
    : undefined;

  const rawOptions = Array.isArray(raw.variantOptions)
    ? (raw.variantOptions as Record<string, unknown>[]).map((opt, idx) => ({
        id: String(opt.id ?? `opt-${idx}`),
        name: String(opt.name ?? ""),
        values: Array.isArray(opt.values) ? opt.values.map((v) => String(v)) : [],
      }))
    : undefined;

  const rawVariants = Array.isArray(raw.variants)
    ? (raw.variants as Record<string, unknown>[]).map((v, idx) => {
        const optsRaw = v.options && typeof v.options === "object" ? (v.options as Record<string, unknown>) : {};
        const options: Record<string, string> = {};
        for (const [k, val] of Object.entries(optsRaw)) {
          options[k] = String(val ?? "");
        }
        return {
          id: String(v.id ?? `var-${idx}`),
          title: String(v.title ?? ""),
          options,
          isCustom: Boolean(v.isCustom),
          metal: typeof v.metal === "string" ? v.metal : metalLabel,
          metalColour: typeof v.metalColour === "string" ? v.metalColour : undefined,
          purityPercentage: v.purityPercentage != null ? Number(v.purityPercentage) : purityPct,
          sizeOrLength: typeof v.sizeOrLength === "string" ? v.sizeOrLength : undefined,
          grossWeightGrams: v.grossWeightGrams != null ? Number(v.grossWeightGrams) : undefined,
          netWeightGrams: Number(v.netWeightGrams ?? netWeight),
          sku: String(v.sku ?? ""),
          huid: String(v.huid ?? ""),
          image: typeof v.image === "string" ? v.image : undefined,
          bisHallmarked: v.bisHallmarked !== false,
          price: Math.round(Number(v.price ?? totalPrice)),
          compareAtPrice: v.compareAtPrice != null && Number(v.compareAtPrice) > 0 ? Math.round(Number(v.compareAtPrice)) : undefined,
          stockQty: Math.max(0, Math.round(Number(v.stockQty ?? 0))),
          available: v.available !== false,
        } satisfies ProductVariant;
      })
    : undefined;

  const matchingStocks = stockRows.filter((s) => {
    const prod = s.product && typeof s.product === "object" ? (s.product as Record<string, unknown>)._id : s.product;
    return String(prod ?? "") === id;
  });

  const stockSumFromLedger = matchingStocks.reduce((sum, s) => sum + Math.max(0, Number(s.quantity ?? 0)), 0);
  const stockSumFromVariants =
    rawVariants && rawVariants.length > 0
      ? rawVariants.reduce((sum, v) => sum + (v.available ? v.stockQty : 0), 0)
      : 0;
  const stockQty = matchingStocks.length > 0 ? stockSumFromLedger : stockSumFromVariants;

  const firstStock = matchingStocks[0];
  const whObj = firstStock?.warehouse && typeof firstStock.warehouse === "object"
    ? (firstStock.warehouse as Record<string, unknown>)
    : null;
  const warehouseId = whObj ? String(whObj._id ?? "") : typeof firstStock?.warehouse === "string" ? firstStock.warehouse : undefined;
  const warehouseName = whObj ? String(whObj.name ?? "Hazratganj Main Vault") : "Hazratganj Main Vault";
  const branchId = String(firstStock?.branch ?? "");
  const branchName = branchMap.get(branchId) ?? branchesData[0].name;

  const isActive = raw.isActive !== false;
  const status: ProductStatus = !isActive ? "Draft" : stockQty > 0 ? "Published" : "Out of Stock";

  const carat = inferCaratFromMetal(metalLabel, purityPct) as 24 | 22 | 18 | 14;

  return {
    id,
    slug: String(raw.slug ?? id),
    name: String(raw.name ?? "Untitled Product"),
    brand: typeof raw.brand === "string" && raw.brand.trim() ? raw.brand.trim() : "Dhammawat Jewellers",
    productType: typeof raw.productType === "string" ? raw.productType : undefined,
    designer: typeof raw.designer === "string" ? raw.designer : undefined,
    category,
    categoryId: categoryId || undefined,
    categoryLabel,
    metal: metalLabel,
    goldColour: typeof raw.goldColour === "string" ? raw.goldColour : undefined,
    finish: typeof raw.finish === "string" ? raw.finish : undefined,
    hallmarkStatus: typeof raw.hallmarkStatus === "string" ? raw.hallmarkStatus : undefined,
    carat,
    weightGrams: netWeight,
    price: totalPrice,
    compareAtPrice: compareAt > totalPrice ? Math.round(compareAt) : undefined,
    image: primaryImg,
    images: images.length > 0 ? images : [primaryImg],
    description: String(raw.description ?? "Handcrafted BIS hallmarked jewellery."),
    details: Array.isArray(raw.details) ? raw.details.map((d) => String(d)) : [],
    rating: Number(raw.rating ?? 5),
    reviewCount: Number(raw.reviewCount ?? 0),
    isNew: Boolean(raw.isNewArrival),
    isBestseller: Boolean(raw.isBestseller),
    sku: String(raw.sku ?? ""),
    huid: String(raw.huid ?? ""),
    grossWeightGrams: grossWeight,
    netWeightGrams: netWeight,
    purityPercentage: purityPct,
    makingChargeType,
    makingChargePercent: makingPct,
    stoneCharges: Number(raw.stoneCharges ?? 0),
    ...(additionalCharges ? { additionalCharges } : {}),
    ...(raw.purchaseCost != null ? { purchaseCost: Number(raw.purchaseCost) } : {}),
    gstPercent: Number(raw.gstRate ?? 3),
    stockQty,
    reorderLevel: Number(raw.reorderLevel ?? 3),
    branch: branchName,
    warehouse: warehouseName,
    warehouseId,
    collection: String(raw.collectionName ?? "Swarna"),
    occasion: String(raw.occasion ?? "Daily Wear"),
    sizeOrLength: String(raw.sizeOrLength ?? "Standard"),
    bisHallmarked: raw.bisHallmarked !== false,
    isFeatured: Boolean(raw.isFeatured),
    status,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t)) : [],
    units: Number(raw.units ?? 0),
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()).slice(0, 10),
    ...(certification ? { certification } : {}),
    ...(diamondDetails ? { diamondDetails } : {}),
    ...(gemstoneDetails ? { gemstoneDetails } : {}),
    ...(advancedAttributes && advancedAttributes.length > 0 ? { advancedAttributes } : {}),
    ...(rawComponents && rawComponents.length > 0 ? { metalComponents: rawComponents } : {}),
    ...(rawOptions && rawOptions.length > 0 ? { variantOptions: rawOptions } : {}),
    ...(rawVariants && rawVariants.length > 0 ? { variants: rawVariants } : {}),
    isDatabaseBacked: true,
  };
}

export async function syncManagedProductsFromBackend(): Promise<ManagedProduct[]> {
  if (!isAuthenticated()) return getSnapshot();
  dashboardStore.dispatch(setProductsSyncing(true));
  dashboardStore.dispatch(setProductsError(null));
  try {
    const [productsRes, stockRes, branchesRes] = await Promise.all([
      productsApi.list("?limit=100&includeInactive=true"),
      inventoryApi.listStock("?limit=100").catch(() => ({ items: [] as Record<string, unknown>[] })),
      branchesApi.list().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
    ]);

    const branchItems = (branchesRes.items ?? branchesRes.data ?? []) as Record<string, unknown>[];
    const branchMap = new Map<string, string>(
      branchItems.map((b) => [String(b._id ?? ""), String(b.name ?? "")]),
    );

    const mapped = (productsRes.items ?? []).map((item) =>
      mapBackendProductToManaged(item, stockRes.items ?? [], branchMap),
    );
    persist(mapped);
    return mapped;
  } catch (err) {
    dashboardStore.dispatch(
      setProductsError(err instanceof Error ? err.message : "Failed to load products"),
    );
    throw err;
  } finally {
    dashboardStore.dispatch(setProductsSyncing(false));
  }
}

export async function fetchBackendProductById(id: string): Promise<ManagedProduct | null> {
  if (!isAuthenticated() || !/^[0-9a-f]{24}$/i.test(id)) return null;
  const [productRes, stockRes, branchesRes] = await Promise.all([
    productsApi.get(id),
    inventoryApi.listStock(`?product=${encodeURIComponent(id)}&limit=100`).catch(() => ({
      items: [] as Record<string, unknown>[],
    })),
    branchesApi.list().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
  ]);
  const raw = (productRes.data && typeof productRes.data === "object"
    ? (productRes.data as Record<string, unknown>)
    : productRes) as Record<string, unknown>;
  if (!raw?._id) return null;

  const branchItems = (branchesRes.items ?? branchesRes.data ?? []) as Record<string, unknown>[];
  const branchMap = new Map<string, string>(
    branchItems.map((b) => [String(b._id ?? ""), String(b.name ?? "")]),
  );
  const mapped = mapBackendProductToManaged(raw, stockRes.items ?? [], branchMap);
  upsertManagedProduct(mapped);
  return mapped;
}

export function previewRepricedProduct(product: ManagedProduct, rates: GoldRatesInput) {
  const carat = product.carat ?? inferCaratFromMetal(product.metal, product.purityPercentage);
  const { totalPrice, metalValue, makingCharges, gst } = calculateJewelleryPrice({
    carat,
    weightGrams: product.netWeightGrams,
    rates,
    makingChargePercent: product.makingChargePercent,
    stoneCharges: product.stoneCharges,
    gstPercent: product.gstPercent,
  });

  let compareAtPrice = product.compareAtPrice;
  if (product.compareAtPrice && product.compareAtPrice > product.price && product.price > 0) {
    compareAtPrice = Math.round(totalPrice * (product.compareAtPrice / product.price));
  }

  return {
    carat,
    metalValue,
    makingCharges,
    gst,
    newPrice: totalPrice,
    newCompareAtPrice: compareAtPrice,
    diff: totalPrice - product.price,
  };
}

export function repriceAllManagedProducts(rates: GoldRatesInput): number {
  const current = getSnapshot();
  const updated = current.map((product) => {
    const calc = previewRepricedProduct(product, rates);
    const repricedVariants = product.variants?.map((variant) => {
      const optionText = Object.values(variant.options).join(" ");
      const variantCarat = inferCaratFromMetal(
        `${variant.metal ?? ""} ${optionText} ${product.metal}`,
        variant.purityPercentage ?? product.purityPercentage,
      );
      const { totalPrice } = calculateJewelleryPrice({
        carat: variantCarat,
        weightGrams: variant.netWeightGrams || product.netWeightGrams,
        rates,
        makingChargePercent: product.makingChargePercent,
        stoneCharges: product.stoneCharges,
        gstPercent: product.gstPercent,
      });
      const nextCompare =
        variant.compareAtPrice && variant.compareAtPrice > variant.price && variant.price > 0
          ? Math.round(totalPrice * (variant.compareAtPrice / variant.price))
          : variant.compareAtPrice;
      return {
        ...variant,
        price: totalPrice,
        compareAtPrice: nextCompare,
      };
    });
    return {
      ...product,
      price: calc.newPrice,
      compareAtPrice: calc.newCompareAtPrice,
      ...(repricedVariants ? { variants: repricedVariants } : {}),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
  });
  persist(updated);
  return updated.length;
}
