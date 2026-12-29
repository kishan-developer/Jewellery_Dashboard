import {
  type BaseQueryFn,
  createApi,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import {
  type AuthSession,
  type AuthUser,
  clearAuthSessionState,
  readStoredDashboardAuth,
  setAuthSessionState,
} from "../slices/authSlice";

export const DASHBOARD_API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.dhammawatjewellers.com/api/v1"
).replace(/\/$/, "");
export const DASHBOARD_API_ORIGIN = DASHBOARD_API_BASE_URL.replace(/\/api\/v1$/, "");

export class ApiClientError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type DashboardBaseArgs = FetchArgs & { skipAuth?: boolean };

const rawBaseQuery = fetchBaseQuery({
  baseUrl: DASHBOARD_API_BASE_URL,
  credentials: "include",
  cache: "no-store",
});

let refreshPromise: Promise<string | null> | null = null;

function getEffectiveSession(api: { getState: () => unknown }): AuthSession | null {
  const state = api.getState() as {
    auth?: { session: AuthSession | null; hydrated?: boolean };
  };
  if (state.auth?.hydrated) {
    return state.auth.session;
  }
  return state.auth?.session ?? readStoredDashboardAuth();
}

const baseQueryWithReauth: BaseQueryFn<string | DashboardBaseArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions,
) => {
  const argObj: DashboardBaseArgs = typeof args === "string" ? { url: args } : { ...args };
  const initialSession = getEffectiveSession(api);
  const token = initialSession?.accessToken;

  const prepare = (bearer?: string): FetchArgs => {
    const headers = new Headers(argObj.headers as HeadersInit | undefined);
    if (!argObj.skipAuth && bearer) {
      headers.set("Authorization", `Bearer ${bearer}`);
    }
    return { ...argObj, headers };
  };

  let result = await rawBaseQuery(prepare(token), api, extraOptions);

  if (result.error?.status === 401 && !argObj.skipAuth && token) {
    if (!refreshPromise) {
      refreshPromise = (async () => {
        try {
          const refreshRes = await rawBaseQuery(
            { url: "/auth/refresh", method: "POST" },
            api,
            extraOptions,
          );
          if (refreshRes.error || !refreshRes.data) {
            api.dispatch(clearAuthSessionState());
            return null;
          }
          const body = refreshRes.data as { accessToken?: string; user?: AuthUser };
          if (!body.accessToken) {
            api.dispatch(clearAuthSessionState());
            return null;
          }
          const currentUser = getEffectiveSession(api)?.user;
          const nextUser = body.user ?? currentUser;
          if (nextUser) {
            api.dispatch(setAuthSessionState({ accessToken: body.accessToken, user: nextUser }));
          }
          return body.accessToken;
        } catch {
          api.dispatch(clearAuthSessionState());
          return null;
        } finally {
          refreshPromise = null;
        }
      })();
    }

    const freshToken = await refreshPromise;
    if (freshToken) {
      result = await rawBaseQuery(prepare(freshToken), api, extraOptions);
    }
  }

  return result;
};

export function toApiClientError(err: unknown, fallback = "Request failed"): ApiClientError {
  if (err instanceof ApiClientError) return err;
  if (!err || typeof err !== "object") return new ApiClientError(500, fallback);
  const fetchErr = err as {
    status?: number | string;
    data?: { message?: string; error?: { message?: string; code?: string } };
  };
  const status = typeof fetchErr.status === "number" ? fetchErr.status : 500;
  const message =
    fetchErr.data?.error?.message ||
    fetchErr.data?.message ||
    (typeof fetchErr.status === "number" ? `Request failed (${fetchErr.status})` : fallback);
  return new ApiClientError(status, message, fetchErr.data?.error?.code);
}

export const dashboardApiSlice = createApi({
  reducerPath: "dashboardApi",
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    "Auth",
    "Products",
    "Categories",
    "Orders",
    "MetalRates",
    "Banners",
    "Users",
    "Roles",
    "Branches",
    "Inventory",
    "Analytics",
    "Generic",
  ],
  endpoints: (builder) => ({
    // Generic query & mutation used by apiRequest adapter so all calls flow through RTK Query
    genericQuery: builder.query<unknown, { url: string; skipAuth?: boolean }>({
      query: ({ url, skipAuth }) => ({ url, skipAuth }),
      providesTags: ["Generic"],
    }),
    genericMutation: builder.mutation<
      unknown,
      { url: string; method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; skipAuth?: boolean }
    >({
      query: ({ url, method, body, skipAuth }) => ({
        url,
        method,
        body,
        skipAuth,
      }),
      invalidatesTags: ["Generic"],
    }),

    // Typed core endpoints & React hooks for Dashboard modules
    getProducts: builder.query<{ items: Record<string, unknown>[]; total: number }, string | void>({
      query: (query = "") => `/products${query}`,
      providesTags: ["Products"],
    }),
    getProductById: builder.query<Record<string, unknown>, string>({
      query: (id) => `/products/${encodeURIComponent(id)}`,
      providesTags: (_res, _err, id) => [{ type: "Products", id }],
    }),
    getCategories: builder.query<
      { items?: Record<string, unknown>[]; data?: Record<string, unknown>[] },
      void
    >({
      query: () => ({ url: "/categories", skipAuth: true }),
      providesTags: ["Categories"],
    }),
    getOrders: builder.query<{ items: Record<string, unknown>[]; total: number }, string | void>({
      query: (query = "") => `/orders${query}`,
      providesTags: ["Orders"],
    }),
    getCaratRates: builder.query<Record<string, unknown>, void>({
      query: () => ({ url: "/metal-rates/carat-rates", skipAuth: true }),
      providesTags: ["MetalRates"],
    }),
    getMetalRateHistory: builder.query<{ items: Record<string, unknown>[] }, void>({
      query: () => "/metal-rates/history",
      providesTags: ["MetalRates"],
    }),
    getBanners: builder.query<
      { items?: Record<string, unknown>[]; slides?: Record<string, unknown>[] },
      void
    >({
      query: () => "/banners/all",
      providesTags: ["Banners"],
    }),
    getAnalyticsOverview: builder.query<Record<string, unknown>, void>({
      query: () => "/analytics/overview",
      providesTags: ["Analytics"],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductByIdQuery,
  useGetCategoriesQuery,
  useGetOrdersQuery,
  useGetCaratRatesQuery,
  useGetMetalRateHistoryQuery,
  useGetBannersQuery,
  useGetAnalyticsOverviewQuery,
} = dashboardApiSlice;
