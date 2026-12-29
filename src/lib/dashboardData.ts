import { products } from "@store/lib/products";

export type UserRoleKey = "admin" | "manager" | "customer";

export type UserStatus = "Active" | "Invited" | "Suspended";

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRoleKey;
  branch: string;
  status: UserStatus;
  joinedAt: string;
  lastActive: string;
};

export const branchesData = [
  {
    id: "BR-HQ-01",
    name: "Main Flagship Showroom",
    city: "",
    address: "Showroom 1",
    manager: "Rajesh Verma",
    staffCount: 14,
    vaultItems: 412,
    status: "Open" as const,
  },
  {
    id: "BR-HQ-02",
    name: "North Showroom",
    city: "",
    address: "Showroom 2",
    manager: "Neha Srivastava",
    staffCount: 11,
    vaultItems: 286,
    status: "Open" as const,
  },
  {
    id: "BR-HQ-03",
    name: "Heritage & Workshop",
    city: "",
    address: "Workshop & Atelier",
    manager: "Suresh Rastogi",
    staffCount: 9,
    vaultItems: 194,
    status: "Open" as const,
  },
];

export const roleLabels: Record<UserRoleKey, string> = {
  admin: "Admin",
  manager: "Manager",
  customer: "Customer",
};

export const backendPermissions = [
  "users.read",
  "users.create",
  "users.update",
  "users.delete",
  "roles.read",
  "roles.manage",
  "branches.read",
  "branches.manage",
  "branches.access-all",
  "categories.manage",
  "products.create",
  "products.update",
  "products.delete",
  "products.cost.read",
  "metal-rates.history",
  "metal-rates.manage",
  "warehouses.read",
  "warehouses.manage",
  "inventory.read",
  "inventory.stock-in",
  "inventory.stock-out",
  "inventory.adjust",
  "inventory.transfer",
  "orders.read",
  "orders.manage",
  "banners.manage",
  "uploads.manage",
  "suppliers.read",
  "suppliers.manage",
  "purchases.read",
  "purchases.manage",
  "workshop.read",
  "workshop.manage",
  "finance.read",
  "finance.manage",
  "schemes.manage",
  "support.manage",
  "analytics.read",
  "notifications.read",
  "settings.manage",
  "audit.read",
] as const;

export type PermissionKey = (typeof backendPermissions)[number];

export type RoleDefinition = {
  id: UserRoleKey | string;
  label: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
};

const inventoryPerms: PermissionKey[] = [
  "inventory.read",
  "inventory.stock-in",
  "inventory.stock-out",
  "inventory.adjust",
  "inventory.transfer",
];

export const initialRoleDefinitions: RoleDefinition[] = [
  {
    id: "admin",
    label: "Admin",
    description: "Unrestricted access across all branches, rates, finance, and users.",
    isSystem: true,
    permissions: ["*"],
  },
  {
    id: "manager",
    label: "Manager",
    description: "Branch operations, catalogue updates, inventory control, and showroom reports.",
    isSystem: true,
    permissions: [
      "users.read",
      "branches.read",
      "categories.manage",
      "products.create",
      "products.update",
      "products.cost.read",
      "metal-rates.history",
      "warehouses.read",
      ...inventoryPerms,
    ],
  },
  {
    id: "customer",
    label: "Customer",
    description: "Online storefront orders, invoices, wishlist, and gold saving schemes.",
    isSystem: true,
    permissions: [],
  },
];

