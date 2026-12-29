import {
  calcJewelleryCosting,
  getRateForPurity,
  mulMoney,
  round3,
  roundRupees,
  sanitizeWeightFloat,
} from "@/lib/jewelleryCosting";
import { inferMetalTypeForBackend, inferPurityMarkForBackend } from "@/lib/productStore";
import type { GoldRatesInput } from "@store/lib/goldPricing";
import type { MakingChargeMode, MetalComponent } from "@store/lib/types";

export type CategoryRef = {
  _id: string;
  name: string;
  slug: string;
};

export type ParsedCsvRow = {
  rowNumber: number;
  raw: Record<string, string>;
};

export type HydratedBulkProductRow = {
  rowNumber: number;
  selected: boolean;
  sku: string;
  barcode: string;
  name: string;
  slug?: string;
  brand: string;
  productType: string;
  categoryInput: string;
  categoryId: string;
  categoryName: string;
  collectionName: string;
  occasion: string;
  sizeOrLength: string;
  metalType: "gold" | "silver" | "platinum";
  metalLabel: string;
  goldColour: string;
  finish: string;
  purity: string;
  purityPercentage: number;
  grossWeight: number;
  netWeight: number;
  makingChargeType: "percentage" | "fixed" | "per_gram";
  makingChargeValue: number;
  stoneCharges: number;
  sellingPrice: number | null;
  compareAtPrice: number | null;
  gstRate: number;
  stockQty: number;
  reorderLevel: number;
  huid: string;
  bisHallmarked: boolean;
  description: string;
  details: string[];
  tags: string[];
  images: string[];
  diamondWeightCarat: number;
  diamondType: string;
  diamondQuality: string;
  diamondCut: string;
  diamondShapeCut: string;
  diamondClarity: string;
  diamondColour: string;
  diamondStoneCount: number;
  gemstoneName: string;
  gemstoneType: string;
  gemstoneWeightCarat: number;
  gemstoneRate: number;
  isNewArrival: boolean;
  isBestseller: boolean;
  isFeatured: boolean;
  isActive: boolean;
  estimatedPrice: number;
  metalComponents: MetalComponent[];
  matchedDbProduct?: {
    id: string;
    name: string;
    sku: string;
    categoryName?: string;
    metalLabel?: string;
    price?: number;
    grossWeight?: number;
    netWeight?: number;
    stockQty?: number;
    image?: string;
    raw: Record<string, unknown>;
  };
  errors: string[];
  warnings: string[];
};

