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
  brand,
  collection,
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
  gemStoneRate,
  gemStoneTotalPrice,
  bisHallmarked,
  huid,
  certificationAgency,
  certificateNo,
  certificateUrl,
  advancedAttributes,
  details,
  tagsText,
  collectionOptions,
  onFieldChange,
  onCertificateUpload,
  onUpdateAttributes,
  onUpdateDetails,
}: {
  brand: string;
  collection: string;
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
  gemStoneRate: string;
  gemStoneTotalPrice: string;
  bisHallmarked: boolean;
  huid: string;
  certificationAgency: string;
  certificateNo: string;
  certificateUrl: string;
  advancedAttributes: ProductAdvancedAttribute[];
  details: string[];
  tagsText: string;
  collectionOptions: string[];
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
      <SpecGroup title="Brand & Design Provenance" defaultOpen={true}>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={builderLabelCls}>
            Brand
            <input
              type="text"
              value={brand}
              onChange={(e) => onFieldChange("brand", e.target.value)}
              placeholder="Dhammawat Jewellers"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Collection
            <select
              value={collection}
              onChange={(e) => onFieldChange("collection", e.target.value)}
              className={builderInputCls}
            >
              {collectionOptions.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </label>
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
        </div>
      </SpecGroup>

      <SpecGroup title="Gold & Metal Specifications" badge={purityMark || metalLabel}>
        <div className="grid gap-4 sm:grid-cols-4">
          <label className={builderLabelCls}>
            Gold Colour
            <select
              value={goldColour}
              onChange={(e) => onFieldChange("goldColour", e.target.value)}
              className={builderInputCls}
            >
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
              placeholder="High Polish / Matte / Antique"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Purity Mark
            <input
              type="text"
              value={purityMark}
              readOnly
              className={`${builderInputCls} cursor-not-allowed opacity-75`}
            />
          </label>
          <label className={builderLabelCls}>
            Primary Metal Label
            <input
              type="text"
              value={metalLabel}
              readOnly
              className={`${builderInputCls} cursor-not-allowed opacity-75`}
            />
          </label>
        </div>
      </SpecGroup>

      <SpecGroup
        title="Diamond Specifications"
        badge={hasDiamond || diamondWeightCarat ? `${diamondWeightCarat || "Active"} ct` : "Optional"}
        defaultOpen={hasDiamond || Boolean(diamondWeightCarat)}
      >
        <div className="grid gap-4 sm:grid-cols-4">
          <label className={builderLabelCls}>
            Diamond Weight (ct)
            <input
              type="number"
              step="0.01"
              min="0"
              value={diamondWeightCarat}
              onChange={(e) => onFieldChange("diamondWeightCarat", e.target.value)}
              placeholder="0.45"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Diamond Quality
            <input
              type="text"
              value={diamondQuality}
              onChange={(e) => onFieldChange("diamondQuality", e.target.value)}
              placeholder="VVS-EF / VS-GH"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Diamond Type
            <select
              value={diamondType || "Natural"}
              onChange={(e) => onFieldChange("diamondType", e.target.value)}
              className={builderInputCls}
            >
              <option value="Natural">Natural</option>
              <option value="Lab-Grown (CVD)">Lab-Grown (CVD)</option>
              <option value="Polki / Uncut">Polki / Uncut</option>
            </select>
          </label>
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
        title="Gemstone & Color Stone Specifications"
        badge={hasGemstone || gemStoneName ? gemStoneName || "Active" : "Optional"}
        defaultOpen={hasGemstone || Boolean(gemStoneName)}
      >
        <div className="grid gap-4 sm:grid-cols-4">
          <label className={builderLabelCls}>
            Stone Name
            <input
              type="text"
              value={gemStoneName}
              onChange={(e) => onFieldChange("gemStoneName", e.target.value)}
              placeholder="Emerald / Ruby / Sapphire"
              className={builderInputCls}
            />
          </label>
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
            Stone Weight (ct)
            <input
              type="number"
              step="0.01"
              min="0"
              value={gemStoneWeight}
              onChange={(e) => onFieldChange("gemStoneWeight", e.target.value)}
              placeholder="0.25"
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
          <label className={builderLabelCls}>
            Rate (₹/ct)
            <input
              type="number"
              min="0"
              value={gemStoneRate}
              onChange={(e) => onFieldChange("gemStoneRate", e.target.value)}
              placeholder="18000"
              className={builderInputCls}
            />
          </label>
          <label className={builderLabelCls}>
            Total Price (₹)
            <input
              type="number"
              min="0"
              value={gemStoneTotalPrice}
              onChange={(e) => onFieldChange("gemStoneTotalPrice", e.target.value)}
              placeholder="4500"
              className={builderInputCls}
            />
          </label>
        </div>
      </SpecGroup>

      <SpecGroup title="Hallmark & Laboratory Certification" badge={certificationAgency || "BIS"}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 pt-2">
            <input
              id="spec-bis"
              type="checkbox"
              checked={bisHallmarked}
              onChange={(e) => onFieldChange("bisHallmarked", e.target.checked)}
              className="h-4 w-4 accent-[#0A0A0A]"
            />
            <label htmlFor="spec-bis" className="text-xs font-semibold text-[#0A0A0A]">
              BIS Hallmark Certified
            </label>
          </div>

          <label className={builderLabelCls}>
            Certification Agency
            <select
              value={certificationAgency}
              onChange={(e) => onFieldChange("certificationAgency", e.target.value)}
              className={builderInputCls}
            >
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
              className={`${builderInputCls} font-mono text-xs`}
            />
          </label>

          <div className={builderLabelCls}>
            Certificate Upload
            <label className="mt-1.5 flex h-10 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#D4AF37]/60 bg-[#F7F4EC] px-3 text-xs font-semibold text-[#7F5416] hover:bg-[#F5EBD9]">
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
                className="h-9 rounded-xl bg-[#0A0A0A] px-3.5 text-xs font-semibold text-[#D4AF37] hover:opacity-90"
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
              placeholder="22K, Bridal, Filigree, Lucknow"
              className={builderInputCls}
            />
          </label>
        </div>
      </SpecGroup>
    </div>
  );
}
