import { Path, Rect, Svg, Text, View } from "@react-pdf/renderer";
import { qrCode } from "@/lib/qr";

/** The code that proves a printed document comes from the school. */
export function PdfQr({
  url,
  caption,
  size,
}: {
  url: string;
  caption: string;
  size: number;
}) {
  const qr = qrCode(url);
  return (
    <View style={{ width: size, alignItems: "center" }}>
      <Svg viewBox={`0 0 ${qr.size} ${qr.size}`} width={size} height={size}>
        <Rect x={0} y={0} width={qr.size} height={qr.size} fill="#ffffff" />
        <Path d={qr.path} fill="#111111" />
      </Svg>
      <Text style={{ fontSize: 6, textAlign: "center", lineHeight: 1.15 }}>
        {caption}
      </Text>
    </View>
  );
}
