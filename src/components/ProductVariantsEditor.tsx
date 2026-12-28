"use client";

import { useMemo, useRef, useState } from "react";
import { WeightInput } from "@/components/product-builder/WeightInput";
import { formatPrice } from "@/lib/format";
import { MAX_JEWELLERY_WEIGHT, sanitizeWeightFloat } from "@/lib/jewelleryCosting";
import { metalPresets, type ProductVariant, type ProductVariantOption } from "@/lib/productStore";
import { calculateJewelleryPrice, type GoldRatesInput, inferCaratFromMetal } from "@store/lib/goldPricing";

const MAX_OPTIONS = 5;
const MAX_COMBINATIONS = 100;

const OPTION_NAME_SUGGESTIONS = [
  "Purity",
  "Metal Colour",
  "Ring Size",
  "Length",
  "Bangle Size",
  "Weight",
  "Diamond Clarity",
  "Gemstone",
  "Finish",
];

const QUICK_OPTION_PRESETS: { label: string; name: string; values: string[] }[] = [
  { label: "+ Purity (22K / 18K / 14K)", name: "Purity", values: ["22K", "18K", "14K"] },
  { label: "+ Metal Colour", name: "Metal Colour", values: ["Yellow Gold", "Rose Gold", "White Gold"] },
  { label: "+ Ring Size", name: "Ring Size", values: ["12", "14", "16", "18"] },
  { label: "+ Length", name: "Length", values: ["40 cm", "45 cm", "50 cm"] },
  { label: "+ Weight", name: "Weight", values: ["3g", "5g", "8g"] },
];

const variantInputCls =
  "mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#0A0A0A] outline-none transition-colors focus:border-[#D4AF37]";
const variantLabelCls = "block text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase";

function getValueSuggestions(optionName: string): string[] {
  const lower = optionName.toLowerCase();
  if (lower.includes("purity") || lower.includes("karat") || lower.includes("carat")) {
    return ["24K", "22K", "18K", "14K"];
  }
  if (lower.includes("metal") || lower.includes("color") || lower.includes("colour") || lower.includes("tone")) {
    return ["Yellow Gold", "Rose Gold", "White Gold", "Two-Tone"];
  }
  if (lower.includes("ring")) {
    return ["Size 10", "Size 12", "Size 14", "Size 16", "Size 18", "Adjustable"];
  }
  if (lower.includes("bangle")) {
    return ["2-2", "2-4", "2-6", "2-8", "2-10"];
  }
  if (lower.includes("size")) {
    return ["Small", "Medium", "Large", "Size 12", "Size 14", "Size 16"];
  }
  if (lower.includes("length") || lower.includes("chain")) {
    return ["40 cm", "45 cm", "50 cm", "55 cm", "60 cm"];
  }
  if (lower.includes("weight") || lower.includes("gram")) {
    return ["2g", "4g", "5g", "8g", "10g", "15g"];
  }
  if (lower.includes("diamond") || lower.includes("clarity")) {
    return ["VVS-EF", "VS-GH", "SI-IJ"];
  }
  if (lower.includes("finish")) {
    return ["High Polish", "Matte", "Antique", "Rhodium Plated"];
  }
  return [];
}

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function skuToken(value: string): string {
  const cleaned = value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  if (!cleaned) return "VAR";
  const words = cleaned.split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 4);
  if (/^\d/.test(words[words.length - 1])) {
    return `${words[0][0] ?? ""}${words[words.length - 1]}`.slice(0, 5);
  }
  return words
    .map((w) => w[0])
    .join("")
    .slice(0, 4);
}

function parseWeightFromOptions(options: Record<string, string>, fallback: number): number {
  for (const value of Object.values(options)) {
    const match = value.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams)\b/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return fallback;
}

function inferPurityFromOptions(options: Record<string, string>, fallback: number): number {
  const joined = Object.values(options).join(" ");
  if (/\b24\s*K\b/i.test(joined)) return 99.9;
  if (/\b22\s*K\b/i.test(joined)) return 91.6;
  if (/\b18\s*K\b/i.test(joined)) return 75;
  if (/\b14\s*K\b/i.test(joined)) return 58.5;
  return fallback;
}

function purityLabel(pct: number): string {
  if (pct >= 98) return "24K";
  if (pct >= 88) return "22K";
  if (pct >= 70) return "18K";
  return "14K";
}

function hasCaratToken(options: Record<string, string>): boolean {
  return Object.values(options).some((v) => /\b(24|22|18|14)\s*K\b/i.test(v));
}

function hasWeightToken(options: Record<string, string>): boolean {
  return Object.values(options).some((v) => /(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams)\b/i.test(v));
}

function combinationKey(options: Record<string, string>, orderedNames: string[]): string {
  return orderedNames.map((name) => `${name.trim().toLowerCase()}=${(options[name] ?? "").trim().toLowerCase()}`).join("|");
}

function buildHuid(baseHuid: string, index: number): string {
  const clean = (baseHuid || "HUID90000").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const suffix = String(index + 1).padStart(2, "0");
  return `${clean.slice(0, 8)}-${suffix}`;
}

export type VariantBaseContext = {
  sku: string;
  huid: string;
  metal: string;
  purityPercentage: number;
  sizeOrLength: string;
  grossWeightGrams: number;
  netWeightGrams: number;
  bisHallmarked: boolean;
  price: number;
  compareAtPrice?: number;
  stockQty: number;
  makingChargePercent: number;
  stoneCharges: number;
  extraMetalCharges?: number;
  gstPercent: number;
  liveRates: GoldRatesInput;
  galleryImages?: string[];
};

