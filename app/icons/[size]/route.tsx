import { ImageResponse } from "next/og";

// Icon paths carry a ".png" suffix (e.g. /icons/192.png) so the i18n proxy —
// which skips any path containing a dot — serves them without an auth redirect.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ size: string }> }
) {
  const { size } = await params;
  const parsed = parseInt(size, 10);
  const n = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 48), 1024) : 512;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #a978fa, #22d3ee)",
          color: "white",
          fontSize: Math.round(n * 0.56),
          fontWeight: 700,
        }}
      >
        E
      </div>
    ),
    {
      width: n,
      height: n,
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    }
  );
}
