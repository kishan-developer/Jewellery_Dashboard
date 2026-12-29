export const icons = {
  grid: "M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6v-9h-6v9Zm0-16v4h6V4h-6Z",
  users:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6.5 9c.6-3.4 3-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.2a3.5 3.5 0 0 1 0 6.600M18.500 14.800c1.600.800 2.600 2.500 3 5.200",
  user: "M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20c.8-3.5 3.5-5.5 7-5.5s6.2 2 7 5.5",
  gem: "M6.5 4h11L21 9l-9 11L3 9l3.5-5ZM3 9h18",
  box: "M12 3 4 7v10l8 4 8-4V7l-8-4Zm0 9L4 7m8 5 8-5m-8 5v9",
  cart: "M3 4h2.5l2 11h10.5l2-8h-13.500M9.500 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  bag: "M5 8h14l-1 12H6L5 8Zm4 0V6.5a3 3 0 0 1 6 0V8",
  wallet: "M17 4H6a2 2 0 0 0-2 2v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H4m16 6h-4a1.500 1.500 0 0 0 0 3h4",
  sliders: "M4 7h10m4 0h2M4 17h4m4 0h8M14 5v4m-6 6v4",
  chart: "M4 20V4m0 16h16M8 16v-4m4 4V8m4 8v-6",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6",
  coins:
    "M12 8c3.900 0 7-1.100 7-2.500S15.900 3 12 3 5 4.100 5 5.500 8.100 8 12 8Zm-7-2.500v6C5 12.900 8.100 14 12 14s7-1.100 7-2.500v-6m-14 6v6c0 1.400 3.100 2.500 7 2.500s7-1.100 7-2.500v-6",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15L6 16Zm4 4.500h4",
};

export type NavItem = { label: string; href: string; badge?: number };
export type NavGroup = { title: string; icon: keyof typeof icons; items: NavItem[] };
export type Role = { id: string; label: string; access: string; groups: NavGroup[] };

const slugify = (label: string) =>
  label
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const link = (label: string, href = `/${slugify(label)}`, badge?: number): NavItem => ({ label, href, badge });
const group = (title: string, icon: NavGroup["icon"], items: (string | NavItem)[]): NavGroup => ({
  title,
  icon,
  items: items.map((item) => (typeof item === "string" ? link(item) : item)),
});

const dashboard = link("Dashboard", "/");
const notifications = link("Notifications", undefined, 5);
const lowStock = link("Low Stock Alerts", undefined, 3);
const allProducts = link("All Products", "/products");
const allSales = link("All Sales", "/orders");
const customers = link("Customers", "/customers");

const inventory = [
  "Stock Overview",
  "Stock In / Out",
  "Stock Transfers",
  lowStock,
  "Stock Adjustment",
  "Physical Stock Audit",
  "Damaged Jewellery",
];

const finance = [
  "Transactions",
  "Payments",
  "Expenses",
  "Cash Book",
  "Bank Accounts",
  "GST Reports",
  "Profit & Loss",
  "Outstanding Payments",
];