export const initialUsers: ManagedUser[] = [
  {
    id: "USR-101",
    name: "Kishan Dhammawat",
    email: "kishan@dhammawatjewellers.in",
    phone: "",
    role: "admin",
    branch: "All Branches",
    status: "Active",
    joinedAt: "2024-01-10",
    lastActive: "2 mins ago",
  },
  {
    id: "USR-102",
    name: "Rajesh Verma",
    email: "rajesh.verma@dhammawatjewellers.in",
    phone: "",
    role: "manager",
    branch: "Main Flagship Showroom",
    status: "Active",
    joinedAt: "2024-03-14",
    lastActive: "14 mins ago",
  },
  {
    id: "USR-103",
    name: "Neha Srivastava",
    email: "neha.srivastava@dhammawatjewellers.in",
    phone: "",
    role: "manager",
    branch: "North Showroom",
    status: "Active",
    joinedAt: "2024-05-02",
    lastActive: "38 mins ago",
  },
  {
    id: "USR-104",
    name: "Suresh Rastogi",
    email: "suresh.rastogi@dhammawatjewellers.in",
    phone: "",
    role: "manager",
    branch: "Heritage & Workshop",
    status: "Active",
    joinedAt: "2024-02-18",
    lastActive: "1 hr ago",
  },
  {
    id: "USR-105",
    name: "Deepak Soni",
    email: "deepak.soni@dhammawatjewellers.in",
    phone: "",
    role: "manager",
    branch: "Main Flagship Showroom",
    status: "Invited",
    joinedAt: "2026-11-28",
    lastActive: "Pending invite",
  },
  {
    id: "USR-106",
    name: "Aarav Shah",
    email: "aarav.shah@example.com",
    phone: "+91 98201 44512",
    role: "customer",
    branch: "Online Store",
    status: "Active",
    joinedAt: "2025-11-18",
    lastActive: "Today",
  },
  {
    id: "USR-107",
    name: "Diya Patel",
    email: "diya.patel@example.com",
    phone: "+91 98250 77821",
    role: "customer",
    branch: "Online Store",
    status: "Active",
    joinedAt: "2026-01-09",
    lastActive: "Yesterday",
  },
  {
    id: "USR-108",
    name: "Ananya Iyer",
    email: "ananya.iyer@example.com",
    phone: "+91 98401 33490",
    role: "customer",
    branch: "Online Store",
    status: "Active",
    joinedAt: "2026-03-22",
    lastActive: "2 days ago",
  },
  {
    id: "USR-109",
    name: "Manoj Yadav",
    email: "manoj.y@dhammawatjewellers.in",
    phone: "",
    role: "manager",
    branch: "Heritage & Workshop",
    status: "Suspended",
    joinedAt: "2024-04-12",
    lastActive: "12 days ago",
  },
];

export const metalRatesData = {
  city: "",
  gold24kPer10g: 126600,
  gold22kPer10g: 116050,
  gold18kPer10g: 94950,
  silverPerKg: 156400,
  updatedAt: "Today, 10:30 AM IST",
  history: [
    { date: "2026-12-01", gold24k: 126600, gold22k: 116050, gold18k: 94950, silverKg: 156400, updatedBy: "Kishan Dhammawat" },
    { date: "2026-11-30", gold24k: 125900, gold22k: 115408, gold18k: 94425, silverKg: 155200, updatedBy: "Kishan Dhammawat" },
    { date: "2026-11-29", gold24k: 125450, gold22k: 114995, gold18k: 94088, silverKg: 154600, updatedBy: "Rajesh Verma" },
    { date: "2026-11-28", gold24k: 126100, gold22k: 115590, gold18k: 94575, silverKg: 155900, updatedBy: "Kishan Dhammawat" },
    { date: "2026-11-27", gold24k: 124800, gold22k: 114400, gold18k: 93600, silverKg: 153800, updatedBy: "Kishan Dhammawat" },
  ],
};

export type StockRecord = {
  sku: string;
  barcode: string;
  productName: string;
  category: string;
  metal: string;
  netWeightGrams: number;
  branch: string;
  warehouse: string;
  quantity: number;
  reorderLevel: number;
  unitPrice: number;
};

