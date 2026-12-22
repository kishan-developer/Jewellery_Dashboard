"use client";

import { setSidebarCollapsedState } from "@/store/slices/uiSlice";
import { dashboardStore, useDashboardSelector } from "@/store/store";
import { useAuthSession } from "./apiClient";
import { getRoleConfig, type Role } from "./navigation";

export function getAuthRoleName(role?: { name?: string } | string | null): string | null {
  if (!role) return null;
  if (typeof role === "string") return role;
  return role.name || null;
}

export const useRole = (): Role => {
  const auth = useAuthSession();
  return getRoleConfig(getAuthRoleName(auth?.user.role));
};

export const useSidebarCollapsed = () =>
  useDashboardSelector((state) => state.ui.sidebarCollapsed);

export const setSidebarCollapsed = (collapsed: boolean) => {
  dashboardStore.dispatch(setSidebarCollapsedState(collapsed));
};
