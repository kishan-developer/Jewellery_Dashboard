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
  gstin: "",
  stateCode: "",
  bisRegistration: "",
  invoicePrefix: "DJ-",
  defaultGoldGstPercent: 3,
  makingGstPercent: 5,
  lowStockThreshold: 3,
};

let currentSettings: LiveStoreSettings = DEFAULT_DASHBOARD_STORE_SETTINGS;
let fetchedOnce = false;
let inflight: Promise<LiveStoreSettings> | null = null;
const listeners = new Set<(next: LiveStoreSettings) => void>();

function pickStr(val: unknown, fallback: string): string {
  return typeof val === "string" ? val : fallback;
}

export function normalizeStoreSettings(
  raw: Record<string, unknown> | null | undefined,
  prev: LiveStoreSettings = currentSettings,
): LiveStoreSettings {
  if (!raw || typeof raw !== "object") return prev;
  return {
    brandName: pickStr(raw.brandName, prev.brandName) || site.name,
    tagline: pickStr(raw.tagline, prev.tagline),
    email: pickStr(raw.email, prev.email),
    phone: pickStr(raw.phone, prev.phone),
    whatsapp: pickStr(raw.whatsapp, prev.whatsapp),
    city: pickStr(raw.city, prev.city),
    address: pickStr(raw.address, prev.address),
    hours: pickStr(raw.hours, prev.hours),
    gmbMapUrl: pickStr(raw.gmbMapUrl, prev.gmbMapUrl),
    gmbEmbedUrl: pickStr(raw.gmbEmbedUrl, prev.gmbEmbedUrl),
    gstin: pickStr(raw.gstin, prev.gstin),
    stateCode: pickStr(raw.stateCode, prev.stateCode),
    bisRegistration: pickStr(raw.bisRegistration, prev.bisRegistration),
    invoicePrefix: pickStr(raw.invoicePrefix, prev.invoicePrefix) || "DJ-",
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
