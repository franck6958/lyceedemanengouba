import { ImageResponse } from "next/og";
import { AppIconSvg } from "@/components/app-icon-svg";

// /icons/512.png fills the square (Android and iPhone cut their own shape);
// /icons/tile-512.png has rounded, transparent corners (computers).
// Icon paths carry a ".png" suffix so the i18n proxy — which skips any path
// containing a dot — serves them without an auth redirect.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ size: string }> }
) {
  const { size } = await params;
  const tile = size.startsWith("tile-");
  const parsed = parseInt(tile ? size.slice(5) : size, 10);
  const n = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 16), 1024) : 512;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        <AppIconSvg size={n} shape={tile ? "tile" : "full"} />
      </div>
    ),
    {
      width: n,
      height: n,
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    }
  );
}
