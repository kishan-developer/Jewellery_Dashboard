import { configureStore } from "@reduxjs/toolkit";
import { type TypedUseSelectorHook, useDispatch, useSelector } from "react-redux";
import { dashboardApiSlice } from "./api/dashboardApi";
import { authReducer } from "./slices/authSlice";
import { productsReducer } from "./slices/productsSlice";
import { uiReducer } from "./slices/uiSlice";

export const dashboardStore = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    products: productsReducer,
    [dashboardApiSlice.reducerPath]: dashboardApiSlice.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActionPaths: ["meta.arg.originalArgs.body", "meta.baseQueryMeta"],
      },
    }).concat(dashboardApiSlice.middleware),
});

export type DashboardRootState = ReturnType<typeof dashboardStore.getState>;
export type DashboardDispatch = typeof dashboardStore.dispatch;

export const useDashboardDispatch = () => useDispatch<DashboardDispatch>();
export const useDashboardSelector: TypedUseSelectorHook<DashboardRootState> = useSelector;
