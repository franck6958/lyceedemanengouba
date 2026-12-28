import createMiddleware from "next-intl/middleware";
import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "./auth.config";
import { isRtl, routing, toLocale } from "./i18n/routing";
import { FORBIDDEN_TEXT } from "./lib/forbidden-text";
import { FINANCE_ROLES } from "./lib/roles";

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

/**
 * A refusal, before any page is drawn: once a page has started to load, its
 * status can no longer be a 403. The role comes from the cookie; pages, files
 * and actions check it again in the database (lib/auth/session.ts).
 */
function refuse(raw: string) {
  const locale = toLocale(raw);
  const { title, text, back } = FORBIDDEN_TEXT[locale];
  return new NextResponse(
    `<!doctype html><html lang="${locale}" dir="${isRtl(locale) ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>403 · ${title}</title><style>:root{color-scheme:light dark}body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;padding:1.5rem;text-align:center}a{display:inline-block;margin-top:1rem;padding:.8rem 1.5rem;border-radius:99px;background:#7c5cdc;color:#fff;text-decoration:none;font-weight:600}</style></head><body><main><h1>${title}</h1><p>${text}</p><a href="/${locale}/dashboard">${back}</a></main></body></html>`,
    {
      status: 403,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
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
  // A coupon scanned on a family's shared phone: its page opens another account.
  const hasCode = path === "/login/code";
  if (req.auth && !expired && !hasCode && (isHome || path.startsWith("/login"))) {
    const dashboardUrl = req.nextUrl.clone();
    dashboardUrl.pathname = `/${locale}/dashboard`;
    return NextResponse.redirect(dashboardUrl);
  }

  // The bursar has their own space and account, and nothing else. The home page
  // of the others is where every sign-in arrives.
  const role = req.auth?.user.role;
  const inFinance = /^\/intendance(\/|$)/.test(path);
  if (role === "intendant" && !isPublicPath && !inFinance) {
    if (path === "/dashboard") {
      const spaceUrl = req.nextUrl.clone();
      spaceUrl.pathname = `/${locale}/intendance`;
      spaceUrl.search = "";
      return NextResponse.redirect(spaceUrl);
    }
    // Receipts and conversations are checked one by one.
    if (!/^\/(account|receipts|messages|me\/announcements)(\/|$)/.test(path)) {
      return refuse(locale);
    }
  }
  if (role && inFinance && !FINANCE_ROLES.includes(role)) return refuse(locale);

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