const PURITY_MAP: Record<string, number> = {
  "24K": 99.9,
  "22K": 91.6,
  "18K": 75,
  "14K": 58.5,
  "999": 99.9,
  "950": 95,
  "925": 92.5,
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted values, escaped quotes, and multiline cells.
 */
export function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, string[]> = {
  sku: ["sku", "productsku", "itemcode", "code"],
  barcode: ["barcode", "barcodeno"],
  name: ["name", "productname", "title", "itemname"],
  slug: ["slug", "urlslug"],
  brand: ["brand"],
  productType: ["producttype", "type", "jewellerytype"],
  category: ["category", "categoryname", "categoryslug", "categoryid"],
  collectionName: ["collection", "collectionname"],
  occasion: ["occasion"],
  sizeOrLength: ["size", "sizeorlength", "length", "ringsize"],
  metalType: ["metaltype", "metal"],
  metalLabel: ["metallabel", "metaldescription"],
  goldColour: ["goldcolour", "goldcolor", "colour", "color", "tone", "metalcolour", "metalcolor"],
  finish: ["finish"],
  purity: ["purity", "puritymark", "karat", "carat", "grade"],
  purityPercentage: ["puritypercentage", "puritypct", "fineness"],
  grossWeight: ["grossweight", "grosswt", "grossweightg", "grossweightgrams", "grossgm"],
  netWeight: ["netweight", "netwt", "netweightg", "netweightgrams", "netgm", "weight", "weightg"],
  makingChargeType: ["makingchargetype", "makingmode", "makingtype"],
  makingChargeValue: ["makingcharge", "makingchargevalue", "making", "makingpct", "makingpercent", "mc"],
  stoneCharges: ["stonecharges", "stonecharge", "diamondprice", "stoneprice"],
  sellingPrice: ["sellingprice", "price", "fixedprice", "overrideprice"],
  compareAtPrice: ["compareatprice", "mrp", "originalprice"],
  gstRate: ["gstrate", "gst", "gstpercent", "tax"],
  stockQty: ["stockqty", "stock", "qty", "quantity", "inventory"],
  reorderLevel: ["reorderlevel", "reorder", "minstock"],
  huid: ["huid", "hallmarkid"],
  bisHallmarked: ["bishallmarked", "bis", "hallmarked"],
  description: ["description", "desc", "productdescription"],
  details: ["details", "highlights", "bullets"],
  tags: ["tags", "keywords"],
  images: ["images", "image", "imageurl", "imageurls", "photos"],
  diamondWeightCarat: ["diamondweightcarat", "diamondweightct", "diamondweight", "diamondct"],
  diamondType: ["diamondtype"],
  diamondQuality: ["diamondquality", "diamondgrade"],
  diamondCut: ["diamondcut", "cut"],
  diamondShapeCut: ["diamondshapecut", "shapecut", "diamondshape"],
  diamondClarity: ["diamondclarity", "clarity"],
  diamondColour: ["diamondcolour", "diamondcolor"],
  diamondStoneCount: ["diamondstonecount", "diamondcount", "stonecount", "diamonds"],
  gemstoneName: ["gemstonename", "stonename", "colorstone"],
  gemstoneType: ["gemstonetype", "stonetype"],
  gemstoneWeightCarat: ["gemstoneweightcarat", "gemstoneweightct", "gemstoneweight", "gemstonect"],
  gemstoneRate: ["gemstonerate", "stonerate"],
  isNewArrival: ["isnewarrival", "isnew", "newarrival"],
  isBestseller: ["isbestseller", "bestseller"],
  isFeatured: ["isfeatured", "featured"],
  status: ["status", "isactive", "active", "published"],
};

const ALIAS_LOOKUP = (() => {
  const map = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) map.set(alias, canonical);
  }
  return map;
})();

export function parseProductCsvText(text: string): { headers: string[]; rows: ParsedCsvRow[]; error?: string } {
  const matrix = parseCsvMatrix(text);
  if (matrix.length < 2) {
    return {
      headers: matrix[0] ?? [],
      rows: [],
      error: "CSV must include a header row and at least one product data row.",
    };
  }

  const rawHeaders = matrix[0];
  const canonicalKeys = rawHeaders.map((h) => ALIAS_LOOKUP.get(normalizeHeader(h)) ?? normalizeHeader(h));
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    if (!cells.some((c) => c.trim().length > 0)) continue;
    const record: Record<string, string> = {};
    for (let col = 0; col < canonicalKeys.length; col += 1) {
      const key = canonicalKeys[col];
      if (!key) continue;
      if (cells[col] !== undefined && cells[col] !== "") {
        record[key] = cells[col];
      }
    }
    rows.push({ rowNumber: i + 1, raw: record });
  }

  return { headers: rawHeaders, rows };
}

function parseBool(val: string | undefined, fallback: boolean): boolean {
  if (!val) return fallback;
  const lower = val.trim().toLowerCase();
  if (["true", "1", "yes", "y", "published", "active"].includes(lower)) return true;
  if (["false", "0", "no", "n", "draft", "inactive"].includes(lower)) return false;
  return fallback;
}

