import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import {
  ADMIN_MANAGEABLE_ROLES,
  MAX_PG_INT,
  validateUpdateUserPayload,
} from "@/lib/userValidation";

/**
 * BFF PUT /api/users/[id]
 * Updates username, email, role, and/or resets password (for other users) via Express PUT /api/users/:id.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin mengubah data pengguna."
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const targetId = parsePositiveIntParam(id);
  if (!targetId || targetId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID pengguna tidak valid." },
      { status: 400 }
    );
  }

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

  const validation = validateUpdateUserPayload(rawBody);
  if (!validation.ok) {
    return NextResponse.json(
      { success: false, message: validation.message },
      { status: 400 }
    );
  }

  const updateData = validation.data;
  const isSelf = Number(guard.user.id) === targetId;

  if (isSelf && updateData.password) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Untuk mengubah kata sandi akun Anda sendiri, gunakan halaman Profil & Keamanan.",
      },
      { status: 403 }
    );
  }

  if (isSelf && updateData.role && updateData.role !== guard.user.role) {
    return NextResponse.json(
      {
        success: false,
        message: "Anda tidak dapat mengubah role akun Anda sendiri.",
      },
      { status: 403 }
    );
  }

  if (
    !isSelf &&
    guard.user.role === "Admin" &&
    updateData.role &&
    !ADMIN_MANAGEABLE_ROLES.includes(updateData.role)
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Admin hanya boleh mengatur role Customer atau Scanner.",
      },
      { status: 403 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/users/${targetId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guard.token}`,
      },
      body: JSON.stringify(updateData),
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
        "Gagal memperbarui data pengguna."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Data pengguna berhasil diperbarui.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memperbarui pengguna."
    );
  }
}

/**
 * BFF DELETE /api/users/[id]
 * SuperAdmin-only account deletion via Express DELETE /api/users/:id.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminBffSession(
    "Hanya SuperAdmin yang memiliki izin menghapus akun pengguna."
  );
  if (!guard.ok) return guard.response;

  if (guard.user.role !== "SuperAdmin") {
    return NextResponse.json(
      {
        success: false,
        message: "Fitur hapus pengguna hanya tersedia untuk SuperAdmin.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const targetId = parsePositiveIntParam(id);
  if (!targetId || targetId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID pengguna tidak valid." },
      { status: 400 }
    );
  }

  if (Number(guard.user.id) === targetId) {
    return NextResponse.json(
      {
        success: false,
        message: "Anda tidak dapat menghapus akun Anda sendiri.",
      },
      { status: 403 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/users/${targetId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${guard.token}`,
      },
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
        "Gagal menghapus akun pengguna. Pastikan akun tidak memiliki transaksi atau relasi aktif."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Akun pengguna berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menghapus akun pengguna."
    );
  }
}
