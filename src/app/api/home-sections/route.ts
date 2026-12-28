import { access, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireDashboardPermission } from "@/lib/serverAuth";
import { normalizeHomeConfig } from "@store/lib/homeConfig";

const FRONTEND_DIR = path.resolve(process.cwd(), "..", "FrontEnd");
const FRONTEND_HOME_SECTIONS_FILE = path.join(FRONTEND_DIR, "src", "data", "home-sections.json");
const LOCAL_HOME_SECTIONS_FILE = path.join(process.cwd(), "src", "store", "data", "home-sections.json");

async function resolveHomeSectionsFile(): Promise<string> {
  try {
    await access(/*turbopackIgnore: true*/ FRONTEND_HOME_SECTIONS_FILE);
    return FRONTEND_HOME_SECTIONS_FILE;
  } catch {
    return LOCAL_HOME_SECTIONS_FILE;
  }
}

async function listMediaLibrary(): Promise<string[]> {
  const dirs = [
    { fsPath: path.join(FRONTEND_DIR, "public", "Banners"), prefix: "/Banners" },
    { fsPath: path.join(FRONTEND_DIR, "public", "categorys"), prefix: "/categorys" },
    { fsPath: path.join(FRONTEND_DIR, "public"), prefix: "" },
    { fsPath: path.join(process.cwd(), "public", "Banners"), prefix: "/Banners" },
  ];
  const collected: string[] = [];
  for (const dir of dirs) {
    try {
      const files = await readdir(/*turbopackIgnore: true*/ dir.fsPath);
      files
        .filter((name) => /\.(jpe?g|png|webp|avif)$/i.test(name))
        .sort()
        .forEach((name) => collected.push(`${dir.prefix}/${name}`));
    } catch {
      // Ignore missing directories
    }
  }
  return Array.from(new Set(collected));
}

export async function GET() {
  try {
    const file = await resolveHomeSectionsFile();
    const [raw, library] = await Promise.all([readFile(/*turbopackIgnore: true*/ file, "utf8"), listMediaLibrary()]);
    const parsed = JSON.parse(raw) as unknown;
    return NextResponse.json(
      { config: normalizeHomeConfig(parsed), library },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Failed to load homepage sections" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const authCheck = await requireDashboardPermission(request, "settings.manage");
  if (!authCheck.ok) return authCheck.response;

  try {
    const body = (await request.json()) as { config?: unknown };
    if (!body?.config || typeof body.config !== "object") {
      return NextResponse.json({ error: "Invalid homepage config payload" }, { status: 400 });
    }
    const normalized = normalizeHomeConfig(body.config);
    const serialized = `${JSON.stringify(normalized, null, 2)}\n`;
    await writeFile(/*turbopackIgnore: true*/ LOCAL_HOME_SECTIONS_FILE, serialized, "utf8").catch(() => {});
    try {
      await access(/*turbopackIgnore: true*/ FRONTEND_HOME_SECTIONS_FILE);
      await writeFile(/*turbopackIgnore: true*/ FRONTEND_HOME_SECTIONS_FILE, serialized, "utf8");
    } catch {
      // Standalone Dashboard deployment without sibling FrontEnd directory
    }
    const library = await listMediaLibrary();
    return NextResponse.json({ config: normalized, library });
  } catch {
    return NextResponse.json({ error: "Failed to save homepage sections" }, { status: 500 });
  }
}
