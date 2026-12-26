import createMiddleware from "next-intl/middleware";
import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "./auth.config";
import { routing } from "./i18n/routing";

const { auth } = NextAuth(authConfig);
const handleI18nRouting = createMiddleware(routing);

/** "/c/" and "/v/" are what the QR codes of school cards and of official
 *  documents open: their addresses are signed. */
const PUBLIC_PATH_PREFIXES = ["/login", "/guide", "/c/", "/v/"];

const LOCALE_PATH = new RegExp(`^/(${routing.locales.join("|")})(/.*)?$`);

function localeAndPath(pathname: string) {
  const match = pathname.match(LOCALE_PATH);
  if (!match) {
    return { locale: routing.defaultLocale as string, path: pathname };
  }
  return { locale: match[1], path: match[2] ?? "/" };
}

const guard = auth((req) => {
  const response = handleI18nRouting(req);

  const { locale, path } = localeAndPath(req.nextUrl.pathname);
  const isHome = path === "/";
  const isPublicPath =
    isHome || PUBLIC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));

  if (!req.auth && !isPublicPath) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = `/${locale}/login`;
    return NextResponse.redirect(loginUrl);
  }

  // "expired" comes from a page that found the account gone or its password
  // changed: the cookie still looks valid here, so don't send it back there.
  const expired = req.nextUrl.searchParams.has("expired");
  if (req.auth && !expired && (isHome || path.startsWith("/login"))) {
    const dashboardUrl = req.nextUrl.clone();
    dashboardUrl.pathname = `/${locale}/dashboard`;
    return NextResponse.redirect(dashboardUrl);
  }

  // An inspector is a visitor: the lesson books, and their own account.
  if (
    req.auth?.user.role === "inspecteur" &&
    !isPublicPath &&
    !/^\/(lesson-book|account)(\/|$)/.test(path)
  ) {
    const bookUrl = req.nextUrl.clone();
    bookUrl.pathname = `/${locale}/lesson-book`;
    bookUrl.search = "";
    return NextResponse.redirect(bookUrl);
  }

  return response;
});

type Guard = (req: NextRequest, event: NextFetchEvent) => Promise<Response>;

/**
 * Every answer renews the session cookie. Only page loads keep it: the menu
 * preloads pages in the background, and one that comes back late would undo the
 * new session that follows a password change.
 */
export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const response = await (guard as unknown as Guard)(req, event);
  const destination = req.headers.get("sec-fetch-dest");
  if (destination && destination !== "document") {
    const kept = response.headers
      .getSetCookie()
      .filter((cookie) => !/^(__Secure-)?authjs\.session-token/.test(cookie));
    response.headers.delete("set-cookie");
    for (const cookie of kept) response.headers.append("set-cookie", cookie);
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