export const stockRecords: StockRecord[] = products.map((product, index) => {
  const branches = ["Main Flagship Showroom", "North Showroom", "Heritage & Workshop"];
  const quantities = [6, 2, 4, 8, 1, 3, 12, 5, 2, 1, 4, 7];
  const weights = [5.2, 3.6, 6.1, 4.4, 12.5, 9.2, 1.9, 3.1, 7.6, 15.2, 8.1, 4.0];
  return {
    sku: `DJ-${product.category.slice(0, 3).toUpperCase()}-${String(101 + index)}`,
    barcode: `8904561${String(10020 + index * 17)}`,
    productName: product.name,
    category: product.category,
    metal: product.metal,
    netWeightGrams: weights[index] ?? 5.0,
    branch: branches[index % branches.length],
    warehouse: index % 3 === 2 ? "Workshop Vault" : index % 2 === 0 ? "Main Vault" : "Showroom Display",
    quantity: quantities[index] ?? 4,
    reorderLevel: 3,
    unitPrice: product.price,
  };
});

export const stockMovements = [
  { id: "MOV-409", date: "2026-12-01", sku: "DJ-RIN-101", item: "Aria Classic Gold Band", type: "Stock Out", qty: -1, branch: "Main Flagship Showroom", actor: "Ritika Tiwari", note: "POS Bill #INV-2084" },
  { id: "MOV-408", date: "2026-12-01", sku: "DJ-EAR-109", item: "Noor Gold Jhumka Earrings", type: "Transfer", qty: 2, branch: "Workshop → Main Showroom", actor: "Shweta Pandey", note: "Bridal display replenishment" },
  { id: "MOV-407", date: "2026-11-30", sku: "DJ-NEC-106", item: "Meera Layered Gold Chain", type: "Stock In", qty: 4, branch: "North Showroom", actor: "Vikram Malhotra", note: "PO-882 received & hallmarked" },
  { id: "MOV-406", date: "2026-11-30", sku: "DJ-BRA-110", item: "Eterna Gold Link Bracelet", type: "Adjustment", qty: -1, branch: "Main Flagship Showroom", actor: "Shweta Pandey", note: "Sent to workshop for clasp polish" },
  { id: "MOV-405", date: "2026-11-29", sku: "DJ-EAR-107", item: "Stella Gold Ball Studs", type: "Stock In", qty: 8, branch: "Main Flagship Showroom", actor: "Vikram Malhotra", note: "Weekly stud batch" },
];

export const stockTransfers = [
  { id: "TRF-204", date: "2026-12-01", from: "Heritage & Workshop", to: "Main Flagship Showroom", items: 4, weightGrams: 34.8, status: "In Transit", initiatedBy: "Shweta Pandey" },
  { id: "TRF-203", date: "2026-11-29", from: "Main Flagship Showroom", to: "North Showroom", items: 6, weightGrams: 51.2, status: "Received", initiatedBy: "Rajesh Verma" },
  { id: "TRF-202", date: "2026-11-26", from: "North Showroom", to: "Heritage & Workshop", items: 2, weightGrams: 18.4, status: "Received", initiatedBy: "Neha Srivastava" },
];

export const suppliersData = [
  { id: "SUP-01", name: "Kashi Bullion & Refiners", city: "Varanasi", specialty: "24K BIS Gold Bars", activeOrders: 2, balance: 420000, rating: 4.9 },
  { id: "SUP-02", name: "Jaipur Kundan & Filigree Works", city: "Jaipur", specialty: "Handcrafted 22K Rings & Jhumkas", activeOrders: 1, balance: 185000, rating: 4.8 },
  { id: "SUP-03", name: "Zaveri Heritage Chains Pvt Ltd", city: "Mumbai", specialty: "Italian & Layered Gold Chains", activeOrders: 3, balance: 640000, rating: 4.7 },
  { id: "SUP-04", name: "Swarna Hallmarking & Silver House", city: "", specialty: "999 Silver & HUID Hallmarking", activeOrders: 1, balance: 92000, rating: 4.9 },
];

export const purchaseOrdersData = [
  { id: "PO-884", date: "2026-12-01", supplier: "Kashi Bullion & Refiners", metal: "24K Gold Bar (250g)", amount: 3165000, status: "Approved" },
  { id: "PO-883", date: "2026-11-29", supplier: "Jaipur Kundan & Filigree Works", metal: "22K Filigree Jhumkas (12 pcs)", amount: 684000, status: "In Transit" },
  { id: "PO-882", date: "2026-11-27", supplier: "Zaveri Heritage Chains Pvt Ltd", metal: "22K Layered Chains (8 pcs)", amount: 540000, status: "Received" },
  { id: "PO-881", date: "2026-11-24", supplier: "Awadh Hallmarking & Silver House", metal: "999 Silver Coins & Bars (5kg)", amount: 782000, status: "Received" },
];

