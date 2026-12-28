import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireDashboardPermission } from "@/lib/serverAuth";
import type { GoldRatesConfig, OtherMetalCategory, OtherMetalRate, OtherMetalRateUnit } from "@store/lib/goldPricing";

const VALID_OTHER_CATEGORIES = new Set<OtherMetalCategory>(["diamond", "silver", "stone", "platinum", "custom"]);
const VALID_OTHER_UNITS = new Set<OtherMetalRateUnit>(["per_10g", "per_gram", "per_carat", "per_piece"]);

const FRONTEND_RATES_FILE = path.resolve(process.cwd(), "..", "FrontEnd", "src", "data", "gold-rates.json");
const LOCAL_RATES_FILE = path.join(process.cwd(), "src", "store", "data", "gold-rates.json");

async function resolveRatesFile(): Promise<string> {
  try {
    await access(/*turbopackIgnore: true*/ FRONTEND_RATES_FILE);
    return FRONTEND_RATES_FILE;
  } catch {
    return LOCAL_RATES_FILE;
  }
}

export async function GET() {
  try {
    const file = await resolveRatesFile();
    const raw = await readFile(/*turbopackIgnore: true*/ file, "utf8");
    const data = JSON.parse(raw) as GoldRatesConfig;
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to read gold rates config" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const authCheck = await requireDashboardPermission(request, "metal-rates.manage");
  if (!authCheck.ok) return authCheck.response;

  try {
    const body = (await request.json()) as {
      gold24kPer10g?: number;
      gold18kPer10g?: number;
      gold14kPer10g?: number;
      otherMetals?: unknown[];
      updatedBy?: string;
    };

    const gold24kPer10g = Math.round(Number(body.gold24kPer10g));
    const gold18kPer10g = Math.round(Number(body.gold18kPer10g));
    const gold14kPer10g = Math.round(Number(body.gold14kPer10g));

    if (
      !Number.isFinite(gold24kPer10g) ||
      gold24kPer10g <= 0 ||
      !Number.isFinite(gold18kPer10g) ||
      gold18kPer10g <= 0 ||
      !Number.isFinite(gold14kPer10g) ||
      gold14kPer10g <= 0
    ) {
      return NextResponse.json({ error: "Valid positive prices are required for 24K, 18K, and 14K." }, { status: 400 });
    }

    let existing: GoldRatesConfig | null = null;
    try {
      const file = await resolveRatesFile();
      const raw = await readFile(/*turbopackIgnore: true*/ file, "utf8");
      existing = JSON.parse(raw) as GoldRatesConfig;
    } catch {
      existing = null;
    }

    const otherMetals: OtherMetalRate[] = Array.isArray(body.otherMetals)
      ? body.otherMetals
          .map((item, idx): OtherMetalRate | null => {
            if (!item || typeof item !== "object") return null;
            const rec = item as Record<string, unknown>;
            const rawCat = String(rec.category ?? "custom") as OtherMetalCategory;
            const category: OtherMetalCategory = VALID_OTHER_CATEGORIES.has(rawCat) ? rawCat : "custom";
            const rawUnit = String(rec.unit ?? "per_gram") as OtherMetalRateUnit;
            const unit: OtherMetalRateUnit = VALID_OTHER_UNITS.has(rawUnit) ? rawUnit : "per_gram";
            const name = String(rec.name ?? "").trim();
            const rate = Math.round(Number(rec.rate));
            if (!name || !Number.isFinite(rate) || rate <= 0) return null;
            return {
              id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `${category}-${idx + 1}`,
              category,
              name,
              unit,
              rate,
            };
          })
          .filter((item): item is OtherMetalRate => item !== null)
      : (existing?.otherMetals ?? []);

    const updatedBy = typeof body.updatedBy === "string" && body.updatedBy.trim() ? body.updatedBy.trim() : "Admin";
    const now = new Date();
    const formattedDate = new Intl.DateTimeFormat("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(now);

    const nextConfig: GoldRatesConfig = {
      city: existing?.city ?? "Lucknow",
      gold24kPer10g,
      gold18kPer10g,
      gold14kPer10g,
      otherMetals,
      updatedBy,
      updatedAt: now.toISOString(),
      history: [
        {
          date: formattedDate,
          gold24kPer10g,
          gold18kPer10g,
          gold14kPer10g,
          otherMetals,
          updatedBy,
        },
        ...(existing?.history ?? []),
      ].slice(0, 30),
    };

    await writeFile(/*turbopackIgnore: true*/ LOCAL_RATES_FILE, `${JSON.stringify(nextConfig, null, 2)}\n`, "utf8").catch(
      () => {},
    );
    try {
      await access(/*turbopackIgnore: true*/ FRONTEND_RATES_FILE);
      await writeFile(/*turbopackIgnore: true*/ FRONTEND_RATES_FILE, `${JSON.stringify(nextConfig, null, 2)}\n`, "utf8");
    } catch {
      // Standalone Dashboard deployment without sibling FrontEnd directory
    }
    return NextResponse.json(nextConfig);
  } catch {
    return NextResponse.json({ error: "Unable to save gold rates" }, { status: 500 });
  }
}
