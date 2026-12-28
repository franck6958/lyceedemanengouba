/**
 * A private file kept by the browser, which must ask again before showing it:
 * someone who has signed out, or another person on the same device, gets
 * nothing. Unchanged, it is not sent twice. Call it once access is checked.
 */
export function keptFile(request: Request, version: string) {
  const etag = `"${version}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: etag };
  const known = (request.headers.get("if-none-match") ?? "")
    .split(",")
    .some((tag) => tag.trim().replace(/^W\//, "") === etag);
  return { headers, unchanged: known ? new Response(null, { status: 304, headers }) : null };
}
