import { NextResponse } from "next/server";

const BACKEND_API = (process.env.NEXT_PUBLIC_API_URL || "https://api.dhammawatjewellers.com/api/v1").replace(/\/$/, "");

type MeUser = {
  _id?: string;
  name?: string;
  email?: string;
  role?: { name?: string; permissions?: string[] } | string;
};

export async function requireDashboardPermission(
  request: Request,
  permission: string,
): Promise<{ ok: true; user: MeUser } | { ok: false; response: NextResponse }> {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ") || authHeader.length < 16) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  try {
    const res = await fetch(`${BACKEND_API}/auth/me`, {
      headers: { Authorization: authHeader },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Invalid or expired session" }, { status: 401 }),
      };
    }

    const body = (await res.json()) as { data?: MeUser; user?: MeUser } & MeUser;
    const user = body.user ?? body.data ?? body;
    const role = user?.role && typeof user.role === "object" ? user.role : null;
    const perms = Array.isArray(role?.permissions) ? role.permissions : [];
    const allowed = role?.name === "admin" || perms.includes("*") || perms.includes(permission);

    if (!allowed) {
      return {
        ok: false,
        response: NextResponse.json({ error: `Permission "${permission}" is required` }, { status: 403 }),
      };
    }

    return { ok: true, user };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unable to verify session with backend" }, { status: 503 }),
    };
  }
}
