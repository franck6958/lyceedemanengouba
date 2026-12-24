import createMiddleware from "next-intl/middleware";
import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";
import { routing } from "./i18n/routing";

const { auth } = NextAuth(authConfig);
const handleI18nRouting = createMiddleware(routing);

const PUBLIC_PATH_PREFIXES = ["/login"];

function localeAndPath(pathname: string) {
  const match = pathname.match(/^\/(fr|en)(\/.*)?$/);
  if (!match) {
    return { locale: routing.defaultLocale as string, path: pathname };
  }
  return { locale: match[1], path: match[2] ?? "/" };
}

export const proxy = auth((req) => {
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

  return response;
});

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
