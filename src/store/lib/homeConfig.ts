import rawDefaultHomeConfig from "../data/home-sections.json";

export type HomeSectionId =
  | "hero"
  | "quick_links"
  | "shop_by_category"
  | "promos"
  | "featured_collections"
  | "bestsellers"
  | "shop_by_price"
  | "new_arrivals"
  | "bridal_collections"
  | "campaign_banners"
  | "testimonials"
  | "view_all_cta"
  | "advantages"
  | "faqs";

export type HomeSectionMeta = {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
};

export type HomePromoCard = {
  id: string;
  eyebrow: string;
  title: string;
  href: string;
  background: string;
  image?: string;
  enabled?: boolean;
};

export type HomeCollectionCard = {
  id: string;
  name: string;
  tagline: string;
  href: string;
  image: string;
  productSlugs: string[];
};

export type HomeProductRowConfig = {
  title: string;
  subtitle: string;
  href: string;
  limit: number;
  bannerImage?: string;
};

export type HomePriceBand = {
  label: string;
  href: string;
};

export type HomeCampaignSlide = {
  id: string;
  href: string;
  image: string;
  mobileImage?: string;
  alt: string;
};

export type HomeTestimonialItem = {
  id: string;
  name: string;
  location: string;
  quote: string;
  productSlug: string;
  rating: number;
  video: string | null;
  poster: string | null;
  background: string;
};

export type HomeAdvantageItem = {
  title: string;
  text: string;
  image?: string;
};

export type HomeFaqItem = {
  question: string;
  answer: string;
};

export type HomePageConfig = {
  sections: HomeSectionMeta[];
  shopByCategory: {
    title: string;
    subtitle: string;
    columns: 2 | 3 | 4;
  };
  promos: HomePromoCard[];
  featuredCollections: {
    eyebrow: string;
    title: string;
    items: HomeCollectionCard[];
  };
  bestsellers: HomeProductRowConfig;
  shopByPrice: {
    title: string;
    subtitle: string;
    backgroundImage?: string;
    items: HomePriceBand[];
  };
  newArrivals: HomeProductRowConfig;
  bridalCollections: {
    eyebrow: string;
    title: string;
    items: HomeCollectionCard[];
  };
  campaignBanners: HomeCampaignSlide[];
  testimonials: {
    title: string;
    subtitle: string;
    items: HomeTestimonialItem[];
  };
  viewAllCta: {
    eyebrow: string;
    title: string;
    description: string;
    ctaLabel: string;
    href: string;
    backgroundImage: string;
    mobileBackgroundImage?: string;
    showcaseImages?: string[];
  };
  advantages: {
    title: string;
    items: HomeAdvantageItem[];
  };
  faqs: {
    title: string;
    subtitle: string;
    items: HomeFaqItem[];
  };
};

export const defaultHomePageConfig = rawDefaultHomeConfig as HomePageConfig;

export function normalizeHomeConfig(raw?: unknown): HomePageConfig {
  if (!raw || typeof raw !== "object") return defaultHomePageConfig;
  const obj = raw as Partial<HomePageConfig>;

  const defaultSections = defaultHomePageConfig.sections;
  const rawSections = Array.isArray(obj.sections) ? obj.sections : [];
  const validIds = new Set(defaultSections.map((s) => s.id));
  const seen = new Set<HomeSectionId>();
  const mergedSections: HomeSectionMeta[] = [];

  for (const s of rawSections) {
    if (s && validIds.has(s.id) && !seen.has(s.id)) {
      const def = defaultSections.find((d) => d.id === s.id)!;
      mergedSections.push({
        id: s.id,
        label: typeof s.label === "string" && s.label.trim() ? s.label : def.label,
        enabled: s.enabled !== false,
      });
      seen.add(s.id);
    }
  }
  for (const def of defaultSections) {
    if (!seen.has(def.id)) mergedSections.push({ ...def });
  }

  return {
    sections: mergedSections,
    shopByCategory: {
      ...defaultHomePageConfig.shopByCategory,
      ...(obj.shopByCategory ?? {}),
    },
    promos: Array.isArray(obj.promos) ? obj.promos : defaultHomePageConfig.promos,
    featuredCollections: {
      ...defaultHomePageConfig.featuredCollections,
      ...(obj.featuredCollections ?? {}),
      items: Array.isArray(obj.featuredCollections?.items)
        ? obj.featuredCollections.items
        : defaultHomePageConfig.featuredCollections.items,
    },
    bestsellers: {
      ...defaultHomePageConfig.bestsellers,
      ...(obj.bestsellers ?? {}),
    },
    shopByPrice: {
      ...defaultHomePageConfig.shopByPrice,
      ...(obj.shopByPrice ?? {}),
      items: Array.isArray(obj.shopByPrice?.items)
        ? obj.shopByPrice.items
        : defaultHomePageConfig.shopByPrice.items,
    },
    newArrivals: {
      ...defaultHomePageConfig.newArrivals,
      ...(obj.newArrivals ?? {}),
    },
    bridalCollections: {
      ...defaultHomePageConfig.bridalCollections,
      ...(obj.bridalCollections ?? {}),
      items: Array.isArray(obj.bridalCollections?.items)
        ? obj.bridalCollections.items
        : defaultHomePageConfig.bridalCollections.items,
    },
    campaignBanners: Array.isArray(obj.campaignBanners)
      ? obj.campaignBanners
      : defaultHomePageConfig.campaignBanners,
    testimonials: {
      ...defaultHomePageConfig.testimonials,
      ...(obj.testimonials ?? {}),
      items: Array.isArray(obj.testimonials?.items)
        ? obj.testimonials.items
        : defaultHomePageConfig.testimonials.items,
    },
    viewAllCta: {
      ...defaultHomePageConfig.viewAllCta,
      ...(obj.viewAllCta ?? {}),
    },
    advantages: {
      ...defaultHomePageConfig.advantages,
      ...(obj.advantages ?? {}),
      items: Array.isArray(obj.advantages?.items)
        ? obj.advantages.items
        : defaultHomePageConfig.advantages.items,
    },
    faqs: {
      ...defaultHomePageConfig.faqs,
      ...(obj.faqs ?? {}),
      items: Array.isArray(obj.faqs?.items)
        ? obj.faqs.items
        : defaultHomePageConfig.faqs.items,
    },
  };
}
