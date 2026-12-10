import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

// Express adminUnlockSeatsSchema allows up to 100 seats per unlock request for Admin/SuperAdmin.
const EXPRESS_UNLOCK_BATCH_SIZE = 100;
const MAX_TOTAL_UNLOCK_PER_CALL = 100;

/**
 * BFF POST /api/seats/unlock
 * Allows Admin/SuperAdmin to force-unlock expired or abandoned locked seats.
 * Automatically chunks requests into batches of 6 to satisfy Express MAX_SEATS_PER_ORDER validation.
 */
export async function POST(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk membuka kunci kursi."
  );
  if (!guard.ok) return guard.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload JSON tidak valid." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.seat_ids) || body.seat_ids.length === 0) {
    return NextResponse.json(
      { success: false, message: "Pilih minimal satu kursi terkunci." },
      { status: 400 }
    );
  }

  const seatIds = Array.from(
    new Set(
      body.seat_ids
        .filter((id) => typeof id !== "boolean" && id !== null && id !== "")
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );

  if (seatIds.length === 0) {
    return NextResponse.json(
      { success: false, message: "Daftar ID kursi tidak valid." },
      { status: 400 }
    );
  }

  if (seatIds.length > MAX_TOTAL_UNLOCK_PER_CALL) {
    return NextResponse.json(
      {
        success: false,
        message: `Maksimal ${MAX_TOTAL_UNLOCK_PER_CALL} kursi dapat dibuka sekaligus dalam satu aksi.`,
      },
      { status: 400 }
    );
  }

  const allUnlocked: unknown[] = [];
  const allSkipped: unknown[] = [];

  try {
    for (let i = 0; i < seatIds.length; i += EXPRESS_UNLOCK_BATCH_SIZE) {
      const batch = seatIds.slice(i, i + EXPRESS_UNLOCK_BATCH_SIZE);

      const apiResponse = await fetch(`${getApiBaseUrl()}/api/seats/unlock`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guard.token}`,
        },
        body: JSON.stringify({ seat_ids: batch }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });

      const payload = (await apiResponse
        .json()
        .catch(() => ({}))) as ExpressValidationEnvelope & {
        data?: { unlocked?: unknown[]; skipped?: unknown[] };
      };

      if (!apiResponse.ok || !payload.success) {
        if (allUnlocked.length > 0) {
          return NextResponse.json(
            {
              success: false,
              sessionExpired: apiResponse.status === 401,
              partialUnlockedCount: allUnlocked.length,
              message: `${allUnlocked.length} kursi sudah sempat dibuka, namun batch berikutnya gagal: ${payload.message || "Gagal membuka kunci kursi."}`,
            },
            { status: apiResponse.status || 500 }
          );
        }
        return buildExpressErrorResponse(
          apiResponse.status,
          payload,
          "Gagal membuka kunci kursi."
        );
      }

      if (Array.isArray(payload.data?.unlocked)) {
        allUnlocked.push(...payload.data.unlocked);
      }
      if (Array.isArray(payload.data?.skipped)) {
        allSkipped.push(...payload.data.skipped);
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `${allUnlocked.length} kursi berhasil dibuka.`,
        data: {
          unlocked: allUnlocked,
          skipped: allSkipped,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}
