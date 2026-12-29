"use client";

import { useEffect, useState } from "react";
import { CategoriesManager } from "@/components/CategoriesManager";
import { CollectionsManager } from "@/components/CollectionsManager";
import { WeightInput } from "@/components/product-builder/WeightInput";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { metalRatesApi, useAuthSession } from "@/lib/apiClient";
import { formatPrice } from "@/lib/format";
import { syncManagedProductsFromBackend, useManagedProducts } from "@/lib/productStore";
import initialGoldRates from "@store/data/gold-rates.json";
import type { OtherMetalRate } from "@store/lib/goldPricing";

export function CategoriesView() {
  return <CategoriesManager />;
}

export function CollectionsView() {
  return <CollectionsManager />;
}

export function ProductAttributesView() {
  const groups = [
    { name: "Metal Purity", values: ["24K (999)", "22K (916)", "18K (750)", "14K (585)", "999 Silver"] },
    { name: "Metal Tone", values: ["Yellow Gold", "Rose Gold", "White Gold", "Antique Matte"] },
    { name: "Ring Sizes (Indian)", values: ["10", "12", "14", "16", "18", "20", "Adjustable"] },
    { name: "Closure & Clasp", values: ["Screw Back", "Push Back", "Hinged Snap", "Lobster Clasp", "Box Safety Latch"] },
    { name: "Craftsmanship", values: ["Filigree", "Granulation", "Braided", "High Polish", "Hand Engraved"] },
    { name: "Certification", values: ["BIS HUID Hallmarked", "IGI Certified", "SGL Certified"] },
  ];

  return (
    <>
      <PageHeader title="Product Attributes" subtitle="Standardised jewellery specifications for filtering and tagging" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <Card key={group.name} title={group.name} subtitle={`${group.values.length} configured values`}>
            <div className="flex flex-wrap gap-2">
              {group.values.map((val) => (
                <span key={val} className="rounded-full border border-line bg-canvas px-3 py-1 text-xs font-medium text-ink">
                  {val}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

export function BarcodeManagementView() {
  const auth = useAuthSession();
  const managedProducts = useManagedProducts();
  const [query, setQuery] = useState("");
  const [selectedSku, setSelectedSku] = useState("");

  useEffect(() => {
    if (!auth) return;
    syncManagedProductsFromBackend().catch(() => {});
  }, [auth]);

  const rows = managedProducts.map((p) => ({
    sku: p.sku || p.id,
    barcode: p.sku || p.id,
    productName: p.name,
    metal: p.metal,
    netWeightGrams: p.netWeightGrams,
    unitPrice: p.price,
  }));

  const filtered = rows.filter(
    (row) =>
      row.sku.toLowerCase().includes(query.toLowerCase()) ||
      row.barcode.toLowerCase().includes(query.toLowerCase()) ||
      row.productName.toLowerCase().includes(query.toLowerCase()),
  );
  const active = rows.find((r) => r.sku === selectedSku) ?? rows[0];

  return (
    <>
      <PageHeader
        title="Barcode Management"
        subtitle="HUID, SKU & barcode lookup and jewellery tag generator from MongoDB products"
        badge={`${rows.length} SKUs`}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="card lg:col-span-8">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Scan or search barcode, SKU, or product name..."
            className="mb-4 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm outline-none focus:border-primary"
          />
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Barcode</th>
                  <th>Design</th>
                  <th>Weight</th>
                  <th className="text-right">Tag</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-muted">
                      No matching SKUs in MongoDB catalogue.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr key={row.sku}>
                      <td className="font-mono text-xs font-semibold text-primary-dark">{row.sku}</td>
                      <td className="font-mono text-xs text-muted">{row.barcode}</td>
                      <td className="font-semibold">{row.productName}</td>
                      <td className="text-muted">{row.netWeightGrams.toFixed(2)} g</td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedSku(row.sku)}
                          className="rounded-lg border border-line px-2.5 py-1 text-xs hover:border-primary hover:text-primary-dark"
                        >
                          Preview Tag
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <Card title="Jewellery Tag Preview" subtitle="Thermal dumbbell label format" className="lg:col-span-4">
          {!active ? (
            <p className="text-xs text-muted">Select or create products in MongoDB to preview barcode tags.</p>
          ) : (
            <div className="rounded-2xl border border-dashed border-primary/50 bg-canvas p-5 text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-primary-dark uppercase">Dhammawat Jewellers</p>
              <p className="mt-2 text-sm font-semibold">{active.productName}</p>
              <p className="mt-1 text-xs text-muted">
                {active.metal} · Net Wt {active.netWeightGrams.toFixed(2)}g
              </p>
              <div className="mx-auto my-4 flex h-12 max-w-[200px] items-stretch justify-center gap-0.5 bg-white p-2">
                {active.barcode.split("").map((digit, i) => (
                  <span
                    key={`${digit}-${i}`}
                    className="bg-obsidian"
                    style={{ width: `${(digit.charCodeAt(0) % 3) + 1}px` }}
                  />
                ))}
              </div>
              <p className="font-mono text-xs tracking-widest">{active.barcode}</p>
              <p className="mt-2 text-xs font-semibold text-ink">
                {active.sku} · {formatPrice(active.unitPrice)}
              </p>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

export function ProductPricingView() {
  const defaultDiamondRate =
    initialGoldRates.otherMetals?.find((m) => m.category === "diamond")?.rate ?? 65000;
  const defaultSilverItem = initialGoldRates.otherMetals?.find((m) => m.category === "silver");
  const defaultSilverPerGram = defaultSilverItem
    ? defaultSilverItem.unit === "per_10g"
      ? Math.round(defaultSilverItem.rate / 10)
      : defaultSilverItem.rate
    : 120;

  const [liveRates, setLiveRates] = useState({
    gold24kPer10g: initialGoldRates.gold24kPer10g,
    gold22kPer10g: Math.round(initialGoldRates.gold24kPer10g * (22 / 24)),
    gold18kPer10g: initialGoldRates.gold18kPer10g,
    gold14kPer10g: initialGoldRates.gold14kPer10g,
    diamondPerCarat: defaultDiamondRate,
    silverPerGram: defaultSilverPerGram,
  });

  // Gold section
  const [includeGold, setIncludeGold] = useState(true);
  const [goldKarat, setGoldKarat] = useState<"24K" | "22K" | "18K" | "14K">("22K");
  const [goldWeightGrams, setGoldWeightGrams] = useState(5.2);
  const [customGoldRatePerGram, setCustomGoldRatePerGram] = useState<number | null>(null);

  // Diamond section
  const [includeDiamond, setIncludeDiamond] = useState(true);
  const [diamondCarats, setDiamondCarats] = useState(0.45);
  const [diamondRatePerCarat, setDiamondRatePerCarat] = useState(defaultDiamondRate);

  // Silver section
  const [includeSilver, setIncludeSilver] = useState(false);
  const [silverPurityPct, setSilverPurityPct] = useState<99.9 | 92.5>(99.9);
  const [silverWeightGrams, setSilverWeightGrams] = useState(10);
  const [silverRatePerGram, setSilverRatePerGram] = useState(defaultSilverPerGram);

  // Making, additional charges & GST
  const [makingMode, setMakingMode] = useState<"percentage" | "per_gram" | "fixed">("percentage");
  const [makingValue, setMakingValue] = useState(12);
  const [extraStoneCharges, setExtraStoneCharges] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [gstPercent, setGstPercent] = useState(3);

  useEffect(() => {
    let active = true;
    metalRatesApi
      .caratRates()
      .then((res) => {
        if (!active || !res) return;
        const g24 = Number(res.gold24kPer10g || 0);
        const g18 = Number(res.gold18kPer10g || 0);
        const g14 = Number(res.gold14kPer10g || 0);
        const others = Array.isArray(res.otherMetals) ? (res.otherMetals as OtherMetalRate[]) : [];
        const dia = others.find((m) => m.category === "diamond");
        const sil = others.find((m) => m.category === "silver");
        const resolvedSilPerGram = sil
          ? sil.unit === "per_10g"
            ? Math.round(sil.rate / 10)
            : sil.rate
          : defaultSilverPerGram;

        setLiveRates((prev) => ({
          gold24kPer10g: g24 > 0 ? g24 : prev.gold24kPer10g,
          gold22kPer10g: g24 > 0 ? Math.round(g24 * (22 / 24)) : prev.gold22kPer10g,
          gold18kPer10g: g18 > 0 ? g18 : prev.gold18kPer10g,
          gold14kPer10g: g14 > 0 ? g14 : prev.gold14kPer10g,
          diamondPerCarat: dia && dia.rate > 0 ? dia.rate : prev.diamondPerCarat,
          silverPerGram: resolvedSilPerGram > 0 ? resolvedSilPerGram : prev.silverPerGram,
        }));
        if (dia && dia.rate > 0) setDiamondRatePerCarat(dia.rate);
        if (resolvedSilPerGram > 0) setSilverRatePerGram(resolvedSilPerGram);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [defaultSilverPerGram]);

  const liveGoldRateMap: Record<"24K" | "22K" | "18K" | "14K", number> = {
    "24K": Math.round(liveRates.gold24kPer10g / 10),
    "22K": Math.round(liveRates.gold22kPer10g / 10),
    "18K": Math.round(liveRates.gold18kPer10g / 10),
    "14K": Math.round(liveRates.gold14kPer10g / 10),
  };

  const activeGoldRatePerGram = customGoldRatePerGram ?? liveGoldRateMap[goldKarat];
  const goldValue = includeGold ? Math.round(goldWeightGrams * activeGoldRatePerGram) : 0;
  const diamondValue = includeDiamond ? Math.round(diamondCarats * diamondRatePerCarat) : 0;
  const silverValue = includeSilver
    ? Math.round(silverWeightGrams * silverRatePerGram * (silverPurityPct / 100))
    : 0;

  const baseMetalForMaking = goldValue + silverValue;
  const totalMetalGrams = (includeGold ? goldWeightGrams : 0) + (includeSilver ? silverWeightGrams : 0);

  const makingCharges =
    makingMode === "percentage"
      ? Math.round(baseMetalForMaking * (makingValue / 100))
      : makingMode === "per_gram"
        ? Math.round(totalMetalGrams * makingValue)
        : Math.round(makingValue);

  const materialSubtotal = goldValue + diamondValue + silverValue;
  const preDiscountSubtotal = materialSubtotal + makingCharges + extraStoneCharges;
  const subtotal = Math.max(0, preDiscountSubtotal - discountAmount);
  const gst = Math.round(subtotal * (gstPercent / 100));
  const finalPrice = subtotal + gst;

  return (
    <>
      <PageHeader
        title="Product Pricing Calculator"
        subtitle="Combine Gold, Diamond, and Silver using live bullion rates + making charges + GST"
        badge="Gold · Diamond · Silver"
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={`Live ${goldKarat} Gold Rate`}
          value={`${formatPrice(liveGoldRateMap[goldKarat])} /g`}
          hint={`${formatPrice(liveGoldRateMap[goldKarat] * 10)} / 10g`}
        />
        <StatCard
          label="Live Diamond Rate"
          value={`${formatPrice(liveRates.diamondPerCarat)} /ct`}
          hint="VVS / natural benchmark"
        />
        <StatCard
          label="Live 999 Silver Rate"
          value={`${formatPrice(liveRates.silverPerGram)} /g`}
          hint={`${formatPrice(liveRates.silverPerGram * 10)} / 10g`}
        />
        <StatCard
          label="Calculated Final Price"
          value={formatPrice(finalPrice)}
          hint={`Incl. ${gstPercent}% GST (${formatPrice(gst)})`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {/* 1. Gold Section */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">1. Gold Component</h2>
                <p className="text-[11px] text-muted">Carat purity, net gold weight (g), and live ₹/g rate</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                <input
                  type="checkbox"
                  checked={includeGold}
                  onChange={(e) => setIncludeGold(e.target.checked)}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Include Gold
              </label>
            </div>

            {includeGold && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-medium text-muted uppercase">
                  Gold Purity
                  <select
                    value={goldKarat}
                    onChange={(e) => {
                      setGoldKarat(e.target.value as "24K" | "22K" | "18K" | "14K");
                      setCustomGoldRatePerGram(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-sm font-semibold text-[#0A0A0A]"
                  >
                    <option value="24K">24K (99.9%)</option>
                    <option value="22K">22K (91.6%)</option>
                    <option value="18K">18K (75.0%)</option>
                    <option value="14K">14K (58.5%)</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-muted uppercase">
                  Net Gold Weight (g)
                  <WeightInput
                    value={goldWeightGrams}
                    onChange={setGoldWeightGrams}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                </label>
                <label className="text-xs font-medium text-muted uppercase">
                  Gold Rate (₹/g)
                  <input
                    type="number"
                    min="0"
                    value={activeGoldRatePerGram}
                    onChange={(e) => setCustomGoldRatePerGram(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 2. Diamond Section */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">2. Diamond Component</h2>
                <p className="text-[11px] text-muted">Diamond carat weight (ct) × ₹/carat rate</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                <input
                  type="checkbox"
                  checked={includeDiamond}
                  onChange={(e) => setIncludeDiamond(e.target.checked)}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Include Diamond
              </label>
            </div>

            {includeDiamond && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-muted uppercase">
                  Diamond Weight (ct)
                  <WeightInput
                    value={diamondCarats}
                    onChange={setDiamondCarats}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                  <span className="mt-1 block text-[10px] font-normal normal-case text-muted">
                    = {(diamondCarats * 0.2).toFixed(3)} g
                  </span>
                </label>
                <label className="text-xs font-medium text-muted uppercase">
                  Diamond Rate (₹/ct)
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={diamondRatePerCarat}
                    onChange={(e) => setDiamondRatePerCarat(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 3. Silver Section */}
          <div className="rounded-2xl border border-[#E6DFCF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DA] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0A0A0A]">3. Silver Component</h2>
                <p className="text-[11px] text-muted">Silver fineness (999 / 925), weight (g), and ₹/g rate</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0A0A0A]">
                <input
                  type="checkbox"
                  checked={includeSilver}
                  onChange={(e) => setIncludeSilver(e.target.checked)}
                  className="h-4 w-4 accent-[#0A0A0A]"
                />
                Include Silver
              </label>
            </div>

            {includeSilver && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-medium text-muted uppercase">
                  Silver Grade
                  <select
                    value={silverPurityPct}
                    onChange={(e) => setSilverPurityPct(Number(e.target.value) === 92.5 ? 92.5 : 99.9)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-sm font-semibold text-[#0A0A0A]"
                  >
                    <option value={99.9}>999 Fine Silver (99.9%)</option>
                    <option value={92.5}>925 Sterling Silver (92.5%)</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-muted uppercase">
                  Silver Weight (g)
                  <WeightInput
                    value={silverWeightGrams}
                    onChange={setSilverWeightGrams}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                </label>
                <label className="text-xs font-medium text-muted uppercase">
                  Silver Rate (₹/g)
                  <input
                    type="number"
                    min="0"
                    value={silverRatePerGram}
                    onChange={(e) => setSilverRatePerGram(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 4. Making, Color Stones & GST */}
          <Card title="4. Making Charges, Color Stones & GST" subtitle="Configure craftsmanship and tax treatment">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-medium text-muted uppercase">
                Making Mode
                <select
                  value={makingMode}
                  onChange={(e) => setMakingMode(e.target.value as "percentage" | "per_gram" | "fixed")}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-white px-3 text-sm font-semibold text-[#0A0A0A]"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="per_gram">Per Gram (₹/g)</option>
                  <option value="fixed">Fixed Amount (₹)</option>
                </select>
              </label>
              <label className="text-xs font-medium text-muted uppercase">
                {makingMode === "percentage" ? "Making (%)" : makingMode === "per_gram" ? "Making (₹/g)" : "Making (₹)"}
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={makingValue}
                  onChange={(e) => setMakingValue(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                />
              </label>
              <label className="text-xs font-medium text-muted uppercase">
                GST Rate (%)
                <input
                  type="number"
                  min="0"
                  max="28"
                  step="0.5"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(Math.max(0, Math.min(28, Number(e.target.value) || 0)))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                />
              </label>
              <label className="text-xs font-medium text-muted uppercase">
                Extra Color Stone / Setting (₹)
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={extraStoneCharges}
                  onChange={(e) => setExtraStoneCharges(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                />
              </label>
              <label className="text-xs font-medium text-muted uppercase">
                Discount (₹)
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5DEC9] bg-[#FDFBF7] px-3 text-sm font-semibold text-[#0A0A0A]"
                />
              </label>
            </div>
          </Card>
        </div>

        {/* Right: Sticky Live Breakdown */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 rounded-2xl border border-[#D4AF37]/50 bg-[#0A0A0A] p-5 text-[#F7F4EC] shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3.5">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#D4AF37] uppercase">
                  Transparent Cost Breakdown
                </p>
                <h3 className="mt-1 text-base font-semibold text-white">Multi-Metal Price Summary</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIncludeGold(true);
                  setGoldKarat("22K");
                  setGoldWeightGrams(5.2);
                  setCustomGoldRatePerGram(null);
                  setIncludeDiamond(true);
                  setDiamondCarats(0.45);
                  setDiamondRatePerCarat(liveRates.diamondPerCarat);
                  setIncludeSilver(false);
                  setSilverWeightGrams(10);
                  setSilverRatePerGram(liveRates.silverPerGram);
                  setMakingMode("percentage");
                  setMakingValue(12);
                  setExtraStoneCharges(0);
                  setDiscountAmount(0);
                  setGstPercent(3);
                }}
                className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:border-[#D4AF37] hover:text-[#D4AF37]"
              >
                Reset
              </button>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              {includeGold && (
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">
                    Gold ({goldKarat} · {goldWeightGrams} g × {formatPrice(activeGoldRatePerGram)}/g)
                  </dt>
                  <dd className="font-semibold text-white">{formatPrice(goldValue)}</dd>
                </div>
              )}
              {includeDiamond && (
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">
                    Diamond ({diamondCarats} ct × {formatPrice(diamondRatePerCarat)}/ct)
                  </dt>
                  <dd className="font-semibold text-white">{formatPrice(diamondValue)}</dd>
                </div>
              )}
              {includeSilver && (
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">
                    Silver ({silverPurityPct === 92.5 ? "925" : "999"} · {silverWeightGrams} g × {formatPrice(silverRatePerGram)}/g)
                  </dt>
                  <dd className="font-semibold text-white">{formatPrice(silverValue)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                <dt className="text-white/75">Total Material Value</dt>
                <dd className="font-semibold text-[#D4AF37]">{formatPrice(materialSubtotal)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-white/75">
                  Making Charges ({makingMode === "percentage" ? `${makingValue}%` : makingMode === "per_gram" ? `₹${makingValue}/g` : "Fixed"})
                </dt>
                <dd className="font-semibold text-white">{formatPrice(makingCharges)}</dd>
              </div>
              {extraStoneCharges > 0 && (
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">Color Stones &amp; Setting</dt>
                  <dd className="font-semibold text-white">{formatPrice(extraStoneCharges)}</dd>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-300">
                  <dt>Discount</dt>
                  <dd className="font-semibold">−{formatPrice(discountAmount)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                <dt className="text-white/75">Taxable Subtotal</dt>
                <dd className="font-semibold text-white">{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-white/75">GST ({gstPercent}%)</dt>
                <dd className="font-semibold text-white">{formatPrice(gst)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-[#D4AF37]/40 pt-3 text-base">
                <dt className="font-bold text-white">Final Selling Price</dt>
                <dd className="font-bold text-[#D4AF37]">{formatPrice(finalPrice)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </>
  );
}

export function MetalPurityView() {
  const [rates, setRates] = useState({
    gold24kPer10g: 0,
    gold18kPer10g: 0,
    gold14kPer10g: 0,
    silver10g: 0,
  });

  useEffect(() => {
    let active = true;
    metalRatesApi
      .caratRates()
      .then((res) => {
        if (!active || !res) return;
        const others = Array.isArray(res.otherMetals) ? (res.otherMetals as OtherMetalRate[]) : [];
        const sil = others.find((m) => m.category === "silver");
        const sil10g = sil ? (sil.unit === "per_gram" ? Math.round(sil.rate * 10) : sil.rate) : 0;
        setRates({
          gold24kPer10g: Number(res.gold24kPer10g || 0),
          gold18kPer10g: Number(res.gold18kPer10g || 0),
          gold14kPer10g: Number(res.gold14kPer10g || 0),
          silver10g: sil10g,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const gold22k = rates.gold24kPer10g > 0 ? Math.round(rates.gold24kPer10g * (22 / 24)) : 0;

  const purities = [
    { karat: "24K Gold", hallmark: "999", purity: "99.9%", rate10g: rates.gold24kPer10g, usage: "Coins, bullion bars & investment" },
    { karat: "22K Gold", hallmark: "916", purity: "91.6%", rate10g: gold22k, usage: "Everyday bands, bangles, chains & bridal sets" },
    { karat: "18K Gold", hallmark: "750", purity: "75.0%", rate10g: rates.gold18kPer10g, usage: "Rose gold, lightweight hoops & diamond settings" },
    { karat: "14K Gold", hallmark: "585", purity: "58.5%", rate10g: rates.gold14kPer10g, usage: "Daily-wear contemporary & studio pieces" },
    { karat: "Fine Silver", hallmark: "999", purity: "99.9%", rate10g: rates.silver10g, usage: "Silver coins, gifting articles & utensils" },
  ];

  return (
    <>
      <PageHeader title="Metal Purity" subtitle="BIS hallmark purity standards and live per-10g benchmarks from Backend API" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="BIS Standards" value="5 grades" hint="HUID compliant" />
        <StatCard
          label="Primary Jewellery Grade"
          value="22K · 916"
          hint={gold22k > 0 ? `${formatPrice(gold22k)} /10g` : "Set 24K rate to display"}
        />
        <StatCard label="Purity Verification" value="100%" hint="XRF karatmeter tested" />
      </div>
      <section className="card mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Metal Grade</th>
                <th>BIS Stamp</th>
                <th>Fineness</th>
                <th className="text-right">Live Rate / 10g</th>
                <th>Recommended Usage</th>
              </tr>
            </thead>
            <tbody>
              {purities.map((p) => (
                <tr key={p.karat}>
                  <td className="font-semibold">{p.karat}</td>
                  <td>
                    <Badge tone="gold">{p.hallmark}</Badge>
                  </td>
                  <td className="text-muted">{p.purity}</td>
                  <td className="text-right font-semibold">{p.rate10g > 0 ? formatPrice(p.rate10g) : "—"}</td>
                  <td className="text-muted">{p.usage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
