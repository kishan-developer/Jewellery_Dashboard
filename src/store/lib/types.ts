export type CategorySlug =
  | "rings"
  | "necklaces"
  | "earrings"
  | "bracelets"
  | "pendants"
  | "bangles"
  | "mangalsutra"
  | "chains"
  | (string & {});

export type Category = {
  id?: string;
  slug: CategorySlug;
  name: string;
  tagline: string;
  image: string;
  images?: string[];
};

export type StoreProductVariant = {
  id: string;
  title: string;
  options: Record<string, string>;
  metal?: string;
  metalColour?: string;
  purityPercentage?: number;
  sizeOrLength?: string;
  netWeightGrams?: number;
  sku?: string;
  huid?: string;
  image?: string;
  price: number;
  compareAtPrice?: number;
  stockQty?: number;
  available?: boolean;
};

export type MaterialComponentType =
  | "gold"
  | "diamond"
  | "silver"
  | "platinum"
  | "gemstone"
  | "custom";

export type MakingChargeMode = "percentage" | "fixed" | "per_gram" | "per_component";

export type MetalComponent = {
  id: string;
  materialType: MaterialComponentType;
  name: string;
  customMaterialName?: string;
  purity?: string;
  purityPercentage?: number;
  colour?: string;
  sizeOrLength?: string;
  grossWeight: number;
  netWeight: number;
  weightUnit: "g" | "ct";
  ratePerUnit?: number;
  price: number;
  originalPrice?: number;
  isManualPriceOverride?: boolean;
  useLiveRate?: boolean;
  makingChargeType?: "percentage" | "fixed" | "per_gram";
  makingChargeValue?: number;
  quality?: string;
  diamondType?: string;
  diamondCut?: string;
  diamondClarity?: string;
  diamondColour?: string;
  shapeCut?: string;
  stoneCount?: number;
  colorStone?: string;
  stoneType?: string;
  certificate?: string;
  certificateNo?: string;
  finish?: string;
  notes?: string;
};

export type ProductCertification = {
  agency?: string;
  certificateNo?: string;
  certificateUrl?: string;
};

export type ProductDiamondDetails = {
  weightCarat?: number;
  quality?: string;
  type?: string;
  colorStone?: string;
  shapeCut?: string;
  cut?: string;
  clarity?: string;
  colour?: string;
  stoneCount?: number;
};

export type ProductGemstoneDetails = {
  stoneName?: string;
  stoneType?: string;
  stoneColour?: string;
  shape?: string;
  weightCarat?: number;
  quantity?: number;
  rate?: number;
  totalPrice?: number;
};

export type ProductAdditionalCharges = {
  stoneSetting?: number;
  wastagePercent?: number;
  wastageAmount?: number;
  otherCharges?: number;
  discount?: number;
};

export type ProductAdvancedAttribute = {
  key: string;
  value: string;
};

export type ProductPriceBreakdown = {
  ratePerGram?: number;
  metalValue: number;
  makingCharges: number;
  stoneCharges: number;
  taxableAmount: number;
  gstRate: number;
  gst: number;
  total: number;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  brand?: string;
  sku?: string;
  huid?: string;
  collectionName?: string;
  occasion?: string;
  sizeOrLength?: string;
  productType?: string;
  designer?: string;
  category: CategorySlug;
  categoryName?: string;
  image?: string;
  images?: string[];
  videos?: string[];
  price: number;
  compareAtPrice?: number;
  priceBreakdown?: ProductPriceBreakdown;
  metal: string;
  goldColour?: string;
  finish?: string;
  hallmarkStatus?: string;
  bisHallmarked?: boolean;
  carat?: 24 | 22 | 18 | 14;
  grossWeightGrams?: number;
  weightGrams?: number;
  makingChargeType?: MakingChargeMode;
  makingChargeValue?: number;
  makingChargePercent?: number;
  stoneCharges?: number;
  gstPercent?: number;
  description: string;
  details: string[];
  rating: number;
  reviewCount: number;
  isNew?: boolean;
  isBestseller?: boolean;
  hasFixedPrice?: boolean;
  certification?: ProductCertification;
  diamondDetails?: ProductDiamondDetails;
  gemstoneDetails?: ProductGemstoneDetails;
  additionalCharges?: ProductAdditionalCharges;
  advancedAttributes?: ProductAdvancedAttribute[];
  metalComponents?: MetalComponent[];
  variants?: StoreProductVariant[];
};

export type CartItem = {
  productId: string;
  quantity: number;
};
