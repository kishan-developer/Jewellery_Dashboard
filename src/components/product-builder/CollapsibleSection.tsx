"use client";

import { useState, type ReactNode } from "react";

export const builderInputCls =
  "mt-1 h-9 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 text-xs text-[#0A0A0A] outline-none transition-all placeholder:text-[#8E8271] focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/15";

export const builderCompactInputCls =
  "mt-1 h-8 w-full rounded-lg border border-[#E5DEC9] bg-white px-2.5 text-[11px] text-[#0A0A0A] outline-none transition-all placeholder:text-[#8E8271] focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/15";

export const builderLabelCls =
  "block text-[10px] leading-tight font-semibold tracking-wide text-[#6A5F51] uppercase";

export function FieldHint({ text }: { text: string }) {
  return (
    <span
      title={text}
      className="ml-1 inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#F7F4EC] text-[10px] font-bold text-[#7F5416]"
    >
      ?
    </span>
  );
}

export function CollapsibleSection({
  id,
  step,
  title,
  subtitle,
  badge,
  badgeTone = "gold",
  defaultOpen = true,
  open: controlledOpen,
  onToggle,
  headerActions,
  children,
}: {
  id?: string;
  step: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: "gold" | "green" | "amber" | "obsidian";
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (onToggle) onToggle(next);
    if (controlledOpen === undefined) setInternalOpen(next);
  };

  const toneCls = {
    gold: "border-[#D4AF37]/40 bg-[#F7F4EC] text-[#7F5416]",
    green: "border-emerald-200 bg-emerald-50 text-emerald-700",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    obsidian: "border-[#0A0A0A] bg-[#0A0A0A] text-[#D4AF37]",
  }[badgeTone];

  return (
    <section
      id={id}
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#E6DFCF] bg-white shadow-xs transition-shadow hover:shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9DA] bg-[#FCFBF7] px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0A0A0A] text-[11px] font-semibold text-[#D4AF37]">
            {step}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold tracking-tight text-[#0A0A0A] sm:text-sm">{title}</h2>
              {badge && (
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${toneCls}`}>
                  {badge}
                </span>
              )}
            </div>
            {subtitle && <p className="mt-0.5 truncate text-[11px] text-[#786D5E]">{subtitle}</p>}
          </div>
          <span
            aria-hidden="true"
            className={`ml-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#E6DFCF] bg-white text-[11px] text-[#6A5F51] transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          >
            ▾
          </span>
        </button>
        {headerActions && <div className="flex shrink-0 items-center gap-2">{headerActions}</div>}
      </div>

      {isOpen && <div className="p-4">{children}</div>}
    </section>
  );
}
