export const categoryHref = (slug: string) => `/products?category=${slug}`;

export const collectionLinks: MegaMenuLink[] = [];

export const priceRanges = [
  { label: "Under ₹30,000", href: "/products?max=30000" },
  { label: "₹30,000 – ₹60,000", href: "/products?min=30000&max=60000" },
  { label: "₹60,000 – ₹1,00,000", href: "/products?min=60000&max=100000" },
  { label: "Above ₹1,00,000", href: "/products?min=100000" },
];

export type MegaMenuLink = {
  label: string;
  href: string;
};

export type MegaMenuCard = {
  title: string;
  href: string;
  image: string;
};

export type MegaMenuItem = {
  id: string;
  label: string;
  href: string;
  enabled?: boolean;
  styles: MegaMenuLink[];
  curated: MegaMenuLink[];
  featured: MegaMenuCard[];
};

export const navLinks: MegaMenuLink[] = [{ label: "All Jewellery", href: "/products" }];

export const megaMenuItems: MegaMenuItem[] = [
  {
    id: "rings",
    label: "Rings",
    href: categoryHref("rings"),
    styles: [
      { label: "All Rings", href: categoryHref("rings") },
      { label: "Classic Bands", href: "/products?category=rings&q=Band" },
      { label: "Braided Rings", href: "/products?category=rings&q=Braided" },
      { label: "Filigree Rings", href: "/products?category=rings&q=Filigree" },
      { label: "22K Gold Rings", href: "/products?category=rings&q=22K" },
      { label: "18K Rose Gold", href: "/products?category=rings&q=Rose%20Gold" },
    ],
    curated: [
      { label: "Under ₹30,000", href: "/products?category=rings&max=30000" },
      { label: "₹30,000 – ₹60,000", href: "/products?category=rings&min=30000&max=60000" },
      { label: "Above ₹60,000", href: "/products?category=rings&min=60000" },
    ],
    featured: [
      { title: "Aria Gold Band", href: "/products/aria-classic-gold-band", image: "/categorys/Ring.jpeg" },
      { title: "Rosa Filigree", href: "/products/rosa-filigree-gold-ring", image: "/Banners/Banner_1.jpeg" },
    ],
  },
  {
    id: "necklaces",
    label: "Necklaces",
    href: categoryHref("necklaces"),
    styles: [
      { label: "All Necklaces", href: categoryHref("necklaces") },
      { label: "Coin Pendants", href: "/products?category=necklaces&q=Pendant" },
      { label: "Gold Chains", href: "/products?category=necklaces&q=Chain" },
      { label: "Bead Necklaces", href: "/products?category=necklaces&q=Bead" },
      { label: "Layered Chains", href: "/products?category=necklaces&q=Layered" },
      { label: "22K Gold", href: "/products?category=necklaces&q=22K" },
    ],
    curated: [
      { label: "Under ₹60,000", href: "/products?category=necklaces&max=60000" },
      { label: "Heirloom Gold", href: "/products?category=necklaces&min=60000" },
    ],
    featured: [
      { title: "Celeste Pendant", href: "/products/celeste-gold-coin-pendant", image: "/categorys/Necklaces.jpeg" },
      { title: "Meera Layered Chain", href: "/products/meera-layered-gold-chain", image: "/Banners/Banner_3.jpeg" },
    ],
  },
  {
    id: "earrings",
    label: "Earrings",
    href: categoryHref("earrings"),
    styles: [
      { label: "All Earrings", href: categoryHref("earrings") },
      { label: "Studs", href: "/products?category=earrings&q=Studs" },
      { label: "Hoops", href: "/products?category=earrings&q=Hoops" },
      { label: "Jhumkas", href: "/products?category=earrings&q=Jhumka" },
      { label: "22K Gold Earrings", href: "/products?category=earrings&q=22K" },
      { label: "18K Gold Earrings", href: "/products?category=earrings&q=18K" },
    ],
    curated: [
      { label: "Under ₹30,000", href: "/products?category=earrings&max=30000" },
      { label: "Festive Drops", href: "/products?category=earrings&min=30000" },
    ],
    featured: [
      { title: "Noor Jhumkas", href: "/products/noor-gold-jhumka-earrings", image: "/categorys/Earrings_3.jpeg" },
      { title: "Ivy Gold Hoops", href: "/products/ivy-gold-hoops", image: "/categorys/Earrings_2_2.jpeg" },
    ],
  },
  {
    id: "bracelets",
    label: "Bracelets",
    href: categoryHref("bracelets"),
    styles: [
      { label: "All Bracelets", href: categoryHref("bracelets") },
      { label: "Link Bracelets", href: "/products?category=bracelets&q=Link" },
      { label: "Twist Bangles", href: "/products?category=bracelets&q=Bangle" },
      { label: "Charm Bracelets", href: "/products?category=bracelets&q=Charm" },
      { label: "22K Gold", href: "/products?category=bracelets&q=22K" },
      { label: "18K Rose Gold", href: "/products?category=bracelets&q=Rose%20Gold" },
    ],
    curated: [
      { label: "Under ₹60,000", href: "/products?category=bracelets&max=60000" },
      { label: "Statement Gold", href: "/products?category=bracelets&min=60000" },
    ],
    featured: [
      { title: "Kiara Twist Bangle", href: "/products/kiara-twist-bangle", image: "/categorys/Bracelets.jpeg" },
      { title: "Eterna Link", href: "/products/eterna-gold-link-bracelet", image: "/Banners/Banner_1.jpeg" },
    ],
  },
  {
    id: "pendants",
    label: "Pendants",
    href: categoryHref("pendants"),
    styles: [
      { label: "All Pendants", href: categoryHref("pendants") },
      { label: "Solitaire Pendants", href: "/products?category=pendants&q=Solitaire" },
      { label: "Coin Pendants", href: "/products?q=Coin" },
    ],
    curated: [{ label: "Under ₹60,000", href: "/products?category=pendants&max=60000" }],
    featured: [
      { title: "Diya Solitaire Pendant", href: "/products/diya-solitaire-gold-pendant", image: "/P2.jpeg" },
      { title: "Celeste Gold Pendant", href: "/products/celeste-gold-coin-pendant", image: "/categorys/Necklaces.jpeg" },
    ],
  },
  {
    id: "bangles",
    label: "Bangles",
    href: categoryHref("bangles"),
    styles: [
      { label: "All Bangles", href: categoryHref("bangles") },
      { label: "Heritage Kadas", href: "/products?category=bangles&q=Kada" },
      { label: "Twist Bangles", href: "/products?q=Bangle" },
    ],
    curated: [{ label: "22K Gold Bangles", href: "/products?category=bangles&q=22K" }],
    featured: [
      { title: "Rajwadi Gold Kada", href: "/products/rajwadi-gold-kada-bangle", image: "/Signature_Collections_4.jpeg" },
      { title: "Kiara Twist Bangle", href: "/products/kiara-twist-bangle", image: "/categorys/Bracelets.jpeg" },
    ],
  },
  {
    id: "mangalsutra",
    label: "Mangalsutra",
    href: categoryHref("mangalsutra"),
    styles: [
      { label: "All Mangalsutras", href: categoryHref("mangalsutra") },
      { label: "Minimal Mangalsutra", href: "/products?category=mangalsutra&q=Minimal" },
    ],
    curated: [{ label: "22K Mangalsutras", href: "/products?category=mangalsutra&q=22K" }],
    featured: [
      { title: "Ananya Mangalsutra", href: "/products/ananya-minimal-gold-mangalsutra", image: "/Signature_Collections_3.jpeg" },
      { title: "Heirloom Necklaces", href: categoryHref("necklaces"), image: "/C_4.jpeg" },
    ],
  },
  {
    id: "chains",
    label: "Chains",
    href: categoryHref("chains"),
    styles: [
      { label: "All Chains", href: categoryHref("chains") },
      { label: "Box Link Chains", href: "/products?category=chains&q=Box" },
      { label: "Layered Chains", href: "/products?q=Layered" },
    ],
    curated: [
      { label: "22K Gold Chains", href: "/products?category=chains&q=22K" },
      { label: "Everyday Chains", href: "/products?category=chains" },
    ],
    featured: [
      { title: "Arjun Box Link Chain", href: "/products/arjun-box-link-gold-chain", image: "/C_2.jpeg" },
      { title: "Meera Layered Chain", href: "/products/meera-layered-gold-chain", image: "/categorys/Necklaces.jpeg" },
    ],
  },
];

export const popularSearches = [
  "Gold",
  "Rose Gold",
  "22K Gold",
  "18K Gold",
  "Gold Band",
  "Filigree",
  "Hoops",
  "Studs",
  "Jhumka",
  "Pendant",
  "Gold Chain",
  "Bangle",
  "Mangalsutra",
  "Link Bracelet",
  "Charm Bracelet",
].map((term) => ({ label: term, href: `/products?q=${encodeURIComponent(term)}` }));
