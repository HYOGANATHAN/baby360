import { normalizeBarcode } from "@/lib/barcode/gtin";

/**
 * Code-barres d'une photo (navigateur). Le lecteur intégré (Chrome, Android) est
 * essayé d'abord ; sinon ZXing, chargé à la demande (iPhone, Firefox), sur l'image
 * réduite à plusieurs tailles et tournée d'un quart de tour si besoin.
 */
type Detector = { detect(image: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = { new (options: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

const FORMATS = ["ean_13", "ean_8", "upc_a"];

async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function nativeDetect(image: ImageBitmap | HTMLImageElement): Promise<string | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? FORMATS;
    const formats = FORMATS.filter((f) => supported.includes(f));
    if (!formats.length) return null;
    const found = await new Ctor({ formats }).detect(image);
    for (const r of found) {
      const code = normalizeBarcode(r.rawValue);
      if (code) return code;
    }
  } catch {
    // lecteur intégré indisponible : ZXing prend le relais
  }
  return null;
}

/** Niveaux de gris de l'image réduite à `maxSide` pixels au plus. */
function grayscale(image: ImageBitmap | HTMLImageElement, maxSide: number) {
  const w0 = "naturalWidth" in image ? image.naturalWidth : image.width;
  const h0 = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const width = Math.max(1, Math.round(w0 * scale));
  const height = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { gray, width, height };
}

/** Code produit (chiffres, clé vérifiée) lu sur la photo, ou null. */
export async function decodeBarcodeFile(file: Blob): Promise<string | null> {
  const image = await loadImage(file);
  try {
    const native = await nativeDetect(image);
    if (native) return native;
    const { decodeLuminance, rotate90 } = await import("@/lib/barcode/zxing");
    for (const maxSide of [1400, 2200, 900]) {
      const { gray, width, height } = grayscale(image, maxSide);
      for (const [data, w, h] of [
        [gray, width, height],
        [rotate90(gray, width, height), height, width],
      ] as const) {
        const text = decodeLuminance(data, w, h);
        const code = text ? normalizeBarcode(text) : null;
        if (code) return code;
      }
    }
    return null;
  } finally {
    if ("close" in image) image.close();
  }
}
