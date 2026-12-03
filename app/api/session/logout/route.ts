import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, isHttpsRequest } from "@/lib/auth";

/**
 * BFF logout handler: clears the httpOnly session cookie.
 */
export async function POST(request: Request) {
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
