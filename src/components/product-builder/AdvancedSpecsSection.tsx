"use client";

import { useState } from "react";
import {
  builderCompactInputCls,
  builderInputCls,
  builderLabelCls,
} from "@/components/product-builder/CollapsibleSection";
import type { ProductAdvancedAttribute } from "@store/lib/types";

function SpecGroup({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-2xl border border-[#E6DFCF] bg-[#FCFBF7]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#0A0A0A]">{title}</span>
          {badge && (
            <span className="rounded-full bg-[#F7F4EC] px-2 py-0.5 text-[10px] font-semibold text-[#7F5416]">
              {badge}
            </span>
          )}
        </div>
        <span className="text-xs text-[#786D5E]">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-[#EFE9DA] bg-white p-4">{children}</div>}
    </div>
  );
}

export function AdvancedSpecsSection({
  designer,
  goldColour,
  finish,
  purityMark,
  metalLabel,
  hasDiamond,
  hasGemstone,
  diamondWeightCarat,
  diamondQuality,
  diamondType,
  diamondShapeCut,
  diamondCut,
  diamondClarity,
  diamondColour,
  diamondStoneCount,
  gemStoneName,
  gemStoneType,
  gemStoneColour,
  gemStoneShape,
  gemStoneWeight,
  gemStoneQuantity,
  gemStoneTotalPrice,
  bisHallmarked,
  huid,
  certificationAgency,
  certificateNo,
  certificateUrl,
  advancedAttributes,
  details,
  tagsText,
  onFieldChange,
  onCertificateUpload,
  onUpdateAttributes,
  onUpdateDetails,
}: {
  designer: string;
  goldColour: string;
  finish: string;
  purityMark: string;
  metalLabel: string;
  hasDiamond: boolean;
  hasGemstone: boolean;
  diamondWeightCarat: string;
  diamondQuality: string;
  diamondType: string;
  diamondShapeCut: string;
  diamondCut: string;
  diamondClarity: string;
  diamondColour: string;
  diamondStoneCount: string;
  gemStoneName: string;
  gemStoneType: string;
  gemStoneColour: string;
  gemStoneShape: string;
  gemStoneWeight: string;
  gemStoneQuantity: string;
  gemStoneTotalPrice: string;
  bisHallmarked: boolean;
  huid: string;
  certificationAgency: string;
  certificateNo: string;
  certificateUrl: string;
  advancedAttributes: ProductAdvancedAttribute[];
  details: string[];
  tagsText: string;
  onFieldChange: (field: string, value: string | boolean) => void;
  onCertificateUpload: (file: File) => void;
  onUpdateAttributes: (next: ProductAdvancedAttribute[]) => void;
  onUpdateDetails: (next: string[]) => void;
}) {
  const [newSpecInput, setNewSpecInput] = useState("");

  const addSpec = () => {
    const cleaned = newSpecInput.trim();
    if (!cleaned) return;
    onUpdateDetails([...details, cleaned]);
    setNewSpecInput("");
  };

  return (
    <div className="space-y-3">
      <SpecGroup title="Gold, Craftsmanship & Finish" badge={purityMark || metalLabel}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={builderLabelCls}>
            Designer / Karigar
            <input
              type="text"
              value={designer}
              onChange={(e) => onFieldChange("designer", e.target.value)}
              placeholder="e.g. Awadh Royal Atelier"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Gold Colour
            <select
              value={goldColour}
              onChange={(e) => onFieldChange("goldColour", e.target.value)}
              className={builderInputCls}
            >
              <option value="">Select gold colour</option>
              {!["Yellow Gold", "Rose Gold", "White Gold", "Two-Tone", "Three-Tone", "Antique / Matte"].includes(
                goldColour,
              ) &&
                goldColour && <option value={goldColour}>{goldColour}</option>}
              <option value="Yellow Gold">Yellow Gold</option>
              <option value="Rose Gold">Rose Gold</option>
              <option value="White Gold">White Gold</option>
              <option value="Two-Tone">Two-Tone</option>
              <option value="Three-Tone">Three-Tone</option>
              <option value="Antique / Matte">Antique / Matte</option>
            </select>
          </label>
          <label className={builderLabelCls}>
            Surface Finish
            <input
              type="text"
              value={finish}
              onChange={(e) => onFieldChange("finish", e.target.value)}
              placeholder="e.g. High Polish / Matte / Antique"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Purity Mark
            <select
              value={purityMark}
              onChange={(e) => onFieldChange("purityKarat", e.target.value)}
              className={builderInputCls}
            >
              <option value="">Select purity mark</option>
              {!["24K", "22K", "18K", "14K", "999", "925"].includes(purityMark) && purityMark && (
                <option value={purityMark}>{purityMark}</option>
              )}
              <option value="24K">24K (99.9%)</option>
              <option value="22K">22K (91.6%)</option>
              <option value="18K">18K (75.0%)</option>
              <option value="14K">14K (58.5%)</option>
              <option value="999">999 Fine Silver</option>
              <option value="925">925 Sterling Silver</option>
            </select>
          </label>
          <label className={builderLabelCls}>
            Primary Metal Label
            <input
              type="text"
              list="primary-metal-label-presets"
              value={metalLabel}
              onChange={(e) => onFieldChange("metal", e.target.value)}
              placeholder="e.g. 22K Yellow Gold / 18K Rose Gold"
              className={builderInputCls}
            />
            <datalist id="primary-metal-label-presets">
              <option value="24K Yellow Gold" />
              <option value="22K Yellow Gold" />
              <option value="18K Rose Gold" />
              <option value="18K Yellow Gold" />
              <option value="18K White Gold" />
              <option value="14K Yellow Gold" />
              <option value="925 Sterling Silver" />
              <option value="999 Fine Silver" />
            </datalist>
          </label>
        </div>
      </SpecGroup>

      <SpecGroup
        title="Diamond Gemological Attributes"
        badge={hasDiamond || diamondWeightCarat ? `${diamondWeightCarat || "Active"} ct` : "Optional"}
      >
        {hasDiamond && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
            <span className="font-semibold">Synced from Section 02:</span>
            <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-sky-200">
              Weight: {diamondWeightCarat || "0"} ct
            </span>
            {diamondQuality && (
              <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-sky-200">
                Quality: {diamondQuality}
              </span>
            )}
            {diamondType && (
              <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-sky-200">
                Type: {diamondType}
              </span>
            )}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={builderLabelCls}>
            Shape
            <input
              type="text"
              value={diamondShapeCut}
              onChange={(e) => onFieldChange("diamondShapeCut", e.target.value)}
              placeholder="Round Brilliant / Oval"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Cut
            <input
              type="text"
              value={diamondCut}
              onChange={(e) => onFieldChange("diamondCut", e.target.value)}
              placeholder="Ideal / Excellent"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Clarity
            <input
              type="text"
              value={diamondClarity}
              onChange={(e) => onFieldChange("diamondClarity", e.target.value)}
              placeholder="VVS1 / VS1 / SI1"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Colour
            <input
              type="text"
              value={diamondColour}
              onChange={(e) => onFieldChange("diamondColour", e.target.value)}
              placeholder="D / E / F / G-H"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Stone Count
            <input
              type="number"
              min="0"
              value={diamondStoneCount}
              onChange={(e) => onFieldChange("diamondStoneCount", e.target.value)}
              placeholder="15"
              className={builderInputCls}
            />
          </label>
        </div>
      </SpecGroup>

      <SpecGroup
        title="Gemstone & Color Stone Attributes"
        badge={hasGemstone || gemStoneName ? gemStoneName || "Active" : "Optional"}
      >
        {hasGemstone && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
            <span className="font-semibold">Synced from Section 02:</span>
            <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-emerald-200">
              Stone: {gemStoneName || "Color Stone"}
            </span>
            {gemStoneWeight && (
              <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-emerald-200">
                Weight: {gemStoneWeight} ct
              </span>
            )}
            {gemStoneTotalPrice && (
              <span className="rounded-md bg-white px-2 py-0.5 font-medium ring-1 ring-emerald-200">
                Value: ₹{Number(gemStoneTotalPrice).toLocaleString("en-IN")}
              </span>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={builderLabelCls}>
            Stone Type
            <input
              type="text"
              value={gemStoneType}
              onChange={(e) => onFieldChange("gemStoneType", e.target.value)}
              placeholder="Natural / Precious"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Stone Colour
            <input
              type="text"
              value={gemStoneColour}
              onChange={(e) => onFieldChange("gemStoneColour", e.target.value)}
              placeholder="Zambian Green / Pigeon Blood"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Shape
            <input
              type="text"
              value={gemStoneShape}
              onChange={(e) => onFieldChange("gemStoneShape", e.target.value)}
              placeholder="Oval / Cushion"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Quantity (pcs)
            <input
              type="number"
              min="0"
              value={gemStoneQuantity}
              onChange={(e) => onFieldChange("gemStoneQuantity", e.target.value)}
              placeholder="1"
              className={builderInputCls}
            />
          </label>
        </div>
      </SpecGroup>

      <SpecGroup title="Hallmark & Laboratory Certification" badge={certificationAgency || "BIS"}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={builderLabelCls}>
            BIS Hallmark
            <label
              htmlFor="spec-bis"
              className="mt-1 flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-2.5 text-[11px] font-semibold text-[#0A0A0A] normal-case"
            >
              <input
                id="spec-bis"
                type="checkbox"
                checked={bisHallmarked}
                onChange={(e) => onFieldChange("bisHallmarked", e.target.checked)}
                className="h-3.5 w-3.5 accent-[#0A0A0A]"
              />
              <span>BIS Certified</span>
            </label>
          </div>

          <label className={builderLabelCls}>
            Certification Agency
            <select
              value={certificationAgency}
              onChange={(e) => onFieldChange("certificationAgency", e.target.value)}
              className={builderInputCls}
            >
              {!["BIS Hallmark", "IGI", "GIA", "SGL", "BIS + IGI", "BIS + GIA"].includes(certificationAgency) &&
                certificationAgency && <option value={certificationAgency}>{certificationAgency}</option>}
              <option value="BIS Hallmark">BIS Hallmark</option>
              <option value="IGI">IGI</option>
              <option value="GIA">GIA</option>
              <option value="SGL">SGL</option>
              <option value="BIS + IGI">BIS + IGI</option>
              <option value="BIS + GIA">BIS + GIA</option>
            </select>
          </label>

          <label className={builderLabelCls}>
            Certificate Number
            <input
              type="text"
              value={certificateNo}
              onChange={(e) => onFieldChange("certificateNo", e.target.value)}
              placeholder={huid ? `HUID ${huid} / IGI ID` : "IGI-883920"}
              className={`${builderInputCls} font-mono text-[11px]`}
            />
          </label>

          <div className={builderLabelCls}>
            Certificate Upload
            <label className="mt-1 flex h-9 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#D4AF37]/60 bg-[#F7F4EC] px-2.5 text-[11px] font-semibold text-[#7F5416] hover:bg-[#F5EBD9]">
              <span>{certificateUrl ? "Replace Certificate" : "+ Upload Certificate"}</span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onCertificateUpload(file);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
            {certificateUrl && (
              <span className="mt-1 block truncate text-[10px] font-medium normal-case text-emerald-700">
                Attached: {certificateUrl.startsWith("data:") ? "Uploaded file" : certificateUrl}
              </span>
            )}
          </div>
        </div>
      </SpecGroup>

      <SpecGroup title={`Custom Attributes & Storefront Bullets (${advancedAttributes.length + details.length})`}>
        <div className="space-y-4">
          {/* Custom Key-Value Attributes */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0A0A0A]">Custom Attributes</p>
              <button
                type="button"
                onClick={() => onUpdateAttributes([...advancedAttributes, { key: "", value: "" }])}
                className="rounded-lg border border-[#D4AF37]/50 bg-[#F7F4EC] px-3 py-1 text-xs font-semibold text-[#7F5416] hover:bg-[#0A0A0A] hover:text-[#D4AF37]"
              >
                + Add Attribute
              </button>
            </div>
            {advancedAttributes.length > 0 && (
              <div className="mt-2.5 space-y-2">
                {advancedAttributes.map((attr, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={attr.key}
                      onChange={(e) =>
                        onUpdateAttributes(
                          advancedAttributes.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                        )
                      }
                      placeholder="Attribute Name (e.g. Setting Type)"
                      className={`${builderCompactInputCls} mt-0 sm:col-span-5`}
                    />
                    <input
                      type="text"
                      value={attr.value}
                      onChange={(e) =>
                        onUpdateAttributes(
                          advancedAttributes.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                        )
                      }
                      placeholder="Attribute Value (e.g. 4-Prong Basket)"
                      className={`${builderCompactInputCls} mt-0 sm:col-span-6`}
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateAttributes(advancedAttributes.filter((_, i) => i !== idx))}
                      className="h-9 rounded-lg border border-rose-200 bg-rose-50 px-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 sm:col-span-1"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Storefront Bullet Specs */}
          <div className="border-t border-[#EFE9DA] pt-3">
            <p className="text-xs font-semibold text-[#0A0A0A]">Storefront Highlight Bullets</p>
            <ul className="mt-2 space-y-2">
              {details.map((spec, idx) => (
                <li key={`${spec}-${idx}`} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={spec}
                    onChange={(e) =>
                      onUpdateDetails(details.map((item, i) => (i === idx ? e.target.value : item)))
                    }
                    className="h-9 flex-1 rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-xs text-[#0A0A0A] outline-none focus:border-[#D4AF37] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateDetails(details.filter((_, i) => i !== idx))}
                    className="h-9 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newSpecInput}
                onChange={(e) => setNewSpecInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSpec();
                  }
                }}
                placeholder="Add highlight bullet (e.g. Comfort-fit band)"
                className="h-9 flex-1 rounded-xl border border-[#E5DEC9] bg-white px-3 text-xs outline-none focus:border-[#D4AF37]"
              />
              <button
                type="button"
                onClick={addSpec}
                className="h-9 rounded-xl border border-[#D4AF37]/60 bg-[#F7F4EC] px-3.5 text-xs font-semibold text-[#7F5416] hover:bg-[#EFE7D4]"
              >
                + Add Bullet
              </button>
            </div>
          </div>

          <label className={builderLabelCls}>
            Search Tags (comma separated)
            <input
              type="text"
              value={tagsText}
              onChange={(e) => onFieldChange("tagsText", e.target.value)}
              placeholder="22K, Bridal, Filigree, Heritage"
              className={builderInputCls}
            />
          </label>
        </div>
      </SpecGroup>
    </div>
  );
}
