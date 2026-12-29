"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MultiMetalEditor, summarizeMetalComponents } from "@/components/MultiMetalEditor";
import { ProductBulkUploadView } from "@/components/ProductBulkUploadView";
import { ProductVariantsEditor } from "@/components/ProductVariantsEditor";
import { AdvancedSpecsSection } from "@/components/product-builder/AdvancedSpecsSection";
import {
  builderInputCls,
  builderLabelCls,
  CollapsibleSection,
} from "@/components/product-builder/CollapsibleSection";
import { PricingCalculatorSection } from "@/components/product-builder/PricingCalculatorSection";
import { ProductImagesEditor } from "@/components/product-builder/ProductImagesEditor";
import { ProductVideosEditor } from "@/components/product-builder/ProductVideosEditor";
import { StickyProductSummary } from "@/components/product-builder/StickyProductSummary";
import { Badge, PageHeader } from "@/components/ui";
import { FormattedProductDescription } from "@store/components/FormattedProductDescription";
import {
  branchesApi,
  categoriesApi,
  collectionsApi,
  inventoryApi,
  isAuthenticated,
  metalRatesApi,
  productsApi,
  resolveMediaUrl,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import { formatPrice } from "@/lib/format";
import { adminScopedHref } from "@/lib/navigation";
import { useStoreSettings } from "@/lib/useStoreSettings";
import { calcJewelleryCosting, MAX_JEWELLERY_WEIGHT, round3, sanitizeWeightFloat } from "@/lib/jewelleryCosting";
import {
  categoryOptions,
  collectionOptions,
  createManagedProduct,
  deleteManagedProduct,
  fetchBackendProductById,
  imageGalleryPresets,
  inferMetalTypeForBackend,
  inferPurityMarkForBackend,
  type ManagedProduct,
  mapBackendProductToManaged,
  occasionOptions,
  type ProductStatus,
  type ProductVariant,
  type ProductVariantOption,
  syncManagedProductsFromBackend,
  toSlug,
  updateManagedProduct,
  upsertManagedProduct,
  useManagedProducts,
} from "@/lib/productStore";
import initialGoldRates from "@store/data/gold-rates.json";
import { type GoldRatesInput } from "@store/lib/goldPricing";
import type {
  CategorySlug,
  MakingChargeMode,
  MetalComponent,
  ProductAdvancedAttribute,
} from "@store/lib/types";

const PRODUCT_TYPES = [
  "Plain Gold",
  "Studded Diamond",
  "Bridal Heritage",
  "Polki & Kundan",
  "Gemstone Jewellery",
  "Silver & Semi-Precious",
  "Custom Design",
];

type FormValues = {
  name: string;
  brand: string;
  productType: string;
  designer: string;
  slug: string;
  sku: string;
  huid: string;
  hallmarkStatus: string;
  category: CategorySlug;
  categoryId: string;
  collection: string;
  occasion: string;
  metal: string;
  purityKarat: string;
  purityPercentage: string;
  goldColour: string;
  finish: string;
  grossWeightGrams: string;
  netWeightGrams: string;
  sizeOrLength: string;
  manualSellingPrice: string;
  compareAtPrice: string;
  purchaseCost: string;
  makingChargeType: MakingChargeMode;
  makingChargePercent: string;
  stoneCharges: string;
  stoneSettingCharge: string;
  wastagePercent: string;
  wastageAmount: string;
  otherCharges: string;
  discountAmount: string;
  gstPercent: string;
  stockQty: string;
  reorderLevel: string;
  branch: string;
  warehouse: string;
  warehouseId: string;
  status: ProductStatus;
  description: string;
  details: string[];
  tagsText: string;
  images: string[];
  videos: string[];
  bisHallmarked: boolean;
  isNew: boolean;
  isBestseller: boolean;
  isFeatured: boolean;
  certificationAgency: string;
  certificateNo: string;
  certificateUrl: string;
  diamondWeightCarat: string;
  diamondQuality: string;
  diamondType: string;
  diamondShapeCut: string;
  diamondCut: string;
  diamondClarity: string;
  diamondColour: string;
  diamondStoneCount: string;
  gemStoneName: string;
  gemStoneType: string;
  gemStoneColour: string;
  gemStoneShape: string;
  gemStoneWeight: string;
  gemStoneQuantity: string;
  gemStoneRate: string;
  gemStoneTotalPrice: string;
  advancedAttributes: ProductAdvancedAttribute[];
  metalComponents: MetalComponent[];
  variantOptions: ProductVariantOption[];
  variants: ProductVariant[];
};

function deriveKaratChoice(metal: string, purityPct: number): string {
  const upper = metal.toUpperCase();
  if (upper.includes("24K") || purityPct >= 98) return "24K";
  if (upper.includes("22K") || (purityPct >= 88 && purityPct < 98)) return "22K";
  if (upper.includes("18K") || (purityPct >= 70 && purityPct < 88)) return "18K";
  if (upper.includes("14K") || (purityPct >= 55 && purityPct < 70)) return "14K";
  return "Custom";
}

function makeInitialValues(existing?: ManagedProduct, nextIndex = 13): FormValues {
  if (existing) {
    return {
      name: existing.name,
      brand: existing.brand ?? "Dhammawat Jewellers",
      productType: existing.productType ?? "Plain Gold",
      designer: existing.designer ?? "",
      slug: existing.slug,
      sku: existing.sku,
      huid: existing.huid,
      hallmarkStatus: existing.hallmarkStatus ?? (existing.bisHallmarked ? "Verified" : "Unverified"),
      category: existing.category,
      categoryId: existing.categoryId ?? "",
      collection: existing.collection,
      occasion: existing.occasion,
      metal: existing.metal,
      purityKarat: deriveKaratChoice(existing.metal, existing.purityPercentage),
      purityPercentage: String(existing.purityPercentage),
      goldColour: existing.goldColour ?? "Yellow Gold",
      finish: existing.finish ?? "High Polish",
      grossWeightGrams: String(existing.grossWeightGrams),
      netWeightGrams: String(existing.netWeightGrams),
      sizeOrLength: existing.sizeOrLength,
      manualSellingPrice: existing.price > 0 ? String(existing.price) : "",
      compareAtPrice: existing.compareAtPrice ? String(existing.compareAtPrice) : "",
      purchaseCost: existing.purchaseCost != null ? String(existing.purchaseCost) : "",
      makingChargeType: existing.makingChargeType ?? "percentage",
      makingChargePercent: String(existing.makingChargePercent),
      stoneCharges: String(existing.stoneCharges),
      stoneSettingCharge: String(existing.additionalCharges?.stoneSetting ?? 0),
      wastagePercent: String(existing.additionalCharges?.wastagePercent ?? 0),
      wastageAmount: String(existing.additionalCharges?.wastageAmount ?? 0),
      otherCharges: String(existing.additionalCharges?.otherCharges ?? 0),
      discountAmount: String(existing.additionalCharges?.discount ?? 0),
      gstPercent: String(existing.gstPercent),
      stockQty: String(existing.stockQty),
      reorderLevel: String(existing.reorderLevel),
      branch: existing.branch,
      warehouse: existing.warehouse,
      warehouseId: existing.warehouseId ?? "",
      status: existing.status,
      description: existing.description,
      details: existing.details.length ? [...existing.details] : ["BIS hallmarked"],
      tagsText: existing.tags.join(", "),
      images: existing.images.length ? [...existing.images] : existing.image ? [existing.image] : [],
      videos: existing.videos?.length ? [...existing.videos] : [],
      bisHallmarked: existing.bisHallmarked,
      isNew: Boolean(existing.isNew),
      isBestseller: Boolean(existing.isBestseller),
      isFeatured: existing.isFeatured,
      certificationAgency: existing.certification?.agency ?? "BIS Hallmark",
      certificateNo: existing.certification?.certificateNo ?? "",
      certificateUrl: existing.certification?.certificateUrl ?? "",
      diamondWeightCarat:
        existing.diamondDetails?.weightCarat != null ? String(existing.diamondDetails.weightCarat) : "",
      diamondQuality: existing.diamondDetails?.quality ?? "",
      diamondType: existing.diamondDetails?.type ?? "Natural",
      diamondShapeCut: existing.diamondDetails?.shapeCut ?? "",
      diamondCut: existing.diamondDetails?.cut ?? "",
      diamondClarity: existing.diamondDetails?.clarity ?? "",
      diamondColour: existing.diamondDetails?.colour ?? "",
      diamondStoneCount:
        existing.diamondDetails?.stoneCount != null ? String(existing.diamondDetails.stoneCount) : "",
      gemStoneName: existing.gemstoneDetails?.stoneName ?? existing.diamondDetails?.colorStone ?? "",
      gemStoneType: existing.gemstoneDetails?.stoneType ?? "",
      gemStoneColour: existing.gemstoneDetails?.stoneColour ?? "",
      gemStoneShape: existing.gemstoneDetails?.shape ?? "",
      gemStoneWeight:
        existing.gemstoneDetails?.weightCarat != null ? String(existing.gemstoneDetails.weightCarat) : "",
      gemStoneQuantity:
        existing.gemstoneDetails?.quantity != null ? String(existing.gemstoneDetails.quantity) : "",
      gemStoneRate: existing.gemstoneDetails?.rate != null ? String(existing.gemstoneDetails.rate) : "",
      gemStoneTotalPrice:
        existing.gemstoneDetails?.totalPrice != null ? String(existing.gemstoneDetails.totalPrice) : "",
      advancedAttributes: existing.advancedAttributes ? existing.advancedAttributes.map((a) => ({ ...a })) : [],
      metalComponents: existing.metalComponents
        ? existing.metalComponents.map((c) => ({
            ...c,
            ...(c.materialType === "diamond"
              ? {
                  diamondType: c.diamondType ?? existing.diamondDetails?.type ?? "Natural",
                  quality: c.quality ?? c.purity ?? existing.diamondDetails?.quality ?? "",
                  purity: c.purity ?? c.quality ?? existing.diamondDetails?.quality ?? "",
                }
              : {}),
            ...(c.materialType === "gold" ? { makingChargeValue: 0 } : {}),
          }))
        : [],
      variantOptions: existing.variantOptions
        ? existing.variantOptions.map((o) => ({ ...o, values: [...o.values] }))
        : [],
      variants: existing.variants ? existing.variants.map((v) => ({ ...v, options: { ...v.options } })) : [],
    };
  }

  const r22 = Math.round((initialGoldRates.gold24kPer10g / 10) * (22 / 24));
  const defaultSku = `DJ-NEW-${100 + nextIndex}`;
  const defaultGoldNet = 4.0;
  const defaultGoldPrice = Math.round(defaultGoldNet * r22);

  return {
    name: "",
    brand: "Dhammawat Jewellers",
    productType: "Plain Gold",
    designer: "",
    slug: "",
    sku: defaultSku,
    huid: "",
    hallmarkStatus: "Verified",
    category: "rings",
    categoryId: "",
    collection: "Swarna",
    occasion: "Daily Wear",
    metal: "22K Yellow Gold",
    purityKarat: "22K",
    purityPercentage: "91.6",
    goldColour: "",
    finish: "",
    grossWeightGrams: "4.0",
    netWeightGrams: "4.0",
    sizeOrLength: "",
    manualSellingPrice: "",
    compareAtPrice: "",
    purchaseCost: "",
    makingChargeType: "percentage",
    makingChargePercent: "12",
    stoneCharges: "0",
    stoneSettingCharge: "0",
    wastagePercent: "0",
    wastageAmount: "0",
    otherCharges: "0",
    discountAmount: "0",
    gstPercent: "3",
    stockQty: "10",
    reorderLevel: "2",
    branch: "Main Showroom",
    warehouse: "Main Vault",
    warehouseId: "",
    status: "Published",
    description: "",
    details: [],
    tagsText: "",
    images: [],
    videos: [],
    bisHallmarked: true,
    isNew: false,
    isBestseller: false,
    isFeatured: false,
    certificationAgency: "BIS Hallmark",
    certificateNo: "",
    certificateUrl: "",
    diamondWeightCarat: "",
    diamondQuality: "",
    diamondType: "Natural",
    diamondShapeCut: "",
    diamondCut: "",
    diamondClarity: "",
    diamondColour: "",
    diamondStoneCount: "",
    gemStoneName: "",
    gemStoneType: "",
    gemStoneColour: "",
    gemStoneShape: "",
    gemStoneWeight: "",
    gemStoneQuantity: "",
    gemStoneRate: "",
    gemStoneTotalPrice: "",
    advancedAttributes: [],
    metalComponents: [
      {
        id: "mc-gold-initial",
        materialType: "gold",
        name: "22K Yellow Gold",
        purity: "22K",
        purityPercentage: 91.6,
        colour: "Yellow Gold",
        grossWeight: defaultGoldNet,
        netWeight: defaultGoldNet,
        weightUnit: "g",
        ratePerUnit: r22,
        price: defaultGoldPrice,
        useLiveRate: true,
        makingChargeType: "fixed",
        makingChargeValue: 0,
        finish: "",
      },
    ],
    variantOptions: [],
    variants: [],
  };
}

function makeFullSampleValues(nextIndex = 13): FormValues {
  const r18 = Math.round(initialGoldRates.gold18kPer10g / 10);
  const r14 = Math.round(initialGoldRates.gold14kPer10g / 10);
  const diaRate = initialGoldRates.otherMetals?.find((m) => m.category === "diamond")?.rate ?? 65000;
  const stoneRate = initialGoldRates.otherMetals?.find((m) => m.category === "stone")?.rate ?? 18000;

  const goldNet = 3.2;
  const goldPrice = Math.round(goldNet * r18);
  const diaNet = 0.28;
  const diaPrice = Math.round(diaNet * diaRate);
  const gemNet = 0.1;
  const gemPrice = Math.round(gemNet * stoneRate);
  const defaultSku = `DJ-RIN-${100 + nextIndex}`;
  const defaultHuid = `HUID${String(91000 + nextIndex * 29).slice(0, 6)}`;

  const defaultComponents: MetalComponent[] = [
    {
      id: "mc-gold-initial",
      materialType: "gold",
      name: "18K Rose Gold",
      purity: "18K",
      purityPercentage: 75,
      colour: "Rose Gold",
      sizeOrLength: "Indian Size 14",
      grossWeight: 3.3,
      netWeight: goldNet,
      weightUnit: "g",
      ratePerUnit: r18,
      price: goldPrice,
      useLiveRate: true,
      makingChargeType: "fixed",
      makingChargeValue: 0,
      finish: "High Polish",
    },
    {
      id: "mc-dia-initial",
      materialType: "diamond",
      name: "Natural Solitaire & Accent Diamonds",
      purity: "FG-SI",
      colour: "FG",
      sizeOrLength: "1.8 mm – 3.5 mm",
      grossWeight: diaNet,
      netWeight: diaNet,
      weightUnit: "ct",
      ratePerUnit: diaRate,
      price: diaPrice,
      originalPrice: Math.round(diaPrice * 1.15),
      useLiveRate: true,
      quality: "FG-SI",
      diamondType: "Natural",
      colorStone: "None",
      diamondCut: "Excellent",
      diamondClarity: "SI1",
      diamondColour: "FG",
      shapeCut: "Round Brilliant",
      stoneCount: 16,
      certificate: "IGI + BIS",
      certificateNo: `IGI-2026-${100 + nextIndex}`,
    },
    {
      id: "mc-gem-initial",
      materialType: "gemstone",
      name: "Natural Accent Emerald",
      purity: "AAA",
      colour: "Deep Green",
      sizeOrLength: "2.2 mm",
      grossWeight: gemNet,
      netWeight: gemNet,
      weightUnit: "ct",
      ratePerUnit: stoneRate,
      price: gemPrice,
      quality: "AAA",
      colorStone: "Emerald",
      stoneType: "Natural",
      shapeCut: "Round",
      stoneCount: 2,
    },
  ];

  const defaultVariantOptions: ProductVariantOption[] = [
    { id: "opt-purity", name: "Purity", values: ["18K", "14K"] },
    { id: "opt-color", name: "Metal Colour", values: ["Rose Gold", "Yellow Gold"] },
  ];

  const defaultVariants: ProductVariant[] = [];
  for (const p of ["18K", "14K"]) {
    for (const c of ["Rose Gold", "Yellow Gold"]) {
      const pct = p === "18K" ? 75 : 58.5;
      const rate = p === "18K" ? r18 : r14;
      const wt = p === "18K" ? 3.2 : 2.95;
      const mVal = Math.round(wt * rate);
      const mk = Math.round(mVal * 0.12);
      const total = Math.round((mVal + mk + diaPrice + gemPrice) * 1.03);
      defaultVariants.push({
        id: `var-${p}-${c}`.toLowerCase().replace(/\s+/g, "-"),
        title: `${p} / ${c}`,
        options: { Purity: p, "Metal Colour": c },
        metal: `${p} ${c}`,
        metalColour: c,
        purityPercentage: pct,
        sizeOrLength: "Indian Size 14",
        grossWeightGrams: round3(wt + 0.15),
        netWeightGrams: wt,
        sku: `${defaultSku}-${p}-${c.slice(0, 2).toUpperCase()}`,
        huid: defaultHuid,
        bisHallmarked: true,
        price: total,
        compareAtPrice: Math.round(total * 1.12),
        stockQty: 5,
        available: true,
      });
    }
  }

  return {
    name: "Aurelia 18K Solitaire & Emerald Halo Ring",
    brand: "Dhammawat Jewellers",
    productType: "Studded Diamond",
    designer: "Dhammawat Atelier",
    slug: "aurelia-18k-solitaire-emerald-halo-ring",
    sku: defaultSku,
    huid: defaultHuid,
    hallmarkStatus: "Verified",
    category: "rings",
    categoryId: "",
    collection: "Swarna",
    occasion: "Daily Wear",
    metal: "18K Rose Gold",
    purityKarat: "18K",
    purityPercentage: "75",
    goldColour: "Rose Gold",
    finish: "High Polish",
    grossWeightGrams: "3.45",
    netWeightGrams: "3.2",
    sizeOrLength: "Indian Size 14",
    manualSellingPrice: "",
    compareAtPrice: String(Math.round((goldPrice + diaPrice + gemPrice + Math.round(goldPrice * 0.12)) * 1.15)),
    purchaseCost: String(Math.round((goldPrice + diaPrice + gemPrice) * 0.88)),
    makingChargeType: "percentage",
    makingChargePercent: "12",
    stoneCharges: String(diaPrice + gemPrice),
    stoneSettingCharge: "500",
    wastagePercent: "0",
    wastageAmount: "0",
    otherCharges: "0",
    discountAmount: "0",
    gstPercent: "3",
    stockQty: "20",
    reorderLevel: "3",
    branch: "Main Showroom",
    warehouse: "Main Vault",
    warehouseId: "",
    status: "Published",
    description:
      "Handcrafted 18K BIS hallmarked rose gold solitaire ring set with certified natural diamonds and accent emerald stones. Designed for everyday luxury wear with lifetime polish and exchange support.",
    details: [
      "18K BIS 750 HUID hallmarked gold (3.20 g net)",
      "0.28 ct Natural FG-SI Diamonds (16 stones)",
      "0.10 ct Natural Accent Emerald (2 stones)",
      "Comfort-fit handcrafted atelier finish",
    ],
    tagsText: "18K, Rose Gold, Diamond, Emerald, Hallmarked, Bestseller",
    images: ["/P1.jpeg", "/P2.jpeg"],
    videos: [],
    bisHallmarked: true,
    isNew: true,
    isBestseller: true,
    isFeatured: true,
    certificationAgency: "BIS + IGI",
    certificateNo: `IGI-BIS-2026-${100 + nextIndex}`,
    certificateUrl: "",
    diamondWeightCarat: "0.28",
    diamondQuality: "FG-SI",
    diamondType: "Natural",
    diamondShapeCut: "Round Brilliant",
    diamondCut: "Excellent",
    diamondClarity: "SI1",
    diamondColour: "FG",
    diamondStoneCount: "16",
    gemStoneName: "Natural Accent Emerald",
    gemStoneType: "Natural",
    gemStoneColour: "Green",
    gemStoneShape: "Round",
    gemStoneWeight: "0.10",
    gemStoneQuantity: "2",
    gemStoneRate: String(stoneRate),
    gemStoneTotalPrice: String(gemPrice),
    advancedAttributes: [
      { key: "Setting Style", value: "Prong & Micro-Pave" },
      { key: "Occasion Fit", value: "Daily Wear & Festive" },
      { key: "Warranty", value: "Lifetime Polish & Exchange" },
    ],
    metalComponents: defaultComponents,
    variantOptions: defaultVariantOptions,
    variants: defaultVariants,
  };
}

function ProductEditorForm({
  mode,
  existing,
  nextIndex,
}: {
  mode: "create" | "edit";
  existing?: ManagedProduct;
  nextIndex: number;
}) {
  const router = useRouter();
  const auth = useAuthSession();
  const draftKey = `dj-product-builder-draft-${mode}-${existing?.id ?? "new"}`;

  const [form, setForm] = useState<FormValues>(() => makeInitialValues(existing, nextIndex));
  const [initialSerialized] = useState<string>(() => JSON.stringify(makeInitialValues(existing, nextIndex)));
  const [slugTouched, setSlugTouched] = useState(Boolean(existing));
  const [showCustomSlug, setShowCustomSlug] = useState(false);
  const [showDescPreview, setShowDescPreview] = useState(false);
  const [showOptionalClass, setShowOptionalClass] = useState(Boolean(existing));
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    "01": true,
    "02": true,
    "03": false,
    "04": false,
    "05": false,
  });
  const [autoSyncMultiMetal, setAutoSyncMultiMetal] = useState(true);
  const [pendingDraft, setPendingDraft] = useState<{ savedAt: string; values: FormValues } | null>(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);

  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [isUploadingVideos, setIsUploadingVideos] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);

  const [backendCategories, setBackendCategories] = useState<{ _id: string; name: string; slug: string }[]>([]);
  const [backendCollections, setBackendCollections] = useState<string[]>([]);
  const [backendBranches, setBackendBranches] = useState<{ _id: string; name: string; address?: string }[]>([]);
  const [backendWarehouses, setBackendWarehouses] = useState<{ _id: string; name: string; branch: string }[]>([]);
  const storeSettings = useStoreSettings();
  const storeCity = storeSettings.city.trim();
  const storeAddress = storeSettings.address.trim();
  const storeBranchLabel = storeCity ? `${storeCity} Showroom` : "Main Showroom";
  const storeVaultLabel = storeCity ? `${storeCity} Main Vault` : "Main Vault";
  const [liveRates, setLiveRates] = useState<GoldRatesInput>({
    gold24kPer10g: initialGoldRates.gold24kPer10g,
    gold18kPer10g: initialGoldRates.gold18kPer10g,
    gold14kPer10g: initialGoldRates.gold14kPer10g,
    otherMetals: Array.isArray(initialGoldRates.otherMetals)
      ? (initialGoldRates.otherMetals as GoldRatesInput["otherMetals"])
      : [],
  });

  // Load saved local draft if present
  useEffect(() => {
    if (existing) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const params = new URLSearchParams(window.location.search);
        const paramCat = params.get("category")?.trim().toLowerCase();
        const paramCollection = params.get("collection")?.trim();
        if (paramCat || paramCollection) {
          setForm((prev) => ({
            ...prev,
            ...(paramCat
              ? { category: paramCat, sku: `DJ-${paramCat.slice(0, 3).toUpperCase()}-${100 + nextIndex}` }
              : {}),
            ...(paramCollection ? { collection: paramCollection } : {}),
          }));
        }
      } catch {
        // Ignore query parse failures
      }
    });
    return () => {
      active = false;
    };
  }, [existing, nextIndex]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as { savedAt?: string; values?: FormValues };
        if (parsed?.values && parsed.savedAt && JSON.stringify(parsed.values) !== initialSerialized) {
          setPendingDraft({ savedAt: parsed.savedAt, values: parsed.values });
        }
      } catch {
        // Ignore draft read errors
      }
    });
    return () => {
      active = false;
    };
  }, [draftKey, initialSerialized]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(form) !== initialSerialized,
    [form, initialSerialized],
  );

  // Debounced auto-save draft to localStorage
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const timer = window.setTimeout(() => {
      try {
        const savedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        window.localStorage.setItem(draftKey, JSON.stringify({ savedAt, values: form }));
        setLastDraftSavedAt(savedAt);
      } catch {
        // Ignore storage quota errors
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [draftKey, form, hasUnsavedChanges]);

  useEffect(() => {
    let active = true;
    metalRatesApi
      .caratRates()
      .catch(() => null)
      .then((data) => {
        const rateObj = (data as Record<string, unknown> | null)?.gold24kPer10g
          ? (data as GoldRatesInput)
          : ((data as { data?: GoldRatesInput } | null)?.data ?? null);
        if (active && rateObj?.gold24kPer10g) setLiveRates(rateObj);
      });

    if (auth) {
      categoriesApi
        .list()
        .then((res) => {
          if (!active) return;
          const raw = (res.items ?? res.data ?? []) as Record<string, unknown>[];
          const cats = raw
            .map((c) => ({ _id: String(c._id ?? ""), name: String(c.name ?? ""), slug: String(c.slug ?? "") }))
            .filter((c) => c._id && c.name);
          setBackendCategories(cats);
          if (cats.length > 0) {
            setForm((prev) => {
              if (prev.categoryId && cats.some((c) => c._id === prev.categoryId)) return prev;
              const match = cats.find((c) => c.slug === prev.category) ?? cats[0];
              return { ...prev, categoryId: match._id };
            });
          }
        })
        .catch(() => {});

      collectionsApi
        .list()
        .then((res) => {
          if (!active) return;
          const raw = (res.items ?? res.data ?? []) as Record<string, unknown>[];
          const names = raw
            .map((c) => String(c.name ?? "").trim())
            .filter(Boolean);
          if (names.length > 0) setBackendCollections(names);
        })
        .catch(() => {});

      Promise.all([
        branchesApi.list().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
        inventoryApi.listWarehouses().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
      ]).then(([bRes, wRes]) => {
        if (!active) return;
        const bList = ((bRes.items ?? bRes.data ?? []) as Record<string, unknown>[])
          .map((b) => ({ _id: String(b._id ?? ""), name: String(b.name ?? ""), address: String(b.address ?? "") }))
          .filter((b) => b._id && b.name);
        const wList = ((wRes.items ?? wRes.data ?? []) as Record<string, unknown>[])
          .map((w) => ({ _id: String(w._id ?? ""), name: String(w.name ?? ""), branch: String(w.branch ?? "") }))
          .filter((w) => w._id && w.name);
        setBackendBranches(bList);
        setBackendWarehouses(wList);
        if (wList.length > 0) {
          setForm((prev) => {
            if (prev.warehouseId && wList.some((w) => w._id === prev.warehouseId)) return prev;
            const cityMatch = storeCity
              ? wList.find((w) => w.name.toLowerCase().includes(storeCity.toLowerCase()))
              : undefined;
            const matchedWh = wList.find((w) => w.name === prev.warehouse) ?? cityMatch ?? wList[0];
            const matchedBranch = bList.find((b) => b._id === matchedWh.branch);
            return {
              ...prev,
              warehouseId: matchedWh._id,
              warehouse: matchedWh.name,
              branch: matchedBranch?.name ?? prev.branch,
            };
          });
        }
      });
    }

    return () => {
      active = false;
    };
  }, [auth, storeCity]);

  useEffect(() => {
    if (mode !== "create" || !storeCity) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const isDefaultBranch = (val: string) => !val || /^(main branch|main showroom|hazratganj flagship)$/i.test(val.trim());
      const isDefaultWh = (val: string) => !val || /^(main vault|hazratganj main vault)$/i.test(val.trim());
      const cityLower = storeCity.toLowerCase();
      const matchedBranch = backendBranches.find(
        (b) => b.name.toLowerCase().includes(cityLower) || (b.address || "").toLowerCase().includes(cityLower),
      );
      const matchedWh = matchedBranch
        ? backendWarehouses.find((w) => w.branch === matchedBranch._id)
        : backendWarehouses.find((w) => w.name.toLowerCase().includes(cityLower));

      setForm((prev) => {
        const nextBranch = matchedBranch?.name ?? (isDefaultBranch(prev.branch) ? storeBranchLabel : prev.branch);
        const nextWhName = matchedWh?.name ?? (isDefaultWh(prev.warehouse) ? storeVaultLabel : prev.warehouse);
        const nextWhId = matchedWh?._id ?? prev.warehouseId;
        if (nextBranch === prev.branch && nextWhName === prev.warehouse && nextWhId === prev.warehouseId) {
          return prev;
        }
        return {
          ...prev,
          branch: nextBranch,
          warehouse: nextWhName,
          warehouseId: nextWhId,
        };
      });
    });
    return () => {
      active = false;
    };
  }, [backendBranches, backendWarehouses, mode, storeBranchLabel, storeCity, storeVaultLabel]);

  const netWt = Number(form.netWeightGrams) || 0;
  const grossWt = Number(form.grossWeightGrams) || 0;
  const purity = Number(form.purityPercentage) || 91.6;
  const makingPct = Number(form.makingChargePercent) || 0;
  const stoneAmt = Number(form.stoneCharges) || 0;
  const gstPct = Number(form.gstPercent) || 3;
  const manualPriceNum = form.manualSellingPrice.trim() ? Number(form.manualSellingPrice) : null;
  const diamondOriginalDiff = useMemo(
    () =>
      form.metalComponents
        .filter((c) => c.materialType === "diamond" && (c.originalPrice ?? 0) > c.price)
        .reduce((sum, c) => sum + ((c.originalPrice ?? 0) - c.price), 0),
    [form.metalComponents],
  );
  const mrpPrice = useMemo(() => {
    const manualMrp = Math.round(Number(form.compareAtPrice) || 0);
    if (manualMrp > 0) return manualMrp;
    if (diamondOriginalDiff > 0) return Math.round(Number(form.manualSellingPrice) || 0) || diamondOriginalDiff;
    return 0;
  }, [diamondOriginalDiff, form.compareAtPrice, form.manualSellingPrice]);
  const costPriceNum = form.purchaseCost.trim() ? Number(form.purchaseCost) : null;

  const baseCosting = useMemo(
    () =>
      calcJewelleryCosting({
        metalLabel: form.metal,
        purityPercentage: purity,
        grossWeightGrams: grossWt,
        netWeightGrams: netWt,
        components: form.metalComponents,
        rates: liveRates,
        makingChargeType: form.makingChargeType,
        makingChargeValue: makingPct,
        stoneCharges: stoneAmt,
        stoneSettingCharge: Number(form.stoneSettingCharge) || 0,
        wastagePercent: Number(form.wastagePercent) || 0,
        wastageAmount: Number(form.wastageAmount) || 0,
        otherCharges: Number(form.otherCharges) || 0,
        discountAmount: Number(form.discountAmount) || 0,
        gstPercent: gstPct,
        manualSellingPrice: manualPriceNum,
        mrpPrice: mrpPrice > 0 ? mrpPrice : 0,
        costPrice: costPriceNum,
      }),
    [
      costPriceNum,
      form.discountAmount,
      form.makingChargeType,
      form.metal,
      form.metalComponents,
      form.otherCharges,
      form.stoneSettingCharge,
      form.wastageAmount,
      form.wastagePercent,
      grossWt,
      gstPct,
      liveRates,
      makingPct,
      manualPriceNum,
      mrpPrice,
      netWt,
      purity,
      stoneAmt,
    ],
  );

  const effectiveMrp = useMemo(() => {
    const explicitMrp = Math.round(Number(form.compareAtPrice) || 0);
    if (explicitMrp > 0) return explicitMrp;
    if (diamondOriginalDiff > 0) return baseCosting.effectiveSellingPrice + diamondOriginalDiff;
    return 0;
  }, [baseCosting.effectiveSellingPrice, diamondOriginalDiff, form.compareAtPrice]);

  const costing = useMemo(() => {
    if (effectiveMrp === mrpPrice) return baseCosting;
    const mrpDiscountAmount =
      effectiveMrp > baseCosting.effectiveSellingPrice
        ? effectiveMrp - baseCosting.effectiveSellingPrice
        : 0;
    const mrpDiscountPercent =
      mrpDiscountAmount > 0 && effectiveMrp > 0
        ? Math.round((mrpDiscountAmount / effectiveMrp) * 100)
        : 0;
    return {
      ...baseCosting,
      mrpDiscountAmount,
      mrpDiscountPercent,
    };
  }, [baseCosting, effectiveMrp, mrpPrice]);

  const jumpToSection = (step: "01" | "02" | "03" | "04" | "05") => {
    setOpenSections((prev) => ({ ...prev, [step]: true }));
    if (typeof document !== "undefined") {
      window.requestAnimationFrame(() => {
        document.getElementById(`section-${step}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  const activeVariants = form.variants.filter((v) => v.available);
  const variantTotalStock = form.variants.reduce((sum, v) => sum + (v.available ? v.stockQty : 0), 0);
  const variantPrices = (activeVariants.length ? activeVariants : form.variants)
    .map((v) => v.price)
    .filter((p) => p > 0);
  const minVariantPrice = variantPrices.length ? Math.min(...variantPrices) : 0;
  const maxVariantPrice = variantPrices.length ? Math.max(...variantPrices) : 0;

  const hasDiamondComponent = form.metalComponents.some((c) => c.materialType === "diamond");
  const hasGemstoneComponent = form.metalComponents.some((c) => c.materialType === "gemstone");

  const applyMultiMetalSync = (
    prev: FormValues,
    components: MetalComponent[],
    summary: ReturnType<typeof summarizeMetalComponents>,
  ): FormValues => {
    const stoneVal = components
      .filter((c) => c.materialType === "diamond" || c.materialType === "gemstone")
      .reduce((sum, c) => sum + (Number(c.price) || 0), 0);
    const firstGold = components.find((c) => c.materialType === "gold");
    const firstDiamond = components.find((c) => c.materialType === "diamond");
    const firstGem = components.find((c) => c.materialType === "gemstone");

    return {
      ...prev,
      metalComponents: components,
      netWeightGrams: String(summary.totalNetGrams > 0 ? summary.totalNetGrams : prev.netWeightGrams),
      grossWeightGrams: String(summary.totalGrossGrams > 0 ? summary.totalGrossGrams : prev.grossWeightGrams),
      stoneCharges: String(stoneVal),
      // Never silently overwrite manual selling price if admin entered one explicitly
      ...(firstGold?.colour ? { goldColour: firstGold.colour } : {}),
      ...(firstGold?.sizeOrLength ? { sizeOrLength: firstGold.sizeOrLength } : {}),
      ...(summary.totalDiamondCarats > 0 ? { diamondWeightCarat: String(summary.totalDiamondCarats) } : {}),
      ...(firstDiamond?.quality ? { diamondQuality: firstDiamond.quality } : {}),
      ...(firstDiamond?.diamondType ? { diamondType: firstDiamond.diamondType } : {}),
      ...(firstDiamond?.shapeCut ? { diamondShapeCut: firstDiamond.shapeCut } : {}),
      ...(firstDiamond?.diamondCut ? { diamondCut: firstDiamond.diamondCut } : {}),
      ...(firstDiamond?.diamondClarity ? { diamondClarity: firstDiamond.diamondClarity } : {}),
      ...(firstDiamond?.diamondColour ? { diamondColour: firstDiamond.diamondColour } : {}),
      ...(firstDiamond?.stoneCount != null ? { diamondStoneCount: String(firstDiamond.stoneCount) } : {}),
      ...(firstGem?.colorStone || firstGem?.name || firstDiamond?.colorStone
        ? { gemStoneName: firstGem?.colorStone || firstGem?.name || firstDiamond?.colorStone }
        : {}),
      ...(firstGem?.stoneType ? { gemStoneType: firstGem.stoneType } : {}),
      ...(firstGem?.colour ? { gemStoneColour: firstGem.colour } : {}),
      ...(firstGem?.shapeCut ? { gemStoneShape: firstGem.shapeCut } : {}),
      ...(firstGem?.netWeight ? { gemStoneWeight: String(firstGem.netWeight) } : {}),
      ...(firstGem?.ratePerUnit ? { gemStoneRate: String(firstGem.ratePerUnit) } : {}),
      ...(firstGem?.price ? { gemStoneTotalPrice: String(firstGem.price) } : {}),
    };
  };

  const handleMultiMetalChange = (nextComponents: MetalComponent[]) => {
    setForm((prev) => {
      if (!autoSyncMultiMetal || nextComponents.length === 0) {
        return { ...prev, metalComponents: nextComponents };
      }
      const nextSummary = summarizeMetalComponents(
        nextComponents,
        Number(prev.gstPercent) || 3,
        prev.makingChargeType === "percentage" ? Number(prev.makingChargePercent) || 0 : 0,
        liveRates,
        prev.makingChargeType,
        Number(prev.makingChargePercent) || 0,
      );
      return applyMultiMetalSync(prev, nextComponents, nextSummary);
    });
  };

  const handleSyncMultiMetalTotals = (summary: ReturnType<typeof summarizeMetalComponents>) => {
    setForm((prev) => applyMultiMetalSync(prev, prev.metalComponents, summary));
  };

  const handleUpdateBullionRates = async (nextRates: GoldRatesInput) => {
    if (!auth) {
      throw new Error("Please sign in as Admin to update bullion rates.");
    }
    await metalRatesApi.setCaratRates({
      gold24kPer10g: nextRates.gold24kPer10g,
      gold18kPer10g: nextRates.gold18kPer10g,
      gold14kPer10g: nextRates.gold14kPer10g,
      otherMetals: nextRates.otherMetals,
    });
    setLiveRates(nextRates);
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: slugTouched ? prev.slug : toSlug(value),
    }));
  };

  const handleUploadFiles = async (files: FileList) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setIsUploadingImages(true);

    try {
      await Promise.all(
        Array.from(files).map(async (file) => {
          if (!file.type.startsWith("image/")) {
            setUploadError("Only image files (JPG, PNG, WEBP) are supported.");
            return;
          }
          if (file.size > 8 * 1024 * 1024) {
            setUploadError("Please upload images smaller than 8 MB each.");
            return;
          }
          if (isAuthenticated()) {
            try {
              const uploaded = await uploadsApi.uploadFile(file, "products");
              const url = resolveMediaUrl(uploaded.url);
              setForm((prev) => ({
                ...prev,
                images: prev.images.includes(url) ? prev.images : [...prev.images, url],
              }));
              return;
            } catch {
              // Fall back to local FileReader preview
            }
          }
          await new Promise<void>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = reader.result;
              if (typeof result === "string") {
                setForm((prev) => ({
                  ...prev,
                  images: prev.images.includes(result) ? prev.images : [...prev.images, result],
                }));
              }
              resolve();
            };
            reader.onerror = () => resolve();
            reader.readAsDataURL(file);
          });
        }),
      );
    } finally {
      setIsUploadingImages(false);
    }
  };

  const handleUploadVideos = async (files: FileList) => {
    if (!files || files.length === 0) return;
    setVideoUploadError(null);
    setIsUploadingVideos(true);

    try {
      await Promise.all(
        Array.from(files).map(async (file) => {
          const isVideoFile =
            file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name);
          if (!isVideoFile) {
            setVideoUploadError("Only MP4, WebM, or MOV video files are supported.");
            return;
          }
          if (file.size > 50 * 1024 * 1024) {
            setVideoUploadError("Please upload videos smaller than 50 MB each.");
            return;
          }
          if (isAuthenticated()) {
            try {
              const uploaded = await uploadsApi.uploadFile(file, "products");
              const url = resolveMediaUrl(uploaded.url);
              setForm((prev) => ({
                ...prev,
                videos: prev.videos.includes(url) ? prev.videos : [...prev.videos, url].slice(0, 6),
              }));
              return;
            } catch (err) {
              setVideoUploadError(err instanceof Error ? err.message : "Video upload failed.");
              return;
            }
          }
          const localUrl = URL.createObjectURL(file);
          setForm((prev) => ({
            ...prev,
            videos: prev.videos.includes(localUrl) ? prev.videos : [...prev.videos, localUrl].slice(0, 6),
          }));
        }),
      );
    } finally {
      setIsUploadingVideos(false);
    }
  };

  const handleCertificateUpload = async (file: File) => {
    if (isAuthenticated()) {
      try {
        const uploaded = await uploadsApi.uploadFile(file, "general");
        setForm((prev) => ({ ...prev, certificateUrl: resolveMediaUrl(uploaded.url) }));
        return;
      } catch {
        // Fallback below
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, certificateUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAutoGenerateDescription = () => {
    const productName = form.name.trim() || "Jewellery Piece";
    const skuText = form.sku.trim() || `DJ-NEW-${100 + nextIndex}`;
    const firstGold = form.metalComponents.find((c) => c.materialType === "gold");
    const firstDiamond = form.metalComponents.find((c) => c.materialType === "diamond");
    const metalDisplay = firstGold
      ? `${firstGold.purity ? `${firstGold.purity} ` : ""}${firstGold.colour || firstGold.name}`.trim()
      : form.metal.trim() || "22K Yellow Gold";
    const diaCt = costing.totalDiamondCarats > 0 ? costing.totalDiamondCarats : Number(form.diamondWeightCarat) || 0;
    const diaCutText = form.diamondCut.trim() || form.diamondShapeCut.trim() || "";
    const makingText =
      form.makingChargeType === "fixed"
        ? `₹${Number(form.makingChargePercent) || 0}`
        : form.makingChargeType === "per_gram"
          ? `₹${Number(form.makingChargePercent) || 0}/GM`
          : `${Number(form.makingChargePercent) || 0}%`;

    const introDia =
      diaCt > 0
        ? ` Featuring sparkling ${diaCt} CT${diaCutText ? ` ${diaCutText}-cut` : ""} diamonds, this piece combines timeless beauty with modern sophistication.`
        : " Handcrafted with hallmark precision, this piece combines timeless beauty with modern sophistication.";

    const bulletLines = [
      `- Product Name: ${productName}`,
      `- SKU: ${skuText}`,
      `- Metal: ${metalDisplay}`,
      `- Gross Weight: ${costing.grossWeightGrams} GM`,
      `- Net Weight: ${costing.netMetalWeightGrams} GM`,
      ...(diaCt > 0 ? [`- Diamond Weight: ${diaCt} CT`] : []),
      ...(firstDiamond?.diamondType ? [`- Diamond Type: ${firstDiamond.diamondType}`] : []),
      ...(firstDiamond?.quality || form.diamondQuality
        ? [`- Diamond Quality: ${firstDiamond?.quality || form.diamondQuality}`]
        : []),
      ...(diaCutText ? [`- Diamond Cut: ${diaCutText}`] : []),
      `- Making Charges: ${makingText}`,
    ];

    const formatted = [
      `${metalDisplay} ${productName} – ${skuText}`,
      `Enhance your elegance with this beautifully crafted ${metalDisplay} ${productName}.${introDia} Designed with a ${form.finish || "premium"} finish, it is perfect for everyday styling, celebrations, and special occasions.`,
      "Product Details:",
      bulletLines.join("\n"),
      "A perfect blend of elegance, sparkle, and craftsmanship.",
    ].join("\n\n");

    setForm((prev) => ({ ...prev, description: formatted }));
  };

  const handleDescriptionFileUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, description: reader.result!.toString().slice(0, 5000) }));
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    const trimmedName = form.name.trim();
    const effectivePrice = costing.effectiveSellingPrice;

    if (!trimmedName || effectivePrice <= 0) {
      setSubmitError("Please enter a valid product name and ensure final selling price is greater than ₹0.");
      return;
    }
    const safeNetWt = sanitizeWeightFloat(netWt);
    const safeGrossWt = sanitizeWeightFloat(grossWt);
    if (!Number.isFinite(netWt) || netWt <= 0 || netWt > MAX_JEWELLERY_WEIGHT || safeNetWt <= 0) {
      setSubmitError("Net Metal Weight must be between 0.001 g and 10,000 g.");
      return;
    }
    if (!Number.isFinite(grossWt) || grossWt < 0 || grossWt > MAX_JEWELLERY_WEIGHT) {
      setSubmitError("Gross Weight must be between 0 g and 10,000 g.");
      return;
    }
    const resolvedGross = round3(Math.max(safeNetWt, safeGrossWt || safeNetWt));
    if (safeGrossWt > 0 && safeNetWt > safeGrossWt) {
      setSubmitError("Net Metal Weight cannot exceed Gross Weight.");
      return;
    }
    for (const comp of form.metalComponents) {
      const rawNet = Number(comp.netWeight) || 0;
      const rawGross = Number(comp.grossWeight) || 0;
      if (!Number.isFinite(rawNet) || rawNet < 0 || rawNet > MAX_JEWELLERY_WEIGHT || !Number.isFinite(rawGross) || rawGross < 0 || rawGross > MAX_JEWELLERY_WEIGHT) {
        setSubmitError(`Component "${comp.name}": weight must be between 0 and 10,000.`);
        return;
      }
      const cNet = sanitizeWeightFloat(rawNet);
      const cGross = sanitizeWeightFloat(rawGross);
      if (cGross > 0 && cNet > cGross) {
        setSubmitError(`Component "${comp.name}": Net weight cannot exceed Gross weight.`);
        return;
      }
    }

    const cleanImages = form.images.length ? form.images : ["/categorys/Ring.jpeg"];
    const cleanDetails = form.details.map((d) => d.trim()).filter(Boolean);
    const cleanTags = form.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const cleanComponents: MetalComponent[] = form.metalComponents
      .map((comp) => {
        const cNet = sanitizeWeightFloat(comp.netWeight);
        const cGross = Math.max(cNet, sanitizeWeightFloat(comp.grossWeight) || cNet);
        return {
          ...comp,
          name: comp.name.trim() || comp.customMaterialName?.trim() || "Metal Component",
          customMaterialName: comp.customMaterialName?.trim() || undefined,
          purity: comp.purity?.trim() || undefined,
          colour: comp.colour?.trim() || undefined,
          sizeOrLength: comp.sizeOrLength?.trim() || undefined,
          netWeight: cNet,
          grossWeight: cGross,
          ratePerUnit: comp.ratePerUnit != null ? Math.max(0, Number(comp.ratePerUnit) || 0) : undefined,
          price: Math.max(0, Math.round(Number(comp.price) || 0)),
          originalPrice:
            comp.originalPrice != null && comp.originalPrice > 0
              ? Math.round(Number(comp.originalPrice) || 0)
              : undefined,
          makingChargeType: comp.makingChargeType === "fixed" ? ("fixed" as const) : comp.makingChargeType === "per_gram" ? ("per_gram" as const) : ("percentage" as const),
          makingChargeValue:
            form.makingChargeType !== "per_component"
              ? 0
              : comp.makingChargeValue != null
                ? Math.max(0, Number(comp.makingChargeValue) || 0)
                : undefined,
          quality: comp.quality?.trim() || undefined,
          diamondType: comp.diamondType?.trim() || undefined,
          diamondCut: comp.diamondCut?.trim() || undefined,
          diamondClarity: comp.diamondClarity?.trim() || undefined,
          diamondColour: comp.diamondColour?.trim() || undefined,
          shapeCut: comp.shapeCut?.trim() || undefined,
          colorStone: comp.colorStone?.trim() || undefined,
          stoneType: comp.stoneType?.trim() || undefined,
          certificate: comp.certificate?.trim() || undefined,
          certificateNo: comp.certificateNo?.trim() || undefined,
          finish: comp.finish?.trim() || undefined,
          notes: comp.notes?.trim() || undefined,
        };
      })
      .filter((comp) => comp.name.length > 0);

    const cleanAdvancedAttributes = form.advancedAttributes
      .map((a) => ({ key: a.key.trim(), value: a.value.trim() }))
      .filter((a) => a.key.length > 0 && a.value.length > 0);

    const stoneWeightGrams = cleanComponents
      .filter((c) => c.materialType === "diamond" || c.materialType === "gemstone")
      .reduce((sum, c) => sum + c.netWeight * (c.weightUnit === "ct" ? 0.2 : 1), 0);

    const certificationPayload =
      form.certificationAgency.trim() || form.certificateNo.trim() || form.certificateUrl.trim()
        ? {
            ...(form.certificationAgency.trim() ? { agency: form.certificationAgency.trim() } : {}),
            ...(form.certificateNo.trim() ? { certificateNo: form.certificateNo.trim() } : {}),
            ...(form.certificateUrl.trim() ? { certificateUrl: form.certificateUrl.trim() } : {}),
          }
        : undefined;

    const firstDiamondComp = cleanComponents.find((c) => c.materialType === "diamond");
    const resolvedDiamondType = firstDiamondComp?.diamondType?.trim() || form.diamondType.trim();
    const resolvedDiamondQuality =
      firstDiamondComp?.quality?.trim() ||
      firstDiamondComp?.purity?.trim() ||
      form.diamondQuality.trim();

    const diamondDetailsPayload =
      form.diamondWeightCarat.trim() ||
      resolvedDiamondQuality ||
      form.diamondShapeCut.trim() ||
      form.diamondCut.trim() ||
      form.diamondClarity.trim() ||
      form.diamondColour.trim() ||
      form.diamondStoneCount.trim()
        ? {
            ...(form.diamondWeightCarat.trim()
              ? { weightCarat: Math.max(0, Number(form.diamondWeightCarat) || 0) }
              : {}),
            ...(resolvedDiamondQuality ? { quality: resolvedDiamondQuality } : {}),
            ...(resolvedDiamondType ? { type: resolvedDiamondType } : {}),
            ...(form.gemStoneName.trim() ? { colorStone: form.gemStoneName.trim() } : {}),
            ...(form.diamondShapeCut.trim() ? { shapeCut: form.diamondShapeCut.trim() } : {}),
            ...(form.diamondCut.trim() ? { cut: form.diamondCut.trim() } : {}),
            ...(form.diamondClarity.trim() ? { clarity: form.diamondClarity.trim() } : {}),
            ...(form.diamondColour.trim() ? { colour: form.diamondColour.trim() } : {}),
            ...(form.diamondStoneCount.trim()
              ? { stoneCount: Math.max(0, Math.round(Number(form.diamondStoneCount) || 0)) }
              : {}),
          }
        : undefined;

    const gemstoneDetailsPayload =
      form.gemStoneName.trim() || form.gemStoneWeight.trim() || form.gemStoneTotalPrice.trim()
        ? {
            ...(form.gemStoneName.trim() ? { stoneName: form.gemStoneName.trim() } : {}),
            ...(form.gemStoneType.trim() ? { stoneType: form.gemStoneType.trim() } : {}),
            ...(form.gemStoneColour.trim() ? { stoneColour: form.gemStoneColour.trim() } : {}),
            ...(form.gemStoneShape.trim() ? { shape: form.gemStoneShape.trim() } : {}),
            ...(form.gemStoneWeight.trim() ? { weightCarat: Math.max(0, Number(form.gemStoneWeight) || 0) } : {}),
            ...(form.gemStoneQuantity.trim()
              ? { quantity: Math.max(0, Math.round(Number(form.gemStoneQuantity) || 0)) }
              : {}),
            ...(form.gemStoneRate.trim() ? { rate: Math.max(0, Number(form.gemStoneRate) || 0) } : {}),
            ...(form.gemStoneTotalPrice.trim()
              ? { totalPrice: Math.max(0, Number(form.gemStoneTotalPrice) || 0) }
              : {}),
          }
        : undefined;

    const additionalChargesPayload = {
      stoneSetting: Math.max(0, Number(form.stoneSettingCharge) || 0),
      wastagePercent: Math.max(0, Number(form.wastagePercent) || 0),
      wastageAmount: Math.max(0, Number(form.wastageAmount) || 0),
      otherCharges: Math.max(0, Number(form.otherCharges) || 0),
      discount: Math.max(0, Number(form.discountAmount) || 0),
    };

    const cleanVariantOptions = form.variantOptions
      .map((opt) => ({
        ...opt,
        name: opt.name.trim(),
        values: opt.values.map((v) => v.trim()).filter(Boolean),
      }))
      .filter((opt) => opt.name.length > 0 && opt.values.length > 0);

    const cleanVariants = form.variants.map((variant) => ({
      ...variant,
      title: variant.title.trim() || variant.sku.trim() || "Custom Variant",
      metal: variant.metal?.trim() || form.metal.trim() || "22K Yellow Gold",
      metalColour: variant.metalColour?.trim() || undefined,
      purityPercentage: variant.purityPercentage ?? purity,
      sizeOrLength: variant.sizeOrLength?.trim() || form.sizeOrLength.trim() || "Standard",
      grossWeightGrams: sanitizeWeightFloat(variant.grossWeightGrams ?? variant.netWeightGrams),
      netWeightGrams: sanitizeWeightFloat(variant.netWeightGrams),
      sku: variant.sku.trim().toUpperCase(),
      huid: variant.huid.trim().toUpperCase(),
      image: variant.image?.trim() || undefined,
      bisHallmarked: variant.bisHallmarked ?? form.bisHallmarked,
      price: Math.max(0, Math.round(Number(variant.price) || 0)),
      compareAtPrice:
        variant.compareAtPrice && variant.compareAtPrice > variant.price
          ? Math.round(variant.compareAtPrice)
          : undefined,
      stockQty: Math.max(0, Math.round(Number(variant.stockQty) || 0)),
    }));

    const resolvedStockQty =
      cleanVariants.length > 0
        ? cleanVariants.reduce((sum, v) => sum + (v.available ? v.stockQty : 0), 0)
        : Math.max(0, Math.round(Number(form.stockQty) || 0));

    const backendMakingType = form.makingChargeType === "per_component" ? "fixed" : form.makingChargeType;
    const backendMakingValue =
      form.makingChargeType === "per_component"
        ? costing.makingCharges
        : form.makingChargeType === "percentage"
          ? Math.max(0, Math.min(100, makingPct))
          : Math.max(0, makingPct);

    if (isAuthenticated()) {
      setSaving(true);
      try {
        let resolvedCategoryId = form.categoryId;
        if (!resolvedCategoryId) {
          const catRes = await categoriesApi.list();
          const catList = (catRes.items ?? catRes.data ?? []) as Record<string, unknown>[];
          const match =
            catList.find((c) => String(c.slug ?? "").toLowerCase() === form.category) ?? catList[0];
          resolvedCategoryId = String(match?._id ?? "");
        }
        if (!/^[0-9a-f]{24}$/i.test(resolvedCategoryId)) {
          throw new Error("No valid category found in MongoDB. Run backend seed or create a category first.");
        }

        const sanitizedSku = (
          form.sku.trim() || `DJ-${form.category.slice(0, 3).toUpperCase()}-${nextIndex}`
        )
          .toUpperCase()
          .replace(/[^A-Z0-9-]+/g, "-");
        const sanitizedSlug = (form.slug.trim() || toSlug(trimmedName) || sanitizedSku.toLowerCase())
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "");

        const validBackendImages = cleanImages.filter(
          (src) => src.startsWith("/") || /^https?:\/\//i.test(src),
        );
        const validBackendVideos = (form.videos ?? [])
          .map((s) => s.trim())
          .filter((src) => src.startsWith("/") || /^https?:\/\//i.test(src))
          .slice(0, 6);
        const preTaxSellingPrice = costing.isSellingPriceOverridden
          ? Math.round((effectivePrice / (1 + gstPct / 100)) * 100) / 100
          : null;

        const backendPayload: Record<string, unknown> = {
          name: trimmedName,
          brand: form.brand.trim() || "Dhammawat Jewellers",
          productType: form.productType || undefined,
          designer: form.designer.trim() || undefined,
          ...(sanitizedSlug ? { slug: sanitizedSlug } : {}),
          sku: sanitizedSku,
          huid: form.bisHallmarked ? form.huid.trim().toUpperCase() || undefined : undefined,
          hallmarkStatus: form.hallmarkStatus,
          category: resolvedCategoryId,
          collectionName: form.collection || undefined,
          occasion: form.occasion || undefined,
          sizeOrLength: form.sizeOrLength.trim() || "Standard",
          description:
            form.description.trim() || "Handcrafted BIS hallmarked jewellery by Dhammawat Jewellers.",
          details: cleanDetails.length ? cleanDetails : ["BIS hallmarked"],
          tags: cleanTags.slice(0, 20),
          metalType: inferMetalTypeForBackend(form.metal),
          metalLabel: form.metal.trim() || "22K Yellow Gold",
          goldColour: form.goldColour.trim() || undefined,
          finish: form.finish.trim() || undefined,
          purity: form.purityKarat.trim() || inferPurityMarkForBackend(form.metal, purity),
          purityPercentage: purity,
          grossWeight: resolvedGross,
          netWeight: safeNetWt,
          stoneWeight: round3(stoneWeightGrams),
          makingCharge: { type: backendMakingType, value: backendMakingValue },
          stoneCharges: stoneAmt,
          additionalCharges: additionalChargesPayload,
          ...(costPriceNum != null && costPriceNum > 0 ? { purchaseCost: costPriceNum } : {}),
          gstRate: gstPct,
          reorderLevel: Math.max(0, Math.round(Number(form.reorderLevel) || 0)),
          sellingPrice: preTaxSellingPrice,
          compareAtPrice: mrpPrice > effectivePrice ? mrpPrice : null,
          images: validBackendImages.length ? validBackendImages : ["/categorys/Ring.jpeg"],
          videos: validBackendVideos,
          bisHallmarked: form.bisHallmarked,
          ...(certificationPayload ? { certification: certificationPayload } : {}),
          ...(diamondDetailsPayload ? { diamondDetails: diamondDetailsPayload } : {}),
          ...(gemstoneDetailsPayload ? { gemstoneDetails: gemstoneDetailsPayload } : {}),
          advancedAttributes: cleanAdvancedAttributes,
          metalComponents: cleanComponents,
          isNewArrival: form.isNew,
          isBestseller: form.isBestseller,
          isFeatured: form.isFeatured,
          isActive: form.status !== "Draft",
          variantOptions: cleanVariantOptions,
          variants: cleanVariants,
          stockQty: resolvedStockQty,
          ...(form.warehouseId && /^[0-9a-f]{24}$/i.test(form.warehouseId)
            ? { warehouseId: form.warehouseId }
            : {}),
          ...(mode === "create"
            ? { trackingType: resolvedStockQty === 1 && cleanVariants.length === 0 ? "piece" : "quantity" }
            : {}),
        };

        const res =
          mode === "edit" && existing && /^[0-9a-f]{24}$/i.test(existing.id)
            ? await productsApi.update(existing.id, backendPayload)
            : await productsApi.create(backendPayload);

        const rawSaved = (
          res.data && typeof res.data === "object" ? (res.data as Record<string, unknown>) : res
        ) as Record<string, unknown>;
        const savedId = String(rawSaved._id ?? "");

        try {
          window.localStorage.removeItem(draftKey);
        } catch {}

        const mapped = mapBackendProductToManaged(rawSaved);
        if (rawSaved.stockQty == null) mapped.stockQty = resolvedStockQty;
        mapped.warehouseId = mapped.warehouseId || (form.warehouseId || undefined);
        mapped.warehouse = mapped.warehouse || form.warehouse.trim();
        mapped.branch = mapped.branch || form.branch;
        upsertManagedProduct(mapped);
        await syncManagedProductsFromBackend().catch(() => {});
        router.push(adminScopedHref(`/products/${savedId || mapped.id}`, auth?.user));
        return;
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : "Failed to save product to database.");
        return;
      } finally {
        setSaving(false);
      }
    }

    const id = existing?.id ?? `p-${String(nextIndex).padStart(3, "0")}`;
    const payload: ManagedProduct = {
      id,
      slug: form.slug.trim() || toSlug(trimmedName) || id,
      name: trimmedName,
      brand: form.brand.trim() || "Dhammawat Jewellers",
      productType: form.productType || undefined,
      designer: form.designer.trim() || undefined,
      category: form.category,
      metal: form.metal.trim() || "22K Yellow Gold",
      goldColour: form.goldColour.trim() || undefined,
      finish: form.finish.trim() || undefined,
      hallmarkStatus: form.hallmarkStatus,
      carat: (purity >= 98 ? 24 : purity >= 88 ? 22 : purity >= 70 ? 18 : 14) as 24 | 22 | 18 | 14,
      weightGrams: netWt,
      price: effectivePrice,
      compareAtPrice: mrpPrice > effectivePrice ? mrpPrice : undefined,
      image: cleanImages[0],
      images: cleanImages,
      videos: form.videos,
      description:
        form.description.trim() || "Handcrafted BIS hallmarked jewellery by Dhammawat Jewellers.",
      details: cleanDetails.length ? cleanDetails : ["BIS hallmarked"],
      rating: existing?.rating ?? 5.0,
      reviewCount: existing?.reviewCount ?? 0,
      isNew: form.isNew,
      isBestseller: form.isBestseller,
      sku: form.sku.trim() || `DJ-${form.category.slice(0, 3).toUpperCase()}-${nextIndex}`,
      huid: form.bisHallmarked ? form.huid.trim() || "HUID000000" : "",
      grossWeightGrams: resolvedGross,
      netWeightGrams: netWt,
      purityPercentage: purity,
      makingChargeType: form.makingChargeType,
      makingChargePercent: makingPct,
      stoneCharges: stoneAmt,
      additionalCharges: additionalChargesPayload,
      ...(costPriceNum != null && costPriceNum > 0 ? { purchaseCost: costPriceNum } : {}),
      gstPercent: gstPct,
      stockQty: resolvedStockQty,
      reorderLevel: Math.max(0, Math.round(Number(form.reorderLevel) || 0)),
      branch: form.branch.trim() || storeBranchLabel,
      warehouse: form.warehouse.trim() || storeVaultLabel,
      collection: form.collection,
      occasion: form.occasion,
      sizeOrLength: form.sizeOrLength.trim() || "Standard",
      bisHallmarked: form.bisHallmarked,
      isFeatured: form.isFeatured,
      status: form.status,
      tags: cleanTags,
      units: existing?.units ?? 0,
      updatedAt: new Date().toISOString().slice(0, 10),
      ...(certificationPayload ? { certification: certificationPayload } : {}),
      ...(diamondDetailsPayload ? { diamondDetails: diamondDetailsPayload } : {}),
      ...(gemstoneDetailsPayload ? { gemstoneDetails: gemstoneDetailsPayload } : {}),
      ...(cleanAdvancedAttributes.length > 0 ? { advancedAttributes: cleanAdvancedAttributes } : {}),
      ...(cleanComponents.length > 0 ? { metalComponents: cleanComponents } : {}),
      ...(cleanVariantOptions.length > 0 ? { variantOptions: cleanVariantOptions } : {}),
      ...(cleanVariants.length > 0 ? { variants: cleanVariants } : {}),
    };

    try {
      window.localStorage.removeItem(draftKey);
    } catch {}

    if (mode === "edit" && existing) {
      updateManagedProduct(existing.id, payload);
    } else {
      createManagedProduct(payload);
    }
    router.push(adminScopedHref(`/products/${payload.id}`, auth?.user));
  };

  const handleDelete = async () => {
    if (!existing) return;
    setSubmitError(null);
    const isMongoProduct = existing.isDatabaseBacked || /^[0-9a-f]{24}$/i.test(existing.id);
    if (isAuthenticated() && isMongoProduct) {
      setDeleting(true);
      try {
        await productsApi.remove(existing.id, { force: true });
        deleteManagedProduct(existing.id);
        router.push(adminScopedHref("/products", auth?.user));
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : "Failed to delete product.");
        setConfirmDelete(false);
      } finally {
        setDeleting(false);
      }
      return;
    }
    deleteManagedProduct(existing.id);
    router.push(adminScopedHref("/products", auth?.user));
  };

  const applyQuickTemplate = (preset: "all-details" | "caratlane-diamond" | "plain-gold" | "gemstone-gold") => {
    const r18 = Math.round(liveRates.gold18kPer10g / 10);
    const r22 = Math.round((liveRates.gold24kPer10g / 10) * (22 / 24));
    const diaRate = liveRates.otherMetals?.find((m) => m.category === "diamond")?.rate ?? 65000;
    const stoneRate = liveRates.otherMetals?.find((m) => m.category === "stone")?.rate ?? 18000;

    if (preset === "all-details") {
      setForm((prev) => ({
        ...makeFullSampleValues(nextIndex),
        category: prev.category,
        categoryId: prev.categoryId,
        warehouseId: prev.warehouseId,
        branch: prev.branch,
        warehouse: prev.warehouse,
      }));
      return;
    }

    if (preset === "caratlane-diamond") {
      const goldNet = 3.2;
      const goldPrice = Math.round(goldNet * r18);
      const diaNet = 0.28;
      const diaPrice = Math.round(diaNet * diaRate);
      const components: MetalComponent[] = [
        {
          id: `mc-gold-${Date.now()}`,
          materialType: "gold",
          name: "18K Rose Gold",
          purity: "18K",
          purityPercentage: 75,
          colour: "Rose Gold",
          sizeOrLength: "Height 15 mm · Width 4 mm",
          grossWeight: 3.3,
          netWeight: goldNet,
          weightUnit: "g",
          ratePerUnit: r18,
          price: goldPrice,
          useLiveRate: true,
          makingChargeType: "fixed",
          makingChargeValue: 0,
          finish: "High Polish",
        },
        {
          id: `mc-dia-${Date.now() + 1}`,
          materialType: "diamond",
          name: "NaturalFG-SI Diamonds",
          purity: "FG-SI",
          colour: "FG",
          grossWeight: diaNet,
          netWeight: diaNet,
          weightUnit: "ct",
          ratePerUnit: diaRate,
          price: diaPrice,
          useLiveRate: true,
          quality: "FG-SI",
          diamondType: "Natural",
          diamondCut: "Excellent",
          diamondClarity: "SI",
          diamondColour: "FG",
          shapeCut: "Round Brilliant",
          stoneCount: 16,
          certificate: "IGI + BIS",
        },
      ];
      const nextOptions: ProductVariantOption[] = [
        { id: "opt-purity", name: "Purity", values: ["18K", "14K"] },
        { id: "opt-color", name: "Metal Colour", values: ["Rose Gold", "Yellow Gold", "White Gold"] },
      ];
      const nextVariants: ProductVariant[] = [];
      for (const p of ["18K", "14K"]) {
        for (const c of ["Rose Gold", "Yellow Gold", "White Gold"]) {
          const pct = p === "18K" ? 75 : 58.5;
          const rate = p === "18K" ? r18 : Math.round(liveRates.gold14kPer10g / 10);
          const wt = p === "18K" ? 3.2 : 2.95;
          const mVal = Math.round(wt * rate);
          const mk = Math.round(mVal * 0.12);
          const preTax = mVal + mk + diaPrice;
          const total = Math.round(preTax * 1.03);
          nextVariants.push({
            id: `var-${p}-${c}`.toLowerCase().replace(/\s+/g, "-"),
            title: `${p} / ${c}`,
            options: { Purity: p, "Metal Colour": c },
            metal: `${p} ${c}`,
            metalColour: c,
            purityPercentage: pct,
            sizeOrLength: "15 mm × 4 mm",
            grossWeightGrams: round3(wt + 0.1),
            netWeightGrams: wt,
            sku: `${form.sku || "DJ-DIA"}-${p}-${c.slice(0, 2).toUpperCase()}`,
            huid: form.huid || "HUID91600",
            bisHallmarked: true,
            price: total,
            compareAtPrice: Math.round(total * 1.12),
            stockQty: 5,
            available: true,
          });
        }
      }
      setForm((prev) => ({
        ...prev,
        productType: "Studded Diamond",
        metal: "18K Rose Gold",
        purityKarat: "18K",
        purityPercentage: "75",
        goldColour: "Rose Gold",
        sizeOrLength: "Height 15 mm · Width 4 mm",
        grossWeightGrams: "3.36",
        netWeightGrams: "3.2",
        stoneCharges: String(diaPrice),
        certificationAgency: "BIS + IGI",
        diamondWeightCarat: String(diaNet),
        diamondQuality: "FG-SI",
        diamondType: "Natural",
        diamondShapeCut: "Round Brilliant",
        diamondCut: "Excellent",
        diamondClarity: "SI",
        diamondColour: "FG",
        diamondStoneCount: "16",
        metalComponents: components,
        variantOptions: nextOptions,
        variants: nextVariants,
        details: [
          "18K BIS Hallmarked Gold",
          `${diaNet} ct Natural FG-SI Diamonds (16 stones)`,
          "IGI Certified Diamonds",
          "Free Insured Shipping & 15-Day Returns",
        ],
      }));
      return;
    }

    if (preset === "gemstone-gold") {
      const goldNet = 3.8;
      const goldPrice = Math.round(goldNet * r18);
      const stoneNet = 0.25;
      const stonePrice = Math.round(stoneNet * stoneRate);
      setForm((prev) => ({
        ...prev,
        productType: "Gemstone Jewellery",
        metal: "18K Yellow Gold",
        purityKarat: "18K",
        purityPercentage: "75",
        goldColour: "Yellow Gold",
        grossWeightGrams: "3.95",
        netWeightGrams: "3.8",
        stoneCharges: String(stonePrice),
        gemStoneName: "Zambian Emerald",
        gemStoneType: "Natural",
        gemStoneColour: "Deep Green",
        gemStoneShape: "Oval",
        gemStoneWeight: String(stoneNet),
        gemStoneQuantity: "1",
        gemStoneRate: String(stoneRate),
        gemStoneTotalPrice: String(stonePrice),
        metalComponents: [
          {
            id: `mc-gold-${Date.now()}`,
            materialType: "gold",
            name: "18K Yellow Gold",
            purity: "18K",
            purityPercentage: 75,
            colour: "Yellow Gold",
            grossWeight: 3.9,
            netWeight: goldNet,
            weightUnit: "g",
            ratePerUnit: r18,
            price: goldPrice,
            useLiveRate: true,
            makingChargeType: "fixed",
            makingChargeValue: 0,
          },
          {
            id: `mc-gem-${Date.now() + 1}`,
            materialType: "gemstone",
            name: "Natural Zambian Emerald",
            purity: "AAA",
            colour: "Deep Green",
            grossWeight: stoneNet,
            netWeight: stoneNet,
            weightUnit: "ct",
            ratePerUnit: stoneRate,
            price: stonePrice,
            quality: "AAA",
            colorStone: "Emerald",
            stoneType: "Natural",
            shapeCut: "Oval",
            stoneCount: 1,
          },
        ],
      }));
      return;
    }

    // Plain 22K gold
    setForm((prev) => ({
      ...prev,
      productType: "Plain Gold",
      metal: "22K Yellow Gold",
      purityKarat: "22K",
      purityPercentage: "91.6",
      goldColour: "Yellow Gold",
      grossWeightGrams: "5.5",
      netWeightGrams: "5.2",
      stoneCharges: "0",
      metalComponents: [
        {
          id: `mc-gold-${Date.now()}`,
          materialType: "gold",
          name: "22K Yellow Gold",
          purity: "22K",
          purityPercentage: 91.6,
          colour: "Yellow Gold",
          grossWeight: 5.5,
          netWeight: 5.2,
          weightUnit: "g",
          ratePerUnit: r22,
          price: Math.round(5.2 * r22),
          useLiveRate: true,
          makingChargeType: "fixed",
          makingChargeValue: 0,
        },
      ],
    }));
  };

  return (
    <form onSubmit={handleSubmit} className="pb-24 lg:pb-8">
      <PageHeader
        title={mode === "edit" ? `Edit · ${existing?.name}` : "Jewellery Product Builder"}
        subtitle={
          mode === "edit"
            ? `Editing ${existing?.sku} · Multi-metal costing, certifications & inventory sync`
            : "Create a complete jewellery listing with bullion purity, multi-metal costing & variants"
        }
        badge={hasUnsavedChanges ? "Unsaved changes" : mode === "edit" ? existing?.id : "New Design"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={adminScopedHref(mode === "edit" && existing ? `/products/${existing.id}` : "/products", auth?.user)}
              className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2 text-xs font-medium text-[#6A5F51] transition-colors hover:border-[#D4AF37] hover:text-[#0A0A0A]"
            >
              ← Back
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#0A0A0A] px-5 py-2 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving
                ? mode === "edit"
                  ? "Saving…"
                  : "Publishing…"
                : mode === "edit"
                  ? "Save Changes"
                  : "Publish Product"}
            </button>
          </div>
        }
      />

      {mode === "create" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DEC9] bg-white px-4 py-3 shadow-xs">
          <div>
            <p className="text-xs font-semibold text-[#0A0A0A]">Quick Jewellery Templates</p>
            <p className="text-[11px] text-[#786D5E]">
              Start minimal or load a pre-filled Diamond, Plain Gold, or Gemstone build in 1 click
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyQuickTemplate("all-details")}
              className="rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
            >
              ✦ Fill Full Sample
            </button>
            <button
              type="button"
              onClick={() => applyQuickTemplate("caratlane-diamond")}
              className="rounded-xl border border-[#D4AF37]/50 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] hover:bg-[#F5EBD9]"
            >
              + Diamond &amp; Gold
            </button>
            <button
              type="button"
              onClick={() => applyQuickTemplate("plain-gold")}
              className="rounded-xl border border-[#D4AF37]/50 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] hover:bg-[#F5EBD9]"
            >
              + Plain 22K Gold
            </button>
            <button
              type="button"
              onClick={() => applyQuickTemplate("gemstone-gold")}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              + Gemstone &amp; Gold
            </button>
          </div>
        </div>
      )}

      {/* 5-Step Horizontal Section Jump Bar */}
      <nav
        aria-label="Product Builder Steps"
        className="mb-4 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] px-3 py-2 shadow-2xs"
      >
        {(
          [
            { step: "01", label: "01 Basic" },
            { step: "02", label: "02 Materials" },
            { step: "03", label: "03 Variants" },
            { step: "04", label: "04 Specs" },
            { step: "05", label: "05 Pricing" },
          ] as const
        ).map((item) => {
          const isOpen = Boolean(openSections[item.step]);
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => jumpToSection(item.step)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                isOpen
                  ? "border border-[#D4AF37] bg-[#F7F4EC] text-[#7F5416]"
                  : "border border-[#E5DEC9] bg-white text-[#6A5F51] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {pendingDraft && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4AF37]/50 bg-[#F7F4EC] px-4 py-3 text-xs">
          <span className="font-medium text-[#0A0A0A]">
            An unsaved local draft from <strong>{pendingDraft.savedAt}</strong> was found.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(pendingDraft.values);
                setPendingDraft(null);
              }}
              className="rounded-lg border border-[#D4AF37]/60 bg-white px-3 py-1 font-semibold text-[#7F5416] hover:bg-[#F7F4EC]"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  window.localStorage.removeItem(draftKey);
                } catch {}
                setPendingDraft(null);
              }}
              className="rounded-lg border border-[#E5DEC9] bg-white px-3 py-1 text-[#6A5F51]"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          <span>{submitError}</span>
          <button type="button" onClick={() => setSubmitError(null)} className="text-rose-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 70% / 30% Desktop Two-Column Layout */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* LEFT SIDE (approx 70% -> 8/12 cols) */}
        <div className="space-y-4 lg:col-span-8">
          {/* SECTION 1: Basic Product Information */}
          <CollapsibleSection
            id="section-01"
            step="01"
            title="Basic Product Information"
            subtitle="Core identity, category, brand & media gallery"
            badge={form.status}
            badgeTone={form.status === "Published" ? "green" : form.status === "Draft" ? "amber" : "obsidian"}
            open={openSections["01"]}
            onToggle={(next) => setOpenSections((prev) => ({ ...prev, "01": next }))}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="prod-name-input" className={builderLabelCls}>
                    Product Name *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCustomSlug((prev) => !prev)}
                    className="text-[11px] font-semibold text-[#7F5416] hover:underline"
                  >
                    {showCustomSlug ? "Hide URL Slug" : `Customize URL (${form.slug || "auto-generated"})`}
                  </button>
                </div>
                <input
                  id="prod-name-input"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Aurelia 18K Solitaire & Emerald Halo Ring"
                  className={builderInputCls}
                />
                {showCustomSlug && (
                  <label className={`${builderLabelCls} mt-3`}>
                    URL Slug
                    <input
                      type="text"
                      value={form.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setForm({ ...form, slug: e.target.value });
                      }}
                      placeholder="aurelia-solitaire-halo-ring"
                      className={`${builderInputCls} font-mono text-[11px]`}
                    />
                  </label>
                )}
              </div>

              <label className={builderLabelCls}>
                Product Category *
                <select
                  value={backendCategories.length > 0 ? form.categoryId : form.category}
                  onChange={(e) => {
                    if (backendCategories.length > 0) {
                      const picked = backendCategories.find((c) => c._id === e.target.value);
                      const slug = picked?.slug;
                      setForm({ ...form, categoryId: e.target.value, category: slug || form.category });
                    } else {
                      setForm({ ...form, category: e.target.value as CategorySlug });
                    }
                  }}
                  className={builderInputCls}
                >
                  {backendCategories.length > 0
                    ? backendCategories.map((cat) => (
                        <option key={cat._id} value={cat._id}>
                          {cat.name}
                        </option>
                      ))
                    : categoryOptions.some((c) => c.slug === form.category)
                      ? categoryOptions.map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {cat.label}
                          </option>
                        ))
                      : [
                          ...categoryOptions,
                          { slug: form.category, label: form.category.replace(/-/g, " ") },
                        ].map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {cat.label}
                          </option>
                        ))}
                </select>
              </label>

              <label className={builderLabelCls}>
                Product SKU *
                <input
                  type="text"
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                  className={`${builderInputCls} font-mono text-[11px]`}
                />
              </label>

              <label className={builderLabelCls}>
                Brand
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Dhammawat Jewellers"
                  className={builderInputCls}
                />
              </label>

              <label className={builderLabelCls}>
                Collection
                <select
                  value={form.collection}
                  onChange={(e) => setForm({ ...form, collection: e.target.value })}
                  className={builderInputCls}
                >
                  {Array.from(
                    new Set([
                      ...collectionOptions,
                      ...backendCollections,
                      ...(form.collection ? [form.collection] : []),
                    ]),
                  ).map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </label>

              <label className={builderLabelCls}>
                Product Status
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
                  className={builderInputCls}
                >
                  <option value="Published">Published (Visible on Store)</option>
                  <option value="Draft">Draft (Hidden)</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </label>

              <div className={builderLabelCls}>
                <span className="block">More Options</span>
                <button
                  type="button"
                  onClick={() => setShowOptionalClass((prev) => !prev)}
                  className="mt-1 flex h-9 w-full items-center justify-center rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-[11px] font-medium text-[#6A5F51] normal-case transition-colors hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                >
                  {showOptionalClass ? "Hide Type & Occasion" : "+ Product Type & Occasion"}
                </button>
              </div>

              {showOptionalClass && (
                <>
                  <label className={builderLabelCls}>
                    Product Type
                    <select
                      value={form.productType}
                      onChange={(e) => setForm({ ...form, productType: e.target.value })}
                      className={builderInputCls}
                    >
                      {(form.productType && !PRODUCT_TYPES.includes(form.productType)
                        ? [...PRODUCT_TYPES, form.productType]
                        : PRODUCT_TYPES
                      ).map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={builderLabelCls}>
                    Occasion
                    <select
                      value={form.occasion}
                      onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                      className={builderInputCls}
                    >
                      {(form.occasion && !occasionOptions.includes(form.occasion)
                        ? [...occasionOptions, form.occasion]
                        : occasionOptions
                      ).map((occ) => (
                        <option key={occ} value={occ}>
                          {occ}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="prod-description-input" className={builderLabelCls}>
                    Product Description
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAutoGenerateDescription}
                      className="rounded-lg border border-[#D4AF37]/60 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-semibold text-[#7F5416] hover:bg-[#EFE7D4]"
                    >
                      Auto-Fill Format
                    </button>
                    <label className="cursor-pointer rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] hover:border-[#D4AF37]">
                      Upload .txt / .md
                      <input
                        type="file"
                        accept=".txt,.md,text/plain"
                        className="hidden"
                        onChange={(e) => {
                          handleDescriptionFileUpload(e.target.files?.[0] ?? null);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowDescPreview((v) => !v)}
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6A5F51] hover:text-[#0A0A0A]"
                    >
                      {showDescPreview ? "Edit Text" : "Preview"}
                    </button>
                  </div>
                </div>
                {showDescPreview ? (
                  <div className="mt-1 min-h-40 rounded-xl border border-[#E5DEC9] bg-white p-3.5">
                    {form.description.trim() ? (
                      <FormattedProductDescription description={form.description} />
                    ) : (
                      <p className="text-xs text-[#786D5E]">Nothing entered yet. Click Auto-Fill Format or Edit Text.</p>
                    )}
                  </div>
                ) : (
                  <textarea
                    id="prod-description-input"
                    rows={8}
                    maxLength={5000}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder={`14KT Yellow Gold Diamond Earrings – ER14/490\n\nEnhance your elegance...\n\nProduct Details:\n\n- Product Name: Diamond Earrings\n- SKU: ER14/490\n- Metal: 14KT Yellow Gold`}
                    className="mt-1 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] p-3 text-xs leading-relaxed text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                  />
                )}
              </div>
            </div>

            {/* Product Photos & Videos Sub-blocks */}
            <ProductImagesEditor
              headingLabel="Product Photos"
              images={form.images}
              presets={imageGalleryPresets}
              uploadError={uploadError}
              isUploading={isUploadingImages}
              onUploadFiles={handleUploadFiles}
              onChangeImages={(nextImages) => setForm((prev) => ({ ...prev, images: nextImages }))}
            />

            <ProductVideosEditor
              videos={form.videos ?? []}
              uploadError={videoUploadError}
              isUploading={isUploadingVideos}
              onUploadVideos={handleUploadVideos}
              onChangeVideos={(nextVideos) => setForm((prev) => ({ ...prev, videos: nextVideos }))}
            />
          </CollapsibleSection>

          {/* SECTION 2: Multiple Metals & Materials Builder */}
          <CollapsibleSection
            id="section-02"
            step="02"
            title="Multiple Metals & Materials Builder"
            subtitle="Combine Gold, Diamond, Silver, Color Stones & Custom Materials"
            badge={`${form.metalComponents.length} components · ${formatPrice(costing.totalMaterialCost)}`}
            badgeTone={form.metalComponents.length > 0 ? "gold" : "obsidian"}
            open={openSections["02"]}
            onToggle={(next) => setOpenSections((prev) => ({ ...prev, "02": next }))}
          >
            <MultiMetalEditor
              components={form.metalComponents}
              liveRates={liveRates}
              gstPercent={gstPct}
              fallbackMakingPercent={form.makingChargeType === "percentage" ? makingPct : 0}
              makingChargeType={form.makingChargeType}
              makingChargeValue={makingPct}
              autoSync={autoSyncMultiMetal}
              onToggleAutoSync={setAutoSyncMultiMetal}
              onChange={handleMultiMetalChange}
              onSyncTotals={handleSyncMultiMetalTotals}
            />
          </CollapsibleSection>

          {/* SECTION 3: Custom Variants */}
          <CollapsibleSection
            id="section-03"
            step="03"
            title="Custom Variants"
            subtitle="Mode A (Manual Variant Creation) & Mode B (Automatic Shopify-Style Generator)"
            badge={
              variantPrices.length > 0
                ? `${activeVariants.length} variants · ${
                    minVariantPrice === maxVariantPrice
                      ? formatPrice(minVariantPrice)
                      : `${formatPrice(minVariantPrice)}–${formatPrice(maxVariantPrice)}`
                  }`
                : `${form.variants.length} variants`
            }
            open={openSections["03"]}
            onToggle={(next) => setOpenSections((prev) => ({ ...prev, "03": next }))}
          >
            <ProductVariantsEditor
              options={form.variantOptions}
              variants={form.variants}
              base={{
                sku: form.sku,
                huid: form.huid,
                metal: form.metal,
                purityPercentage: purity,
                sizeOrLength: form.sizeOrLength,
                grossWeightGrams: Number(form.grossWeightGrams) || netWt,
                netWeightGrams: netWt,
                bisHallmarked: form.bisHallmarked,
                price: costing.effectiveSellingPrice,
                compareAtPrice: effectiveMrp > costing.effectiveSellingPrice ? effectiveMrp : undefined,
                stockQty: Math.max(0, Math.round(Number(form.stockQty) || 0)),
                makingChargePercent: form.makingChargeType === "percentage" ? makingPct : 12,
                stoneCharges: stoneAmt,
                extraMetalCharges: costing.otherMaterialValue,
                gstPercent: gstPct,
                liveRates,
                galleryImages: form.images,
              }}
              onChange={(nextOptions, nextVariants) =>
                setForm((prev) => ({
                  ...prev,
                  variantOptions: nextOptions,
                  variants: nextVariants,
                }))
              }
            />
          </CollapsibleSection>

          {/* SECTION 4: Advanced Jewellery Specifications */}
          <CollapsibleSection
            id="section-04"
            step="04"
            title="Advanced Jewellery Specifications"
            subtitle="Craftsmanship, gemological attributes, lab certificates & custom attributes"
            badge={`${form.certificationAgency || "BIS"} · ${form.bisHallmarked ? "Hallmarked" : "Custom"}`}
            open={openSections["04"]}
            onToggle={(next) => setOpenSections((prev) => ({ ...prev, "04": next }))}
          >
            <AdvancedSpecsSection
              designer={form.designer}
              goldColour={form.goldColour}
              finish={form.finish}
              purityMark={form.purityKarat}
              metalLabel={form.metal}
              hasDiamond={hasDiamondComponent}
              hasGemstone={hasGemstoneComponent}
              diamondWeightCarat={form.diamondWeightCarat}
              diamondQuality={form.diamondQuality}
              diamondType={form.diamondType}
              diamondShapeCut={form.diamondShapeCut}
              diamondCut={form.diamondCut}
              diamondClarity={form.diamondClarity}
              diamondColour={form.diamondColour}
              diamondStoneCount={form.diamondStoneCount}
              gemStoneName={form.gemStoneName}
              gemStoneType={form.gemStoneType}
              gemStoneColour={form.gemStoneColour}
              gemStoneShape={form.gemStoneShape}
              gemStoneWeight={form.gemStoneWeight}
              gemStoneQuantity={form.gemStoneQuantity}
              gemStoneTotalPrice={form.gemStoneTotalPrice}
              bisHallmarked={form.bisHallmarked}
              huid={form.huid}
              certificationAgency={form.certificationAgency}
              certificateNo={form.certificateNo}
              certificateUrl={form.certificateUrl}
              advancedAttributes={form.advancedAttributes}
              details={form.details}
              tagsText={form.tagsText}
              onFieldChange={(field, value) =>
                setForm((prev) => {
                  const next = { ...prev, [field]: value };
                  if (field === "purityKarat" && typeof value === "string") {
                    const pctMap: Record<string, string> = {
                      "24K": "99.9",
                      "22K": "91.6",
                      "18K": "75",
                      "14K": "58.5",
                      "999": "99.9",
                      "925": "92.5",
                    };
                    if (pctMap[value]) next.purityPercentage = pctMap[value];
                  }
                  return next;
                })
              }
              onCertificateUpload={handleCertificateUpload}
              onUpdateAttributes={(next) => setForm((prev) => ({ ...prev, advancedAttributes: next }))}
              onUpdateDetails={(next) => setForm((prev) => ({ ...prev, details: next }))}
            />
          </CollapsibleSection>

          {/* SECTION 5: Pricing & Bullion Calculator */}
          <CollapsibleSection
            id="section-05"
            step="05"
            title="Pricing & Bullion Calculator"
            subtitle="Live bullion rates, material costing, making, additional charges, GST & margin"
            badge={`${gstPct}% GST · ${costing.isSellingPriceOverridden ? "Manual " : "Auto "}${formatPrice(costing.effectiveSellingPrice)}`}
            badgeTone={costing.isSellingPriceOverridden ? "amber" : "green"}
            open={openSections["05"]}
            onToggle={(next) => setOpenSections((prev) => ({ ...prev, "05": next }))}
          >
            <PricingCalculatorSection
              rates={liveRates}
              costing={costing}
              makingChargeType={form.makingChargeType}
              makingChargeValue={form.makingChargePercent}
              gstPercent={form.gstPercent}
              manualSellingPrice={form.manualSellingPrice}
              mrpPrice={effectiveMrp > 0 ? String(effectiveMrp) : form.compareAtPrice}
              costPrice={form.purchaseCost}
              hasComponents={form.metalComponents.length > 0}
              onFieldChange={(field, value) =>
                setForm((prev) => {
                  const next = { ...prev, [field]: value };
                  if (field === "purityKarat" && typeof value === "string") {
                    const pctMap: Record<string, string> = {
                      "24K": "99.9",
                      "22K": "91.6",
                      "18K": "75",
                      "14K": "58.5",
                      "999": "99.9",
                      "925": "92.5",
                    };
                    if (pctMap[value]) next.purityPercentage = pctMap[value];
                  }
                  return next;
                })
              }
              onClearManualSellingPrice={() => setForm((prev) => ({ ...prev, manualSellingPrice: "" }))}
              onUpdateBullionRates={handleUpdateBullionRates}
            />
          </CollapsibleSection>
        </div>

        {/* RIGHT SIDE (approx 30% -> 4/12 cols): Sticky Summary + Inventory & Visibility */}
        <div className="space-y-3.5 lg:sticky lg:top-4 lg:col-span-4 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto lg:pr-1 lg:pb-2">
          <StickyProductSummary
            mode={mode}
            name={form.name}
            slug={form.slug}
            sku={form.sku}
            metalLabel={form.metal}
            status={form.status}
            primaryImage={form.images[0]}
            imageCount={form.images.length}
            gstPercent={gstPct}
            makingChargeType={form.makingChargeType}
            makingChargeValue={makingPct}
            mrpPrice={effectiveMrp}
            costPrice={costPriceNum ?? 0}
            costing={costing}
            variantCount={activeVariants.length}
            variantMinPrice={minVariantPrice}
            variantMaxPrice={maxVariantPrice}
            hasUnsavedChanges={hasUnsavedChanges}
            lastDraftSavedAt={lastDraftSavedAt}
            saving={saving}
          />

          {/* Merchandising Visibility Flags */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-4 shadow-xs">
            <h3 className="text-[11px] font-semibold tracking-wider text-[#0A0A0A] uppercase">
              Merchandising Flags
            </h3>
            <div className="mt-2.5 space-y-1.5 text-[11px] font-medium text-[#0A0A0A]">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EFE9DA] bg-[#FCFBF7] px-2.5 py-2 transition-colors hover:border-[#D4AF37]">
                <input
                  type="checkbox"
                  checked={form.isBestseller}
                  onChange={(e) => setForm({ ...form, isBestseller: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#0A0A0A]"
                />
                <span>Show in Bestsellers</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EFE9DA] bg-[#FCFBF7] px-2.5 py-2 transition-colors hover:border-[#D4AF37]">
                <input
                  type="checkbox"
                  checked={form.isNew}
                  onChange={(e) => setForm({ ...form, isNew: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#0A0A0A]"
                />
                <span>Show in New Arrivals</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EFE9DA] bg-[#FCFBF7] px-2.5 py-2 transition-colors hover:border-[#D4AF37]">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#0A0A0A]"
                />
                <span>Feature in Collections</span>
              </label>
            </div>
          </div>

          {/* Inventory & Branch Vault */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-4 shadow-xs">
            <h3 className="text-xs font-semibold tracking-wider text-[#0A0A0A] uppercase">
              Inventory &amp; Branch Vault
            </h3>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DFCF] bg-[#FDFBF7] px-3 py-2 text-xs">
              <span className="font-medium text-[#6A5F51]">Admin Store Location</span>
              <span className="font-semibold text-[#0A0A0A]">
                {storeAddress
                  ? storeCity && !storeAddress.toLowerCase().includes(storeCity.toLowerCase())
                    ? `${storeCity} · ${storeAddress}`
                    : storeAddress
                  : storeCity || "Set in Store Settings"}
              </span>
            </div>
            {form.variants.length > 0 && (
              <div className="mt-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#F7F4EC] px-3 py-2 text-xs text-[#7F5416]">
                Tracked across <strong>{activeVariants.length} active variants</strong> (
                <strong>{variantTotalStock} pcs</strong> total).
              </div>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={builderLabelCls}>
                Vault Stock Qty
                <input
                  type="number"
                  min={0}
                  value={form.variants.length > 0 ? String(variantTotalStock) : form.stockQty}
                  readOnly={form.variants.length > 0}
                  onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                  className={`${builderInputCls} ${form.variants.length > 0 ? "cursor-not-allowed opacity-70" : ""}`}
                />
              </label>
              <label className={builderLabelCls}>
                Reorder Level
                <input
                  type="number"
                  min={0}
                  value={form.reorderLevel}
                  onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                  className={builderInputCls}
                />
              </label>
            </div>

            <label className={`${builderLabelCls} mt-3`}>
              Assigned Branch
              <select
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                className={builderInputCls}
              >
                {(() => {
                  const baseBranches =
                    backendBranches.length > 0
                      ? backendBranches.map((b) => ({ id: b._id, name: b.name }))
                      : [{ id: "store-branch", name: storeBranchLabel }];
                  const optionsList =
                    form.branch && !baseBranches.some((b) => b.name === form.branch)
                      ? [...baseBranches, { id: "current-branch", name: form.branch }]
                      : baseBranches;
                  return optionsList.map((branch) => (
                    <option key={branch.id} value={branch.name}>
                      {branch.name}
                    </option>
                  ));
                })()}
              </select>
            </label>

            <label className={`${builderLabelCls} mt-3`}>
              Vault / Warehouse
              {backendWarehouses.length > 0 ? (
                <select
                  value={form.warehouseId}
                  onChange={(e) => {
                    const wh = backendWarehouses.find((w) => w._id === e.target.value);
                    const br = backendBranches.find((b) => b._id === wh?.branch);
                    setForm({
                      ...form,
                      warehouseId: e.target.value,
                      warehouse: wh?.name ?? form.warehouse,
                      branch: br?.name ?? form.branch,
                    });
                  }}
                  className={builderInputCls}
                >
                  {backendWarehouses.map((wh) => (
                    <option key={wh._id} value={wh._id}>
                      {wh.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.warehouse}
                  onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
                  className={builderInputCls}
                />
              )}
            </label>
          </div>

          {/* Danger Zone (Edit Mode) */}
          {mode === "edit" && existing && (
            <section className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4">
              <h3 className="text-xs font-semibold tracking-wider text-rose-800 uppercase">Danger Zone</h3>
              <p className="mt-1 text-xs text-rose-700/85">
                Permanently remove <strong>{existing.name}</strong> ({existing.sku}) from the catalogue.
              </p>
              {submitError && (
                <p className="mt-2 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800">
                  {submitError}
                </p>
              )}
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="mt-3 w-full rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                >
                  Delete Product
                </button>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 rounded-xl border border-[#E5DEC9] bg-white px-3 py-2 text-xs font-medium text-[#0A0A0A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleting ? "Deleting…" : "Confirm Delete"}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </form>
  );
}

export function NewProductPageView() {
  const auth = useAuthSession();
  const products = useManagedProducts();
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("single");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get("mode")?.trim().toLowerCase() === "bulk") {
          setUploadMode("bulk");
        }
      } catch {
        // Ignore query parse failures
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DEC9] bg-white px-4 py-3 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-widest text-[#8A6A39] uppercase">
            Product Upload Mode
          </p>
          <p className="text-xs text-[#6A5F51]">
            Add an individual jewellery piece or upload a CSV file to fetch details &amp; import products in bulk
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Product upload mode"
          className="inline-flex rounded-xl border border-[#E5DEC9] bg-[#FAF7F2] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={uploadMode === "single"}
            onClick={() => setUploadMode("single")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              uploadMode === "single"
                ? "bg-[#0A0A0A] text-[#D4AF37] shadow-xs"
                : "text-[#6A5F51] hover:text-[#0A0A0A]"
            }`}
          >
            Single Product
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={uploadMode === "bulk"}
            onClick={() => setUploadMode("bulk")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              uploadMode === "bulk"
                ? "bg-[#0A0A0A] text-[#D4AF37] shadow-xs"
                : "text-[#6A5F51] hover:text-[#0A0A0A]"
            }`}
          >
            Bulk Upload (CSV)
          </button>
        </div>
      </div>

      {uploadMode === "bulk" ? (
        <div className="pb-12">
          <PageHeader
            title="Bulk Jewellery Upload (CSV)"
            subtitle="Upload a product CSV, fetch existing DB details & live metal rates, inspect rows, and import in one click"
            badge="Bulk Import"
            actions={
              <Link
                href={adminScopedHref("/products", auth?.user)}
                className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2 text-xs font-medium text-[#6A5F51] transition-colors hover:border-[#D4AF37] hover:text-[#0A0A0A]"
              >
                ← Back to Products
              </Link>
            }
          />
          <ProductBulkUploadView />
        </div>
      ) : (
        <ProductEditorForm mode="create" nextIndex={products.length + 1} />
      )}
    </div>
  );
}

export function EditProductPageView({ id }: { id: string }) {
  const auth = useAuthSession();
  const products = useManagedProducts();
  const product = products.find((p) => p.id === id);
  const [fetchedId, setFetchedId] = useState<string | null>(null);

  useEffect(() => {
    if (!auth || product) return;
    let active = true;
    fetchBackendProductById(id)
      .catch(() => {})
      .finally(() => {
        if (active) setFetchedId(id);
      });
    return () => {
      active = false;
    };
  }, [auth, id, product]);

  if (!product && auth && fetchedId !== id) {
    return (
      <section className="card max-w-xl">
        <p className="text-sm text-muted">Loading product from MongoDB…</p>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="card max-w-xl">
        <Badge tone="amber">Not found</Badge>
        <h1 className="mt-3 text-xl font-semibold">Product not found</h1>
        <p className="mt-1 text-sm text-muted">This product may have been deleted or the ID is invalid.</p>
        <Link
          href={adminScopedHref("/products", auth?.user)}
          className="mt-4 inline-block rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
        >
          ← Back to Products
        </Link>
      </section>
    );
  }

  return <ProductEditorForm key={product.id} mode="edit" existing={product} nextIndex={products.length + 1} />;
}