export const roles: Role[] = [
  {
    id: "admin",
    label: "Admin",
    access: "Full access",
    groups: [
      group("Overview", "grid", [dashboard, "Business Analytics", notifications, "Activity Logs"]),
      group("User & Role Management", "users", [
        "All Users",
        customers,
        "Managers",
        "Role & Permissions",
        "Support & Complaints",
      ]),
      group("Jewellery Management", "gem", [
        allProducts,
        "Categories",
        "Collections",
        "Home Page",
        "Home Banners",
        "Website Navigation",
        "Product Attributes",
        "Barcode Management",
        "Product Pricing",
        "Metal Purity",
      ]),
      group("Inventory Management", "box", inventory),
      group("Sales & Purchases", "cart", [
        allSales,
        "Sales Returns",
        "Purchase Orders",
        "Purchase History",
        "Supplier Management",
        "Repair Orders",
        "Exchange Management",
      ]),
      group("Finance & Accounts", "wallet", finance),
      group("Settings", "sliders", [
        "Store Settings",
        "Branch Management",
        "Gold Rate Settings",
        "Invoice Settings",
        "Tax Settings",
        "Notification Settings",
        "Backup & Security",
      ]),
    ],
  },
  {
    id: "manager",
    label: "Manager",
    access: "Operational access",
    groups: [
      group("Overview", "grid", [dashboard, "Daily Sales Overview", notifications]),
      group("Customers & Products", "gem", [
        link("Customer Management", "/customers"),
        link("Jewellery Products", "/products"),
      ]),
      group("Inventory", "box", ["Inventory Overview", "Stock Requests", "Stock Transfers"]),
      group("Sales & Purchases", "cart", [
        link("Sales Orders", "/orders"),
        "Purchase Requests",
        "Supplier Management",
        "Repair Management",
        "Exchange & Returns",
      ]),
      group("Reports", "chart", ["Expense Requests", "Daily Closing Report", "Sales Reports", "Stock Reports"]),
    ],
  },
  {
    id: "customer",
    label: "Customer",
    access: "Customer access",
    groups: [
      group("My Account", "user", ["My Dashboard", "My Profile", "Address Book", "Wishlist"]),
      group("Shopping", "bag", [
        "Browse Jewellery",
        "Gold Jewellery",
        "New Collections",
        "Custom Jewellery Requests",
      ]),
      group("My Orders", "receipt", [
        "My Orders",
        "Order Tracking",
        "Order History",
        "My Invoices",
        "Returns & Exchanges",
        "Payment History",
      ]),
      group("Gold Savings", "coins", ["Gold Saving Scheme", "Monthly Installments", "Payment Schedule", "Scheme History"]),
      group("Help", "bell", [notifications, "Support & Complaints"]),
    ],
  },
];

const builtPages = ["/", "/products", "/orders", "/customers"];

export const plannedModules = [
  ...new Set(roles.flatMap((role) => role.groups.flatMap((section) => section.items.map((item) => item.href)))),
]
  .filter((href) => !builtPages.includes(href))
  .map((href) => {
    const usedBy = roles.flatMap((role) =>
      role.groups
        .filter((section) => section.items.some((item) => item.href === href))
        .map((section) => ({ role: role.label, section: section.title, label: section.items.find((item) => item.href === href)!.label })),
    );
    return { slug: href.slice(1), label: usedBy[0].label, usedBy };
  });

export function normalizeRoleId(roleName?: string | null): string {
  const key = (roleName ?? "").trim().toLowerCase();
  if (key === "admin" || key === "manager" || key === "customer") return key;
  // Non-customer custom staff roles default to manager navigation scope
  return key ? "manager" : "customer";
}

export function getRoleConfig(roleName?: string | null): Role {
  const id = normalizeRoleId(roleName);
  return roles.find((role) => role.id === id) ?? roles[roles.length - 1];
}

export function getRoleHomePath(roleName?: string | null): string {
  const role = getRoleConfig(roleName);
  return role.groups[0]?.items[0]?.href ?? "/";
}

export function parseAdminScopedPath(pathname: string): { adminId: string | null; innerPath: string } {
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname || "/";
  const match = normalized.match(/^\/admin\/([^/]+)(\/.*)?$/);
  if (!match) return { adminId: null, innerPath: normalized };
  return {
    adminId: decodeURIComponent(match[1]),
    innerPath: match[2] && match[2].length > 0 ? match[2] : "/",
  };
}

export function adminScopedHref(href: string, adminId?: string | null): string {
  if (!adminId || !href.startsWith("/") || href.startsWith("/login") || href.startsWith("/admin/")) {
    return href;
  }
  const suffix = href === "/" ? "" : href;
  return `/admin/${encodeURIComponent(adminId)}${suffix}`;
}

export function getScopedHomePath(roleName?: string | null, adminId?: string | null): string {
  return adminScopedHref(getRoleHomePath(roleName), adminId);
}

export function isPathAllowedForRole(roleName: string | null | undefined, pathname: string): boolean {
  const role = getRoleConfig(roleName);
  const { innerPath } = parseAdminScopedPath(pathname);
  const allowedHrefs = new Set(role.groups.flatMap((section) => section.items.map((item) => item.href)));

  if (allowedHrefs.has(innerPath)) return true;
  if (allowedHrefs.has("/products") && (innerPath === "/products/new" || innerPath.startsWith("/products/"))) {
    return true;
  }
  return false;
}
