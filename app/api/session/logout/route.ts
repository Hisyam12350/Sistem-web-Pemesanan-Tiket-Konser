import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getApiBaseUrl,
  getServerAuthToken,
  isHttpsRequest,
} from "@/lib/auth";

/**
 * BFF logout handler: revokes the JWT on Express (best-effort) and clears the httpOnly session cookie.
 */
export async function POST(request: Request) {
  const token = await getServerAuthToken();

  if (token) {
    try {
      await fetch(`${getApiBaseUrl()}/api/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Tetap lanjut menghapus cookie browser meski server API sementara tidak terjangkau.
    }
  }

  const response = NextResponse.json(
    { success: true, message: "Sesi berhasil diakhiri." },
    { status: 200 }
  );

  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: 0,
  });

  return response;
}
