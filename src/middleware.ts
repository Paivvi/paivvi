import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/session-config";

/**
 * Renova o prazo do cookie a cada acesso, acompanhando a sessão deslizante
 * gravada no banco por `getCurrentUser`.
 *
 * Só GETs são renovados para não sobrescrever o cookie definido no login
 * (POST) nem impedir o logout de apagá-lo.
 */
export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (token && request.method === "GET") {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|icons/|manifest.webmanifest|sw.js).*)",
  ],
};
