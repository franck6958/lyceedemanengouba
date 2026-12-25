type Detector = {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
};
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
};

export type QrReader = (video: HTMLVideoElement) => Promise<string | null>;

/** Side of the picture given to the program: enough for a card held at arm's
 *  length, and quick on a small phone. */
const SIDE = 640;

/** Android phones read QR codes by themselves; elsewhere (iPhone, computers) a
 *  small program does it, downloaded only then. */
export async function createQrReader(): Promise<QrReader> {
  const { BarcodeDetector } = window as unknown as {
    BarcodeDetector?: DetectorClass;
  };
  if (BarcodeDetector) {
    const formats = await BarcodeDetector.getSupportedFormats().catch(
      (): string[] => []
    );
    if (formats.includes("qr_code")) {
      const detector = new BarcodeDetector({ formats: ["qr_code"] });
      return async (video) =>
        (await detector.detect(video))[0]?.rawValue ?? null;
    }
  }

  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  return async (video) => {
    // The middle of the picture, which is what the frame shows.
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (side === 0) return null;
    context.drawImage(
      video,
      (video.videoWidth - side) / 2,
      (video.videoHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIDE,
      SIDE
    );
    const { data } = context.getImageData(0, 0, SIDE, SIDE);
    return (
      jsQR(data, SIDE, SIDE, { inversionAttempts: "dontInvert" })?.data || null
    );
  };
}