export const repairOrdersData = [
  { id: "REP-311", customer: "Ananya Iyer", item: "22K Gold Bangle — Hinge Repair", goldsmith: "Ustad Imran Ali", dueDate: "2026-12-03", estimate: 1800, status: "In Workshop" },
  { id: "REP-310", customer: "Rohan Gupta", item: "Filigree Ring — Resizing (Size 14 → 16)", goldsmith: "Hariom Swarnkar", dueDate: "2026-12-02", estimate: 2400, status: "Ready for Pickup" },
  { id: "REP-309", customer: "Pooja Agarwal", item: "Heirloom Necklace — Clasp Replacement", goldsmith: "Ustad Imran Ali", dueDate: "2026-12-05", estimate: 3200, status: "Received" },
  { id: "REP-308", customer: "Tara Kapoor", item: "Gold Jhumkas — Rhodium & Polish", goldsmith: "Hariom Swarnkar", dueDate: "2026-11-30", estimate: 950, status: "Delivered" },
];

export const exchangeRequestsData = [
  { id: "EXC-118", date: "2026-12-01", customer: "Kabir Singh", oldGold: "14.2g 22K Old Chain", evaluatedValue: 162400, newOrder: "Heirloom Gold Bead Necklace", status: "Assay Verified" },
  { id: "EXC-117", date: "2026-11-29", customer: "Meera Nair", oldGold: "8.5g 18K Bangles", evaluatedValue: 79800, newOrder: "Kiara Twist Bangle", status: "Completed" },
  { id: "EXC-116", date: "2026-11-27", customer: "Vivaan Joshi", oldGold: "5.0g 22K Ring", evaluatedValue: 57200, newOrder: "Aria Classic Gold Band", status: "Completed" },
];

export const transactionsData = [
  { id: "TXN-9041", date: "2026-12-01", party: "Aarav Shah", channel: "UPI · HDFC", type: "Sale", amount: 74900, status: "Settled" },
  { id: "TXN-9040", date: "2026-12-01", party: "Kashi Bullion & Refiners", channel: "RTGS · SBI", type: "Purchase", amount: -1580000, status: "Settled" },
  { id: "TXN-9039", date: "2026-11-30", party: "Diya Patel", channel: "Card · ICICI POS", type: "Sale", amount: 118000, status: "Settled" },
  { id: "TXN-9038", date: "2026-11-30", party: "BIS Hallmarking Centre", channel: "NEFT · HDFC", type: "Expense", amount: -14500, status: "Settled" },
  { id: "TXN-9037", date: "2026-11-29", party: "Kabir Singh", channel: "Cash · Showroom", type: "Advance", amount: 45000, status: "Pending Balance" },
  { id: "TXN-9036", date: "2026-11-29", party: "Showroom Security & Insurance", channel: "Auto-Debit", type: "Expense", amount: -38000, status: "Settled" },
];

export const bankAccountsData = [
  { id: "BNK-01", bank: "HDFC Bank", account: "•••• 8821", branch: "Main Branch", type: "Current Account", balance: 4860000 },
  { id: "BNK-02", bank: "State Bank of India", account: "•••• 3109", branch: "Bullion Branch", type: "Bullion Settlement", balance: 7320000 },
  { id: "BNK-03", bank: "ICICI Bank", account: "•••• 5472", branch: "POS Branch", type: "POS & Online Gateway", balance: 1945000 },
];