function computeBullionVariantPrice(
  variant: {
    options: Record<string, string>;
    metal?: string;
    purityPercentage?: number;
    netWeightGrams: number;
  },
  base: VariantBaseContext,
): { price: number; compareAtPrice?: number } {
  const optionText = Object.values(variant.options).join(" ");
  const carat = inferCaratFromMetal(
    `${variant.metal ?? ""} ${optionText} ${base.metal}`,
    variant.purityPercentage ?? base.purityPercentage,
  );
  const { totalPrice } = calculateJewelleryPrice({
    carat,
    weightGrams: variant.netWeightGrams > 0 ? variant.netWeightGrams : base.netWeightGrams,
    rates: base.liveRates,
    makingChargePercent: base.makingChargePercent,
    stoneCharges: (base.stoneCharges || 0) + (base.extraMetalCharges || 0),
    gstPercent: base.gstPercent,
  });

  let compareAtPrice: number | undefined;
  if (base.compareAtPrice && base.compareAtPrice > base.price && base.price > 0) {
    compareAtPrice = Math.round(totalPrice * (base.compareAtPrice / base.price));
  }
  return { price: totalPrice, compareAtPrice };
}

function syncVariantsWithOptions(
  nextOptions: ProductVariantOption[],
  prevVariants: ProductVariant[],
  base: VariantBaseContext,
): { variants: ProductVariant[]; truncated: boolean } {
  // Always keep manually created custom variants untouched
  const manualVariants = prevVariants.filter((v) => v.isCustom);
  const prevMatrixVariants = prevVariants.filter((v) => !v.isCustom);

  const activeOptions = nextOptions
    .map((o) => ({
      ...o,
      name: o.name.trim(),
      values: o.values.map((v) => v.trim()).filter(Boolean),
    }))
    .filter((o) => o.name.length > 0 && o.values.length > 0);

  if (activeOptions.length === 0) {
    return { variants: manualVariants, truncated: false };
  }

  const orderedNames = activeOptions.map((o) => o.name);

  let combos: Record<string, string>[] = [{}];
  let truncated = false;
  for (const opt of activeOptions) {
    const nextCombos: Record<string, string>[] = [];
    for (const prefix of combos) {
      for (const value of opt.values) {
        if (nextCombos.length >= MAX_COMBINATIONS) {
          truncated = true;
          break;
        }
        nextCombos.push({ ...prefix, [opt.name]: value });
      }
      if (truncated) break;
    }
    combos = nextCombos;
  }

  const byKey = new Map<string, ProductVariant>();
  const byTitle = new Map<string, ProductVariant>();
  for (const v of prevMatrixVariants) {
    byKey.set(combinationKey(v.options, orderedNames), v);
    byTitle.set(v.title.trim().toLowerCase(), v);
  }

  const baseSku = (base.sku || "DJ-VAR").trim().toUpperCase();

  const matrixVariants: ProductVariant[] = combos.map((optMap, index) => {
    const title = orderedNames.map((n) => optMap[n]).join(" / ");
    const key = combinationKey(optMap, orderedNames);
    const existing = byKey.get(key) ?? byTitle.get(title.trim().toLowerCase());
    if (existing) {
      return {
        ...existing,
        title,
        options: optMap,
      };
    }

    const derivedWeight = parseWeightFromOptions(optMap, base.netWeightGrams || 0);
    const derivedPurity = inferPurityFromOptions(optMap, base.purityPercentage);
    const shouldAutoPrice = hasCaratToken(optMap) || hasWeightToken(optMap) || base.price <= 0;
    const pricing = shouldAutoPrice
      ? computeBullionVariantPrice(
          { options: optMap, metal: base.metal, purityPercentage: derivedPurity, netWeightGrams: derivedWeight },
          base,
        )
      : {
          price: base.price,
          compareAtPrice: base.compareAtPrice && base.compareAtPrice > base.price ? base.compareAtPrice : undefined,
        };

    const tokens = orderedNames.map((n) => skuToken(optMap[n])).join("-");
    return {
      id: uid("var"),
      title,
      options: optMap,
      isCustom: false,
      metal: base.metal,
      purityPercentage: derivedPurity,
      sizeOrLength: base.sizeOrLength,
      grossWeightGrams: Math.max(derivedWeight, base.grossWeightGrams || derivedWeight),
      netWeightGrams: derivedWeight,
      sku: `${baseSku}-${tokens}`,
      huid: buildHuid(base.huid, index),
      bisHallmarked: base.bisHallmarked,
      price: pricing.price,
      compareAtPrice: pricing.compareAtPrice,
      stockQty: Math.max(0, Math.round(base.stockQty || 1)),
      available: true,
    };
  });

  return { variants: [...manualVariants, ...matrixVariants], truncated };
}

