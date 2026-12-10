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
  buildExpressVenueRequestInit,
  MAX_PG_INT,
  parseVenueFormData,
} from "@/lib/venueValidation";

interface ExpressVenuesListEnvelope extends ExpressValidationEnvelope {
  pagination?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

/**
 * BFF handler: lists concert venues with server-side filters (venue_type_id, kota, search, page, limit)
 * proxied from Express GET /api/venues (already enriched with venue_types, linked_event_count, active_event).
 */
export async function GET(request: Request) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengakses daftar venue portal."
  );
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const query = new URLSearchParams();

  const venueTypeRaw = searchParams.get("venue_type_id")?.trim() ?? "";
  if (venueTypeRaw) {
    const parsedTypeId = parsePositiveIntParam(venueTypeRaw);
    if (!parsedTypeId || parsedTypeId > MAX_PG_INT) {
      return NextResponse.json(
        {
          success: false,
          message: "Filter venue_type_id harus berupa angka bulat positif.",
        },
        { status: 400 }
      );
    }
    query.set("venue_type_id", String(parsedTypeId));
  }

  const kotaRaw = searchParams.get("kota")?.trim() ?? "";
  if (kotaRaw) {
    if (kotaRaw.length > 100) {
      return NextResponse.json(
        { success: false, message: "Parameter kota maksimal 100 karakter." },
        { status: 400 }
      );
    }
    query.set("kota", kotaRaw);
  }

  const searchRaw = searchParams.get("search")?.trim() ?? "";
  if (searchRaw) {
    if (searchRaw.length > 200) {
      return NextResponse.json(
        {
          success: false,
          message: "Kata kunci pencarian maksimal 200 karakter.",
        },
        { status: 400 }
      );
    }
    query.set("search", searchRaw);
  }

  const pageRaw = searchParams.get("page")?.trim() ?? "1";
  const parsedPage = parsePositiveIntParam(pageRaw);
  const safePage = parsedPage ? Math.min(100000, parsedPage) : 1;
  query.set("page", String(safePage));

  const limitRaw = searchParams.get("limit")?.trim() ?? "6";
  const parsedLimit = parsePositiveIntParam(limitRaw);
  const safeLimit = parsedLimit ? Math.min(100, parsedLimit) : 6;
  query.set("limit", String(safeLimit));

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/venues?${query.toString()}`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressVenuesListEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat daftar tempat konser."
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: Array.isArray(payload.data) ? payload.data : [],
        pagination: payload.pagination ?? {
          page: safePage,
          limit: safeLimit,
          total: Array.isArray(payload.data) ? payload.data.length : 0,
          total_pages: 1,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memuat daftar venue."
    );
  }
}

/**
 * BFF handler: creates a new concert venue via Express POST /api/venues
 * (supports multipart photo upload via field `gambar`, external `gambar_url`, and facility metadata).
 */
export async function POST(request: Request) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk menambahkan venue."
  );
  if (!auth.ok) return auth.response;

  let incomingFormData: FormData;
  try {
    incomingFormData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload form venue tidak valid." },
      { status: 400 }
    );
  }

  const parsed = parseVenueFormData(incomingFormData);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, message: parsed.message },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/venues`,
      buildExpressVenueRequestInit("POST", auth.token, parsed.data)
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal menambahkan tempat konser baru."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Tempat konser berhasil ditambahkan.",
        data: payload.data,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menyimpan venue."
    );
  }
}
