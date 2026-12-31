"use client";

import {
  ApiClientError,
  DASHBOARD_API_BASE_URL,
  DASHBOARD_API_ORIGIN,
  dashboardApiSlice,
  toApiClientError,
} from "@/store/api/dashboardApi";
import {
  type AuthSession,
  type AuthUser,
  readStoredDashboardAuth,
  setAuthSessionState,
} from "@/store/slices/authSlice";
import { dashboardStore, useDashboardSelector } from "@/store/store";

export type { AuthSession, AuthUser };
export { ApiClientError };

export const API_BASE_URL = DASHBOARD_API_BASE_URL;
export const API_ORIGIN = DASHBOARD_API_ORIGIN;

export function getAuthSession(): AuthSession | null {
  const { session, hydrated } = dashboardStore.getState().auth;
  return hydrated ? session : readStoredDashboardAuth();
}

export function setAuthSession(session: AuthSession | null) {
  dashboardStore.dispatch(setAuthSessionState(session));
}

export function useAuthSession(): AuthSession | null {
  return useDashboardSelector((state) => state.auth.session);
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) return `${API_ORIGIN}${url}`;
  return url;
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
};

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, formData, auth = true } = opts;

  if (method === "GET") {
    const res = await dashboardStore.dispatch(
      dashboardApiSlice.endpoints.genericQuery.initiate(
        { url: path, skipAuth: !auth },
        { forceRefetch: true, subscribe: false },
      ),
    );
    if ("error" in res && res.error) {
      throw toApiClientError(res.error);
    }
    return ((res.data as T | undefined) ?? ({} as T));
  }

  const res = await dashboardStore.dispatch(
    dashboardApiSlice.endpoints.genericMutation.initiate({
      url: path,
      method,
      body: formData ?? body,
      skipAuth: !auth,
    }),
  );
  if ("error" in res && res.error) {
    throw toApiClientError(res.error);
  }
  return ((res.data as T | undefined) ?? ({} as T));
}

export const isAuthenticated = () => Boolean(getAuthSession()?.accessToken);

// ── Typed Resource Helpers ──────────────────────────────────────────────────

