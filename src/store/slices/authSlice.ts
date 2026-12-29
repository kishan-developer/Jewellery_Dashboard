import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type AuthUser = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  sidebarPages?: string[] | null;
  role?:
    | {
        _id?: string;
        name: string;
        label?: string;
        permissions?: string[];
        sidebarPages?: string[];
      }
    | string;
  branch?: { _id?: string; name?: string; code?: string } | string | null;
  status?: string;
};

export type AuthSession = {
  accessToken: string;
  user: AuthUser;
};

export const DASHBOARD_AUTH_STORAGE_KEY = "dashboard.backend.auth";

export function readStoredDashboardAuth(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DASHBOARD_AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function writeStoredDashboardAuth(session: AuthSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(DASHBOARD_AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(DASHBOARD_AUTH_STORAGE_KEY);
    }
  } catch {}
}

type DashboardAuthState = {
  session: AuthSession | null;
  hydrated: boolean;
};

const initialState: DashboardAuthState = {
  session: null,
  hydrated: false,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    hydrateAuth(state, action: PayloadAction<AuthSession | null>) {
      state.session = action.payload;
      state.hydrated = true;
    },
    setAuthSessionState(state, action: PayloadAction<AuthSession | null>) {
      state.session = action.payload;
      state.hydrated = true;
      writeStoredDashboardAuth(action.payload);
    },
    clearAuthSessionState(state) {
      state.session = null;
      state.hydrated = true;
      writeStoredDashboardAuth(null);
    },
  },
});

export const { hydrateAuth, setAuthSessionState, clearAuthSessionState } = authSlice.actions;
export const authReducer = authSlice.reducer;
