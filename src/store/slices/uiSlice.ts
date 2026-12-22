import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export const SIDEBAR_STORAGE_KEY = "dashboard.sidebar-collapsed";

export function readStoredSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeStoredSidebarCollapsed(collapsed: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
  } catch {}
}

type UiState = {
  sidebarCollapsed: boolean;
  hydrated: boolean;
};

const initialState: UiState = {
  sidebarCollapsed: false,
  hydrated: false,
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    hydrateUi(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
      state.hydrated = true;
    },
    setSidebarCollapsedState(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
      state.hydrated = true;
      writeStoredSidebarCollapsed(action.payload);
    },
  },
});

export const { hydrateUi, setSidebarCollapsedState } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
