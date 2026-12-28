import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireDashboardPermission } from "@/lib/serverAuth";

const MAX_BYTES = 10 * 1024 * 1024;

function detectImageExt(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return ".jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return ".png";
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return ".webp";
  }
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis" || brand === "mif1") return ".avif";
  }
  return null;
}

export async function POST(request: Request) {
  const authCheck = await requireDashboardPermission(request, "banners.manage");
  if (!authCheck.ok) return authCheck.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Image must be under 10 MB." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = detectImageExt(buffer);
    if (!ext) {
      return NextResponse.json({ error: "Unsupported format. Use valid JPG, PNG, WEBP, or AVIF." }, { status: 400 });
    }

    const baseName = file.name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 40);
    const filename = `${baseName || "Banner"}_${Date.now()}${ext}`;

    const frontendRoot = path.resolve(process.cwd(), "..", "FrontEnd");
    const frontendDir = path.join(frontendRoot, "public", "Banners");
    const dashboardDir = path.join(process.cwd(), "public", "Banners");

    await mkdir(/*turbopackIgnore: true*/ dashboardDir, { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ path.join(dashboardDir, filename), buffer);

    try {
      await access(/*turbopackIgnore: true*/ frontendRoot);
      await mkdir(/*turbopackIgnore: true*/ frontendDir, { recursive: true });
      await writeFile(/*turbopackIgnore: true*/ path.join(frontendDir, filename), buffer);
    } catch {
      // Standalone Dashboard deployment without sibling FrontEnd directory
    }

    return NextResponse.json({ image: `/Banners/${filename}` });
  } catch {
    return NextResponse.json({ error: "Failed to upload banner image" }, { status: 500 });
  }
}
