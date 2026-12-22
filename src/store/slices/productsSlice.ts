import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ManagedProduct } from "@/lib/productStore";

type ProductsState = {
  items: ManagedProduct[];
  hydrated: boolean;
  syncing: boolean;
  error: string | null;
};

const initialState: ProductsState = {
  items: [],
  hydrated: false,
  syncing: false,
  error: null,
};

const productsSlice = createSlice({
  name: "products",
  initialState,
  reducers: {
    hydrateProducts(state, action: PayloadAction<ManagedProduct[]>) {
      state.items = action.payload;
      state.hydrated = true;
    },
    setProductsState(state, action: PayloadAction<ManagedProduct[]>) {
      state.items = action.payload;
      state.hydrated = true;
      state.error = null;
    },
    upsertProductState(state, action: PayloadAction<ManagedProduct>) {
      const idx = state.items.findIndex((item) => item.id === action.payload.id);
      if (idx >= 0) {
        state.items[idx] = action.payload;
      } else {
        state.items.unshift(action.payload);
      }
      state.hydrated = true;
    },
    removeProductState(state, action: PayloadAction<string>) {
      state.items = state.items.filter((item) => item.id !== action.payload);
      state.hydrated = true;
    },
    setProductsSyncing(state, action: PayloadAction<boolean>) {
      state.syncing = action.payload;
    },
    setProductsError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
  },
});

export const {
  hydrateProducts,
  setProductsState,
  upsertProductState,
  removeProductState,
  setProductsSyncing,
  setProductsError,
} = productsSlice.actions;
export const productsReducer = productsSlice.reducer;
