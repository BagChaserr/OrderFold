import { MAX_LOGO_BYTES } from "@/core/schema";

const decodedBytes = (dataUrl: string) => ((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4;

/** Redraws an uploaded logo at print size. Redrawing also drops metadata such as GPS location. */
export async function logoFromFile(file: File): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("Use a PNG or JPEG image.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Use an image smaller than 10 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That image couldn't be read. Save it again as PNG or JPEG.");
  }
  for (const [width, height] of [
    [900, 360],
    [600, 240],
    [400, 160],
  ] as const) {
    const scale = Math.min(1, width / bitmap.width, height / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL(file.type, 0.9);
    if (decodedBytes(url) <= MAX_LOGO_BYTES) return url;
  }
  throw new Error("That image is too detailed to print as a logo. Try a simpler version.");
}
