import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  NotFoundException,
  RGBLuminanceSource,
} from "@zxing/library";

/**
 * Lecture d'un code-barres produit dans une image en niveaux de gris (ZXing, sans
 * réseau). Séparé du reste : chargé seulement au moment d'un scan.
 */
const reader = new MultiFormatReader();
reader.setHints(
  new Map<DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]],
    [DecodeHintType.TRY_HARDER, true],
  ]),
);

/** Texte du code-barres lu, ou null. `gray` : un octet par pixel, ligne par ligne. */
export function decodeLuminance(gray: Uint8ClampedArray, width: number, height: number): string | null {
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)));
    return reader.decodeWithState(bitmap).getText();
  } catch (error) {
    if (error instanceof NotFoundException || (error as Error)?.name?.endsWith("Exception")) return null;
    throw error;
  } finally {
    reader.reset();
  }
}

/** Image tournée d'un quart de tour (code-barres photographié à la verticale). */
export function rotate90(gray: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gray.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[x * height + (height - 1 - y)] = gray[y * width + x];
  return out;
}
