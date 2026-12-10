import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  parseStrictNumber,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ScannerAssignmentItem } from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

interface RawAssignmentRow {
  scanner_id: number | string;
  username?: string;
  email?: string | null;
  assigned_by?: number | string | null;
  gate_label?: string | null;
  scanned_count?: number | string | null;
  assigned_at?: string | null;
}

/**
 * BFF GET /api/scanner/events/[eventId]/assignments
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk melihat daftar penugasan event."
  );
  if (!guard.ok) return guard.response;

  const { eventId } = await context.params;
  const parsedEventId = parsePositiveIntParam(eventId);
  if (!parsedEventId) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${parsedEventId}/assignments`,
      {
        method: "GET",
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
        "Gagal memuat daftar petugas scanner event."
      );
    }

    const rawData = payload.data as
      | { event_id?: number; scanners?: RawAssignmentRow[] }
      | undefined;

    const scanners: ScannerAssignmentItem[] = Array.isArray(rawData?.scanners)
      ? rawData.scanners.map((row) => ({
          scanner_id: Number(row.scanner_id),
          username: String(row.username ?? `scanner_${row.scanner_id}`),
          email: row.email ?? null,
          assigned_by:
            row.assigned_by !== null && row.assigned_by !== undefined
              ? Number(row.assigned_by)
              : null,
          gate_label:
            typeof row.gate_label === "string" && row.gate_label.trim()
              ? row.gate_label.trim()
              : null,
          scanned_count: Number(row.scanned_count ?? 0),
          assigned_at: row.assigned_at ?? null,
        }))
      : [];

    return NextResponse.json(
      {
        success: true,
        data: {
          event_id: parsedEventId,
          scanners,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

/**
 * BFF POST /api/scanner/events/[eventId]/assignments
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk menugaskan petugas scanner."
  );
  if (!guard.ok) return guard.response;

  const { eventId } = await context.params;
  const parsedEventId = parsePositiveIntParam(eventId);
  if (!parsedEventId) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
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

  const scannerId = parseStrictNumber(body.scanner_id);
  if (!Number.isInteger(scannerId) || scannerId <= 0) {
    return NextResponse.json(
      { success: false, message: "Pilih akun petugas scanner yang valid." },
      { status: 400 }
    );
  }

  let gateLabel: string | null | undefined = undefined;
  if (body.gate_label !== undefined) {
    if (body.gate_label === null) {
      gateLabel = null;
    } else if (typeof body.gate_label === "string") {
      const trimmed = body.gate_label.trim();
      if (trimmed.length > 100) {
        return NextResponse.json(
          { success: false, message: "Label gate maksimal 100 karakter." },
          { status: 400 }
        );
      }
      gateLabel = trimmed.length > 0 ? trimmed : null;
    } else {
      return NextResponse.json(
        { success: false, message: "Format label gate tidak valid." },
        { status: 400 }
      );
    }
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${parsedEventId}/assignments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guard.token}`,
        },
        body: JSON.stringify({
          scanner_id: scannerId,
          ...(gateLabel !== undefined ? { gate_label: gateLabel } : {}),
        }),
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
        "Gagal menugaskan petugas scanner."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Petugas scanner berhasil ditugaskan.",
        data: payload.data,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}