export const authApi = {
  async login(email: string, password: string) {
    const res = await apiRequest<{
      accessToken?: string;
      user?: AuthUser;
      message?: string;
      data?: { accessToken?: string; user?: AuthUser };
    }>("/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
    const accessToken = res.accessToken ?? res.data?.accessToken ?? "";
    const user = res.user ?? res.data?.user;
    if (accessToken && user) {
      setAuthSession({ accessToken, user });
    }
    return { accessToken, user: user as AuthUser, message: res.message };
  },
  async register(name: string, email: string, password: string, phone?: string) {
    const res = await apiRequest<{ accessToken: string; user: AuthUser }>("/auth/register", {
      method: "POST",
      body: { name, email, password, ...(phone ? { phone } : {}) },
      auth: false,
    });
    setAuthSession({ accessToken: res.accessToken, user: res.user });
    return res;
  },
  async logout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {}
    setAuthSession(null);
  },
  me: () => apiRequest<AuthUser & { user?: AuthUser; data?: AuthUser }>("/auth/me"),
  updateProfile: (data: { name?: string; phone?: string }) =>
    apiRequest<AuthUser & { user?: AuthUser; data?: AuthUser }>("/auth/me", { method: "PATCH", body: data }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest("/auth/change-password", { method: "POST", body: { currentPassword, newPassword } }),
  updatePassword: (email: string, currentPassword: string, newPassword: string) =>
    apiRequest<{ message?: string }>("/auth/update-password", {
      method: "POST",
      body: { email, currentPassword, newPassword },
      auth: false,
    }),
  sendPasswordOtp: (email: string) =>
    apiRequest<{ message?: string; expiresInMinutes?: number; cooldownSeconds?: number }>("/auth/password-otp/send", {
      method: "POST",
      body: { email },
      auth: false,
    }),
  verifyPasswordOtp: (email: string, otp: string) =>
    apiRequest<{ message?: string; verified?: boolean }>("/auth/password-otp/verify", {
      method: "POST",
      body: { email, otp },
      auth: false,
    }),
  resetPasswordWithOtp: (email: string, otp: string, newPassword: string) =>
    apiRequest<{ message?: string; updated?: boolean }>("/auth/password-otp/reset", {
      method: "POST",
      body: { email, otp, newPassword },
      auth: false,
    }),
};

export const usersApi = {
  list: (query = "") => apiRequest<{ items: Record<string, unknown>[]; total: number }>(`/users${query}`),
  create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/users", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/users/${id}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/users/${id}`, { method: "DELETE" }),
};

export const rolesApi = {
  list: () => apiRequest<{ roles?: Record<string, unknown>[]; items?: Record<string, unknown>[]; data?: Record<string, unknown>[] }>("/roles"),
  permissions: () => apiRequest<{ permissions?: string[]; data?: string[] }>("/permissions"),
  create: (body: { name: string; label: string; permissions: string[] }) =>
    apiRequest<Record<string, unknown>>("/roles", { method: "POST", body }),
  update: (id: string, body: { label?: string; permissions?: string[]; sidebarPages?: string[] }) =>
    apiRequest<Record<string, unknown>>(`/roles/${id}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/roles/${id}`, { method: "DELETE" }),
};

export const branchesApi = {
  list: () => apiRequest<{ items?: Record<string, unknown>[]; data?: Record<string, unknown>[] }>("/branches"),
  create: (body: { name: string; code: string; address?: string; phone?: string }) =>
    apiRequest<Record<string, unknown>>("/branches", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/branches/${id}`, { method: "PATCH", body }),
};

export const categoriesApi = {
  list: () => apiRequest<{ items?: Record<string, unknown>[]; data?: Record<string, unknown>[] }>("/categories", { auth: false }),
  create: (body: { name: string; slug: string; description?: string; image?: string; images?: string[]; isActive?: boolean }) =>
    apiRequest<Record<string, unknown>>("/categories", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/categories/${id}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/categories/${id}`, { method: "DELETE" }),
};

export const collectionsApi = {
  list: () => apiRequest<{ items?: Record<string, unknown>[]; data?: Record<string, unknown>[] }>("/collections", { auth: false }),
  create: (body: {
    name: string;
    slug: string;
    description?: string;
    image?: string;
    images?: string[];
    isFeatured?: boolean;
    isActive?: boolean;
  }) => apiRequest<Record<string, unknown>>("/collections", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/collections/${id}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/collections/${id}`, { method: "DELETE" }),
};

export type BulkProductResultItem = {
  index: number;
  sku: string;
  name: string;
  status: "created" | "updated" | "skipped" | "failed";
  id?: string;
  message?: string;
  product?: Record<string, unknown>;
};

export type BulkProductResponse = {
  total: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  results: BulkProductResultItem[];
};

export const productsApi = {
  list: (query = "") => apiRequest<{ items: Record<string, unknown>[]; total: number }>(`/products${query}`),
  get: (id: string) => apiRequest<Record<string, unknown>>(`/products/${encodeURIComponent(id)}`),
  lookup: (code: string) => apiRequest<Record<string, unknown>>(`/products/lookup/${encodeURIComponent(code)}`),
  bulkLookup: (codes: string[]) =>
    apiRequest<{ items: Record<string, unknown>[]; foundCount: number }>("/products/bulk-lookup", {
      method: "POST",
      body: { codes },
    }),
  create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/products", { method: "POST", body }),
  bulkCreate: (body: {
    items: Record<string, unknown>[];
    onDuplicateSku?: "skip" | "update" | "error";
    warehouseId?: string;
  }) => apiRequest<BulkProductResponse>("/products/bulk", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/products/${id}`, { method: "PATCH", body }),
  remove: (id: string, options?: { force?: boolean }) =>
    apiRequest(`/products/${encodeURIComponent(id)}${options?.force ? "?force=true" : ""}`, { method: "DELETE" }),
};

export type AdminReviewItem = {
  _id: string;
  product?: { _id?: string; name?: string; sku?: string; slug?: string; images?: string[] } | string | null;
  reviewerName: string;
  reviewerEmail?: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase?: boolean;
  status: "Approved" | "Pending" | "Hidden";
  adminReply?: string;
  adminRepliedAt?: string | null;
  createdAt: string;
};

export const reviewsApi = {
  list: (query = "") =>
    apiRequest<{
      items: AdminReviewItem[];
      total: number;
      stats?: { total: number; approved: number; pending: number; hidden: number; avgRating: number };
    }>(`/reviews${query}`),
  update: (id: string, body: { status?: "Approved" | "Pending" | "Hidden"; adminReply?: string }) =>
    apiRequest<AdminReviewItem>(`/reviews/${encodeURIComponent(id)}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/reviews/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const metalRatesApi = {
  caratRates: () => apiRequest<Record<string, unknown>>("/metal-rates/carat-rates", { auth: false }),
  setCaratRates: (body: {
    gold24kPer10g: number;
    gold18kPer10g: number;
    gold14kPer10g: number;
    otherMetals?: { id?: string; category: string; name: string; unit: string; rate: number }[];
    city?: string;
  }) => apiRequest<Record<string, unknown>>("/metal-rates/carat-rates", { method: "POST", body }),
  history: () => apiRequest<{ items: Record<string, unknown>[] }>("/metal-rates/history"),
};

export type BannerCta = {
  label: string;
  href: string;
};

export type BannerTextAlign = "left" | "center" | "right";
export type BannerFontStyle = "sans" | "serif" | "display";

export type BannerSlide = {
  id: string;
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  href: string;
  ctas?: BannerCta[];
  showTextOverlay?: boolean;
  textAlign?: BannerTextAlign;
  fontStyle?: BannerFontStyle;
  textColor?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  background: string;
  image?: string;
  mobileImage?: string;
  active: boolean;
};

function parseTextAlign(value: unknown): BannerTextAlign {
  return value === "left" || value === "right" ? value : "center";
}

function parseFontStyle(value: unknown): BannerFontStyle {
  return value === "serif" || value === "display" ? value : "sans";
}

function parseHexColor(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value.trim()) ? value.trim() : fallback;
}

export function mapBannerSlide(raw: Record<string, unknown>, index = 0): BannerSlide {
  const href = String(raw.href ?? "/products");
  const cta = String(raw.cta ?? "Shop now");
  const rawCtas = Array.isArray(raw.ctas)
    ? (raw.ctas as Record<string, unknown>[])
        .filter((c) => c && typeof c.label === "string" && c.label.trim())
        .slice(0, 3)
        .map((c) => ({ label: String(c.label).trim(), href: String(c.href ?? "/products").trim() || "/products" }))
    : [];
  return {
    id: String(raw._id ?? raw.id ?? `banner-${index + 1}`),
    eyebrow: String(raw.eyebrow ?? ""),
    title: String(raw.title ?? `Banner ${index + 1}`),
    text: String(raw.text ?? ""),
    cta: rawCtas[0]?.label ?? cta,
    href: rawCtas[0]?.href ?? href,
    ctas: rawCtas.length > 0 ? rawCtas : cta ? [{ label: cta, href }] : [],
    showTextOverlay: Boolean(raw.showTextOverlay),
    textAlign: parseTextAlign(raw.textAlign),
    fontStyle: parseFontStyle(raw.fontStyle),
    textColor: parseHexColor(raw.textColor, "#FFFFFF"),
    buttonBgColor: parseHexColor(raw.buttonBgColor, "#D4AF37"),
    buttonTextColor: parseHexColor(raw.buttonTextColor, "#0A0A0A"),
    background: String(raw.background ?? "from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]"),
    image: typeof raw.image === "string" && raw.image.trim() ? raw.image.trim() : undefined,
    mobileImage: typeof raw.mobileImage === "string" && raw.mobileImage.trim() ? raw.mobileImage.trim() : undefined,
    active: typeof raw.active === "boolean" ? raw.active : Boolean(raw.isActive ?? true),
  };
}

export const bannersApi = {
  listAll: () => apiRequest<{ items?: Record<string, unknown>[]; slides?: Record<string, unknown>[] }>("/banners/all"),
  listPublic: () => apiRequest<{ items?: Record<string, unknown>[]; slides?: Record<string, unknown>[] }>("/banners", { auth: false }),
  create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/banners", { method: "POST", body }),
  sync: (slides: BannerSlide[], slot: "hero" | "campaign" = "hero") =>
    apiRequest<{ items?: Record<string, unknown>[] }>("/banners", { method: "PUT", body: { slot, slides } }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/banners/${id}`, { method: "PATCH", body }),
  reorder: (ids: string[]) => apiRequest("/banners/reorder", { method: "PUT", body: { ids } }),
  remove: (id: string) => apiRequest(`/banners/${id}`, { method: "DELETE" }),
};

export const offersApi = {
  listPublic: () => apiRequest<{ items?: Record<string, unknown>[] }>("/offers", { auth: false }),
  listAll: () => apiRequest<{ items?: Record<string, unknown>[] }>("/offers/all"),
  create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/offers", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/offers/${encodeURIComponent(id)}`, { method: "PATCH", body }),
  remove: (id: string) => apiRequest(`/offers/${encodeURIComponent(id)}`, { method: "DELETE" }),
  validate: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/offers/validate", { method: "POST", body, auth: false }),
};

export const uploadsApi = {
  list: (folder?: string) =>
    apiRequest<{ items: { url: string; filename: string; folder: string }[] }>(`/uploads${folder ? `?folder=${folder}` : ""}`),
  uploadFile: (file: File, folder: "banners" | "products" | "general" = "general") => {
    const formData = new FormData();
    formData.append("folder", folder);
    formData.append("file", file);
    return apiRequest<{ url: string; filename: string; folder: string }>("/uploads", { method: "POST", formData });
  },
  remove: (folder: string, filename: string) => apiRequest(`/uploads/${folder}/${filename}`, { method: "DELETE" }),
};

export const inventoryApi = {
  listWarehouses: () => apiRequest<{ items?: Record<string, unknown>[]; data?: Record<string, unknown>[] }>("/warehouses"),
  listStock: (query = "") => apiRequest<{ items: Record<string, unknown>[]; total: number }>(`/inventory/stock${query}`),
  listMovements: (query = "") => apiRequest<{ items: Record<string, unknown>[]; total: number }>(`/inventory/movements${query}`),
  stockIn: (body: Record<string, unknown>) => apiRequest("/inventory/stock-in", { method: "POST", body }),
  stockOut: (body: Record<string, unknown>) => apiRequest("/inventory/stock-out", { method: "POST", body }),
  adjust: (body: Record<string, unknown>) => apiRequest("/inventory/adjustments", { method: "POST", body }),
  transfer: (body: Record<string, unknown>) => apiRequest("/inventory/transfers", { method: "POST", body }),
  listRequests: () => apiRequest<{ items: Record<string, unknown>[] }>("/inventory/requests"),
  createRequest: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/inventory/requests", { method: "POST", body }),
  updateRequestStatus: (id: string, status: string) =>
    apiRequest<Record<string, unknown>>(`/inventory/requests/${id}/status`, { method: "PATCH", body: { status } }),
  listAudits: () => apiRequest<{ items: Record<string, unknown>[] }>("/inventory/audits"),
  createAudit: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/inventory/audits", { method: "POST", body }),
  listDamaged: () => apiRequest<{ items: Record<string, unknown>[] }>("/inventory/damaged"),
  createDamaged: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/inventory/damaged", { method: "POST", body }),
  updateDamaged: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/inventory/damaged/${id}`, { method: "PATCH", body }),
};

export const ordersApi = {
  list: (query = "") => apiRequest<{ items: Record<string, unknown>[]; total: number }>(`/orders${query}`),
  get: (id: string) => apiRequest<Record<string, unknown>>(`/orders/${id}`),
  create: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/orders", { method: "POST", body }),
  updateStatus: (
    id: string,
    payload: string | { status: string; paymentStatus?: "Paid" | "Pending" | "Failed" | "Refunded"; note?: string },
  ) =>
    apiRequest<Record<string, unknown>>(`/orders/${id}/status`, {
      method: "PATCH",
      body: typeof payload === "string" ? { status: payload } : payload,
    }),
};

export const procurementApi = {
  listSuppliers: () => apiRequest<{ items: Record<string, unknown>[] }>("/suppliers"),
  createSupplier: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/suppliers", { method: "POST", body }),
  updateSupplier: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/suppliers/${id}`, { method: "PATCH", body }),
  deleteSupplier: (id: string) =>
    apiRequest<Record<string, unknown>>(`/suppliers/${id}`, { method: "DELETE" }),
  listPurchases: (query = "") => apiRequest<{ items: Record<string, unknown>[] }>(`/purchases${query}`),
  createPurchase: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/purchases", { method: "POST", body }),
  updatePurchaseStatus: (id: string, payload: string | { status: string; notes?: string }) =>
    apiRequest<Record<string, unknown>>(`/purchases/${id}/status`, {
      method: "PATCH",
      body: typeof payload === "string" ? { status: payload } : payload,
    }),
};

