"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MultiMetalEditor, summarizeMetalComponents } from "@/components/MultiMetalEditor";
import { ProductVariantsEditor } from "@/components/ProductVariantsEditor";
import { AdvancedSpecsSection } from "@/components/product-builder/AdvancedSpecsSection";
import {
  builderInputCls,
  builderLabelCls,
  CollapsibleSection,
  FieldHint,
} from "@/components/product-builder/CollapsibleSection";
import { PricingCalculatorSection } from "@/components/product-builder/PricingCalculatorSection";
import { ProductImagesEditor } from "@/components/product-builder/ProductImagesEditor";
import { StickyProductSummary } from "@/components/product-builder/StickyProductSummary";
import { Badge, PageHeader } from "@/components/ui";
import {
  branchesApi,
  categoriesApi,
  inventoryApi,
  isAuthenticated,
  metalRatesApi,
  productsApi,
  resolveMediaUrl,
  uploadsApi,
  useAuthSession,
} from "@/lib/apiClient";
import { branchesData } from "@/lib/dashboardData";
import { calcJewelleryCosting } from "@/lib/jewelleryCosting";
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
  metalPresets,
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

const KARAT_TO_PCT: Record<string, string> = {
  "24K": "99.9",
  "22K": "91.6",
  "18K": "75",
  "14K": "58.5",
};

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
      metalComponents: existing.metalComponents ? existing.metalComponents.map((c) => ({ ...c })) : [],
      variantOptions: existing.variantOptions
        ? existing.variantOptions.map((o) => ({ ...o, values: [...o.values] }))
        : [],
      variants: existing.variants ? existing.variants.map((v) => ({ ...v, options: { ...v.options } })) : [],
    };
  }

  return {
    name: "",
    brand: "Dhammawat Jewellers",
    productType: "Plain Gold",
    designer: "",
    slug: "",
    sku: `DJ-RIN-${100 + nextIndex}`,
    huid: `HUID${String(91000 + nextIndex * 29).slice(0, 6)}`,
    hallmarkStatus: "Verified",
    category: "rings",
    categoryId: "",
    collection: "Swarna",
    occasion: "Daily Wear",
    metal: "22K Yellow Gold",
    purityKarat: "22K",
    purityPercentage: "91.6",
    goldColour: "Yellow Gold",
    finish: "High Polish",
    grossWeightGrams: "5.5",
    netWeightGrams: "5.2",
    sizeOrLength: "Indian Size 14",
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
    stockQty: "5",
    reorderLevel: "3",
    branch: branchesData[0].name,
    warehouse: "Hazratganj Main Vault",
    warehouseId: "",
    status: "Published",
    description: "",
    details: ["Net gold weight 5.2 g", "Comfort-fit handcrafted finish", "BIS 916 HUID hallmarked"],
    tagsText: "22K, Gold, Hallmarked",
    images: ["/P1.jpeg"],
    bisHallmarked: true,
    isNew: true,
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
    metalComponents: [],
    variantOptions: [],
    variants: [],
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
  const [autoSyncMultiMetal, setAutoSyncMultiMetal] = useState(true);
  const [pendingDraft, setPendingDraft] = useState<{ savedAt: string; values: FormValues } | null>(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);

  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [backendCategories, setBackendCategories] = useState<{ _id: string; name: string; slug: string }[]>([]);
  const [backendBranches, setBackendBranches] = useState<{ _id: string; name: string }[]>([]);
  const [backendWarehouses, setBackendWarehouses] = useState<{ _id: string; name: string; branch: string }[]>([]);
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
        if (paramCat) {
          setForm((prev) => ({
            ...prev,
            category: paramCat,
            sku: `DJ-${paramCat.slice(0, 3).toUpperCase()}-${100 + nextIndex}`,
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
    const loadRates = auth
      ? metalRatesApi.caratRates().catch(() => null)
      : fetch("/api/gold-rates", { cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null);

    Promise.resolve(loadRates).then((data) => {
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

      Promise.all([
        branchesApi.list().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
        inventoryApi.listWarehouses().catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] })),
      ]).then(([bRes, wRes]) => {
        if (!active) return;
        const bList = ((bRes.items ?? bRes.data ?? []) as Record<string, unknown>[])
          .map((b) => ({ _id: String(b._id ?? ""), name: String(b.name ?? "") }))
          .filter((b) => b._id && b.name);
        const wList = ((wRes.items ?? wRes.data ?? []) as Record<string, unknown>[])
          .map((w) => ({ _id: String(w._id ?? ""), name: String(w.name ?? ""), branch: String(w.branch ?? "") }))
          .filter((w) => w._id && w.name);
        setBackendBranches(bList);
        setBackendWarehouses(wList);
        if (wList.length > 0) {
          setForm((prev) => {
            if (prev.warehouseId && wList.some((w) => w._id === prev.warehouseId)) return prev;
            const matchedWh = wList.find((w) => w.name === prev.warehouse) ?? wList[0];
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
  }, [auth]);

  const netWt = Number(form.netWeightGrams) || 0;
  const grossWt = Number(form.grossWeightGrams) || 0;
  const purity = Number(form.purityPercentage) || 91.6;
  const makingPct = Number(form.makingChargePercent) || 0;
  const stoneAmt = Number(form.stoneCharges) || 0;
  const gstPct = Number(form.gstPercent) || 3;
  const manualPriceNum = form.manualSellingPrice.trim() ? Number(form.manualSellingPrice) : null;
  const mrpPrice = Math.round(Number(form.compareAtPrice) || 0);
  const costPriceNum = form.purchaseCost.trim() ? Number(form.purchaseCost) : null;

  const costing = useMemo(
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
        mrpPrice,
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

  const activeVariants = form.variants.filter((v) => v.available);
  const variantTotalStock = form.variants.reduce((sum, v) => sum + (v.available ? v.stockQty : 0), 0);
  const variantPrices = (activeVariants.length ? activeVariants : form.variants)
    .map((v) => v.price)
    .filter((p) => p > 0);
  const minVariantPrice = variantPrices.length ? Math.min(...variantPrices) : 0;
  const maxVariantPrice = variantPrices.length ? Math.max(...variantPrices) : 0;

  const hasDiamondComponent = form.metalComponents.some((c) => c.materialType === "diamond");
  const hasGemstoneComponent = form.metalComponents.some((c) => c.materialType === "gemstone");
  const weightInvalid = netWt <= 0 || (grossWt > 0 && netWt > grossWt);

  const applyMultiMetalSync = (
    prev: FormValues,
    components: MetalComponent[],
    summary: ReturnType<typeof summarizeMetalComponents>,
  ): FormValues => {
    const stoneVal = components
      .filter((c) => c.materialType === "diamond" || c.materialType === "gemstone" || c.materialType === "custom")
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
      ...(firstGem?.colorStone || firstGem?.name
        ? { gemStoneName: firstGem.colorStone || firstGem.name }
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
      );
      return applyMultiMetalSync(prev, nextComponents, nextSummary);
    });
  };

  const handleSyncMultiMetalTotals = (summary: ReturnType<typeof summarizeMetalComponents>) => {
    setForm((prev) => applyMultiMetalSync(prev, prev.metalComponents, summary));
  };

  const handleUpdateBullionRates = async (nextRates: GoldRatesInput) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth?.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
    const res = await fetch("/api/gold-rates", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        gold24kPer10g: nextRates.gold24kPer10g,
        gold18kPer10g: nextRates.gold18kPer10g,
        gold14kPer10g: nextRates.gold14kPer10g,
        otherMetals: nextRates.otherMetals ?? [],
        updatedBy: auth?.user.name ?? "Admin",
      }),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Failed to update rates");
    }
    if (auth) {
      await metalRatesApi
        .setCaratRates({
          gold24kPer10g: nextRates.gold24kPer10g,
          gold18kPer10g: nextRates.gold18kPer10g,
          gold14kPer10g: nextRates.gold14kPer10g,
          otherMetals: nextRates.otherMetals,
          city: "Lucknow",
        })
        .catch(() => {});
    }
    setLiveRates(nextRates);
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: slugTouched ? prev.slug : toSlug(value),
    }));
  };

  const handleKaratChange = (karat: string) => {
    const pct = KARAT_TO_PCT[karat];
    setForm((prev) => {
      const nextMetal =
        karat !== "Custom" && !prev.metal.toUpperCase().includes(karat)
          ? `${karat} ${prev.goldColour || "Yellow Gold"}`
          : prev.metal;
      return {
        ...prev,
        purityKarat: karat,
        purityPercentage: pct ?? prev.purityPercentage,
        metal: nextMetal,
      };
    });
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    const trimmedName = form.name.trim();
    const effectivePrice = costing.effectiveSellingPrice;

    if (!trimmedName || effectivePrice <= 0) {
      setSubmitError("Please enter a valid product name and ensure final selling price is greater than ₹0.");
      return;
    }
    if (netWt <= 0) {
      setSubmitError("Net Metal Weight must be greater than 0 g.");
      return;
    }
    const resolvedGross = Math.max(netWt, grossWt || netWt);
    if (grossWt > 0 && netWt > grossWt) {
      setSubmitError("Net Metal Weight cannot exceed Gross Weight.");
      return;
    }

    const cleanImages = form.images.length ? form.images : ["/categorys/Ring.jpeg"];
    const cleanDetails = form.details.map((d) => d.trim()).filter(Boolean);
    const cleanTags = form.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const cleanComponents: MetalComponent[] = form.metalComponents
      .map((comp) => {
        const cNet = Math.max(0, Number(comp.netWeight) || 0);
        const cGross = Math.max(cNet, Number(comp.grossWeight) || cNet);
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
          makingChargeType: comp.makingChargeType === "fixed" ? ("fixed" as const) : comp.makingChargeType === "per_gram" ? ("per_gram" as const) : ("percentage" as const),
          makingChargeValue:
            comp.makingChargeValue != null ? Math.max(0, Number(comp.makingChargeValue) || 0) : undefined,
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

    const diamondDetailsPayload =
      form.diamondWeightCarat.trim() ||
      form.diamondQuality.trim() ||
      form.diamondShapeCut.trim() ||
      form.diamondCut.trim() ||
      form.diamondClarity.trim() ||
      form.diamondColour.trim() ||
      form.diamondStoneCount.trim()
        ? {
            ...(form.diamondWeightCarat.trim()
              ? { weightCarat: Math.max(0, Number(form.diamondWeightCarat) || 0) }
              : {}),
            ...(form.diamondQuality.trim() ? { quality: form.diamondQuality.trim() } : {}),
            ...(form.diamondType.trim() ? { type: form.diamondType.trim() } : {}),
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
      grossWeightGrams: Math.max(0, Number(variant.grossWeightGrams ?? variant.netWeightGrams) || 0),
      netWeightGrams: Math.max(0, Number(variant.netWeightGrams) || 0),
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
          purity: inferPurityMarkForBackend(form.metal, purity),
          purityPercentage: purity,
          grossWeight: resolvedGross,
          netWeight: netWt,
          stoneWeight: Math.round(stoneWeightGrams * 100) / 100,
          makingCharge: { type: backendMakingType, value: backendMakingValue },
          stoneCharges: stoneAmt,
          additionalCharges: additionalChargesPayload,
          ...(costPriceNum != null && costPriceNum > 0 ? { purchaseCost: costPriceNum } : {}),
          gstRate: gstPct,
          reorderLevel: Math.max(0, Math.round(Number(form.reorderLevel) || 0)),
          sellingPrice: preTaxSellingPrice,
          compareAtPrice: mrpPrice > effectivePrice ? mrpPrice : null,
          images: validBackendImages.length ? validBackendImages : ["/categorys/Ring.jpeg"],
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

        let resolvedWarehouseId = form.warehouseId;
        if (!resolvedWarehouseId) {
          const whRes = await inventoryApi
            .listWarehouses()
            .catch(() => ({ items: [] as Record<string, unknown>[], data: [] as Record<string, unknown>[] }));
          const whList = (whRes.items ?? whRes.data ?? []) as Record<string, unknown>[];
          resolvedWarehouseId = String(whList[0]?._id ?? "");
        }

        if (savedId && /^[0-9a-f]{24}$/i.test(resolvedWarehouseId)) {
          if (mode === "create" || !existing || !/^[0-9a-f]{24}$/i.test(existing.id)) {
            if (resolvedStockQty > 0) {
              await inventoryApi
                .stockIn({
                  product: savedId,
                  warehouse: resolvedWarehouseId,
                  quantity: resolvedStockQty,
                  reason: "Initial vault stock from Dashboard",
                })
                .catch(() => {});
            }
          } else if (resolvedStockQty !== existing.stockQty) {
            await inventoryApi
              .adjust({
                product: savedId,
                warehouse: resolvedWarehouseId,
                quantity: resolvedStockQty,
                reason: "Updated stock from Dashboard product editor",
              })
              .catch(() => {});
          }
        }

        try {
          window.localStorage.removeItem(draftKey);
        } catch {}

        const mapped = mapBackendProductToManaged(rawSaved);
        mapped.stockQty = resolvedStockQty;
        mapped.warehouseId = resolvedWarehouseId || mapped.warehouseId;
        mapped.warehouse = form.warehouse.trim() || mapped.warehouse;
        mapped.branch = form.branch || mapped.branch;
        upsertManagedProduct(mapped);
        syncManagedProductsFromBackend().catch(() => {});
        router.push(`/products/${savedId || mapped.id}`);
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
      branch: form.branch,
      warehouse: form.warehouse.trim() || "Hazratganj Main Vault",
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
    router.push(`/products/${payload.id}`);
  };

  const handleDelete = async () => {
    if (!existing) return;
    setSubmitError(null);
    if (isAuthenticated() && existing.isDatabaseBacked) {
      setDeleting(true);
      try {
        await productsApi.remove(existing.id);
        deleteManagedProduct(existing.id);
        router.push("/products");
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : "Failed to delete product.");
        setConfirmDelete(false);
      } finally {
        setDeleting(false);
      }
      return;
    }
    deleteManagedProduct(existing.id);
    router.push("/products");
  };

  const applyQuickTemplate = (preset: "caratlane-diamond" | "plain-gold" | "gemstone-gold") => {
    const r18 = Math.round(liveRates.gold18kPer10g / 10);
    const r22 = Math.round((liveRates.gold24kPer10g / 10) * (22 / 24));
    const diaRate = liveRates.otherMetals?.find((m) => m.category === "diamond")?.rate ?? 65000;
    const stoneRate = liveRates.otherMetals?.find((m) => m.category === "stone")?.rate ?? 18000;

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
          makingChargeType: "percentage",
          makingChargeValue: 12,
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
            grossWeightGrams: wt + 0.1,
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
            makingChargeType: "percentage",
            makingChargeValue: 12,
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
          makingChargeType: "percentage",
          makingChargeValue: 12,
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
              href={mode === "edit" && existing ? `/products/${existing.id}` : "/products"}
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
              Pre-fill metals, certifications &amp; CaratLane-style purity/colour swatches in 1 click
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyQuickTemplate("caratlane-diamond")}
              className="rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#D4AF37] transition-opacity hover:opacity-90"
            >
              ✦ Diamond &amp; Gold (CaratLane Style)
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
              className="rounded-lg bg-[#0A0A0A] px-3 py-1 font-semibold text-[#D4AF37]"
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
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* LEFT SIDE (approx 70% -> 8/12 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* SECTION 1: Basic Product Information */}
          <CollapsibleSection
            step="01"
            title="Basic Product Information"
            subtitle="Core identity, classification, media gallery & storefront status"
            badge={form.status}
            badgeTone={form.status === "Published" ? "green" : form.status === "Draft" ? "amber" : "obsidian"}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={`${builderLabelCls} sm:col-span-2`}>
                Product Name *
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Aurelia 18K Solitaire & Emerald Halo Ring"
                  className={builderInputCls}
                />
              </label>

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
                Product Type
                <select
                  value={form.productType}
                  onChange={(e) => setForm({ ...form, productType: e.target.value })}
                  className={builderInputCls}
                >
                  {PRODUCT_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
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
                  {collectionOptions.map((col) => (
                    <option key={col} value={col}>
                      {col}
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
                  className={`${builderInputCls} font-mono text-xs`}
                />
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

              <label className={builderLabelCls}>
                URL Slug
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm({ ...form, slug: e.target.value });
                  }}
                  placeholder="aurelia-solitaire-halo-ring"
                  className={`${builderInputCls} font-mono text-xs`}
                />
              </label>

              <label className={builderLabelCls}>
                Occasion
                <select
                  value={form.occasion}
                  onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                  className={builderInputCls}
                >
                  {occasionOptions.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </label>

              <label className={`${builderLabelCls} sm:col-span-2`}>
                Product Description
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe craftsmanship, finish, wearability & certification details..."
                  className="mt-1.5 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] p-3 text-sm text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </label>
            </div>

            {/* Product Images Sub-block */}
            <ProductImagesEditor
              images={form.images}
              presets={imageGalleryPresets}
              uploadError={uploadError}
              isUploading={isUploadingImages}
              onUploadFiles={handleUploadFiles}
              onChangeImages={(nextImages) => setForm((prev) => ({ ...prev, images: nextImages }))}
            />
          </CollapsibleSection>

          {/* SECTION 2: Bullion, Purity & Hallmark */}
          <CollapsibleSection
            step="02"
            title="Bullion, Purity & Hallmark"
            subtitle="Karat purity, weight validation & BIS HUID hallmark verification"
            badge={form.bisHallmarked ? `HUID · ${form.hallmarkStatus}` : "Non-Hallmarked"}
            badgeTone={form.bisHallmarked && form.hallmarkStatus === "Verified" ? "green" : "amber"}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className={builderLabelCls}>
                Metal Type *
                <input
                  type="text"
                  list="adv-metal-presets"
                  required
                  value={form.metal}
                  onChange={(e) => setForm({ ...form, metal: e.target.value })}
                  className={builderInputCls}
                />
                <datalist id="adv-metal-presets">
                  {metalPresets.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>

              <label className={builderLabelCls}>
                Purity / Karat
                <select
                  value={form.purityKarat}
                  onChange={(e) => handleKaratChange(e.target.value)}
                  className={builderInputCls}
                >
                  <option value="24K">24K (999 Fine)</option>
                  <option value="22K">22K (916 Hallmark)</option>
                  <option value="18K">18K (750 Fine)</option>
                  <option value="14K">14K (585 Fine)</option>
                  <option value="Custom">Custom Purity</option>
                </select>
              </label>

              <label className={builderLabelCls}>
                Purity Percentage (%)
                <FieldHint text="Auto-derived from Karat; editable when Custom Purity is selected" />
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="100"
                  value={form.purityPercentage}
                  onChange={(e) =>
                    setForm({ ...form, purityPercentage: e.target.value, purityKarat: "Custom" })
                  }
                  className={builderInputCls}
                />
              </label>

              <div className={builderLabelCls}>
                Gold Colour
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    { label: "Yellow Gold", dot: "#E5B84B" },
                    { label: "Rose Gold", dot: "#E0A39A" },
                    { label: "White Gold", dot: "#DCDFE4" },
                    { label: "Two-Tone", dot: "#D4AF37" },
                  ].map((c) => {
                    const active = form.goldColour === c.label;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            goldColour: c.label,
                            metal:
                              prev.purityKarat !== "Custom"
                                ? `${prev.purityKarat} ${c.label}`
                                : prev.metal,
                          }))
                        }
                        className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium normal-case transition-all ${
                          active
                            ? "border-[#D4AF37] bg-[#F7F4EC] font-semibold text-[#0A0A0A] ring-1 ring-[#D4AF37]/40"
                            : "border-[#E5DEC9] bg-[#FDFBF7] text-[#6A5F51] hover:border-[#D4AF37]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: c.dot }}
                        />
                        <span>{c.label.replace(" Gold", "")}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className={builderLabelCls}>
                Size / Length
                <input
                  type="text"
                  value={form.sizeOrLength}
                  onChange={(e) => setForm({ ...form, sizeOrLength: e.target.value })}
                  placeholder="e.g. Size 14 / 45 cm"
                  className={builderInputCls}
                />
              </label>

              <label className={builderLabelCls}>
                SKU Code
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                  className={`${builderInputCls} font-mono text-xs`}
                />
              </label>

              <label className={builderLabelCls}>
                Gross Weight
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.grossWeightGrams}
                    onChange={(e) => setForm({ ...form, grossWeightGrams: e.target.value })}
                    className={`${builderInputCls} pr-9 ${weightInvalid ? "border-rose-400" : ""}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 pt-1 text-xs font-semibold text-[#786D5E]">
                    g
                  </span>
                </div>
              </label>

              <label className={builderLabelCls}>
                Net Metal Weight *
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.netWeightGrams}
                    onChange={(e) => setForm({ ...form, netWeightGrams: e.target.value })}
                    className={`${builderInputCls} pr-9 ${weightInvalid ? "border-rose-400" : ""}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 pt-1 text-xs font-semibold text-[#786D5E]">
                    g
                  </span>
                </div>
                {weightInvalid && (
                  <span className="mt-1 block text-[11px] font-medium normal-case text-rose-600">
                    {netWt <= 0
                      ? "Net weight must be greater than 0 g."
                      : "Net weight cannot exceed gross weight."}
                  </span>
                )}
              </label>

              <label className={builderLabelCls}>
                Hallmark Status
                <select
                  value={form.hallmarkStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      hallmarkStatus: e.target.value,
                      bisHallmarked: e.target.value !== "Non-Hallmarked",
                    })
                  }
                  className={builderInputCls}
                >
                  <option value="Verified">BIS Verified</option>
                  <option value="Pending">Verification Pending</option>
                  <option value="Non-Hallmarked">Non-Hallmarked</option>
                </select>
              </label>
            </div>

            {/* Conditional BIS HUID Verification Box */}
            <div className="mt-4 rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                  <input
                    type="checkbox"
                    checked={form.bisHallmarked}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        bisHallmarked: e.target.checked,
                        hallmarkStatus: e.target.checked ? "Verified" : "Non-Hallmarked",
                      })
                    }
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  BIS Hallmarked &amp; HUID Verified Piece
                </label>
                {form.bisHallmarked && (
                  <Badge tone={form.huid.trim().length >= 6 ? "green" : "amber"}>
                    {form.huid.trim().length >= 6 ? `HUID Verified · ${form.huid.trim()}` : "Enter 6-digit HUID"}
                  </Badge>
                )}
              </div>

              {form.bisHallmarked && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={builderLabelCls}>
                    BIS HUID Code
                    <input
                      type="text"
                      value={form.huid}
                      onChange={(e) => setForm({ ...form, huid: e.target.value.toUpperCase() })}
                      placeholder="6-character alphanumeric HUID"
                      className={`${builderInputCls} font-mono text-xs`}
                    />
                  </label>
                  <label className={builderLabelCls}>
                    Surface Finish
                    <input
                      type="text"
                      value={form.finish}
                      onChange={(e) => setForm({ ...form, finish: e.target.value })}
                      placeholder="High Polish / Matte / Rhodium"
                      className={builderInputCls}
                    />
                  </label>
                </div>
              )}
            </div>
          </CollapsibleSection>

          {/* SECTION 3: Multiple Metals & Materials Builder */}
          <CollapsibleSection
            step="03"
            title="Multiple Metals & Materials Builder"
            subtitle="Combine Gold, Diamond, Silver, Platinum, Color Stones & Custom Materials"
            badge={`${form.metalComponents.length} components`}
            badgeTone={form.metalComponents.length > 0 ? "gold" : "obsidian"}
          >
            <MultiMetalEditor
              components={form.metalComponents}
              liveRates={liveRates}
              gstPercent={gstPct}
              fallbackMakingPercent={form.makingChargeType === "percentage" ? makingPct : 0}
              autoSync={autoSyncMultiMetal}
              onToggleAutoSync={setAutoSyncMultiMetal}
              onChange={handleMultiMetalChange}
              onSyncTotals={handleSyncMultiMetalTotals}
            />
          </CollapsibleSection>

          {/* SECTION 4: Custom Variants */}
          <CollapsibleSection
            step="04"
            title="Custom Variants"
            subtitle="Mode A (Manual Variant Creation) & Mode B (Automatic Shopify-Style Generator)"
            badge={`${form.variants.length} variants`}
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
                compareAtPrice: mrpPrice > costing.effectiveSellingPrice ? mrpPrice : undefined,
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

          {/* SECTION 5: Advanced Jewellery Specifications */}
          <CollapsibleSection
            step="05"
            title="Advanced Jewellery Specifications"
            subtitle="Brand provenance, diamond & gemstone specs, lab certificates & custom attributes"
            defaultOpen={Boolean(existing)}
          >
            <AdvancedSpecsSection
              brand={form.brand}
              collection={form.collection}
              designer={form.designer}
              goldColour={form.goldColour}
              finish={form.finish}
              purityMark={inferPurityMarkForBackend(form.metal, purity)}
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
              gemStoneRate={form.gemStoneRate}
              gemStoneTotalPrice={form.gemStoneTotalPrice}
              bisHallmarked={form.bisHallmarked}
              huid={form.huid}
              certificationAgency={form.certificationAgency}
              certificateNo={form.certificateNo}
              certificateUrl={form.certificateUrl}
              advancedAttributes={form.advancedAttributes}
              details={form.details}
              tagsText={form.tagsText}
              collectionOptions={collectionOptions}
              onFieldChange={(field, value) => setForm((prev) => ({ ...prev, [field]: value }))}
              onCertificateUpload={handleCertificateUpload}
              onUpdateAttributes={(next) => setForm((prev) => ({ ...prev, advancedAttributes: next }))}
              onUpdateDetails={(next) => setForm((prev) => ({ ...prev, details: next }))}
            />
          </CollapsibleSection>

          {/* SECTION 6: Pricing & Bullion Calculator */}
          <CollapsibleSection
            step="06"
            title="Pricing & Bullion Calculator"
            subtitle="Live bullion rates, material costing, making, additional charges, GST & margin"
            badge={costing.isSellingPriceOverridden ? "Manual Price Override" : "Auto-Calculated"}
            badgeTone={costing.isSellingPriceOverridden ? "amber" : "green"}
          >
            <PricingCalculatorSection
              rates={liveRates}
              costing={costing}
              makingChargeType={form.makingChargeType}
              makingChargeValue={form.makingChargePercent}
              stoneCharges={form.stoneCharges}
              stoneSettingCharge={form.stoneSettingCharge}
              wastagePercent={form.wastagePercent}
              wastageAmount={form.wastageAmount}
              otherCharges={form.otherCharges}
              discountAmount={form.discountAmount}
              gstPercent={form.gstPercent}
              manualSellingPrice={form.manualSellingPrice}
              mrpPrice={form.compareAtPrice}
              costPrice={form.purchaseCost}
              hasComponents={form.metalComponents.length > 0}
              onFieldChange={(field, value) => setForm((prev) => ({ ...prev, [field]: value }))}
              onClearManualSellingPrice={() => setForm((prev) => ({ ...prev, manualSellingPrice: "" }))}
              onUpdateBullionRates={handleUpdateBullionRates}
            />
          </CollapsibleSection>
        </div>

        {/* RIGHT SIDE (approx 30% -> 4/12 cols): Sticky Summary + Inventory & Visibility */}
        <div className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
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
            mrpPrice={mrpPrice}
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
            <h3 className="text-xs font-semibold tracking-wider text-[#0A0A0A] uppercase">
              Merchandising Flags
            </h3>
            <div className="mt-3 space-y-2.5 text-xs font-medium text-[#0A0A0A]">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.isBestseller}
                  onChange={(e) => setForm({ ...form, isBestseller: e.target.checked })}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Show in Bestsellers
              </label>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.isNew}
                  onChange={(e) => setForm({ ...form, isNew: e.target.checked })}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Show in New Arrivals
              </label>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Feature in Collections
              </label>
            </div>
          </div>

          {/* Inventory & Branch Vault */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-4 shadow-xs">
            <h3 className="text-xs font-semibold tracking-wider text-[#0A0A0A] uppercase">
              Inventory &amp; Branch Vault
            </h3>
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
                {(backendBranches.length > 0
                  ? backendBranches.map((b) => ({ id: b._id, name: b.name }))
                  : branchesData
                ).map((branch) => (
                  <option key={branch.id} value={branch.name}>
                    {branch.name}
                  </option>
                ))}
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
  const products = useManagedProducts();
  return <ProductEditorForm mode="create" nextIndex={products.length + 1} />;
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
          href="/products"
          className="mt-4 inline-block rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-[#D4AF37]"
        >
          ← Back to Products
        </Link>
      </section>
    );
  }

  return <ProductEditorForm key={product.id} mode="edit" existing={product} nextIndex={products.length + 1} />;
}
