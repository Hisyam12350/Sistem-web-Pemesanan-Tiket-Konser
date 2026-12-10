import { NextResponse } from "next/server";
import { requireInternalBffSession } from "@/lib/bffAuth";
import { getScannerEventsPageData } from "@/lib/scannerEvents";

/**
 * BFF GET /api/scanner/events
 * Returns enriched event list for /scanner/events (assigned-only for Scanner,
 * full catalog Admin Override for Admin/SuperAdmin) for client-side Refresh Data.
 */
export async function GET() {
  const guard = await requireInternalBffSession(
    "Anda tidak memiliki izin untuk memuat daftar event gate check-in."
  );
  if (!guard.ok) return guard.response;

  try {
    const {
      sessionExpired,
      eventsOk,
      eventsStatus,
      eventsError,
      ...data
    } = await getScannerEventsPageData(guard.token);

    if (sessionExpired) {
      return NextResponse.json(
        {
          success: false,
          sessionExpired: true,
          message:
            "Sesi Anda telah berakhir atau dicabut. Silakan login kembali.",
        },
        { status: 401 }
      );
    }

    if (!eventsOk) {
      const errorStatus =
        eventsStatus >= 400 && eventsStatus <= 599 ? eventsStatus : 502;
      return NextResponse.json(
        {
          success: false,
          message:
            eventsError ||
            "Gagal menyegarkan daftar event gate check-in dari server API.",
        },
        { status: errorStatus }
      );
    }

    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Gagal memuat daftar event gate check-in dari server API.",
      },
      { status: 502 }
    );
  }
}
