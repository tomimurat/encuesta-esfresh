import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

export const DEVICE_COOKIE = "esf_dev";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Panel interno: exige sesión (salvo el login)
  if (pathname.startsWith("/panel") && !pathname.startsWith("/panel/login")) {
    const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (!s) {
      const url = req.nextUrl.clone();
      url.pathname = "/panel/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // Encuesta pública: identificador persistente de dispositivo
  if (pathname === "/" && !req.cookies.get(DEVICE_COOKIE)) {
    const id = crypto.randomUUID();
    const reqHeaders = new Headers(req.headers);
    // Para que la página lo vea en este mismo request
    reqHeaders.set("cookie", `${req.headers.get("cookie") ?? ""}; ${DEVICE_COOKIE}=${id}`);
    const res = NextResponse.next({ request: { headers: reqHeaders } });
    res.cookies.set(DEVICE_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 730,
      path: "/",
    });
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/panel/:path*"],
};
