"use client";

import { type ReactNode, useEffect } from "react";
import { Provider } from "react-redux";
import {
  MANAGED_PRODUCTS_STORAGE_KEY,
  readStoredManagedProducts,
} from "@/lib/productStore";
import {
  DASHBOARD_AUTH_STORAGE_KEY,
  hydrateAuth,
  readStoredDashboardAuth,
} from "./slices/authSlice";
import { hydrateProducts } from "./slices/productsSlice";
import {
  hydrateUi,
  readStoredSidebarCollapsed,
  SIDEBAR_STORAGE_KEY,
} from "./slices/uiSlice";
import { dashboardStore } from "./store";

export function StoreProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    dashboardStore.dispatch(hydrateAuth(readStoredDashboardAuth()));
    dashboardStore.dispatch(hydrateUi(readStoredSidebarCollapsed()));
    dashboardStore.dispatch(hydrateProducts(readStoredManagedProducts()));

    const onStorage = (event: StorageEvent) => {
      if (event.key === DASHBOARD_AUTH_STORAGE_KEY) {
        dashboardStore.dispatch(hydrateAuth(readStoredDashboardAuth()));
      } else if (event.key === SIDEBAR_STORAGE_KEY) {
        dashboardStore.dispatch(hydrateUi(readStoredSidebarCollapsed()));
      } else if (event.key === MANAGED_PRODUCTS_STORAGE_KEY) {
        dashboardStore.dispatch(hydrateProducts(readStoredManagedProducts()));
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return <Provider store={dashboardStore}>{children}</Provider>;
}