export const workshopApi = {
  listRepairs: () => apiRequest<{ items: Record<string, unknown>[] }>("/repairs"),
  createRepair: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/repairs", { method: "POST", body }),
  updateRepairStatus: (
    id: string,
    payload: string | { status: string; goldsmith?: string; estimate?: number; notes?: string },
  ) =>
    apiRequest<Record<string, unknown>>(`/repairs/${id}/status`, {
      method: "PATCH",
      body: typeof payload === "string" ? { status: payload } : payload,
    }),
  listExchanges: () => apiRequest<{ items: Record<string, unknown>[] }>("/exchanges"),
  createExchange: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/exchanges", { method: "POST", body }),
  updateExchangeStatus: (
    id: string,
    payload: string | { status: string; evaluatedValue?: number; notes?: string },
  ) =>
    apiRequest<Record<string, unknown>>(`/exchanges/${id}/status`, {
      method: "PATCH",
      body: typeof payload === "string" ? { status: payload } : payload,
    }),
  listCustomRequests: () => apiRequest<{ items: Record<string, unknown>[] }>("/custom-requests"),
  createCustomRequest: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/custom-requests", { method: "POST", body }),
  updateCustomRequestStatus: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/custom-requests/${id}/status`, { method: "PATCH", body }),
};

export const financeApi = {
  listExpenses: (query = "") => apiRequest<{ items: Record<string, unknown>[] }>(`/expenses${query}`),
  createExpense: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/expenses", { method: "POST", body }),
  updateExpenseStatus: (id: string, status: string) =>
    apiRequest<Record<string, unknown>>(`/expenses/${id}/status`, { method: "PATCH", body: { status } }),
  listCashBook: () =>
    apiRequest<{ items: Record<string, unknown>[]; summary?: { cashIn: number; cashOut: number; closingBalance: number } }>(
      "/cash-book",
    ),
  createCashBookEntry: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/cash-book", { method: "POST", body }),
  listBankAccounts: () => apiRequest<{ items: Record<string, unknown>[]; combinedBalance: number }>("/bank-accounts"),
  createBankAccount: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/bank-accounts", { method: "POST", body }),
  listTransactions: (query = "") =>
    apiRequest<{
      items: Record<string, unknown>[];
      summary?: {
        totalInflow: number;
        totalOutflow: number;
        netCashflow: number;
        razorpayTotal?: number;
        cashTotal?: number;
      };
    }>(`/finance/transactions${query}`),
  createTransaction: (body: {
    date?: string;
    party: string;
    paymentMethod: "Razorpay" | "Cash" | "UPI" | "Card" | "Bank";
    channel?: string;
    type: "Sale" | "Advance" | "Cash Receipt" | "Cash Outflow" | "Purchase" | "Expense" | "Refund";
    direction: "in" | "out";
    amount: number;
    status?: "Settled" | "Pending Balance" | "Pending" | "Refunded" | "Failed";
    referenceId?: string;
    receiptImage?: string;
    receiptImages?: string[];
    notes?: string;
  }) => apiRequest<Record<string, unknown>>("/finance/transactions", { method: "POST", body }),
  updateTransaction: (
    id: string,
    body: {
      status?: string;
      notes?: string;
      referenceId?: string;
      receiptImage?: string;
      receiptImages?: string[];
    },
  ) =>
    apiRequest<Record<string, unknown>>(`/finance/transactions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
    }),
  updateTransactionStatus: (id: string, body: { status: string; notes?: string }) =>
    apiRequest<Record<string, unknown>>(`/finance/transactions/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body,
    }),
  deleteTransaction: (id: string) =>
    apiRequest(`/finance/transactions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getPnl: () => apiRequest<Record<string, number>>("/finance/pnl"),
  getOutstanding: () => apiRequest<Record<string, unknown>>("/finance/outstanding"),
  getGstReport: () => apiRequest<Record<string, unknown>>("/finance/gst-report"),
};

