/** Lit un QR code sur une photo : lecteur du navigateur s'il existe (Chrome Android), sinon jsQR. */
type Detector = { detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]> };

async function toImageData(file: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(file);
  // Photos de téléphone : 1600 px suffisent pour un QR code et restent rapides à analyser
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return ctx.getImageData(0, 0, w, h);
}

export async function readQrCode(file: Blob): Promise<string | null> {
  const BarcodeDetectorCtor = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (BarcodeDetectorCtor) {
    try {
      const found = await new BarcodeDetectorCtor({ formats: ["qr_code"] }).detect(await createImageBitmap(file));
      if (found[0]?.rawValue) return found[0].rawValue;
    } catch {
      // lecteur indisponible pour ce format : on passe à jsQR
    }
  }
  const image = await toImageData(file);
  const { default: jsQR } = await import("jsqr");
  return jsQR(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
}
