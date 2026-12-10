import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ScannerOptionItem } from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import {
  ADMIN_MANAGEABLE_ROLES,
  mapRawUserToAdminItem,
  normalizeUsersPagination,
  validateCreateUserPayload,
  type AdminUserItem,
} from "@/lib/userValidation";

interface RawUserRecord {
  id: number | string;
  username?: string;
  email?: string | null;
  role?: string;
  created_at?: string | null;
}

const ALLOWED_GET_ROLE_FILTERS = [
  "SuperAdmin",
  "Admin",
  "Customer",
  "Scanner",
  "admin_group",
] as const;

/**
 * BFF GET /api/users
 * - Without page/limit (e.g. ScannerCheckInTab calling GET /api/users?role=Scanner):
 *   returns alphabetically sorted ScannerOptionItem[] for dropdown compatibility.
 * - With page/limit (e.g. /admin/users directory):
 *   proxies role, q, page, limit to Express and returns AdminUserItem[] + pagination.
 */
export async function GET(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk membaca daftar pengguna."
  );
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const roleFilter = searchParams.get("role")?.trim() || null;
  const qParam = searchParams.get("q")?.trim() || "";
  const pageParam = searchParams.get("page")?.trim() || null;
  const limitParam = searchParams.get("limit")?.trim() || null;

  const normalizedRole = roleFilter
    ? (ALLOWED_GET_ROLE_FILTERS.find(
        (r) => r.toLowerCase() === roleFilter.toLowerCase()
      ) ?? null)
    : null;

  if (roleFilter && !normalizedRole) {
    return NextResponse.json(
      { success: false, message: "Filter role tidak valid." },
      { status: 400 }
    );
  }

  if (qParam.length > 200) {
    return NextResponse.json(
      { success: false, message: "Parameter pencarian maksimal 200 karakter." },
      { status: 400 }
    );
  }

  const hasPagination = pageParam !== null || limitParam !== null;
  let safePage = 1;
  let safeLimit = 10;

  if (hasPagination) {
    if (pageParam !== null) {
      const parsedPage = parsePositiveIntParam(pageParam);
      if (!parsedPage || parsedPage > 100_000) {
        return NextResponse.json(
          { success: false, message: "Parameter halaman tidak valid." },
          { status: 400 }
        );
      }
      safePage = parsedPage;
    }
    if (limitParam !== null) {
      const parsedLimit = parsePositiveIntParam(limitParam);
      if (!parsedLimit || parsedLimit > 100) {
        return NextResponse.json(
          { success: false, message: "Parameter limit harus antara 1 dan 100." },
          { status: 400 }
        );
      }
      safeLimit = parsedLimit;
    }
  }

  const upstreamParams = new URLSearchParams();
  if (normalizedRole) upstreamParams.set("role", normalizedRole);
  if (qParam) upstreamParams.set("q", qParam);
  if (hasPagination) {
    upstreamParams.set("page", String(safePage));
    upstreamParams.set("limit", String(safeLimit));
  }

  const qs = upstreamParams.toString();
  const upstreamUrl = `${getApiBaseUrl()}/api/users${qs ? `?${qs}` : ""}`;

  try {
    const apiResponse = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${guard.token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope & {
      pagination?: unknown;
    };

    if (!apiResponse.ok || !payload.success || !Array.isArray(payload.data)) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat daftar akun pengguna."
      );
    }

    if (hasPagination) {
      const users: AdminUserItem[] = payload.data
        .map(mapRawUserToAdminItem)
        .filter((item): item is AdminUserItem => item !== null);
      const pagination = normalizeUsersPagination(
        payload.pagination,
        users.length,
        safePage,
        safeLimit
      );
      return NextResponse.json(
        { success: true, data: users, pagination },
        { status: 200 }
      );
    }

    let users: ScannerOptionItem[] = (payload.data as RawUserRecord[])
      .map((u) => ({
        id: Number(u.id),
        username: String(u.username ?? `user_${u.id}`),
        email: u.email ?? null,
        role: String(u.role ?? ""),
      }))
      .filter((u) => Number.isSafeInteger(u.id) && u.id > 0);

    if (normalizedRole === "admin_group") {
      users = users.filter(
        (u) =>
          u.role.toLowerCase() === "admin" ||
          u.role.toLowerCase() === "superadmin"
      );
    } else if (normalizedRole) {
      users = users.filter(
        (u) => u.role.toLowerCase() === normalizedRole.toLowerCase()
      );
    }

    users.sort((a, b) => a.username.localeCompare(b.username, "id"));

    return NextResponse.json({ success: true, data: users }, { status: 200 });
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

/**
 * BFF POST /api/users
 * Atomic 1-step staff/user creation via Express POST /api/users (Admin: Customer/Scanner; SuperAdmin: all 4 roles).
 */
export async function POST(request: Request) {
  const guard = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin membuat akun pengguna."
  );
  if (!guard.ok) return guard.response;

  let rawBody: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, message: "Format permintaan tidak valid." },
        { status: 400 }
      );
    }
    rawBody = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Format JSON permintaan tidak valid." },
      { status: 400 }
    );
  }

  const validation = validateCreateUserPayload(rawBody);
  if (!validation.ok) {
    return NextResponse.json(
      { success: false, message: validation.message },
      { status: 400 }
    );
  }

  const { username, email, password, role } = validation.data;

  if (
    guard.user.role === "Admin" &&
    !ADMIN_MANAGEABLE_ROLES.includes(role)
  ) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Admin hanya dapat membuat akun dengan role Customer atau Scanner.",
      },
      { status: 403 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guard.token}`,
      },
      body: JSON.stringify({ username, email, password, role }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal membuat akun pengguna baru."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message:
          payload.message ||
          `Pengguna "${username}" berhasil dibuat dengan role ${role}.`,
        data: payload.data,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat membuat pengguna baru."
    );
  }
}