export function ProductVariantsEditor({
  options,
  variants,
  base,
  onChange,
}: {
  options: ProductVariantOption[];
  variants: ProductVariant[];
  base: VariantBaseContext;
  onChange: (nextOptions: ProductVariantOption[], nextVariants: ProductVariant[]) => void;
}) {
  const [valueDrafts, setValueDrafts] = useState<Record<string, string>>({});
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [variantMode, setVariantMode] = useState<"all" | "manual" | "matrix">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showBulkBar, setShowBulkBar] = useState(false);
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkMrp, setBulkMrp] = useState("");
  const [bulkWeight, setBulkWeight] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [truncatedNotice, setTruncatedNotice] = useState(false);

  const manualVariants = useMemo(() => variants.filter((v) => v.isCustom), [variants]);
  const matrixVariants = useMemo(() => variants.filter((v) => !v.isCustom), [variants]);

  const filteredMatrixVariants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matrixVariants;
    return matrixVariants.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.sku.toLowerCase().includes(q) ||
        v.huid.toLowerCase().includes(q),
    );
  }, [matrixVariants, searchQuery]);

  const expectedMatrixCount = useMemo(() => {
    const valid = options.filter((o) => o.name.trim() && o.values.length > 0);
    if (valid.length === 0) return 0;
    return Math.min(
      MAX_COMBINATIONS,
      valid.reduce((acc, o) => acc * o.values.length, 1),
    );
  }, [options]);

  const summary = useMemo(() => {
    if (variants.length === 0) return null;
    const active = variants.filter((v) => v.available);
    const prices = (active.length ? active : variants).map((v) => v.price).filter((p) => p > 0);
    const minPrice = prices.length ? Math.min(...prices) : 0;
    const maxPrice = prices.length ? Math.max(...prices) : 0;
    const totalStock = variants.reduce((sum, v) => sum + (v.available ? v.stockQty : 0), 0);
    return {
      total: variants.length,
      activeCount: active.length,
      minPrice,
      maxPrice,
      totalStock,
    };
  }, [variants]);

  const existingOptionNamesLower = useMemo(
    () => new Set(options.map((o) => o.name.trim().toLowerCase())),
    [options],
  );

  // ── Manual Custom Variant Actions ─────────────────────────────────────────

  const addCustomVariant = () => {
    const nextNum = manualVariants.length + 1;
    const baseSku = (base.sku || "DJ-VAR").trim().toUpperCase();
    const defaultMetal = base.metal || "22K Yellow Gold";
    const defaultPurity = base.purityPercentage || 91.6;
    const defaultSize = base.sizeOrLength || "Standard";
    const defaultNet = base.netWeightGrams || 5;
    const defaultGross = base.grossWeightGrams || defaultNet;
    const calc = computeBullionVariantPrice(
      { options: {}, metal: defaultMetal, purityPercentage: defaultPurity, netWeightGrams: defaultNet },
      base,
    );

    const created: ProductVariant = {
      id: uid("cvar"),
      title: `${purityLabel(defaultPurity)} · ${defaultSize} (Variant ${nextNum})`,
      options: {
        Metal: defaultMetal,
        Purity: `${purityLabel(defaultPurity)} (${defaultPurity}%)`,
        ...(defaultSize ? { Size: defaultSize } : {}),
      },
      isCustom: true,
      metal: defaultMetal,
      metalColour: "Yellow Gold",
      purityPercentage: defaultPurity,
      sizeOrLength: defaultSize,
      grossWeightGrams: defaultGross,
      netWeightGrams: defaultNet,
      sku: `${baseSku}-V${nextNum}`,
      huid: buildHuid(base.huid, variants.length),
      image: base.galleryImages?.[0],
      bisHallmarked: base.bisHallmarked,
      price: base.price > 0 ? base.price : calc.price,
      compareAtPrice: base.compareAtPrice && base.compareAtPrice > base.price ? base.compareAtPrice : calc.compareAtPrice,
      stockQty: Math.max(1, Math.round(base.stockQty || 1)),
      available: true,
    };

    onChange(options, [...manualVariants, created, ...matrixVariants]);
  };

  const duplicateCustomVariant = (source: ProductVariant) => {
    const nextNum = manualVariants.length + 1;
    const copy: ProductVariant = {
      ...source,
      id: uid("cvar"),
      title: `${source.title} (Copy)`,
      options: { ...source.options },
      isCustom: true,
      sku: `${(source.sku || base.sku || "DJ-VAR").replace(/-V\d+$/i, "")}-V${nextNum}`,
      huid: buildHuid(base.huid, variants.length),
    };
    onChange(options, [...manualVariants, copy, ...matrixVariants]);
  };

  const updateCustomBullionVariant = (variantId: string, patch: Partial<ProductVariant>) => {
    const nextVariants = variants.map((v) => {
      if (v.id !== variantId) return v;
      const merged = { ...v, ...patch };
      if (merged.isCustom) {
        const nextOptions: Record<string, string> = {};
        if (merged.metal?.trim()) nextOptions.Metal = merged.metal.trim();
        if (merged.metalColour?.trim()) nextOptions["Metal Colour"] = merged.metalColour.trim();
        if (merged.purityPercentage) {
          nextOptions.Purity = `${purityLabel(merged.purityPercentage)} (${merged.purityPercentage}%)`;
        }
        if (merged.sizeOrLength?.trim()) nextOptions.Size = merged.sizeOrLength.trim();
        merged.options = nextOptions;
      }
      return merged;
    });
    onChange(options, nextVariants);
  };

  const toggleCollapse = (variantId: string) => {
    setCollapsedIds((prev) => ({ ...prev, [variantId]: !prev[variantId] }));
  };

  // ── Shopify Option Matrix Actions ─────────────────────────────────────────

  const commitOptions = (nextOptions: ProductVariantOption[]) => {
    const { variants: nextVariants, truncated } = syncVariantsWithOptions(nextOptions, variants, base);
    setTruncatedNotice(truncated);
    onChange(nextOptions, nextVariants);
  };

  const addOption = (name = "", initialValues: string[] = []) => {
    if (options.length >= MAX_OPTIONS) return;
    const trimmed = name.trim();
    if (trimmed && options.some((o) => o.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    const next: ProductVariantOption[] = [
      ...options,
      { id: uid("opt"), name: trimmed, values: initialValues },
    ];
    commitOptions(next);
  };

  const applyCaratLanePreset = () => {
    const next: ProductVariantOption[] = [
      { id: uid("opt"), name: "Purity", values: ["18K", "14K"] },
      { id: uid("opt"), name: "Metal Colour", values: ["Rose Gold", "Yellow Gold", "White Gold"] },
    ];
    commitOptions(next);
  };

  const updateOptionName = (optionId: string, nextName: string) => {
    const prevOpt = options.find((o) => o.id === optionId);
    const oldName = prevOpt?.name.trim() ?? "";
    const trimmedNext = nextName.trim();

    const renamedVariants =
      oldName && trimmedNext && oldName !== trimmedNext
        ? variants.map((v) => {
            if (v.isCustom || !(oldName in v.options)) return v;
            const nextMap: Record<string, string> = {};
            for (const [k, val] of Object.entries(v.options)) {
              nextMap[k === oldName ? trimmedNext : k] = val;
            }
            return { ...v, options: nextMap };
          })
        : variants;

    const nextOptions = options.map((o) => (o.id === optionId ? { ...o, name: nextName } : o));
    const { variants: synced, truncated } = syncVariantsWithOptions(nextOptions, renamedVariants, base);
    setTruncatedNotice(truncated);
    onChange(nextOptions, synced);
  };

  const removeOption = (optionId: string) => {
    const nextOptions = options.filter((o) => o.id !== optionId);
    commitOptions(nextOptions);
  };

  const moveOption = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    [next[index], next[target]] = [next[target], next[index]];
    commitOptions(next);
  };

  const addOptionValues = (optionId: string, rawText: string) => {
    const incoming = rawText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;

    const nextOptions = options.map((opt) => {
      if (opt.id !== optionId) return opt;
      const existingLower = new Set(opt.values.map((v) => v.toLowerCase()));
      const deduped = [...opt.values];
      for (const val of incoming) {
        if (!existingLower.has(val.toLowerCase())) {
          deduped.push(val);
          existingLower.add(val.toLowerCase());
        }
      }
      return { ...opt, values: deduped };
    });

    setValueDrafts((prev) => ({ ...prev, [optionId]: "" }));
    commitOptions(nextOptions);
  };

  const removeOptionValue = (optionId: string, valueToRemove: string) => {
    const nextOptions = options.map((opt) =>
      opt.id === optionId ? { ...opt, values: opt.values.filter((v) => v !== valueToRemove) } : opt,
    );
    commitOptions(nextOptions);
  };

  const updateVariantField = <K extends keyof ProductVariant>(variantId: string, field: K, value: ProductVariant[K]) => {
    const nextVariants = variants.map((v) => (v.id === variantId ? { ...v, [field]: value } : v));
    onChange(options, nextVariants);
  };

  const removeVariant = (variantId: string) => {
    onChange(
      options,
      variants.filter((v) => v.id !== variantId),
    );
    setPendingDeleteId(null);
  };

  const regenerateBulkSkus = () => {
    const baseSku = (base.sku || "DJ-VAR").trim().toUpperCase();
    let manualIdx = 0;
    const nextVariants = variants.map((v, idx) => {
      if (v.isCustom) {
        manualIdx += 1;
        return { ...v, sku: `${baseSku}-V${manualIdx}` };
      }
      const tokens = Object.values(v.options).map((val) => skuToken(val)).join("-");
      return {
        ...v,
        sku: tokens ? `${baseSku}-${tokens}` : `${baseSku}-${idx + 1}`,
      };
    });
    onChange(options, nextVariants);
  };

  const exportVariantsCsv = () => {
    const headers = [
      "Title",
      "Mode",
      "Metal",
      "MetalColour",
      "PurityPct",
      "SizeOrLength",
      "GrossWeight",
      "NetWeight",
      "SKU",
      "HUID",
      "Price",
      "MRP",
      "Stock",
      "Available",
    ];
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = variants.map((v) =>
      [
        v.title,
        v.isCustom ? "manual" : "matrix",
        v.metal ?? base.metal,
        v.metalColour ?? "",
        v.purityPercentage ?? base.purityPercentage,
        v.sizeOrLength ?? base.sizeOrLength,
        v.grossWeightGrams ?? v.netWeightGrams,
        v.netWeightGrams,
        v.sku,
        v.huid,
        v.price,
        v.compareAtPrice ?? "",
        v.stockQty,
        v.available ? "true" : "false",
      ]
        .map(escapeCsv)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(base.sku || "variants").toLowerCase()}-variants.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        setCsvNotice("CSV file must include a header row and at least one variant row.");
        return;
      }
      const imported: ProductVariant[] = [];
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
        if (!cols[0]) continue;
        const netWt = sanitizeWeightFloat(cols[7]) || base.netWeightGrams || 1;
        const grossWt = Math.max(netWt, sanitizeWeightFloat(cols[6]) || netWt);
        const price = Math.max(0, Math.round(Number(cols[10]) || base.price || 0));
        const mrp = cols[11] ? Math.max(0, Math.round(Number(cols[11]) || 0)) : undefined;
        imported.push({
          id: uid("cvar"),
          title: cols[0],
          options: {
            Metal: cols[2] || base.metal,
            ...(cols[3] ? { "Metal Colour": cols[3] } : {}),
            ...(cols[5] ? { Size: cols[5] } : {}),
          },
          isCustom: true,
          metal: cols[2] || base.metal,
          metalColour: cols[3] || undefined,
          purityPercentage: Number(cols[4]) || base.purityPercentage,
          sizeOrLength: cols[5] || base.sizeOrLength,
          grossWeightGrams: grossWt,
          netWeightGrams: netWt,
          sku: (cols[8] || `${base.sku || "DJ"}-IMP-${i}`).toUpperCase(),
          huid: (cols[9] || buildHuid(base.huid, variants.length + i)).toUpperCase(),
          bisHallmarked: base.bisHallmarked,
          price,
          compareAtPrice: mrp && mrp > price ? mrp : undefined,
          stockQty: Math.max(0, Math.round(Number(cols[12]) || 1)),
          available: cols[13] !== "false",
        });
      }
      if (imported.length > 0) {
        onChange(options, [...variants, ...imported]);
        setCsvNotice(`Imported ${imported.length} variant(s) from CSV.`);
      } else {
        setCsvNotice("No valid variant rows found in CSV.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const restoreAllCombinations = () => {
    commitOptions(options);
  };

  const autoPriceAllVariants = () => {
    const nextVariants = variants.map((v) => {
      const calc = computeBullionVariantPrice(v, base);
      return {
        ...v,
        price: calc.price,
        compareAtPrice: calc.compareAtPrice,
      };
    });
    onChange(options, nextVariants);
  };

  const autoPriceSingleVariant = (variantId: string) => {
    const nextVariants = variants.map((v) => {
      if (v.id !== variantId) return v;
      const calc = computeBullionVariantPrice(v, base);
      return {
        ...v,
        price: calc.price,
        compareAtPrice: calc.compareAtPrice,
      };
    });
    onChange(options, nextVariants);
  };

  const applyBulkEdits = () => {
    const p = bulkPrice.trim() ? Math.max(0, Math.round(Number(bulkPrice))) : null;
    const m = bulkMrp.trim() ? Math.max(0, Math.round(Number(bulkMrp))) : null;
    const w = bulkWeight.trim() ? sanitizeWeightFloat(bulkWeight) : null;
    const s = bulkStock.trim() ? Math.max(0, Math.round(Number(bulkStock))) : null;
    if (p === null && m === null && w === null && s === null) return;

    const visibleIds = new Set(filteredMatrixVariants.map((v) => v.id));
    const nextVariants = variants.map((v) => {
      if (!visibleIds.has(v.id)) return v;
      return {
        ...v,
        ...(p !== null && Number.isFinite(p) ? { price: p } : {}),
        ...(m !== null && Number.isFinite(m) ? { compareAtPrice: m } : {}),
        ...(w !== null && Number.isFinite(w) ? { netWeightGrams: w } : {}),
        ...(s !== null && Number.isFinite(s) ? { stockQty: s } : {}),
      };
    });
    onChange(options, nextVariants);
    setBulkPrice("");
    setBulkMrp("");
    setBulkWeight("");
    setBulkStock("");
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DEC9] bg-[#F7F4EC]/70 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${variants.length})` },
              { id: "manual", label: `Mode A · Manual (${manualVariants.length})` },
              { id: "matrix", label: `Mode B · Auto Generator (${matrixVariants.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVariantMode(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                variantMode === tab.id
                  ? "bg-[#0A0A0A] text-[#D4AF37]"
                  : "border border-[#E5DEC9] bg-white text-[#6A5F51] hover:text-[#0A0A0A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
          {summary && summary.minPrice > 0 && (
            <span className="ml-2 text-xs text-[#786D5E]">
              {summary.minPrice === summary.maxPrice
                ? formatPrice(summary.minPrice)
                : `${formatPrice(summary.minPrice)} – ${formatPrice(summary.maxPrice)}`}
              {" · "}
              {summary.totalStock} pcs total
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setVariantMode((m) => (m === "matrix" ? "all" : m));
              addCustomVariant();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
          >
            <span>+ Manual Variant</span>
          </button>

          {options.length < MAX_OPTIONS && (
            <button
              type="button"
              onClick={() => {
                setVariantMode((m) => (m === "manual" ? "all" : m));
                addOption();
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3 py-1.5 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
            >
              <span>+ Auto Option</span>
            </button>
          )}

          {variants.length > 0 && (
            <>
              <button
                type="button"
                onClick={regenerateBulkSkus}
                className="rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
              >
                Bulk SKUs
              </button>
              <button
                type="button"
                onClick={exportVariantsCsv}
                className="rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
              >
                Export CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="rounded-xl border border-[#E5DEC9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0A0A0A] hover:border-[#D4AF37]"
          >
            Import CSV
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="sr-only"
          />
        </div>
      </div>

      {csvNotice && (
        <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/40 bg-[#F7F4EC] px-3 py-2 text-xs text-[#7F5416]">
          <span>{csvNotice}</span>
          <button type="button" onClick={() => setCsvNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Option Presets (Mode B) */}
      {variantMode !== "manual" && options.length < MAX_OPTIONS && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold tracking-wide text-[#786D5E] uppercase">
            Quick Auto-Generator Presets:
          </span>
          {QUICK_OPTION_PRESETS.map((preset) => {
            const added = existingOptionNamesLower.has(preset.name.toLowerCase());
            return (
              <button
                key={preset.name}
                type="button"
                disabled={added}
                onClick={() => addOption(preset.name, preset.values)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  added
                    ? "cursor-default border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-[#E5DEC9] bg-white text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#F7F4EC]"
                }`}
              >
                {added ? `✓ ${preset.name}` : preset.label}
              </button>
            );
          })}
          {options.length === 0 && (
            <button
              type="button"
              onClick={applyCaratLanePreset}
              className="rounded-lg border border-[#D4AF37]/60 bg-[#F7F4EC] px-2.5 py-1 text-[11px] font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
            >
              ✦ CaratLane Purity &amp; Colour Matrix (18K/14K × Rose/Yellow/White)
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {manualVariants.length === 0 && options.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#DFD7C4] bg-[#FCFBF7] px-4 py-6 text-center">
          <p className="text-xs font-semibold text-[#0A0A0A]">No variants configured</p>
          <p className="mt-1 text-xs text-[#786D5E]">
            Use <strong>Mode A (+ Manual Variant)</strong> to craft individual variants, or{" "}
            <strong>Mode B (+ Auto Option / Presets)</strong> to auto-generate combinations.
          </p>
        </div>
      )}

      {/* ── Mode A: Manual Custom Bullion Variant Cards ─────────────────────── */}
      {variantMode !== "matrix" && manualVariants.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-[#786D5E] uppercase">
              Manual Custom Variants ({manualVariants.length})
            </p>
            <button
              type="button"
              onClick={autoPriceAllVariants}
              className="rounded-lg border border-[#D4AF37]/50 bg-[#F7F4EC] px-2.5 py-1 text-[11px] font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
            >
              Recalculate All from Gold Rates
            </button>
          </div>

          {manualVariants.map((variant, index) => {
            const collapsed = Boolean(collapsedIds[variant.id]);
            const estimated = computeBullionVariantPrice(variant, base).price;
            const datalistId = `custom-var-metal-${variant.id}`;

            return (
              <div
                key={variant.id}
                className={`overflow-hidden rounded-2xl border transition-colors ${
                  variant.available ? "border-[#E6DFCF] bg-[#FDFBF7]" : "border-[#E6DFCF] bg-[#F7F4EC]/70 opacity-65"
                }`}
              >
                {/* Variant Card Top Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E6DFCF] bg-white px-3.5 py-2.5">
                  <input
                    type="checkbox"
                    checked={variant.available}
                    onChange={(e) => updateCustomBullionVariant(variant.id, { available: e.target.checked })}
                    title={variant.available ? "Variant Active" : "Variant Disabled"}
                    className="h-4 w-4 accent-[#0A0A0A]"
                  />
                  <span className="rounded-md bg-[#F7F4EC] px-2 py-0.5 text-[10px] font-semibold text-[#7F5416] uppercase">
                    #{index + 1}
                  </span>
                  <input
                    type="text"
                    value={variant.title}
                    onChange={(e) => updateCustomBullionVariant(variant.id, { title: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                    placeholder="Variant name (e.g. 18K Rose Gold · Size 14)"
                    className="h-8 min-w-48 flex-1 rounded-lg border border-[#E6DFCF] bg-[#FDFBF7] px-2.5 text-xs font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                  />
                  <span className="rounded-lg bg-[#F7F4EC] px-2.5 py-1 text-xs font-semibold text-[#7F5416]">
                    {formatPrice(variant.price)}
                  </span>
                  <span className="hidden text-[11px] text-[#786D5E] sm:inline">
                    {variant.netWeightGrams}g · {variant.stockQty} pcs
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => duplicateCustomVariant(variant)}
                      title="Duplicate variant"
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-1 text-[11px] font-medium text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCollapse(variant.id)}
                      className="rounded-lg border border-[#E5DEC9] bg-white px-2 py-1 text-[11px] font-medium text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                    >
                      {collapsed ? "Expand" : "Hide"}
                    </button>
                    {pendingDeleteId === variant.id ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => removeVariant(variant.id)}
                          className="text-[11px] font-semibold text-rose-700 hover:underline"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="text-[11px] text-[#786D5E]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(variant.id)}
                        title="Remove custom variant"
                        className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-100"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Full Bullion, Purity & Hallmark Fields for this Variant */}
                {!collapsed && (
                  <div className="grid gap-3 p-3.5 sm:grid-cols-3">
                    <label className={variantLabelCls}>
                      Metal Type
                      <input
                        type="text"
                        list={datalistId}
                        value={variant.metal ?? ""}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { metal: e.target.value })}
                        placeholder="e.g. 18K Rose Gold"
                        className={variantInputCls}
                      />
                      <datalist id={datalistId}>
                        {metalPresets.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    </label>

                    <label className={variantLabelCls}>
                      Purity (%)
                      <select
                        value={String(variant.purityPercentage ?? 91.6)}
                        onChange={(e) =>
                          updateCustomBullionVariant(variant.id, { purityPercentage: Number(e.target.value) || 91.6 })
                        }
                        className={variantInputCls}
                      >
                        {!["99.9", "91.6", "75", "58.5"].includes(String(variant.purityPercentage ?? 91.6)) && (
                          <option value={String(variant.purityPercentage)}>
                            Custom ({variant.purityPercentage}%)
                          </option>
                        )}
                        <option value="99.9">24K (99.9%)</option>
                        <option value="91.6">22K (91.6%)</option>
                        <option value="75">18K (75.0%)</option>
                        <option value="58.5">14K (58.5%)</option>
                      </select>
                    </label>

                    <label className={variantLabelCls}>
                      Metal Colour
                      <input
                        type="text"
                        value={variant.metalColour ?? ""}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { metalColour: e.target.value })}
                        placeholder="Yellow / Rose / White Gold"
                        className={variantInputCls}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      Ring Size / Length
                      <input
                        type="text"
                        value={variant.sizeOrLength ?? ""}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { sizeOrLength: e.target.value })}
                        placeholder="e.g. Size 14 / 45 cm"
                        className={variantInputCls}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      Variant Image URL
                      <input
                        type="text"
                        list={`var-img-${variant.id}`}
                        value={variant.image ?? ""}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { image: e.target.value })}
                        placeholder="Optional image URL or path"
                        className={variantInputCls}
                      />
                      {base.galleryImages && base.galleryImages.length > 0 && (
                        <datalist id={`var-img-${variant.id}`}>
                          {base.galleryImages.map((src) => (
                            <option key={src} value={src} />
                          ))}
                        </datalist>
                      )}
                    </label>

                    <label className={variantLabelCls}>
                      Gross Weight (g)
                      <WeightInput
                        value={variant.grossWeightGrams ?? 0}
                        onChange={(weight) =>
                          updateCustomBullionVariant(variant.id, {
                            grossWeightGrams: weight,
                          })
                        }
                        className={variantInputCls}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      Net Metal Weight (g)
                      <WeightInput
                        value={variant.netWeightGrams}
                        onChange={(weight) =>
                          updateCustomBullionVariant(variant.id, {
                            netWeightGrams: weight,
                          })
                        }
                        className={variantInputCls}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      SKU Code
                      <input
                        type="text"
                        value={variant.sku}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { sku: e.target.value })}
                        className={`${variantInputCls} font-mono`}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      BIS HUID Code
                      <input
                        type="text"
                        value={variant.huid}
                        onChange={(e) => updateCustomBullionVariant(variant.id, { huid: e.target.value })}
                        placeholder="6-character HUID"
                        className={`${variantInputCls} font-mono`}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      Selling Price (₹)
                      <div className="mt-1 flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={variant.price}
                          onChange={(e) =>
                            updateCustomBullionVariant(variant.id, {
                              price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            })
                          }
                          className="h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                        />
                        <button
                          type="button"
                          onClick={() => autoPriceSingleVariant(variant.id)}
                          title={`Apply calculated bullion price (${formatPrice(estimated)})`}
                          className="h-9 shrink-0 rounded-xl border border-[#D4AF37]/50 bg-[#F7F4EC] px-2 text-[10px] font-semibold text-[#7F5416] hover:bg-[#EFE7D4]"
                        >
                          Calc {formatPrice(estimated)}
                        </button>
                      </div>
                    </label>

                    <label className={variantLabelCls}>
                      Compare-at / MRP (₹)
                      <input
                        type="number"
                        min={0}
                        value={variant.compareAtPrice ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateCustomBullionVariant(variant.id, {
                            compareAtPrice: raw ? Math.max(0, Math.round(Number(raw) || 0)) : undefined,
                          });
                        }}
                        placeholder="Optional MRP"
                        className={variantInputCls}
                      />
                    </label>

                    <label className={variantLabelCls}>
                      Stock Qty
                      <input
                        type="number"
                        min={0}
                        value={variant.stockQty}
                        onChange={(e) =>
                          updateCustomBullionVariant(variant.id, {
                            stockQty: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className={variantInputCls}
                      />
                    </label>

                    <div className="flex items-end pb-1.5 sm:col-span-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A0A0A]">
                        <input
                          type="checkbox"
                          checked={variant.bisHallmarked ?? true}
                          onChange={(e) => updateCustomBullionVariant(variant.id, { bisHallmarked: e.target.checked })}
                          className="h-4 w-4 accent-[#0A0A0A]"
                        />
                        BIS Hallmarked &amp; HUID Verified Variant
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Mode B: Shopify-Style Option Builders ──────────────────────────── */}
      {variantMode !== "manual" && options.length > 0 && (
        <div className="mt-5 space-y-3">
          {manualVariants.length > 0 && (
            <p className="text-xs font-semibold tracking-wide text-[#786D5E] uppercase">
              Shopify-Style Option Matrix ({options.length} {options.length === 1 ? "option" : "options"})
            </p>
          )}
          {options.map((option, idx) => {
            const draft = valueDrafts[option.id] ?? "";
            const suggestions = getValueSuggestions(option.name).filter(
              (s) => !option.values.some((v) => v.toLowerCase() === s.toLowerCase()),
            );
            const listId = `variant-opt-names-${option.id}`;

            return (
              <div key={option.id} className="rounded-2xl border border-[#E6DFCF] bg-[#FDFBF7] p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="min-w-44 flex-1 text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
                    Option {idx + 1} Name
                    <input
                      type="text"
                      list={listId}
                      value={option.name}
                      onChange={(e) => updateOptionName(option.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.preventDefault();
                      }}
                      placeholder="e.g. Purity, Ring Size, Metal Color, Gemstone..."
                      className="mt-1.5 h-9 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-sm font-medium text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                    />
                    <datalist id={listId}>
                      {OPTION_NAME_SUGGESTIONS.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveOption(idx, -1)}
                      title="Move option up"
                      className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-35"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === options.length - 1}
                      onClick={() => moveOption(idx, 1)}
                      title="Move option down"
                      className="h-9 rounded-xl border border-[#E5DEC9] bg-white px-2.5 text-xs text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A] disabled:opacity-35"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOption(option.id)}
                      className="h-9 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <span className="block text-[11px] font-semibold tracking-wide text-[#6A5F51] uppercase">
                    Option Values ({option.values.length})
                  </span>

                  {option.values.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {option.values.map((val) => (
                        <span
                          key={val}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-white px-3 py-1 text-xs font-medium text-[#0A0A0A] shadow-xs"
                        >
                          <span>{val}</span>
                          <button
                            type="button"
                            onClick={() => removeOptionValue(option.id, val)}
                            aria-label={`Remove ${val}`}
                            className="text-[#786D5E] transition-colors hover:text-rose-600"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setValueDrafts((prev) => ({ ...prev, [option.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addOptionValues(option.id, draft);
                        }
                      }}
                      placeholder="Type value & press Enter (or comma-separated: 22K, 18K, 14K)"
                      className="h-9 min-w-56 flex-1 rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() => addOptionValues(option.id, draft)}
                      className="h-9 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3.5 text-xs font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
                    >
                      + Add Value
                    </button>
                  </div>

                  {suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#786D5E]">Suggestions:</span>
                      {suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => addOptionValues(option.id, sug)}
                          className="rounded-md border border-dashed border-[#E5DEC9] bg-white/80 px-2 py-0.5 text-[11px] text-[#786D5E] transition-colors hover:border-[#D4AF37] hover:text-[#7F5416]"
                        >
                          + {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {truncatedNotice && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Showing the first {MAX_COMBINATIONS} option-matrix combinations (Shopify-style cap for optimal performance).
        </p>
      )}

      {/* ── Auto-Generated Option Matrix Table ──────────────────────────────── */}
      {variantMode !== "manual" && matrixVariants.length > 0 && (
        <div className="mt-5 rounded-2xl border border-[#E6DFCF] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DFCF] bg-[#FCFBF7] px-4 py-3">
            <div className="text-xs">
              <span className="font-semibold text-[#0A0A0A]">
                {matrixVariants.filter((v) => v.available).length}/{matrixVariants.length} active matrix variants
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {matrixVariants.length > 4 && (
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter variants..."
                  className="h-8 w-36 rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-xs outline-none focus:border-[#D4AF37]"
                />
              )}
              <button
                type="button"
                onClick={autoPriceAllVariants}
                className="h-8 rounded-lg border border-[#D4AF37]/50 bg-[#F7F4EC] px-2.5 text-[11px] font-semibold text-[#7F5416] transition-colors hover:bg-[#EFE7D4]"
              >
                Auto-Price from Gold Rates
              </button>
              <button
                type="button"
                onClick={() => setShowBulkBar((prev) => !prev)}
                className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  showBulkBar
                    ? "border-[#D4AF37] bg-[#F7F4EC] text-[#7F5416]"
                    : "border-[#E5DEC9] bg-white text-[#0A0A0A] hover:border-[#D4AF37]"
                }`}
              >
                Bulk Edit
              </button>
              {matrixVariants.length < expectedMatrixCount && (
                <button
                  type="button"
                  onClick={restoreAllCombinations}
                  className="h-8 rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-[11px] font-medium text-[#786D5E] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                >
                  Restore ({expectedMatrixCount - matrixVariants.length})
                </button>
              )}
            </div>
          </div>

          {showBulkBar && (
            <div className="flex flex-wrap items-end gap-2 border-b border-[#E5DEC9] bg-[#F7F4EC]/70 px-4 py-3 text-xs">
              <label className="text-[11px] font-medium text-[#6A5F51]">
                Set Price (₹)
                <input
                  type="number"
                  min={0}
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value)}
                  placeholder="Leave blank"
                  className="mt-1 block h-8 w-28 rounded-lg border border-[#E5DEC9] bg-white px-2 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                />
              </label>
              <label className="text-[11px] font-medium text-[#6A5F51]">
                Set MRP (₹)
                <input
                  type="number"
                  min={0}
                  value={bulkMrp}
                  onChange={(e) => setBulkMrp(e.target.value)}
                  placeholder="Leave blank"
                  className="mt-1 block h-8 w-28 rounded-lg border border-[#E5DEC9] bg-white px-2 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                />
              </label>
              <label className="text-[11px] font-medium text-[#6A5F51]">
                Set Net Wt (g)
                <input
                  type="text"
                  inputMode="decimal"
                  maxLength={10}
                  value={bulkWeight}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (raw === "") {
                      setBulkWeight("");
                      return;
                    }
                    if (!/^\d{0,5}(\.\d{0,3})?$/.test(raw)) return;
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed) && parsed <= MAX_JEWELLERY_WEIGHT) {
                      setBulkWeight(raw);
                    }
                  }}
                  placeholder="e.g. 1.756"
                  className="mt-1 block h-8 w-24 rounded-lg border border-[#E5DEC9] bg-white px-2 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                />
              </label>
              <label className="text-[11px] font-medium text-[#6A5F51]">
                Set Stock
                <input
                  type="number"
                  min={0}
                  value={bulkStock}
                  onChange={(e) => setBulkStock(e.target.value)}
                  placeholder="Leave blank"
                  className="mt-1 block h-8 w-20 rounded-lg border border-[#E5DEC9] bg-white px-2 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37]"
                />
              </label>
              <button
                type="button"
                onClick={applyBulkEdits}
                className="h-8 rounded-lg border border-[#D4AF37]/60 bg-[#F7F4EC] px-3.5 text-xs font-semibold text-[#7F5416] hover:bg-[#EFE7D4]"
              >
                Apply to {filteredMatrixVariants.length} {filteredMatrixVariants.length === 1 ? "variant" : "variants"}
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6DFCF] bg-[#FCFBF7] text-[11px] font-semibold tracking-wide text-[#786D5E] uppercase">
                  <th className="w-10 px-3 py-2.5 text-center">On</th>
                  <th className="px-3 py-2.5">Variant</th>
                  <th className="w-32 px-2 py-2.5">Price (₹)</th>
                  <th className="w-28 px-2 py-2.5">MRP (₹)</th>
                  <th className="w-24 px-2 py-2.5">Net Wt (g)</th>
                  <th className="w-36 px-2 py-2.5">SKU</th>
                  <th className="w-32 px-2 py-2.5">BIS HUID</th>
                  <th className="w-20 px-2 py-2.5">Stock</th>
                  <th className="w-16 px-2 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9DA]">
                {filteredMatrixVariants.map((variant) => (
                  <tr
                    key={variant.id}
                    className={`transition-colors ${variant.available ? "bg-white" : "bg-[#FDFBF7] opacity-60"}`}
                  >
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={variant.available}
                        onChange={(e) => updateVariantField(variant.id, "available", e.target.checked)}
                        title={variant.available ? "Available" : "Disabled"}
                        className="h-3.5 w-3.5 accent-[#0A0A0A]"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-[#0A0A0A]">{variant.title}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Object.entries(variant.options).map(([optName, optVal]) => (
                          <span
                            key={`${optName}-${optVal}`}
                            className="rounded bg-[#F7F4EC] px-1.5 py-0.5 text-[10px] text-[#786D5E]"
                          >
                            {optName}: <strong className="font-medium text-[#0A0A0A]">{optVal}</strong>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={variant.price}
                          onChange={(e) => updateVariantField(variant.id, "price", Math.max(0, Number(e.target.value) || 0))}
                          className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 font-semibold text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => autoPriceSingleVariant(variant.id)}
                          title="Auto-calculate from weight, purity & live gold rate"
                          className="h-8 shrink-0 rounded-lg border border-[#E5DEC9] bg-[#F7F4EC] px-1.5 text-[10px] font-semibold text-[#7F5416] hover:border-[#D4AF37]"
                        >
                          ₹
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={variant.compareAtPrice ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateVariantField(
                            variant.id,
                            "compareAtPrice",
                            raw ? Math.max(0, Number(raw) || 0) : undefined,
                          );
                        }}
                        placeholder="—"
                        className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <WeightInput
                        value={variant.netWeightGrams}
                        onChange={(weight) => updateVariantField(variant.id, "netWeightGrams", weight)}
                        className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={variant.sku}
                        onChange={(e) => updateVariantField(variant.id, "sku", e.target.value)}
                        className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 font-mono text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={variant.huid}
                        onChange={(e) => updateVariantField(variant.id, "huid", e.target.value)}
                        className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 font-mono text-[11px] text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={variant.stockQty}
                        onChange={(e) =>
                          updateVariantField(variant.id, "stockQty", Math.max(0, Math.round(Number(e.target.value) || 0)))
                        }
                        className="h-8 w-full rounded-lg border border-[#E5DEC9] bg-[#FDFBF7] px-2 text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeVariant(variant.id)}
                        title="Delete variant"
                        className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-100"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
