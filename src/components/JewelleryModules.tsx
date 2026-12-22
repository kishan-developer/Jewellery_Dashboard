"use client";

import { useState } from "react";
import { CategoriesManager } from "@/components/CategoriesManager";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { metalRatesData, stockRecords } from "@/lib/dashboardData";
import { formatPrice } from "@/lib/format";
import { products } from "@store/lib/products";

export function CategoriesView() {
  return <CategoriesManager />;
}

export function CollectionsView() {
  const collections = [
    { name: "Swarna", slug: "swarna", designs: 5, tagline: "Heirloom 22K gold pieces for everyday grace", featured: true },
    { name: "Noor", slug: "noor", designs: 4, tagline: "Hand-worked filigree & festive gold silhouettes", featured: true },
    { name: "Bestsellers", slug: "bestsellers", designs: products.filter((p) => p.isBestseller).length, tagline: "Top customer favourites across Lucknow & online", featured: true },
    { name: "New Arrivals", slug: "new", designs: products.filter((p) => p.isNew).length, tagline: "Fresh pieces straight from our Aminabad workshop", featured: true },
  ];

  return (
    <>
      <PageHeader title="Collections" subtitle="Curated editorial collections displayed on the storefront homepage" />
      <div className="grid gap-4 md:grid-cols-2">
        {collections.map((col) => (
          <Card key={col.slug} title={col.name} subtitle={col.tagline}>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">{col.designs} designs linked</span>
              <Badge tone="gold">{col.featured ? "Featured on Home" : "Active"}</Badge>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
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
  const [query, setQuery] = useState("");
  const [selectedSku, setSelectedSku] = useState(stockRecords[0].sku);
  const filtered = stockRecords.filter(
    (row) =>
      row.sku.toLowerCase().includes(query.toLowerCase()) ||
      row.barcode.includes(query) ||
      row.productName.toLowerCase().includes(query.toLowerCase()),
  );
  const active = stockRecords.find((r) => r.sku === selectedSku) ?? stockRecords[0];

  return (
    <>
      <PageHeader title="Barcode Management" subtitle="HUID, SKU & barcode lookup and jewellery tag generator" />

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
                {filtered.map((row) => (
                  <tr key={row.sku}>
                    <td className="font-mono text-xs font-semibold text-primary-dark">{row.sku}</td>
                    <td className="font-mono text-xs text-muted">{row.barcode}</td>
                    <td className="font-semibold">{row.productName}</td>
                    <td className="text-muted">{row.netWeightGrams.toFixed(1)} g</td>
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
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <Card title="Jewellery Tag Preview" subtitle="Thermal dumbbell label format" className="lg:col-span-4">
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
                  style={{ width: `${(Number(digit) % 3) + 1}px` }}
                />
              ))}
            </div>
            <p className="font-mono text-xs tracking-widest">{active.barcode}</p>
            <p className="mt-2 text-xs font-semibold text-ink">
              {active.sku} · {formatPrice(active.unitPrice)}
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}

export function ProductPricingView() {
  const [netWeight, setNetWeight] = useState(5.2);
  const [purityPct, setPurityPct] = useState(91.6);
  const [makingPct, setMakingPct] = useState(12);
  const [stoneCharges, setStoneCharges] = useState(0);

  const ratePerGram24k = metalRatesData.gold24kPer10g / 10;
  const metalValue = Math.round(netWeight * ratePerGram24k * (purityPct / 100));
  const makingValue = Math.round(metalValue * (makingPct / 100));
  const subtotal = metalValue + makingValue + stoneCharges;
  const gst = Math.round(subtotal * 0.03);
  const finalPrice = subtotal + gst;

  return (
    <>
      <PageHeader title="Product Pricing" subtitle="Dynamic bullion-linked pricing formula (metal + making + stone + 3% GST)" />

      <div className="grid gap-4 lg:grid-cols-12">
        <Card title="Live Price Calculator" subtitle={`Based on Lucknow 24K rate ${formatPrice(metalRatesData.gold24kPer10g)}/10g`} className="lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-muted uppercase">
              Net Gold Weight (g)
              <input
                type="number"
                step="0.1"
                min="0.5"
                value={netWeight}
                onChange={(e) => setNetWeight(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink"
              />
            </label>
            <label className="text-xs font-medium text-muted uppercase">
              Purity (%)
              <select
                value={purityPct}
                onChange={(e) => setPurityPct(Number(e.target.value))}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink"
              >
                <option value={99.9}>24K (99.9%)</option>
                <option value={91.6}>22K (91.6%)</option>
                <option value={75.0}>18K (75.0%)</option>
                <option value={58.5}>14K (58.5%)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-muted uppercase">
              Making Charge (%)
              <input
                type="number"
                min="0"
                max="35"
                value={makingPct}
                onChange={(e) => setMakingPct(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink"
              />
            </label>
            <label className="text-xs font-medium text-muted uppercase">
              Stone / Diamond Charges (₹)
              <input
                type="number"
                min="0"
                step="500"
                value={stoneCharges}
                onChange={(e) => setStoneCharges(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas/50 px-3 text-sm font-semibold text-ink"
              />
            </label>
          </div>
        </Card>

        <Card title="Calculated Breakdown" subtitle="Matches backend pricing.js" className="lg:col-span-5">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Metal Value</dt>
              <dd className="font-semibold">{formatPrice(metalValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Making Charges ({makingPct}%)</dt>
              <dd className="font-semibold">{formatPrice(makingValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Stone Charges</dt>
              <dd className="font-semibold">{formatPrice(stoneCharges)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-3">
              <dt className="text-muted">Pre-Tax Subtotal</dt>
              <dd className="font-semibold">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">GST (3%)</dt>
              <dd className="font-semibold">{formatPrice(gst)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base">
              <dt className="font-semibold text-primary-dark">Final Selling Price</dt>
              <dd className="font-semibold text-primary-dark">{formatPrice(finalPrice)}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </>
  );
}

export function MetalPurityView() {
  const purities = [
    { karat: "24K Gold", hallmark: "999", purity: "99.9%", rate10g: metalRatesData.gold24kPer10g, usage: "Coins, bullion bars & investment" },
    { karat: "22K Gold", hallmark: "916", purity: "91.6%", rate10g: metalRatesData.gold22kPer10g, usage: "Everyday bands, bangles, chains & bridal sets" },
    { karat: "18K Gold", hallmark: "750", purity: "75.0%", rate10g: metalRatesData.gold18kPer10g, usage: "Rose gold, lightweight hoops & diamond settings" },
    { karat: "14K Gold", hallmark: "585", purity: "58.5%", rate10g: Math.round(metalRatesData.gold24kPer10g * 0.585), usage: "Daily-wear contemporary & studio pieces" },
    { karat: "Fine Silver", hallmark: "999", purity: "99.9%", rate10g: Math.round(metalRatesData.silverPerKg / 100), usage: "Silver coins, gifting articles & utensils" },
  ];

  return (
    <>
      <PageHeader title="Metal Purity" subtitle="BIS hallmark purity standards and live Lucknow per-10g benchmarks" />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="BIS Standards" value="5 grades" hint="HUID compliant" />
        <StatCard label="Primary Jewellery Grade" value="22K · 916" hint={`${formatPrice(metalRatesData.gold22kPer10g)} /10g`} />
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
                <th className="text-right">Lucknow Rate / 10g</th>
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
                  <td className="text-right font-semibold">{formatPrice(p.rate10g)}</td>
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
