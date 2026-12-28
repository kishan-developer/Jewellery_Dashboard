import { access, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireDashboardPermission } from "@/lib/serverAuth";

const isSafeUrl = (value: unknown): value is string =>
  typeof value === "string" && (value.trim().startsWith("/") || /^https?:\/\//i.test(value.trim()));

export type BannerSlide = {
  id: string;
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  href: string;
  background: string;
  image?: string;
  active: boolean;
};

const FRONTEND_DIR = path.resolve(process.cwd(), "..", "FrontEnd");
const FRONTEND_BANNERS_FILE = path.join(FRONTEND_DIR, "src", "data", "banners.json");
const LOCAL_BANNERS_FILE = path.join(process.cwd(), "src", "store", "data", "banners.json");
const FRONTEND_BANNERS_DIR = path.join(FRONTEND_DIR, "public", "Banners");
const LOCAL_BANNERS_DIR = path.join(process.cwd(), "public", "Banners");

async function resolveBannersFile(): Promise<string> {
  try {
    await access(/*turbopackIgnore: true*/ FRONTEND_BANNERS_FILE);
    return FRONTEND_BANNERS_FILE;
  } catch {
    return LOCAL_BANNERS_FILE;
  }
}

async function listBannerImages(): Promise<string[]> {
  const dirs = [FRONTEND_BANNERS_DIR, LOCAL_BANNERS_DIR];
  const collected = new Set<string>();
  for (const dir of dirs) {
    try {
      const files = await readdir(/*turbopackIgnore: true*/ dir);
      files
        .filter((name) => /\.(jpe?g|png|webp|avif)$/i.test(name))
        .sort()
        .forEach((name) => collected.add(`/Banners/${name}`));
    } catch {
      // Ignore missing directories
    }
  }
  return Array.from(collected);
}

export async function GET() {
  try {
    const file = await resolveBannersFile();
    const [raw, library] = await Promise.all([readFile(/*turbopackIgnore: true*/ file, "utf8"), listBannerImages()]);
    const slides = JSON.parse(raw) as BannerSlide[];
    return NextResponse.json({ slides, library }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to read banner configuration" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const authCheck = await requireDashboardPermission(request, "banners.manage");
  if (!authCheck.ok) return authCheck.response;

  try {
    const body = (await request.json()) as { slides?: BannerSlide[] };
    if (!Array.isArray(body.slides)) {
      return NextResponse.json({ error: "Invalid slides payload" }, { status: 400 });
    }

    const sanitized: BannerSlide[] = body.slides.map((slide, index) => ({
      id: typeof slide.id === "string" && slide.id.trim() ? slide.id.trim() : `banner-${index + 1}`,
      eyebrow: typeof slide.eyebrow === "string" ? slide.eyebrow.trim().slice(0, 120) : "",
      title: typeof slide.title === "string" ? slide.title.trim().slice(0, 160) : `Banner ${index + 1}`,
      text: typeof slide.text === "string" ? slide.text.trim().slice(0, 400) : "",
      cta: typeof slide.cta === "string" ? slide.cta.trim().slice(0, 60) : "Shop now",
      href: isSafeUrl(slide.href) ? slide.href.trim().slice(0, 300) : "/products",
      background:
        typeof slide.background === "string" && slide.background.trim()
          ? slide.background.trim().slice(0, 160)
          : "from-[#f3e7d3] via-[#ead9bb] to-[#d9c19a]",
      image: isSafeUrl(slide.image) ? slide.image.trim().slice(0, 1000) : undefined,
      active: Boolean(slide.active),
    }));

    const serialized = `${JSON.stringify(sanitized, null, 2)}\n`;
    await writeFile(/*turbopackIgnore: true*/ LOCAL_BANNERS_FILE, serialized, "utf8").catch(() => {});
    try {
      await access(/*turbopackIgnore: true*/ FRONTEND_BANNERS_FILE);
      await writeFile(/*turbopackIgnore: true*/ FRONTEND_BANNERS_FILE, serialized, "utf8");
    } catch {
      // Standalone Dashboard deployment without sibling FrontEnd directory
    }
    const library = await listBannerImages();
    return NextResponse.json({ slides: sanitized, library });
  } catch {
    return NextResponse.json({ error: "Failed to save banner configuration" }, { status: 500 });
  }
}
