import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  parseStrictNumber,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import { normalizeTicketCategory } from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

/**
 * BFF PUT /api/ticket-categories/[id]
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk mengubah kategori tiket."
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const categoryId = parsePositiveIntParam(id);
  if (!categoryId) {
    return NextResponse.json(
      { success: false, message: "ID kategori tiket tidak valid." },
      { status: 400 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const updatePayload: Record<string, unknown> = {};
  if (body.nama_kategori !== undefined) {
    const nama =
      typeof body.nama_kategori === "string" ? body.nama_kategori.trim() : "";
    if (!nama || nama.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "Nama kategori wajib diisi dan maksimal 100 karakter.",
        },
        { status: 400 }
      );
    }
    updatePayload.nama_kategori = nama;
  }

  if (body.harga !== undefined) {
    const harga = parseStrictNumber(body.harga);
    if (!Number.isFinite(harga) || harga < 0) {
      return NextResponse.json(
        { success: false, message: "Harga tiket harus berupa angka >= 0." },
        { status: 400 }
      );
    }
    updatePayload.harga = harga;
  }

  if (body.kuota_total !== undefined) {
    const kuota = parseStrictNumber(body.kuota_total);
    if (!Number.isInteger(kuota) || kuota <= 0 || kuota > 2147483647) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Kuota total harus berupa bilangan bulat antara 1 hingga 2.147.483.647.",
        },
        { status: 400 }
      );
    }
    updatePayload.kuota_total = kuota;
  }

  if (body.tipe_kursi !== undefined) {
    const tipe = String(body.tipe_kursi);
    if (tipe !== "numbered" && tipe !== "standing") {
      return NextResponse.json(
        {
          success: false,
          message: "Tipe kursi harus bernilai 'numbered' atau 'standing'.",
        },
        { status: 400 }
      );
    }
    updatePayload.tipe_kursi = tipe;
  }

  if (body.deskripsi_gate !== undefined) {
    if (body.deskripsi_gate === null) {
      updatePayload.deskripsi_gate = null;
    } else if (typeof body.deskripsi_gate === "string") {
      const trimmed = body.deskripsi_gate.trim();
      if (trimmed.length > 255) {
        return NextResponse.json(
          {
            success: false,
            message: "Keterangan akses gate maksimal 255 karakter.",
          },
          { status: 400 }
        );
      }
      updatePayload.deskripsi_gate = trimmed.length > 0 ? trimmed : null;
    } else {
      return NextResponse.json(
        { success: false, message: "Format keterangan akses gate tidak valid." },
        { status: 400 }
      );
    }
  }

  if (Object.keys(updatePayload).length === 0) {
    return NextResponse.json(
      { success: false, message: "Minimal satu field perubahan harus diisi." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/ticket-categories/${categoryId}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guard.token}`,
        },
        body: JSON.stringify(updatePayload),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memperbarui kategori tiket."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Kategori tiket berhasil diperbarui.",
        data: payload.data
          ? normalizeTicketCategory(
              payload.data as Parameters<typeof normalizeTicketCategory>[0]
            )
          : null,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

/**
 * BFF DELETE /api/ticket-categories/[id]
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk menghapus kategori tiket."
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const categoryId = parsePositiveIntParam(id);
  if (!categoryId) {
    return NextResponse.json(
      { success: false, message: "ID kategori tiket tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/ticket-categories/${categoryId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${guard.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal menghapus kategori tiket."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Kategori tiket berhasil dihapus.",
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}