export const notificationsData = [
  { id: "NTF-1", title: "Low stock alert: Heirloom Gold Bead Necklace", detail: "Only 1 piece left in Main Vault (reorder level: 3).", time: "12 mins ago", category: "Inventory", unread: true },
  { id: "NTF-2", title: "24K Gold Rate updated to ₹1,26,600 /10g", detail: "Updated by Kishan Dhammawat across all branches.", time: "1 hr ago", category: "Rates", unread: true },
  { id: "NTF-3", title: "New Order #INV-2084 settled", detail: "₹74,900 received via UPI at Main Showroom.", time: "2 hrs ago", category: "Sales", unread: true },
  { id: "NTF-4", title: "Inter-branch transfer TRF-204 dispatched", detail: "4 pieces (34.8g) moving from Workshop to Main Showroom.", time: "3 hrs ago", category: "Inventory", unread: true },
  { id: "NTF-5", title: "Repair order REP-310 ready for pickup", detail: "Resized filigree ring passed quality check by Hariom Swarnkar.", time: "5 hrs ago", category: "Workshop", unread: true },
  { id: "NTF-6", title: "Monthly GSTR-1 draft compiled", detail: "November GST summary ready for Prakash Mishra's review.", time: "Yesterday", category: "Finance", unread: false },
];

export const auditLogsData = [
  { id: "AUD-712", timestamp: "2026-12-01 14:42", actor: "Kishan Dhammawat", role: "Admin", action: "metal-rates.create", target: "24K Gold → ₹1,26,600/10g", ip: "103.24.118.42" },
  { id: "AUD-711", timestamp: "2026-12-01 13:18", actor: "Rajesh Verma", role: "Manager", action: "inventory.transfer", target: "TRF-204 (4 pcs · 34.8g)", ip: "103.24.118.42" },
  { id: "AUD-710", timestamp: "2026-12-01 11:55", actor: "Neha Srivastava", role: "Manager", action: "products.update", target: "Noor Gold Jhumka Earrings", ip: "103.24.118.42" },
  { id: "AUD-709", timestamp: "2026-11-30 18:10", actor: "Suresh Rastogi", role: "Manager", action: "inventory.adjust", target: "DJ-BRA-110 (-1 · Clasp polish)", ip: "103.24.118.42" },
  { id: "AUD-708", timestamp: "2026-11-30 16:04", actor: "Kishan Dhammawat", role: "Admin", action: "users.create", target: "Deepak Soni (Manager)", ip: "103.24.118.42" },
  { id: "AUD-707", timestamp: "2026-11-29 15:22", actor: "Kishan Dhammawat", role: "Admin", action: "audit.read", target: "Exported Nov GST ledger", ip: "103.24.118.45" },
];

export const goldSchemeData = {
  planName: "Swarna Samriddhi 11+1 Gold Plan",
  enrollmentId: "GSS-LKO-2094",
  monthlyAmount: 10000,
  paidInstallments: 7,
  totalInstallments: 11,
  bonusAmount: 10000,
  accumulatedGrams22k: 6.18,
  nextDueDate: "2026-12-10",
  maturityDate: "2027-04-10",
  installments: [
    { month: "May 2026", date: "2026-05-10", amount: 10000, rate22k: 110200, grams: 0.91, status: "Paid" as const },
    { month: "Jun 2026", date: "2026-06-10", amount: 10000, rate22k: 111400, grams: 0.90, status: "Paid" as const },
    { month: "Jul 2026", date: "2026-07-10", amount: 10000, rate22k: 112600, grams: 0.89, status: "Paid" as const },
    { month: "Aug 2026", date: "2026-08-10", amount: 10000, rate22k: 113100, grams: 0.88, status: "Paid" as const },
    { month: "Sep 2026", date: "2026-09-10", amount: 10000, rate22k: 114000, grams: 0.88, status: "Paid" as const },
    { month: "Oct 2026", date: "2026-10-10", amount: 10000, rate22k: 115200, grams: 0.87, status: "Paid" as const },
    { month: "Nov 2026", date: "2026-11-10", amount: 10000, rate22k: 116050, grams: 0.86, status: "Paid" as const },
    { month: "Dec 2026", date: "2026-12-10", amount: 10000, rate22k: 116050, grams: 0, status: "Upcoming" as const },
  ],
};