function parseNumberOrNull(val: string | undefined): number | null {
  if (!val || !val.trim()) return null;
  const cleaned = val.replace(/[₹,\s]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseList(val: string | undefined, allowComma = false): string[] {
  if (!val || !val.trim()) return [];
  const delimiter = val.includes("|") ? "|" : val.includes(";") ? ";" : allowComma ? "," : "\n";
  return val
    .split(delimiter)
    .map((item) => item.trim())
    .filter(Boolean);
}

function resolveCategory(input: string, categories: CategoryRef[]): CategoryRef | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  return (
    categories.find((c) => c._id === trimmed) ??
    categories.find((c) => c.slug.toLowerCase() === lower) ??
    categories.find((c) => c.name.toLowerCase() === lower) ??
    categories.find((c) => lower.includes(c.slug.toLowerCase()) || c.name.toLowerCase().includes(lower))
  );
}

function normalizeMakingType(raw: string | undefined): "percentage" | "fixed" | "per_gram" {
  const lower = (raw ?? "").trim().toLowerCase();
  if (lower.includes("fix") || lower === "flat" || lower === "inr") return "fixed";
  if (lower.includes("gram") || lower === "per_gram" || lower === "pergram") return "per_gram";
  return "percentage";
}

function buildValidImages(rawImages: string[], fallbackCategorySlug?: string): { images: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const valid = rawImages.filter((src) => src.startsWith("/") || /^https?:\/\//i.test(src));
  if (rawImages.length > 0 && valid.length < rawImages.length) {
    warnings.push("Some image URLs were skipped (must start with `/` or `http(s)://`).");
  }
  if (valid.length > 0) return { images: valid.slice(0, 12), warnings };

  const slugLower = (fallbackCategorySlug ?? "").toLowerCase();
  const fallbackByCategory: Record<string, string> = {
    rings: "/categorys/Ring.jpeg",
    necklaces: "/categorys/Necklaces.jpeg",
    earrings: "/categorys/Earrings.jpeg",
    bracelets: "/categorys/Bracelets.jpeg",
    pendants: "/categorys/Pendants.jpeg",
    bangles: "/categorys/Bangles.jpeg",
    mangalsutra: "/categorys/Mangalsutra.jpeg",
    chains: "/categorys/Chains.jpeg",
  };
  return { images: [fallbackByCategory[slugLower] ?? "/categorys/Ring.jpeg"], warnings };
}

export function hydrateBulkProductRows(
  parsedRows: ParsedCsvRow[],
  options: {
    categories: CategoryRef[];
    rates: GoldRatesInput;
    existingBySku: Map<string, Record<string, unknown>>;
    fillFromExistingDb?: boolean;
  },
): HydratedBulkProductRow[] {
  const { categories, rates, existingBySku, fillFromExistingDb = true } = options;
  const seenSkus = new Set<string>();

  return parsedRows.map(({ rowNumber, raw }) => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const rawSku = (raw.sku ?? "")
      .trim()
      .toUpperCase()
      .replace(/[\s_]+/g, "-");
    const dbRaw = rawSku ? existingBySku.get(rawSku) : undefined;
    const dbCatObj =
      dbRaw && dbRaw.category && typeof dbRaw.category === "object"
        ? (dbRaw.category as Record<string, unknown>)
        : null;

    const matchedDbProduct = dbRaw
      ? {
          id: String(dbRaw._id ?? ""),
          name: String(dbRaw.name ?? ""),
          sku: String(dbRaw.sku ?? rawSku),
          categoryName: dbCatObj ? String(dbCatObj.name ?? "") : undefined,
          metalLabel: typeof dbRaw.metalLabel === "string" ? dbRaw.metalLabel : undefined,
          price:
            dbRaw.price && typeof dbRaw.price === "object"
              ? Math.round(Number((dbRaw.price as Record<string, unknown>).total ?? dbRaw.sellingPrice ?? 0))
              : Number(dbRaw.sellingPrice ?? 0) || undefined,
          grossWeight: dbRaw.grossWeight != null ? Number(dbRaw.grossWeight) : undefined,
          netWeight: dbRaw.netWeight != null ? Number(dbRaw.netWeight) : undefined,
          stockQty: dbRaw.stockQty != null ? Number(dbRaw.stockQty) : undefined,
          image: Array.isArray(dbRaw.images) && dbRaw.images[0] ? String(dbRaw.images[0]) : undefined,
          raw: dbRaw,
        }
      : undefined;

    const dbFallback = fillFromExistingDb ? dbRaw : undefined;
    const pickStr = (csvVal: string | undefined, dbKey: string, fallback = ""): string => {
      if (csvVal && csvVal.trim()) return csvVal.trim();
      const fromDb = dbFallback?.[dbKey];
      return typeof fromDb === "string" && fromDb.trim() ? fromDb.trim() : fallback;
    };

    const name = pickStr(raw.name, "name");
    const brand = pickStr(raw.brand, "brand", "Dhammawat Jewellers");
    const productType = pickStr(raw.productType, "productType");
    const collectionName = pickStr(raw.collectionName, "collectionName");
    const occasion = pickStr(raw.occasion, "occasion");
    const sizeOrLength = pickStr(raw.sizeOrLength, "sizeOrLength", "Standard");

    const catInput =
      raw.category?.trim() ||
      (dbCatObj ? String(dbCatObj.slug ?? dbCatObj.name ?? dbCatObj._id ?? "") : "") ||
      (categories[0]?.slug ?? "");
    const resolvedCat = resolveCategory(catInput, categories);
    if (!resolvedCat) {
      errors.push(`Unknown category "${raw.category || catInput || "empty"}".`);
    }

    const metalRawInput =
      raw.metalLabel?.trim() ||
      raw.metalType?.trim() ||
      (typeof dbFallback?.metalLabel === "string" ? dbFallback.metalLabel : "") ||
      (typeof dbFallback?.metalType === "string" ? dbFallback.metalType : "22K Yellow Gold");

    const inferredMetalType =
      raw.metalType && ["gold", "silver", "platinum"].includes(raw.metalType.trim().toLowerCase())
        ? (raw.metalType.trim().toLowerCase() as "gold" | "silver" | "platinum")
        : inferMetalTypeForBackend(metalRawInput);

    const purityRaw =
      raw.purity?.trim().toUpperCase() ||
      (typeof dbFallback?.purity === "string" ? dbFallback.purity.toUpperCase() : "") ||
      inferPurityMarkForBackend(
        metalRawInput,
        inferredMetalType === "silver" ? 92.5 : inferredMetalType === "platinum" ? 95 : 91.6,
      );

    const parsedPurityPct = parseNumberOrNull(raw.purityPercentage);
    const purityPercentage =
      parsedPurityPct != null && parsedPurityPct > 0 && parsedPurityPct <= 100
        ? parsedPurityPct
        : PURITY_MAP[purityRaw] ??
          (typeof dbFallback?.purityPercentage === "number" ? dbFallback.purityPercentage : 91.6);

    const goldColour =
      pickStr(raw.goldColour, "goldColour") ||
      (inferredMetalType === "silver"
        ? "Silver"
        : inferredMetalType === "platinum"
          ? "Platinum"
          : metalRawInput.toLowerCase().includes("rose")
            ? "Rose Gold"
            : metalRawInput.toLowerCase().includes("white")
              ? "White Gold"
              : "Yellow Gold");

    const metalLabel =
      raw.metalLabel?.trim() ||
      (typeof dbFallback?.metalLabel === "string" && !raw.metalType && !raw.purity
        ? dbFallback.metalLabel
        : `${purityRaw} ${goldColour}`);

    const diamondWeightCarat = sanitizeWeightFloat(
      parseNumberOrNull(raw.diamondWeightCarat) ??
        (dbFallback?.diamondDetails && typeof dbFallback.diamondDetails === "object"
          ? Number((dbFallback.diamondDetails as Record<string, unknown>).weightCarat ?? 0)
          : 0),
    );
    const gemstoneWeightCarat = sanitizeWeightFloat(
      parseNumberOrNull(raw.gemstoneWeightCarat) ??
        (dbFallback?.gemstoneDetails && typeof dbFallback.gemstoneDetails === "object"
          ? Number((dbFallback.gemstoneDetails as Record<string, unknown>).weightCarat ?? 0)
          : 0),
    );

    const csvNet = parseNumberOrNull(raw.netWeight);
    const csvGross = parseNumberOrNull(raw.grossWeight);
    const dbNet = typeof dbFallback?.netWeight === "number" ? dbFallback.netWeight : 0;
    const dbGross = typeof dbFallback?.grossWeight === "number" ? dbFallback.grossWeight : 0;

    let netWeight = sanitizeWeightFloat(csvNet ?? (dbNet > 0 ? dbNet : csvGross ?? 0));
    let grossWeight = sanitizeWeightFloat(csvGross ?? (dbGross > 0 ? dbGross : 0));
    if (grossWeight <= 0 && netWeight > 0) {
      grossWeight = round3(netWeight + (diamondWeightCarat + gemstoneWeightCarat) * 0.2);
    }
    if (netWeight <= 0 && grossWeight > 0) {
      netWeight = grossWeight;
    }

    const dbMaking =
      dbFallback?.makingCharge && typeof dbFallback.makingCharge === "object"
        ? (dbFallback.makingCharge as Record<string, unknown>)
        : null;
    const makingChargeType = raw.makingChargeType
      ? normalizeMakingType(raw.makingChargeType)
      : dbMaking?.type === "fixed" || dbMaking?.type === "per_gram" || dbMaking?.type === "percentage"
        ? dbMaking.type
        : "percentage";
    const makingChargeValue =
      parseNumberOrNull(raw.makingChargeValue) ?? (dbMaking?.value != null ? Number(dbMaking.value) : 12);

    const gstRate = parseNumberOrNull(raw.gstRate) ?? (typeof dbFallback?.gstRate === "number" ? dbFallback.gstRate : 3);
    const stockQty = Math.max(
      0,
      Math.round(
        parseNumberOrNull(raw.stockQty) ??
          (matchedDbProduct?.stockQty != null ? matchedDbProduct.stockQty : 1),
      ),
    );
    const reorderLevel = Math.max(
      0,
      Math.round(
        parseNumberOrNull(raw.reorderLevel) ??
          (typeof dbFallback?.reorderLevel === "number" ? dbFallback.reorderLevel : 3),
      ),
    );

    const sellingPriceRaw = parseNumberOrNull(raw.sellingPrice);
    const compareAtPriceRaw = parseNumberOrNull(raw.compareAtPrice);
    const stoneChargesInput = parseNumberOrNull(raw.stoneCharges);

    const diamondType = raw.diamondType?.trim() || "Natural";
    const diamondQuality = raw.diamondQuality?.trim() || "FG-SI";
    const diamondCut = raw.diamondCut?.trim() || "Excellent";
    const diamondShapeCut = raw.diamondShapeCut?.trim() || "Round Brilliant";
    const diamondClarity = raw.diamondClarity?.trim() || "SI";
    const diamondColour = raw.diamondColour?.trim() || "FG";
    const diamondStoneCount = Math.max(0, Math.round(parseNumberOrNull(raw.diamondStoneCount) ?? 0));

    const gemstoneName = raw.gemstoneName?.trim() || "";
    const gemstoneType = raw.gemstoneType?.trim() || "Natural";
    const gemstoneRate = Math.max(0, parseNumberOrNull(raw.gemstoneRate) ?? 18000);

    const primaryRate =
      inferredMetalType === "gold"
        ? getRateForPurity(purityRaw, purityPercentage, rates)
        : rates.otherMetals?.find((m) => m.category === inferredMetalType)?.rate ?? 95;

    const components: MetalComponent[] = [];
    if (netWeight > 0) {
      components.push({
        id: `bulk-mc-metal-${rowNumber}`,
        materialType: inferredMetalType,
        name: metalLabel,
        purity: purityRaw,
        purityPercentage,
        colour: goldColour,
        sizeOrLength,
        grossWeight,
        netWeight,
        weightUnit: "g",
        ratePerUnit: primaryRate,
        price: mulMoney(netWeight, primaryRate),
        useLiveRate: true,
        makingChargeType,
        makingChargeValue,
      });
    }

    let computedStoneCharges = Math.max(0, stoneChargesInput ?? 0);
    if (diamondWeightCarat > 0) {
      const diaRate = rates.otherMetals?.find((m) => m.category === "diamond")?.rate ?? 65000;
      const diaPrice = mulMoney(diamondWeightCarat, diaRate);
      if (stoneChargesInput == null) computedStoneCharges += diaPrice;
      components.push({
        id: `bulk-mc-dia-${rowNumber}`,
        materialType: "diamond",
        name: `${diamondType} ${diamondQuality} Diamonds`.trim(),
        purity: diamondQuality,
        quality: diamondQuality,
        diamondType,
        diamondCut,
        diamondClarity,
        diamondColour,
        shapeCut: diamondShapeCut,
        stoneCount: diamondStoneCount || undefined,
        grossWeight: diamondWeightCarat,
        netWeight: diamondWeightCarat,
        weightUnit: "ct",
        ratePerUnit: diaRate,
        price: diaPrice,
        useLiveRate: true,
      });
    }

    if (gemstoneWeightCarat > 0) {
      const gemPrice = mulMoney(gemstoneWeightCarat, gemstoneRate);
      if (stoneChargesInput == null) computedStoneCharges += gemPrice;
      components.push({
        id: `bulk-mc-gem-${rowNumber}`,
        materialType: "gemstone",
        name: gemstoneName || "Natural Gemstone",
        stoneType: gemstoneType,
        colorStone: gemstoneName || undefined,
        grossWeight: gemstoneWeightCarat,
        netWeight: gemstoneWeightCarat,
        weightUnit: "ct",
        ratePerUnit: gemstoneRate,
        price: gemPrice,
      });
    }

    const costing = calcJewelleryCosting({
      metalLabel,
      purityPercentage,
      grossWeightGrams: grossWeight,
      netWeightGrams: netWeight,
      components,
      makingChargeType: makingChargeType as MakingChargeMode,
      makingChargeValue,
      stoneCharges: computedStoneCharges,
      stoneSettingCharge: 0,
      wastagePercent: 0,
      wastageAmount: 0,
      otherCharges: 0,
      discountAmount: 0,
      gstPercent: gstRate,
      manualSellingPrice: sellingPriceRaw != null && sellingPriceRaw > 0 ? sellingPriceRaw : null,
      mrpPrice: compareAtPriceRaw,
      costPrice: null,
      rates,
    });

    const csvImages = parseList(raw.images, true);
    const dbImages = Array.isArray(dbFallback?.images) ? dbFallback.images.map((item) => String(item)) : [];
    const { images, warnings: imgWarnings } = buildValidImages(
      csvImages.length > 0 ? csvImages : dbImages,
      resolvedCat?.slug ?? catInput,
    );
    warnings.push(...imgWarnings);

    const detailsList = parseList(raw.details);
    const dbDetails = Array.isArray(dbFallback?.details) ? dbFallback.details.map((item) => String(item)) : [];
    const details = detailsList.length ? detailsList : dbDetails.length ? dbDetails : ["BIS Hallmarked"];

    const tagsList = parseList(raw.tags, true);
    const dbTags = Array.isArray(dbFallback?.tags) ? dbTagsArray(dbFallback.tags) : [];
    const tags = (tagsList.length ? tagsList : dbTags).slice(0, 20);

    const bisHallmarked = parseBool(
      raw.bisHallmarked,
      typeof dbFallback?.bisHallmarked === "boolean" ? dbFallback.bisHallmarked : true,
    );
    const isNewArrival = parseBool(
      raw.isNewArrival,
      typeof dbFallback?.isNewArrival === "boolean" ? dbFallback.isNewArrival : false,
    );
    const isBestseller = parseBool(
      raw.isBestseller,
      typeof dbFallback?.isBestseller === "boolean" ? dbFallback.isBestseller : false,
    );
    const isFeatured = parseBool(
      raw.isFeatured,
      typeof dbFallback?.isFeatured === "boolean" ? dbFallback.isFeatured : false,
    );
    const isActive = parseBool(
      raw.status,
      typeof dbFallback?.isActive === "boolean" ? dbFallback.isActive : true,
    );

    const description =
      pickStr(raw.description, "description") ||
      `Handcrafted ${metalLabel} ${name || "jewellery"} by ${brand}.`;

    const huid = pickStr(raw.huid, "huid").toUpperCase();
    const barcode = pickStr(raw.barcode, "barcode") || rawSku;
    const slug = raw.slug?.trim().toLowerCase() || undefined;
    const finish = pickStr(raw.finish, "finish", "High Polish");

    // Validation aligned with BackEnd product.validation.js
    if (!rawSku || !/^[A-Z0-9-]{2,40}$/.test(rawSku)) {
      errors.push("Valid SKU required (2–40 chars, letters/numbers/hyphens).");
    } else if (seenSkus.has(rawSku)) {
      errors.push(`Duplicate SKU "${rawSku}" appears multiple times in this CSV.`);
    } else {
      seenSkus.add(rawSku);
    }

    if (!name || name.length < 2) {
      errors.push("Product name must be at least 2 characters.");
    }
    if (netWeight <= 0) {
      errors.push("Net weight (g) must be greater than 0.");
    }
    if (grossWeight <= 0) {
      errors.push("Gross weight (g) must be greater than 0.");
    } else if (netWeight > grossWeight) {
      errors.push("Net weight cannot exceed gross weight.");
    }
    if (makingChargeType === "percentage" && makingChargeValue > 100) {
      errors.push("Percentage making charge cannot exceed 100%.");
    }
    if (makingChargeValue < 0) {
      errors.push("Making charge cannot be negative.");
    }

    if (matchedDbProduct) {
      warnings.push(`SKU "${rawSku}" already exists in MongoDB (${matchedDbProduct.name}).`);
    }

    return {
      rowNumber,
      selected: errors.length === 0,
      sku: rawSku,
      barcode,
      name,
      slug,
      brand,
      productType,
      categoryInput: raw.category?.trim() ?? "",
      categoryId: resolvedCat?._id ?? "",
      categoryName: resolvedCat?.name ?? (raw.category || "Unmatched"),
      collectionName,
      occasion,
      sizeOrLength,
      metalType: inferredMetalType,
      metalLabel,
      goldColour,
      finish,
      purity: purityRaw,
      purityPercentage,
      grossWeight,
      netWeight,
      makingChargeType,
      makingChargeValue,
      stoneCharges: roundRupees(computedStoneCharges),
      sellingPrice: sellingPriceRaw != null && sellingPriceRaw > 0 ? sellingPriceRaw : null,
      compareAtPrice: compareAtPriceRaw != null && compareAtPriceRaw > 0 ? compareAtPriceRaw : null,
      gstRate,
      stockQty,
      reorderLevel,
      huid,
      bisHallmarked,
      description,
      details,
      tags,
      images,
      diamondWeightCarat,
      diamondType,
      diamondQuality,
      diamondCut,
      diamondShapeCut,
      diamondClarity,
      diamondColour,
      diamondStoneCount,
      gemstoneName,
      gemstoneType,
      gemstoneWeightCarat,
      gemstoneRate,
      isNewArrival,
      isBestseller,
      isFeatured,
      isActive,
      estimatedPrice: costing.effectiveSellingPrice,
      metalComponents: components,
      matchedDbProduct,
      errors,
      warnings,
    };
  });
}

function dbTagsArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

export function buildBackendBulkItemPayload(row: HydratedBulkProductRow): Record<string, unknown> {
  const preTaxSellingPrice =
    row.sellingPrice != null && row.sellingPrice > 0
      ? Math.round((row.sellingPrice / (1 + row.gstRate / 100)) * 100) / 100
      : null;

  return {
    name: row.name,
    ...(row.slug ? { slug: row.slug } : {}),
    brand: row.brand || "Dhammawat Jewellers",
    ...(row.productType ? { productType: row.productType } : {}),
    sku: row.sku,
    barcode: row.barcode || row.sku,
    ...(row.bisHallmarked && row.huid ? { huid: row.huid } : {}),
    hallmarkStatus: row.bisHallmarked ? "Verified" : "Unverified",
    category: row.categoryId,
    ...(row.collectionName ? { collectionName: row.collectionName } : {}),
    ...(row.occasion ? { occasion: row.occasion } : {}),
    sizeOrLength: row.sizeOrLength || "Standard",
    description: row.description,
    details: row.details.length ? row.details : ["BIS Hallmarked"],
    tags: row.tags,
    metalType: row.metalType,
    metalLabel: row.metalLabel,
    goldColour: row.goldColour,
    finish: row.finish || "High Polish",
    purity: row.purity,
    purityPercentage: row.purityPercentage,
    grossWeight: row.grossWeight,
    netWeight: row.netWeight,
    stoneWeight: round3((row.diamondWeightCarat + row.gemstoneWeightCarat) * 0.2),
    makingCharge: {
      type: row.makingChargeType,
      value: row.makingChargeValue,
    },
    stoneCharges: row.stoneCharges,
    gstRate: row.gstRate,
    reorderLevel: row.reorderLevel,
    sellingPrice: preTaxSellingPrice,
    compareAtPrice: row.compareAtPrice && row.compareAtPrice > row.estimatedPrice ? row.compareAtPrice : null,
    images: row.images.length ? row.images : ["/categorys/Ring.jpeg"],
    bisHallmarked: row.bisHallmarked,
    ...(row.diamondWeightCarat > 0
      ? {
          diamondDetails: {
            weightCarat: row.diamondWeightCarat,
            type: row.diamondType,
            quality: row.diamondQuality,
            cut: row.diamondCut,
            shapeCut: row.diamondShapeCut,
            clarity: row.diamondClarity,
            colour: row.diamondColour,
            ...(row.diamondStoneCount > 0 ? { stoneCount: row.diamondStoneCount } : {}),
          },
        }
      : {}),
    ...(row.gemstoneWeightCarat > 0
      ? {
          gemstoneDetails: {
            stoneName: row.gemstoneName || "Natural Gemstone",
            stoneType: row.gemstoneType || "Natural",
            weightCarat: row.gemstoneWeightCarat,
            rate: row.gemstoneRate,
            totalPrice: mulMoney(row.gemstoneWeightCarat, row.gemstoneRate),
          },
        }
      : {}),
    metalComponents: row.metalComponents,
    isNewArrival: row.isNewArrival,
    isBestseller: row.isBestseller,
    isFeatured: row.isFeatured,
    isActive: row.isActive,
    trackingType: row.stockQty === 1 ? "piece" : "quantity",
    stockQty: row.stockQty,
  };
}

export function generateSampleProductCsv(): string {
  const headers = [
    "SKU",
    "Name",
    "Category",
    "Metal Label",
    "Purity",
    "Gold Colour",
    "Gross Weight (g)",
    "Net Weight (g)",
    "Making Charge Type",
    "Making Charge Value",
    "Stone Charges",
    "Selling Price",
    "Compare At Price",
    "GST (%)",
    "Stock Qty",
    "Size / Length",
    "Collection",
    "Occasion",
    "HUID",
    "BIS Hallmarked",
    "Diamond Weight (ct)",
    "Diamond Type",
    "Diamond Quality",
    "Diamond Cut",
    "Diamond Clarity",
    "Diamond Colour",
    "Diamond Count",
    "Images",
    "Description",
    "Details",
    "Tags",
    "Status",
    "Is New",
    "Is Bestseller",
  ];

  const sampleRows = [
    [
      "DJ-RNG-901",
      "Aarohi 22K Band Ring",
      "rings",
      "22K Yellow Gold",
      "22K",
      "Yellow Gold",
      "4.15",
      "4.15",
      "percentage",
      "12",
      "0",
      "",
      "",
      "3",
      "2",
      "Indian Size 14",
      "Swarna",
      "Daily Wear",
      "HUID9014A",
      "true",
      "0",
      "",
      "",
      "",
      "",
      "",
      "0",
      "/categorys/Ring.jpeg",
      "Handcrafted 22K yellow gold everyday band ring with smooth comfort-fit polish.",
      "22K BIS 916 Hallmarked|Comfort fit inner band|Lifetime exchange guarantee",
      "22k,gold ring,daily wear",
      "Published",
      "true",
      "false",
    ],
    [
      "DJ-EAR-902",
      "Noor 14K Diamond Studs",
      "earrings",
      "14K Yellow Gold",
      "14K",
      "Yellow Gold",
      "1.82",
      "1.756",
      "percentage",
      "10",
      "",
      "",
      "",
      "3",
      "4",
      "8 mm Stud",
      "Noor",
      "Festive",
      "HUID9028B",
      "true",
      "0.32",
      "Natural",
      "FG-SI",
      "Round Brilliant",
      "SI",
      "FG",
      "14",
      "/categorys/Earrings.jpeg",
      "14KT Yellow Gold Diamond Earrings crafted with sparkling 0.32 CT Round Brilliant-cut diamonds.",
      "14K BIS Hallmarked Gold|0.32 CT Natural FG-SI Diamonds|IGI Certified",
      "14k,diamond,earrings",
      "Published",
      "true",
      "true",
    ],
    [
      "DJ-BRC-903",
      "Kaya 925 Silver Link Bracelet",
      "bracelets",
      "925 Sterling Silver",
      "925",
      "Silver",
      "11.4",
      "11.4",
      "fixed",
      "850",
      "0",
      "",
      "",
      "3",
      "5",
      "17.5 cm",
      "Everyday Silver",
      "Gifting",
      "",
      "false",
      "0",
      "",
      "",
      "",
      "",
      "",
      "0",
      "/categorys/Bracelets.jpeg",
      "Pure 925 sterling silver chain link bracelet with anti-tarnish rhodium polish.",
      "925 Sterling Silver|Rhodium finish|Gift box included",
      "silver,bracelet,gifting",
      "Published",
      "false",
      "true",
    ],
  ];

  const escapeCell = (value: string) => {
    if (/[",\n\r]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  return [headers, ...sampleRows].map((row) => row.map(escapeCell).join(",")).join("\n");
}