export const customerApi = {
  listAddresses: () => apiRequest<{ items: Record<string, unknown>[] }>("/addresses"),
  createAddress: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/addresses", { method: "POST", body }),
  deleteAddress: (id: string) => apiRequest(`/addresses/${id}`, { method: "DELETE" }),
  getWishlist: () => apiRequest<{ items: Record<string, unknown>[] }>("/wishlist"),
  addToWishlist: (productId: string, name?: string) =>
    apiRequest<{ items: Record<string, unknown>[] }>(`/wishlist/${encodeURIComponent(productId)}`, {
      method: "POST",
      body: { name },
    }),
  removeFromWishlist: (productId: string) =>
    apiRequest<{ items: Record<string, unknown>[] }>(`/wishlist/${encodeURIComponent(productId)}`, { method: "DELETE" }),
  listGoldSchemes: () => apiRequest<{ items: Record<string, unknown>[] }>("/gold-schemes"),
  createGoldScheme: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/gold-schemes", { method: "POST", body }),
  payInstallment: (id: string, body: { amount?: number; monthLabel?: string } = {}) =>
    apiRequest<Record<string, unknown>>(`/gold-schemes/${id}/installments`, { method: "POST", body }),
  listTickets: () => apiRequest<{ items: Record<string, unknown>[] }>("/support-tickets"),
  createTicket: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>("/support-tickets", { method: "POST", body }),
  updateTicket: (id: string, body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/support-tickets/${id}`, { method: "PATCH", body }),
};

export const analyticsApi = {
  overview: () => apiRequest<Record<string, unknown>>("/analytics/overview"),
  customers: () => apiRequest<{ items: Record<string, unknown>[] }>("/analytics/customers"),
  salesReport: () => apiRequest<Record<string, unknown>>("/analytics/sales-report"),
};

export const notificationsApi = {
  list: () => apiRequest<{ items: Record<string, unknown>[]; unreadCount?: number }>("/notifications"),
  markAllRead: () => apiRequest("/notifications/read-all", { method: "PATCH" }),
  setRead: (id: string, read: boolean) =>
    apiRequest(`/notifications/${id}/read`, { method: "PATCH", body: { read } }),
};

export type StoreNavSubLink = {
  id?: string;
  label: string;
  href: string;
};

export type StoreNavFeaturedCard = {
  id?: string;
  title: string;
  href: string;
  image: string;
};

export type StoreNavMenuItem = {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
  styles: StoreNavSubLink[];
  curated: StoreNavSubLink[];
  featured: StoreNavFeaturedCard[];
};

export const settingsApi = {
  get: () => apiRequest<Record<string, unknown>>("/settings", { auth: false }),
  update: (body: Record<string, unknown>) => apiRequest<Record<string, unknown>>("/settings", { method: "PATCH", body }),
  getHomePage: () => apiRequest<{ homePage?: unknown }>("/settings/home-page", { auth: false }),
  updateHomePage: (homePage: unknown) =>
    apiRequest<{ homePage?: unknown }>("/settings/home-page", { method: "PUT", body: { homePage } }),
  getNavigation: () => apiRequest<{ items?: StoreNavMenuItem[] | null }>("/settings/navigation", { auth: false }),
  updateNavigation: (items: StoreNavMenuItem[]) =>
    apiRequest<{ items?: StoreNavMenuItem[] }>("/settings/navigation", { method: "PUT", body: { items } }),
  clearCache: async () => {
    const res = await apiRequest<{ clearedKeys: number; clearedAt: string }>("/settings/cache/clear", {
      method: "POST",
    });
    dashboardStore.dispatch(dashboardApiSlice.util.resetApiState());
    if (typeof window !== "undefined" && "caches" in window) {
      try {
        const names = await window.caches.keys();
        await Promise.all(names.map((name) => window.caches.delete(name)));
      } catch {}
    }
    return res;
  },
};

export const paymentsApi = {
  testRazorpay: (body: { keyId?: string; keySecret?: string } = {}) =>
    apiRequest<{ connected: boolean; mode: "live" | "test"; keyId: string }>("/payments/razorpay/test", {
      method: "POST",
      body,
    }),
};

export const auditApi = {
  list: () => apiRequest<{ items: Record<string, unknown>[] }>("/audit-logs"),
};
