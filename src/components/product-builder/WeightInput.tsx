"use client";

import { useState } from "react";
import { MAX_JEWELLERY_WEIGHT, round3, sanitizeWeightFloat } from "@/lib/jewelleryCosting";

const WEIGHT_INPUT_REGEX = /^\d{0,5}(\.\d{0,3})?$/;

export function WeightInput({
  value,
  onChange,
  max = MAX_JEWELLERY_WEIGHT,
  className = "",
  placeholder = "0.000",
  ariaLabel,
}: {
  value: number;
  onChange: (next: number) => void;
  max?: number;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      maxLength={10}
      placeholder={placeholder}
      value={draft !== null ? draft : String(value ?? 0)}
      onFocus={() => setDraft(value > 0 ? String(value) : "")}
      onChange={(e) => {
        const raw = e.target.value.trim();
        if (raw === "") {
          setDraft("");
          onChange(0);
          return;
        }
        if (!WEIGHT_INPUT_REGEX.test(raw)) return;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed > max) return;
        setDraft(raw);
        if (raw !== ".") {
          onChange(round3(parsed));
        }
      }}
      onBlur={() => {
        const finalVal = sanitizeWeightFloat(draft !== null ? draft : value, max);
        onChange(finalVal);
        setDraft(null);
      }}
      className={className}
    />
  );
}
