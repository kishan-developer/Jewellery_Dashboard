"use client";

import { useEffect, useState } from "react";
import { settingsApi } from "@/lib/apiClient";
import { site } from "@store/lib/site";

export type LiveStoreSettings = {
  brandName: string;
  tagline: string;
  email: string;
  phone: string;
  whatsapp: string;
  city: string;
  address: string;
  hours: string;
  gmbMapUrl: string;
  gmbEmbedUrl: string;
  gstin: string;
  stateCode: string;
  bisRegistration: string;
  invoicePrefix: string;
  defaultGoldGstPercent: number;
  makingGstPercent: number;
  lowStockThreshold: number;
};

export const DEFAULT_DASHBOARD_STORE_SETTINGS: LiveStoreSettings = {
  brandName: site.name,
  tagline: site.description,
  email: site.email,
  phone: site.phone,
  whatsapp: site.whatsapp,
  city: site.city,
  address: site.address,
  hours: site.hours,
  gmbMapUrl: site.gmbMapUrl,
  gmbEmbedUrl: site.gmbEmbedUrl,
  gstin: "09AAACD4120F1Z5",
  stateCode: "09",
  bisRegistration: "HM/C-81904421",
  invoicePrefix: "DJ-LKO-",
  defaultGoldGstPercent: 3,
  makingGstPercent: 5,
  lowStockThreshold: 3,
};

let currentSettings: LiveStoreSettings = DEFAULT_DASHBOARD_STORE_SETTINGS;
let fetchedOnce = false;
let inflight: Promise<LiveStoreSettings> | null = null;
const listeners = new Set<(next: LiveStoreSettings) => void>();

export function normalizeStoreSettings(
  raw: Record<string, unknown> | null | undefined,
  prev: LiveStoreSettings = currentSettings,
): LiveStoreSettings {
  if (!raw || typeof raw !== "object") return prev;
  return {
    brandName: String(raw.brandName || prev.brandName),
    tagline: String(raw.tagline || prev.tagline),
    email: String(raw.email || prev.email),
    phone: String(raw.phone || prev.phone),
    whatsapp: String(raw.whatsapp || prev.whatsapp),
    city: String(raw.city || prev.city),
    address: String(raw.address || prev.address),
    hours: String(raw.hours || prev.hours),
    gmbMapUrl: String(raw.gmbMapUrl || prev.gmbMapUrl),
    gmbEmbedUrl: String(raw.gmbEmbedUrl || prev.gmbEmbedUrl),
    gstin: String(raw.gstin || prev.gstin),
    stateCode: String(raw.stateCode || prev.stateCode),
    bisRegistration: String(raw.bisRegistration || prev.bisRegistration),
    invoicePrefix: String(raw.invoicePrefix || prev.invoicePrefix),
    defaultGoldGstPercent: Number(raw.defaultGoldGstPercent ?? prev.defaultGoldGstPercent),
    makingGstPercent: Number(raw.makingGstPercent ?? prev.makingGstPercent),
    lowStockThreshold: Number(raw.lowStockThreshold ?? prev.lowStockThreshold),
  };
}

export function publishStoreSettings(raw: Record<string, unknown> | null | undefined) {
  currentSettings = normalizeStoreSettings(raw, currentSettings);
  fetchedOnce = true;
  listeners.forEach((cb) => cb(currentSettings));
}

export function refreshStoreSettings(): Promise<LiveStoreSettings> {
  if (!inflight) {
    inflight = settingsApi
      .get()
      .then((res) => {
        publishStoreSettings(res);
        return currentSettings;
      })
      .catch(() => currentSettings)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useStoreSettings(): LiveStoreSettings {
  const [settings, setSettings] = useState<LiveStoreSettings>(currentSettings);

  useEffect(() => {
    listeners.add(setSettings);
    if (!fetchedOnce) {
      void refreshStoreSettings();
    } else {
      Promise.resolve().then(() => setSettings(currentSettings));
    }
    return () => {
      listeners.delete(setSettings);
    };
  }, []);

  return settings;
}
